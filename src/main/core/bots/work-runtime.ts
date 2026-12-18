import {z} from 'zod';
import {botWorkIdSchema,botWorkRunIdSchema} from '@shared/bot-work';
import type {AgentStore,StoredEvent} from '../agent/agent-store';
import type {AgentRunService} from '../agent/agent-run-service';
import type {AgentTaskService} from '../agent/agent-task-service';
import type {DelegationService} from '../agent/delegation-service';
import type {BotPlanService} from './plan-service';
import type {BotAdmissionService} from './admission-service';
import type {BotAttemptService} from './attempt-service';
import type {BotBudgetService} from './budget-service';
import type {BotQualityService} from './quality-service';
import type {BotResultService} from './result-service';
import type {BotMemoryRuntimeAuthority} from './memory-runtime-authority';
import type {BotMemoryService} from './memory-service';
import {workContinueInputKey,type BotWorkControl,type WorkControlAuthority} from './work-control';
import type {ActualBotActor} from './actor-service';
import {originalM14NeverIssued,originalM14TurnTerminal} from './m14-budget-authority';
import {botCanonicalDigest} from './content-store';
import {directDocumentCompletionKey,requiredMethodBlock,workEvent} from './work-ledger';
import {m14TerminalResultConsumer} from './m14-terminal-result-consumer';
import {documentWorkPolicyId} from './private-lead-workspace';

type Decision=ReturnType<BotWorkControl['decide']>;
/** Actual M14 lifecycle integration. Events are wake-up hints only; every
 * terminal, usage, owner, result and work decision is re-read from its
 * original durable identity. Never convert UNKNOWN into a new dispatch. */
export class BotHostWorkRuntime implements WorkControlAuthority{
  private readonly pending=new Set<string>();private scheduled=false;private closed=false;private control?:BotWorkControl;
  private readonly liveDirectCompletions=new Map<string,string>();
  private readonly launchWaits=new Map<string,ReturnType<typeof setTimeout>>();
  private readonly operations=new Set<Promise<void>>();
  private readonly reviewsWaitingForLead=new Set<string>();
  private readonly unsubscribe:()=>void;
  private reviewDispatcher?:(runId:string,key:string)=>Promise<void>;
  attachReviewDispatcher(dispatch:(runId:string,key:string)=>Promise<void>){
    if(this.reviewDispatcher)throw Error('独审派发已接线');
    this.reviewDispatcher=dispatch;
  }
  constructor(private readonly d:{preparation?:Pick<import('./preparation-service').BotPreparationService,'reconcile'>;store:AgentStore;runs:AgentRunService;tasks:AgentTaskService;delegations:DelegationService;plans:BotPlanService;admissions:BotAdmissionService;
      nativeGit?:Pick<import('./native-git-registration').BotNativeGitRegistration,'interruptedDraft'>;
      attempts:BotAttemptService;budget:BotBudgetService;quality:BotQualityService;results:BotResultService;memory:BotMemoryService;memoryAuthority:BotMemoryRuntimeAuthority},
    private readonly native?:WorkControlAuthority){
    this.unsubscribe=d.store.subscribe(e=>{
      if(e.type==='turn.accepted'){this.queueCommittedDelegationResult(e);return;}
      if(e.type==='delegation.drain.reconciled'){this.queueWorkAfterDrain(e);return;}
      if(!['turn.ended','run.ended','run.native_git_worker_closed','delegation.changed','directory.released','bot.admission.released'].includes(e.type))return;
      const bindings=z.array(z.object({work_id:z.string(),instance_id:z.string()})).parse(this.db.prepare('SELECT work_id,instance_id FROM bot_work_actor_bindings WHERE task_id=?').all(e.taskId));
      if(e.type==='turn.ended'&&bindings.length){
        const ended=z.object({turnId:z.string(),status:z.literal('completed')}).safeParse(e.payload);
        if(ended.success){
          const direct=z.array(z.object({id:z.string(),work_run_id:z.string()})).parse(this.db.prepare(`SELECT id,work_run_id FROM bot_execution_attempts
            WHERE agent_task_id=? AND agent_turn_id=? AND delegation_id IS NULL AND agent_attempt_id IS NULL
            AND source_task_id=agent_task_id AND source_run_id=agent_run_id AND source_turn_id=agent_turn_id AND state IN ('active','completed')`).all(e.taskId,ended.data.turnId));
          for(const row of direct)this.liveDirectCompletions.set(row.id,row.work_run_id);
        }
      }
      for(const b of bindings){
        if(e.type==='delegation.changed'&&this.isConsumedNotificationStart(e,b.work_id))continue;
        // A synchronous release inside reconcile is already covered by its
        // remaining scan. Peers still need to be woken, even for that release.
        const releasing=this.releasing;
        if(!(e.type==='bot.admission.released'&&releasing?.workId===b.work_id&&releasing.taskId===e.taskId&&
          z.object({admissionId:z.literal(releasing.admissionId)}).safeParse(e.payload).success))this.queue(b.work_id);
        if(e.type==='bot.admission.released'){
          const queued=z.array(z.string()).parse(this.db.prepare("SELECT DISTINCT task_id FROM bot_admissions WHERE member_id=? AND state='queued'").pluck().all(b.instance_id));
          for(const taskId of queued)this.d.tasks.kick(taskId);
        }
      }
    });
  }
  private get db(){return this.d.store.sqlite;}
  private queueWorkAfterDrain(e:StoredEvent){
    const parsed=z.object({runId:z.string(),endedAt:z.string()}).safeParse(e.payload);
    if(!parsed.success)return;
    const original=this.d.store.run(parsed.data.runId);
    if(!original||original.task_id!==e.taskId||original.ended_at!==parsed.data.endedAt||!['stopped','failed'].includes(original.state))return;
    const works=z.array(z.object({id:z.string(),work_id:z.string(),state:z.enum(['running','paused'])})).parse(this.db.prepare(`
      SELECT DISTINCT r.id,r.work_id,r.state FROM bot_work_actor_bindings b
      JOIN bot_work_runs r ON r.id=b.work_run_id AND r.work_id=b.work_id
      WHERE b.task_id=? AND b.phase='accepted' AND r.ended_at IS NULL
      AND ((r.state='running' AND b.node_key IS NULL) OR (r.state='paused'
        AND EXISTS (SELECT 1 FROM bot_work_decisions d WHERE d.work_run_id=r.id AND d.action='cancel')))
    `).all(e.taskId));
    for(const run of works){
      if(run.state==='paused'||this.reviewsWaitingForLead.has(run.id))this.queue(run.work_id);
    }
  }
  // M14 publishes both ends of a delivered delegation synchronously at
  // notification startup. A committed, consumed result needs no second
  // full graph scan on that stack while another member is opening. The
  // notification terminal event still reconciles the Work as usual.
  private isConsumedNotificationStart(e:StoredEvent,workId:string){
    const event=z.object({state:z.literal('delivered'),delegationId:z.string().optional(),childTaskId:z.string().optional()}).safeParse(e.payload);
    if(!event.success)return false;
    const {delegationId,childTaskId}=event.data;
    if((delegationId===undefined)!==(childTaskId===undefined))return false;
    return !!this.db.prepare(`
      SELECT 1 FROM agent_delegations d
      JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id AND a.notified_at IS NOT NULL
      JOIN agent_turns n ON n.task_id=d.parent_task_id AND n.client_input_id='result-'||a.attempt_id
        AND n.source_kind='notification' AND n.status='started'
      JOIN bot_execution_attempts x ON x.delegation_id=d.delegation_id AND x.agent_attempt_id=a.attempt_id
        AND x.agent_task_id=d.child_task_id AND x.agent_turn_id=a.child_turn_id
      JOIN bot_work_runs w ON w.id=x.work_run_id AND w.state='running' AND w.ended_at IS NULL
      JOIN bot_actual_results r ON r.work_run_id=w.id AND r.attempt_id=x.id AND r.actual_attempt_id=a.attempt_id
        AND r.task_id=d.child_task_id AND r.result_revision=d.result_revision
      WHERE w.work_id=? AND d.child_task_id=? AND d.delivery_state='delivered' AND json_extract(d.target_json,'$.managed')=1
        AND (? IS NULL OR (d.delegation_id=? AND d.parent_task_id=?))
        AND x.state='completed' AND x.settled_at IS NOT NULL AND r.state='consumed' AND r.consumer_receipt_id IS NOT NULL
    `).get(workId,childTaskId??e.taskId,delegationId??null,delegationId??null,e.taskId);
  }
  private queueCommittedDelegationResult(e:StoredEvent){
    // AgentStore notifies only after the outer result transaction commits.
    // A failed child need not emit delegation.changed at notification start.
    // Wake the original receipt reconciliation, not another M14 dispatch.
    const parsed=z.object({turnId:z.string(),clientInputId:z.string(),sourceKind:z.literal('notification')}).safeParse(e.payload);
    if(!parsed.success||!parsed.data.clientInputId.startsWith('result-'))return;
    const {turnId,clientInputId}=parsed.data,turn=this.d.store.turn(turnId);
    if(!turn||turn.task_id!==e.taskId||turn.client_input_id!==clientInputId||turn.source_kind!=='notification')return;
    const owner=z.string().optional().parse(this.db.prepare(`
      SELECT parent.work_id
      FROM agent_delegation_attempts a
      JOIN agent_delegations d ON d.delegation_id=a.delegation_id
      JOIN agent_turns original ON original.turn_id=a.child_turn_id AND original.task_id=d.child_task_id
      JOIN agent_tasks child_task ON child_task.task_id=d.child_task_id AND child_task.parent_task_id=d.parent_task_id
      JOIN bot_work_actor_bindings parent ON parent.task_id=d.parent_task_id AND parent.phase='accepted' AND parent.node_key IS NULL
      JOIN bot_work_actor_bindings child ON child.task_id=d.child_task_id AND child.phase='accepted' AND child.node_key IS NOT NULL
        AND child.work_id=parent.work_id AND child.work_run_id=parent.work_run_id
      WHERE d.parent_task_id=? AND a.attempt_id=? AND a.notified_at IS NOT NULL
        AND d.result_revision>0 AND json_extract(d.target_json,'$.managed')=1
        AND original.source_kind='delegation' AND original.status NOT IN ('accepted','dispatching','started')
    `).pluck().get(e.taskId,clientInputId.slice('result-'.length)));
    if(owner)this.queue(owner);
  }
  private lateCancelledResultNotices(runId:string|null=null){
    return z.array(z.object({workId:botWorkIdSchema,workRunId:botWorkRunIdSchema,decisionId:z.string(),
      taskId:z.string(),turnId:z.string(),attemptId:z.string(),originalChildTurnId:z.string()})).parse(this.db.prepare(`
      SELECT DISTINCT w.work_id AS workId,w.id AS workRunId,decision.id AS decisionId,
        parent.task_id AS taskId,notice.turn_id AS turnId,a.attempt_id AS attemptId,original.turn_id AS originalChildTurnId
      FROM bot_work_runs w
      JOIN bot_work_decisions decision ON decision.work_run_id=w.id AND decision.action='cancel'
      JOIN bot_work_events final ON final.work_id=w.work_id AND final.work_run_id=w.id
        AND final.kind='work-cancelled-after-drain' AND final.authority='host' AND final.causation_id=decision.id
      JOIN bot_work_actor_bindings parent ON parent.work_id=w.work_id AND parent.work_run_id=w.id AND parent.phase='accepted' AND parent.node_key IS NULL
      JOIN agent_delegations d ON d.parent_task_id=parent.task_id AND d.result_revision>0 AND json_extract(d.target_json,'$.managed')=1
      JOIN agent_tasks actual_child ON actual_child.task_id=d.child_task_id AND actual_child.parent_task_id=d.parent_task_id
      JOIN bot_work_actor_bindings child ON child.task_id=d.child_task_id AND child.work_id=w.work_id AND child.work_run_id=w.id
        AND child.phase='accepted' AND child.node_key IS NOT NULL
      JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id AND a.notified_at IS NOT NULL
      JOIN agent_turns original ON original.turn_id=a.child_turn_id AND original.task_id=d.child_task_id AND original.source_kind='delegation'
        AND original.status IN ('completed','failed','canceled','interrupted') AND original.ended_at IS NOT NULL
      JOIN bot_execution_attempts bot ON bot.work_id=w.work_id AND bot.work_run_id=w.id AND bot.delegation_id=d.delegation_id
        AND bot.agent_attempt_id=a.attempt_id AND bot.agent_task_id=d.child_task_id AND bot.agent_turn_id=original.turn_id
        AND bot.node_key=child.node_key AND bot.member_id=child.instance_id AND bot.member_revision_id=child.instance_revision_id
        AND bot.settled_at IS NOT NULL AND bot.terminal_json IS NOT NULL AND bot.state IN ('completed','failed','cancelled')
      JOIN agent_turns notice ON notice.task_id=parent.task_id AND notice.client_input_id='result-'||a.attempt_id AND notice.source_kind='notification'
      WHERE w.state='cancelled' AND w.ended_at IS NOT NULL AND (? IS NULL OR w.id=?)
      AND notice.status='accepted' AND notice.run_id IS NULL AND notice.native_turn_id IS NULL AND notice.started_at IS NULL AND notice.ended_at IS NULL
      AND EXISTS (SELECT 1 FROM agent_events e WHERE e.task_id=notice.task_id AND e.event_type='turn.accepted'
        AND json_extract(e.payload,'$.turnId')=notice.turn_id AND json_extract(e.payload,'$.clientInputId')=notice.client_input_id
        AND json_extract(e.payload,'$.sourceKind')='notification')
      AND NOT EXISTS (SELECT 1 FROM agent_events e WHERE e.task_id=notice.task_id AND e.event_type IN ('turn.dispatching','turn.started','turn.ended')
        AND json_extract(e.payload,'$.turnId')=notice.turn_id)
      AND NOT EXISTS (SELECT 1 FROM bot_admissions ad WHERE ad.task_id=notice.task_id AND ad.turn_id=notice.turn_id)
      AND NOT EXISTS (SELECT 1 FROM bot_budget_operations op WHERE op.task_id=notice.task_id AND op.turn_id=notice.turn_id)
      AND NOT EXISTS (SELECT 1 FROM bot_work_events e WHERE e.work_id=w.work_id AND e.kind='native-turn-issue-authorized'
        AND json_extract(e.payload_json,'$.actualTurnId')=notice.turn_id)
    `).all(runId,runId));
  }
  private retireLateCancelledResultNotices(runId:string){
    // M14 may commit the original result after the user cancellation has
    // already reached its verified final state. Retire only that proven
    // never-issued notification; keep the result, decision and Work history.
    this.d.store.tx(()=>{
      for(const row of this.lateCancelledResultNotices(runId)){
        this.d.tasks.cancelQueued(row.taskId,row.turnId);
        const ended=this.d.store.inputForTurn(row.turnId);
        if(!ended||ended.task_id!==row.taskId||ended.status!=='canceled'||ended.run_id!==null||ended.native_turn_id!==null||ended.started_at!==null)
          throw new Error('原迟到结果通知未安全终结');
        workEvent(this.db,row.workId,row.workRunId,'work-late-cancel-result-notification-retired','host',row.turnId,
          {decisionId:row.decisionId,taskId:row.taskId,turnId:row.turnId,attemptId:row.attemptId,originalChildTurnId:row.originalChildTurnId},Date.now());
      }
    });
  }
  attachControl(control:BotWorkControl){if(this.control)throw new Error('实际工作处置已经接线');this.control=control;}
  async close(){
    this.closed=true;this.unsubscribe();this.liveDirectCompletions.clear();
    this.reviewsWaitingForLead.clear();
    for(const timer of this.launchWaits.values())clearTimeout(timer);
    this.launchWaits.clear();
    await Promise.allSettled([...this.operations]);
  }
  private workId(runId:string){return this.d.plans.hostRun(runId).run.work_id;}
  private bindings(runId:string){
    const {run}=this.d.plans.hostRun(runId);
    return z.array(z.object({task_id:z.string(),instance_id:z.string(),node_key:z.string().nullable(),state:z.string(),created_at:z.number()})).parse(this.db.prepare(`
      SELECT task_id,instance_id,node_key,state,created_at FROM bot_work_actor_bindings WHERE work_id=? AND work_run_id=? ORDER BY rowid`).all(run.work_id,runId));
  }
  private lead(runId:string){
    const current=this.d.plans.hostRun(runId),rows=this.bindings(runId).filter(b=>b.node_key===null&&b.state==='active');
    if(rows.length!==1)throw new Error('原正式负责人任务不可核');
    return {current,taskId:rows[0].task_id};
  }
  canContinue(runId:string,recheckRequiredMethod=false,inspectWriter=false){
    try{
      const {current}=this.lead(runId);
      if(current.run.ended_at!==null||this.db.prepare("SELECT 1 FROM bot_work_decisions WHERE work_run_id=? AND action='cancel'").get(runId))
        return {ready:false as const,reason:'原工作已终结或原取消待收口'};
      const pending=this.d.admissions.activeForRun(runId).filter(a=>a.state==='unknown');
      if(pending.length){
        // Only an explicit continue inspects the original detached writer.
        // Background reconciliation never polls native identities here.
        const a=pending[0];
        if(inspectWriter&&pending.length===1&&a.resource?.kind==='isolated-worktree'&&a.runId&&a.ownerEpoch&&
          a.input.attemptId&&a.input.workRunId===runId&&a.input.workId===current.run.work_id){
          const prior={workId:a.input.workId,workRunId:runId,attemptId:a.input.attemptId,
            taskId:a.input.taskId,turnId:a.input.turnId,runId:a.runId};
          const observed=this.d.runs.observePreviousWriterProcesses(prior,a.ownerEpoch);
          if(!observed)return {ready:false as const,reason:'尚未确认原作者执行器及其后代均已退出，不能续发'};
          const capacity=a.budgetOperationId&&this.d.budget.interruptedTurnCapacity({...prior,budgetOperationId:a.budgetOperationId});
          const draft=capacity&&this.d.nativeGit?.interruptedDraft(prior.attemptId,observed.workerId);
          if(draft&&draft.resourceIdentity===a.resource.resourceIdentity)
            return {ready:false as const,reason:'已核对原作者的未提交草稿，原回合结果仍未知，暂不能续发'};
          return {ready:false as const,reason:capacity?
            '原回合已计入派发次数，原操作结果仍待核实，不能续发':
            '已记录的作者进程均已停止，原操作结果和预算仍待核实，不能续发'};
        }
        return {ready:false as const,reason:'原成员占用待按原键核实，不能续发'};
      }
      const released=this.d.admissions.listForWork(current.run.work_id).filter(a=>a.drain?.unknownPrivateDrain&&
        this.d.store.turn(a.input.turnId)?.status==='unknown');
      if(released.length){
        const a=released[0],writer=a.drain?.unknownPrivateDrain?.writer;
        if(inspectWriter&&released.length===1&&writer&&a.state==='released'&&a.input.workRunId===runId&&
          a.runId&&a.input.attemptId&&a.budgetOperationId&&a.resource?.resourceIdentity===writer.resourceIdentity){
          const draft=this.d.nativeGit?.interruptedDraft(a.input.attemptId,writer.workerId);
          if(!draft?.history||draft.history.runId!==a.runId||draft.history.turnId!==a.input.turnId||
            draft.workspaceId!==writer.workspaceId||draft.resourceIdentity!==writer.resourceIdentity||botCanonicalDigest(draft)!==writer.draftDigest)
            return {ready:false as const,reason:'原作者的工作副本、草稿或原生会话历史无法与退出记录核对，不能续发'};
          const prior={workId:current.run.work_id,workRunId:runId,attemptId:a.input.attemptId,
            taskId:a.input.taskId,turnId:a.input.turnId,runId:a.runId,budgetOperationId:a.budgetOperationId};
          const capacity=this.d.budget.interruptedTurnCapacity(prior);
          if(!capacity)return {ready:false as const,reason:'原回合费用未知、预算不足或原派发凭据不完整，不能续发'};
          const native=this.native?.canContinue(runId,recheckRequiredMethod,true,prior.budgetOperationId);
          if(!native?.ready)return native??{ready:false as const,reason:'已核对原作者的工作副本和本地会话历史，仍需核实原生会话续接与新尝试授权'};
          if(requiredMethodBlock(this.db,current.run.work_id,current.run.id)&&(!recheckRequiredMethod||this.d.admissions.activeForRun(runId).length))
            return {ready:false as const,reason:'原必需方法尚待核验'};
          const attemptId=a.input.attemptId,drainDigest=botCanonicalDigest(a.drain);
          const proof={receiptId:native.proof.receiptId,digest:botCanonicalDigest({native:native.proof,attemptId,drainDigest,capacity})};
          return {ready:true as const,proof,reserveWriter:(decisionId:string)=>{
            const fresh=this.d.nativeGit?.interruptedDraft(attemptId,writer.workerId);
            if(!fresh||botCanonicalDigest(fresh)!==writer.draftDigest)throw Error('原草稿已变化');
            const approval=this.native?.canContinue(runId,false,true,prior.budgetOperationId);
            if(!approval?.ready||botCanonicalDigest(approval.proof)!==botCanonicalDigest(native.proof)||
              botCanonicalDigest(this.d.budget.interruptedTurnCapacity(prior))!==botCanonicalDigest(capacity))
              throw Error('原作者的权限或预算已变化');
            const old=this.d.attempts.row(attemptId),latest=this.d.attempts.latestForNode(runId,old.node_key);
            if(latest?.id===old.id)this.d.attempts.reserveInterruptedWriter(attemptId,{decisionId,drainDigest,proof});
            const next=this.d.attempts.latestForNode(runId,old.node_key);
            if(!next||next.previous_attempt_id!==attemptId||next.reason!=='verified-resume'||next.state!=='prepared'||
              !old.delegation_id||!old.agent_attempt_id||!this.d.budget.releasedWriterCapacity(current.run.work_id,runId))return;
            this.d.delegations.resumeInterruptedWriter({delegationId:old.delegation_id,previousAttemptId:old.agent_attempt_id,
              childTaskId:prior.taskId,previousTurnId:prior.turnId,sourceTaskId:old.source_task_id,parentRunId:old.source_run_id,
              parentTurnId:old.source_turn_id,workspaceId:writer.workspaceId,requestKey:next.request_key,decisionId,
              assertNoticeUnissued:id=>this.assertNoticeUnissued(id),bind:id=>{
                this.d.attempts.bindInterruptedWriter(next.id,{decisionId,drainDigest,proof},id);
                this.d.admissions.enqueueWriterContinuation(prior.taskId,id,next.id);
              }});
            for(const binding of this.bindings(runId)){
              const [head]=this.d.store.queuedTurns(binding.task_id);
              if(head?.source_kind==='delegation')this.d.tasks.wakeRearmedOriginal(binding.task_id,head.turn_id,decisionId);
            }
          }};
        }
        return {ready:false as const,reason:'原独立资源已排空，但原实际结果和预算仍待按原键核实，不能续发'};
      }
      if(requiredMethodBlock(this.db,current.run.work_id,current.run.id)){
        if(!recheckRequiredMethod)return {ready:false as const,reason:'必需方法需要本人从原 Work 重新核验'};
        if(this.d.admissions.activeForRun(runId).length)return {ready:false as const,reason:'原在途运行尚未安全收尾，暂不能核验恢复'};
      }
      return this.native?.canContinue(runId,recheckRequiredMethod)??{ready:false as const,reason:'实际冻结角色、方法、权限及原收尾证明未核证'};
    }catch{return {ready:false as const,reason:'原负责人、正式计划或权限不可核'};}
  }
  private unissuedCancellationCarrier(runId:string,taskId:string,memberId:string,boundAt:number,
    admissions:ReturnType<BotAdmissionService['listForWork']>,carrierId:string){
    const carrier=this.d.store.run(carrierId);
    if(!carrier||carrier.task_id!==taskId||typeof carrier.owner_instance_id!=='string')return null;
    const started=Date.parse(carrier.started_at),ended=Date.parse(carrier.ended_at);
    const claims=admissions.filter(a=>a.input.taskId===taskId&&a.input.memberId===memberId&&a.input.workRunId===runId&&
      a.input.attemptId!==null&&a.runId===null&&a.state==='released'&&a.ownerEpoch===carrier.owner_instance_id&&
      a.claimedAt!==null&&a.claimedAt>=boundAt&&a.claimedAt<=started&&started<=ended&&a.releasedAt!==null&&ended<=a.releasedAt);
    if(claims.length!==1)return null;
    const claim=claims[0],turn=this.d.store.inputForTurn(claim.input.turnId);
    if(!turn?.ended_at||turn.source_kind!=='delegation'||Date.parse(turn.ended_at)<started||Date.parse(turn.ended_at)>claim.releasedAt!||
      !this.d.attempts.verifySettledNeverIssued(claim.input.attemptId!,taskId,turn.turn_id))return null;
    // The issuer leaves the admission Run null when startup fails. Associate
    // only the unique physical carrier within that exact owner's claim.
    const candidates=z.array(z.object({run_id:z.string(),started_at:z.string()})).parse(this.db.prepare(
      'SELECT run_id,started_at FROM capability_runs WHERE task_id=? AND owner_instance_id=? AND pid IS NOT NULL').all(taskId,claim.ownerEpoch))
      .filter(r=>claim.claimedAt!<=Date.parse(r.started_at)&&Date.parse(r.started_at)<=claim.releasedAt!);
    if(candidates.length!==1||candidates[0].run_id!==carrierId)return null;
    const stopped=this.d.runs.observeStoppedUnissuedNativeCarrier(carrierId,taskId);
    return stopped&&{admissionId:claim.id,terminalReceiptId:claim.drain!.originalReceiptId,stopped};
  }
  verifyCancellation(runId:string,decisionId:string){
    try{
      const {run}=this.d.plans.hostRun(runId),bindings=this.bindings(runId),admissions=this.d.admissions.listForWork(run.work_id);
      if(bindings.filter(b=>b.node_key===null).length!==1)return null;
      if(this.d.admissions.activeForRun(runId).length||!this.db.prepare("SELECT 1 FROM bot_work_decisions WHERE id=? AND work_run_id=? AND action='cancel'").get(decisionId,runId))return null;
      const facts=[];
      for(const b of bindings){
        const id=b.task_id;
        if(this.d.runs.runForTask(id)||this.d.runs.closingForTask(id)||this.d.tasks.isDispatching(id)||this.d.delegations.blocked(id)||this.d.delegations.businessBusy(id)||
          this.d.store.pendingRequests(id).length||this.d.delegations.queue.forTask(id)?.state==='active')return null;
        const actual=z.array(z.object({run_id:z.string(),state:z.string(),pid:z.number().nullable(),ended_at:z.string().nullable()})).parse(this.db.prepare('SELECT run_id,state,pid,ended_at FROM capability_runs WHERE task_id=?').all(id));
        const unissuedCarriers=[];
        for(const r of actual){
          if(!r.ended_at||!['stopped','failed'].includes(r.state))return null;
          const admitted=admissions.filter(a=>a.input.taskId===id&&a.runId===r.run_id);
          if(admitted.length&&admitted.some(a=>a.state!=='released'||!a.drain?.nativeSafe||!a.drain?.descendantsSafe||!a.drain?.businessSafe||!a.drain?.admissionFrozen))return null;
          if(r.pid!==null&&!admitted.length&&Date.parse(r.ended_at)>=b.created_at){
            const proof=b.node_key===null?null:this.unissuedCancellationCarrier(runId,id,b.instance_id,b.created_at,admissions,r.run_id);
            if(!proof)return null;
            unissuedCarriers.push(proof);
          }
        }
        facts.push({id,actual,...(unissuedCarriers.length?{unissuedCarriers}:{})});
      }
      // A known never-issued work may be cancelled without any provider.
      // For actual live history the prior per-owner drain proofs above stay
      // required; absence of a PID is not assumed for previous unknown owners.
      if(this.db.prepare("SELECT 1 FROM bot_execution_attempts WHERE work_run_id=? AND state IN ('dispatching','unknown','active') AND settled_at IS NULL").get(runId))return null;
      return {receiptId:'m14-cancel:'+decisionId,digest:botCanonicalDigest({runId,decisionId,facts,drains:admissions.map(a=>({id:a.id,state:a.state,drain:a.drain}))})};
    }catch{return null;}
  }
  private deliveryFacts(runId:string){
    const current=this.d.plans.hostRun(runId),readiness=this.d.quality.deliveryReadiness(runId);
    if(!readiness.ready)return null;
    return {planId:current.run.current_plan_revision_id,planDigest:current.run.current_plan_digest,requirementId:current.work.requirement.id,requirementDigest:current.work.requirement.digest,
      nodes:readiness.nodes.map(n=>({nodeKey:n.nodeKey,status:n.status,attemptId:n.attempt?.id??null,validation:n.validation,gates:n.gates})),artifacts:readiness.artifacts,
      ...(readiness.deferrals.length?{deferrals:readiness.deferrals}:{})};
  }
  requestDelivery(actor:ActualBotActor,clientRequestId:string,summary:string){
    if(!actor.workRunId||actor.phase!=='accepted'||actor.nodeKey!==null)throw new Error('只有原实际负责人可以申请交付');
    const runId=actor.workRunId,{taskId,current}=this.lead(runId);
    if(taskId!==actor.taskId||current.run.work_id!==actor.workId||!['running','waiting','needs-user'].includes(current.run.state))throw new Error('原实际负责人或工作状态不可核');
    const facts=this.deliveryFacts(runId);if(!facts)throw new Error('当前必要成果或复核/验收未完，不得交付');
    const input={source:{taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId,memberId:actor.memberId,actorBindingId:actor.bindingId},factsDigest:botCanonicalDigest(facts),summary},
      intentDigest=botCanonicalDigest(input);
    return this.db.transaction(()=>{
      const original=this.db.prepare("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested' AND causation_id=?").get(runId,clientRequestId) as {id:string;payload_json:string}|undefined;
      if(original){if(JSON.parse(original.payload_json).intentDigest!==intentDigest)throw new Error('原交付键已用于其他意图');return {receiptId:original.id,state:'awaiting-original-drain' as const};}
      const latest=this.deliveryFacts(runId);if(!latest||botCanonicalDigest(latest)!==input.factsDigest)throw new Error('交付时当前原成果和门已变化');
      workEvent(this.db,current.run.work_id,current.run.id,'work-delivery-requested','host',clientRequestId,{...input,intentDigest},Date.now());
      const id=this.db.prepare("SELECT id FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested' AND causation_id=?").pluck().get(runId,clientRequestId) as string;
      return {receiptId:id,state:'awaiting-original-drain' as const};
    }).immediate();
  }
  // A result may be consumed while its parent is still in the same turn.
  // Bind the final receipt to durable result identities, independent of
  // whether the separate notification had time to start.
  private deliveryRelations(runId:string){
    const relations=z.array(z.object({
      delegationId:z.string(),parentId:z.string(),childId:z.string(),revision:z.number().int(),
      state:z.string(),attemptId:z.string(),childTurnId:z.string(),noticeId:z.string(),botAttemptId:z.string()
    })).parse(this.db.prepare(`
      SELECT d.delegation_id AS delegationId,d.parent_task_id AS parentId,d.child_task_id AS childId,
        d.result_revision AS revision,d.delivery_state AS state,a.attempt_id AS attemptId,
        a.child_turn_id AS childTurnId,n.turn_id AS noticeId,b.id AS botAttemptId
      FROM (SELECT delegation_id FROM bot_execution_attempts WHERE work_run_id=? AND delegation_id IS NOT NULL
        UNION SELECT d.delegation_id FROM agent_delegations d
          JOIN bot_work_actor_bindings parent ON parent.task_id=d.parent_task_id AND parent.work_run_id=?
          WHERE json_extract(d.target_json,'$.managed')=1 AND d.delivery_state<>'delivered') AS original
      LEFT JOIN agent_delegations d ON d.delegation_id=original.delegation_id AND json_extract(d.target_json,'$.managed')=1
      LEFT JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id AND a.notified_at IS NOT NULL
        AND a.ordinal=(SELECT max(ordinal) FROM agent_delegation_attempts WHERE delegation_id=d.delegation_id)
      LEFT JOIN bot_execution_attempts b ON b.work_run_id=? AND b.delegation_id=d.delegation_id
        AND b.agent_attempt_id=a.attempt_id AND b.agent_task_id=d.child_task_id AND b.agent_turn_id=a.child_turn_id
        AND b.source_task_id=d.parent_task_id AND EXISTS (
          SELECT 1 FROM bot_work_actor_bindings actor WHERE actor.work_id=b.work_id AND actor.work_run_id=b.work_run_id
            AND actor.id=b.source_actor_id AND actor.task_id=d.parent_task_id AND actor.phase='accepted')
      LEFT JOIN agent_turns n ON n.task_id=d.parent_task_id AND n.source_kind='notification'
        AND n.client_input_id='result-'||a.attempt_id
      ORDER BY original.delegation_id
    `).all(runId,runId,runId));
    if(!relations.length)return [];
    const results=this.d.results.list(runId);
    return relations.map(row=>{
      const item=results.find(r=>r.attemptId===row.botAttemptId);
      if(!['queued_for_parent','delivered'].includes(row.state) || !item || item.state!=='consumed' ||
        !item.retainedVerified || !item.consumer?.verified || item.consumer.kind!=='attempt-terminal' ||
        item.proof.key.taskId!==row.childId || item.proof.key.attemptId!==row.attemptId ||
        item.proof.key.resultRevision!==row.revision || !item.proof.fullOutput?.complete ||
        this.d.attempts.row(row.botAttemptId).state!=='completed')throw Error('委派的原结果或终态未核实');
      return {...row,resultId:item.id,consumerReceiptId:item.consumer.receiptId,originalDigest:item.proof.originalDigest};
    });
  }
  assertNoticeUnissued(turnId:string){
    if(this.db.prepare(`
      SELECT 1 FROM bot_admissions WHERE turn_id=?
      UNION ALL SELECT 1 FROM bot_budget_operations WHERE turn_id=?
      UNION ALL SELECT 1 FROM bot_work_events WHERE kind='native-turn-issue-authorized' AND json_extract(payload_json,'$.actualTurnId')=?
    `).get(turnId,turnId,turnId))throw Error('原结果通知已有执行记录');
  }
  reconcileDelivery(runId:string,receiptId:string){
    const {run}=this.d.plans.hostRun(runId);
    for(const row of this.deliveryRelations(runId)){
      if(row.state==='delivered')continue;
      const notice=this.d.store.turn(row.noticeId);
      if(notice?.status==='accepted')this.assertNoticeUnissued(row.noticeId);
      const prior=this.d.delegations.acknowledgeManagedResult(row);
      workEvent(this.db,run.work_id,run.id,'work-result-delivery-reconciled','host',row.noticeId,
        {...row,priorNoticeStatus:prior,deliveryReceiptId:receiptId},Date.now());
    }
  }
  verifyDelivery(runId:string){
    try{
      const facts=this.deliveryFacts(runId);if(!facts)return null;
      const raw=z.object({id:z.string(),payload_json:z.string()}).optional().parse(this.db.prepare("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested' ORDER BY seq DESC LIMIT 1").get(runId));
      if(!raw)return null;
      const stored=z.object({source:z.object({taskId:z.string(),runId:z.string(),turnId:z.string(),memberId:z.string(),actorBindingId:z.string()}),factsDigest:z.string(),summary:z.string(),intentDigest:z.string()}).parse(JSON.parse(raw.payload_json));
      const {intentDigest,...input}=stored;
      if(intentDigest!==botCanonicalDigest(input)||stored.factsDigest!==botCanonicalDigest(facts))return null;
      const lead=this.lead(runId);if(lead.taskId!==stored.source.taskId||!this.db.prepare("SELECT 1 FROM bot_work_actor_bindings WHERE id=? AND task_id=? AND instance_id=? AND work_run_id=? AND node_key IS NULL AND state='active'").get(stored.source.actorBindingId,lead.taskId,stored.source.memberId,runId))return null;
      const terminal=originalM14TurnTerminal(this.d.store,lead.taskId,stored.source.turnId);
      if(!terminal||terminal.turn.run_id!==stored.source.runId||terminal.turn.status!=='completed')return null;
      const admission=this.d.admissions.listForWork(lead.current.run.work_id).find(a=>a.input.taskId===lead.taskId&&a.input.turnId===stored.source.turnId&&a.runId===stored.source.runId);
      if(admission?.state!=='released'||!admission.drain?.nativeSafe||!admission.drain?.descendantsSafe||!admission.drain?.businessSafe||!admission.drain?.admissionFrozen)return null;
      const original=this.deliveryRelations(runId);
      if(lead.current.run.state==='delivered' && original.some(row=>row.state!=='delivered'))return null;
      const relations=original.map(({state:_,...identity})=>identity);
      return {receiptId:raw.id,digest:botCanonicalDigest({intentDigest,terminal:terminal.digest,drain:admission.drain,...(relations.length?{relations}:{})})};
    }catch{return null;}
  }
  private enqueueLead(runId:string,key:string,text:string){
    const {current,taskId}=this.lead(runId);
    if(current.run.state!=='running'||current.run.ended_at!==null)return;
    this.d.tasks.enqueueHost(taskId,key,text,'system',true);
  }
  accepted(runId:string){
    if(this.closed)return;
    try{
      const proof=this.canContinue(runId);if(!proof.ready)return;
      const activated=this.db.transaction(()=>{
        const {run}=this.d.plans.hostRun(runId);
        if(run.state!=='awaiting-continue'||this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind IN ('launch-activation-authorized','work-waits-explicit-continue')").get(runId)||
          this.db.prepare('SELECT 1 FROM bot_work_decisions WHERE work_run_id=?').get(runId))return false;
        const current=this.canContinue(runId);
        if(!current.ready||botCanonicalDigest(current.proof)!==botCanonicalDigest(proof.proof))return false;
        this.db.prepare("UPDATE bot_work_runs SET state='running',version=version+1 WHERE id=? AND state='awaiting-continue'").run(runId);
        workEvent(this.db,run.work_id,run.id,'launch-activation-authorized','host',run.id,{proof:current.proof},Date.now());
        return true;
      }).immediate();
      if(activated)this.enqueueLead(runId,'bot-first:'+runId,'原 Work 已受理。请从固定宿主入口读取当前正式合同并按真实准入推进。');
    }catch{/* Original accepted receipt is retained, not replaced. */}
  }
  decision(receipt:Decision){
    if(this.closed||receipt.action==='missing-output-supplement')return; // An explicit supplement grant only records authority; it never wakes or issues work.
    if(receipt.action==='continue'||receipt.action==='review-recovery'){
      try{const current=this.d.plans.hostRun(receipt.workRunId).run;if(current.state==='running'&&current.version===receipt.version){
        const proof=this.canContinue(receipt.workRunId,false,receipt.action==='continue');
        // Handoff content staging needs its own transaction. Re-read the
        // committed decision and sealed draft before creating a fresh key.
        if(proof.ready&&'reserveWriter' in proof){
          proof.reserveWriter(receipt.id);
          return;
        }
        // A durable user continue remains the sole source; the next exact
        // native turn is independently checked against current admission.
        if(proof.ready){
          this.enqueueLead(receipt.workRunId,workContinueInputKey(receipt.id),receipt.action==='review-recovery'?'用户明确授权针对原复核故障的一次有界返工及必要独立复审。读取当前合同和原处置事实；不得重置失败计数、换人或跳过原质量门。':'用户明确继续原 Work。读取当前合同和原收据，不重新发未知请求。');
          for(const b of this.bindings(receipt.workRunId)){
            const [head]=this.d.store.queuedTurns(b.task_id);if(!head)continue;
            if(receipt.action==='continue'&&this.d.tasks.wakeRearmedOriginal(b.task_id,head.turn_id,receipt.id))continue;
            this.d.tasks.kick(b.task_id);
          }
        }
      }}catch{/* Keep the original continuation decision for inspection. */}
    }else if(receipt.action==='cancel'){
      const op=this.cancelOriginal(receipt);this.operations.add(op);void op.finally(()=>this.operations.delete(op)).catch(()=>{});
    }
    try{this.queue(this.workId(receipt.workRunId));}catch{/* Original decision stays durable. */}
  }
  private async cancelOriginal(receipt:Decision){
    if(!this.control)return;
    const {run}=this.d.plans.hostRun(receipt.workRunId);
    if(run.ended_at!==null||!this.db.prepare("SELECT 1 FROM bot_work_decisions WHERE id=? AND work_run_id=? AND action='cancel'").get(receipt.id,run.id))return;
    for(const b of this.bindings(run.id)){
      const id=b.task_id,current=this.d.runs.runForTask(id),key='cancel:'+receipt.id+':'+id;
      const first=this.db.transaction(()=>{
        if(this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='cancel-original-stop-intent' AND causation_id=?").get(run.id,key))return false;
        workEvent(this.db,run.work_id,run.id,'cancel-original-stop-intent','host',key,{taskId:id,actualRunId:current?.runId??null},Date.now());return true;
      }).immediate();
      if(!first)continue; // unknown cancellation is queried, not issued again
      try{
        await this.d.tasks.stop(id,false,current?.runId);
        for(const turn of this.d.store.queuedTurns(id)){
          if(Date.parse(turn.accepted_at)<b.created_at&&!this.db.prepare("SELECT 1 FROM bot_admissions WHERE task_id=? AND turn_id=? AND work_id=?").get(id,turn.turn_id,run.work_id))continue;
          this.d.tasks.cancelQueued(id,turn.turn_id);
        }
        const active=this.d.runs.runForTask(id);
        if(active&&active.runId===current?.runId&&!this.d.runs.busy(active.runId)&&!this.d.runs.nativeBusy(active.runId)&&!this.d.delegations.businessBusy(id))
          await this.d.runs.close(active.runId);
      }catch{/* Do not claim actual termination on an uncertain stop. */}
    }
    this.queue(run.work_id);
  }
  // A full graph refresh can block the Electron event loop for longer than a
  // peer's startup RPC. Coalesce only background wakes for this Work while
  // its claimed turn has a live carrier but has not yet issued. Never delay
  // explicit reconciliation, change a launch timeout or retry a turn.
  private refreshWhenReady(workId:string,deadline:number){
    if(this.closed)return;
    try{
      if(Date.now()<deadline&&this.db.prepare(`
        SELECT 1 FROM bot_admissions a JOIN agent_turns t ON t.task_id=a.task_id AND t.turn_id=a.turn_id
        JOIN capability_runs r ON r.task_id=t.task_id AND r.ended_at IS NULL
        WHERE a.work_id=? AND a.state='claimed' AND t.status='accepted' AND t.started_at IS NULL
        LIMIT 1
      `).get(workId)){
        this.launchWaits.set(workId,setTimeout(()=>{
          this.launchWaits.delete(workId);
          this.refreshWhenReady(workId,deadline);
        },100));
        return;
      }
    }catch{/* A missing scheduling hint must not prevent the original checks. */}
    try{this.reconcile(workId);}catch{/* Missing original facts remain pending. */}
  }
  private queue(workId:string){
    if(this.closed||this.launchWaits.has(workId))return;
    this.pending.add(workId);if(this.scheduled)return;
    this.scheduled=true;queueMicrotask(()=>{
      this.scheduled=false;
      if(this.closed){this.pending.clear();return;}
      for(const id of [...this.pending]){
        this.pending.delete(id);
        this.refreshWhenReady(id,Date.now()+5000);
      }
    });
  }
  private discardDirectCompletions(runId:string){
    for(const [id,owner] of this.liveDirectCompletions)if(owner===runId)this.liveDirectCompletions.delete(id);
  }
  private notifyCompletedDirectDocument(runId:string){
    const signals=[...this.liveDirectCompletions].filter(([,owner])=>owner===runId).map(([id])=>id);
    if(!signals.length)return;
    const discard=()=>this.discardDirectCompletions(runId),current=this.d.plans.hostRun(runId);
    const {run,plan,work,nodes}=current;
    const single=nodes.length===1;
    const completed=new Set(signals.map(id=>this.d.attempts.row(id).node_key));
    const node=nodes.find(n=>completed.has(n.row.node_key)),task=node?.contract.task;
    // A direct intermediate document has no delegated child to notify its parent.
    // Wake the original lead only. This does not reserve or dispatch a successor.
    // Frozen Markdown and document checks define this scope. An enforced read-only
    // native session can still publish the document through the authorized host.
    // A recovery scan has no live signal and must not start another turn.
    if(run.state!=='running'||run.ended_at!==null||work.row.state!=='accepted'||!work.confirmation||
      work.confirmation.revisionId!==work.requirement.id||work.confirmation.requirementDigest!==work.requirement.digest||
      plan.requirementRevisionId!==work.requirement.id||!plan.document||(single&&plan.document.checks.length)||!node||!task||
      task.access.workspace!=='private-work-documents'||task.access.policyRef!==documentWorkPolicyId||
      (task.access.mode!=='write'&&task.access.mode!=='enforced-read-only')||task.access.paths.length||task.integration||
      task.outputs.some(o=>o.template.kind==='implementation')||task.validation.some(v=>!v.documentCheck||v.defer)){
      discard();return;
    }
    const row=this.d.attempts.latestForNode(runId,node.row.node_key);
    if(!row||!signals.includes(row.id)||row.delegation_id!==null||row.agent_attempt_id!==null||
      row.agent_task_id!==row.source_task_id||row.agent_run_id!==row.source_run_id||row.agent_turn_id!==row.source_turn_id||
      row.member_id!==node.row.instance_id||row.contract_digest!==node.row.contract_digest||row.plan_revision_id!==run.current_plan_revision_id){discard();return;}
    if(row.state==='unknown'||['failed','cancelled','blocked'].includes(row.state)){discard();return;}
    if(row.settled_at===null)return; // Await the actual original drain, not just turn.ended.
    const {taskId}=this.lead(runId),terminal=originalM14TurnTerminal(this.d.store,row.source_task_id,row.source_turn_id);
    if(taskId!==row.source_task_id||!this.d.attempts.terminalVerified(row)||!terminal||terminal.turn.status!=='completed'||terminal.turn.run_id!==row.source_run_id||
      !this.db.prepare("SELECT 1 FROM bot_work_actor_bindings WHERE id=? AND task_id=? AND instance_id=? AND instance_revision_id=? AND work_run_id=? AND node_key IS NULL AND state='active'")
        .get(row.source_actor_id,taskId,row.member_id,row.member_revision_id,runId)||
      this.d.admissions.activeForRun(runId).length||!this.canContinue(runId).ready||this.d.store.queuedTurns(taskId).length||
      this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested'").get(runId)){
      discard();return;
    }
    if(!single){
      const gate=this.d.quality.nodeGate(runId,row.node_key);
      const pending=gate.status==='PASS'&&gate.attempt?.id===row.id&&nodes.some(next=>
        next.row.state==='pending'&&next.contract.dependencies.includes(row.node_key)&&
        !next.contract.task.outputs.every(o=>o.purpose==='review-evidence')&&
        !this.d.attempts.latestForNode(runId,next.row.node_key)&&
        next.contract.dependencies.every(dep=>this.d.quality.dependencyReady(runId,next.row.node_key,dep)));
      const key='bot-direct-document-downstream:'+row.id;
      if(pending&&!this.d.store.turnByClientInput(taskId,key))this.d.tasks.enqueueHost(taskId,key,
        `原负责人文档尝试 ${row.id} 已通过并结束，存在待处理的直接下游。请通过 wy_work_context 核对原计划、当前输入和门禁，按职责继续安排工作。此通知不代表交付或下游受理。`,
        'notification',false,row.source_turn_id);
      discard();return;
    }
    const ready=this.d.quality.deliveryReadiness(runId);
    if(!ready.ready||ready.nodes.length!==1||ready.nodes[0].status!=='PASS'||ready.nodes[0].attempt?.id!==row.id||ready.deferrals.length){
      discard();return;
    }
    const key=directDocumentCompletionKey+row.id;
    if(!this.d.store.turnByClientInput(taskId,key))this.d.tasks.enqueueHost(taskId,key,
      `宿主原直接文档完成通知。原尝试 ${row.id}，原回合 ${row.source_turn_id} 已核终态 ${terminal.receiptId}。通过 wy_work_context 获取当前封存文档和原验收收据的引用，读完本次必读资料后按原门禁申请交付。`,
      'notification',false,row.source_turn_id);
    discard();
  }
  /** Reconcile only previous original receipts after startup; never kick an
   * old queued/unknown input just because the application reopened. */
  recover(){
    // Reconcile pending original cancels even if all admissions were already
    // released before shutdown. Never reissue the persisted stop intents.
    for(const id of z.array(z.string()).parse(this.db.prepare(`
      SELECT work_id FROM bot_admissions WHERE state IN ('claimed','unknown')
      UNION SELECT w.id FROM bot_works w JOIN bot_work_events e ON e.work_id=w.id
      WHERE w.state='draft' AND e.kind='preparation-materials-assigned'
      UNION SELECT r.work_id FROM bot_work_runs r
      WHERE r.state='paused' AND r.ended_at IS NULL
      AND EXISTS (SELECT 1 FROM bot_work_decisions d WHERE d.work_run_id=r.id AND d.action='cancel')
    `).pluck().all()))this.queue(id);
    for(const row of this.lateCancelledResultNotices())this.queue(row.workId);
  }
  private releasing?:{workId:string;taskId:string;admissionId:string};
  reconcile(workId:string){
    const admissions=this.d.admissions.listForWork(workId);
    for(const a of admissions.filter(a=>['claimed','unknown'].includes(a.state))){
      const actual=originalM14TurnTerminal(this.d.store,a.input.taskId,a.input.turnId)??(a.state==='unknown'?originalM14NeverIssued(this.d.store,a.input.taskId,a.input.turnId):null);if(!actual)continue;
      try{if(a.budgetOperationId)this.d.budget.settle(a.budgetOperationId,actual.receiptId);}catch{/* Money and unresolved issue are not zero. */}
      if(actual.turn.status==='unknown'){
        this.d.admissions.markUnknown(a.input.taskId,a.input.turnId,'原实际回合终态待核');
        // Draft verification reads the persisted attempt state. Record the
        // original unknown before the first release check, even on a quiet restart.
        if(a.resource?.kind==='isolated-worktree'&&a.input.attemptId){
          try{this.d.attempts.settleTerminal(a.input.attemptId);}catch{continue;}
        }
      }
      const previous=this.releasing;
      this.releasing={workId,taskId:a.input.taskId,admissionId:a.id};
      try{this.d.admissions.release(a.input.taskId,a.input.turnId,actual.receiptId);}catch{/* Hold original owner until actual provider/physical drain. */}
      finally{this.releasing=previous;}
    }
    const runId=z.string().optional().parse(this.db.prepare('SELECT id FROM bot_work_runs WHERE work_id=?').pluck().get(workId));
    if(!runId){this.d.preparation?.reconcile(workId);return;}
    for(const view of this.d.attempts.listInternal(runId)){
      try{
        let originalResult:ReturnType<BotResultService['observe']>|null=null;
        let row=this.d.attempts.row(view.id);
        if(['dispatching','unknown'].includes(row.state)){
          const previous=row.previous_attempt_id?this.d.attempts.row(row.previous_attempt_id):null;
          const known=previous?.delegation_id?this.db.prepare("SELECT 1 FROM agent_delegation_attempts WHERE delegation_id=? AND json_extract(input_ref,'$.requestKey')=?").get(previous.delegation_id,row.request_key):
            this.db.prepare('SELECT 1 FROM agent_delegations WHERE parent_task_id=? AND request_key=?').get(row.source_task_id,row.request_key);
          if(known){this.d.attempts.reconcileDelegation(row.id);row=this.d.attempts.row(row.id);}
        }
        if(row.agent_task_id&&row.agent_attempt_id&&row.delegation_id){
          const m14=z.object({child_turn_id:z.string().nullable(),ordinal:z.number(),notified_at:z.string().nullable()}).optional().parse(this.db.prepare('SELECT child_turn_id,ordinal,notified_at FROM agent_delegation_attempts WHERE attempt_id=? AND delegation_id=?').get(row.agent_attempt_id,row.delegation_id));
          if(m14?.notified_at){
            const revision=Number(this.db.prepare('SELECT count(*) FROM agent_delegation_attempts WHERE delegation_id=? AND ordinal<=? AND notified_at IS NOT NULL').pluck().get(row.delegation_id,m14.ordinal));
            if(revision>0)try{originalResult=this.d.results.observe(row.id,{taskId:row.agent_task_id,attemptId:row.agent_attempt_id,resultRevision:revision});}catch{/* Native terminal observation is separate from result retention. */}
          }
        }
        if(row.settled_at===null&&row.agent_task_id&&['dispatched','active','unknown'].includes(row.state)){
          try{this.d.attempts.settleTerminal(row.id);}catch{/* Exact actual terminal and drain still needed. */}
        }
        if(originalResult?.state==='received'){
          const consumer=m14TerminalResultConsumer(this.d.attempts.row(row.id),originalResult.proof);
          if(consumer)try{this.d.results.consume(runId,originalResult.proof.key,consumer);}catch{/* Original is received but not currently verified for host accounting. */}
        }
      }catch{/* Do not substitute an original receipt. */}
    }
    const actual=this.d.plans.hostRun(runId);
    this.reviewsWaitingForLead.delete(runId);
    if(actual.run.ended_at!==null){
      this.discardDirectCompletions(runId);
      if(actual.run.state==='cancelled')this.retireLateCancelledResultNotices(runId);
      return;
    }
    for(const node of actual.nodes){try{this.d.quality.refreshNode(runId,node.row.node_key);}catch{/* No false positive gates. */}}
    const cancel=z.string().optional().parse(this.db.prepare("SELECT id FROM bot_work_decisions WHERE work_run_id=? AND action='cancel' ORDER BY rowid DESC LIMIT 1").pluck().get(runId));
    if(cancel){this.discardDirectCompletions(runId);try{this.control?.finalizeCancellation(runId,cancel);}catch{/* Keep pending original drain. */}}
    else{
      if(!this.closed&&this.reviewDispatcher&&actual.run.state==='running'){
        // delegateHostReview rejects a draining parent. Wait for its verified
        // drain event before reserving an attempt and consuming its request key.
        const leadTask=this.db.prepare("SELECT task_id FROM bot_work_actor_bindings WHERE work_run_id=? AND phase='accepted' AND node_key IS NULL").pluck().get(runId);
        const leadBlocked=typeof leadTask==='string'&&this.d.delegations.blocked(leadTask);
        for(const {row,contract} of actual.nodes){
          if(row.state!=='pending'||!contract.checks.length||!contract.task.outputs.every(o=>o.purpose==='review-evidence'))continue;
          if(leadBlocked){this.reviewsWaitingForLead.add(runId);break;}
          const op=this.reviewDispatcher(runId,row.node_key);
          this.operations.add(op);
          void op.finally(()=>this.operations.delete(op)).catch(()=>{/* Unverified authority never advances the gate. */});
        }
      }
      this.d.memoryAuthority.captureReady(runId,this.d.memory);
      // A delivery cannot be finalized without the original lead's request.
      // Avoid re-evaluating the whole graph during unrelated member startup.
      if(this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested' LIMIT 1").get(runId)
        &&this.d.quality.deliveryReadiness(runId).ready){
        // Buffer M14 events until both delivery ledgers have committed.
        try{this.d.store.tx(()=>this.control?.finalizeDelivery(runId));}catch{/* Explicit original lead and real delivery proof still required. */}
      }
      this.notifyCompletedDirectDocument(runId);
    }
  }
}
