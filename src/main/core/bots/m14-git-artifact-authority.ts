import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {realpathSync,statSync} from 'node:fs';
import {relative,isAbsolute,sep} from 'node:path';
import {z} from 'zod';
import type {BotGitCandidate} from '@shared/bot-execution';
import type {AgentStore} from '../agent/agent-store';
import type {ArtifactAuthority} from './artifact-service';
import type {ActualBotActor} from './actor-service';
import type {ExecutionAttemptRow} from './attempt-service';
import {botCanonicalDigest} from './content-store';
import {assertArtifactReadable,type BotArtifactView} from './artifact-repository';
import type {TreeRef} from '../agent/turn-diff-worker';
import {archivedWorkspaceCleanup} from './workspace-cleanup-journal';
import {assertRegisteredGitCheckout,retainedObjectsStillExact,workspacePathWithin} from '../agent/registered-workspace-cleanup';
import {unfinishedGitOperations} from '../agent/git-operation-state';
import {isProjectTextCandidateRegistration} from '../agent/host-artifact-workspace';
import {assertGitObjectIdentity,exactLocalGitObjectStore} from './git-object-identity';
import {M14EvidenceAuthority} from './m14-evidence-authority';
import type {NativeCommandObservation} from './native-command-observation';
import type {BotNativeGitRegistration} from './native-git-registration';
import {projectSnapshotFilePathSchema} from './project-snapshot-inputs';

const commit=z.string().regex(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/);
function physical(path:string){const r=realpathSync(path);if(!statSync(r).isDirectory())throw new Error('实际 Git 工作目录不可核');return r;}
function within(parent:string,child:string){const r=relative(parent,child);return r===''||!(isAbsolute(r)||r==='..'||r.startsWith('..'+sep));}
const gitReceipt=(workspace:{workspace_id:string;branch:string;base_commit:string},path:string,repo:string,head:string,taskId:string,workRunId:string,attemptId:string,nativeCommand?:NativeCommandObservation)=>
  botCanonicalDigest({workspaceId:workspace.workspace_id,path,repo,branch:'refs/heads/'+workspace.branch,baseCommit:workspace.base_commit,head,taskId,workRunId,attemptId,
    ...(nativeCommand?{nativeCommand}:{})});
/** Read-only, bounded local verification of the original registered M14
 * worktree. No fetch, checkout, staging, commit, merge, push or hook. */
export class M14GitArtifactAuthority implements ArtifactAuthority{
  constructor(private readonly store:AgentStore,private readonly git='git',private readonly evidence=new M14EvidenceAuthority(store),
    private readonly registration?:BotNativeGitRegistration){}
  private readBytes(cwd:string,...args:string[]){
    const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_')));
    return execFileSync(this.git,['-c','core.fsmonitor=false','-c','core.untrackedCache=false','-C',cwd,...args],{
      env:{...env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_OPTIONAL_LOCKS:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'},
      encoding:'buffer',timeout:5000,maxBuffer:1024*1024,stdio:['ignore','pipe','pipe'],
    });
  }
  private read(cwd:string,...args:string[]){
    return this.readBytes(cwd,...args).toString('utf8').trim();
  }
  private commonDirectory(cwd:string){
    return physical(this.read(cwd,'rev-parse','--path-format=absolute','--git-common-dir'));
  }
  private originalCommand(actor:ActualBotActor,attempt:ExecutionAttemptRow,operationRef:string,worktree:string,cwd:string){
    let command:NativeCommandObservation;
    try{command=this.evidence.commandObservation(actor,attempt,operationRef);}
    catch(error){throw new Error('当前实际尝试缺原生命令回执',{cause:error});}
    const {source,reported,item}=command;
    if(source.bindingId!==actor.nativeBindingId||source.generation!==actor.generation||source.nativeTurnId!==actor.nativeTurnId||source.driverId!==actor.driverId||
      !command.complete||item.state!=='completed'||item.receiptStatus!=='completed'||reported.fieldProvenance!=='codex-native-fields-v1'||
      !reported.commandDigest||reported.exitCode!==0||!reported.outputDigest)
      throw Error('原生 Git 命令回执不属于当前成功完成的实际回合');
    const sameDirectory=this.registration?.matchesAuthorCommandDirectory(actor,attempt,command)??
      [worktree,cwd].some(path=>createHash('sha256').update(path,'utf8').digest('hex')===reported.cwdDigest);
    if(!sameDirectory)throw Error('原生 Git 命令回执的工作目录不属于当前候选');
    // The original command observation and the verified Git state are sealed
    // together. The observation's snapshot and verdict authorities stay unset.
    return command;
  }
  prepareGit(actor:ActualBotActor,attempt:ExecutionAttemptRow,candidate:BotGitCandidate,writeRoots:readonly string[]){
    if(attempt.reason==='missing-output-supplement'){
      if(!this.registration)throw Error('补交缺原生 Git 登记器');
      return this.registration.publishSupplement(actor,attempt,candidate,writeRoots);
    }
    if(!this.registration?.hasScope(attempt))return;
    if(!candidate.operationRef||actor.taskId!==attempt.agent_task_id||actor.workRunId!==attempt.work_run_id||actor.workId!==attempt.work_id)
      throw Error('原生 Git 候选缺当前实际尝试的命令回执');
    const workspace=z.object({path:z.string()}).parse(this.store.sqlite.prepare('SELECT path FROM agent_workspaces WHERE workspace_id=? AND child_task_id=?').get(candidate.workspaceId,actor.taskId));
    const cwd=z.object({cwd:z.string()}).parse(this.store.sqlite.prepare('SELECT cwd FROM tasks WHERE id=?').get(actor.taskId)).cwd;
    const command=this.originalCommand(actor,attempt,candidate.operationRef,physical(workspace.path),physical(cwd));
    this.registration.register(actor,attempt,candidate,command,writeRoots);
  }
  verifyGit(actor:ActualBotActor,attempt:ExecutionAttemptRow,candidate:BotGitCandidate){
    if(actor.taskId!==attempt.agent_task_id||actor.memberId!==attempt.member_id||actor.workRunId!==attempt.work_run_id||actor.workId!==attempt.work_id)
      throw new Error('Git 候选不属于原实际角色尝试');
    if(attempt.reason==='missing-output-supplement'){
      const retained=this.registration?.supplementCandidate(attempt);
      if(!retained||candidate.operationRef||actor.memberRevisionId!==attempt.member_revision_id||
        candidate.workspaceId!==retained.workspaceId||candidate.commitSha!==retained.commitSha)
        throw Error('补交只能引用原已登记的工作副本和提交，不得另用命令');
    }
    return this.verifyCheckout(actor,attempt,candidate,actor);
  }
  /** Read the physical result of a host fast-forward without claiming the
   * interrupted native turn is still authorized to publish an artifact. */
  observeIntegration(projectId:string,attempt:ExecutionAttemptRow,candidate:BotGitCandidate,operationId:string,requireTreeChange=false){
    if(!attempt.agent_task_id||candidate.operationRef)throw Error('原宿主集成身份不符');
    const taskId=attempt.agent_task_id;
    const proof=this.verifyCheckout({taskId,projectId},attempt,candidate);
    const workspace=z.object({path:z.string(),branch:z.string().min(1)}).parse(this.store.sqlite.prepare(
      'SELECT path,branch FROM agent_workspaces WHERE workspace_id=? AND child_task_id=?').get(candidate.workspaceId,taskId));
    const branch='refs/heads/'+workspace.branch;
    if(requireTreeChange&&this.read(workspace.path,'rev-parse','--verify',proof.baseCommit+'^{tree}')===
      this.read(workspace.path,'rev-parse','--verify',proof.commitSha+'^{tree}'))throw Error('集成版本没有实际文件差异');
    // A matching HEAD alone cannot attribute the move to this operation.
    // An unchanged, expired, missing or subsequently moved ref stays unknown.
    const [last,previous]=this.read(workspace.path,'reflog','show','--no-show-signature','-2','--format=%H%x00%gs',branch,'--').split('\n');
    if(proof.baseCommit===proof.commitSha||last!==proof.commitSha+'\0WillYou-Integration: '+operationId||
      previous?.split('\0')[0]!==proof.baseCommit||this.read(workspace.path,'symbolic-ref','--quiet','HEAD')!==branch||
      this.read(workspace.path,'rev-parse','--verify','HEAD^{commit}')!==proof.commitSha)
      throw Error('实际 Git 集成缺原操作的准确分支变更记录');
    return {proof,branch};
  }
  private verifyCheckout(owner:Pick<ActualBotActor,'taskId'|'projectId'>,attempt:ExecutionAttemptRow,candidate:BotGitCandidate,actor?:ActualBotActor){
    if(isProjectTextCandidateRegistration(this.store.sqlite,candidate.workspaceId))throw Error('宿主文本候选不是普通原生 Git 成果，不可替代原作者提交证明');
    const workspace=z.object({workspace_id:z.string(),task_id:z.string(),child_task_id:z.string().nullable(),kind:z.literal('git_worktree'),repo_root:z.string(),path:z.string(),
      branch:z.string().min(1),base_commit:commit,state:z.literal('ready')}).parse(this.store.sqlite.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=? AND child_task_id=?').get(candidate.workspaceId,owner.taskId));
    assertRegisteredGitCheckout(this.store.sqlite,workspace);
    const task=z.object({project_id:z.string(),cwd:z.string()}).parse(this.store.sqlite.prepare('SELECT project_id,cwd FROM tasks WHERE id=?').get(owner.taskId));
    const path=physical(workspace.path),repo=physical(workspace.repo_root),cwd=physical(task.cwd);
    if(task.project_id!==owner.projectId||!within(path,cwd)||path===repo)throw new Error('原工作副本归属或物理身份不符');
    const common=this.commonDirectory(repo);
    if(physical(this.read(path,'rev-parse','--show-toplevel'))!==path||physical(this.read(repo,'rev-parse','--show-toplevel'))!==repo||
      this.commonDirectory(path)!==common)
      throw new Error('实际 Git 根与原注册工作副本不符');
    const objectStore=exactLocalGitObjectStore(common);
    const settled=()=>{
      const operations=unfinishedGitOperations(path,name=>this.read(path,'rev-parse','--git-path',name));
      if(operations.length||this.read(path,'ls-files','-u','-z')!=='')
        throw Error('实际工作副本有未结束 Git 操作或未合并索引：'+operations.join('、'));
    };
    settled();
    const branch=this.read(path,'symbolic-ref','--quiet','HEAD'),head=commit.parse(this.read(path,'rev-parse','--verify','HEAD^{commit}'));
    if(branch!=='refs/heads/'+workspace.branch||head!==candidate.commitSha||this.read(path,'merge-base',workspace.base_commit,head)!==workspace.base_commit||
      this.read(path,'status','--porcelain=v1','--untracked-files=all')!=='')throw new Error('实际提交、基准、工作副本分支或干净状态不符');
    settled();
    if(this.read(path,'symbolic-ref','--quiet','HEAD')!==branch||this.read(path,'rev-parse','--verify','HEAD^{commit}')!==head)
      throw Error('真实 Git 候选在核验期间已变化');
    if(botCanonicalDigest(exactLocalGitObjectStore(this.commonDirectory(path)))!==botCanonicalDigest(objectStore))
      throw Error('真实 Git 候选的对象库在核验期间已变化');
    if(candidate.operationRef&&!actor)throw Error('原生命令必须由当前实际作者核验');
    const nativeCommand=candidate.operationRef&&actor?this.originalCommand(actor,attempt,candidate.operationRef,path,cwd):undefined;
    const receiptDigest=gitReceipt(workspace,path,repo,head,owner.taskId,attempt.work_run_id,attempt.id,nativeCommand);
    return {workspaceId:workspace.workspace_id,commitSha:head,baseCommit:workspace.base_commit,actualReceiptId:'m14-git:'+receiptDigest,receiptDigest,
      ...(nativeCommand?{nativeCommand}:{})};
  }
  /** Re-verify the original sealed receipt and live ownership, never today's
   * HEAD or a same-named project file. Both exact commit objects may be read
   * even when the registered branch has since advanced. */
  historicalSource(artifact:BotArtifactView,projectId:string,teamId:string){
    const proof=artifact.gitProof;
    if(!proof)throw Error('原成果缺已核实际 Git 版本证明');
    assertArtifactReadable(this.store.sqlite,artifact,projectId,teamId);
    if(isProjectTextCandidateRegistration(this.store.sqlite,proof.workspaceId))throw Error('宿主文本候选不是普通原生 Git 成果，不可使用原作者历史证明');
    const workspace=z.object({workspace_id:z.string(),task_id:z.string(),child_task_id:z.string().nullable(),kind:z.literal('git_worktree'),repo_root:z.string(),path:z.string(),branch:z.string().min(1),base_commit:commit,state:z.enum(['ready','archived'])})
      .parse(this.store.sqlite.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=? AND child_task_id=?').get(proof.workspaceId,artifact.source.taskId));
    const task=z.object({project_id:z.string(),cwd:z.string(),archived_at:z.number().nullable(),agent_archive:z.string().nullable()}).parse(this.store.sqlite.prepare('SELECT t.project_id,t.cwd,t.archived_at,a.archived_at AS agent_archive FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.id=?').get(artifact.source.taskId));
    if(task.project_id!==projectId||task.archived_at!==null||task.agent_archive!==null||workspace.base_commit!==proof.baseCommit)throw Error('原 Git 任务、基准或授权已失效');
    const repo=physical(workspace.repo_root);
    let path:string,readRoot:string;
    if(workspace.state==='ready'){
      assertRegisteredGitCheckout(this.store.sqlite,workspace);
      path=physical(workspace.path);const cwd=physical(task.cwd);
      if(!within(path,cwd)||path===repo||physical(this.read(path,'rev-parse','--show-toplevel'))!==path||
        physical(this.read(repo,'rev-parse','--show-toplevel'))!==repo||
        this.commonDirectory(path)!==this.commonDirectory(repo))
        throw Error('原实际 Git 根与工作副本不符');
      readRoot=path;
    }else{
      // A removed checkout never falls back to a same-named path or today's
      // files. Only an exact successful local-user cleanup with the original
      // retained common-object identity may support historical commit reads.
      const cleanup=archivedWorkspaceCleanup(this.store.sqlite,proof.workspaceId,artifact.workId,artifact.workRunId);
      const evidence=cleanup?.original.evidence,identity=evidence?.physical;
      const original=evidence?.historicalArtifacts.find(v=>v.ref.versionId===artifact.ref.versionId);
      if(!identity||!original||!cleanup?.terminal||identity.workspaceId!==proof.workspaceId||identity.childTaskId!==artifact.source.taskId||
        identity.checkout.path!==workspace.path||identity.repo.path!==workspace.repo_root||repo!==identity.repo.path||
        identity.branch!=='refs/heads/'+workspace.branch||identity.base!==workspace.base_commit||
        !workspacePathWithin(workspace.path,task.cwd)||!retainedObjectsStillExact(identity)||
        original.taskId!==artifact.source.taskId||original.attemptId!==artifact.attemptId||botCanonicalDigest(original.ref)!==botCanonicalDigest(artifact.ref)||
        original.base!==proof.baseCommit||original.head!==proof.commitSha||original.receiptDigest!==proof.receiptDigest)
        throw Error('原工作副本已归档，但精确封存对象或正式清理回执不可核；不替换为当前项目文件');
      assertRegisteredGitCheckout(this.store.sqlite,workspace,identity);
      path=identity.checkout.path;readRoot=repo;
    }
    const objectStore=exactLocalGitObjectStore(this.commonDirectory(readRoot));
    const head=commit.parse(this.read(readRoot,'rev-parse','--verify',proof.commitSha+'^{commit}')),base=commit.parse(this.read(readRoot,'rev-parse','--verify',proof.baseCommit+'^{commit}'));
    if(head!==proof.commitSha||base!==proof.baseCommit||this.read(readRoot,'merge-base',base,head)!==base)throw Error('原封存 Git 版本不可用');
    const digest=gitReceipt(workspace,path,repo,head,artifact.source.taskId,artifact.workRunId,artifact.attemptId,proof.nativeCommand);
    if(proof.receiptDigest!==digest||proof.actualReceiptId!=='m14-git:'+digest)throw Error('原 Git 版本收据摘要不符');
    const identity=statSync(readRoot),gitDir=physical(this.read(readRoot,'rev-parse','--absolute-git-dir'));
    const ref=(value:string):TreeRef=>({cwd:readRoot,dev:String(identity.dev),ino:String(identity.ino),gitDir,workTree:readRoot,
      ref:value,commit:value,tree:commit.parse(this.read(readRoot,'rev-parse','--verify',value+'^{tree}')),private:false});
    const before=ref(base),after=ref(head);
    if(botCanonicalDigest(exactLocalGitObjectStore(this.commonDirectory(readRoot)))!==botCanonicalDigest(objectStore))
      throw Error('原封存 Git 版本的对象库在核验期间已变化');
    return {before,after,versionId:artifact.ref.versionId,originalCheckoutPath:path,
      originalCheckoutDigest:createHash('sha256').update(path,'utf8').digest('hex')};
  }
  /** Compare a content fingerprint only for a changed ordinary file in the
   * already authorized historical source. Never read the live path. */
  matchesChangedFile(source:ReturnType<M14GitArtifactAuthority['historicalSource']>,rawPath:string,expected:{digest:string;bytes:number}){
    const path=projectSnapshotFilePathSchema.parse(rawPath);
    const entry=(ref:TreeRef)=>this.read(ref.cwd,'ls-tree','-z','--full-tree',ref.tree,'--',':(literal)'+path);
    const candidate=entry(source.after),match=/^100(?:644|755) blob ([a-f0-9]{40}(?:[a-f0-9]{24})?)\t([^\0]+)\0$/.exec(candidate);
    if(!match||match[2]!==path||entry(source.before)===candidate)return false;
    const original=this.readBytes(source.after.cwd,'cat-file','blob',match[1]);
    assertGitObjectIdentity('blob',match[1],original);
    return original.length===expected.bytes&&createHash('sha256').update(original).digest('hex')===expected.digest;
  }
}
