import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdtemp, open, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, posix, resolve } from 'node:path';
import type { TreeRef } from '../agent/turn-diff-worker';
import { botCanonicalDigest } from './content-store';
import { assertGitObjectIdentity, exactLocalGitObjectStore } from './git-object-identity';

const oid=/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const regularMode=/^100(?:644|755)$/;
const gitEnv={PATH:'/usr/bin:/bin',LANG:'C',GIT_OPTIONAL_LOCKS:'0',GIT_CONFIG_NOSYSTEM:'1',
  GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1'};
const chunkLimit=64*1024*1024;
const entryLimit=20_480;

function readGit(cwd:string,args:string[],signal:AbortSignal,limit:number,input?:string,objects?:string){
  return new Promise<Buffer>((resolve,reject)=>{
    const child=execFile('/usr/bin/git',['-c','protocol.allow=never','--no-pager',...args],{
      cwd,env:objects?{...gitEnv,GIT_DIR:cwd,GIT_OBJECT_DIRECTORY:objects}:gitEnv,encoding:'buffer',maxBuffer:limit,signal,timeout:15_000,
    },(error,stdout)=>error?reject(Error('无法完整读取已封存的软件验证 Git 对象')):resolve(stdout));
    child.stdin?.on('error',()=>{/* execFile reports the command failure. */});
    child.stdin?.end(input);
  });
}

async function directory(path:string){
  const stat=await lstat(path,{bigint:true});
  if(!stat.isDirectory()||await realpath(path)!==path)throw Error('验证用 Git 目录物理身份不可核');
  return {path,device:String(stat.dev),inode:String(stat.ino)};
}

async function controlPath(path:string){
  const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    const stat=await fd.stat();
    if(!stat.isFile()||stat.size>8192)throw Error('原 Git 路径控制文件不可核');
    const body=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await fd.readFile());
    if(!body.endsWith('\n')||/[\0\r\n]/.test(body.slice(0,-1)))throw Error('原 Git 路径控制内容不可核');
    return body.slice(0,-1);
  }finally{await fd.close();}
}

async function identify(ref:TreeRef){
  const cwd=await directory(ref.cwd);
  if(cwd.device!==ref.dev||cwd.inode!==ref.ino)throw Error('当前验证的已封存工作副本不符');
  const marker=join(ref.cwd,'.git'),git=await directory(ref.gitDir);
  let common=git;
  if(marker!==git.path){
    const pointer=await controlPath(marker),backlink=resolve(git.path,await controlPath(join(git.path,'gitdir')));
    if(!pointer.startsWith('gitdir: ')||resolve(ref.cwd,pointer.slice(8))!==git.path||backlink!==marker)
      throw Error('当前验证的已封存工作副本不符');
    common=await directory(resolve(git.path,await controlPath(join(git.path,'commondir'))));
    if(dirname(git.path)!==join(common.path,'worktrees'))throw Error('原验证工作副本的本地对象库关系不可核');
  }
  const objects=exactLocalGitObjectStore(common.path);
  return {cwd,git,common,objects};
}

function treeEntries(raw:Buffer,oidLength:number){
  const flat=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw).split('\0');
  if(flat.pop()!==''||flat.length>entryLimit)throw Error('原 Git 树清单不完整或超过验证上限');
  return flat.map(line=>{
    const split=line.indexOf('\t'),[mode,kind,id]=line.slice(0,split).split(' '),path=line.slice(split+1);
    const tree=mode==='040000'&&kind==='tree';
    if(split<0||!tree&&(!regularMode.test(mode)||kind!=='blob')||!oid.test(id)||id.length!==oidLength)
      throw Error('原验证 Git 树含无法物理封存的文件类型');
    if(isAbsolute(path)||path.includes('\\')||path.split('/').some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git'))
      throw Error('原验证 Git 文件路径不能安全且无歧义地物化');
    return {path,mode,id,tree};
  });
}

function verifyTrees(entries:ReturnType<typeof treeEntries>,rootId:string){
  const trees=new Map<string,string>([['.',rootId]]),children=new Map<string,typeof entries>();
  for(const entry of entries)if(entry.tree)trees.set(entry.path,entry.id);
  for(const entry of entries){
    const parent=posix.dirname(entry.path);
    if(!trees.has(parent))throw Error('原 Git 树目录结构不完整');
    const list=children.get(parent)??[];
    list.push(entry);children.set(parent,list);
  }
  for(const [path,id] of trees){
    const list=children.get(path);
    if(!list?.length)throw Error('当前软件验证不支持无法保留的空 Git 树目录');
    const parts=list.map(entry=>({entry,name:Buffer.from(basename(entry.path)+(entry.tree?'/':''),'utf8')}));
    parts.sort((a,b)=>Buffer.compare(a.name,b.name));
    const body=Buffer.concat(parts.flatMap(({entry})=>[Buffer.from(`${entry.tree?'40000':entry.mode} ${basename(entry.path)}\0`,'utf8'),Buffer.from(entry.id,'hex')]));
    assertGitObjectIdentity('tree',id,body);
  }
}

function blobSizes(original:Buffer,ids:string[]){
  const lines=original.toString('utf8').split('\n');
  if(lines.pop()!==''||lines.length!==ids.length)throw Error('原 Git blob 大小清单不完整');
  return new Map(ids.map((id,i)=>{
    const [actual,type,size]=lines[i].split(' '),bytes=Number(size);
    if(actual!==id||type!=='blob'||!/^\d+$/.test(size)||!Number.isSafeInteger(bytes)||bytes>chunkLimit)
      throw Error('原 Git blob 类型或大小不可核');
    return [id,bytes];
  }));
}

function readBlobs(raw:Buffer,sizes:Map<string,number>){
  let offset=0;
  const result=new Map<string,Buffer>();
  for(const [id,size] of sizes){
    const header=Buffer.from(`${id} blob ${size}\n`),start=offset+header.length,end=start+size;
    if(!raw.subarray(offset,start).equals(header)||raw[end]!==10)throw Error('原 Git blob 返回不完整');
    const bytes=raw.subarray(start,end);
    assertGitObjectIdentity('blob',id,bytes);
    result.set(id,bytes);
    offset=end+1;
  }
  if(offset!==raw.length)throw Error('原 Git blob 返回存在未授权对象');
  return result;
}

/** Read candidate files from committed objects, independently of worktree or export attributes. */
export async function readSoftwareTestGitTree(ref:TreeRef,signal:AbortSignal){
  if(process.platform==='win32'||ref.private||ref.workTree!==ref.cwd||ref.ref!==ref.commit||
    !oid.test(ref.commit)||!oid.test(ref.tree)||ref.tree.length!==ref.commit.length)
    throw Error('软件验证需要可核的本地实际 Git 提交及树');
  const original=await identify(ref),metadata=await mkdtemp(join(tmpdir(),'willyou-verify-git-'));
  try{
    await readGit(metadata,['init','--bare','--template=',`--object-format=${ref.commit.length===64?'sha256':'sha1'}`,metadata],signal,8192);
    const read=(args:string[],limit:number,input?:string)=>readGit(metadata,args,signal,limit,input,original.objects.path);
    const commit=await read(['cat-file','commit',ref.commit],2*1024*1024);
    assertGitObjectIdentity('commit',ref.commit,commit);
    if(!commit.subarray(0,6+ref.tree.length).equals(Buffer.from(`tree ${ref.tree}\n`)))throw Error('当前验证的已封存工作副本及 Git 树不符');
    const entries=treeEntries(await read(['ls-tree','-r','-t','-z','--full-tree',ref.tree],16*1024*1024),ref.commit.length);
    if(!entries.length||new Set(entries.map(e=>e.path)).size!==entries.length)throw Error('软件验证 Git 树为空或含重复路径');
    verifyTrees(entries,ref.tree);
    const leaves=entries.filter(entry=>!entry.tree);
    const ids=[...new Set(leaves.map(e=>e.id))],input=ids.join('\n')+'\n';
    const sizes=blobSizes(await read(['cat-file','--batch-check'],2*1024*1024,input),ids);
    if(leaves.reduce((total,e)=>total+sizes.get(e.id)!,0)>chunkLimit)throw Error('软件验证 Git 树超过物化大小上限');
    const blobs=readBlobs(await read(['cat-file','--batch'],chunkLimit+ids.length*84,input),sizes);
    if(botCanonicalDigest(await identify(ref))!==botCanonicalDigest(original))throw Error('原验证 Git 对象库在读取期间已变化');
    const files=leaves.map(({path,mode,id})=>({path,executable:mode==='100755',blob:id,bytes:blobs.get(id)!}));
    const contentsDigest=botCanonicalDigest(files.map(({path,executable,blob,bytes})=>({path,executable,blob,size:bytes.length,
      digest:createHash('sha256').update(bytes).digest('hex')})));
    return {commit:ref.commit,tree:ref.tree,files,contentsDigest,repositoryIdentityDigest:botCanonicalDigest(original.objects),
      workspaceIdentityDigest:botCanonicalDigest({cwd:original.cwd,git:original.git})};
  }finally{await rm(metadata,{recursive:true,force:true});}
}
