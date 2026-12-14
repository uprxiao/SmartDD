import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,realpathSync,statSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {z} from 'zod';
import type Database from 'better-sqlite3';
import type {WorkspaceRow} from './git-workspaces';
import {unfinishedGitOperations} from './git-operation-state';

const pathSchema=z.string().min(1).max(4096).refine(p=>isAbsolute(p)&&!/[\0\r\n]/.test(p));
const commit=z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
const identity=z.object({path:pathSchema,device:z.string().regex(/^\d+$/),inode:z.string().regex(/^\d+$/)}).strict();
const checkoutIdentity=z.object({checkout:identity,repo:identity,common:identity,gitDir:identity}).strict();
type CheckoutIdentity=z.infer<typeof checkoutIdentity>;
type CheckoutRegistration=Pick<WorkspaceRow,'workspace_id'|'task_id'|'child_task_id'|'path'|'repo_root'|'base_commit'>;
const digest=z.string().regex(/^[a-f0-9]{64}$/);
export const registeredCleanupFactsSchema=z.object({
  workspaceId:z.string().min(1),parentTaskId:z.string().min(1),childTaskId:z.string().min(1),
  ownedRoot:identity,checkout:identity,repo:identity,common:identity,objects:identity,gitDir:identity,
  branch:z.string().startsWith('refs/heads/').max(512).refine(p=>!/[\0\r\n]/.test(p)),
  base:commit,head:commit,otherRegistrations:digest,
}).strict();
export type RegisteredCleanupFacts=z.infer<typeof registeredCleanupFactsSchema>;
const fail=(message:string):never=>{throw new Error(message);};
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export const workspacePathWithin=(outer:string,inner:string)=>{
  const r=relative(outer,inner);return r===''||!(isAbsolute(r)||r==='..'||r.startsWith('..'+sep));
};
export function workspacePathsOverlap(a:string,b:string){return workspacePathWithin(a,b)||workspacePathWithin(b,a);}

/** Fixed local Git operations only. No ref substitution from environment,
 * lazy network fetch, hooks or filesystem-monitor helpers. */
export function cleanupGitEnv(env:NodeJS.ProcessEnv):NodeJS.ProcessEnv{
  return {...Object.fromEntries(Object.entries(env).filter(([k])=>!k.startsWith('GIT_'))),
    GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',
    GIT_OPTIONAL_LOCKS:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'};
}
export const cleanupGitArgs=['--no-pager','-c','core.hooksPath='+ (process.platform==='win32'?'NUL':'/dev/null'),'-c','core.fsmonitor=false','-c','core.untrackedCache=false','-c','submodule.recurse=false'] as const;
function read(cwd:string,...args:string[]){
  return execFileSync('git',[...cleanupGitArgs,'-C',cwd,...args],{env:cleanupGitEnv(process.env),encoding:'utf8',
    timeout:5000,maxBuffer:4*1024*1024,stdio:['ignore','pipe','pipe']});
}
export function assertGitBaseStillReachable(cwd:string,base:string){
  try{read(cwd,'merge-base','--is-ancestor',commit.parse(base),'HEAD');}
  catch(error){
    if((error as {status?:number}).status===1)throw Error('原项目当前 Git 版本已不包含原受理基线');
    throw Error('原项目当前 Git 基线不可核');
  }
}
export function exactWorkspaceDirectory(p:string){
  pathSchema.parse(p);
  if(realpathSync(p)!==p||lstatSync(p).isSymbolicLink())fail('实际登记目录发生链接或路径变化');
  const s=statSync(p,{bigint:true});if(!s.isDirectory())fail('实际登记路径不是目录');
  return {path:p,device:String(s.dev),inode:String(s.ino)};
}
function gitDirectory(cwd:string,kind:'common'|'objects'|'gitDir'){
  const raw=(kind==='common'?read(cwd,'rev-parse','--path-format=absolute','--git-common-dir'):
    kind==='objects'?read(cwd,'rev-parse','--path-format=absolute','--git-path','objects'):
      read(cwd,'rev-parse','--absolute-git-dir')).trim();
  return exactWorkspaceDirectory(resolve(cwd,raw));
}

export const observeGitCommonDirectory=(cwd:string)=>gitDirectory(cwd,'common');

export function observeRegisteredGitCheckout(workspace:Pick<WorkspaceRow,'path'|'repo_root'>):CheckoutIdentity{
  const checkout=exactWorkspaceDirectory(realpathSync(workspace.path)),repo=exactWorkspaceDirectory(realpathSync(workspace.repo_root));
  const common=observeGitCommonDirectory(repo.path),gitDir=gitDirectory(checkout.path,'gitDir');
  if(workspacePathsOverlap(repo.path,checkout.path)||!same(observeGitCommonDirectory(checkout.path),common)||
    gitDir.path===common.path||!workspacePathWithin(common.path,gitDir.path))fail('原 Git 工作副本物理身份或共用对象目录不符');
  return {checkout,repo,common,gitDir};
}

/** Compare only with physically observed facts from the original creation.
 * Legacy registrations have no such receipt. Never backfill them from today's path. */
export function assertRegisteredGitCheckout(db:Database.Database,workspace:CheckoutRegistration,
  observed?:CheckoutIdentity,state:'done'|'intended'='done'){
  const originals=db.prepare(`SELECT state,task_id,target_ref,head_before,result_json FROM agent_intents WHERE action='worktree_add'
    AND json_extract(result_json,'$.workspaceId')=?`).all(workspace.workspace_id);
  if(!originals.length)return;
  const valid=z.object({state:z.literal(state),task_id:z.string(),target_ref:pathSchema,head_before:commit,result_json:z.string()}).safeParse(originals[0]);
  if(originals.length!==1||!valid.success||valid.data.task_id!==workspace.task_id||valid.data.target_ref!==workspace.path||
    valid.data.head_before!==workspace.base_commit)return fail('原 Git 工作副本物理身份收据不符');
  const stored=z.object({childTaskId:z.string(),physicalCheckout:checkoutIdentity}).safeParse(JSON.parse(valid.data.result_json));
  if(!stored.success||stored.data.childTaskId!==workspace.child_task_id)return fail('原 Git 工作副本物理身份不可核');
  const current=observed??observeRegisteredGitCheckout(workspace);
  if(!same(stored.data.physicalCheckout,{checkout:current.checkout,repo:current.repo,common:current.common,gitDir:current.gitDir}))
    fail('原 Git 工作副本物理身份已变化');
}
function registrations(repo:string){
  const raw=read(repo,'worktree','list','--porcelain','-z');
  if(!raw.endsWith('\0\0'))return fail('原 Git 登记格式不可核实');
  return raw.split('\0\0').filter(Boolean).map(r=>{
    const fields=r.split('\0');const paths=fields.filter(v=>v.startsWith('worktree '));
    if(paths.length!==1||!pathSchema.safeParse(paths[0].slice(9)).success)return fail('原 Git 登记路径不可核实');
    return {path:paths[0].slice(9),fields};
  });
}
function references(repo:string,branch:string,base:string,head:string){
  const found=commit.parse(read(repo,'rev-parse','--verify',branch+'^{commit}').trim());
  if(found!==head||read(repo,'rev-parse','--verify',base+'^{commit}').trim()!==base||
    read(repo,'merge-base',base,head).trim()!==base)fail('原分支或封存提交保留条件不可核');
}
function otherDigest(rows:ReturnType<typeof registrations>,target:string){
  // Other independent checkouts may do ordinary work and advance their HEAD.
  // Their registration, not their current commit, is our invariant.
  return sha(rows.filter(r=>r.path!==target).map(r=>({path:r.path,fields:r.fields.filter(v=>!v.startsWith('HEAD '))}))
    .sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0));
}

// Do not invoke repository-configured content filters or inspect nested
// submodule working copies as part of this explicitly local cleanup.
function assertLocalInspectionOnly(cwd:string){
  try{
    const configured=read(cwd,'config','--name-only','--get-regexp','^filter\\.');
    if(configured.trim()!=='')fail('原 Git 仓库配置了内容过滤辅助程序，保留工作副本');
  }catch(error){
    if((error as {status?:number}).status!==1)throw error;
  }
}

/** Re-observation, not authorization. The caller must independently verify
 * the original Work, live holders, user confirmation and durable intent. */
export function inspectRegisteredWorkspaceCleanup(w:WorkspaceRow,ownedRootPath:string):RegisteredCleanupFacts{
  if(w.kind!=='git_worktree'||w.state!=='ready'||!w.child_task_id||!w.branch||!w.base_commit)
    return fail('不是可保留核实的原独立工作副本');
  const ownedRoot=exactWorkspaceDirectory(ownedRootPath),checkout=exactWorkspaceDirectory(w.path),repo=exactWorkspaceDirectory(w.repo_root);
  if(checkout.path===ownedRoot.path||!workspacePathWithin(ownedRoot.path,checkout.path)||workspacePathsOverlap(repo.path,checkout.path))
    return fail('原工作副本不在独立登记根，保留路径');
  if(read(checkout.path,'rev-parse','--show-toplevel').trim()!==checkout.path||
    read(repo.path,'rev-parse','--show-toplevel').trim()!==repo.path)
    return fail('原 Git 根不可核实');
  const common=gitDirectory(repo.path,'common'),objects=gitDirectory(repo.path,'objects'),gitDir=gitDirectory(checkout.path,'gitDir');
  if(!same(gitDirectory(checkout.path,'common'),common)||!same(gitDirectory(checkout.path,'objects'),objects)||
    !workspacePathWithin(common.path,gitDir.path)||gitDir.path===common.path||!workspacePathWithin(common.path,objects.path))
    return fail('原独立 Git 登记与共用对象目录不可核实');
  const branch='refs/heads/'+w.branch,head=commit.parse(read(checkout.path,'rev-parse','--verify','HEAD^{commit}').trim()),base=commit.parse(w.base_commit);
  if(read(checkout.path,'symbolic-ref','--quiet','HEAD').trim()!==branch)fail('原工作副本分支已经变化');
  references(repo.path,branch,base,head);
  assertLocalInspectionOnly(repo.path);assertLocalInspectionOnly(checkout.path);
  if(read(checkout.path,'ls-files','--stage','-z').split('\0').some(s=>s.startsWith('160000 ')))
    fail('原 Git 工作副本含子模块，保留其独立材料');
  if(read(checkout.path,'ls-files','-v','-z').split('\0').some(s=>s!==''&&(s[0]==='S'||/^[a-z]/.test(s))))
    fail('原 Git 工作副本有未完整检查的索引条目，保留材料');
  // Reject even ignored material. No uncommitted, generated or unknown user
  // bytes may be discarded by the first explicit-retention implementation.
  if(read(checkout.path,'status','--porcelain=v1','-z','--untracked-files=all','--ignored=matching','--ignore-submodules=all')!==''||
    read(checkout.path,'ls-files','-u','-z')!=='')fail('原工作副本仍有未提交、未跟踪、忽略文件或冲突，保留材料');
  if(unfinishedGitOperations(checkout.path,name=>read(checkout.path,'rev-parse','--git-path',name)).length)
    fail('原工作副本仍有未结束 Git 操作，保留材料');
  const list=registrations(repo.path),matches=list.filter(r=>r.path===checkout.path);
  if(matches.length!==1||!matches[0].fields.includes('HEAD '+head)||!matches[0].fields.includes('branch '+branch)||
    matches[0].fields.some(f=>f==='locked'||f.startsWith('locked ')||f==='prunable'||f.startsWith('prunable ')))
    return fail('原 Git 登记、分支或保留标记不符');
  return registeredCleanupFactsSchema.parse({workspaceId:w.workspace_id,parentTaskId:w.task_id,childTaskId:w.child_task_id,
    ownedRoot,checkout,repo,common,objects,gitDir,branch,base,head,otherRegistrations:otherDigest(list,checkout.path)});
}
export function workspaceRetainsCommit(facts:RegisteredCleanupFacts,revision:string){
  try{
    const value=commit.parse(revision);return read(facts.repo.path,'rev-parse','--verify',value+'^{commit}').trim()===value&&
      read(facts.repo.path,'merge-base',value,facts.head).trim()===value;
  }catch{return false;}
}
/** Read-only postcondition for exactly the confirmed checkout. Never infer
 * that an arbitrary inaccessible or replaced path was successfully removed. */
export function observeRegisteredWorkspaceRemoved(raw:RegisteredCleanupFacts){
  const f=registeredCleanupFactsSchema.parse(raw);
  try{lstatSync(f.checkout.path);return false;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')return false;}
  try{
    if(!same(exactWorkspaceDirectory(f.repo.path),f.repo)||!same(exactWorkspaceDirectory(f.ownedRoot.path),f.ownedRoot)||
      !same(gitDirectory(f.repo.path,'common'),f.common)||!same(gitDirectory(f.repo.path,'objects'),f.objects)||
      read(f.repo.path,'rev-parse','--show-toplevel').trim()!==f.repo.path)return false;
    const list=registrations(f.repo.path);
    if(list.some(r=>r.path===f.checkout.path)||otherDigest(list,f.checkout.path)!==f.otherRegistrations)return false;
    references(f.repo.path,f.branch,f.base,f.head);return true;
  }catch{return false;}
}
/** For historical reads after a confirmed cleanup the original common
 * objects must still be the same physical store; branch/HEAD may advance. */
export function retainedObjectsStillExact(raw:RegisteredCleanupFacts){
  try{
    const f=registeredCleanupFactsSchema.parse(raw);
    return same(exactWorkspaceDirectory(f.repo.path),f.repo)&&same(gitDirectory(f.repo.path,'common'),f.common)&&
      same(gitDirectory(f.repo.path,'objects'),f.objects)&&read(f.repo.path,'rev-parse','--show-toplevel').trim()===f.repo.path;
  }catch{return false;}
}
