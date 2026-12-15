import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,mkdirSync,mkdtempSync,openSync,readdirSync,readFileSync,realpathSync,rmSync,type BigIntStats} from 'node:fs';
import {dirname,join,relative} from 'node:path';
import {z} from 'zod';
import {botProjectRelativePathSchema} from '@shared/bot-plan';
import type {BotGitCandidate} from '@shared/bot-execution';
import type {AgentStore} from '../agent/agent-store';
import {claimedWriterContinuation,interruptedWriterHistory} from '../agent/interrupted-writer';
import {directoryIdentity} from '../agent/directory-queue';
import type {NativeGitAuthorPermit} from '../agent/driver';
import {hasUnclosedNativeGitWorker,type ManagedNativeGitLaunchPolicy,type ManagedNativeGitPreparation,type ManagedNativeGitResume} from '../agent/managed-work-boundary';
import {assertRegisteredGitCheckout,cleanupGitArgs,cleanupGitEnv,exactWorkspaceDirectory,observeRegisteredGitCheckout,workspacePathWithin} from '../agent/registered-workspace-cleanup';
import {unfinishedGitOperations} from '../agent/git-operation-state';
import {isProjectTextCandidateRegistration} from '../agent/host-artifact-workspace';
import type {ActualBotActor} from './actor-service';
import type {BotAttemptService,ExecutionAttemptRow} from './attempt-service';
import {botCanonicalDigest} from './content-store';
import {assertGitObjectIdentity,exactLocalGitObjectStore} from './git-object-identity';
import type {NativeCommandObservation} from './native-command-observation';
import {M14EvidenceAuthority} from './m14-evidence-authority';
import {workEvent} from './work-ledger';
import type {ManagedLaunchObservation,NativeGitAuthorExecutionScope} from '../agent/managed-launch';
import {fixedCandidateCommand,nativeGitAuthorExecutable} from './native-git-author-command';
import {projectNativeGitAuthorPolicy} from './native-git-author-policy';
import {projectSnapshotFilePathSchema} from './project-snapshot-inputs';
import {exactCodexWriterPath} from '../agent/codex-managed-writer-policy';
import type {ProcessIdentity} from '../applications/process-identity';

const oid=z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
const digest=z.string().regex(/^[a-f0-9]{64}$/);
const physical=z.object({path:z.string().min(1),device:z.string(),inode:z.string()}).strict();
const authorExecutableSchema=z.object({driverId:z.literal('codex-app-server'),version:z.string(),executableDigest:digest}).strict();
const workspaceSchema=z.object({
  workspace_id:z.string(),task_id:z.string(),child_task_id:z.string(),path:z.string(),repo_root:z.string(),
  branch:z.string().min(1),base_commit:oid,kind:z.literal('git_worktree'),state:z.literal('ready'),
});
const scopeSchema=z.object({
  workspaceId:z.string(),taskId:z.string(),contractDigest:z.string(),sourceHead:oid,
  objects:physical,commandDigest:digest,
  writeRoots:z.array(botProjectRelativePathSchema).min(1).max(128),
  issued:z.object({runId:z.string(),turnId:z.string(),bindingId:z.string(),generation:z.number().int().positive(),
    effectiveDigest:digest}).strict(),
  author:z.object({executable:authorExecutableSchema,preparedDigest:digest,
    policy:z.object({profile:z.string(),filesystemDigest:digest,configSha256:digest,commandCwdDigest:digest.optional(),
      commandShell:z.literal('/bin/zsh').optional(),workerId:z.string().uuid().optional()}).strict().optional(),
  }).strict().optional(),
}).strict();
const preparedSchema=scopeSchema.omit({commandDigest:true,issued:true,author:true}).extend({
  turnId:z.string(),checkout:physical,gitDir:physical,sharedGit:physical.optional(),branch:z.string(),
  readRoots:z.array(botProjectRelativePathSchema).min(1).max(128),objectContents:z.string(),
  softwareNode:z.object({path:z.string(),digest}).strict().optional(),
}).strict();
const observationSchema=z.object({
  candidate:oid,operationRef:z.string(),commandReceipt:z.string(),scopeDigest:z.string(),
  checkout:physical,gitDir:physical,objects:physical,branch:z.string(),before:oid,
  paths:z.array(botProjectRelativePathSchema).min(1),
}).strict();
type Scope=z.infer<typeof scopeSchema>;
type Observation=z.infer<typeof observationSchema>;
type Workspace=z.infer<typeof workspaceSchema>;
type Identity=z.infer<typeof physical>;
type AuthorExecutable=Pick<ManagedLaunchObservation,'driverId'|'version'|'executableDigest'>;
type SoftwareNode=NonNullable<ManagedNativeGitPreparation['softwareNode']>;
export interface NativeGitPreparationRequest {
  attempt:ExecutionAttemptRow;
  taskId:string;
  turnId:string;
  readRoots:readonly string[];
  writeRoots:readonly string[];
}
const writeBytesSchema=z.object({digest,bytes:z.number().int().nonnegative()}).strict();
const effectRequest=z.object({
  operationId:z.union([z.string().min(1).max(160),z.number().int().nonnegative()]),
  method:z.enum(['fs/writeFile','process/start']),target:z.string().min(1).max(4096),requestDigest:digest,workerRequestDigest:digest.optional(),
  writeBytes:writeBytesSchema.optional(),
}).strict().refine(request=>!request.writeBytes||request.method==='fs/writeFile');
const effectObservation=z.object({result:z.enum(['native-terminal','unknown']),observationDigest:digest}).strict();
const storedEffectResult=z.object({result:effectObservation.shape.result});
const checkoutWriteSchema=writeBytesSchema.extend({path:projectSnapshotFilePathSchema});
const retainedCheckoutWrite=z.object({operation:digest,method:z.literal('fs/writeFile'),requestDigest:digest,
  workerRequestDigest:digest.optional(),targetDigest:digest,taskId:z.string(),runId:z.string(),bindingId:z.string(),
  generation:z.number().int().positive(),turnId:z.string(),nativeTurnId:z.string(),readReceiptId:z.string(),
  checkoutWrite:checkoutWriteSchema}).strict();
const terminalCheckoutWrite=retainedCheckoutWrite.extend(effectObservation.shape);
const checkoutWritePair=z.object({issued:z.string(),terminal:z.string(),issuedSeq:z.number().int().positive(),
  terminalSeq:z.number().int().positive(),issuedAt:z.number().int().nonnegative(),terminalAt:z.number().int().nonnegative()});
const workerIdentity=z.object({pid:z.number().int().positive(),startedAt:z.string().regex(/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/)}).strict();
export type NativeGitAuthorEffect=z.infer<typeof effectRequest>;
export type NativeGitAuthorEffectGate=(nativeTurnId:string,request:NativeGitAuthorEffect)=>{
  assertCurrent():void;
  observe(observation:z.infer<typeof effectObservation>):void;
};
const hash=(value:string)=>createHash('sha256').update(value,'utf8').digest('hex');
const matches=(a:unknown,b:unknown)=>botCanonicalDigest(a)===botCanonicalDigest(b);
const permits=(roots:readonly string[],path:string)=>roots.some(root=>root==='.'||root===path||path.startsWith(root+'/'));
const eventKinds={prepared:'native-git-registration-prepared',scope:'native-git-registration-scope',
  intent:'native-git-registration-intent',done:'native-git-registration-done',
  effect:'native-git-author-effect-issued',observation:'native-git-author-effect-observed'} as const;

function requireEffectTarget(request:NativeGitAuthorEffect,author:{checkout:string;privateGit:string},
  filesystem:NonNullable<NativeGitAuthorPermit['codex']>['filesystem']){
  const {target}=request;
  if(!exactCodexWriterPath(target))throw Error('作者动作缺准确物理路径');
  if(request.method==='process/start'){
    if(target!==author.checkout&&target!==author.privateGit)throw Error('作者命令目录超出原授权');
    exactWorkspaceDirectory(target);
    return;
  }
  const inAuthorRoot=[author.checkout,author.privateGit].some(root=>root!==target&&workspacePathWithin(root,target));
  const pathGrant=Object.keys(filesystem).filter(path=>exactCodexWriterPath(path)&&workspacePathWithin(path,target))
    .sort((first,second)=>second.length-first.length)[0];
  if(!inAuthorRoot||!pathGrant||filesystem[pathGrant]!=='write')throw Error('作者文件动作超出原写入授权');
  exactWorkspaceDirectory(dirname(target));
  try{
    const stat=lstatSync(target);
    if(!stat.isFile()||stat.nlink!==1||realpathSync(target)!==target)throw Error('作者目标不是独立普通文件');
  }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
}

/** Register the original native commit in its existing M14 checkout. The
 * model supplies the SHA and original operation, never the repository, write
 * scope or command approval. The host keeps ordinary artifact verification
 * and the independent quality gate after this effect. */
export class BotNativeGitRegistration {
  constructor(private readonly store:AgentStore,private readonly root:string,private readonly attempts:Pick<BotAttemptService,'row'>,
    private readonly git='git',private readonly softwareNodeForAttempt?:(row:ExecutionAttemptRow)=>SoftwareNode|undefined){}
  private get db(){return this.store.sqlite;}

  private assertSoftwareNode(row:ExecutionAttemptRow,node:SoftwareNode|undefined){
    if(node&&!matches(node,this.softwareNodeForAttempt?.(row)??null))throw Error('原作者工作区的固定验证运行器已变化');
  }

  private readEvent<T>(row:ExecutionAttemptRow,kind:string,schema:z.ZodType<T>):T|undefined{
    const entries=this.db.prepare(`SELECT payload_json FROM bot_work_events
      WHERE work_id=? AND work_run_id=? AND causation_id=? AND authority='host' AND kind=?`)
      .pluck().all(row.work_id,row.work_run_id,row.id,kind);
    if(entries.length>1)throw Error('原生 Git 登记存在多个宿主回执');
    return entries.length?schema.parse(JSON.parse(z.string().parse(entries[0]))):undefined;
  }

  private record(row:ExecutionAttemptRow,kind:typeof eventKinds.intent|typeof eventKinds.done,payload:Observation){
    this.db.transaction(()=>{
      const prior=this.readEvent(row,kind,observationSchema);
      if(prior){if(!matches(prior,payload))throw Error('原生 Git 登记回执已变化');return;}
      workEvent(this.db,row.work_id,row.work_run_id,kind,'host',row.id,payload,Date.now());
    }).immediate();
  }

  private run(cwd:string,args:string[],options:{objects?:{private:Identity;shared:Identity};input?:Buffer;index?:string}={}){
    const env=cleanupGitEnv(process.env);
    if(options.index)env.GIT_INDEX_FILE=options.index;
    if(options.objects){
      env.GIT_OBJECT_DIRECTORY=options.objects.private.path;
      env.GIT_ALTERNATE_OBJECT_DIRECTORIES=JSON.stringify(options.objects.shared.path);
    }
    return execFileSync(this.git,[...cleanupGitArgs,'-C',cwd,...args],{
      env,input:options.input,timeout:12000,maxBuffer:16*1024*1024,stdio:[options.input?'pipe':'ignore','pipe','pipe'],
    });
  }

  private text(cwd:string,...args:string[]){return this.run(cwd,args).toString('utf8').trim();}

  private objectContents(objects:Identity){
    const files=readdirSync(objects.path,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).map(dir=>{
      if(!dir.isDirectory())throw Error('原作者独立 Git 对象库包含不可核物理路径');
      const children=readdirSync(join(objects.path,dir.name),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).map(file=>{
        if(!file.isFile())throw Error('原作者独立 Git 对象库包含不可核物理路径');
        const state=lstatSync(join(objects.path,dir.name,file.name),{bigint:true});
        if(!state.isFile())throw Error('原作者独立 Git 对象文件身份已变化');
        return {name:file.name,inode:String(state.ino),size:String(state.size),modified:String(state.mtimeNs),changed:String(state.ctimeNs)};
      });
      return {name:dir.name,children};
    });
    return botCanonicalDigest(files);
  }

  /** Copy only commit/tree topology and approved blobs into the author's
   * unrelated local object store. Never install a shared Git alternate. */
  private seedObjects(path:string,objects:Identity,head:string,readRoots:readonly string[]){
    const tree=this.run(path,['ls-tree','-r','-t','-z',head]),decoded=tree.toString('utf8');
    if(!tree.equals(Buffer.from(decoded))||decoded!==''&&!decoded.endsWith('\0'))throw Error('原基线 Git 路径字节不可核');
    const targets=new Map<string,'commit'|'tree'|'blob'>([[head,'commit'],[oid.parse(this.text(path,'rev-parse',head+'^{tree}')),'tree']]);
    for(const entry of decoded.split('\0').slice(0,-1)){
      const fields=/^\d+ (tree|blob|commit) ([a-f0-9]+)\t([\s\S]+)$/u.exec(entry);
      if(!fields)throw Error('原基线 Git 对象记录不可核');
      const [,kind,id,file]=fields;
      if(kind==='tree'||kind==='blob'&&permits(readRoots,file))targets.set(oid.parse(id),kind);
    }
    const gitDir=dirname(objects.path);
    for(const [id,kind] of targets){
      const body=this.run(path,['cat-file',kind,id]);
      assertGitObjectIdentity(kind,id,body);
      if(this.run(path,['--git-dir='+gitDir,'hash-object','-w','-t',kind,'--stdin'],{input:body}).toString('utf8').trim()!==id)
        throw Error('原作者独立 Git 对象保存摘要不符');
    }
    this.run(path,['--git-dir='+gitDir,'update-ref','HEAD',head,'0'.repeat(head.length)]);
    this.run(path,['--git-dir='+gitDir,'--work-tree='+path,'read-tree',head]);
  }

  private assertInitialBase(row:ExecutionAttemptRow,workspace:Workspace,sourceHead:string){
    // The first turn starts on the exact base recorded by M14. An authorized
    // redo can use the actual later HEAD of that same worktree.
    if(row.reason==='initial'&&sourceHead!==workspace.base_commit)
      throw Error('原生 Git 作者的首次启动基线与原受理不符');
  }

  private assertCleanCheckout(path:string){
    if(this.text(path,'status','--porcelain=v1','--untracked-files=all')!=='')
      throw Error('原执行工作副本已有实际改动，不能准备或签发原生作者');
  }

  private verifyStartingTree(row:ExecutionAttemptRow,current:Pick<z.infer<typeof preparedSchema>,
    'workspaceId'|'taskId'|'turnId'|'sourceHead'|'checkout'|'readRoots'|'writeRoots'|'softwareNode'>):ManagedNativeGitResume|undefined{
    if(row.reason!=='verified-resume'||!row.previous_attempt_id){
      this.assertCleanCheckout(current.checkout.path);
      return;
    }
    const previous=this.attempts.row(row.previous_attempt_id);
    if(previous.state!=='unknown'){
      this.assertCleanCheckout(current.checkout.path);
      return;
    }
    const grant=claimedWriterContinuation(this.store,current.taskId,current.turnId);
    if(!grant||grant.attemptId!==row.id||grant.previousId!==previous.id||grant.workspaceId!==current.workspaceId)
      throw Error('中断作者缺当前系统回合的领取证明');
    const prepared=this.readEvent(previous,eventKinds.prepared,preparedSchema);
    const draft=this.interruptedDraft(previous.id,grant.workerId,grant.owner);
    if(!prepared||!draft?.history||botCanonicalDigest(draft)!==grant.draftDigest||
       draft.workspaceId!==current.workspaceId||draft.base!==current.sourceHead||draft.history.runId!==grant.previousRun||
       draft.history.turnId!==grant.previousTurn||!matches(prepared.checkout,current.checkout)||
       !matches(prepared.readRoots,current.readRoots)||!matches(prepared.writeRoots,current.writeRoots)||
       !matches(prepared.softwareNode??null,current.softwareNode??null))throw Error('原作者草稿、历史或工作范围已变化');
    this.requireAuthorDrain(previous,grant.workerId);
    const {historyDigest,...anchor}=draft.history;
    return Object.freeze({...anchor,interrupted:Object.freeze({nextTurnId:current.turnId,historyDigest,draftDigest:grant.draftDigest})});
  }

  prepare(input:NativeGitPreparationRequest){
    const {attempt:row,taskId,turnId}=input;
    if(this.readEvent(row,eventKinds.prepared,preparedSchema))return this.prepared(input);
    const softwareNode=this.softwareNodeForAttempt?.(row);
    const workspace=workspaceSchema.parse(this.db.prepare("SELECT * FROM agent_workspaces WHERE child_task_id=? AND kind='git_worktree' AND state='ready'").get(taskId));
    const sourceHead=oid.parse(this.text(workspace.path,'rev-parse','--verify','HEAD^{commit}'));
    this.assertInitialBase(row,workspace,sourceHead);
    const base={workspaceId:workspace.workspace_id,taskId,contractDigest:row.contract_digest,sourceHead,
      writeRoots:[...input.writeRoots],readRoots:[...input.readRoots],turnId};
    const checkout=this.boundCheckout(this.boundWorkspace(base,row),base);
    this.verifyStartingTree(row,{...base,checkout:checkout.checkout,softwareNode});
    exactWorkspaceDirectory(dirname(this.root));
    mkdirSync(this.root,{mode:0o700,recursive:true});
    const capsule=exactWorkspaceDirectory(this.root),dir=join(capsule.path,z.string().uuid().parse(row.id));
    if(process.platform!=='win32'&&lstatSync(capsule.path).mode&0o077)
      throw Error('原作者 Git 目录缺私有访问权限');
    mkdirSync(dir,{mode:0o700});
    const gitDir=join(dir,'writer.git');
    this.run(workspace.path,['init','--bare','--initial-branch=willyou-author',
      '--object-format='+this.text(workspace.path,'rev-parse','--show-object-format'),gitDir]);
    const objects=exactLocalGitObjectStore(gitDir);
    this.seedObjects(workspace.path,objects,sourceHead,input.readRoots);
    const prepared=preparedSchema.parse({...base,objects,checkout:checkout.checkout,gitDir:checkout.gitDir,sharedGit:checkout.common,branch:checkout.branch,
      objectContents:this.objectContents(objects),...(softwareNode?{softwareNode}:{})});
    this.db.transaction(()=>workEvent(this.db,row.work_id,row.work_run_id,eventKinds.prepared,'host',row.id,prepared,Date.now())).immediate();
    return this.prepared(input);
  }

  private originalWriterResume(row:ExecutionAttemptRow,current:z.infer<typeof preparedSchema>):ManagedNativeGitResume|undefined{
    if(row.reason!=='business-rework'||!row.previous_attempt_id)return;
    const prior=this.attempts.row(row.previous_attempt_id);
    if(prior.contract_digest!==row.contract_digest||prior.plan_revision_id!==row.plan_revision_id)return;
    const result=this.readEvent(prior,eventKinds.done,observationSchema);
    if(!result)return;
    const prepared=this.readEvent(prior,eventKinds.prepared,preparedSchema),scope=this.readEvent(prior,eventKinds.scope,scopeSchema);
    if(!prepared||!scope?.author||!scope.author.policy?.workerId||!prior.delegation_id||prior.delegation_id!==row.delegation_id||
      prior.work_run_id!==row.work_run_id||prior.work_id!==row.work_id||prior.node_key!==row.node_key||
      prior.member_id!==row.member_id||prior.member_revision_id!==row.member_revision_id||
      prior.state!=='completed'||prior.settled_at===null||!prior.agent_run_id||!prior.agent_turn_id||
      prior.agent_task_id!==current.taskId||scope.taskId!==current.taskId||scope.issued.runId!==prior.agent_run_id||scope.issued.turnId!==prior.agent_turn_id||
      scope.author.preparedDigest!==botCanonicalDigest(prepared)||result.scopeDigest!==botCanonicalDigest(scope)||
      result.candidate!==current.sourceHead||prepared.workspaceId!==current.workspaceId||
      !matches(prepared.checkout,current.checkout)||!matches(prepared.gitDir,current.gitDir)||!prepared.sharedGit||
      !matches(prepared.sharedGit,current.sharedGit)||prepared.branch!==current.branch||
      !matches(prepared.readRoots,current.readRoots)||!matches(prepared.writeRoots,current.writeRoots)||
      !matches(prepared.softwareNode??null,current.softwareNode??null)||hasUnclosedNativeGitWorker(this.db,{runId:prior.agent_run_id}))
      throw Error('原作者返工缺同一工作副本、候选和实际安全终态');
    const originalArtifact=this.db.prepare(`SELECT 1 FROM bot_artifact_versions v
      JOIN bot_artifacts a ON a.id=v.artifact_id AND a.current_version_id=v.id
      WHERE a.work_run_id=? AND v.attempt_id=? AND v.source_task_id=? AND v.source_run_id=? AND v.source_turn_id=?
        AND json_extract(v.git_proof_json,'$.commitSha')=? AND json_extract(v.git_proof_json,'$.workspaceId')=?`)
      .get(row.work_run_id,prior.id,current.taskId,prior.agent_run_id,prior.agent_turn_id,current.sourceHead,current.workspaceId);
    if(!originalArtifact)throw Error('原作者返工基线并非上一尝试的当前已提交候选');
    this.requireAuthorDrain(prior,scope.author.policy.workerId);
    return Object.freeze({...scope.issued,preparedDigest:scope.author.preparedDigest});
  }

  private requireAuthorDrain(prior:ExecutionAttemptRow,workerId:string){
    const drained=this.db.prepare(`SELECT 1 FROM bot_work_events
      WHERE work_id=? AND work_run_id=? AND causation_id=? AND authority='host' AND kind='native-git-author-worker-closed'
        AND json_extract(payload_json,'$.workerId')=? AND json_extract(payload_json,'$.runId')=?
        AND json_extract(payload_json,'$.turnId')=? AND json_extract(payload_json,'$.kind')='drained'`)
      .get(prior.work_id,prior.work_run_id,prior.id,workerId,prior.agent_run_id,prior.agent_turn_id);
    if(!drained)throw Error('原作者执行器尚未核实退出，无法续接');
  }

  private prepared(input:NativeGitPreparationRequest):ManagedNativeGitPreparation{
    const {attempt:row,taskId,turnId}=input,value=this.readEvent(row,eventKinds.prepared,preparedSchema);
    if(!value||value.taskId!==taskId||value.turnId!==turnId||value.contractDigest!==row.contract_digest||
        !matches(value.readRoots,input.readRoots)||!matches(value.writeRoots,input.writeRoots))
      throw Error('原作者对象准备不属于当前冻结回合和路径授权');
    this.assertSoftwareNode(row,value.softwareNode);
    const workspace=this.boundWorkspace(value,row),checkout=this.boundCheckout(workspace,value),writer=dirname(value.objects.path);
    this.assertInitialBase(row,workspace,value.sourceHead);
    this.requirePrivateObjects(value,row);
    if(!matches(value.checkout,checkout.checkout)||!matches(value.gitDir,checkout.gitDir)||value.sharedGit&&!matches(value.sharedGit,checkout.common)||value.branch!==checkout.branch||
        this.text(workspace.path,'rev-parse','--verify','HEAD^{commit}')!==value.sourceHead||
        this.text(workspace.path,'--git-dir='+writer,'rev-parse','--verify','HEAD^{commit}')!==value.sourceHead||
        this.objectContents(value.objects)!==value.objectContents)
      throw Error('原作者工作副本、基线或私有对象库在签发前已变化');
    const authorReworkResume=this.verifyStartingTree(row,value)??this.originalWriterResume(row,value);
    return Object.freeze({taskId,turnId,attemptId:row.id,workRunId:row.work_run_id,contractDigest:row.contract_digest,
      receiptDigest:botCanonicalDigest(value),workspaceId:value.workspaceId,checkout:Object.freeze(value.checkout),objects:Object.freeze(value.objects),
      sourceHead:value.sourceHead,sharedGit:Object.freeze(checkout.common),writeRoots:Object.freeze(value.writeRoots),readRoots:Object.freeze(value.readRoots),
      ...(value.softwareNode?{softwareNode:Object.freeze(value.softwareNode)}:{}),...(authorReworkResume?{authorReworkResume}:{})});
  }

  private commandFor(data:Pick<z.infer<typeof preparedSchema>,'objects'|'checkout'|'sourceHead'>,executable:AuthorExecutable,
    privateWorkdir:boolean,shell?:'/bin/sh'|'/bin/zsh'){
    if(executable.driverId!=='codex-app-server')throw Error('实际作者执行器没有固定 Git 命令合同');
    const git=nativeGitAuthorExecutable;
    // Use the actual Git binary. The macOS selector can inject xcrun/Xcode
    // diagnostics into the native tool's combined output under the sandbox.
    const command=fixedCandidateCommand({platform:process.platform,arch:process.arch,gitExecutable:git.path,
      version:executable.version,codexExecutableDigest:executable.executableDigest,
      writerGit:dirname(data.objects.path),checkout:data.checkout.path,sourceHead:data.sourceHead,privateWorkdir,shell});
    const id=(s:BigIntStats)=>[s.dev,s.ino,s.size,s.ctimeNs,s.mtimeNs].join(':');
    let fd:number|undefined;
    try{
      if(realpathSync(git.path)!==git.path)throw Error('path');
      fd=openSync(git.path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
      const before=fstatSync(fd,{bigint:true});
      if(!before.isFile()||before.mode&0o022n||before.size>32n*1024n*1024n||
          !git.digests.includes(createHash('sha256').update(readFileSync(fd)).digest('hex'))||
          id(before)!==id(fstatSync(fd,{bigint:true}))||id(before)!==id(lstatSync(git.path,{bigint:true})))throw Error('identity');
    }catch{throw Error('固定 Git 实体可执行文件的路径或摘要不可核');}
    finally{if(fd!==undefined)closeSync(fd);}
    return command;
  }

  private authorProjection(data:ManagedNativeGitPreparation,executable:AuthorExecutable){
    const command=this.commandFor(data,executable,true);
    const projection=projectNativeGitAuthorPolicy({workspaceId:data.workspaceId,checkout:data.checkout.path,
      writerGit:dirname(data.objects.path),sharedGit:data.sharedGit.path,readRoots:data.readRoots,writeRoots:data.writeRoots,
      receiptDigest:data.receiptDigest,commandDigest:command.expected.commandDigest,softwareNode:data.softwareNode?.path});
    return {command,projection};
  }

  /** Build startup inputs from the original preparation. Issuance remains a
   * separate check in the real native turn transaction. */
  projectLaunch(preparation:ManagedNativeGitPreparation,executable:AuthorExecutable):ManagedNativeGitLaunchPolicy{
    const current=this.prepared({...preparation,attempt:this.attempts.row(preparation.attemptId)});
    if(!matches(current,preparation))throw Error('原作者启动与实际准备收据不符');
    const {command,projection}=this.authorProjection(current,executable);
    return Object.freeze({configToml:projection.toml,permit:Object.freeze({receiptDigest:current.receiptDigest,
      commandDigest:command.expected.commandDigest,codex:Object.freeze({profile:projection.profile,filesystem:projection.filesystem,
        configSha256:hash(projection.toml)})})});
  }

  issue(input:NativeGitPreparationRequest,permit:NativeGitAuthorPermit,issued:Scope['issued'],executable?:AuthorExecutable){
    if(!this.db.inTransaction)throw Error('原生 Git 作用域必须与实际回合发行同事务');
    const data=this.prepared(input),row=input.attempt;
    if(data.receiptDigest!==permit.receiptDigest||issued.turnId!==input.turnId||
      this.readEvent(row,eventKinds.scope,scopeSchema))
      throw Error('原生 Git 作用域与原运行不符或已签发');
    let author:Scope['author'];
    if(permit.codex||executable?.driverId==='codex-app-server'){
      if(!permit.codex||!executable)throw Error('原生 Git 发行缺准确的固定作者命令');
      const {command,projection}=this.authorProjection(data,executable);
      if(permit.commandDigest!==command.expected.commandDigest)throw Error('原生 Git 发行缺准确的固定作者命令');
      if(permit.codex.profile!==projection.profile||!matches(permit.codex.filesystem,projection.filesystem))
        throw Error('原生 Git 作者权限与实际工作副本和冻结授权不符');
      const configSha256=hash(projection.toml);
      if(permit.codex.configSha256!==configSha256)throw Error('原生 Git 作者配置摘要与冻结授权不符');
      const workers=this.db.prepare(`SELECT json_extract(attached.payload_json,'$.workerId') FROM bot_work_events attached
        WHERE attached.work_id=? AND attached.work_run_id=? AND attached.causation_id=?
        AND attached.authority='host' AND attached.kind='native-git-author-worker-attached'
        AND json_extract(attached.payload_json,'$.taskId')=? AND json_extract(attached.payload_json,'$.turnId')=?
        AND json_extract(attached.payload_json,'$.runId')=? AND json_extract(attached.payload_json,'$.bindingId')=?
        AND json_extract(attached.payload_json,'$.generation')=? AND json_extract(attached.payload_json,'$.permitDigest')=?
        AND NOT EXISTS (SELECT 1 FROM bot_work_events closed WHERE closed.work_id=attached.work_id
          AND closed.work_run_id=attached.work_run_id AND closed.causation_id=attached.causation_id
          AND closed.authority='host' AND closed.kind='native-git-author-worker-closed'
          AND json_extract(closed.payload_json,'$.workerId')=json_extract(attached.payload_json,'$.workerId')) LIMIT 2`)
        .pluck().all(row.work_id,row.work_run_id,row.id,input.taskId,input.turnId,issued.runId,issued.bindingId,issued.generation,botCanonicalDigest(permit));
      if(workers.length!==1)throw Error('实际独立作者执行器未附着或授权已变化');
      const workerId=z.string().uuid().parse(workers[0]);
      author={executable:authorExecutableSchema.parse({driverId:executable.driverId,version:executable.version,executableDigest:executable.executableDigest}),
        preparedDigest:data.receiptDigest,policy:{profile:projection.profile,filesystemDigest:botCanonicalDigest(projection.filesystem),
          configSha256,commandCwdDigest:command.expected.cwdDigest,commandShell:'/bin/zsh',workerId}};
    }
    const value=this.readEvent(row,eventKinds.prepared,preparedSchema)!;
    const {workspaceId,taskId,contractDigest,sourceHead,objects,writeRoots}=value;
    const scope=scopeSchema.parse({workspaceId,taskId,contractDigest,sourceHead,objects,writeRoots,commandDigest:permit.commandDigest,issued,...(author?{author}:{})});
    workEvent(this.db,row.work_id,row.work_run_id,eventKinds.scope,'host',row.id,scope,Date.now());
  }

  private issuedAuthorMatches(scope:Scope,actor:ActualBotActor,row:ExecutionAttemptRow){
    const i=scope.issued;
    return scope.taskId===actor.taskId&&actor.phase==='accepted'&&actor.workId===row.work_id&&actor.workRunId===row.work_run_id&&
      actor.nodeKey===row.node_key&&actor.memberId===row.member_id&&actor.memberRevisionId===row.member_revision_id&&
      actor.runId===i.runId&&actor.nativeBindingId===i.bindingId&&actor.generation===i.generation&&actor.turnId===i.turnId;
  }

  private authorCommandDirectoryMatches(scope:Scope,actor:ActualBotActor,row:ExecutionAttemptRow,command:NativeCommandObservation){
    const cwdDigest=scope.author?.policy?.commandCwdDigest;
    if(!cwdDigest)return undefined;
    const {source}=command;
    return this.issuedAuthorMatches(scope,actor,row)&&cwdDigest===hash(dirname(scope.objects.path))&&
      source.taskId===actor.taskId&&source.runId===actor.runId&&source.turnId===actor.turnId&&source.driverId===actor.driverId&&
      source.bindingId===actor.nativeBindingId&&source.generation===actor.generation&&source.nativeTurnId===actor.nativeTurnId&&
      command.reported.cwdDigest===cwdDigest&&command.reported.commandDigest===scope.commandDigest;
  }

  matchesAuthorCommandDirectory(actor:ActualBotActor,row:ExecutionAttemptRow,command:NativeCommandObservation){
    const scope=this.readEvent(row,eventKinds.scope,scopeSchema);
    return scope?this.authorCommandDirectoryMatches(scope,actor,row,command):undefined;
  }

  private issuedAuthor(actor:ActualBotActor,row:ExecutionAttemptRow){
    const scope=this.readEvent(row,eventKinds.scope,scopeSchema);
    if(!scope?.author)return undefined;
    const p=this.readEvent(row,eventKinds.prepared,preparedSchema);
    if(!p||botCanonicalDigest(p)!==scope.author.preparedDigest||!this.issuedAuthorMatches(scope,actor,row))
      throw Error('原固定 Git 命令不属于当前已发行作者尝试');
    this.assertSoftwareNode(row,p.softwareNode);
    const checkout=this.boundCheckout(this.boundWorkspace(scope,row),scope);
    this.requirePrivateObjects(scope,row);
    if(!matches(checkout.checkout,p.checkout)||!matches(checkout.gitDir,p.gitDir)||checkout.branch!==p.branch||
        p.workspaceId!==scope.workspaceId||p.turnId!==actor.turnId||p.sourceHead!==scope.sourceHead||
        !matches(p.objects,scope.objects)||!matches(p.writeRoots,scope.writeRoots))
      throw Error('当前作者工作副本或原生 Git 授权已变化');
    return {scope,p};
  }

  /** Only the issued author's current host input may carry this command. */
  authorInput(actor:ActualBotActor,row:ExecutionAttemptRow){
    const data=this.issuedAuthor(actor,row);
    if(!data)return undefined;
    const {scope,p}=data;
    if(!scope.author)throw Error('原固定 Git 命令缺已发行作者');
    const commandCwdDigest=scope.author.policy?.commandCwdDigest;
    const {toolInput,expected}=this.commandFor(p,scope.author.executable,!!commandCwdDigest,scope.author.policy?.commandShell??'/bin/sh');
    const privateGit=dirname(p.objects.path);
    if(expected.commandDigest!==scope.commandDigest||commandCwdDigest&&expected.cwdDigest!==commandCwdDigest)
      throw Error('原已发行固定 Git 命令摘要不符');
    return {workspaceId:scope.workspaceId,checkout:p.checkout.path,privateGit,baseCommit:p.sourceHead,
      readPaths:p.readRoots,writePaths:p.writeRoots,candidateFile:join(privateGit,'willyou-candidate'),toolInput,...expected,
      ...(p.softwareNode?{softwareRuntime:{command:'node',digest:p.softwareNode.digest}}:{})};
  }

  private requireKnownEffects(row:ExecutionAttemptRow){
    // beginEffect serializes issues. The only valid sequence per operation is
    // issue -> [unknown] -> native-terminal with identical original metadata.
    const events=this.db.prepare(`SELECT kind,payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=?
      AND authority='host' AND causation_id=? AND kind IN (?,?) ORDER BY seq`)
      .iterate(row.work_id,row.work_run_id,row.id,eventKinds.effect,eventKinds.observation) as Iterable<{kind:string;payload_json:string}>;
    const seen=new Set<string>();
    let pending:string|undefined,unknown=false;
    for(const event of events){
      const payload=JSON.parse(event.payload_json);
      if(event.kind===eventKinds.effect){
        const operation=digest.parse(payload.operation);
        if(pending||seen.has(operation))throw Error('原作者动作结果待核实');
        seen.add(operation);
        pending=botCanonicalDigest(payload);
        unknown=false;
      }else{
        const {result,observationDigest,...original}=payload;
        if(!pending||pending!==botCanonicalDigest(original)||!effectObservation.safeParse({result,observationDigest}).success||
          unknown&&result==='unknown')throw Error('原作者动作结果待核实');
        if(result==='native-terminal')pending=undefined;
        else unknown=true;
      }
    }
    if(pending)throw Error('原作者动作结果待核实');
  }

  /** Reserve the original process launch before fork. This is independent of
   * the later approval to send an actual native turn. */
  armWorker(prepared:ManagedNativeGitPreparation,scope:NativeGitAuthorExecutionScope){
    const workerId=randomUUID(),row=this.attempts.row(prepared.attemptId),metadata={workerId,runId:scope.runId,
      taskId:scope.taskId,turnId:scope.turnId,bindingId:scope.bindingId,generation:scope.generation,preparation:prepared.receiptDigest,
      permitDigest:botCanonicalDigest(scope.permit)};
    const assertCurrent=()=>{
      const run=this.store.run(scope.runId),binding=this.store.binding(scope.bindingId),turn=this.store.turn(scope.turnId);
      if(!run||run.task_id!==scope.taskId||run.driver_id!=='codex-app-server'||run.binding_id!==scope.bindingId||
        run.generation!==scope.generation||run.state!=='active'||run.revocation_state!=='open'||
        !binding?.native_confirmed_at||binding.native_id!==scope.nativeSessionId||turn?.task_id!==scope.taskId||
        turn.client_input_id!==scope.clientInputId||!['accepted','dispatching','started'].includes(turn.status)||
        turn.run_id!==null&&turn.run_id!==scope.runId)throw Error('独立作者执行器不属于当前待发原生回合');
      return run;
    };
    this.db.transaction(()=>{
      const run=assertCurrent();
      if(prepared.taskId!==scope.taskId||prepared.turnId!==scope.turnId||prepared.workRunId!==row.work_run_id||
        prepared.receiptDigest!==scope.permit.receiptDigest||hasUnclosedNativeGitWorker(this.db,{taskId:scope.taskId})||
        !this.db.prepare(`SELECT 1 FROM bot_admissions WHERE task_id=? AND turn_id=? AND attempt_id=? AND work_id=?
          AND work_run_id=? AND owner_epoch=? AND state='claimed' AND run_id IS NULL`).get(scope.taskId,scope.turnId,row.id,row.work_id,row.work_run_id,run.owner_instance_id))
        throw Error('独立作者执行器缺原准入或原进程尚未收尾');
      const current=this.prepared({attempt:row,taskId:scope.taskId,turnId:scope.turnId,readRoots:prepared.readRoots,writeRoots:prepared.writeRoots});
      if(!matches(prepared,current))throw Error('独立作者执行器缺原物理准备收据');
      workEvent(this.db,row.work_id,row.work_run_id,'native-git-author-worker-armed','host',row.id,metadata,Date.now());
    }).immediate();
    let root:ProcessIdentity|undefined,closed=false,reportedDrainFailure=false;
    // A host crash loses the in-memory tree. Persist observations as deltas,
    // never as proof of exit or authorization to issue another turn.
    const observed=new Set<string>();
    let firstObservation=true;
    const identityKey=(identity:ProcessIdentity)=>identity.pid+':'+identity.startedAt;
    return {
      assertCurrent:()=>{if(closed||!root)throw Error('独立作者执行器未绑定实际进程');assertCurrent();},
      attach:(identity:ProcessIdentity,receipt?:import('../agent/interrupted-writer').WriterReceipt)=>{
        const exact=workerIdentity.parse(identity);
        this.db.transaction(()=>{
          assertCurrent();if(closed||root)throw Error('独立作者执行器进程身份已固定');
          workEvent(this.db,row.work_id,row.work_run_id,'native-git-author-worker-attached','host',row.id,{...metadata,root:exact,receipt},Date.now());
        }).immediate();
        root=exact;
      },
      observeDescendants:(tree:readonly ProcessIdentity[])=>{
        if(closed||!root)throw Error('独立作者执行器未绑定实际进程');
        const added=new Map<string,ProcessIdentity>();
        for(const child of tree){
          const exact=workerIdentity.parse(child),key=identityKey(exact);
          if(exact.pid===root.pid)throw Error('独立作者执行器后代身份与根进程冲突');
          if(!observed.has(key))added.set(key,exact);
        }
        if(!firstObservation&&!added.size)return;
        this.db.transaction(()=>{
          workEvent(this.db,row.work_id,row.work_run_id,'native-git-author-worker-descendants','host',row.id,
            {...metadata,root,descendants:[...added.values()]},Date.now());
        }).immediate();
        firstObservation=false;
        for(const key of added.keys())observed.add(key);
      },
      recordDrainFailure:(failure:
        |{reason:'worker-identity-unverified'|'process-tree-unverified'|'worker-exit-timeout'|'descendants-unverified'|'drain-observation-failed'}
        |{reason:'worker-exit-unverified';exitCode:number|null;signal:NodeJS.Signals|null})=>{
        if(closed||reportedDrainFailure)return;
        this.db.transaction(()=>{
          workEvent(this.db,row.work_id,row.work_run_id,'native-git-author-worker-drain-unverified','host',row.id,{...metadata,root:root??null,...failure},Date.now());
        }).immediate();
        reportedDrainFailure=true;
      },
      close:(result:{kind:'no-child'}|{kind:'drained';root:ProcessIdentity;descendants:readonly ProcessIdentity[]})=>{
        if(closed||result.kind==='no-child'&&root||result.kind==='drained'&&(!root||!matches(root,workerIdentity.parse(result.root))))
          throw Error('独立作者执行器结案与原进程不符');
        const checked=result.kind==='drained'?{kind:result.kind,root,descendants:result.descendants.map(identity=>workerIdentity.parse(identity))}:result;
        if(checked.kind==='drained'){
          const identities=new Set(checked.descendants.map(identityKey));
          for(const key of observed)if(!identities.has(key))throw Error('独立作者执行器结案缺少已观测的后代');
        }
        this.store.tx(emit=>{
          workEvent(this.db,row.work_id,row.work_run_id,'native-git-author-worker-closed','host',row.id,{...metadata,...checked},Date.now());
          emit(scope.taskId,'run.native_git_worker_closed',{runId:scope.runId,turnId:scope.turnId,workerId});
        });
        closed=true;
      },
    };
  }

  /** Persist the actual request before native I/O. Observing an outcome never
   * authorizes more I/O, even when the previous request could have run. */
  beginEffect(actor:ActualBotActor,row:ExecutionAttemptRow,execution:NativeGitAuthorExecutionScope,raw:NativeGitAuthorEffect,takeReadReceipt:()=>string){
    const request=effectRequest.parse(raw),operation=botCanonicalDigest(request.operationId),permit=execution.permit;
    const {codex}=permit;
    if(!codex)throw Error('原动作缺当前已发行的作者权限');
    const currentScope=()=>{
      const scope=this.readEvent(row,eventKinds.scope,scopeSchema),policy=scope?.author?.policy;
      const turn=this.store.turn(actor.turnId);
      if(!scope?.author||!policy||!this.issuedAuthorMatches(scope,actor,row)||actor.driverId!==scope.author.executable.driverId||
        actor.taskId!==execution.taskId||actor.runId!==execution.runId||actor.nativeBindingId!==execution.bindingId||
        actor.generation!==execution.generation||actor.nativeSessionId!==execution.nativeSessionId||actor.turnId!==execution.turnId||
        turn?.status!=='started'||turn.run_id!==actor.runId||turn.native_turn_id!==actor.nativeTurnId||
        turn.client_input_id!==execution.clientInputId||scope.author.preparedDigest!==permit.receiptDigest||
        scope.commandDigest!==permit.commandDigest||policy.profile!==codex.profile||policy.configSha256!==codex.configSha256||
        policy.filesystemDigest!==botCanonicalDigest(codex.filesystem))throw Error('原动作缺当前已发行的作者权限');
      return scope;
    };
    const {scope,physical,locations,metadata}=this.store.tx(()=>{
      const scope=currentScope();
      const physical=this.issuedAuthor(actor,row);
      if(!physical)throw Error('原动作缺物理作者授权');
      const locations={checkout:physical.p.checkout.path,privateGit:dirname(physical.p.objects.path)};
      requireEffectTarget(request,locations,codex.filesystem);
      const prior=this.db.prepare(`SELECT 1 FROM bot_work_events WHERE work_id=? AND work_run_id=? AND authority='host'
        AND causation_id=? AND kind=? AND json_extract(payload_json,'$.operation')=?`).get(row.work_id,row.work_run_id,row.id,eventKinds.effect,operation);
      if(prior)throw Error('原作者动作已发行，须核对原回执');
      this.requireKnownEffects(row);
      const path=projectSnapshotFilePathSchema.safeParse(relative(locations.checkout,request.target));
      const checkoutWrite=request.writeBytes&&path.success?{path:path.data,...request.writeBytes}:undefined;
      const metadata={operation,method:request.method,requestDigest:request.requestDigest,
        ...(request.workerRequestDigest?{workerRequestDigest:request.workerRequestDigest}:{}),targetDigest:hash(request.target),
        ...(checkoutWrite?{checkoutWrite}:{}),
        taskId:actor.taskId,runId:actor.runId,bindingId:actor.nativeBindingId,generation:actor.generation,
        turnId:actor.turnId,nativeTurnId:actor.nativeTurnId,readReceiptId:takeReadReceipt()};
      workEvent(this.db,row.work_id,row.work_run_id,eventKinds.effect,'host',row.id,metadata,Date.now());
      return {scope,physical,locations,metadata};
    });
    return {assertCurrent:()=>{
      // The read-receipt transaction notifies observers before sending any
      // native bytes. Bind the final check to the same physical roots.
      if(!matches(currentScope(),scope)||!matches(exactWorkspaceDirectory(locations.checkout),physical.p.checkout)||
        !matches(exactLocalGitObjectStore(locations.privateGit),physical.p.objects))
        throw Error('原动作的物理作者授权已变化');
      this.assertSoftwareNode(row,physical.p.softwareNode);
      requireEffectTarget(request,locations,codex.filesystem);
    },observe:(input:z.infer<typeof effectObservation>)=>{
      const result=effectObservation.parse(input),payload={...metadata,...result};
      this.db.transaction(()=>{
        const prior=this.db.prepare(`SELECT payload_json FROM bot_work_events WHERE work_id=? AND work_run_id=? AND authority='host'
          AND causation_id=? AND kind=? AND json_extract(payload_json,'$.operation')=?`).pluck().all(row.work_id,row.work_run_id,row.id,eventKinds.observation,operation)
          .map(event=>JSON.parse(z.string().parse(event)) as unknown);
        if(prior.some(event=>matches(event,payload)))return;
        const terminal=prior.some(event=>storedEffectResult.parse(event).result==='native-terminal');
        if(terminal||(prior.length&&result.result==='unknown'))throw Error('原作者动作收尾回执冲突');
        workEvent(this.db,row.work_id,row.work_run_id,eventKinds.observation,'host',row.id,payload,Date.now());
      }).immediate();
    }};
  }

  /** Successful retained writes by the original author, scoped to the
   * historical checkout. Their times describe host observations. */
  observedCheckoutWrites(row:ExecutionAttemptRow,source:NativeCommandObservation['source'],checkout:string,before:number){
    const rows=z.array(checkoutWritePair).parse(this.db.prepare(`SELECT i.payload_json AS issued,o.payload_json AS terminal,
      i.seq AS issuedSeq,o.seq AS terminalSeq,i.persisted_at AS issuedAt,o.persisted_at AS terminalAt FROM bot_work_events i
      JOIN bot_work_events o ON o.work_id=i.work_id AND o.work_run_id=i.work_run_id AND o.causation_id=i.causation_id
        AND o.kind=? AND o.authority='host' AND o.seq>i.seq AND o.persisted_at>=i.persisted_at AND o.persisted_at<?
        AND json_extract(o.payload_json,'$.operation')=json_extract(i.payload_json,'$.operation')
        AND json_extract(o.payload_json,'$.result')='native-terminal'
      WHERE i.work_id=? AND i.work_run_id=? AND i.causation_id=? AND i.kind=? AND i.authority='host'
        AND json_type(i.payload_json,'$.checkoutWrite')='object' ORDER BY i.seq LIMIT 33`)
      .all(eventKinds.observation,before,row.work_id,row.work_run_id,row.id,eventKinds.effect));
    if(rows.length>32)return [];
    return rows.flatMap(record=>{
      const issued=retainedCheckoutWrite.parse(JSON.parse(record.issued));
      const {result,observationDigest,...terminal}=terminalCheckoutWrite.parse(JSON.parse(record.terminal));
      const {checkoutWrite:write}=issued;
      if(result!=='native-terminal'||!matches(issued,terminal)||issued.taskId!==source.taskId||issued.runId!==source.runId||
        issued.turnId!==source.turnId||issued.nativeTurnId!==source.nativeTurnId||issued.bindingId!==source.bindingId||
        issued.generation!==source.generation||issued.targetDigest!==hash(join(checkout,write.path)))return [];
      return [{...write,requestDigest:issued.workerRequestDigest??issued.requestDigest,observationDigest,
        issued:{sequence:record.issuedSeq,observedAt:record.issuedAt},terminal:{sequence:record.terminalSeq,observedAt:record.terminalAt}}];
    });
  }

  private boundWorkspace(scope:Pick<Scope,'workspaceId'|'taskId'|'contractDigest'>,row:ExecutionAttemptRow){
    const workspace=workspaceSchema.parse(this.db.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=? AND child_task_id=?').get(scope.workspaceId,scope.taskId));
    const task=this.store.task(scope.taskId);
    if(row.agent_task_id!==scope.taskId||row.contract_digest!==scope.contractDigest||!task||task.archived_at!==null||
        !workspacePathWithin(workspace.path,exactWorkspaceDirectory(task.cwd).path)||isProjectTextCandidateRegistration(this.db,workspace.workspace_id)||
        !this.db.prepare("SELECT 1 FROM agent_intents WHERE action='worktree_add' AND state='done' AND json_extract(result_json,'$.workspaceId')=?").get(workspace.workspace_id))
      throw Error('原生 Git 登记不属于当前实际尝试及执行工作副本');
    assertRegisteredGitCheckout(this.db,workspace);
    return workspace;
  }

  private requirePrivateObjects(scope:Pick<Scope,'objects'>,row:ExecutionAttemptRow){
    const capsule=exactWorkspaceDirectory(this.root);
    const owner=exactLocalGitObjectStore(dirname(scope.objects.path));
    if(owner.path!==join(capsule.path,row.id,'writer.git','objects')||!matches(owner,scope.objects))
      throw Error('原作者独立 Git 对象库身份已变化');
    if(process.platform!=='win32'&&(lstatSync(capsule.path).mode&0o077||lstatSync(join(capsule.path,row.id)).mode&0o077))
      throw Error('原作者 Git 目录缺私有访问权限');
    this.objectContents(owner);
  }

  private boundCheckout(workspace:Workspace,scope:Pick<Scope,'sourceHead'>){
    const physical=observeRegisteredGitCheckout(workspace),branch='refs/heads/'+workspace.branch;
    if(this.text(workspace.path,'symbolic-ref','--quiet','HEAD')!==branch||
        unfinishedGitOperations(workspace.path,name=>this.text(workspace.path,'rev-parse','--git-path',name)).length)
      throw Error('实际 Git 候选分支或工作状态已变化');
    if(this.text(workspace.path,'merge-base',workspace.base_commit,scope.sourceHead)!==workspace.base_commit)
      throw Error('原生 Git 登记父版本不属于实际工作副本基线');
    return {...physical,branch,objects:exactLocalGitObjectStore(physical.common.path)};
  }

  private complete(workspace:Workspace,intent:Observation){
    const path=workspace.path;
    if(this.text(path,'rev-parse','--verify','HEAD^{commit}')!==intent.candidate)return false;
    if(this.text(path,'show','-s','--no-show-signature','--format=%P',intent.candidate)!==intent.before||
      this.text(path,'status','--porcelain=v1','--untracked-files=all')!=='')
      throw Error('原分支已指向候选，实际索引或工作副本仍待核对');
    return true;
  }

  hasScope(row:ExecutionAttemptRow){return !!this.readEvent(row,eventKinds.scope,scopeSchema);}

  /** Inspect an unpublished author commit with a disposable host index. No
   * real checkout index, branch, private writer or object is updated here. */
  private pendingCandidate(scope:Scope,row:ExecutionAttemptRow,workspace:Workspace,shared:Identity){
    this.requirePrivateObjects(scope,row);
    const refs=exactWorkspaceDirectory(join(dirname(scope.objects.path),'refs','heads'));
    const candidate=this.readCandidateId(join(refs.path,'willyou-author'));
    this.compareCandidate(scope,workspace,shared,candidate);
    return candidate;
  }

  private readCandidateId(file:string){
    const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try{
      const st=fstatSync(fd);
      if(!st.isFile()||st.nlink!==1||![41,65].includes(st.size))throw Error('原生作者引用无效');
      const body=readFileSync(fd,'utf8'),candidate=oid.parse(body.trimEnd());
      if(body!==candidate+'\n')throw Error('原生作者引用格式无效');
      return candidate;
    }finally{closeSync(fd);}
  }

  private compareCandidate(scope:Scope,workspace:Workspace,shared:Identity,candidate:string){
    const path=workspace.path,objects={private:scope.objects,shared};
    const text=(...args:string[])=>this.run(path,args,{objects}).toString('utf8').trim();
    if(!scope.author?.policy?.workerId||this.text(path,'rev-parse','--verify','HEAD^{commit}')!==scope.sourceHead||
      text('show','-s','--no-show-signature','--format=%P',candidate)!==scope.sourceHead||
      this.text(path,'diff-index','--cached','--name-only',scope.sourceHead,'--')!=='')
      throw Error('原作者私有提交或实际 Git 基线已变化');
    const paths=this.candidatePaths(scope,candidate,(...args)=>this.run(path,args,{objects}));
    const scratch=mkdtempSync(join(this.root,'compare-'));
    try{
      const read=(...args:string[])=>this.run(path,args,{objects,index:join(scratch,'index')});
      read('read-tree',candidate);
      read('update-index','--refresh');
      if(read('diff-files','--name-only','--').length||read('ls-files','--others','--exclude-standard').length)
        throw Error('原作者实际副本与待补交提交不符');
    }finally{rmSync(scratch,{recursive:true,force:true});}
    return paths;
  }

  /** Before the first commit, only new files with exact host write receipts
   * can be recovered. Include ignored files and reject any tracked changes. */
  private uncommittedFiles(scope:Scope,path:string){
    if(this.text(path,'rev-parse','--verify','HEAD^{commit}')!==scope.sourceHead||
      this.run(path,['diff-index','--cached','--name-only','-z',scope.sourceHead,'--']).length||
      this.run(path,['diff-files','--name-only','-z','--']).length)
      throw Error('中断作者的原基线、索引或已跟踪文件已变化');
    const raw=this.run(path,['ls-files','--others','-z']),text=raw.toString('utf8');
    if(!raw.equals(Buffer.from(text))||!text.endsWith('\0'))throw Error('原作者新增文件不可核');
    const paths=z.array(botProjectRelativePathSchema).min(1).max(32).parse(text.slice(0,-1).split('\0'));
    if(paths.some(name=>!permits(scope.writeRoots,name)))throw Error('原作者新增文件越界');
    return paths;
  }

  /** A pre-publication marker is only evidence of preserved draft bytes.
   * Never move a ref, manufacture a command receipt or settle the old turn. */
  interruptedDraft(attemptId:string,workerId:string,successorOwner?:string){
    try{
      const row=this.attempts.row(attemptId);
      if(row.state!=='unknown'||!row.agent_turn_id||!row.agent_task_id||!row.agent_run_id)return null;
      const turn=this.store.inputForTurn(row.agent_turn_id),scope=this.readEvent(row,eventKinds.scope,scopeSchema);
      const prep=this.readEvent(row,eventKinds.prepared,preparedSchema);
      if(!turn?.native_turn_id||turn.status!=='unknown'||turn.error_code!=='HOST_RESTARTED'||
        turn.run_id!==row.agent_run_id||turn.task_id!==row.agent_task_id||!scope?.author||!workerId||
        scope.author.policy?.workerId!==workerId||scope.taskId!==turn.task_id||scope.issued.runId!==turn.run_id||
        scope.issued.turnId!==turn.turn_id||!prep||prep.turnId!==turn.turn_id||prep.workspaceId!==scope.workspaceId||
        prep.sourceHead!==scope.sourceHead||botCanonicalDigest(prep)!==scope.author.preparedDigest||
        !matches(prep.objects,scope.objects)||!matches(prep.writeRoots,scope.writeRoots)||
        this.readEvent(row,eventKinds.intent,observationSchema)||this.readEvent(row,eventKinds.done,observationSchema))return null;
      this.requireKnownEffects(row);
      const workspace=this.boundWorkspace(scope,row),checkout=this.boundCheckout(workspace,scope);
      if(!matches(prep.checkout,checkout.checkout)||!matches(prep.gitDir,checkout.gitDir))return null;
      this.requirePrivateObjects(scope,row);
      const writer=dirname(scope.objects.path),refs=exactWorkspaceDirectory(join(writer,'refs','heads'));
      const marker=join(writer,'willyou-candidate');
      const base=scope.sourceHead,candidate=lstatSync(marker,{throwIfNoEntry:false})?this.readCandidateId(marker):null;
      // The pinned command updates only the private HEAD. A crash may land
      // after that update but before registration. Seal this distinction in
      // the draft digest without treating it as a submission or a receipt.
      const privateHead=this.readCandidateId(join(refs.path,'willyou-author'));
      if(candidate===base||(privateHead!==base&&privateHead!==candidate))return null;
      const writes=this.observedCheckoutWrites(row,{taskId:turn.task_id,turnId:turn.turn_id,runId:turn.run_id,
        bindingId:scope.issued.bindingId,generation:scope.issued.generation,driverId:'codex-app-server',
        nativeTurnId:turn.native_turn_id},workspace.path,Number.MAX_SAFE_INTEGER);
      const latest=new Map(writes.map(w=>[w.path,w]));
      if(!latest.size)return null;
      const paths=candidate===null?this.uncommittedFiles(scope,workspace.path):this.compareCandidate(scope,workspace,checkout.objects,candidate);
      if(paths.length!==latest.size)return null;
      for(const path of paths){
        const write=latest.get(path);
        if(!write)return null;
        const file=join(workspace.path,path);
        if(realpathSync(file)!==file)return null;
        const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
        try{
          const st=fstatSync(fd);
          if(!st.isFile()||st.nlink!==1||st.size!==write.bytes||(!candidate&&(st.mode&0o111)))return null;
          const bytes=readFileSync(fd);
          if(bytes.length!==write.bytes||createHash('sha256').update(bytes).digest('hex')!==write.digest)return null;
          if(candidate&&!bytes.equals(this.run(workspace.path,['cat-file','blob',candidate+':'+path],
            {objects:{private:scope.objects,shared:checkout.objects}})))return null;
        }finally{closeSync(fd);}
      }
      // Keep the physical slot drain independent from business continuity.
      // The archived draft digest also seals the original native history (or
      // its absence) so a different binding cannot be substituted on continue.
      const history=interruptedWriterHistory(this.store,turn.task_id,prep.checkout.path,
        {...scope.issued,preparedDigest:scope.author.preparedDigest},successorOwner);
      return {candidate,base,...(privateHead!==base?{privateHead}:{}),paths,workspaceId:scope.workspaceId,writeDigest:botCanonicalDigest(writes),history,
        resourceIdentity:directoryIdentity(workspace.path,[workspace.path]).identity};
    }catch{return null;}
  }

  private originalCandidate(previous:ExecutionAttemptRow){
    const row=this.attempts.row(previous.id);
    if(row.state!=='completed'||!row.agent_task_id||!row.agent_turn_id||!row.agent_run_id||!row.delegation_id||
      !row.agent_attempt_id||row.settled_at===null||row.reason==='missing-output-supplement'||!matches(previous,row)||
      hasUnclosedNativeGitWorker(this.db,{taskId:row.agent_task_id})||
      !this.db.prepare("SELECT 1 FROM capability_runs WHERE run_id=? AND task_id=? AND ended_at IS NOT NULL AND state='stopped'").get(row.agent_run_id,row.agent_task_id))
      throw Error('原补交作者或写入进程未核实收尾');
    const scope=this.readEvent(row,eventKinds.scope,scopeSchema);
    const intent=this.readEvent(row,eventKinds.intent,observationSchema);
    const done=this.readEvent(row,eventKinds.done,observationSchema);
    if(!scope?.author?.policy?.workerId||scope.taskId!==row.agent_task_id||scope.contractDigest!==row.contract_digest||
      scope.issued.runId!==row.agent_run_id||scope.issued.turnId!==row.agent_turn_id||
      (intent||done)&&(!intent||!done||!matches(intent,done)||botCanonicalDigest(scope)!==done.scopeDigest||
        scope.sourceHead!==done.before||done.paths.some(path=>!permits(scope.writeRoots,path))))
      throw Error('原补交对应的 Git 命令范围或登记结案不可核');
    this.requireAuthorDrain(row,scope.author.policy.workerId);
    this.requireKnownEffects(row);
    const workspace=this.boundWorkspace(scope,row),checkout=this.boundCheckout(workspace,scope);
    const commitSha=done?.candidate??this.pendingCandidate(scope,row,workspace,checkout.objects);
    const receipts=new M14EvidenceAuthority(this.store);
    const command=done?receipts.retainedGitCommand(row,done.operationRef,done.commandReceipt):
      receipts.uniqueGitCommand(row,scope.commandDigest,hash(commitSha+'\n'));
    const {source,reported}=command;
    const policy=scope.author?.policy;
    if(source.bindingId!==scope.issued.bindingId||source.generation!==scope.issued.generation||
      reported.commandDigest!==scope.commandDigest||reported.outputDigest!==hash(commitSha+'\n')||
      reported.cwdDigest!==(policy?.commandCwdDigest??hash(workspace.path))||
      policy?.commandCwdDigest&&policy.commandCwdDigest!==hash(dirname(scope.objects.path)))
      throw Error('原命令与补交 Git 候选或工作目录不符');
    const prep=this.readEvent(row,eventKinds.prepared,preparedSchema);
    if(!prep||botCanonicalDigest(prep)!==scope.author.preparedDigest||!matches(prep.checkout,checkout.checkout)||
      !matches(prep.objects,scope.objects)||!matches(prep.gitDir,checkout.gitDir)||prep.turnId!==row.agent_turn_id)
      throw Error('原作者工作副本准备回执不符');
    if((lstatSync(workspace.path).mode&0o077)||done&&(checkout.branch!==done.branch||!matches(checkout.checkout,done.checkout)||
      !matches(checkout.gitDir,done.gitDir)||!matches(checkout.objects,done.objects)||!this.complete(workspace,done)))
      throw Error('原已登记的 Git 候选或私有工作副本发生变化');
    return {scope,command,published:!!done,candidate:{workspaceId:scope.workspaceId,commitSha}};
  }

  retainedCandidate(previous:ExecutionAttemptRow):BotGitCandidate{
    return this.originalCandidate(previous).candidate;
  }

  private authorizedPrevious(row:ExecutionAttemptRow){
    const previous=row.previous_attempt_id&&this.attempts.row(row.previous_attempt_id);
    if(!previous||row.reason!=='missing-output-supplement'||row.work_run_id!==previous.work_run_id||
      row.work_id!==previous.work_id||row.node_key!==previous.node_key||row.plan_revision_id!==previous.plan_revision_id||
      row.member_id!==previous.member_id||row.member_revision_id!==previous.member_revision_id||
      row.delegation_id!==previous.delegation_id||row.agent_task_id!==previous.agent_task_id||
      row.input_digest!==previous.input_digest||row.contract_digest!==previous.contract_digest||
      !this.db.prepare(`SELECT 1 FROM bot_work_events e JOIN bot_work_decisions d
        ON d.id=e.causation_id AND d.work_run_id=e.work_run_id AND d.action='missing-output-supplement'
        WHERE e.work_id=? AND e.work_run_id=? AND e.authority='host' AND e.kind='missing-output-supplement-reserved'
          AND json_extract(d.input_json,'$.missingAttemptId')=? AND json_extract(e.payload_json,'$.previousAttemptId')=?
          AND json_extract(e.payload_json,'$.nextAttemptId')=?`).get(row.work_id,row.work_run_id,previous.id,previous.id,row.id))
      throw Error('原 Git 补交任务、原始合同或明确授权不符');
    return previous;
  }

  supplementCandidate(row:ExecutionAttemptRow):BotGitCandidate{
    return this.retainedCandidate(this.authorizedPrevious(row));
  }

  publishSupplement(actor:ActualBotActor,row:ExecutionAttemptRow,candidate:BotGitCandidate,roots:readonly string[]){
    const previous=this.authorizedPrevious(row);
    // Artifact submission binds a dispatched attempt only in the final
    // SQLite transaction. Verify its actual M14 turn before touching Git.
    const current=this.db.prepare(`SELECT 1 FROM agent_delegation_attempts d
      JOIN agent_turns t ON t.turn_id=d.child_turn_id AND t.task_id=? AND t.run_id=? AND t.status='started'
      JOIN capability_runs r ON r.run_id=t.run_id AND r.task_id=t.task_id AND r.ended_at IS NULL AND r.binding_id=? AND r.generation=?
      WHERE d.attempt_id=? AND d.delegation_id=? AND d.child_turn_id=?`)
      .get(actor.taskId,actor.runId,actor.nativeBindingId,actor.generation,row.agent_attempt_id,row.delegation_id,actor.turnId);
    if(!current||!matches(this.attempts.row(row.id),row)||actor.taskId!==row.agent_task_id||actor.memberId!==row.member_id||
      actor.memberRevisionId!==row.member_revision_id||actor.workRunId!==row.work_run_id||actor.workId!==row.work_id||
      actor.nodeKey!==row.node_key||candidate.operationRef||!(row.state==='dispatched'&&row.agent_turn_id===null&&row.agent_run_id===null||
        row.state==='active'&&row.agent_turn_id===actor.turnId&&row.agent_run_id===actor.runId))
      throw Error('原补交任务、作者或实际回合不符');
    const original=this.originalCandidate(previous);
    if(!matches(original.candidate,candidate)||original.scope.writeRoots.some(p=>!permits(roots,p)))
      throw Error('只能补交原作者获准的同一 Git 提交');
    if(!original.published)this.publishOriginal(previous,original.scope,candidate.commitSha,original.command);
  }

  /** Startup reconciliation observes the old effect. An unchanged ref or
   * incomplete working tree keeps the original intent pending. */
  recover(){
    const pending=this.db.prepare(`SELECT i.causation_id FROM bot_work_events i
      WHERE i.kind=? AND i.authority='host' AND NOT EXISTS (
        SELECT 1 FROM bot_work_events d WHERE d.kind=? AND d.authority='host'
          AND d.work_id=i.work_id AND d.work_run_id=i.work_run_id AND d.causation_id=i.causation_id)`)
      .pluck().all(eventKinds.intent,eventKinds.done);
    for(const id of pending){
      try{
        const row=this.attempts.row(z.string().parse(id)),scope=this.readEvent(row,eventKinds.scope,scopeSchema);
        const intent=this.readEvent(row,eventKinds.intent,observationSchema);
        if(!scope||!intent||botCanonicalDigest(scope)!==intent.scopeDigest||
          this.db.prepare("SELECT 1 FROM capability_runs WHERE task_id=? AND ended_at IS NULL").get(scope.taskId))continue;
        const workspace=this.boundWorkspace(scope,row),checkout=this.boundCheckout(workspace,scope);
        if(intent.branch===checkout.branch&&matches(intent.checkout,checkout.checkout)&&matches(intent.gitDir,checkout.gitDir)&&
          matches(intent.objects,checkout.objects)&&this.complete(workspace,intent))this.record(row,eventKinds.done,intent);
      }catch{/* An unverified original intent is retained for the actual Work. */}
    }
  }

  /** The scope event is produced only by the native launch authority. An
   * ordinary worktree or a request without this scope follows its existing
   * read-only artifact verification path. */
  register(actor:ActualBotActor,row:ExecutionAttemptRow,candidate:BotGitCandidate,command:NativeCommandObservation,requestedWriteRoots:readonly string[]){
    const scope=this.readEvent(row,eventKinds.scope,scopeSchema);
    if(!scope)return;
    this.requireKnownEffects(row);
    if(candidate.workspaceId!==scope.workspaceId||actor.taskId!==scope.taskId||
      scope.issued.runId!==actor.runId||scope.issued.turnId!==actor.turnId||
      scope.issued.bindingId!==actor.nativeBindingId||scope.issued.generation!==actor.generation||
      scope.writeRoots.some(path=>!permits(requestedWriteRoots,path))||
      command.originalOperationId!==candidate.operationRef||command.reported.commandDigest!==scope.commandDigest||
      this.authorCommandDirectoryMatches(scope,actor,row,command)===false||
      command.reported.outputDigest!==hash(candidate.commitSha+'\n'))
      throw Error('原生命令回执没有报告获准候选的准确 SHA');
    this.publishOriginal(row,scope,candidate.commitSha,command);
  }

  private candidatePaths(scope:Scope,sha:string,read:(...args:string[])=>Buffer){
    const rawPaths=read('diff-tree','-r','--no-renames','--name-only','-z',scope.sourceHead,sha);
    const decoded=rawPaths.toString('utf8');
    if(!rawPaths.equals(Buffer.from(decoded))||!decoded.endsWith('\0'))throw Error('原生候选的精确路径不可核或没有变更');
    const paths=z.array(botProjectRelativePathSchema).min(1).parse(decoded.slice(0,-1).split('\0'));
    if(paths.some(path=>!permits(scope.writeRoots,path)))
      throw Error('原生候选包含超出原获准范围的改动');
    return paths;
  }

  private publishOriginal(row:ExecutionAttemptRow,scope:Scope,commitSha:string,command:NativeCommandObservation){
    const workspace=this.boundWorkspace(scope,row),checkout=this.boundCheckout(workspace,scope);
    const retained=this.readEvent(row,eventKinds.intent,observationSchema);
    const done=this.readEvent(row,eventKinds.done,observationSchema);
    const intentIdentity={candidate:commitSha,operationRef:command.originalOperationId,commandReceipt:command.originalDigest,
      scopeDigest:botCanonicalDigest(scope),checkout:checkout.checkout,gitDir:checkout.gitDir,objects:checkout.objects,
      branch:checkout.branch,before:scope.sourceHead};
    if(retained&&!matches(retained,{...intentIdentity,paths:retained.paths}))throw Error('原生 Git 登记键已有不同候选或工作区身份');
    if(done&&(!retained||!matches(retained,done)))throw Error('原生 Git 登记结案与原意图不符');
    if(retained){
      if(!this.complete(workspace,retained))throw Error('原生 Git 早先登记仍待核对，保留原意图');
      if(!done)this.record(row,eventKinds.done,retained);
      return;
    }
    if(this.text(workspace.path,'rev-parse','--verify','HEAD^{commit}')!==scope.sourceHead)
      throw Error('原当前候选分支已前移，不能登记不同基线');
    this.requirePrivateObjects(scope,row);
    const objects={private:scope.objects,shared:checkout.objects},read=(...args:string[])=>this.run(workspace.path,args,{objects});
    const sha=oid.parse(commitSha);
    if(read('show','-s','--no-show-signature','--format=%P',sha).toString('utf8').trim()!==scope.sourceHead)
      throw Error('原生候选的唯一父提交与原实际基线不符');
    const paths=this.candidatePaths(scope,sha,read);
    const ids=z.array(oid).min(1).parse(read('rev-list','--objects','--no-object-names',sha,'^'+scope.sourceHead).toString('utf8').trim().split('\n'));
    const intent=observationSchema.parse({...intentIdentity,paths});
    this.record(row,eventKinds.intent,intent);
    for(const id of ids){
      const kind=z.enum(['commit','tree','blob']).parse(read('cat-file','-t',id).toString('utf8').trim());
      const body=read('cat-file',kind,id);
      assertGitObjectIdentity(kind,id,body);
      if(this.run(workspace.path,['hash-object','-w','-t',kind,'--stdin'],{input:body}).toString('utf8').trim()!==id)
        throw Error('已核原生 Git 对象登记回执不符');
    }
    const beforeAdvance=this.boundCheckout(workspace,scope);
    if(!matches(beforeAdvance,checkout)||this.text(workspace.path,'rev-parse','--verify','HEAD^{commit}')!==scope.sourceHead)
      throw Error('原生候选工作副本在登记期间发生变化');
    if(this.text(workspace.path,'diff-index','--cached','--name-only',scope.sourceHead,'--')!=='')
      throw Error('原候选工作副本已有暂存改动');
    // read-tree leaves stat entries unset. Refresh verifies the existing
    // working files against that index without checking them out.
    this.run(workspace.path,['read-tree',sha]);
    this.run(workspace.path,['update-index','--refresh']);
    if(this.text(workspace.path,'diff-files','--name-only','--')!=='')
      throw Error('实际作者工作副本与原候选字节不符');
    // Untracked files would remain after changing the ref. Check before CAS.
    if(this.text(workspace.path,'ls-files','--others','--exclude-standard')!=='')
      throw Error('实际作者工作副本仍含未列入候选的文件');
    this.run(workspace.path,['update-ref','-m','WillYou native candidate',checkout.branch,sha,scope.sourceHead]);
    if(!this.complete(workspace,intent))throw Error('原生 Git 登记没有推进到准确候选');
    this.record(row,eventKinds.done,intent);
  }
}
