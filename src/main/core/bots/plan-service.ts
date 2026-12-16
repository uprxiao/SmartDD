import type { OfficialBotMethods } from './official-methods';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { botDigestSchema,botInstanceIdSchema,botTeamIdSchema,botReferenceIdSchema } from '@shared/bot-config';
import { botWorkIdSchema,botPlanRevisionIdSchema,botRequirementRevisionIdSchema,botWorkRunIdSchema,botPlanRefSchema,type BotLaunchCheck } from '@shared/bot-work';
import { botPlanSubmissionSchema,botPlanDocumentSchema,botPlanDiagnosticSchema,botPlanStateSchema,botPlanItemStateSchema,
  botPlanScopeSchema,botPlanNodeKey,botPlanTaskSchema,botPlanTicketSchema,botPlanNodeRefSchema,botPlanQualityCheckSchema,
  type BotPlanActor,type BotPlanDocument,type BotPlanDiagnostic } from '@shared/bot-plan';
import { BotWorkService } from './work-service';
import { BotTeamService } from './team-service';
import { BotActorService,type ActualBotActor } from './actor-service';
import { validateBotPlan,type PlanValidationContext } from './plan-validation';
import { verificationManifestPlanKeys } from './software-verification-manifest';
import { botCanonicalDigest } from './content-store';
import { workEvent } from './work-ledger';
import type { BotPreflightContext } from './launch-service';

const revisionRow=z.object({
  id:botPlanRevisionIdSchema,work_id:botWorkIdSchema,ordinal:z.number().int().positive(),state:botPlanStateSchema,
  source_actor_id:z.string().uuid(),source_task_id:botReferenceIdSchema,source_run_id:botReferenceIdSchema,source_turn_id:botReferenceIdSchema,
  client_request_id:botReferenceIdSchema,intent_digest:botDigestSchema,original_json:z.string(),document_json:z.string().nullable(),
  plan_digest:botDigestSchema.nullable(),diagnostics_json:z.string(),requirement_revision_id:botRequirementRevisionIdSchema,
  requirement_digest:botDigestSchema,config_digest:botDigestSchema,base_revision_id:botPlanRevisionIdSchema.nullable(),
  sealed_run_id:botWorkRunIdSchema.nullable(),created_at:z.number().int(),sealed_at:z.number().int().nullable(),
});
type RevisionRow=z.infer<typeof revisionRow>;
const headRow=z.object({work_id:botWorkIdSchema,candidate_revision_id:botPlanRevisionIdSchema.nullable(),sealed_revision_id:botPlanRevisionIdSchema.nullable(),revision:z.number().int().positive()});
const nodeRow=z.object({plan_revision_id:botPlanRevisionIdSchema,node_key:z.string(),work_run_id:botWorkRunIdSchema,instance_id:botInstanceIdSchema,
  contract_json:z.string(),contract_digest:botDigestSchema,dependencies_json:z.string(),state:botPlanItemStateSchema,version:z.number().int().positive(),created_at:z.number().int()});
const nodeContractSchema=z.object({
  ref:botPlanNodeRefSchema,stageId:z.string(),task:z.union([botPlanTaskSchema,botPlanTicketSchema]),
  dependencies:z.array(z.string()),checks:z.array(botPlanQualityCheckSchema),
}).strict();
const runRow=z.object({id:botWorkRunIdSchema,work_id:botWorkIdSchema,project_id:botReferenceIdSchema,team_id:botTeamIdSchema,
  current_plan_revision_id:botPlanRevisionIdSchema,current_plan_digest:botDigestSchema,version:z.number().int().positive(),state:z.string(),ended_at:z.number().nullable()});
const latestRunScope=botPlanScopeSchema.extend({workRunId:botWorkRunIdSchema}).strict();
const planLookup=botPlanScopeSchema.extend({revisionId:botPlanRevisionIdSchema}).strict();
function planDigest(document:BotPlanDocument,requirementRevisionId:string,requirementDigest:string,configDigest:string){
  return botCanonicalDigest({document,requirementRevisionId,requirementDigest,configDigest});
}
const requestDigest=(workId:string,document:unknown)=>botCanonicalDigest({workId,document});

class PlanContractError extends Error {
  constructor(readonly diagnostics:BotPlanDiagnostic[]){
    super(`当前计划有 ${diagnostics.length} 项合同需要修订`);
  }
}

export class BotPlanService {
  constructor(private readonly works:BotWorkService,private readonly teams:BotTeamService,private readonly actors:BotActorService,
    private readonly now:()=>number=Date.now,private readonly officialMethods?:OfficialBotMethods){}
  private get db(){return this.works.sqlite;}
  private row(workId:string,id:string){
    const raw=this.db.prepare('SELECT * FROM bot_plan_revisions WHERE work_id=? AND id=?').get(workId,id);
    if(!raw)throw new Error('计划修订不存在或 Work 归属不符');return revisionRow.parse(raw);
  }
  private head(workId:string){
    const raw=this.db.prepare('SELECT * FROM bot_plan_heads WHERE work_id=?').get(workId);
    return raw?headRow.parse(raw):null;
  }
  private run(workId:string,runId:string){
    return runRow.parse(this.db.prepare('SELECT id,work_id,project_id,team_id,current_plan_revision_id,current_plan_digest,version,state,ended_at FROM bot_work_runs WHERE work_id=? AND id=?').get(workId,runId));
  }
  private view(row:RevisionRow){
    const original:unknown=JSON.parse(row.original_json);
    if(requestDigest(row.work_id,original)!==row.intent_digest)throw new Error('计划原始提交摘要不符');
    const diagnostics=z.array(botPlanDiagnosticSchema).parse(JSON.parse(row.diagnostics_json));
    const document=row.document_json===null?null:botPlanDocumentSchema.parse(JSON.parse(row.document_json));
    if((document===null)!==(row.plan_digest===null))throw new Error('计划结构和摘要不符');
    if(document&&planDigest(document,row.requirement_revision_id,row.requirement_digest,row.config_digest)!==row.plan_digest)
      throw new Error('计划结构摘要不符');
    if(row.state!=='rejected'&&(!document||!row.plan_digest||diagnostics.length))throw new Error('计划核验状态冲突');
    if(row.state==='sealed'&&(!row.sealed_run_id||row.sealed_at===null))throw new Error('缺正式计划封存收据');
    return {id:row.id,workId:row.work_id,ordinal:row.ordinal,state:row.state,document,original,diagnostics,digest:row.plan_digest,
      requirementRevisionId:row.requirement_revision_id,requirementDigest:row.requirement_digest,configDigest:row.config_digest,baseRevisionId:row.base_revision_id,
      source:{actorBindingId:row.source_actor_id,taskId:row.source_task_id,runId:row.source_run_id,turnId:row.source_turn_id,clientRequestId:row.client_request_id},
      createdAt:row.created_at,sealedAt:row.sealed_at,workRunId:row.sealed_run_id};
  }
  private stateFor(actor:ActualBotActor){
    const scope={projectId:actor.projectId,teamId:actor.teamId,workId:actor.workId};
    const work=this.works.hostWork(scope);
    let context:PlanValidationContext,configDigest:string,run:ReturnType<BotPlanService['run']>|null=null;
    if(actor.phase==='preparation'){
      const team=this.teams.getTeam({projectId:scope.projectId,teamId:scope.teamId});
      if(team.leadInstanceId!==actor.memberId||team.state!=='active')throw new Error('只有当前实际负责人可以提交该准备计划');
      context={requirement:work.requirement,team};configDigest=team.executionDigest;
    }else{
      if(!actor.workRunId||actor.nodeKey!==null)throw new Error('只有冻结负责人实际协调会话可以修订正式计划');
      run=this.run(actor.workId,actor.workRunId);
      if(run.ended_at!==null)throw new Error('正式工作已终结');
      const frozen=this.actors.snapshot(actor.workRunId,actor.workId);
      if(frozen.team.leadInstanceId!==actor.memberId)throw new Error('当前原生会话并非冻结负责人');
      context={requirement:work.requirement,team:{
        members:frozen.team.allMemberBindings.map(m=>({id:m.id,state:m.state,revision:{config:m.config,review:m.review}})),
        ruleRevision:frozen.team.ruleRevision,
      },verifyMethod:(id,hash)=>this.officialMethodError(id,hash,this.nodes(run!.current_plan_revision_id).some(n=>n.contract.task.methods.some(m=>m.capabilityId===id&&m.packageDigest===hash)))};configDigest=frozen.team.executionDigest;
    }
    return {work,context,configDigest,run};
  }
  private officialMethodError(id:string,hash:string,allowFrozen=false){
    if(!this.officialMethods?.owns(id))return null; // external/native package proof is a separate launch authority
    try{this.officialMethods.read(id,hash,allowFrozen);return null;}
    catch(error){return error instanceof Error?error.message:'官方完整方法包不可核';}
  }
  private contracts(document:BotPlanDocument,context:PlanValidationContext){
    const result=validateBotPlan(document,{...context,verifyMethod:context.verifyMethod??((id,hash)=>this.officialMethodError(id,hash))});
    const items=result.tasks.map(task=>{
      const key=botPlanNodeKey(task.ref),dependencies=result.dependencies.get(key)??[];
      const contract=nodeContractSchema.parse({ref:task.ref,task:task.task,stageId:task.stageId,dependencies,
        checks:document.checks.filter(check=>botPlanNodeKey(check.target.node)===key||botPlanNodeKey(check.reviewer)===key)});
      return {key,contract,digest:botCanonicalDigest(contract)};
    });
    return {diagnostics:result.diagnostics,items};
  }
  private nodes(revisionId:string){
    return z.array(nodeRow).parse(this.db.prepare('SELECT * FROM bot_plan_nodes WHERE plan_revision_id=? ORDER BY node_key').all(revisionId)).map(row=>{
      const contract=nodeContractSchema.parse(JSON.parse(row.contract_json));
      const dependencies=z.array(z.string()).parse(JSON.parse(row.dependencies_json));
      if(botPlanNodeKey(contract.ref)!==row.node_key||contract.task.ownerInstanceId!==row.instance_id||botCanonicalDigest(contract)!==row.contract_digest||
        botCanonicalDigest(dependencies)!==botCanonicalDigest(contract.dependencies))throw new Error('计划节点合同或依赖摘要不符');
      return {row,contract};
    });
  }
  private revisionDiagnostics(run:ReturnType<BotPlanService['run']>,next:ReturnType<BotPlanService['contracts']>):BotPlanDiagnostic[]{
    const diagnostics:BotPlanDiagnostic[]=[];
    const old=this.nodes(run.current_plan_revision_id),changedRequirement=this.approvedRequirementChange(run);
    for(const item of old){
      // Every issued/unknown or already fact-bearing node retains its original
      // task identity and contract. Rework of such a node is a separate
      // original-attempt/authorization path, not a renamed pending node.
      if(item.row.state==='pending')continue;
      const replacement=next.items.find(candidate=>candidate.key===item.row.node_key);
      if(!replacement||replacement.digest!==item.row.contract_digest){
        if(changedRequirement){
          const unsettled=this.db.prepare("SELECT 1 FROM bot_execution_attempts WHERE work_run_id=? AND node_key=? AND (settled_at IS NULL OR state='unknown')").get(run.id,item.row.node_key);
          // A confirmed business revision may retire an old node or adjust
          // its existing author's contract after real safe settlement. The
          // old exact plan/attempt is preserved and not re-issued.
          if(!unsettled&&['waiting-gate','complete','blocked','failed','cancelled'].includes(item.row.state)&&
            (!replacement||replacement.contract.task.ownerInstanceId===item.contract.task.ownerInstanceId))continue;
        }
        diagnostics.push({code:'issued-node-frozen',path:'entries.'+item.row.node_key,message:'已领取/有事实/待核节点不能在计划修订中改写或删除；须走原尝试与返工合同'});
      }
    }
    return diagnostics;
  }
  private approvedRequirementChange(run:ReturnType<BotPlanService['run']>){
    const scope={projectId:run.project_id,teamId:run.team_id,workId:run.work_id},current=this.works.hostWork(scope);
    const old=this.row(run.work_id,run.current_plan_revision_id);
    return old.requirement_revision_id!==current.requirement.id&&!this.works.hasPendingAcceptedChange(scope)&&this.works.isCurrentAcceptedChange(scope,run.id);
  }
  private affectedRequirementNodes(run:ReturnType<BotPlanService['run']>,items:ReturnType<BotPlanService['contracts']>['items']){
    if(!this.approvedRequirementChange(run))return new Set<string>();
    const old=this.nodes(run.current_plan_revision_id),affected=new Set<string>();
    for(const node of old)if(!items.some(n=>n.key===node.row.node_key&&n.digest===node.row.contract_digest))affected.add(node.row.node_key);
    for(const item of items)if(!old.some(n=>n.row.node_key===item.key))affected.add(item.key);
    for(let changed=true;changed;) {
      changed=false;
      for(const item of items)if(!affected.has(item.key)&&item.contract.dependencies.some(dep=>affected.has(dep))){affected.add(item.key);changed=true;}
    }
    return affected;
  }
  submitPlan(source:BotPlanActor,input:unknown){
    const d=botPlanSubmissionSchema.parse(input),original=JSON.stringify(d.document);
    if(original===undefined||Buffer.byteLength(original,'utf8')>512*1024)throw new Error('计划原件缺失或超过宿主可验证大小');
    const rawDocument:unknown=JSON.parse(original),intentDigest=requestDigest(d.workId,rawDocument);
    return this.db.transaction(()=>{
      const actor=this.actors.resolve(source);
      if(actor.workId!==d.workId)throw new Error('原生计划来源不属于本 Work');
      const state=this.stateFor(actor);
      const existing=this.db.prepare('SELECT * FROM bot_plan_revisions WHERE work_id=? AND source_task_id=? AND client_request_id=?').get(d.workId,actor.taskId,d.clientRequestId);
      if(existing){
        const row=revisionRow.parse(existing);
        if(row.source_actor_id!==actor.bindingId||row.intent_digest!==intentDigest)throw new Error('原计划请求键已用于其他意图');
        return this.view(row);
      }
      const previousRaw=this.db.prepare('SELECT * FROM bot_plan_revisions WHERE work_id=? ORDER BY ordinal DESC LIMIT 1').get(d.workId);
      const previous=previousRaw?revisionRow.parse(previousRaw):null;
      const parsed=botPlanDocumentSchema.safeParse(rawDocument);
      const diagnostics:BotPlanDiagnostic[]=parsed.success?[]:parsed.error.issues.map(issue=>({code:'schema-invalid',path:issue.path.map(String).join('.'),message:issue.message}));
      if(!state.work.confirmation||state.work.confirmation.requirementDigest!==state.work.requirement.digest)
        diagnostics.push({code:'requirement-unconfirmed',path:'requirement',message:'实际负责人尚未取得当前用户确认稿；计划不能受理'});
      if(state.run&&this.works.hasPendingAcceptedChange({projectId:actor.projectId,teamId:actor.teamId,workId:actor.workId}))
        diagnostics.push({code:'requirement-change-pending',path:'requirement',message:'存在原用户待确认需求变更；旧计划不能作为新的正式派发依据'});
      let document:BotPlanDocument|null=null,digest:string|null=null;
      const expectedBase=state.run?state.run.current_plan_revision_id:previous?.id??null;
      if(parsed.success){
        document=parsed.data;
        if(document.baseRevisionId!==expectedBase)diagnostics.push({code:'plan-base',path:'baseRevisionId',message:'计划修订未引用准确的原修订'});
        if(expectedBase!==null&&!document.revisionReason)diagnostics.push({code:'plan-reason',path:'revisionReason',message:'修订必须记录缘由及范围'});
        if(expectedBase===null&&document.revisionReason)diagnostics.push({code:'plan-reason',path:'revisionReason',message:'首稿不应冒充旧版修订'});
        if(!state.run&&state.work.confirmation&&state.work.requirement.attachments.some(a=>a.access==='verification-recipe')){
          try{
            const selectors=verificationManifestPlanKeys(this.works,{projectId:actor.projectId,teamId:actor.teamId,
              workId:actor.workId,origin:state.work.origin});
            state.context.softwareTargets=selectors?.map(s=>s.target);
          }catch{
            diagnostics.push({code:'software-manifest-invalid',path:'requirement',message:'当前确认稿的软件验证配方无法核对，请检查原配方附件。'});
          }
        }
        const result=this.contracts(document,state.context);diagnostics.push(...result.diagnostics);
        if(state.run)diagnostics.push(...this.revisionDiagnostics(state.run,result));
        digest=planDigest(document,state.work.requirement.id,state.work.requirement.digest,state.configDigest);
      }
      const id=botPlanRevisionIdSchema.parse(randomUUID()),time=this.now(),status=diagnostics.length?'rejected':'validated';
      this.db.prepare('INSERT INTO bot_plan_revisions(id,work_id,ordinal,state,source_actor_id,source_task_id,source_run_id,source_turn_id,client_request_id,intent_digest,original_json,document_json,plan_digest,diagnostics_json,requirement_revision_id,requirement_digest,config_digest,base_revision_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(id,d.workId,(previous?.ordinal??0)+1,status,actor.bindingId,actor.taskId,actor.runId,actor.turnId,d.clientRequestId,intentDigest,original,
          document?JSON.stringify(document):null,digest,JSON.stringify(diagnostics),state.work.requirement.id,state.work.requirement.digest,state.configDigest,document?.baseRevisionId??null,time);
      if(status==='validated'){
        const head=this.head(d.workId);
        if(head?.candidate_revision_id&&head.candidate_revision_id!==head.sealed_revision_id)
          this.db.prepare("UPDATE bot_plan_revisions SET state='superseded' WHERE id=? AND state='validated'").run(head.candidate_revision_id);
        this.db.prepare('INSERT INTO bot_plan_heads(work_id,candidate_revision_id,sealed_revision_id,revision) VALUES(?,?,NULL,1) ON CONFLICT(work_id) DO UPDATE SET candidate_revision_id=excluded.candidate_revision_id,revision=bot_plan_heads.revision+1').run(d.workId,id);
      }
      workEvent(this.db,d.workId,actor.workRunId,status==='validated'?'plan-candidate-validated':'plan-candidate-rejected','host',id,
        {originalActorBinding:actor.bindingId,originalTaskId:actor.taskId,originalRunId:actor.runId,originalTurnId:actor.turnId,planDigest:digest,diagnostics},time);
      return this.view(this.row(d.workId,id));
    }).immediate();
  }
  listPlans(input:unknown){const d=botPlanScopeSchema.parse(input);this.works.hostWork(d);
    return z.array(revisionRow).parse(this.db.prepare('SELECT * FROM bot_plan_revisions WHERE work_id=? ORDER BY ordinal DESC').all(d.workId)).map(row=>this.view(row));}
  getPlan(input:unknown){const d=planLookup.parse(input);this.works.hostWork(d);return this.view(this.row(d.workId,d.revisionId));}
  getCurrentPlan(input:unknown){const d=botPlanScopeSchema.parse(input);this.works.hostWork(d);const head=this.head(d.workId);
    const latest=this.db.prepare('SELECT * FROM bot_plan_revisions WHERE work_id=? ORDER BY ordinal DESC LIMIT 1').get(d.workId);
    return {candidate:head?.candidate_revision_id?this.view(this.row(d.workId,head.candidate_revision_id)):null,sealed:head?.sealed_revision_id?this.view(this.row(d.workId,head.sealed_revision_id)):null,latest:latest?this.view(revisionRow.parse(latest)):null};}

  private verifiedPlan(context:BotPreflightContext){
    const ref=context.input.plan,head=this.head(context.work.workId);
    if(!head||head.candidate_revision_id!==ref.id||head.sealed_revision_id!==null)throw new Error('不是当前实际负责人已核的启动计划');
    const row=this.row(context.work.workId,ref.id),plan=this.view(row);
    if(plan.state!=='validated'||!plan.document||plan.digest!==ref.digest||plan.requirementRevisionId!==context.work.requirement.id||
      plan.requirementDigest!==context.work.requirement.digest||plan.configDigest!==context.configuration.team.executionDigest)
      throw new Error('计划确认稿/团队配置或计划摘要已漂移');
    this.actors.checkPreparationSource(row.source_actor_id,row.work_id);
    const result=this.contracts(plan.document,{team:context.configuration.team,requirement:context.work.requirement});
    if(result.diagnostics.length)throw new PlanContractError(result.diagnostics);
    for(const selected of context.input.selectedRoles){
      if(result.items.some(n=>n.contract.task.roleKey===selected.roleKey&&n.contract.task.ownerInstanceId!==selected.instanceId))
        throw new Error('计划未使用实际显式选定成员');
    }
    return {row,plan,result};
  }
  checkForLaunch(context:BotPreflightContext):BotLaunchCheck{
    try{const p=this.verifiedPlan(context);
      return {key:'goal-and-plan',state:'verified',expected:'实际负责人当前计划、精确确认稿与实际组/票/约束',actual:'宿主结构核验已通过，尚非正式派发',evidence:[{id:p.plan.id,digest:context.input.plan.digest}]};
    }catch(error){
      return {key:'goal-and-plan',state:'blocked',expected:'实际负责人当前已核计划',actual:error instanceof Error?error.message:'计划不可核',evidence:[],
        ...(error instanceof PlanContractError?{planDiagnostics:error.diagnostics}:{})};
    }
  }
  private insertNodes(runId:string,revisionId:string,items:ReturnType<BotPlanService['contracts']>['items'],previous:ReturnType<BotPlanService['nodes']>=[],affected=new Set<string>()){
    const time=this.now(),put=this.db.prepare('INSERT INTO bot_plan_nodes(plan_revision_id,node_key,work_run_id,instance_id,contract_json,contract_digest,dependencies_json,state,version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)');
    for(const item of items){
      const old=affected.has(item.key)?undefined:previous.find(v=>v.row.node_key===item.key&&v.row.contract_digest===item.digest);
      put.run(revisionId,item.key,runId,item.contract.task.ownerInstanceId,JSON.stringify(item.contract),item.digest,JSON.stringify(item.contract.dependencies),old?.row.state??'pending',old?.row.version??1,old?.row.created_at??time);
    }
  }
  /** Called only inside the launch's serialized SQLite transaction; no
   * native task is created here. The durable frozen graph is the authority. */
  sealForRun(context:BotPreflightContext,runId:string){
    if(!this.db.inTransaction)throw new Error('计划封存必须与启动原收据同事务');
    const {row,plan,result}=this.verifiedPlan(context);
    const run=this.run(row.work_id,runId);
    if(run.current_plan_revision_id!==row.id||run.current_plan_digest!==plan.digest)throw new Error('正式 Run 与原确认计划不符');
    this.insertNodes(runId,row.id,result.items);
    const time=this.now();
    const revision=this.db.prepare("UPDATE bot_plan_revisions SET state='sealed',sealed_run_id=?,sealed_at=? WHERE id=? AND state='validated'").run(runId,time,row.id);
    const head=this.db.prepare('UPDATE bot_plan_heads SET sealed_revision_id=?,revision=revision+1 WHERE work_id=? AND candidate_revision_id=? AND sealed_revision_id IS NULL').run(row.id,row.work_id,row.id);
    if(revision.changes!==1||head.changes!==1)throw new Error('计划封存竞争');
    this.actors.promotePreparationLead(row.source_actor_id,row.work_id,runId);
    workEvent(this.db,row.work_id,run.id,'plan-sealed','host',row.id,{planDigest:plan.digest,nodeKeys:result.items.map(n=>n.key)},time);
  }
  applyRevision(source:BotPlanActor,rawRef:unknown){
    const ref=botPlanRefSchema.parse(rawRef);
    return this.db.transaction(()=>{
      const actor=this.actors.resolve(source),state=this.stateFor(actor);
      if(!state.run)throw new Error('尚无正式 WorkRun');
      const run=state.run,head=this.head(actor.workId),row=this.row(actor.workId,ref.id),plan=this.view(row);
      if(this.works.hasPendingAcceptedChange({projectId:actor.projectId,teamId:actor.teamId,workId:actor.workId}))throw new Error('原需求变更尚待本人确认');
      if(head?.sealed_revision_id!==run.current_plan_revision_id||head.candidate_revision_id!==ref.id||
        plan.state!=='validated'||!plan.document||plan.digest!==ref.digest||plan.baseRevisionId!==run.current_plan_revision_id||
        plan.requirementRevisionId!==state.work.requirement.id||plan.requirementDigest!==state.work.requirement.digest||plan.configDigest!==state.configDigest)
        throw new Error('修订不是当前正式 Work 的已核候选');
      const result=this.contracts(plan.document,state.context),diagnostics=[...result.diagnostics,...this.revisionDiagnostics(run,result)];
      if(diagnostics.length)throw new Error('正式计划当前不可修订：'+diagnostics.map(d=>d.code+':'+d.path).join('；'));
      const affected=this.affectedRequirementNodes(run,result.items);
      this.insertNodes(run.id,row.id,result.items,this.nodes(run.current_plan_revision_id),affected);
      const time=this.now();
      this.db.prepare("UPDATE bot_plan_revisions SET state='superseded' WHERE id=? AND state='sealed'").run(run.current_plan_revision_id);
      this.db.prepare("UPDATE bot_plan_revisions SET state='sealed',sealed_run_id=?,sealed_at=? WHERE id=? AND state='validated'").run(run.id,time,row.id);
      const updated=this.db.prepare('UPDATE bot_work_runs SET current_plan_revision_id=?,current_plan_digest=?,version=version+1 WHERE id=? AND current_plan_revision_id=? AND version=?').run(row.id,plan.digest,run.id,run.current_plan_revision_id,run.version);
      const changed=this.db.prepare('UPDATE bot_plan_heads SET sealed_revision_id=?,revision=revision+1 WHERE work_id=? AND sealed_revision_id=? AND candidate_revision_id=?').run(row.id,actor.workId,run.current_plan_revision_id,row.id);
      if(updated.changes!==1||changed.changes!==1)throw new Error('正式计划修订竞争');
      workEvent(this.db,actor.workId,run.id,'plan-revised','host',row.id,{previousRevisionId:run.current_plan_revision_id,planDigest:plan.digest,reason:plan.document.revisionReason,affectedRequirementNodes:[...affected]},time);
      return this.view(this.row(actor.workId,row.id));
    }).immediate();
  }
  hostRun(workRunId:string){
    const raw=this.db.prepare('SELECT id,work_id,project_id,team_id,current_plan_revision_id,current_plan_digest,version,state,ended_at FROM bot_work_runs WHERE id=?').get(workRunId);
    if(!raw)throw new Error('正式 WorkRun 不存在');
    const run=runRow.parse(raw),head=this.head(run.work_id),plan=this.view(this.row(run.work_id,run.current_plan_revision_id));
    if(head?.sealed_revision_id!==run.current_plan_revision_id||plan.state!=='sealed'||plan.digest!==run.current_plan_digest||!plan.document||plan.workRunId!==run.id)
      throw new Error('当前正式计划封存账不一致');
    const work=this.works.hostWork({workId:run.work_id,projectId:run.project_id,teamId:run.team_id});
    return {run,plan,work,nodes:this.nodes(run.current_plan_revision_id)};
  }
  hostNode(workRunId:string,nodeKey:string){
    const current=this.hostRun(workRunId),node=current.nodes.find(n=>n.row.node_key===nodeKey);
    if(!node)throw new Error('节点不属于当前正式 Work 计划');
    return {...current,node};
  }
  priorEquivalentVerificationPlan(current:ReturnType<BotPlanService['hostNode']>,previous:{id:string;digest:string;confirmationId:string}){
    const {run,plan,work,node}=current;
    if(plan.baseRevisionId!==previous.id||!plan.document)return null;
    const old=this.view(this.row(run.work_id,previous.id));
    if(old.state!=='superseded'||old.digest!==previous.digest||old.workRunId!==run.id||!old.document||old.configDigest!==plan.configDigest||
      !this.db.prepare(`SELECT 1 FROM bot_work_events WHERE work_id=? AND work_run_id=? AND kind='plan-revised' AND authority='host'
        AND causation_id=? AND json_extract(payload_json,'$.previousRevisionId')=? AND json_extract(payload_json,'$.planDigest')=?
        AND EXISTS(SELECT 1 FROM json_each(json_extract(payload_json,'$.affectedRequirementNodes')) WHERE value=?)`)
        .get(run.work_id,run.id,plan.id,old.id,plan.digest,node.row.node_key))return null;
    const scope={projectId:run.project_id,teamId:run.team_id,workId:run.work_id};
    if(plan.requirementRevisionId!==work.requirement.id||plan.requirementDigest!==work.requirement.digest||
      !this.works.confirmedWorkTypeChange(scope,run.id,previous.confirmationId,old.requirementRevisionId))return null;
    const normalize=(document:BotPlanDocument)=>{
      const {baseRevisionId,revisionReason,requirement,...body}=document;
      const inputs=(items:typeof node.contract.task.inputs)=>items.map(item=>item.kind==='requirement'&&
        item.revisionId===requirement.revisionId&&item.digest===requirement.digest?{kind:'requirement'}:item);
      return {...body,entries:body.entries.map(entry=>entry.kind==='task'?{...entry,inputs:inputs(entry.inputs)}:
        {...entry,tickets:entry.tickets.map(ticket=>({...ticket,inputs:inputs(ticket.inputs)}))})};
    };
    if(botCanonicalDigest(normalize(old.document))!==botCanonicalDigest(normalize(plan.document)))return null;
    const priorNode=this.nodes(old.id).find(n=>n.row.node_key===node.row.node_key);
    return priorNode?.row.instance_id===node.row.instance_id?{plan:old,node:priorNode}:null;
  }
  frozenDirectory(workRunId:string,workId:string){
    return this.actors.snapshot(workRunId,workId).directory;
  }
  listCurrentNodes(input:unknown){
    const d=latestRunScope.parse(input);this.works.hostWork(d);const run=this.run(d.workId,d.workRunId);
    if(run.project_id!==d.projectId||run.team_id!==d.teamId)throw new Error('运行不属于当前 Work');
    const head=this.head(d.workId);
    if(head?.sealed_revision_id!==run.current_plan_revision_id)throw new Error('运行计划指针不一致');
    return this.nodes(run.current_plan_revision_id).map(n=>({planRevisionId:run.current_plan_revision_id,ref:n.contract.ref,task:n.contract.task,stageId:n.contract.stageId,dependencies:n.contract.dependencies,
      nodeKey:n.row.node_key,digest:n.row.contract_digest,state:n.row.state,version:n.row.version}));
  }
}
