import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {z} from 'zod';
import type {BotPlanTask} from '@shared/bot-plan';
import {botDigestSchema} from '@shared/bot-config';
import {botCanonicalDigest} from './content-store';
import {assertGitObjectIdentity} from './git-object-identity';

/** Read-only, explicitly selected committed-source inputs. The agent keeps
 * its isolated host-only carrier: no native filesystem, shell, Git or
 * external capability is granted by this policy. */
export const projectSnapshotReadPolicyId='willyou-host-project-snapshot-read-v1';
export const projectTextWorktreePolicyId='willyou-host-project-text-worktree-v1';
type Access=BotPlanTask['access'];
export const projectSnapshotReadAccess=(a:Access)=>a.policyRef===projectSnapshotReadPolicyId&&a.workspace==='shared-directory'&&a.mode==='enforced-read-only'&&a.paths.length>0&&a.paths.every(p=>p.operation==='read');
export const projectTextWorktreeAccess=(a:Access)=>a.policyRef===projectTextWorktreePolicyId&&a.mode==='write'&&a.workspace==='isolated-worktree'&&a.paths.length>0&&a.paths.every(p=>p.operation==='write');
// This chooses physical carrier layout only; actual policy/role permission
// is checked by the qualified native authority for the original task.
export const privateHostCarrierAccess=(a:Access)=>a.workspace==='private-work-documents'&&!a.paths.length||projectSnapshotReadAccess(a)||projectTextWorktreeAccess(a);

const oid=z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
const nodeKey=z.string().min(1).max(256);
export const projectSnapshotFilePathSchema=z.string().min(1).max(512).refine(path=>{
  if(path.startsWith('/')||path.includes('\\')||path.includes('\0')||/^[A-Za-z]:/.test(path))return false;
  const parts=path.split('/');
  if(parts.some(p=>!p||p==='.'||p==='..'||/[\u0000-\u001f\u007f]/.test(p)))return false;
  const lower=parts.map(p=>p.toLowerCase()),name=lower.at(-1)!;
  // Never offer repository internals, credential stores or obvious key
  // files as model-readable project material under a code-read policy.
  return !lower.some(p=>['.git','.ssh','.aws','.gnupg','.codex','.claude'].includes(p))&&
    !/^(?:\.env(?:\.|$)|\.netrc$|\.npmrc$|\.pypirc$|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.|$)|credentials(?:\.|$)|secrets(?:\.|$))/.test(name)&&
    !/\.(?:pem|key|p12|pfx|keystore|jks)$/.test(name);
},'只支持明确的项目内非敏感规范文件路径');
const pathSchema=projectSnapshotFilePathSchema;
const rootSchema=z.object({path:z.string().min(1),device:z.string(),inode:z.string()}).strict();
const maxFileBytes=512*1024,maxTotalBytes=2*1024*1024,maxFiles=32;
const fileSchema=z.object({nodeKey,path:pathSchema,blob:oid,digest:botDigestSchema,bytes:z.number().int().nonnegative().max(maxFileBytes)}).strict();
const repositorySchema=z.object({gitDir:rootSchema,objects:rootSchema}).strict();
export const projectSnapshotReadGrantSchema=z.object({root:rootSchema,repository:repositorySchema,commit:oid,files:z.array(fileSchema).min(1).max(64)}).strict().refine(
  p=>new Set(p.files.map(f=>f.nodeKey+'\0'+f.path)).size===p.files.length,'同一节点文件授权重复');
export type ProjectSnapshotReadGrant=z.infer<typeof projectSnapshotReadGrantSchema>;
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const physicalRoot=(path:string)=>{
  const actual=realpathSync(path),stat=lstatSync(actual,{bigint:true});
  if(actual!==path||!stat.isDirectory()||stat.isSymbolicLink())throw Error('原登记项目源码根物理身份不可核');
  return {path:actual,device:String(stat.dev),inode:String(stat.ino)};
};
const absent=(path:string)=>{try{lstatSync(path);return false;}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return true;throw error;}};
type Requested={nodeKey:string;paths:readonly string[]};
const exactRequests=(requests:readonly Requested[])=>{
  const flattened=requests.flatMap(r=>r.paths.map(p=>({nodeKey:nodeKey.parse(r.nodeKey),path:pathSchema.parse(p)})));
  if(!flattened.length||flattened.length>64||new Set(flattened.map(f=>f.nodeKey+'\0'+f.path)).size!==flattened.length)throw Error('确切项目文件清单为空、重复或过大');
  return flattened.sort((a,b)=>a.nodeKey.localeCompare(b.nodeKey)||a.path.localeCompare(b.path));
};

/** Freeze and re-read exact local Git blobs. No arbitrary commands, path
 * traversal, tree recursion, filters, external protocol or working-tree
 * mutation. Missing original objects fail closed; a newer HEAD is not
 * substituted for the frozen version. */
export class BotProjectSnapshotInputs{
  constructor(private readonly git='git'){}
  private read(root:string,args:string[],maxBuffer=1024*1024,input?:Buffer){
    return execFileSync(this.git,['-c','protocol.allow=never','-c','core.hooksPath=/dev/null','--no-pager','-C',root,...args],{
      encoding:'buffer',timeout:8000,maxBuffer,input,stdio:[input?'pipe':'ignore','pipe','pipe'],
      env:{PATH:'/usr/bin:/bin',LANG:'C',GIT_OPTIONAL_LOCKS:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
        GIT_TERMINAL_PROMPT:'0',GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1'},
    });
  }
  private text(root:string,...args:string[]){return this.read(root,args).toString('utf8').trim();}
  private root(path:string){
    const root=physicalRoot(path);
    if(realpathSync(this.text(path,'rev-parse','--show-toplevel'))!==root.path)throw Error('只允许以准确登记的同一项目 Git 根冻结源码');
    // This initial policy does not silently follow gitdir indirection,
    // alternate object stores or a linked worktree's wider common root.
    const gitDir=physicalRoot(join(path,'.git')),objects=physicalRoot(join(gitDir.path,'objects'));
    if(realpathSync(this.text(path,'rev-parse','--absolute-git-dir'))!==gitDir.path||
      realpathSync(this.text(path,'rev-parse','--path-format=absolute','--git-common-dir'))!==gitDir.path||
      !absent(join(objects.path,'info','alternates'))||!absent(join(objects.path,'info','http-alternates')))
      throw Error('原项目 Git 对象根不是本政策允许的独立本地物理仓库');
    return {root,repository:{gitDir,objects}};
  }
  private readFiles(root:string,commit:string,paths:readonly string[]){
    oid.parse(commit);
    for(const path of paths)pathSchema.parse(path);
    if(!paths.length||paths.length>maxFiles)throw Error('实际冻结项目正文集合超过有界读取限制');
    const tree=this.read(root,['ls-tree','-z','--full-tree',commit,'--',...paths.map(path=>':(literal)'+path)],128*1024);
    const text=tree.toString('utf8');
    if(!Buffer.from(text,'utf8').equals(tree)||text!==''&&!text.endsWith('\0'))throw Error('原提交路径字节不可核');
    const selected=new Set(paths),blobs=new Map<string,string>();
    for(const entry of text.split('\0').slice(0,-1)){
      const match=/^(100644|100755) blob ([a-f0-9]{40}(?:[a-f0-9]{24})?)\t([^\0]+)$/.exec(entry);
      if(!match||!selected.has(match[3])||blobs.has(match[3]))throw Error('原提交目标不是准确普通文件（拒绝目录、符号链接及子模块）');
      blobs.set(match[3],oid.parse(match[2]));
    }
    for(const path of paths)if(!blobs.has(path))throw Error('当前批准的准确提交缺少此普通文件：'+path);
    // Keep the exact path-to-blob mapping and verify every returned object.
    // One batch avoids spawning a Git process for every context input.
    const objects=[...new Set(blobs.values())];
    const body=this.read(root,['cat-file','--batch'],maxTotalBytes+maxFiles*128,Buffer.from(objects.join('\n')+'\n'));
    const content=new Map<string,{blob:string;digest:string;bytes:Buffer}>();
    let cursor=0;
    let total=0;
    for(const blob of objects){
      const headerEnd=body.indexOf(10,cursor);
      const header=headerEnd>cursor&&headerEnd-cursor<128?/^([a-f0-9]{40}(?:[a-f0-9]{24})?) blob (\d+)$/.exec(body.toString('ascii',cursor,headerEnd)):null;
      if(!header||header[1]!==blob)throw Error('原提交文件对象或类型不可核');
      const size=Number(header[2]);
      if(!Number.isSafeInteger(size)||size>maxFileBytes)throw Error('原提交文件超过私有只读正文限制');
      const start=headerEnd+1,end=start+size;
      if(end>=body.length||body[end]!==10)throw Error('原提交文件批量字节不完整');
      const bytes=body.subarray(start,end),value=bytes.toString('utf8');
      if(value.includes('\0')||!Buffer.from(value,'utf8').equals(bytes))throw Error('原提交文件不是完整有效 UTF-8 文本');
      assertGitObjectIdentity('blob',blob,bytes);
      content.set(blob,{blob,digest:sha(bytes),bytes});
      cursor=end+1;
    }
    if(cursor!==body.length)throw Error('原提交文件批量字节不完整');
    return new Map(paths.map(path=>{
      const item=content.get(blobs.get(path)!);
      if(!item)throw Error('原提交文件对象不可核');
      total+=item.bytes.length;
      if(total>maxTotalBytes)throw Error('实际冻结项目正文集合超过有界读取限制');
      return [path,item] as const;
    }));
  }
  capture(path:string,requests:readonly Requested[]){
    const original=this.root(path),commit=oid.parse(this.text(path,'rev-parse','--verify','HEAD^{commit}'));
    const entries=exactRequests(requests),byPath=this.readFiles(path,commit,[...new Set(entries.map(entry=>entry.path))]);
    const files=entries.map(entry=>{
      const f=byPath.get(entry.path)!;
      return {...entry,blob:f.blob,digest:f.digest,bytes:f.bytes.length};
    });
    if(botCanonicalDigest(this.root(path))!==botCanonicalDigest(original)||this.text(path,'rev-parse','--verify','HEAD^{commit}')!==commit)throw Error('预检期间原登记 Git 根或准确提交已变化');
    return projectSnapshotReadGrantSchema.parse({...original,commit,files});
  }
  verifyRequests(raw:ProjectSnapshotReadGrant,requests:readonly Requested[]){
    const grant=projectSnapshotReadGrantSchema.parse(raw);
    if(botCanonicalDigest(grant.files.map(f=>({nodeKey:f.nodeKey,path:f.path})))!==botCanonicalDigest(exactRequests(requests)))throw Error('当前计划的项目文件范围不是原已授权冻结清单');
    if(botCanonicalDigest(this.root(grant.root.path))!==botCanonicalDigest({root:grant.root,repository:grant.repository}))throw Error('原登记 Git 根物理身份已变化');
    if(this.text(grant.root.path,'rev-parse','--verify',grant.commit+'^{commit}')!==grant.commit)throw Error('原冻结 Git 提交不可核');
    return grant;
  }
  inputs(raw:ProjectSnapshotReadGrant,key:string,paths:readonly string[]){
    const grant=projectSnapshotReadGrantSchema.parse(raw),requested=exactRequests([{nodeKey:key,paths}]),approved=grant.files.filter(f=>f.nodeKey===key);
    const physical={root:grant.root,repository:grant.repository};
    if(botCanonicalDigest(requested)!==botCanonicalDigest(approved.map(f=>({nodeKey:f.nodeKey,path:f.path})))||
      botCanonicalDigest(this.root(grant.root.path))!==botCanonicalDigest(physical))throw Error('当前成员的确切项目文件及原根不符');
    const byPath=this.readFiles(grant.root.path,grant.commit,approved.map(file=>file.path));
    const values=approved.map(f=>{
      const actual=byPath.get(f.path)!;
      if(actual.blob!==f.blob||actual.digest!==f.digest||actual.bytes.length!==f.bytes)throw Error('原项目提交的文件身份或完整字节不符');
      const ref='project-source:'+botCanonicalDigest({commit:grant.commit,...f});
      return {ref,path:f.path,commit:grant.commit,blob:f.blob,digest:f.digest,bytes:Buffer.from(actual.bytes),mime:'text/plain'};
    });
    if(botCanonicalDigest(this.root(grant.root.path))!==botCanonicalDigest(physical))throw Error('原仓库在资料读取期间发生物理变化');
    return values;
  }
}
