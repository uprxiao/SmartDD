import { randomUUID,createHash } from 'node:crypto';
import { realpathSync,statSync,readFileSync,openSync,fstatSync,closeSync,constants } from 'node:fs';
import { z } from 'zod';
import {
  botConfigStoredSchema,botDigestSchema,botInstanceIdSchema,botInstanceRevisionIdSchema,botInstanceStateSchema,
  botReferenceIdSchema,botReviewBindingSchema,botRevisionIdSchema,botRuleRevisionIdSchema,botTeamIdSchema,botTeamRulesSchema,botTemplateIdSchema,
} from '@shared/bot-config';
import {
  botConfirmationIdSchema,botLaunchCheckKeys,botLaunchCheckSchema,botLaunchLookupSchema,botLaunchReceiptIdSchema,
  botLaunchRejectReasonSchema,botLaunchSettleSchema,botLaunchStateSchema,botPlanRefSchema,botPrepareIdSchema,botPrepareWorkSchema,
  botPreflightProofSchema,botRequirementRevisionIdSchema,botSnapshotIdSchema,botWorkIdSchema,botWorkOriginScopeSchema,botWorkRunIdSchema,botWorkRunStateSchema,
  type BotLaunchCheck,type BotLaunchRejectReason,type BotPreflightProof,type BotPrepareWork,type BotWorkOriginScope,
} from '@shared/bot-work';
import { botCanonicalDigest } from './content-store';
import { BotWorkService,workOriginId } from './work-service';
import { BotTeamService } from './team-service';
import { rejectPrepared,workEvent } from './work-ledger';
import type { LaunchClockSample } from './launch-clock';

const launchRow=z.object({
  id:botPrepareIdSchema,work_id:botWorkIdSchema,origin_kind:z.enum(['group','task']),origin_id:botReferenceIdSchema,
  client_request_id:botReferenceIdSchema,intent_digest:botDigestSchema,input_json:z.string(),
  expected_config_digest:botDigestSchema.nullable(),candidate_json:z.string().nullable(),candidate_digest:botDigestSchema.nullable(),
  checks_json:z.string(),prepared_at:z.number().int(),expires_at:z.number().int(),state:botLaunchStateSchema,
  receipt_id:botLaunchReceiptIdSchema.nullable(),reject_reason:botLaunchRejectReasonSchema.nullable(),settled_at:z.number().int().nullable(),
  work_run_id:botWorkRunIdSchema.nullable(),
});
type LaunchRow=z.infer<typeof launchRow>;
const pathIdentity=z.object({path:z.string(),device:z.string(),inode:z.string()}).strict();
const memberBinding=z.object({
  id:botInstanceIdSchema,state:botInstanceStateSchema,templateId:botTemplateIdSchema,templateRevisionId:botRevisionIdSchema,
  templateVersion:z.number().int().positive(),templateSavedAt:z.number(),
  revisionId:botInstanceRevisionIdSchema,revisionNumber:z.number().int().positive(),revisionSavedAt:z.number(),
  revisionDigest:botDigestSchema,config:botConfigStoredSchema,review:botReviewBindingSchema,
}).strict();
export const botExecutionCandidateSchema=z.object({
  project:z.object({id:botReferenceIdSchema,configVersion:z.number().int(),rulesPath:z.string().nullable()}).strict(),
  directory:z.object({registeredId:botReferenceIdSchema.nullable(),registered:pathIdentity.nullable(),actual:pathIdentity.nullable()}).strict(),
  projectRules:z.object({identity:pathIdentity,digest:botDigestSchema}).strict().nullable(),
  team:z.object({id:botTeamIdSchema,leadInstanceId:botInstanceIdSchema,configRevision:z.number().int().positive(),
    executionDigest:botDigestSchema,
    ruleRevision:z.object({id:botRuleRevisionIdSchema,number:z.number().int().positive(),savedAt:z.number(),rules:botTeamRulesSchema,digest:botDigestSchema}).strict(),
    allMemberBindings:z.array(memberBinding).min(1),
  }).strict(),
  requirement:z.object({revisionId:botRequirementRevisionIdSchema,digest:botDigestSchema,confirmationId:botConfirmationIdSchema}).strict(),
  selectedRoles:botPrepareWorkSchema.shape.selectedRoles,plan:botPlanRefSchema,proof:botPreflightProofSchema,
}).strict();
type ExecutionCandidate=z.infer<typeof botExecutionCandidateSchema>;
type ConfirmedWork=ReturnType<BotWorkService['confirmedForLaunch']>;
type ConfiguredTeam=ReturnType<BotTeamService['configuredTeamSnapshot']>;
export type BotPreflightContext={input:BotPrepareWork;work:ConfirmedWork;configuration:ConfiguredTeam;directory:ExecutionCandidate['directory'];rules:ExecutionCandidate['projectRules']};
/**
 * A host adapter reads trusted original evidence/permissions, not the UI or
 * model's assertions. No ready adapter is installed by default. Later native
 * admission and plan integration must provide these proofs and recheck them
 * synchronously at the same accept boundary.
 */
export interface BotPreflightAuthority {
  inspect(context:BotPreflightContext):BotPreflightProof;
  // Transfer ownership/seal the real PlanRevision and register actual admission
  // intent in this SAME SQLite transaction. No raw side effects before commit.
  accept(context:BotPreflightContext,runId:string,snapshotId:string,acceptedProof:BotPreflightProof):void;
}
const unavailableChecks=(message:string):BotLaunchCheck[]=>botLaunchCheckKeys.map(key=>({key,state:'blocked',expected:'由宿主核验实际运行与授权事实',actual:message.slice(0,4000),evidence:[]}));
const pathProof=(raw:string)=>{
  const path=realpathSync(raw),st=statSync(path,{bigint:true});
  if(!st.isDirectory())throw new Error('已登记工作目录不可用');
  return {path,device:String(st.dev),inode:String(st.ino)};
};
export function readProjectRules(raw:string|null){
  if(raw===null)return null;
  const path=realpathSync(raw),fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    const stat=fstatSync(fd,{bigint:true});
    if(!stat.isFile()||stat.size>2n*1024n*1024n)throw new Error('项目规则文件不可核');
    const bytes=readFileSync(fd),after=fstatSync(fd,{bigint:true});
    if(after.ino!==stat.ino||after.dev!==stat.dev||after.size!==stat.size||after.mtimeNs!==stat.mtimeNs||after.ctimeNs!==stat.ctimeNs||BigInt(bytes.length)!==stat.size)
      throw new Error('项目规则文件读取时发生变化');
    return {proof:{identity:{path,device:String(stat.dev),inode:String(stat.ino)},digest:createHash('sha256').update(bytes).digest('hex')},bytes};
  }finally{closeSync(fd);}
}
function rulesProof(raw:string|null):ExecutionCandidate['projectRules']{return readProjectRules(raw)?.proof??null;}
function executionConfiguration(candidate:ExecutionCandidate){
  // Exact revision/file references are frozen in candidate; presentation-only
  // revisions, clock, template's latest display version and unrelated teams
  // do NOT constitute drift. Actual authorization/evidence is evaluated again.
  return {
    projectId:candidate.project.id,directory:candidate.directory,projectRules:candidate.projectRules,
    team:candidate.team.executionDigest,requirement:candidate.requirement,selectedRoles:candidate.selectedRoles,plan:candidate.plan,
  };
}
function executionDigest(candidate:ExecutionCandidate){
  return botCanonicalDigest({...executionConfiguration(candidate),executionFactsDigest:candidate.proof.executionFactsDigest});
}
function compatibleProof(prepared:BotPreflightProof,actual:BotPreflightProof){
  return prepared.executionFactsDigest===actual.executionFactsDigest&&prepared.checks.every(before=>{
    const after=actual.checks.find(c=>c.key===before.key);
    return after&&(before.state===after.state||(before.state==='needs-confirmation'&&after.state==='verified'));
  });
}
type CandidateEvaluation=
 | {kind:'candidate';candidate:ExecutionCandidate;context:BotPreflightContext;digest:string;checks:BotLaunchCheck[]}
 | {kind:'blocked';reason:BotLaunchRejectReason;checks:BotLaunchCheck[]};
type Scope=BotWorkOriginScope;
export class BotLaunchService {
  constructor(private readonly works:BotWorkService,private readonly teams:BotTeamService,
    private readonly authority?:BotPreflightAuthority,private readonly ttlMs=15*60*1000){
    if(!Number.isSafeInteger(ttlMs)||ttlMs<=0||ttlMs>24*60*60*1000)throw new Error('启动准备时限无效');
  }
  private get db(){return this.works.sqlite;}
  private query(scope:Scope,requestId:string):LaunchRow|null{
    const raw=this.db.prepare('SELECT * FROM bot_launch_preparations WHERE origin_kind=? AND origin_id=? AND client_request_id=?').get(scope.origin.kind,workOriginId(scope.origin),requestId);
    if(!raw)return null;
    const row=launchRow.parse(raw);
    if(row.work_id!==scope.workId)throw new Error('启动原键已用于其他 Work');
    return row;
  }
  private row(id:string){return launchRow.parse(this.db.prepare('SELECT * FROM bot_launch_preparations WHERE id=?').get(id));}
  private original(row:LaunchRow){
    const input=botPrepareWorkSchema.parse(JSON.parse(row.input_json));
    if(botCanonicalDigest(input)!==row.intent_digest||input.workId!==row.work_id||input.origin.kind!==row.origin_kind||workOriginId(input.origin)!==row.origin_id||input.clientRequestId!==row.client_request_id)
      throw new Error('启动原输入摘要或归属不符');
    return input;
  }
  private candidate(row:LaunchRow){
    if(row.candidate_json===null||row.candidate_digest===null||row.expected_config_digest===null)throw new Error('启动缺少可靠配置快照');
    const value=botExecutionCandidateSchema.parse(JSON.parse(row.candidate_json));
    if(botCanonicalDigest(value)!==row.candidate_digest||executionDigest(value)!==row.expected_config_digest)throw new Error('启动快照摘要不符');
    const input=this.original(row);
    if(value.project.id!==input.projectId||value.team.id!==input.teamId||value.requirement.revisionId!==input.requirementRevisionId||
       value.requirement.digest!==input.requirementDigest||value.requirement.confirmationId!==input.confirmationId||
       botCanonicalDigest(value.plan)!==botCanonicalDigest(input.plan)||botCanonicalDigest(value.selectedRoles)!==botCanonicalDigest(input.selectedRoles))
      throw new Error('启动快照与原意图不符');
    return value;
  }
  private view(row:LaunchRow){
    const original=this.original(row),checks=z.array(botLaunchCheckSchema).parse(JSON.parse(row.checks_json));
    if(row.candidate_json!==null&&botCanonicalDigest(this.candidate(row).proof.checks)!==botCanonicalDigest(checks))throw new Error('预检诊断与原快照不符');
    if(row.state==='prepared'&&(row.receipt_id||row.reject_reason||row.settled_at!==null||row.work_run_id))throw new Error('准备账终态字段冲突');
    if(row.state!=='prepared'&&(!row.receipt_id||row.settled_at===null))throw new Error('原终结收据缺失');
    if(row.state==='rejected'&&(!row.reject_reason||row.work_run_id))throw new Error('拒绝账与 Run 冲突');
    let settlementChecks:BotLaunchCheck[]|null=null;
    if(row.state==='rejected'){
      const event=this.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_id=? AND kind='launch-rejected' AND causation_id=? ORDER BY rowid DESC LIMIT 1").get(row.work_id,row.id) as {payload_json:string}|undefined;
      if(event){
        const payload=z.object({receiptId:botLaunchReceiptIdSchema,reason:botLaunchRejectReasonSchema,actualChecks:z.array(botLaunchCheckSchema).optional()}).parse(JSON.parse(event.payload_json));
        if(payload.receiptId!==row.receipt_id||payload.reason!==row.reject_reason)throw new Error('实际拒绝诊断与原终结收据不符');
        settlementChecks=payload.actualChecks??null;
      }
    }
    let run:null|{id:string;state:z.infer<typeof botWorkRunStateSchema>;version:number;snapshotId:string}=null;
    if(row.state==='accepted'){
      if(!row.work_run_id||row.reject_reason)throw new Error('受理账与拒绝冲突');
      const r=z.object({id:botWorkRunIdSchema,state:botWorkRunStateSchema,version:z.number().int().positive(),snapshot_id:botSnapshotIdSchema,
        launch_receipt_id:botLaunchReceiptIdSchema}).parse(this.db.prepare('SELECT id,state,version,snapshot_id,launch_receipt_id FROM bot_work_runs WHERE id=? AND work_id=? AND launch_id=?').get(row.work_run_id,row.work_id,row.id));
      if(r.launch_receipt_id!==row.receipt_id)throw new Error('受理运行收据不符');
      const snapshot=z.object({execution_digest:botDigestSchema,digest:botDigestSchema,snapshot_json:z.string()}).parse(this.db.prepare('SELECT execution_digest,digest,snapshot_json FROM bot_team_execution_snapshots WHERE id=? AND work_run_id=? AND team_id=?').get(r.snapshot_id,r.id,original.teamId));
      const candidate=botExecutionCandidateSchema.parse(JSON.parse(snapshot.snapshot_json));
      const prepared=this.candidate(row),{proof:acceptedProof,...acceptedConfiguration}=candidate,{proof:preparedProof,...preparedConfiguration}=prepared;
      if(snapshot.execution_digest!==row.expected_config_digest||botCanonicalDigest(candidate)!==snapshot.digest||executionDigest(candidate)!==snapshot.execution_digest||
        botCanonicalDigest(acceptedConfiguration)!==botCanonicalDigest(preparedConfiguration)||!compatibleProof(preparedProof,acceptedProof)||
        acceptedProof.checks.some(c=>c.state==='blocked'||c.state==='needs-confirmation'))throw new Error('受理快照或摘要不符');
      run={id:r.id,state:r.state,version:r.version,snapshotId:r.snapshot_id};
    }
    // Receipt identity/outcome remains immutable; current Run state is a separate projection.
    return {prepareId:row.id,clientRequestId:row.client_request_id,origin:original.origin,workId:row.work_id,intentDigest:row.intent_digest,
      expectedConfigDigest:row.expected_config_digest,requirementRevisionId:original.requirementRevisionId,plan:original.plan,checks,settlementChecks,
      preparedAt:row.prepared_at,expiresAt:row.expires_at,state:row.state,
      receipt:row.receipt_id&&row.settled_at!==null?{id:row.receipt_id,state:row.state,settledAt:row.settled_at,reason:row.reject_reason,workRunId:row.work_run_id}:null,
      run};
  }
  private settleTime(row:LaunchRow,sample:LaunchClockSample){
    if(row.state==='prepared'&&(!sample.trusted||sample.time>=row.expires_at)){
      rejectPrepared(this.db,row.id,sample.trusted?'expired':'clock-unverified',sample);
      return this.row(row.id);
    }
    return row;
  }
  private evaluate(d:BotPrepareWork):CandidateEvaluation{
    let work:ConfirmedWork;
    try{work=this.works.confirmedForLaunch(d);}catch{return {kind:'blocked',reason:'confirmation-mismatch',checks:unavailableChecks('当前 Work、原入口、目录或需求确认不可核')};}
    if(work.requirement.id!==d.requirementRevisionId||work.requirement.digest!==d.requirementDigest||work.confirmation.id!==d.confirmationId)
      return {kind:'blocked',reason:'confirmation-mismatch',checks:unavailableChecks('原需求确认稿与当前有效版本不符')};
    let configuration:ConfiguredTeam,directory:ExecutionCandidate['directory'],rules:ExecutionCandidate['projectRules'];
    try{
      configuration=this.teams.configuredTeamSnapshot({projectId:d.projectId,teamId:d.teamId});
      const registered=work.directory?pathProof(work.directory.path):null;
      directory={registeredId:work.directory?.id??null,registered,actual:work.originalTask?pathProof(work.originalTask.cwd):registered};
      rules=rulesProof(configuration.project.rulesPath);
      if(!configuration.team.leadInstanceId||configuration.team.blockingDiagnostics.length)
        throw new Error(configuration.team.blockingDiagnostics.join('；')||'当前负责人不可用');
      for(const role of d.selectedRoles){
        const member=configuration.team.members.find(m=>m.id===role.instanceId);
        if(!member||member.state!=='active'||!member.revision.config.roleKeys.includes(role.roleKey))throw new Error('显式角色选择不属于当前可用成员');
      }
    }catch(error){return {kind:'blocked',reason:'configuration-unavailable',checks:unavailableChecks(error instanceof Error?error.message:'实际配置不可核')};}
    const context={input:d,work,configuration,directory,rules};
    let proof:BotPreflightProof;
    try{
      proof=this.authority?botPreflightProofSchema.parse(this.authority.inspect(context)):
        {executionFactsDigest:botCanonicalDigest('native-preflight-not-integrated'),checks:unavailableChecks('尚无真实计划、原生能力与授权适配，不能开始正式 WorkRun')};
    }catch{return {kind:'blocked',reason:'preflight-blocked',checks:unavailableChecks('宿主实际预检证据无法核验')};}
    try{
      const candidate=botExecutionCandidateSchema.parse({
        project:configuration.project,directory,projectRules:rules,team:{
          id:configuration.team.id,leadInstanceId:configuration.team.leadInstanceId,configRevision:configuration.team.configRevision,
          executionDigest:configuration.team.executionDigest,ruleRevision:configuration.team.ruleRevision,allMemberBindings:configuration.bindings,
        },requirement:{revisionId:work.requirement.id,digest:work.requirement.digest,confirmationId:work.confirmation.id},
        selectedRoles:d.selectedRoles,plan:d.plan,proof,
      });
      return {kind:'candidate',candidate,context,digest:executionDigest(candidate),checks:proof.checks};
    }catch{return {kind:'blocked',reason:'configuration-unavailable',checks:unavailableChecks('全团队执行配置引用不完整')};}
  }
  prepareWork(input:unknown){
    const parsed=botPrepareWorkSchema.parse(input),d={...parsed,selectedRoles:[...parsed.selectedRoles].sort((a,b)=>a.roleKey<b.roleKey?-1:a.roleKey>b.roleKey?1:0)};
    const result=this.db.transaction(()=>{
      // A bad origin never gets a row or reserves someone else's key.
      this.works.authorized(d);
      const intentDigest=botCanonicalDigest(d),sample=this.works.clock.sample();
      const existing=this.query(d,d.clientRequestId);
      if(existing){
        if(this.original(existing).projectId!==d.projectId||existing.intent_digest!==intentDigest)throw new Error('启动原键已用于其他意图');
        return {value:this.view(this.settleTime(existing,sample))};
      }
      const history=z.array(launchRow).parse(this.db.prepare('SELECT * FROM bot_launch_preparations WHERE work_id=? ORDER BY rowid DESC').all(d.workId));
      const latest=history[0];
      if(latest){
        // Must explicitly acknowledge the ORIGINAL rejected/no-run receipt.
        // Expiry or lost withdrawal alone cannot authorize a different key.
        const settled=this.settleTime(latest,sample);
        if(settled.state!=='rejected'||settled.work_run_id||!settled.receipt_id||d.previousRejectedReceiptId!==settled.receipt_id)
          return {error:'请先核实原准备的终结拒绝收据，无 Run 才可换键重新预检'} as const;
      }else if(d.previousRejectedReceiptId!==null)throw new Error('没有可核实的前次拒绝收据');
      const expires=sample.time+this.ttlMs;
      if(!Number.isSafeInteger(expires))throw new Error('无法核验启动截止时间');
      const id=botPrepareIdSchema.parse(randomUUID());
      const evaluated=sample.trusted?this.evaluate(d):{kind:'blocked',reason:'clock-unverified',checks:unavailableChecks('宿主启动时间不可核')} as const;
      const candidate=evaluated.kind==='candidate'?evaluated.candidate:null;
      const hardBlock=evaluated.kind==='blocked'?evaluated.reason:evaluated.checks.some(c=>c.state==='blocked')?'preflight-blocked':null;
      this.db.prepare('INSERT INTO bot_launch_preparations(id,work_id,origin_kind,origin_id,client_request_id,intent_digest,input_json,expected_config_digest,candidate_json,candidate_digest,checks_json,prepared_at,expires_at,state) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(id,d.workId,d.origin.kind,workOriginId(d.origin),d.clientRequestId,intentDigest,JSON.stringify(d),
          evaluated.kind==='candidate'?evaluated.digest:null,candidate?JSON.stringify(candidate):null,candidate?botCanonicalDigest(candidate):null,
          JSON.stringify(evaluated.checks),sample.time,expires,'prepared');
      workEvent(this.db,d.workId,null,'launch-prepared','host',id,{intentDigest,expiresAt:expires,expectedConfigDigest:evaluated.kind==='candidate'?evaluated.digest:null},sample.time);
      const settledSample=this.works.clock.sample();
      if(hardBlock)rejectPrepared(this.db,id,hardBlock,settledSample,'host',evaluated.checks);
      return {value:this.view(this.settleTime(this.row(id),settledSample))};
    }).immediate();
    // Preserve an original expiration discovered during an invalid new-key
    // request; it must not be rolled back by the error returned to the caller.
    if('error' in result)throw new Error(result.error);
    return result.value;
  }
  getLaunchReceipt(input:unknown){
    const d=botLaunchLookupSchema.parse(input);
    return this.db.transaction(()=>{
      this.works.authorized(d);const existing=this.query(d,d.clientRequestId);
      return existing?this.view(this.settleTime(existing,this.works.clock.sample())):null;
    }).immediate();
  }
  listLaunchPreparations(input:unknown){
    const d=botWorkOriginScopeSchema.parse(input);
    return this.db.transaction(()=>{
      this.works.authorized(d);const sample=this.works.clock.sample();
      return z.array(launchRow).parse(this.db.prepare('SELECT * FROM bot_launch_preparations WHERE work_id=? AND origin_kind=? AND origin_id=? ORDER BY rowid DESC').all(d.workId,d.origin.kind,workOriginId(d.origin))).map(row=>this.view(this.settleTime(row,sample)));
    }).immediate();
  }
  frozenMembers(input:unknown){
    const d=botWorkOriginScopeSchema.parse(input),work=this.works.getWork(d);
    if(!work.run)return null;
    const row=z.object({snapshot_json:z.string(),digest:botDigestSchema,execution_digest:botDigestSchema}).parse(this.db.prepare(
      'SELECT s.snapshot_json,s.digest,s.execution_digest FROM bot_team_execution_snapshots s JOIN bot_work_runs r ON r.snapshot_id=s.id AND r.id=s.work_run_id WHERE r.id=? AND r.work_id=? AND r.project_id=? AND r.team_id=?').get(work.run.id,work.id,d.projectId,d.teamId));
    const snapshot=botExecutionCandidateSchema.parse(JSON.parse(row.snapshot_json));
    if(snapshot.project.id!==d.projectId||snapshot.team.id!==d.teamId||botCanonicalDigest(snapshot)!==row.digest||executionDigest(snapshot)!==row.execution_digest)
      throw new Error('原工作冻结团队快照身份或摘要不符');
    return {workRunId:work.run.id,snapshotDigest:row.digest,configRevision:snapshot.team.configRevision,executionDigest:snapshot.team.executionDigest,ruleRevision:snapshot.team.ruleRevision,
      members:snapshot.team.allMemberBindings.map(m=>({id:m.id,state:m.state,name:m.config.name,model:m.config.model,revisionId:m.revisionId,revisionNumber:m.revisionNumber,templateVersion:m.templateVersion,roleKeys:m.config.roleKeys,review:m.review}))};
  }
  private settleInput(input:unknown){
    const d=botLaunchSettleSchema.parse(input);this.works.authorized(d);
    const row=this.query(d,d.clientRequestId);
    if(!row||row.id!==d.prepareId||row.intent_digest!==d.intentDigest)throw new Error('原准备身份或意图摘要不符');
    this.original(row);
    return {row,sample: this.works.clock.sample()};
  }
  withdrawPreparation(input:unknown){
    return this.db.transaction(()=>{
      const {row,sample}=this.settleInput(input);const current=this.settleTime(row,sample);
      if(current.state==='prepared')rejectPrepared(this.db,row.id,'withdrawn',sample,'local-user');
      return this.view(this.row(row.id));
    }).immediate();
  }
  acceptWork(input:unknown){
    const receipt=this.db.transaction(()=>{
      const {row,sample}=this.settleInput(input),current=this.settleTime(row,sample);
      if(current.state!=='prepared')return this.view(current);
      const original=this.original(current),frozen=this.candidate(current);
      const actual=this.evaluate(original);
      if(actual.kind==='blocked'){
        rejectPrepared(this.db,row.id,actual.reason,sample,'host',actual.checks);return this.view(this.row(row.id));
      }
      if(botCanonicalDigest(executionConfiguration(actual.candidate))!==botCanonicalDigest(executionConfiguration(frozen))){
        rejectPrepared(this.db,row.id,'configuration-drift',sample,'host',actual.checks);return this.view(this.row(row.id));
      }
      if(actual.checks.some(c=>c.state==='blocked')){
        rejectPrepared(this.db,row.id,'preflight-blocked',sample,'host',actual.checks);return this.view(this.row(row.id));
      }
      if(actual.digest!==current.expected_config_digest||!compatibleProof(frozen.proof,actual.candidate.proof)){
        rejectPrepared(this.db,row.id,'configuration-drift',sample,'host',actual.checks);return this.view(this.row(row.id));
      }
      if(actual.checks.some(c=>c.state==='needs-confirmation'))return this.view(this.settleTime(current,this.works.clock.sample()));
      const acceptTime=this.works.clock.sample(),atBoundary=this.settleTime(current,acceptTime);
      if(atBoundary.state!=='prepared')return this.view(atBoundary);
      // The immutable prepared candidate remains the accepted execution version,
      // even if display-only configuration has subsequently been edited.
      if(!this.authority)throw new Error('缺少真实宿主受理适配');
      const runId=botWorkRunIdSchema.parse(randomUUID()),snapshotId=botSnapshotIdSchema.parse(randomUUID()),receiptId=botLaunchReceiptIdSchema.parse(randomUUID());
      this.db.prepare('INSERT INTO bot_work_runs(id,work_id,project_id,team_id,launch_id,launch_receipt_id,confirmation_id,requirement_revision_id,requirement_digest,snapshot_id,current_plan_revision_id,current_plan_digest,state,version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(runId,row.work_id,original.projectId,original.teamId,row.id,receiptId,original.confirmationId,original.requirementRevisionId,original.requirementDigest,snapshotId,original.plan.id,original.plan.digest,'awaiting-continue',1,acceptTime.time);
      const acceptedSnapshot={...frozen,proof:actual.candidate.proof};
      this.db.prepare('INSERT INTO bot_team_execution_snapshots(id,work_run_id,team_id,execution_digest,snapshot_json,digest,created_at) VALUES(?,?,?,?,?,?,?)')
        .run(snapshotId,runId,original.teamId,current.expected_config_digest,JSON.stringify(acceptedSnapshot),botCanonicalDigest(acceptedSnapshot),acceptTime.time);
      this.authority.accept(actual.context,runId,snapshotId,acceptedSnapshot.proof);
      const updated=this.db.prepare("UPDATE bot_launch_preparations SET state='accepted',receipt_id=?,settled_at=?,work_run_id=? WHERE id=? AND state='prepared'").run(receiptId,acceptTime.time,runId,row.id);
      const work=this.db.prepare("UPDATE bot_works SET state='accepted' WHERE id=? AND state='confirmed' AND current_revision_id=? AND confirmation_id=?").run(row.work_id,original.requirementRevisionId,original.confirmationId);
      if(updated.changes!==1||work.changes!==1)throw new Error('启动受理版本冲突');
      workEvent(this.db,row.work_id,runId,'launch-accepted','host',row.id,{receiptId,snapshotId,plan:original.plan,confirmationId:original.confirmationId},acceptTime.time);
      return this.view(this.row(row.id));
    }).immediate();
    if(receipt.state==='accepted'&&receipt.run)try{this.afterAccepted?.(receipt.run.id);}catch{/* Preserve the original accepted receipt. */}
    return receipt;
  }
  private afterAccepted?:(runId:string)=>void;
  attachAcceptedListener(listener:NonNullable<BotLaunchService['afterAccepted']>){if(this.afterAccepted)throw new Error('原受理事件已接线');this.afterAccepted=listener;}
}
