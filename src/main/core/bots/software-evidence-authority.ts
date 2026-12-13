import {lstat,mkdir,realpath} from 'node:fs/promises';
import {lstatSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {botContentRefSchema,botDigestSchema,botReferenceIdSchema} from '@shared/bot-config';
import {botEvidenceProofSchema,botReadSoftwareReportSchema,botVerifySoftwareSchema,type BotEvidenceProof} from '@shared/bot-execution';
import {botDeferredMissingSchema,botPlanNodeKey,type BotPlanActor} from '@shared/bot-plan';
import type {ActualBotActor} from './actor-service';
import type {BotArtifactRepository,BotArtifactView} from './artifact-repository';
import type {BotAttemptService,ExecutionAttemptRow} from './attempt-service';
import {botCanonicalDigest,type PreparedBotContent} from './content-store';
import type {BotEvidenceService,EvidenceAuthority} from './evidence-service';
import type {M14EvidenceAuthority} from './m14-evidence-authority';
import type {M14GitArtifactAuthority} from './m14-git-artifact-authority';
import type {BotNativeGitRegistration} from './native-git-registration';
import type {BotQualityService} from './quality-service';
import {assessSoftwareVerificationCases,SoftwareVerificationBlocked,softwareVerificationBlockedMessages,softwareVerificationBlockedReasonSchema,softwareVerificationCaseResultSchema} from './software-test-runner';
import {runApprovedSoftwareVerification,softwareVerificationRequiresPrivateCwd,type SoftwareVerificationRecipe} from './software-verification-runtime';
import type {SoftwareVerificationApprovals} from './software-verification-approvals';
import {readCoveredSoftwareCases,softwareCaseCoverageSchema} from './software-case-manifest';
import {readRecordedNodeCommand} from './software-author-command';
import {workEvent} from './work-ledger';
import {readArtifactSection} from './work-markdown';

const prefix='software-check:';
const started='software-verification-started',finished='software-verification-finished';
const same=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const sha256=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const oid=z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/);
const sourceSchema=z.object({taskId:botReferenceIdSchema,runId:botReferenceIdSchema,turnId:botReferenceIdSchema}).strict();
type Source=z.infer<typeof sourceSchema>;
type Verify=z.infer<typeof botVerifySoftwareSchema>;
const intentSchema=z.object({input:botVerifySoftwareSchema,source:sourceSchema,bindingId:z.string(),nativeBindingId:z.string(),generation:z.number().int(),
  contractDigest:botDigestSchema,approvalId:z.string().uuid(),approvalDigest:botDigestSchema,checkId:botDigestSchema,
  commit:oid,tree:oid,gitSourceDigest:botDigestSchema,environmentDigest:botDigestSchema.optional(),caseCoverage:softwareCaseCoverageSchema.optional()}).strict();
type Intent=z.infer<typeof intentSchema>;
// Keep exception text out of durable events. This optional stage only
// differentiates unknown outcomes that have no committed report.
const failureStage=z.enum(['before-run-check','root-ready','runner','report-validation','after-run-check',
  'content-prepare','final-check','content-register','receipt-write']);
const endSchema=z.object({intentDigest:botDigestSchema,status:z.enum(['pass','fail','blocked','unknown']),
  report:botContentRefSchema.nullable(),blockedReason:softwareVerificationBlockedReasonSchema.optional(),
  absentDependencies:z.array(z.object({key:botReferenceIdSchema,missing:z.array(botDeferredMissingSchema).min(1).max(64)}).strict()).min(1).max(128).optional(),
  failureStage:failureStage.optional()}).strict()
  .refine(value=>!value.absentDependencies||value.status==='pass'&&value.report!==null)
  .refine(value=>value.failureStage===undefined||value.status==='unknown'&&value.report===null)
  .refine(value=>value.blockedReason===undefined||value.status==='blocked'&&value.report===null);
type End=z.infer<typeof endSchema>;
const eventSchema=z.object({id:z.string().uuid(),causation_id:z.string(),payload_json:z.string(),persisted_at:z.number().int().nonnegative()});
const observerProcessSchema=z.object({id:z.string().min(1),candidate:botDigestSchema,observer:botDigestSchema,
  port:z.number().int().min(1).max(65535),candidateExit:z.number().int().min(0).max(255).nullable(),
  observerExit:z.number().int().min(0).max(255).nullable(),
}).strict();
const observerReportSchema=z.object({sourcesDigest:botDigestSchema,runs:z.array(z.object({
  cases:z.array(softwareVerificationCaseResultSchema).min(1).max(32),processes:z.array(observerProcessSchema).min(1).max(32),
}).strict()).min(1).max(2)}).strict();
const reportSchema=z.object({
  snapshot:z.object({commit:oid,tree:oid,contentsDigest:botDigestSchema,repositoryIdentityDigest:botDigestSchema,workspaceIdentityDigest:botDigestSchema}).strict(),
  recipeDigest:botDigestSchema,runtimeDigest:botDigestSchema,runtimeVersion:z.string().regex(/^v\d+\.\d+\.\d+$/),command:z.enum(['node-permission-macos-seatbelt','python-container-loopback','python-independent-observer']),
  environmentDigest:botDigestSchema.optional(),
  workingDirectory:z.literal('private-scratch').optional(),
  isolation:z.object({snapshotWritable:z.literal(false),originalReadable:z.literal(false),scratchRoundTrip:z.literal(true),tcpLoopbackDenied:z.literal(true).optional(),isolatedLoopback:z.literal(true).optional(),independentObserver:z.literal(true).optional()}).strict(),
  startedAt:z.number().int().nonnegative(),endedAt:z.number().int().nonnegative(),complete:z.boolean(),
  caseCoverage:softwareCaseCoverageSchema.optional(),observation:observerReportSchema.optional(),
  cases:z.array(softwareVerificationCaseResultSchema).max(32),
}).strict();
type Report=z.infer<typeof reportSchema>;

function status(report:Report,intent:Intent,recipe:SoftwareVerificationRecipe){
  if(report.snapshot.commit!==intent.commit||report.snapshot.tree!==intent.tree||report.recipeDigest!==botCanonicalDigest(recipe)||
    intent.environmentDigest!==undefined&&report.environmentDigest!==intent.environmentDigest||
    !same(report.caseCoverage??[],intent.caseCoverage??[])||report.startedAt>report.endedAt)
    throw Error('软件验证原始报告与已封存版本或获准配方不符');
  const command=!('runtime' in recipe)?'node-permission-macos-seatbelt':
    recipe.runtime==='python-container'?'python-container-loopback':'python-independent-observer';
  if(report.command!==command||!!report.isolation.isolatedLoopback!==('runtime' in recipe)||
    (report.workingDirectory==='private-scratch')!==softwareVerificationRequiresPrivateCwd(recipe)||
    !!report.isolation.independentObserver!==(command==='python-independent-observer')||
    report.isolation.isolatedLoopback&&report.isolation.tcpLoopbackDenied)
    throw Error('软件验证原始报告与获准执行器的隔离事实不符');
  if(!('runtime' in recipe)||recipe.runtime!=='python-observer'){
    if(report.observation)throw Error('软件自验报告不得携带独立观察结论');
    return assessSoftwareVerificationCases(report.cases,recipe.cases,report.complete);
  }
  const validation=report.observation;
  if(!validation||validation.runs.length!==recipe.runs||!same(validation.runs[0]?.cases,report.cases)||
    validation.sourcesDigest!==botCanonicalDigest({oracle:recipe.oracle,launcher:recipe.launcher}))
    throw Error('独立验证的冻结脚本或复验批次不符');
  const containers=new Set<string>();
  const outcomes=validation.runs.map(run=>{
    if(run.processes.length!==run.cases.length)throw Error('独立验证缺当前用例的实际容器收据');
    for(const [index,process] of run.processes.entries()){
      const result=run.cases[index];
      if(process.candidate===process.observer||containers.has(process.candidate)||containers.has(process.observer)||
        result?.id!==process.id||result.exitCode!==process.observerExit)throw Error('独立验证实际观察身份不符');
      containers.add(process.candidate);containers.add(process.observer);
    }
    return assessSoftwareVerificationCases(run.cases,recipe.cases,report.complete);
  });
  return outcomes.includes('unknown')?'unknown':outcomes.includes('fail')?'fail':'pass';
}

export class SoftwareEvidenceAuthority implements EvidenceAuthority{
  constructor(private readonly d:{attempts:BotAttemptService;artifacts:BotArtifactRepository;approvals:SoftwareVerificationApprovals;
    quality:BotQualityService;git:M14GitArtifactAuthority;root:string;
    verifyMissing?:(row:ExecutionAttemptRow,target:BotArtifactView,paths:readonly string[])=>void;
    authorCommands?:{native:M14EvidenceAuthority;evidence:BotEvidenceService;git:Pick<BotNativeGitRegistration,'observedCheckoutWrites'>}},private readonly now=Date.now){}
  private get db(){return this.d.artifacts.db;}
  private source(actor:ActualBotActor):Source{return {taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId};}
  private event(row:ExecutionAttemptRow,kind:string,column:'id'|'causation_id',value:string){
    const records=z.array(eventSchema).parse(this.db.prepare(`SELECT id,causation_id,payload_json,persisted_at FROM bot_work_events
      WHERE work_id=? AND work_run_id=? AND kind=? AND authority='host' AND ${column}=?`).all(row.work_id,row.work_run_id,kind,value));
    if(records.length>1)throw Error('原软件验证收据冲突');
    return records[0];
  }
  private approval(row:ExecutionAttemptRow,input:Verify,target:BotArtifactView){
    const approvals=this.d.approvals.forAttempt(row).filter(({approval})=>same(approval.check,input.check)&&
      botPlanNodeKey(approval.target.node)===target.nodeKey&&approval.target.outputKey===target.outputKey);
    if(approvals.length!==1||!target.gitProof||target.template.kind!=='implementation')throw Error('准确当前候选缺唯一已批准的软件验证配方');
    this.d.artifacts.assertInputsCurrent(row.work_run_id,this.d.attempts.inputs(row));
    this.d.artifacts.assertInputsCurrent(row.work_run_id,target.inputs);
    const approved=approvals[0],recipe=approved.approval.recipe;
    if(input.check.kind==='author-self-test'){
      if(target.attemptId!==row.id||target.authorId!==row.member_id||target.source.taskId!==row.agent_task_id||!('cases' in recipe))
        throw Error('软件自验必须由原实际实施作者对本人当前候选执行');
      return {...approved,recipe,caseCoverage:[]};
    }
    if(input.check.kind==='final-integration-test'){
      this.d.quality.assertFinalIntegrationSoftwareTarget(row,target,input.check.key);
      if(!('cases' in recipe))throw Error('延期的最终独立验证缺原获准的冻结用例');
      return {...approved,recipe,caseCoverage:[]};
    }
    const covered=this.d.quality.assertSoftwareTestAllowed(row,target,input.check.binding,input.check.dimension);
    if('cases' in recipe){
      const {bindings}=readCoveredSoftwareCases(covered,recipe.cases);
      return {...approved,recipe,caseCoverage:bindings};
    }
    const {caseSource:_caseSource,...runner}=recipe,{bindings,cases}=readCoveredSoftwareCases(covered);
    return {...approved,recipe:{...runner,cases},caseCoverage:bindings};
  }
  private candidate(row:ExecutionAttemptRow,input:Verify){
    const target=this.d.artifacts.exact(row.work_run_id,input.target,true),approval=this.approval(row,input,target);
    const scope=z.object({repo_root:z.string(),state:z.literal('ready')}).parse(this.db.prepare('SELECT repo_root,state FROM agent_workspaces WHERE workspace_id=? AND child_task_id=?')
      .get(target.gitProof!.workspaceId,target.source.taskId));
    const physical=lstatSync(scope.repo_root,{bigint:true});
    if(!physical.isDirectory()||realpathSync(scope.repo_root)!==approval.repository.path||
      String(physical.dev)!==approval.repository.device||String(physical.ino)!==approval.repository.inode)
      throw Error('该候选项目目录与受理时的软件快照权限不符');
    const original=this.d.git.historicalSource(target,approval.approval.projectId,approval.approval.teamId).after;
    if(original.commit!==target.gitProof!.commitSha)throw Error('该候选与原封存实际提交不符');
    return {approval,original};
  }
  canVerify(actor:ActualBotActor){
    try{
      const attempt=this.d.attempts.hostCurrentAttempt(actor);
      return !!attempt&&this.d.approvals.forAttempt(attempt.row).length>0;
    }catch{return false;}
  }
  canRetryBlockedEnvironment(row: ExecutionAttemptRow) {
    try {
      const blockages = this.d.quality.verificationRetryBlockages(row);
      if (!blockages) return false;
      const runtimes = new Map<string, {recipe:SoftwareVerificationRecipe;digest:string}>();
      for (const { target, binding, dimension, evidence } of blockages) {
        for (const receipt of evidence) {
          const ref = receipt.proof.originalOperationId;
          if (receipt.attemptId !== row.id || !this.owns(ref)) return false;
          const { intent, end } = this.operation(row, z.uuid().parse(ref.slice(prefix.length)));
          const check = intent.input.check;
          if (end?.status !== 'blocked' || !end.blockedReason ||
            !['sandbox-unavailable','runtime-dependency-missing','isolation-not-proven','private-scratch-unavailable'].includes(end.blockedReason) ||
            intent.input.attemptId !== row.id || intent.contractDigest !== row.contract_digest ||
            !same(intent.source, receipt.source) || !same(intent.input.target, target) ||
            check.kind !== 'actual-test' || check.dimension !== dimension || !same(check.binding, binding) ||
            botCanonicalDigest({ ref, intent, end }) !== receipt.proof.originalDigest) return false;

          const { approval, original } = this.candidate(row, intent.input);
          if (approval.id !== intent.approvalId || approval.digest !== intent.approvalDigest ||
            !same(approval.caseCoverage, intent.caseCoverage ?? []) || botCanonicalDigest(original) !== intent.gitSourceDigest) return false;
          const needsPrivateCwd=softwareVerificationRequiresPrivateCwd(approval.recipe);
          if(end.blockedReason==='private-scratch-unavailable'&&!needsPrivateCwd)return false;
          const environment=approval.environment;
          if(!environment||intent.environmentDigest!==undefined&&intent.environmentDigest!==environment.digest)return false;
          const matched=runtimes.get(environment.id);
          if(matched&&matched.digest!==environment.digest)return false;
          if(!matched||needsPrivateCwd)runtimes.set(environment.id,{recipe:approval.recipe,digest:environment.digest});
        }
      }
      for (const {recipe,digest} of runtimes.values()) this.d.approvals.probeApprovedEnvironment(recipe,digest);
      return runtimes.size > 0;
    } catch {
      return false;
    }
  }
  private checkIntent(actor:ActualBotActor,row:ExecutionAttemptRow,input:Verify){
    const {approval,original}=this.candidate(row,input),intent=intentSchema.parse({input,source:this.source(actor),bindingId:actor.bindingId,
      nativeBindingId:actor.nativeBindingId,generation:actor.generation,contractDigest:row.contract_digest,
      approvalId:approval.id,approvalDigest:approval.digest,checkId:botCanonicalDigest({attemptId:row.id,approvalId:approval.id,target:input.target}),
      commit:original.commit,tree:original.tree,gitSourceDigest:botCanonicalDigest(original),
      ...(approval.environment?{environmentDigest:approval.environment.digest}:{}),
      ...(approval.caseCoverage.length?{caseCoverage:approval.caseCoverage}:{})});
    return {approval,original,intent};
  }
  private request(row:ExecutionAttemptRow,clientRequestId:string){return 'software:'+botCanonicalDigest({attemptId:row.id,clientRequestId});}
  private operation(row:ExecutionAttemptRow,operationId:string){
    const open=this.event(row,started,'id',operationId);
    if(!open)throw Error('缺原软件验证启动收据');
    const intent=intentSchema.parse(JSON.parse(open.payload_json)),close=this.event(row,finished,'causation_id',open.id);
    const end=close?endSchema.parse(JSON.parse(close.payload_json)):null;
    if(end&&(end.intentDigest!==botCanonicalDigest(intent)||close!.persisted_at<open.persisted_at))throw Error('原软件验证终态收据不符');
    return {open,intent,close,end};
  }
  private receiptView(row:ExecutionAttemptRow,id:string){
    const {end}=this.operation(row,id);
    return {operationRef:prefix+id,status:end?.status??'unknown',settled:end!==null,
      ...(end?.blockedReason?{blockedReason:end.blockedReason}:{})};
  }
  async verify(source:BotPlanActor,raw:unknown,signal:AbortSignal){
    const input=botVerifySoftwareSchema.parse(raw);
    signal.throwIfAborted();
    const reservation=this.db.transaction(()=>{
      const {actor,row}=this.d.attempts.activate(source,input.attemptId,'verify-software'),request=this.request(row,input.clientRequestId);
      const prior=this.event(row,started,'causation_id',request);
      if(prior){
        const {intent}=this.operation(row,prior.id);
        if(!same(intent.input,input)||!same(intent.source,this.source(actor)))throw Error('原软件验证请求键用于其他实际意图');
        return {duplicate:true as const,view:this.receiptView(row,prior.id)};
      }
      const {approval,original,intent}=this.checkIntent(actor,row,input);
      if(this.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind=? AND authority='host' AND json_extract(payload_json,'$.checkId')=?")
        .get(row.work_run_id,started,intent.checkId))throw Error('该实际版本的软件验证已有原请求；查询原收据');
      workEvent(this.db,row.work_id,row.work_run_id,started,'host',request,intent,this.now());
      return {duplicate:false as const,row,approval,original,intent,id:this.event(row,started,'causation_id',request)!.id};
    }).immediate();
    if(reservation.duplicate)return {...reservation.view,duplicate:true};
    const {row,approval,original,intent,id}=reservation;
    const assertCurrent=()=>{
      const fresh=this.d.attempts.verifyActor(source,row.id,'verify-software');
      if(!same(this.checkIntent(fresh.actor,fresh.row,input).intent,intent))throw Error('当前软件验证的原角色、权限或候选已经变化');
      return fresh;
    };
    let report:PreparedBotContent|undefined,outcome:End['status']='unknown',blockedReason:End['blockedReason'];
    let stage:z.infer<typeof failureStage>='before-run-check',failedAt:End['failureStage'];
    try{
      assertCurrent();
      stage='root-ready';
      await mkdir(this.d.root,{recursive:true,mode:0o700});
      if(!(await lstat(this.d.root)).isDirectory())throw Error('软件验证私有根目录身份不符');
      const root=await realpath(this.d.root);
      stage='before-run-check';
      assertCurrent();
      if(!intent.environmentDigest)throw new SoftwareVerificationBlocked('isolation-not-proven');
      const owner=this.d.artifacts.owner(row.work_id);
      stage='runner';
      const rawReport=await runApprovedSoftwareVerification(root,original,approval.recipe,signal,intent.environmentDigest,
        ref=>this.d.artifacts.content.read(owner,'attachment',ref));
      stage='report-validation';
      const originalReport=reportSchema.parse({...rawReport,...(intent.caseCoverage?{caseCoverage:intent.caseCoverage}:{})});
      const observed=status(originalReport,intent,approval.recipe);
      stage='after-run-check';
      assertCurrent();
      stage='content-prepare';
      const bytes=Buffer.from(JSON.stringify(originalReport),'utf8');
      report=this.d.artifacts.content.prepare(owner,[{kind:'evidence',bytes}]);
      outcome=observed;
    }catch(error){
      if(error instanceof SoftwareVerificationBlocked){outcome='blocked';blockedReason=error.reason;}
      else failedAt=stage;
    }
    try{
      this.db.transaction(()=>{
        stage='final-check';
        const verified=report||outcome==='blocked'?assertCurrent():null;
        // Only the host can observe the absence of a frozen future input.
        // Persist it with the exact original check, never infer it on replay.
        const absentDependencies:NonNullable<End['absentDependencies']>=[];
        if(verified&&outcome==='pass'&&input.check.kind==='author-self-test'&&this.d.verifyMissing){
          const target=this.d.artifacts.exact(row.work_run_id,input.target,true);
          for(const {key,defer} of verified.current.node.contract.task.validation){
            if(!defer||defer.authoredOutputKey!==target.outputKey)continue;
            try{this.d.verifyMissing(row,target,defer.missing.map(item=>item.path));}
            catch{continue;} // No deferral. Preserve the independent self-test result.
            absentDependencies.push({key,missing:defer.missing});
          }
        }
        stage='content-register';
        if(report)this.d.artifacts.content.register(report);
        stage='receipt-write';
        workEvent(this.db,row.work_id,row.work_run_id,finished,'host',id,{intentDigest:botCanonicalDigest(intent),status:outcome,report:report?.objects[0].ref??null,
          ...(absentDependencies.length?{absentDependencies}:{}),
          ...(blockedReason?{blockedReason}:{}),...(failedAt?{failureStage:failedAt}:{})},this.now());
      }).immediate();
    }catch{
      if(report)this.d.artifacts.content.abort(report.operationId);
      this.db.transaction(()=>workEvent(this.db,row.work_id,row.work_run_id,finished,'host',id,{intentDigest:botCanonicalDigest(intent),status:'unknown',report:null,failureStage:stage},this.now())).immediate();
    }
    return {...this.receiptView(row,id),duplicate:false};
  }
  receipt(source:BotPlanActor,attemptId:string,clientRequestId:string){
    const {actor,row}=this.d.attempts.verifyActor(source,attemptId,'read-handoff');
    const ev=this.event(row,started,'causation_id',this.request(row,clientRequestId));
    if(!ev)return null;
    const {intent}=this.operation(row,ev.id);
    if(!same(this.source(actor),intent.source))throw Error('软件验证原收据不属于当前实际来源');
    return this.receiptView(row,ev.id);
  }
  private authorReportObservations(target:BotArtifactView,origin:ExecutionAttemptRow,intent:Intent){
    const adapters=this.d.authorCommands,seal=target.gitProof?.nativeCommand;
    if(!adapters||origin.id!==target.attemptId||intent.input.check.kind!=='author-self-test'||!seal?.reported.cwdDigest||
      !seal.item.firstObserved||!this.d.attempts.terminalVerified(origin))return {};
    const section=readArtifactSection('implementation',target.markdown,'selftest');
    if(!section)return {};
    const citations=[...section.matchAll(/(?<![\w:-])m14-item:[a-f0-9-]{36}(?![\w:-])/g)].map(match=>match[0]);
    if(!citations.length||citations.length>16||new Set(citations).size!==citations.length)return {};
    const {approval,recipe}=this.approval(origin,intent.input,target);
    if('runtime' in recipe||recipe.workingDirectory)return {};
    const source=this.d.git.historicalSource(target,approval.projectId,approval.teamId);
    const commitStarted=seal.item.firstObserved.sequence;
    const observations=citations.flatMap(operationRef=>{
      try{
        const registered=adapters.evidence.registeredOperation(target.workRunId,origin.id,operationRef);
        // A cited receipt can be registered after publication. The original
        // command still has to predate the native command sealing the commit.
        if(!registered||registered.proof.originalOperationId!==operationRef||!same(registered.source,target.source))return [];
        const found=adapters.native.registeredCommand(registered.source,origin,registered.proof);
        if(!found)return [];
        const {source:commandSource,item,reported,bodyDigest,originalDigest,snapshotAuthority,softwareVerdict}=found.observation;
        // The Git commit can be sealed from a private Git directory. The
        // approved Node case uses the original registered checkout.
        if(!same(commandSource,seal.source)||!item.firstObserved||item.terminalObserved.sequence>=commitStarted||
          reported.cwdDigest!==source.originalCheckoutDigest||reported.exitCode===null||reported.exitCode<0||reported.exitCode>255||
          !reported.outputDigest||reported.outputBytes===null||item.state!==item.receiptStatus||
          item.state!==(reported.exitCode===0?'completed':'failed'))return [];
        const invocation=readRecordedNodeCommand(found.text,recipe.entry);
        if(!invocation)return [];
        const cases=recipe.cases.filter(test=>test.stdin===''&&same(test.args,invocation.args));
        if(!cases.length)return [];
        const write=invocation.literalWrite;
        const literalWrite=write?{path:write.path,digest:sha256(write.bytes),bytes:write.bytes.length}:undefined;
        if(literalWrite&&!this.d.git.matchesChangedFile(source,literalWrite.path,literalWrite))return [];
        return [{operationRef,bodyDigest,originalDigest,entry:recipe.entry,caseIds:cases.map(test=>test.id),
          commandDigest:reported.commandDigest,reportedCwdDigest:reported.cwdDigest,exitCode:reported.exitCode,
          outputDigest:reported.outputDigest,outputBytes:reported.outputBytes,firstObserved:item.firstObserved,terminalObserved:item.terminalObserved,
          matchingExpectedExitAndCombinedOutputCaseIds:cases.filter(test=>test.expectedStderr===''&&reported.exitCode===test.expectedExitCode&&
            reported.outputDigest===sha256(test.expectedStdout)).map(test=>test.id),
          ...(literalWrite?{literalWrite:{path:literalWrite.path,digest:literalWrite.digest}}:{}),snapshotAuthority,softwareVerdict}];
      }catch{return [];}
    });
    if(!observations.length)return {};
    const authorCommandObservations=observations.sort((a,b)=>a.terminalObserved.sequence-b.terminalObserved.sequence);
    try{
      const paths=new Set([recipe.entry,...recipe.requiredFiles]);
      const authorFileWriteObservations=adapters.git.observedCheckoutWrites(origin,seal.source,source.originalCheckoutPath,seal.item.firstObserved.observedAt)
        .filter(write=>paths.has(write.path)&&this.d.git.matchesChangedFile(source,write.path,write));
      return {authorCommandObservations,...(authorFileWriteObservations.length?{authorFileWriteObservations}:{})};
    }catch{return {authorCommandObservations};}
  }
  readReport(source:BotPlanActor,raw:unknown){
    const input=botReadSoftwareReportSchema.parse(raw),{actor,row}=this.d.attempts.verifyActor(source,input.attemptId,'read-handoff');
    const target=this.d.artifacts.exact(row.work_run_id,input.target,true);
    const finalKeys=this.d.quality.assertSoftwareReportAccess(row,target);
    const ownedReport=(id:string)=>{
      const {intent,end}=this.operation(row,id),origin=this.d.attempts.row(intent.input.attemptId),check=intent.input.check;
      const allowed=finalKeys
        ?origin.id===row.id&&same(intent.source,this.source(actor))&&check.kind==='final-integration-test'&&finalKeys.includes(check.key)
        :origin.id===row.id||check.kind==='author-self-test'&&origin.id===target.attemptId;
      if(!end?.report||!same(intent.input.target,target.ref)||!allowed)
        throw Error('原软件报告不属于已获准的当前目标和尝试');
      const operationRef=prefix+id,proof=this.proof(intent.source,origin,operationRef);
      return {operationRef,proof,report:end.report,intent,origin};
    };
    if(input.operationRef===undefined){
      const records=z.array(z.string().uuid()).parse(this.db.prepare(`SELECT id FROM bot_work_events WHERE work_id=? AND work_run_id=?
        AND kind=? AND authority='host' AND json_extract(payload_json,'$.input.target.versionId')=? AND
        json_extract(payload_json,'$.input.attemptId') IN (?,?) ORDER BY seq DESC LIMIT 30`)
        .pluck().all(row.work_id,row.work_run_id,started,target.ref.versionId,row.id,finalKeys?row.id:target.attemptId));
      return {reports:records.flatMap(id=>{
        try{
          const {operationRef,proof,report,intent,origin}=ownedReport(id);
          let observations:ReturnType<SoftwareEvidenceAuthority['authorReportObservations']>={};
          if(!finalKeys&&row.id!==target.attemptId){
            try{observations=this.authorReportObservations(target,origin,intent);}catch{/* The original host report remains authoritative. */}
          }
          return [{operationRef,status:proof.observations[0].status,observedAt:proof.observedAt,bytes:report.bytes,digest:report.digest,...observations}];
        }catch{return [];}
      })};
    }
    if(!this.owns(input.operationRef))throw Error('原软件验证引用不符');
    const {report}=ownedReport(z.uuid().parse(input.operationRef.slice(prefix.length)));
    const bytes=this.d.artifacts.content.read(this.d.artifacts.owner(row.work_id),'evidence',report),offset=input.offset??0;
    if(offset>=bytes.length)throw Error('原软件报告读取位置越界');
    const end=Math.min(offset+32*1024,bytes.length);
    return {operationRef:input.operationRef,digest:report.digest,totalBytes:bytes.length,offset,base64:bytes.subarray(offset,end).toString('base64'),
      nextOffset:end<bytes.length?end:null};
  }
  owns(ref:string){return ref.startsWith(prefix);}
  private proof(source:Source,row:ExecutionAttemptRow,ref:string):BotEvidenceProof{
    if(!this.owns(ref))throw Error('原软件验证引用不符');
    const {intent,close,end}=this.operation(row,z.uuid().parse(ref.slice(prefix.length)));
    if(!end||!close||!same(source,intent.source)||intent.input.attemptId!==row.id||intent.contractDigest!==row.contract_digest||
      row.agent_task_id!==source.taskId||row.agent_run_id!==source.runId||row.agent_turn_id!==source.turnId)
      throw Error('原软件验证终态、实际来源或合同不可核');
    const target=this.d.artifacts.exact(row.work_run_id,intent.input.target,true),approval=this.approval(row,intent.input,target);
    if(target.gitProof?.commitSha!==intent.commit||approval.id!==intent.approvalId||approval.digest!==intent.approvalDigest||
      intent.environmentDigest!==undefined&&intent.environmentDigest!==approval.environment?.digest||
      !same(approval.caseCoverage,intent.caseCoverage??[]))
      throw Error('原软件验证的当前成果或权限已变化');
    if(end.report){
      const report=reportSchema.parse(JSON.parse(this.d.artifacts.content.read(this.d.artifacts.owner(row.work_id),'evidence',end.report).toString('utf8')));
      if(status(report,intent,approval.recipe)!==end.status)throw Error('软件验证原件与终态判据不符');
    }else if(end.status==='pass'||end.status==='fail')throw Error('软件验收明确结果缺原始报告');
    const check=intent.input.check,details={pass:'当前精确提交的冻结用例已按独立期望完成',fail:'当前精确提交的实际测试输出不符',blocked:'当前精确提交缺冻结验证的必要条件',unknown:'当前软件验证结果或原始收尾证据未知'};
    if(end.absentDependencies&&check.kind!=='author-self-test')throw Error('延期缺失事实不属于原作者自测');
    return botEvidenceProofSchema.parse({originalOperationId:ref,originalDigest:botCanonicalDigest({ref,intent,end}),observedAt:close.persisted_at,
      fullOutput:end.report?{ref:end.report.id,digest:end.report.digest,complete:end.status==='pass'||end.status==='fail'}:null,
      observations:[{kind:check.kind,
        key:check.kind==='actual-test'?check.dimension:check.key,target:target.ref,status:end.status,changeFact:null,
        detail:end.blockedReason?softwareVerificationBlockedMessages[end.blockedReason]:details[end.status]},
        ...(end.absentDependencies??[]).map(({key,missing})=>({kind:'validation-deferred',key,target:target.ref,
          status:'blocked',changeFact:null,deferredMissing:missing,detail:'原作者自测已通过，Git 提交和工作副本均缺冻结后票文件，等待独立集成终验'}))]});
  }
  resolve(actor:ActualBotActor,row:ExecutionAttemptRow,ref:string){
    if(actor.memberId!==row.member_id||actor.memberRevisionId!==row.member_revision_id||actor.workRunId!==row.work_run_id)throw Error('当前角色不可领用此软件证据');
    return this.proof(this.source(actor),row,ref);
  }
  verifyRetained(source:Source,row:ExecutionAttemptRow,proof:BotEvidenceProof){
    try{return same(this.proof(source,row,proof.originalOperationId),proof);}catch{return false;}
  }
}
