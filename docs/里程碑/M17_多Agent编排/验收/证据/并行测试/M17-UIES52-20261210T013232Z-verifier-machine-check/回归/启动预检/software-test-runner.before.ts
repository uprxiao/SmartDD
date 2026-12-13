import { execFile, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { constants, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { chmod, lstat, mkdir, mkdtemp, open, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { z } from 'zod';
import type { TreeRef } from '../agent/turn-diff-worker';
import { botCanonicalDigest } from './content-store';
import { projectSnapshotFilePathSchema } from './project-snapshot-inputs';
import { readSoftwareTestGitTree } from './software-test-git-tree';

const digest=z.string().regex(/^[a-f0-9]{64}$/);
const outputLimit=256*1024;
const hash=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const runtimeLibrary=z.object({path:z.string().min(1).max(4096),digest}).strict();
export const nodeVerificationCasesSchema=z.array(z.object({id:z.string().min(1).max(128),stdin:z.string().max(8192),
  args:z.array(z.string().max(4096)).max(32),expectedStdout:z.string().max(8192),expectedStderr:z.string().max(8192).default(''),
  expectedExitCode:z.number().int().min(0).max(255),
}).strict()).min(1).max(32).refine(cases=>new Set(cases.map(test=>test.id)).size===cases.length,'同一软件验证用例不能重复')
  .refine(cases=>cases.every(test=>test.expectedExitCode===0||test.expectedStdout.length>0),'非零退出的用例必须具备明确的实际 stdout 判据');
export const trustedNodeRecipeSchema=z.object({
  node:z.string().min(1),executableDigest:digest,libraries:z.array(runtimeLibrary).max(128).default([]),
  entry:projectSnapshotFilePathSchema,requiredFiles:z.array(projectSnapshotFilePathSchema).max(256).default([]),
  cases:nodeVerificationCasesSchema,
}).strict();
type Candidate=Awaited<ReturnType<typeof readSoftwareTestGitTree>>;
type Runtime={node:string;libraries:string[]};
type GuardResult={exitCode:number|null;stdout:Buffer;stderr:Buffer;complete:boolean};
export type SoftwareVerificationEnvironment={
  version:string;policyDigest:string;
  isolation:{snapshotWritable:false;originalReadable:false;scratchRoundTrip:true};
};
export const softwareVerificationBlockedReasonSchema=z.enum([
  'platform-unsupported','candidate-files-missing','sandbox-unavailable','runtime-dependency-missing','isolation-not-proven',
]);
type BlockedReason=z.infer<typeof softwareVerificationBlockedReasonSchema>;
export const softwareVerificationBlockedMessages:Record<BlockedReason,string>={
  'platform-unsupported':'当前平台缺已核 macOS 软件隔离执行能力',
  'candidate-files-missing':'当前已封存的软件验证入口或必要文件不存在',
  'sandbox-unavailable':'系统拒绝加载隔离策略',
  'runtime-dependency-missing':'已冻结的执行环境缺少原生库',
  'isolation-not-proven':'启动检查未能证实只读隔离、私有写入与实际执行器版本',
};
export class SoftwareVerificationBlocked extends Error {
  constructor(readonly reason:BlockedReason){super(softwareVerificationBlockedMessages[reason]);}
}

async function runtimeIdentity(path:string,digest:string){
  const stat=await lstat(path,{bigint:true});
  if(!isAbsolute(path)||!stat.isFile()||await realpath(path)!==path)throw Error('原获准软件验证执行环境文件不符');
  const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    const start=await handle.stat({bigint:true}),hash=createHash('sha256');
    if(start.dev!==stat.dev||start.ino!==stat.ino)throw Error('原获准软件验证执行环境已被替换');
    for await(const bytes of handle.createReadStream({autoClose:false}))hash.update(bytes);
    const end=await handle.stat({bigint:true});
    if(start.mtimeNs!==end.mtimeNs||start.ctimeNs!==end.ctimeNs||hash.digest('hex')!==digest)
      throw Error('原获准软件验证执行环境摘要不符');
    return {path,device:String(start.dev),inode:String(start.ino),digest};
  }finally{await handle.close();}
}

async function listSnapshot(directory:string,base=''):Promise<string[]>{
  const entries=await readdir(directory,{withFileTypes:true});
  const nested=await Promise.all(entries.map(entry=>{
    const path=base+entry.name;
    if(entry.isDirectory())return listSnapshot(join(directory,entry.name),path+'/');
    if(!entry.isFile())throw Error('软件验证快照实体含非普通文件');
    return [path];
  }));
  return nested.flat();
}

async function verifySnapshot(directory:string,candidate:Candidate){
  const paths=(await listSnapshot(directory)).sort();
  if(botCanonicalDigest(paths)!==botCanonicalDigest(candidate.files.map(file=>file.path).sort()))
    throw Error('物化快照路径不等于原 Git 树');
  for(const file of candidate.files){
    const handle=await open(join(directory,file.path),constants.O_RDONLY|constants.O_NOFOLLOW);
    try{
      const stat=await handle.stat();
      if(!stat.isFile()||stat.nlink!==1||stat.size!==file.bytes.length||
        (stat.mode&0o777)!==(file.executable?0o500:0o400)||!(await handle.readFile()).equals(file.bytes))
        throw Error('软件验证的物化文件不等于已封存原字节');
    }finally{await handle.close();}
  }
}

function sandbox(runtime:Runtime,snapshot:string,scratch:string,script:string){
  const literal=(path:string)=>JSON.stringify(path);
  const allowedLibraries=runtime.libraries.map(path=>`(literal ${literal(path)})`).join(' ');
  return `(version 1) (deny default) (allow process-exec (literal ${literal(runtime.node)}))
    (allow signal (target self)) (allow process-info* (target self)) (allow sysctl-read) (allow file-read-metadata)
    (allow file-read* (literal "/") (subpath "/System") (subpath "/usr/lib") (subpath "/Library/Apple")
      (subpath "/private/var/db/dyld") (literal "/dev/random") (literal "/dev/urandom") (literal "/dev/null")
      (literal ${literal(runtime.node)}) ${allowedLibraries} (literal ${literal(script)}) (subpath ${literal(snapshot)}) (subpath ${literal(scratch)}))
    (allow file-write* (subpath ${literal(scratch)}))`;
}

const nodeEnvironment=(scratch:string)=>({PATH:'/usr/bin:/bin',HOME:scratch,TMPDIR:scratch,LANG:'C',OPENSSL_CONF:'/dev/null'});

function sandboxedNode(runtime:Runtime,snapshot:string,scratch:string,script:string,args:string[],input:string,signal:AbortSignal){
  return new Promise<GuardResult>((resolve,reject)=>{
    let closed=false,inputFailed=false,finish:(()=>void)|undefined;
    const child=execFile('/usr/bin/sandbox-exec',['-p',sandbox(runtime,snapshot,scratch,script),runtime.node,...args],{cwd:snapshot,encoding:'buffer',maxBuffer:outputLimit,signal,timeout:8_000,killSignal:'SIGKILL',
      env:nodeEnvironment(scratch)},(error,stdout,stderr)=>{
      finish=()=>{
        if(error&&typeof error.code!=='number'){
          if(error.code==='ENOENT'||error.code==='EACCES')return reject(Error('原 macOS 软件隔离执行器无法启动',{cause:error}));
          return resolve({exitCode:null,stdout,stderr,complete:false});
        }
        resolve({exitCode:typeof error?.code==='number'?error.code:0,stdout,stderr,complete:!inputFailed});
      };
      if(closed)finish();
    });
    child.once('close',()=>{closed=true;finish?.();});
    child.stdin?.on('error',()=>{inputFailed=input.length>0;});
    child.stdin?.end(input);
  });
}

const isolationProbe=`import {chmodSync,closeSync,openSync,readFileSync,unlinkSync,writeFileSync} from 'node:fs';
const [candidate,original,target]=process.argv.slice(2);
readFileSync(candidate);
try { chmodSync(candidate,0o600); process.exit(70); } catch (e) { if(e.code!=='EPERM')process.exit(71); }
try { closeSync(openSync(candidate,'r+')); process.exit(70); } catch (e) { if(!['EPERM','EACCES'].includes(e.code))process.exit(71); }
try { closeSync(openSync(original,'r')); process.exit(74); } catch(e) { if(e.code!=='EPERM')process.exit(71); }
writeFileSync(target,'guard', {flag:'wx'});
if(readFileSync(target,'utf8')!=='guard')process.exit(72);
unlinkSync(target);process.stdout.write(process.version+'\\n');`;

function isolationVersion(result:GuardResult){
  if(!result.complete||result.exitCode!==0){
    const stderr=result.stderr.toString('utf8');
    // Only diagnose pre-execution failures reported by the fixed guard.
    if(stderr.includes('sandbox_apply:'))throw new SoftwareVerificationBlocked('sandbox-unavailable');
    if(stderr.includes('Library not loaded:'))throw new SoftwareVerificationBlocked('runtime-dependency-missing');
    if(result.complete&&[70,71,72,74].includes(result.exitCode??-1))throw new SoftwareVerificationBlocked('isolation-not-proven');
    throw Error('软件验证执行器未能完成启动核对');
  }
  const version=result.stdout.toString('utf8').trim();
  if(!/^v\d+\.\d+\.\d+$/.test(version))throw new SoftwareVerificationBlocked('isolation-not-proven');
  return version;
}

const guardArgs=(probe:string,snapshot:string,original:string,scratch:string,entry:string)=>
  [probe,join(snapshot,entry),join(original,entry),join(scratch,'guard-value')];
const isolationFacts={snapshotWritable:false,originalReadable:false,scratchRoundTrip:true} as const;

async function verifyIsolation(runtime:Runtime,run:string,snapshot:string,original:string,entry:string,signal:AbortSignal){
  const scratch=await mkdtemp(join(run,'guard-')),probe=join(run,'guard.mjs');
  await writeFile(probe,isolationProbe,{flag:'wx',mode:0o400});
  const result=await sandboxedNode(runtime,snapshot,scratch,probe,guardArgs(probe,snapshot,original,scratch,entry),'',signal);
  signal.throwIfAborted();
  return isolationVersion(result);
}

/** Before Work admission, test the same fixed OS policy using only host-owned inert files. */
export function probeSoftwareVerificationEnvironment(root:string,node:string):SoftwareVerificationEnvironment{
  if(process.platform!=='darwin')throw new SoftwareVerificationBlocked('platform-unsupported');
  mkdirSync(root,{recursive:true,mode:0o700});
  const parent=lstatSync(root,{bigint:true});
  if(realpathSync(root)!==root||!parent.isDirectory()||Number(parent.uid)!==process.getuid?.()||(parent.mode&0o077n)!==0n)
    throw Error('软件验证预检私有目录的物理身份或权限不符');
  const run=mkdtempSync(join(root,'preflight-')),identity=lstatSync(run,{bigint:true});
  const snapshot=join(run,'candidate'),original=join(run,'original'),scratch=join(run,'scratch'),probe=join(run,'guard.mjs'),entry='guard-input';
  const runtime={node,libraries:[]};
  try{
    for(const directory of [snapshot,original,scratch])mkdirSync(directory,{mode:0o700});
    for(const directory of [snapshot,original])writeFileSync(join(directory,entry),'fixed host probe\n',{flag:'wx',mode:0o600});
    writeFileSync(probe,isolationProbe,{flag:'wx',mode:0o400});
    const result=spawnSync('/usr/bin/sandbox-exec',['-p',sandbox(runtime,snapshot,scratch,probe),node,...guardArgs(probe,snapshot,original,scratch,entry)],{
      cwd:snapshot,maxBuffer:8192,timeout:2000,killSignal:'SIGKILL',env:nodeEnvironment(scratch),input:Buffer.alloc(0),
    });
    const errorCode=result.error&&'code' in result.error?result.error.code:undefined;
    if(errorCode==='ENOENT'||errorCode==='EACCES')throw new SoftwareVerificationBlocked('sandbox-unavailable');
    const version=isolationVersion({exitCode:result.status,stdout:result.stdout??Buffer.alloc(0),
      stderr:result.stderr??Buffer.alloc(0),complete:!result.error});
    const policyDigest=botCanonicalDigest({probe:isolationProbe,policy:sandbox(runtime,'candidate','scratch','guard.mjs')});
    return {version,policyDigest,isolation:isolationFacts};
  }finally{
    const currentParent=lstatSync(root,{bigint:true}),current=lstatSync(run,{bigint:true});
    if(parent.dev!==currentParent.dev||parent.ino!==currentParent.ino||identity.dev!==current.dev||identity.ino!==current.ino)
      throw Error('软件验证预检目录的物理身份变化');
    rmSync(run,{recursive:true,force:true});
  }
}

/** Execute a main-process approved black-box Node recipe against committed bytes. */
export async function runApprovedNodeVerification(root:string,ref:TreeRef,rawRecipe:unknown,signal:AbortSignal){
  if(process.platform!=='darwin')throw new SoftwareVerificationBlocked('platform-unsupported');
  const recipe=trustedNodeRecipeSchema.parse(rawRecipe),runtime={node:recipe.node,libraries:recipe.libraries.map(lib=>lib.path)};
  if(runtime.libraries.some(path=>!path.endsWith('.dylib'))||new Set(runtime.libraries).size!==runtime.libraries.length)
    throw Error('原获准验证环境只能包含明确的不同动态库文件');
  const freezeRuntime=async()=>{
    const originals=[{path:runtime.node,digest:recipe.executableDigest},...recipe.libraries],identity=[];
    for(const file of originals)identity.push(await runtimeIdentity(file.path,file.digest));
    return botCanonicalDigest(identity);
  };
  const runtimeDigest=await freezeRuntime();
  const physical=await lstat(root,{bigint:true});
  const contains=(a:string,b:string)=>{const p=relative(a,b);return !isAbsolute(p)&&p!=='..'&&!p.startsWith('..'+sep);};
  if(await realpath(root)!==root||!physical.isDirectory()||Number(physical.uid)!==process.getuid?.()||(Number(physical.mode)&0o077)!==0||
    contains(root,ref.cwd)||contains(ref.cwd,root))
    throw Error('原软件验证私有根的物理身份或权限不符');
  const candidate=await readSoftwareTestGitTree(ref,signal);
  const paths=new Set(candidate.files.map(file=>file.path));
  if(![recipe.entry,...recipe.requiredFiles].every(path=>paths.has(path)))throw new SoftwareVerificationBlocked('candidate-files-missing');
  const run=await mkdtemp(join(root,'verification-')),snapshot=join(run,'candidate'),runIdentity=await lstat(run,{bigint:true});
  const directories=new Set<string>([snapshot]),sealed=new Map<string,{dev:bigint;ino:bigint}>();
  let failed:unknown;
  try{
    if(run.includes(','))throw Error('原软件验证私有目录无法用 Node 权限准确表达');
    await mkdir(snapshot,{mode:0o700});
    for(const file of candidate.files){
      const path=join(snapshot,file.path),parent=dirname(path);
      await mkdir(parent,{mode:0o700,recursive:true});
      for(let p=parent;p!==snapshot;p=dirname(p))directories.add(p);
      await writeFile(path,file.bytes,{flag:'wx',mode:file.executable?0o500:0o400});
    }
    for(const directory of directories){
      const stat=await lstat(directory,{bigint:true});
      if(!stat.isDirectory())throw Error('软件验证目标存在不可识别的目录别名');
      await chmod(directory,0o500);
      sealed.set(directory,{dev:stat.dev,ino:stat.ino});
    }
    await verifySnapshot(snapshot,candidate);
    const runtimeVersion=await verifyIsolation(runtime,run,snapshot,ref.cwd,recipe.entry,signal);
    const startedAt=Date.now(),cases=[];
    const deadline=AbortSignal.any([signal,AbortSignal.timeout(45_000)]);
    for(const test of recipe.cases){
      if(deadline.aborted)break;
      const scratch=await mkdtemp(join(run,'scratch-'));
      const startId=randomUUID(),marker=Buffer.from(`willyou-start:${startId}\n`),bootstrap=join(run,`prelude-${startId}.mjs`);
      await writeFile(bootstrap,`import {writeSync} from 'node:fs';writeSync(2,${JSON.stringify(marker.toString())});`,{flag:'wx',mode:0o400});
      const args=['--permission',`--allow-fs-read=${snapshot}`,`--allow-fs-read=${scratch}`,`--allow-fs-read=${bootstrap}`,
        `--allow-fs-write=${scratch}`,'--import',bootstrap,'--',recipe.entry,...test.args];
      const result=await sandboxedNode(runtime,snapshot,scratch,bootstrap,args,test.stdin,deadline);
      const launched=result.stderr.subarray(0,marker.length).equals(marker),stderr=launched?result.stderr.subarray(marker.length):result.stderr;
      const matches=result.exitCode===test.expectedExitCode&&result.stdout.equals(Buffer.from(test.expectedStdout))&&stderr.equals(Buffer.from(test.expectedStderr));
      cases.push({id:test.id,exitCode:launched?result.exitCode:null,stdout:result.stdout.toString('base64'),stderr:stderr.toString('base64'),
        status:!result.complete||!launched?'unknown':matches?'pass':'fail',stdoutDigest:hash(result.stdout),stderrDigest:hash(stderr)});
    }
    const endedAt=Date.now();
    await verifySnapshot(snapshot,candidate);
    if(await freezeRuntime()!==runtimeDigest)throw Error('已获准的 Node 软件验证环境在运行期间变化');
    const {files,...snapshotIdentity}=candidate;
    return {snapshot:snapshotIdentity,recipeDigest:botCanonicalDigest(recipe),runtimeDigest,runtimeVersion,command:'node-permission-macos-seatbelt',
      isolation:isolationFacts,startedAt,endedAt,cases,
      complete:!deadline.aborted&&cases.length===recipe.cases.length&&cases.every(r=>r.status!=='unknown')};
  }catch(error){failed=error;throw error;}
  finally{
    try{
      const parent=await lstat(root,{bigint:true}),current=await lstat(run,{bigint:true});
      if(parent.dev!==physical.dev||parent.ino!==physical.ino||current.dev!==runIdentity.dev||current.ino!==runIdentity.ino)
        throw Error('原私有验证运行目录的物理身份变化');
      for(const [directory,identity] of sealed){
        const handle=await open(directory,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
        try{
          const stat=await handle.stat({bigint:true});
          if(stat.dev!==identity.dev||stat.ino!==identity.ino)throw Error('原软件验证快照目录的物理身份变化');
          await handle.chmod(0o700);
        }finally{await handle.close();}
      }
      await rm(run,{recursive:true,force:true});
    }catch(error){throw Error('私有软件验证目录清理失败',{cause:failed?new AggregateError([failed,error]):error});}
  }
}
