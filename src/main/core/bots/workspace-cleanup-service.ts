import {realpathSync} from 'node:fs';
import {z} from 'zod';
import {botWorkOriginScopeSchema, type BotWorkOriginScope} from '@shared/bot-work';
import {botWorkspaceCleanupSchema} from '@shared/bot-workspace-cleanup';
import type {AgentStore} from '../agent/agent-store';
import type {GitWorkspaces,WorkspaceRow} from '../agent/git-workspaces';
import {directoryIdentity,overlappingIdentity} from '../agent/directory-queue';
import {workspacePathsOverlap,workspacePathWithin,workspaceRetainsCommit,observeRegisteredWorkspaceRemoved} from '../agent/registered-workspace-cleanup';
import type {ProcessIdentity,ProcessIdentityReader} from '../applications/process-identity';
import type {BotWorkService} from './work-service';
import type {BotPlanService} from './plan-service';
import type {BotAttemptService} from './attempt-service';
import type {BotAdmissionService} from './admission-service';
import type {BotResultService} from './result-service';
import type {M14AttemptLifecycleAuthority} from './m14-attempt-lifecycle-authority';
import {assertArtifactReadable,type BotArtifactRepository} from './artifact-repository';
import type {M14GitArtifactAuthority} from './m14-git-artifact-authority';
import {originalM14TurnTerminal} from './m14-budget-authority';
import {botCanonicalDigest} from './content-store';
import {workEvent} from './work-ledger';
import {workspaceCleanupByKey,workspaceCleanupHistory,workspaceCleanupHold,unresolvedWorkspaceCleanup,workspaceCleanupEvidenceSchema,
  workspaceCleanupPreviewDigest,type WorkspaceCleanupEvidence} from './workspace-cleanup-journal';

type ManualTerminal={taskId:string;projectId:string|null;initialCwd:string;currentCwdVerified:boolean};
type WorkCleanupDeps={store:AgentStore;works:BotWorkService;plans:BotPlanService;attempts:BotAttemptService;admissions:BotAdmissionService;results:BotResultService;
  lifecycle:M14AttemptLifecycleAuthority;artifacts:BotArtifactRepository;gitAuthority:M14GitArtifactAuthority;git:GitWorkspaces;
  verifyDelivery(runId:string):{receiptId:string;digest:string}|null;
  processes:ProcessIdentityReader;taskBusy(taskId:string):boolean;manualTerminals():readonly ManualTerminal[];
  fileOrDiffBusy(path:string):boolean;prepareFileObservation?():Promise<void>};
type Journal=NonNullable<ReturnType<typeof workspaceCleanupByKey>>;
type CleanupState='eligible'|'retained'|'pending'|'unknown'|'removed';
const exactTerminal=z.object({task_id:z.string(),run_id:z.string().nullable(),turn_id:z.string(),
  status:z.enum(['completed','failed','canceled','interrupted'])}).passthrough();
const stoppedRun=z.object({run_id:z.string(),task_id:z.string(),state:z.enum(['stopped','failed']),ended_at:z.string().min(1),
  pid:z.number().int().positive().nullable(),process_started_at:z.string().nullable()}).passthrough();
const nativeProcess=z.object({process_id:z.string(),pid:z.number().int().positive().nullable(),process_started_at:z.string().nullable(),
  state:z.string(),ended_at:z.string().nullable()}).passthrough();
function fail(message:string):never{throw Error(message);}
const same=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);

/** A user's decision to retain is the default. Only a current delivered
 * Work, a specific registered independent checkout and verified drain can
 * receive a local-user cleanup intent. Never deletes logical history. */
export class BotWorkspaceCleanupService{
  constructor(private readonly d:WorkCleanupDeps,private readonly now:()=>number=Date.now){}
  private get db(){return this.d.store.sqlite;}
  holdForPath(path:string){
    try{return workspaceCleanupHold(this.db,realpathSync(path));}
    catch{return workspaceCleanupHold(this.db,path);}
  }
  private workspace(scope:BotWorkOriginScope,workspaceId:string){
    const raw=this.db.prepare(`SELECT w.* FROM agent_workspaces w JOIN bot_work_actor_bindings a ON a.task_id=w.child_task_id
      JOIN bot_works b ON b.id=a.work_id
      WHERE w.workspace_id=? AND w.kind='git_worktree' AND a.work_id=? AND b.project_id=? AND b.team_id=?
      AND a.phase='accepted' AND a.node_key IS NOT NULL`).get(workspaceId,scope.workId,scope.projectId,scope.teamId) as WorkspaceRow|undefined;
    if(!raw)throw Error('原独立工作副本不属于此 Work');return raw;
  }
  private ownedIdentity(id:ProcessIdentity,group:boolean){
    if(this.d.processes.state(id)!=='stopped')fail('原实际执行进程仍在运行或待核，保留工作副本');
    if(group){
      const observed=this.d.processes.ownedGroup?.(id);
      if(!observed||observed.state!=='stopped'||observed.processes.length)fail('原执行进程组/后代未核实排空，保留工作副本');
    }
    return id;
  }
  private physicalDrain(taskId:string){
    if(this.d.taskBusy(taskId))fail('原任务或相关宿主业务仍在收尾，保留工作副本');
    const rows=this.db.prepare('SELECT * FROM capability_runs WHERE task_id=? ORDER BY rowid').all(taskId).map(x=>stoppedRun.parse(x));
    if(!rows.length)fail('原实际执行运行身份缺失');
    const observed=rows.map(r=>{
      if(this.db.prepare("SELECT 1 FROM capability_run_activities WHERE run_id=? AND (state='active' OR ended_at IS NULL)").get(r.run_id))
        fail('原执行接口业务活动尚未收尾');
      const owned:ProcessIdentity[]=[];
      if(r.pid!==null){
        if(!r.process_started_at)fail('原执行进程出生身份缺失');
        owned.push(this.ownedIdentity({pid:r.pid,startedAt:r.process_started_at},true));
      }else if(this.db.prepare("SELECT 1 FROM agent_turns WHERE run_id=? AND started_at IS NOT NULL").get(r.run_id))
        fail('已实际开始的回合缺原物理进程');
      for(const p of this.db.prepare('SELECT * FROM capability_run_processes WHERE run_id=? ORDER BY process_id').all(r.run_id).map(x=>nativeProcess.parse(x))){
        if(p.ended_at===null||!['stopped','failed','cancelled','canceled','exited','aborted'].includes(p.state))
          fail('原实际辅助进程尚未安全终结');
        if(p.pid!==null){
          if(!p.process_started_at)fail('原辅助进程出生身份缺失');
          owned.push(this.ownedIdentity({pid:p.pid,startedAt:p.process_started_at},false));
        }
      }
      return {runId:r.run_id,endedAt:r.ended_at,owned};
    });
    return observed;
  }
  private assertNoIndependentHolder(scope:BotWorkOriginScope,w:WorkspaceRow){
    const physical=realpathSync(w.path),overlap=(path:string)=>workspacePathsOverlap(physical,path);
    // Never remove a registered project directory or a different task's
    // launch root, even if no host run is currently active there.
    for(const r of this.db.prepare('SELECT path FROM project_dirs').all() as {path:string}[]){
      if(overlap(r.path))fail('工作副本与已登记的用户项目目录重叠');
      try{if(overlap(realpathSync(r.path)))fail('工作副本与已登记的用户项目目录重叠');}
      catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
    }
    for(const r of this.db.prepare('SELECT id,cwd,project_id FROM tasks WHERE id<>?').all(w.child_task_id) as {id:string;cwd:string|null;project_id:string|null}[]){
      if(!r.cwd)continue;
      if(overlap(r.cwd))fail('另一个原任务仍引用此工作副本');
      try{if(overlap(realpathSync(r.cwd)))fail('另一个原任务仍引用此工作副本');}
      catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
    }
    const otherRegistered=[
      ...this.db.prepare("SELECT path FROM agent_workspaces WHERE workspace_id<>? AND state<>'archived'").pluck().all(w.workspace_id) as string[],
      ...this.db.prepare('SELECT path FROM schedule_workspace_links').pluck().all() as string[],
    ];
    for(const path of otherRegistered){
      if(overlap(path))fail('原工作副本与其它已登记资源重叠');
      try{if(overlap(realpathSync(path)))fail('原工作副本与其它已登记资源重叠');}
      catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
    }
    const identity=directoryIdentity(physical,[physical]).identity;
    const queue=this.db.prepare("SELECT directory_identity FROM agent_directory_queue WHERE state IN ('queued','active')").pluck().all() as string[];
    if(queue.some(i=>overlappingIdentity(i,identity)))fail('原目录仍有待处理资格');
    for(const t of this.d.manualTerminals()){
      if(t.taskId===w.child_task_id||overlap(t.initialCwd)||(!t.currentCwdVerified&&t.projectId===scope.projectId))
        fail('用户手动终端当前目录未核实排空；请保留工作副本，不关闭用户终端');
      try{if(overlap(realpathSync(t.initialCwd)))fail('用户手动终端仍属于此工作副本');}
      catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
    }
    if(this.d.fileOrDiffBusy(physical))fail('原文件面板、差异或写入操作仍占用该工作副本；请先正常保存、关闭相关会话，若仍占用可正常退出并重开 WillYou 后再核');
  }
  private collect(scope:BotWorkOriginScope,workRunId:string,workspaceId:string,ownRequestEventId?:string):WorkspaceCleanupEvidence{
    this.d.works.authorized(scope,true);
    const current=this.d.plans.hostRun(workRunId),run=current.run;
    if(run.work_id!==scope.workId||run.project_id!==scope.projectId||run.team_id!==scope.teamId||
      run.state!=='delivered'||run.ended_at===null)fail('只允许已真实交付并安全收尾的 Work 选择清理；失败/未知/未交付保留');
    const w=this.workspace(scope,workspaceId);
    if(w.state!=='ready'||!w.child_task_id)fail('原工作副本未处于已登记就绪状态');
    const childTaskId=w.child_task_id;
    const old=unresolvedWorkspaceCleanup(this.db,workspaceId);
    if(old&&old.original.id!==ownRequestEventId)fail('原清理请求仍待核实，不重复执行');
    if(workspaceCleanupHistory(this.db,workspaceId).some(v=>v.terminal?.state==='removed'))fail('原清理已终结，保留原收据');
    const child=this.db.prepare(`SELECT t.cwd,t.project_id,t.archived_at,a.archived_at AS agent_archive,a.parent_task_id,b.id,b.state,b.work_run_id
      FROM tasks t JOIN agent_tasks a ON a.task_id=t.id JOIN bot_work_actor_bindings b ON b.task_id=t.id
      WHERE t.id=? AND b.work_id=? AND b.work_run_id=? AND b.phase='accepted' AND b.node_key IS NOT NULL`).get(childTaskId,scope.workId,workRunId) as
      {cwd:string;project_id:string;archived_at:unknown;agent_archive:unknown;parent_task_id:string;id:string;state:string;work_run_id:string}|undefined;
    if(!child||child.state!=='active'||child.project_id!==scope.projectId||child.archived_at!==null||child.agent_archive!==null||child.parent_task_id!==w.task_id||
      !this.db.prepare("SELECT 1 FROM bot_work_actor_bindings WHERE task_id=? AND work_id=? AND work_run_id=? AND phase='accepted' AND state='active'").get(w.task_id,scope.workId,workRunId))
      fail('原登记父子角色/Work 归属或授权不可核');
    const delegation=this.db.prepare('SELECT delegation_id,parent_task_id,target_json,delivery_state FROM agent_delegations WHERE child_task_id=?').get(childTaskId) as
      {delegation_id:string;parent_task_id:string;target_json:string;delivery_state:string}|undefined;
    const target=delegation?JSON.parse(delegation.target_json):null;
    if(!delegation||delegation.parent_task_id!==w.task_id||target?.managed!==true||target.strategy!=='git'||
      !['delivered','canceled','failed'].includes(delegation.delivery_state))fail('原独立 Git 委派仍待执行或归属不可核');
    const created=this.db.prepare("SELECT state,head_before,result_json FROM agent_intents WHERE action='worktree_add' AND task_id=? AND target_ref=?").all(w.task_id,w.path) as {state:string;head_before:string;result_json:string}[];
    if(created.length!==1||created[0].state!=='done'||created[0].head_before!==w.base_commit||
      JSON.parse(created[0].result_json).childTaskId!==childTaskId||JSON.parse(created[0].result_json).branch!==w.branch)
      fail('原独立工作副本登记作用收据不可核');
    if(this.db.prepare("SELECT 1 FROM agent_intents WHERE state IN ('intended','needs_review') AND (task_id=? OR target_ref=?)").get(childTaskId,w.path)||
      this.db.prepare("SELECT 1 FROM agent_pending_cleanup WHERE task_id=?").get(childTaskId))
      fail('原资源仍有待核处理动作，保留材料');
    if(this.db.prepare("SELECT 1 FROM agent_turns WHERE task_id=? AND status NOT IN ('completed','failed','interrupted','canceled')").get(childTaskId)||
      this.db.prepare("SELECT 1 FROM agent_requests WHERE task_id=? AND status='pending'").get(childTaskId))
      fail('原实际回合或请求仍未终结');
    const delivery=this.d.verifyDelivery(workRunId);
    if(!delivery)fail('原真实负责人交付与收尾证明不可核');
    const verified=this.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='work-delivery-verified' AND authority='host' AND causation_id=?").pluck().all(scope.workId,workRunId,delivery.receiptId) as string[];
    if(verified.length!==1||!same(JSON.parse(verified[0]).proof,delivery))fail('原已交付回执与当前核对不符');
    const physical=this.d.git.inspectConfirmedRemoval(workspaceId);
    if(!workspacePathWithin(physical.checkout.path,realpathSync(child.cwd))||childTaskId!==physical.childTaskId)fail('原实际角色工作目录与登记副本不符');
    this.assertNoIndependentHolder(scope,w);
    const processes=this.physicalDrain(childTaskId);
    const admissions=this.d.admissions.listForWork(scope.workId).filter(a=>a.input.taskId===childTaskId);
    if(!admissions.length||admissions.some(a=>a.state!=='released'||!a.drain?.nativeSafe||!a.drain.descendantsSafe||!a.drain.businessSafe||!a.drain.admissionFrozen||!a.drain.actualQueueReleased||!!a.drain.unknownPrivateDrain))
      fail('原成员、资源或未知结果仍未安全收尾');
    const actualTurns=this.db.prepare('SELECT turn_id FROM agent_turns WHERE task_id=? AND started_at IS NOT NULL ORDER BY rowid').pluck().all(childTaskId) as string[];
    if(!actualTurns.length||actualTurns.some(turnId=>!admissions.some(a=>a.input.turnId===turnId&&a.drain?.originalReceiptId===originalM14TurnTerminal(this.d.store,childTaskId,turnId)?.receiptId)))
      fail('原实际回合未逐条核对应的排空收据');
    const attemptIds=this.db.prepare('SELECT id FROM bot_execution_attempts WHERE agent_task_id=? ORDER BY rowid').pluck().all(childTaskId) as string[];
    if(!attemptIds.length)fail('原工作副本缺实际尝试');
    const resultViews=this.d.results.list(workRunId),domain=[];
    for(const id of attemptIds){
      const a=this.d.attempts.row(id);
      if(a.work_id!==scope.workId||a.work_run_id!==workRunId||a.delegation_id!==delegation.delegation_id||a.settled_at===null||
        !['completed','failed','cancelled','blocked'].includes(a.state)||!a.terminal_json)
        fail('原工作副本仍有未收尾或跨 Work 的尝试');
      const terminal=exactTerminal.parse(JSON.parse(a.terminal_json));
      if(!(terminal.run_id!==null?this.d.lifecycle.terminal(a,{...terminal,run_id:terminal.run_id}):
        this.d.lifecycle.neverIssuedTerminal(a,{...terminal,run_id:null})))
        fail('原尝试终态与真实排空收据不可核');
      const relevant=resultViews.filter(r=>r.attemptId===id);
      if(relevant.some(r=>r.state!=='consumed'||!r.retainedVerified||!r.consumer?.verified||
        r.proof.key.taskId!==childTaskId||r.proof.key.attemptId!==a.agent_attempt_id)||
        terminal.run_id!==null&&(!relevant.length||!this.db.prepare("SELECT 1 FROM agent_delegation_attempts WHERE delegation_id=? AND attempt_id=? AND child_turn_id=? AND notified_at IS NOT NULL")
          .get(a.delegation_id,a.agent_attempt_id,a.agent_turn_id)))
        fail('原实际结果、通知或消费回执缺失或仍待核，保留工作副本');
      domain.push({attemptId:id,terminal,settledAt:a.settled_at,results:relevant.map(r=>({id:r.id,proof:r.proof,consumer:r.consumer}))});
    }
    const historicalArtifacts=[];
    for(const id of attemptIds)for(const a of this.d.artifacts.forAttempt(workRunId,id)){
      assertArtifactReadable(this.db,a,scope.projectId,scope.teamId);
      if(!a.gitProof)continue;
      if(a.gitProof.workspaceId!==workspaceId)fail('原实现成果引用了不同工作副本');
      this.d.gitAuthority.historicalSource(a,scope.projectId,scope.teamId);
      if(!workspaceRetainsCommit(physical,a.gitProof.commitSha))fail('原封存提交不能由当前保留分支证明可追溯');
      historicalArtifacts.push({ref:a.ref,taskId:a.source.taskId,attemptId:a.attemptId,base:a.gitProof.baseCommit,head:a.gitProof.commitSha,receiptDigest:a.gitProof.receiptDigest});
    }
    const allRefCount=this.db.prepare("SELECT count(*) FROM bot_artifact_versions WHERE json_extract(git_proof_json,'$.workspaceId')=?").pluck().get(workspaceId);
    if(allRefCount!==historicalArtifacts.length||!historicalArtifacts.length)fail('原 Git 历史范围不可完整保留');
    return workspaceCleanupEvidenceSchema.parse({physical,delivery,domainDigest:botCanonicalDigest({domain,processes,
      admissions:admissions.map(a=>({id:a.id,runId:a.runId,turnId:a.input.turnId,drain:a.drain}))}),
      historicalArtifacts:historicalArtifacts.sort((a,b)=>a.ref.versionId.localeCompare(b.ref.versionId))});
  }
  private journalView(j:Journal){
    return {requestId:j.original.request.clientRequestId,requestEventId:j.original.id,workspaceId:j.original.request.workspaceId,
      state:j.terminal?.state??('pending' as const),reason:j.terminal?.reason??'原清理请求尚无完整物理终态；只核原键、不重发',receipt:j.terminal};
  }
  async retention(input:unknown){
    const scope=botWorkOriginScopeSchema.parse(input);this.d.works.authorized(scope);
    if(this.d.prepareFileObservation)try{await this.d.prepareFileObservation();}catch{/* fileOrDiffBusy stays conservative */}
    const work=this.d.works.getWork(scope);
    if(!work.run)return {workRunId:null,runVersion:null,items:[]};
    const rows=this.db.prepare(`SELECT DISTINCT w.* FROM agent_workspaces w JOIN bot_work_actor_bindings a ON a.task_id=w.child_task_id
      WHERE a.work_id=? AND a.work_run_id=? AND w.kind='git_worktree' ORDER BY w.workspace_id`).all(work.id,work.run.id) as WorkspaceRow[];
    const items=rows.map(w=>{
      const base={workspaceId:w.workspace_id,path:w.path,branch:w.branch,taskId:w.child_task_id};
      const history=workspaceCleanupHistory(this.db,w.workspace_id);
      const original=history.find(v=>v.terminal?.state==='removed'||!v.terminal||v.terminal?.state==='unknown');
      if(original){const journal=this.journalView(original);return {...base,state:journal.state as CleanupState,reason:journal.reason,previewDigest:null,journal};}
      try{
        const e=this.collect(scope,work.run!.id,w.workspace_id);
        const previewDigest=workspaceCleanupPreviewDigest({workRunId:work.run!.id,workspaceId:w.workspace_id,expectedVersion:work.run!.version},e);
        return {...base,state:'eligible' as const,reason:'原独立登记副本及真实收尾已核，默认保留；可由本人明确选择清理此一副本',previewDigest,journal:null};
      }catch(error){
        return {...base,state:'retained' as const,reason:error instanceof Error?error.message.slice(0,2000):'原工作副本尚待核实，默认保留',previewDigest:null,
          journal:history.length?this.journalView(history[history.length-1]):null};
      }
    });
    return {workRunId:work.run.id,runVersion:work.run.version,items};
  }
  async cleanup(input:unknown){
    const request=botWorkspaceCleanupSchema.parse(input);
    this.d.works.authorized(request);
    const existing=workspaceCleanupByKey(this.db,request.workId,request.clientRequestId);
    if(existing){
      if(!same(existing.original.request,request))fail('原清理请求键已对应另一明确确认');
      return this.journalView(existing);
    }
    await this.d.prepareFileObservation?.();
    const initial=this.collect(request,request.workRunId,request.workspaceId);
    const check=(e:WorkspaceCleanupEvidence)=>{
      if(this.d.plans.hostRun(request.workRunId).run.version!==request.expectedVersion||workspaceCleanupPreviewDigest(request,e)!==request.previewDigest)
        fail('原清理预览已变化，保留原材料；需本人重新核对');
    };
    check(initial);
    const origin=this.db.transaction(()=>{
      if(workspaceCleanupByKey(this.db,request.workId,request.clientRequestId)||unresolvedWorkspaceCleanup(this.db,request.workspaceId))fail('原清理请求已有待核确认');
      const evidence=this.collect(request,request.workRunId,request.workspaceId);check(evidence);
      const intentDigest=botCanonicalDigest({request,evidence});
      workEvent(this.db,request.workId,request.workRunId,'workspace-cleanup-requested','local-user',request.clientRequestId,{request,evidence,intentDigest},this.now());
      return workspaceCleanupByKey(this.db,request.workId,request.clientRequestId)!;
    }).immediate();
    let state:'removed'|'retained'|'unknown'='unknown',reason='原清理效果待核，保留原键及资源占用';
    try{
      await this.d.git.removeConfirmedCheckout(origin.original.evidence.physical,()=>{
        const current=workspaceCleanupByKey(this.db,request.workId,request.clientRequestId);
        if(!current||current.original.id!==origin.original.id||current.terminal)fail('原确认回执已变化');
        const evidence=this.collect(request,request.workRunId,request.workspaceId,origin.original.id);check(evidence);
        if(!same(evidence,origin.original.evidence))fail('原授权、实际收尾或保留证据已变化');
      });
      if(observeRegisteredWorkspaceRemoved(origin.original.evidence.physical)){
        state='removed';reason='已清理原独立工作副本，原 Git 分支/提交、封存成果、任务与审核历史保留';
      }
    }catch(error){
      try{
        if(same(this.d.git.inspectConfirmedRemoval(request.workspaceId),origin.original.evidence.physical)){
          state='retained';reason='未取得清理效果，原完整工作副本及登记仍在；已保留';
        }
      }catch{/* A missing/inaccessible or changed root is never guessed as success. */}
      if(state==='unknown')reason='原清理作用或物理身份待核；不重复执行，不释放原资源占用';
      void error;
    }
    const result=this.db.transaction(()=>{
      const prior=workspaceCleanupByKey(this.db,request.workId,request.clientRequestId);
      if(!prior||prior.original.id!==origin.original.id)fail('原清理回执已变化');
      if(prior.terminal)return prior;
      if(state==='removed'&&!observeRegisteredWorkspaceRemoved(origin.original.evidence.physical)){state='unknown';reason='原清理物理核验已变化，待核';}
      if(state==='removed'){
        const changed=this.db.prepare("UPDATE agent_workspaces SET state='archived',updated_at=? WHERE workspace_id=? AND child_task_id=? AND path=? AND state='ready'")
          .run(new Date(this.now()).toISOString(),request.workspaceId,origin.original.evidence.physical.childTaskId,origin.original.evidence.physical.checkout.path).changes;
        if(changed!==1){state='unknown';reason='原登记状态已变化，保留待核收据';}
      }
      const body={requestEventId:origin.original.id,intentDigest:origin.original.intentDigest,state,reason};
      workEvent(this.db,request.workId,request.workRunId,'workspace-cleanup-terminal','host',origin.original.id,{...body,receiptDigest:botCanonicalDigest(body)},this.now());
      return workspaceCleanupByKey(this.db,request.workId,request.clientRequestId)!;
    }).immediate();
    return this.journalView(result);
  }
}
