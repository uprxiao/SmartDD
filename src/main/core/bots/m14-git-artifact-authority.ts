import {execFileSync} from 'node:child_process';
import {realpathSync,statSync} from 'node:fs';
import {relative,isAbsolute,sep} from 'node:path';
import {z} from 'zod';
import type {AgentStore} from '../agent/agent-store';
import type {ArtifactAuthority} from './artifact-service';
import type {ActualBotActor} from './actor-service';
import type {ExecutionAttemptRow} from './attempt-service';
import {botCanonicalDigest} from './content-store';
import {assertArtifactReadable,type BotArtifactView} from './artifact-repository';
import type {TreeRef} from '../agent/turn-diff-worker';
import {archivedWorkspaceCleanup} from './workspace-cleanup-journal';
import {retainedObjectsStillExact,workspacePathWithin} from '../agent/registered-workspace-cleanup';
import {unfinishedGitOperations} from '../agent/git-operation-state';
import {isProjectTextCandidateRegistration} from '../agent/host-artifact-workspace';

const commit=z.string().regex(/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/);
function physical(path:string){const r=realpathSync(path);if(!statSync(r).isDirectory())throw new Error('实际 Git 工作目录不可核');return r;}
function within(parent:string,child:string){const r=relative(parent,child);return r===''||!(isAbsolute(r)||r==='..'||r.startsWith('..'+sep));}
const gitReceipt=(workspace:{workspace_id:string;branch:string;base_commit:string},path:string,repo:string,head:string,taskId:string,workRunId:string,attemptId:string)=>
  botCanonicalDigest({workspaceId:workspace.workspace_id,path,repo,branch:'refs/heads/'+workspace.branch,baseCommit:workspace.base_commit,head,taskId,workRunId,attemptId});
/** Read-only, bounded local verification of the original registered M14
 * worktree. No fetch, checkout, staging, commit, merge, push or hook. */
export class M14GitArtifactAuthority implements ArtifactAuthority{
  constructor(private readonly store:AgentStore,private readonly git='git'){}
  private read(cwd:string,...args:string[]){
    const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_')));
    return execFileSync(this.git,['-c','core.fsmonitor=false','-c','core.untrackedCache=false','-C',cwd,...args],{
      env:{...env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_OPTIONAL_LOCKS:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'},
      encoding:'utf8',timeout:5000,maxBuffer:1024*1024,stdio:['ignore','pipe','pipe'],
    }).trim();
  }
  verifyGit(actor:ActualBotActor,attempt:ExecutionAttemptRow,candidate:{workspaceId:string;commitSha:string}){
    if(actor.taskId!==attempt.agent_task_id||actor.memberId!==attempt.member_id||actor.workRunId!==attempt.work_run_id||actor.workId!==attempt.work_id)
      throw new Error('Git 候选不属于原实际角色尝试');
    if(isProjectTextCandidateRegistration(this.store.sqlite,candidate.workspaceId))throw Error('宿主文本候选不是普通原生 Git 成果，不可替代原作者提交证明');
    const workspace=z.object({workspace_id:z.string(),task_id:z.string(),child_task_id:z.string().nullable(),kind:z.literal('git_worktree'),repo_root:z.string(),path:z.string(),
      branch:z.string().min(1),base_commit:commit,state:z.literal('ready')}).parse(this.store.sqlite.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=? AND child_task_id=?').get(candidate.workspaceId,actor.taskId));
    const task=z.object({project_id:z.string(),cwd:z.string()}).parse(this.store.sqlite.prepare('SELECT project_id,cwd FROM tasks WHERE id=?').get(actor.taskId));
    const path=physical(workspace.path),repo=physical(workspace.repo_root),cwd=physical(task.cwd);
    if(task.project_id!==actor.projectId||!within(path,cwd)||path===repo)throw new Error('原工作副本归属或物理身份不符');
    if(physical(this.read(path,'rev-parse','--show-toplevel'))!==path||physical(this.read(repo,'rev-parse','--show-toplevel'))!==repo||
      physical(this.read(path,'rev-parse','--path-format=absolute','--git-common-dir'))!==physical(this.read(repo,'rev-parse','--path-format=absolute','--git-common-dir')))
      throw new Error('实际 Git 根与原注册工作副本不符');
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
    const receiptDigest=gitReceipt(workspace,path,repo,head,actor.taskId,attempt.work_run_id,attempt.id);
    return {workspaceId:workspace.workspace_id,commitSha:head,baseCommit:workspace.base_commit,actualReceiptId:'m14-git:'+receiptDigest,receiptDigest};
  }
  /** Re-verify the original sealed receipt and live ownership, never today's
   * HEAD or a same-named project file. Both exact commit objects may be read
   * even when the registered branch has since advanced. */
  historicalSource(artifact:BotArtifactView,projectId:string,teamId:string){
    const proof=artifact.gitProof;
    if(!proof)throw Error('原成果缺已核实际 Git 版本证明');
    assertArtifactReadable(this.store.sqlite,artifact,projectId,teamId);
    if(isProjectTextCandidateRegistration(this.store.sqlite,proof.workspaceId))throw Error('宿主文本候选不是普通原生 Git 成果，不可使用原作者历史证明');
    const workspace=z.object({workspace_id:z.string(),child_task_id:z.string().nullable(),kind:z.literal('git_worktree'),repo_root:z.string(),path:z.string(),branch:z.string().min(1),base_commit:commit,state:z.enum(['ready','archived'])})
      .parse(this.store.sqlite.prepare('SELECT * FROM agent_workspaces WHERE workspace_id=? AND child_task_id=?').get(proof.workspaceId,artifact.source.taskId));
    const task=z.object({project_id:z.string(),cwd:z.string(),archived_at:z.number().nullable(),agent_archive:z.string().nullable()}).parse(this.store.sqlite.prepare('SELECT t.project_id,t.cwd,t.archived_at,a.archived_at AS agent_archive FROM tasks t JOIN agent_tasks a ON a.task_id=t.id WHERE t.id=?').get(artifact.source.taskId));
    if(task.project_id!==projectId||task.archived_at!==null||task.agent_archive!==null||workspace.base_commit!==proof.baseCommit)throw Error('原 Git 任务、基准或授权已失效');
    const repo=physical(workspace.repo_root);
    let path:string,readRoot:string;
    if(workspace.state==='ready'){
      path=physical(workspace.path);const cwd=physical(task.cwd);
      if(!within(path,cwd)||path===repo||physical(this.read(path,'rev-parse','--show-toplevel'))!==path||
        physical(this.read(repo,'rev-parse','--show-toplevel'))!==repo||
        physical(this.read(path,'rev-parse','--path-format=absolute','--git-common-dir'))!==physical(this.read(repo,'rev-parse','--path-format=absolute','--git-common-dir')))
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
      path=identity.checkout.path;readRoot=repo;
    }
    const head=commit.parse(this.read(readRoot,'rev-parse','--verify',proof.commitSha+'^{commit}')),base=commit.parse(this.read(readRoot,'rev-parse','--verify',proof.baseCommit+'^{commit}'));
    if(head!==proof.commitSha||base!==proof.baseCommit||this.read(readRoot,'merge-base',base,head)!==base)throw Error('原封存 Git 版本不可用');
    const digest=gitReceipt(workspace,path,repo,head,artifact.source.taskId,artifact.workRunId,artifact.attemptId);
    if(proof.receiptDigest!==digest||proof.actualReceiptId!=='m14-git:'+digest)throw Error('原 Git 版本收据摘要不符');
    const identity=statSync(readRoot),gitDir=physical(this.read(readRoot,'rev-parse','--absolute-git-dir'));
    const ref=(value:string):TreeRef=>({cwd:readRoot,dev:String(identity.dev),ino:String(identity.ino),gitDir,workTree:readRoot,
      ref:value,commit:value,tree:commit.parse(this.read(readRoot,'rev-parse','--verify',value+'^{tree}')),private:false});
    return {before:ref(base),after:ref(head),versionId:artifact.ref.versionId};
  }
}
