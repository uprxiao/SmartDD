import {execFileSync} from 'node:child_process';
import {lstatSync,realpathSync,statSync} from 'node:fs';
import {isAbsolute,join,relative,sep} from 'node:path';
import {z} from 'zod';
import type {BotAdmissionRequest} from '@shared/bot-admission';
import type {BotInputVersion} from '@shared/bot-execution';
import {botPlanNodeKey,botPlanOutputKey,botProjectRelativePathSchema,type BotPlanTask} from '@shared/bot-plan';
import type {AgentStore} from '../agent/agent-store';
import {assertManagedGitBase,assertManagedGitSource,managedGitBaseSchema,managedGitIntegrationSchema,managedGitSourceSchema,type ManagedGitBase} from '../agent/managed-work-boundary';
import type {ActualBotActor} from './actor-service';
import type {BotAttemptService,ExecutionAttemptRow} from './attempt-service';
import type {BotArtifactRepository,BotArtifactView,GitArtifactProof} from './artifact-repository';
import type {BotPlanService} from './plan-service';
import {botCanonicalDigest} from './content-store';
import {M14GitArtifactAuthority} from './m14-git-artifact-authority';
import {unfinishedGitOperations} from '../agent/git-operation-state';
import {isProjectTextCandidateRegistration} from '../agent/host-artifact-workspace';
import {assertGitBaseStillReachable,assertRegisteredGitCheckout,exactWorkspaceDirectory,observeRegisteredGitCheckout} from '../agent/registered-workspace-cleanup';
import type {TreeRef} from '../agent/turn-diff-worker';

const commit=z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
const physical=(path:string)=>{const real=realpathSync(path);if(!statSync(real).isDirectory())throw Error('实际 Git 输入目录不可核');return real;};
const inside=(root:string,path:string)=>{const r=relative(root,path);return r===''||!(isAbsolute(r)||r==='..'||r.startsWith('..'+sep));};
const workspaceRow=z.object({workspace_id:z.string(),task_id:z.string(),child_task_id:z.string().nullable(),repo_root:z.string(),path:z.string(),branch:z.string().min(1),base_commit:commit,state:z.string(),kind:z.literal('git_worktree')});
type Workspace=z.infer<typeof workspaceRow>;
type GitInput={versionId:string;digest:string;commitSha:string;workspaceId:string;sourceTaskId:string;repoRoot:string};
const dispatchIntent=z.object({direct:z.literal(false),requestKey:z.string(),gitBase:managedGitBaseSchema.optional()});
const sameSource=(first:ManagedGitBase['source'],second:ManagedGitBase['source'])=>
  botCanonicalDigest(first??null)===botCanonicalDigest(second??null);

/** A passed input report is not proof its actual code was integrated. Check
 * exact current Git input commits against the real source/child before issue.
 * Only read local Git facts; never merge, fetch, switch, commit or rebase. */
export class M14GitInputAuthority{
  constructor(private readonly d:{store:AgentStore;attempts:BotAttemptService;artifacts:BotArtifactRepository;plans:BotPlanService}){}
  private get db(){return this.d.store.sqlite;}
  private ordinaryWorkspace(workspaceId:string){
    if(isProjectTextCandidateRegistration(this.db,workspaceId))throw Error('宿主文本候选不是普通原生 Git 工作副本或原作者成果');
  }
  private readBytes(cwd:string,...args:string[]){
    const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_')));
    return execFileSync('git',['--no-optional-locks','-c','core.fsmonitor=false','-c','core.untrackedCache=false','-C',cwd,...args],{
      env:{...env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_OPTIONAL_LOCKS:'0',GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'},
      timeout:3000,maxBuffer:256*1024,stdio:['ignore','pipe','pipe'],
    });
  }
  private read(cwd:string,...args:string[]){return this.readBytes(cwd,...args).toString('utf8').trim();}
  private repository(cwd:string){
    const dir=physical(cwd),root=physical(this.read(dir,'rev-parse','--show-toplevel'));
    if(!inside(root,dir))throw Error('实际 Git 工作目录不属于原仓库');
    return {cwd:dir,root,common:physical(this.read(root,'rev-parse','--path-format=absolute','--git-common-dir')),head:commit.parse(this.read(root,'rev-parse','--verify','HEAD^{commit}'))};
  }
  sourceBeforeLaunch(cwd:string){
    try{
      const {root,common,head}=this.repository(cwd),s=lstatSync(common,{bigint:true});
      if(!s.isDirectory()||s.isSymbolicLink())throw Error('invalid common directory');
      return {root,head,common:{path:common,device:String(s.dev),inode:String(s.ino)}};
    }
    catch{throw Error('原登记软件项目没有当前可核的 Git 提交');}
  }
  softwareBaseline(registered:ReturnType<typeof exactWorkspaceDirectory>,original:ReturnType<M14GitInputAuthority['sourceBeforeLaunch']>):TreeRef{
    if(botCanonicalDigest(exactWorkspaceDirectory(registered.path))!==botCanonicalDigest(registered))throw Error('原登记软件项目目录物理身份已变化');
    const root=physical(this.read(registered.path,'rev-parse','--show-toplevel'));
    const common=physical(this.read(root,'rev-parse','--path-format=absolute','--git-common-dir'));
    if(!inside(root,registered.path)||root!==original.root||botCanonicalDigest(exactWorkspaceDirectory(common))!==botCanonicalDigest(original.common))
      throw Error('原软件验证 Git 对象库物理身份已变化');
    const sha=commit.parse(original.head);
    const checkout=exactWorkspaceDirectory(root);
    const gitDir=physical(this.read(root,'rev-parse','--path-format=absolute','--git-dir'));
    try{
      if(this.read(root,'rev-parse','--verify',`${sha}^{commit}`)!==sha)throw Error('原 Git 对象类型不符');
      const tree=commit.parse(this.read(root,'rev-parse','--verify',`${sha}^{tree}`));
      return {cwd:root,workTree:root,gitDir,dev:checkout.device,ino:checkout.inode,ref:sha,commit:sha,tree,private:false};
    }catch{throw Error('原正式受理的软件 Git 基线已不可读取');}
  }
  assertAuthorBase(row:ExecutionAttemptRow,cwd:string,original:ReturnType<M14GitInputAuthority['sourceBeforeLaunch']>,preparedHead?:string){
    const actual=this.sourceBeforeLaunch(cwd);
    if(actual.root!==original.root||botCanonicalDigest(actual.common)!==botCanonicalDigest(original.common))
      throw Error('原登记软件项目或 Git 对象库的物理身份已变化');
    // Rework uses the original registered child. Its current inputs and
    // checkout are checked by the existing dispatch and admission authority.
    if(row.reason!=='initial')return;
    const required=this.required(row);
    const repo={cwd,root:actual.root,common:actual.common.path,head:actual.head};
    const intended=preparedHead?this.nativeDispatchIntent(row)?.gitBase:undefined;
    if(intended?.integration){
      if(!intended.source||preparedHead!==intended.commitSha||!this.ancestor(repo.root,original.head,intended.commitSha))
        throw Error('原作者的专属集成基线与冻结项目不符');
      this.verifyDedicatedBase(row,required,repo,intended);
      return;
    }
    if(!preparedHead&&this.needsDedicatedBase(repo,required)){
      const base=this.dedicatedBase(row,required,repo,this.registeredSource(row,required));
      if(base&&this.ancestor(repo.root,original.head,base.commitSha))return;
    }
    const head=preparedHead??actual.head;
    if(head!==original.head&&(!required.inputs.some(input=>input.commitSha===head)||!this.ancestor(actual.root,original.head,head)))
      throw Error('当前 Git 基线不属于原受理基线或本尝试已获准的 Git 输入版本');
    if(preparedHead&&preparedHead!==actual.head&&!this.ancestor(actual.root,preparedHead,actual.head))
      throw Error('原项目当前 Git 版本已不包含原受理基线');
    this.verify(repo,required.inputs,head,required.integration);
  }
  private taskRepo(taskId:string,projectId:string){
    const task=z.object({project_id:z.string(),cwd:z.string(),archived_at:z.number().nullable()}).parse(this.db.prepare('SELECT project_id,cwd,archived_at FROM tasks WHERE id=?').get(taskId));
    if(task.project_id!==projectId||task.archived_at!==null)throw Error('实际 Git 输入任务归属不可核');
    return this.repository(task.cwd);
  }
  private required(row:ExecutionAttemptRow){
    const {node,run,work,nodes}=this.d.plans.hostNode(row.work_run_id,row.node_key),access=node.contract.task.access;
    if(node.row.contract_digest!==row.contract_digest||run.work_id!==row.work_id)throw Error('原 Git 输入合同已变化');
    const finalIntegrationTest=nodes.some(n=>n.contract.task.validation.some(v=>v.defer&&botPlanNodeKey(v.defer.final.validator)===row.node_key));
    const integration=!!node.contract.task.integration;
    const scope={projectId:run.project_id,teamId:run.team_id,origin:work.origin,directoryId:work.row.directory_id,access,workspace:access.workspace};
    if((access.mode!=='write'&&!finalIntegrationTest)||access.workspace==='private-work-documents')return {...scope,integration:false,inputs:[] as GitInput[],sources:[] as BotArtifactView[]};
    const inputs=this.d.attempts.inputs(row);this.d.artifacts.assertInputsCurrent(row.work_run_id,inputs);
    const visited=new Set<string>(),required:GitInput[]=[],sources:BotArtifactView[]=[];
    const collect=(values:readonly BotInputVersion[])=>{
      for(const v of values){
        if(v.kind!=='artifact'||visited.has(v.artifact.versionId))continue;
        visited.add(v.artifact.versionId);
        const a=this.d.artifacts.exact(row.work_run_id,v.artifact,true);
        if(a.gitProof){
          this.ordinaryWorkspace(a.gitProof.workspaceId);
          const w=workspaceRow.parse(this.db.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=?').get(a.gitProof.workspaceId));
          if(w.child_task_id!==a.source.taskId||w.base_commit!==a.gitProof.baseCommit)throw Error('原 Git 产物与实际 M14 工作副本不符');
          required.push({versionId:a.ref.versionId,digest:a.ref.digest,commitSha:a.gitProof.commitSha,workspaceId:w.workspace_id,sourceTaskId:a.source.taskId,repoRoot:physical(w.repo_root)});
          sources.push(a);
        }
        collect(a.inputs);
      }
    };
    collect(inputs);
    if(required.length>256||integration&&!required.length)throw Error('实际 Git 集成输入缺失或过多，请先形成可核的集成合同');
    return {...scope,integration,inputs:required,sources};
  }
  private verify(repo:ReturnType<M14GitInputAuthority['repository']>,inputs:readonly GitInput[],base:string,mayIntegrate=false){
    commit.parse(base);
    const roots=new Set<string>(),commits=new Set<string>();
    for(const input of inputs){
      if(!roots.has(input.repoRoot)){
        if(this.repository(input.repoRoot).common!==repo.common)throw Error('前置 Git 产物不属于当前实际原仓库');
        roots.add(input.repoRoot);
      }
      if(commits.has(input.commitSha))continue;
      if(mayIntegrate){
        // Integration itself must be able to start before the merge.
        // Still independently require the exact object and compatible
        // repository history; never fetch or execute a model-supplied ref.
        if(this.read(repo.root,'rev-parse','--verify',input.commitSha+'^{commit}')!==input.commitSha||!this.read(repo.root,'merge-base',input.commitSha,base))
          throw Error('实际集成前置 Git 对象或共同历史不可核');
        commits.add(input.commitSha);continue;
      }
      try{this.read(repo.root,'merge-base','--is-ancestor',input.commitSha,base);}
      catch(error){if((error as {status?:number}).status===1)throw Error('前置 Git 产物尚未实际集成到本次准确基线：'+input.commitSha);throw Error('前置 Git 产物祖先关系实际不可核：'+input.commitSha);}
      commits.add(input.commitSha);
    }
  }
  private registeredSource(row:ExecutionAttemptRow,required:ReturnType<M14GitInputAuthority['required']>){
    const frozen=this.d.plans.frozenDirectory(row.work_run_id,row.work_id);
    if(!frozen.actual||!frozen.registered||!frozen.registeredId||frozen.registeredId!==required.directoryId||!sameSource(
      {...frozen.actual,directoryId:frozen.registeredId},{...frozen.registered,directoryId:frozen.registeredId},
    ))throw Error('原登记 Git 源目录没有正式受理证明');
    const source={...frozen.actual,directoryId:frozen.registeredId};
    assertManagedGitSource(this.db,required.projectId,source);
    return source;
  }
  private needsDedicatedBase(repo:ReturnType<M14GitInputAuthority['repository']>,required:ReturnType<M14GitInputAuthority['required']>){
    return !required.integration&&required.workspace==='isolated-worktree'&&required.access.mode==='write'&&
      required.inputs.some(input=>!this.ancestor(repo.root,input.commitSha,repo.head));
  }
  private dedicatedBase(row:ExecutionAttemptRow,required:ReturnType<M14GitInputAuthority['required']>,
    repo:ReturnType<M14GitInputAuthority['repository']>,source:NonNullable<ManagedGitBase['source']>,registeredHead=repo.head):ManagedGitBase|null{
    if(source.path!==repo.root)throw Error('专属 Git 集成与原登记仓库不符');
    for(const input of this.d.attempts.inputs(row)){
      if(input.kind!=='artifact')continue;
      const key=botPlanNodeKey(input.source.node);
      const producer=this.d.plans.hostNode(row.work_run_id,key).node;
      if(producer.contract.task.integration?.outputKey!==input.source.outputKey)continue;
      const artifact=this.d.artifacts.exact(row.work_run_id,input.artifact,true);
      const proof=artifact.gitProof;
      if(!proof||!required.inputs.every(item=>this.ancestor(repo.root,item.commitSha,proof.commitSha)))continue;
      if(!this.d.attempts.dependencyReady(row.work_run_id,row.node_key,key))throw Error('专属 Git 集成的当前质量关卡已失效');
      const sealed=new M14GitArtifactAuthority(this.d.store).historicalSource(artifact,required.projectId,required.teamId);
      this.verify(repo,required.inputs,proof.commitSha);
      const result:ManagedGitBase={repoRoot:repo.root,commitSha:proof.commitSha,source,integration:{
        workRunId:row.work_run_id,attemptId:artifact.attemptId,workspaceId:proof.workspaceId,
        artifactId:artifact.ref.artifactId,versionId:artifact.ref.versionId,digest:artifact.ref.digest,
        receiptDigest:proof.receiptDigest,registeredHead,
        physical:observeRegisteredGitCheckout({path:sealed.originalCheckoutPath,repo_root:repo.root}),
      }};
      assertManagedGitBase(this.db,required.projectId,result);
      return result;
    }
    return null;
  }
  private verifyDedicatedBase(row:ExecutionAttemptRow,required:ReturnType<M14GitInputAuthority['required']>,
    repo:ReturnType<M14GitInputAuthority['repository']>,base:ManagedGitBase){
    if(!base.source||!base.integration||!sameSource(this.registeredSource(row,required),base.source)||
      botCanonicalDigest(this.dedicatedBase(row,required,repo,base.source,base.integration.registeredHead))!==botCanonicalDigest(base))
      throw Error('原专属 Git 集成的冻结基线已变化');
  }
  private nativeDispatchIntent(row:ExecutionAttemptRow){
    const event=this.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent' AND authority='host' AND causation_id=?")
      .get(row.work_run_id,row.id);
    return event?dispatchIntent.parse(JSON.parse(z.object({payload_json:z.string()}).parse(event).payload_json)):null;
  }
  private child(row:ExecutionAttemptRow,taskId:string,required:ReturnType<M14GitInputAuthority['required']>,admissionTurnId?:string){
    const delegated=row.delegation_id&&required.workspace==='isolated-worktree'
      ?z.object({child_task_id:z.string(),request_key:z.string(),target_json:z.string()}).parse(this.db.prepare('SELECT child_task_id,request_key,target_json FROM agent_delegations WHERE delegation_id=?').get(row.delegation_id)):null;
    const targetGit=delegated?z.object({gitSource:managedGitSourceSchema.optional(),gitIntegration:managedGitIntegrationSchema.optional()})
      .parse(JSON.parse(delegated.target_json)):undefined;
    const targetSource=targetGit?.gitSource;
    if(targetSource){
      if(delegated?.child_task_id!==taskId||targetSource.directoryId!==required.directoryId)throw Error('原登记 Git 源目录不属于当前实际委派');
      assertManagedGitSource(this.db,required.projectId,targetSource);
    }
    const intent=row.reason==='initial'&&delegated?this.nativeDispatchIntent(row):null;
    if(!required.inputs.length&&!targetSource&&!intent?.gitBase?.source){
      if(required.workspace==='isolated-worktree'){
        const saved=this.db.prepare("SELECT * FROM agent_workspaces WHERE child_task_id=? AND kind='git_worktree' AND state='ready' ORDER BY rowid DESC LIMIT 1").get(taskId);
        if(saved)assertRegisteredGitCheckout(this.db,workspaceRow.parse(saved));
      }
      return null;
    }
    for(const candidate of z.array(z.object({workspace_id:z.string()})).parse(this.db.prepare("SELECT workspace_id FROM agent_workspaces WHERE child_task_id=? AND kind='git_worktree' AND state<>'archived'").all(taskId)))this.ordinaryWorkspace(candidate.workspace_id);
    const repo=this.taskRepo(taskId,required.projectId);
    this.verify(repo,required.inputs,repo.head,required.integration);
    let workspace:Workspace|null=null;
    if(required.workspace==='isolated-worktree'){
      workspace=workspaceRow.parse(this.db.prepare("SELECT * FROM agent_workspaces WHERE child_task_id=? AND kind='git_worktree' AND state='ready' ORDER BY rowid DESC LIMIT 1").get(taskId));
      assertRegisteredGitCheckout(this.db,workspace);
      if(physical(workspace.path)!==repo.root||physical(workspace.repo_root)===repo.root||this.repository(workspace.repo_root).common!==repo.common)throw Error('后票实际隔离工作副本归属不可核');
      // Ordinary initial tasks start from already integrated code. The
      // explicit integration task is bound to its original real base and
      // exact source objects, and must prove ancestry at artifact submission.
      // A later authorized rework reuses that exact child and may have since
      // integrated new inputs, so check its actual current committed HEAD.
      if(row.reason==='initial'){
        this.verify(repo,required.inputs,workspace.base_commit,required.integration);
        if(row.delegation_id){
          const base=intent?.gitBase;
          if(!delegated)throw Error('后票缺原受理 Git 收据');
          const target=z.object({strategy:z.literal('git'),baseCommit:commit,repoRoot:z.string()}).parse(JSON.parse(delegated.target_json));
          if(!base||intent?.requestKey!==row.request_key||delegated.request_key!==row.request_key||delegated.child_task_id!==taskId||
            target.baseCommit!==base.commitSha||workspace.base_commit!==target.baseCommit||target.repoRoot!==base.repoRoot||
            physical(workspace.repo_root)!==base.repoRoot||!sameSource(base.source,targetSource)||
            botCanonicalDigest(base.integration??null)!==botCanonicalDigest(targetGit?.gitIntegration??null))
            throw Error('后票实际工作副本基线与原受理 Git 收据不一致');
          // A prepared checkout is not proof the source still contains the
          // approved base. After issue, keep the already authorized snapshot.
          if(admissionTurnId&&!this.db.prepare('SELECT 1 FROM bot_admissions WHERE task_id=? AND turn_id=? AND attempt_id=? AND run_id IS NOT NULL')
            .get(taskId,admissionTurnId,row.id)){
            if(base.integration)this.verifyDedicatedBase(row,required,this.repository(base.repoRoot),base);
            else assertGitBaseStillReachable(base.repoRoot,base.commitSha);
          }
        }
      }
    }
    return botCanonicalDigest({inputs:required.inputs,integration:required.integration,repo:repo.common,workspace:workspace?{id:workspace.workspace_id,base:workspace.base_commit,root:repo.root}:null,
      ...(targetSource?{source:targetSource}:{})});
  }
  dispatch(actor:Pick<ActualBotActor,'taskId'>,row:ExecutionAttemptRow,direct:boolean):ManagedGitBase|null{
    const required=this.required(row);
    if(direct){if(required.inputs.length)this.child(row,actor.taskId,required);return null;}
    const prior=row.previous_attempt_id?this.d.attempts.row(row.previous_attempt_id):null;
    if(prior?.delegation_id){if(!prior.agent_task_id)throw Error('原返工实际 Git 任务不可核');this.child(row,prior.agent_task_id,required);return null;}
    const original=row.state==='dispatching'?this.nativeDispatchIntent(row)?.gitBase:undefined;
    if(original?.integration){
      this.verifyDedicatedBase(row,required,this.repository(original.repoRoot),original);
      return original;
    }
    const groupSource=required.origin.kind==='group'&&required.workspace==='isolated-worktree'&&required.access.mode==='write'
      ?this.registeredSource(row,required):undefined;
    const source=groupSource&&this.d.store.task(actor.taskId)?.cwd!==groupSource.path?groupSource:undefined;
    if(!required.inputs.length&&!source)return null;
    const repo=source?this.repository(source.path):this.taskRepo(actor.taskId,required.projectId);
    if(source&&repo.root!==source.path)throw Error('原登记 Git 源目录不是实际仓库根');
    if(this.needsDedicatedBase(repo,required)){
      const base=this.dedicatedBase(row,required,repo,groupSource??this.registeredSource(row,required));
      if(base)return base;
    }
    this.verify(repo,required.inputs,repo.head,required.integration);
    return required.workspace==='isolated-worktree'?{repoRoot:repo.root,commitSha:repo.head,...(source?{source}:{})}:null;
  }
  admission(input:BotAdmissionRequest){
    if(!input.attemptId)return null;
    const row=this.d.attempts.row(input.attemptId);
    if(row.work_run_id!==input.workRunId||row.work_id!==input.workId||row.agent_task_id!==input.taskId||row.member_id!==input.memberId)throw Error('后票实际 Git 准入身份不符');
    return this.child(row,input.taskId,this.required(row),input.turnId);
  }
  integrationCandidate(row:ExecutionAttemptRow){
    const {node}=this.d.plans.hostNode(row.work_run_id,row.node_key),contract=node.contract.task.integration;
    const required=this.required(row),taskId=row.agent_task_id;
    if(!contract||!required.integration||required.workspace!=='isolated-worktree'||!row.delegation_id||!taskId)
      throw Error('实际尝试未获独立 Git 集成合同');
    this.child(row,taskId,required);
    const repo=this.taskRepo(taskId,required.projectId),workspace=workspaceRow.parse(this.db.prepare(
      "SELECT * FROM agent_workspaces WHERE child_task_id=? AND kind='git_worktree' AND state='ready'").get(taskId));
    const inputs=this.d.attempts.inputs(row),historical=new M14GitArtifactAuthority(this.d.store);
    const approved=contract.sources.map(source=>{
      const key=botPlanNodeKey(source.node);
      const input=inputs.find(value=>value.kind==='artifact'&&botPlanOutputKey(value.source)===botPlanOutputKey(source));
      if(input?.kind!=='artifact'||!this.d.attempts.dependencyReady(row.work_run_id,row.node_key,key))
        throw Error('实际集成前置成果或原质量门已变化：'+botPlanOutputKey(source));
      const artifact=this.d.artifacts.exact(row.work_run_id,input.artifact,true);
      const proven=historical.historicalSource(artifact,required.projectId,required.teamId);
      return {source,ref:artifact.ref,commitSha:proven.after.commit};
    });
    const base=workspace.base_commit;
    const containsAll=(candidate:string)=>required.inputs.every(input=>this.ancestor(repo.root,input.commitSha,candidate));
    const target=[base,...approved.map(input=>input.commitSha)].find(candidate=>this.ancestor(repo.root,base,candidate)&&containsAll(candidate));
    if(!target)throw Error('已审核的实际集成输入存在分叉，原工作副本未推进');
    this.verify(repo,required.inputs,target);
    this.candidateScope(repo,row,{baseCommit:base,commitSha:target},required);
    return {outputKey:contract.outputKey,approved,workspaceId:workspace.workspace_id,baseCommit:base,commitSha:target,physical:observeRegisteredGitCheckout(workspace)};
  }
  private changedPaths(root:string,before:string,after:string){
    try{
      commit.parse(before);commit.parse(after);
      // Read exact tree-entry changes, not file contents or an executable
      // diff driver. Rename endpoints must be checked separately. NUL
      // framing preserves the literal pathname (including whitespace).
      const bytes=this.readBytes(root,'diff','--no-ext-diff','--no-textconv','--no-renames','--no-relative','--ignore-submodules=none','--name-only','-z',before,after,'--');
      if(!bytes.length)return new Set<string>();
      const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
      if(!text.endsWith('\0')||!Buffer.from(text,'utf8').equals(bytes))throw Error('literal path identity');
      const paths=text.slice(0,-1).split('\0').map(p=>{const path=botProjectRelativePathSchema.parse(p);if(path==='.')throw Error('not a tree leaf');return path;});
      return new Set(paths);
    }catch{throw Error('实际 Git 候选完整路径差异不可核');}
  }
  private ancestor(root:string,before:string,after:string){
    try{this.read(root,'merge-base','--is-ancestor',commit.parse(before),commit.parse(after));return true;}
    catch(e){if((e as {status?:number}).status===1)return false;throw Error('实际 Git 候选谱系不可核');}
  }
  private writeRoots(access:BotPlanTask['access']){
    const paths=access.paths.filter(p=>p.operation==='write').map(p=>p.path);
    if(access.mode!=='write'||access.workspace==='private-work-documents'||!paths.length)throw Error('实际 Git 候选缺冻结项目写入范围');
    return paths;
  }
  private inWriteScope(path:string,roots:readonly string[]){return roots.some(root=>root==='.'||path===root||path.startsWith(root+'/'));}
  /**
   * Necessary publication postcondition; never a grant or a statement
   * about what an executor actually read/wrote before this clean commit.
   * An ordinary rework can retain exact new, current input tree entries
   * in its original worktree; integration itself has its own full scope.
   */
  private candidateScope(repo:ReturnType<M14GitInputAuthority['repository']>,row:ExecutionAttemptRow,proof:Pick<GitArtifactProof,'baseCommit'|'commitSha'>,required:ReturnType<M14GitInputAuthority['required']>){
    const roots=this.writeRoots(required.access),outside=(p:string)=>!this.inWriteScope(p,roots);
    // A submission is checked again inside the publication transaction.
    // Reuse exact immutable tree observations within each individual check;
    // never carry them between checks or leave a partial scope result green.
    const started=performance.now(),diffs=new Map<string,Set<string>>(),ancestors=new Map<string,boolean>();
    const bounded=<T>(read:()=>T)=>{
      if(performance.now()-started>30_000)throw Error('实际 Git 候选范围完整核验超时，未登记成果');
      const value=read();
      if(performance.now()-started>30_000)throw Error('实际 Git 候选范围完整核验超时，未登记成果');
      return value;
    };
    const paths=(a:string,b:string)=>{
      const key=[a,b].sort().join(':');
      const prior=diffs.get(key);if(prior)return prior;
      const result=a===b?new Set<string>():bounded(()=>this.changedPaths(repo.root,a,b));
      diffs.set(key,result);return result;
    };
    const ancestorOf=(a:string,b:string)=>{
      const key=a+':'+b,prior=ancestors.get(key);if(prior!==undefined)return prior;
      const result=a===b||bounded(()=>this.ancestor(repo.root,a,b));ancestors.set(key,result);return result;
    };
    const base=proof.baseCommit,head=proof.commitSha,changed=paths(base,head);
    const ownOutside=[...changed].filter(outside);
    const scopeError=()=>Error('实际 Git 候选改动不属于当前冻结写入范围，且无可核的精确前置继承');
    if(row.reason==='initial'&&!required.integration&&!changed.size)
      throw Error('首次实现成果相对原基线没有实际变更');
    if(required.integration||row.reason==='initial'){
      if(ownOutside.length)throw scopeError();
      return;
    }
    const newSources=required.sources.filter(a=>a.gitProof&&!ancestorOf(a.gitProof.commitSha,base));
    if(!newSources.length){if(ownOutside.length)throw scopeError();return;}
    // Only independently sealed current inputs, not an arbitrary new HEAD,
    // can justify an inherited leaf outside the returning author's scope.
    const authorities=new Map<string,Set<string>>(),relevant=new Set(ownOutside);
    const historical=new M14GitArtifactAuthority(this.d.store);
    for(const source of newSources){
      const version=bounded(()=>historical.historicalSource(source,required.projectId,required.teamId));
      const producer=this.d.attempts.row(source.attemptId);
      const {node}=this.d.plans.hostNode(row.work_run_id,producer.node_key);
      if(producer.work_run_id!==row.work_run_id||producer.contract_digest!==node.row.contract_digest)
        throw Error('原前置成果冻结写入合同不可核');
      const upstreamRoots=this.writeRoots(node.contract.task.access);
      for(const path of paths(version.before.commit,version.after.commit)){
        if(!outside(path))continue;
        relevant.add(path);
        if(!this.inWriteScope(path,upstreamRoots))continue;
        const set=authorities.get(path)??new Set<string>();set.add(version.after.commit);authorities.set(path,set);
      }
    }
    if(!relevant.size)return;
    // Resolve only exact current maximal input commits. For each path
    // compare their tree entries against base and the actual common ancestor.
    // Incompatible source changes outside the local write scope are never
    // silently resolved by the returning author or by this reader.
    const inputHeads=[...new Set(newSources.map(a=>commit.parse(a.gitProof!.commitSha)))];
    const maximal=bounded(()=>this.read(repo.root,'merge-base','--independent',...inputHeads)).split('\n').map(v=>commit.parse(v));
    if(!maximal.length||new Set(maximal).size!==maximal.length||maximal.some(v=>!inputHeads.includes(v)))throw Error('原前置集成谱系不可核');
    const inherited=new Set<string>();
    for(const input of maximal){
      const difference=paths(base,input);
      if(![...relevant].some(p=>difference.has(p)))continue;
      const common=bounded(()=>this.read(repo.root,'merge-base','--all',base,input)).split('\n');
      if(common.length!==1)throw Error('当前前置与原基线的继承关系不明确');
      const ancestor=commit.parse(common[0]),fromBase=paths(ancestor,base),fromInput=paths(ancestor,input);
      const fromHead=paths(input,head);
      for(const path of relevant){
        if(!difference.has(path)||!fromInput.has(path))continue;
        if(fromBase.has(path)||fromHead.has(path))throw scopeError();
        // An ancestor that once changed this path is not authority for a
        // different tree entry in a later input. Require the exact entry
        // (including mode, object identity or absence) of a current
        // source whose own frozen write range contains the path.
        const owned=[...(authorities.get(path)??[])].some(source=>ancestorOf(source,input)&&!paths(source,input).has(path));
        if(!owned)throw scopeError();
        inherited.add(path);
      }
    }
    if(ownOutside.some(p=>!inherited.has(p)))throw scopeError();
  }
  verifyCandidate(row:ExecutionAttemptRow,proof:GitArtifactProof){
    this.ordinaryWorkspace(proof.workspaceId);
    const required=this.required(row);
    if(!row.agent_task_id)throw Error('实际实现或集成候选缺原执行任务');
    const repo=this.taskRepo(row.agent_task_id,required.projectId),workspace=workspaceRow.parse(this.db.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=?').get(proof.workspaceId));
    if(workspace.child_task_id!==row.agent_task_id||workspace.base_commit!==proof.baseCommit||workspace.state!=='ready'||physical(workspace.path)!==repo.root||
      physical(workspace.repo_root)===repo.root||this.repository(workspace.repo_root).common!==repo.common||repo.head!==proof.commitSha||
      !this.ancestor(repo.root,proof.baseCommit,proof.commitSha))
      throw Error('实际实现或集成候选原工作副本或提交不可核');
    assertRegisteredGitCheckout(this.db,workspace);
    // Even when execution was legitimately authorized to integrate
    // unmerged inputs, publication is never allowed on an old base.
    this.verify(repo,required.inputs,proof.commitSha);
    if(row.reason==='initial')this.verify(repo,required.inputs,proof.baseCommit,required.integration);
    this.candidateScope(repo,row,proof,required);
    // This is a publication boundary, not a live integrator's action gate.
    // Check again after reading the immutable input/scope facts, so an
    // unfinished operation is not mistaken for the completed candidate.
    const operations=unfinishedGitOperations(repo.root,name=>this.read(repo.root,'rev-parse','--git-path',name));
    if(operations.length||this.read(repo.root,'ls-files','-u','-z')!=='')
      throw Error('实际实现或集成候选有未结束 Git 操作或未合并索引：'+operations.join('、'));
    const final=this.repository(repo.root);
    if(final.root!==repo.root||final.common!==repo.common||final.head!==proof.commitSha||
      this.read(repo.root,'symbolic-ref','--quiet','HEAD')!=='refs/heads/'+workspace.branch||
      this.read(repo.root,'status','--porcelain=v1','--untracked-files=all')!=='')
      throw Error('实际实现或集成候选在核验期间已变化');
  }
  // Missing-file facts must be true in both the exact authored commit and
  // the registered physical worktree at receipt registration. This is not a
  // semantic test result; a separate qualified original operation is needed.
  verifyMissing(row:ExecutionAttemptRow,target:BotArtifactView,paths:readonly string[]){
    const proof=target.gitProof,{run}=this.d.plans.hostRun(row.work_run_id);
    if(!proof||target.attemptId!==row.id||target.source.taskId!==row.agent_task_id||!paths.length)throw Error('延期缺当前实际实现的 Git 身份');
    this.ordinaryWorkspace(proof.workspaceId);
    const workspace=workspaceRow.parse(this.db.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=?').get(proof.workspaceId));
    const repo=this.taskRepo(target.source.taskId,run.project_id);
    if(workspace.child_task_id!==target.source.taskId||physical(workspace.path)!==repo.root||workspace.base_commit!==proof.baseCommit||
      workspace.state!=='ready'||repo.head!==proof.commitSha||this.repository(workspace.repo_root).common!==repo.common)
      throw Error('延期所核物理工作副本或当前提交不是原实现版本');
    for(const path of paths){
      if(path==='.'||isAbsolute(path)||path.includes('\\')||path.split('/').some(p=>!p||p==='.'||p==='..'))throw Error('延期缺失文件不是规范项目相对路径');
      if(this.read(repo.root,'--literal-pathspecs','ls-tree','--full-tree',proof.commitSha,'--',path))throw Error('延期文件实际已存在于当前实现提交：'+path);
      let current=repo.root,missing=false;
      for(const [i,part] of path.split('/').entries()){
        current=join(current,part);
        try{
          const entry=lstatSync(current);
          if(entry.isSymbolicLink()||i===path.split('/').length-1||!entry.isDirectory())throw Error('延期文件实际存在或不是无歧义缺失路径：'+path);
        }catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT'){missing=true;break;}throw error;}
      }
      if(!missing)throw Error('延期缺失事实未能核实：'+path);
    }
  }
}
