// Runs outside the Electron UI thread. Snapshot bytes are never passed through Git clean filters.
import { parentPort,workerData } from 'node:worker_threads';
import { spawn } from 'node:child_process';
import { createHash,randomUUID } from 'node:crypto';
import { promises as fs,constants,createWriteStream } from 'node:fs';
import { join,resolve,relative,dirname,isAbsolute } from 'node:path';
import {tmpdir} from 'node:os';
import { createDeflate } from 'node:zlib';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
export interface DiffJob { action:'capture'|'changes'|'patch'|'review'|'release'|'collect'|'space'|'discardPrivate';cwd:string;storage:string;turnId:string;side?:'before'|'after';before?:TreeRef;after?:TreeRef;path?:string;excluded?:string[];timeoutMs?:number;knownPrivateBytes?:number;afterReclaim?:boolean;exactCommit?:true;limits?:{files?:number;bytes?:number;storage?:number;reserve?:number} }
export interface TreeRef {cwd:string;dev:string;ino:string;gitDir:string;workTree:string;ref:string;commit:string;tree:string;private:boolean;privateBytes?:number}
const inside=(root:string,path:string)=>{const p=relative(root,path);return !p||!isAbsolute(p)&&p!=='..'&&!p.startsWith('../');};
const commandBudgets=new WeakMap<object,number>();const commandSignals=new WeakMap<object,AbortSignal>();
export interface DiffControl {signal?:AbortSignal;progress?(value:{files:number;bytes:number}):void}
async function command(cwd:string,args:string[],env:NodeJS.ProcessEnv,input?:Buffer):Promise<Buffer>{return new Promise((ok,no)=>{const p=spawn('git',['-c','core.fsmonitor=false','-c','core.hooksPath=/dev/null',...args],{cwd,env,stdio:['pipe','pipe','pipe']});const signal=commandSignals.get(env);const abort=()=>p.kill('SIGTERM');signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();const out:Buffer[]=[],err:Buffer[]=[];let count=0,failed=false;const timer=setTimeout(()=>{failed=true;p.kill('SIGTERM');},Math.max(1,Math.min(120_000,(commandBudgets.get(env)??Date.now()+120_000)-Date.now())));p.stdout.on('data',(b:Buffer)=>{count+=b.length;if(count>16*1024*1024){failed=true;p.kill('SIGTERM');}else out.push(b);});p.stderr.on('data',(b:Buffer)=>{if(Buffer.concat(err).length<8192)err.push(b);});p.on('error',no);p.on('exit',code=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);code===0&&!failed&&!signal?.aborted?ok(Buffer.concat(out)):no(Error(Buffer.concat(err).toString().slice(-2000)||(count>16*1024*1024?'Git 快照输出超过 16 MiB 上限':'Git 快照命令超时或超限')));});p.stdin.on('error',()=>{});p.stdin.end(input);});}
async function directoryBytes(root:string):Promise<number>{
 let total=0;
 for(const entry of await fs.readdir(root,{withFileTypes:true})){
  if(entry.name.startsWith('.willyou-')||entry.name.startsWith('tmp_obj_')||entry.name.endsWith('.lock'))continue;
  const path=join(root,entry.name);
  try {
   if(entry.isDirectory())total+=await directoryBytes(path);
   else if(entry.isFile())total+=(await fs.stat(path)).size;
  } catch(error) { if(!missing(error))throw error; }
 }
 return total;
}
const shadowName = (cwd:string,dev:string|number,ino:string|number) => createHash('sha256').update(`${cwd}:${dev}:${ino}`).digest('hex');
const statCache = (storage:string,cwd:string,dev:string|number,ino:string|number,gitDir:string) =>
 join(resolve(storage), 'stat-'+createHash('sha256').update(`${cwd}:${dev}:${ino}:${gitDir}`).digest('hex')+'.json');
async function refEnv(ref:TreeRef,storage:string,exactCommit=false) {
 const actual=await fs.realpath(ref.cwd),s=await fs.stat(actual);
 if(actual!==ref.cwd||String(s.dev)!==ref.dev||String(s.ino)!==ref.ino)throw Error('快照目录身份已变化');
 const actualGit=await fs.realpath(ref.gitDir);
 const cleanEnv=exactCommit?{...Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_'))),
  GIT_OPTIONAL_LOCKS:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',
  GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'}:{...process.env,GIT_OPTIONAL_LOCKS:'0',GIT_CONFIG_NOSYSTEM:'1'};
 if(ref.private){
  const expected=join(resolve(storage),shadowName(ref.cwd,ref.dev,ref.ino));
  if(actualGit!==expected||ref.gitDir!==expected)throw Error('影子库越界');
 } else {
  const gitDir=(await command(actual,['rev-parse','--absolute-git-dir'],cleanEnv)).toString().trim();
  if(await fs.realpath(gitDir)!==actualGit)throw Error('快照仓库身份已变化');
 }
 return {...cleanEnv,GIT_DIR:actualGit,GIT_WORK_TREE:ref.workTree};
}
async function validate(ref:TreeRef,storage:string,exactCommit=false){
 if(exactCommit&&(ref.private||ref.workTree!==ref.cwd||ref.ref!==ref.commit||!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(ref.commit)))throw Error('原成果差异必须使用已核精确 Git commit');
 const env=await refEnv(ref,storage,exactCommit);
 if((await command(ref.cwd,['rev-parse','--verify',ref.ref],env)).toString().trim()!==ref.commit)throw Error('快照引用已改变或不可用');
 if(exactCommit&&(await command(ref.cwd,['rev-parse','--verify',ref.commit+'^{tree}'],env)).toString().trim()!==ref.tree)throw Error('原封存 Git 树不可核');
 return env;
}
async function compareTrees(job:DiffJob,before:TreeRef,after:TreeRef,cwd:string,env:NodeJS.ProcessEnv,exact=false){
 const call=(args:string[])=>command(cwd,exact?['--attr-source='+after.commit,...args]:args,env);
 const options=['diff','--no-ext-diff','--no-textconv','--no-renames',...(exact?[
  '--no-relative','--submodule=short','--ignore-submodules=none','--diff-algorithm=myers','--no-indent-heuristic','--src-prefix=a/','--dst-prefix=b/','--no-color',
 ]:[])];
 const range=[before.commit,after.commit,'--'];
 const raw=await call([...options,'--numstat','-z',...range]);
 let listing:string;
 try{listing=exact?new TextDecoder('utf-8',{fatal:true}).decode(raw):raw.toString('utf8');}
 catch{throw Error('原成果文件路径不是可无歧义显示的 UTF-8，不能以替代字符打开');}
 const files=listing.split('\0').filter(Boolean).map(line=>{const [added,removed,...name]=line.split('\t');return{path:name.join('\t'),added:added==='-'?null:Number(added),removed:removed==='-'?null:Number(removed),binary:added==='-'};});
 if(exact&&files.some(f=>!f.path||!f.binary&&(!Number.isSafeInteger(f.added)||!Number.isSafeInteger(f.removed))))throw Error('原成果 Git 改动清单不可核');
 if(job.action==='changes')return {files};
 if(job.action==='review'){
  if(!files.length||files.some(f=>f.binary))throw Error('独立代码审阅缺可完整读取的文本差异');
  // The frozen tree determines the bytes. Never produce a successful
  // preview fallback or abbreviated object names for a required read.
  const rawPatch=await call([...options,'--patch','--full-index','--unified=3','--inter-hunk-context=0','--text',...range]);
  if(!rawPatch.length||rawPatch.length>1024*1024)throw Error('独立代码审阅差异为空或超过完整读取上限');
  const patch=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(rawPatch);
  if(patch.includes('\0'))throw Error('独立代码审阅差异包含不可核的文本');
  return {files,patch};
 }
 if(!job.path||!files.some(f=>f.path===job.path))throw Error('文件不在本轮差异中');
 const info=files.find(f=>f.path===job.path)!;if(info.binary)return{...info,patch:null,reason:'二进制文件只显示改动元数据'};
 const counts=await call(['--literal-pathspecs',...options,'--numstat',...range,job.path]);if(counts.length>8192||Number(info.added)+Number(info.removed)>10000)return{...info,patch:null,reason:'差异过大，不在面板预览'};
 const patch=await call(['--literal-pathspecs',...options,...(exact?['--unified=3','--inter-hunk-context=0','--full-index']:['--no-color']),...range,job.path]);if(patch.length>1024*1024)return {...info,patch:null,reason:'差异超过 1 MiB 预览上限'};
 const body=async(ref:TreeRef)=>{const row=(await call(['--literal-pathspecs','ls-tree','-z',ref.commit,'--',job.path!])).toString().split('\0')[0];if(!row)return '';const oid=row.split(/\s+/)[2];const size=Number((await call(['cat-file','-s',oid])).toString());if(!Number.isSafeInteger(size)||size>1024*1024)throw Error('文件超过 1 MiB 差异正文预览上限');return new TextDecoder('utf-8',{fatal:true}).decode(await call(['cat-file','blob',oid]));};
 let bodyText:string;
 try{bodyText=new TextDecoder('utf-8',{fatal:true}).decode(patch);}
 catch{return{...info,patch:null,reason:'差异无法解码为 UTF-8 文本'};}
 try{return{...info,patch:bodyText,beforeText:await body(before),afterText:await body(after)};}
 catch{return{...info,patch:bodyText,reason:'完整文件上下文不可用，显示差异片段'};}
}
/** Do not let today's working-tree attributes, repo info/attributes or
 * mutable diff config choose how a sealed old commit is shown. A disposable
 * bare metadata directory reads the original verified object store only.
 * No original Git refs, index, config, objects or checkout are written. */
async function compareExactTrees(job:DiffJob,before:TreeRef,after:TreeRef,cwd:string,sourceEnv:NodeJS.ProcessEnv,control:DiffControl){
 if(before.commit.length!==after.commit.length)throw Error('原封存 Git 对象格式不一致');
 const objectsPath=(await command(cwd,['rev-parse','--path-format=absolute','--git-path','objects'],sourceEnv)).toString().trim();
 const objects=await fs.realpath(resolve(cwd,objectsPath));
 if(!(await fs.stat(objects)).isDirectory())throw Error('原封存 Git 对象目录不可用');
 const scratch=await fs.mkdtemp(join(tmpdir(),'willyou-exact-diff-')),clean={
  ...Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_'))),GIT_CONFIG_NOSYSTEM:'1',
  GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_OPTIONAL_LOCKS:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',GIT_ATTR_NOSYSTEM:'1',
 };
 const env={...clean,GIT_DIR:scratch,GIT_OBJECT_DIRECTORY:objects},deadline=Date.now()+30000;
 for(const value of [clean,env]){commandBudgets.set(value,deadline);if(control.signal)commandSignals.set(value,control.signal);}
 try{
  await command(scratch,['init','--bare','--template=','--object-format='+(before.commit.length===64?'sha256':'sha1'),scratch],clean);
  for(const ref of [before,after]){
   try{if((await command(scratch,['--attr-source='+after.commit,'rev-parse','--verify',ref.commit+'^{tree}'],env)).toString().trim()!==ref.tree)throw Error('原封存 Git 树不符');}
   catch(error){throw Error('本机 Git 历史属性来源或原封存对象不可核：'+(error as Error).message);}
  }
  return await compareTrees(job,before,after,scratch,env,true);
 }finally{await fs.rm(scratch,{recursive:true,force:true});}
}
function missing(error:unknown){return (error as NodeJS.ErrnoException).code==='ENOENT';}
export async function runDiffJob(job:DiffJob,control:DiffControl={}):Promise<unknown>{
 control.signal?.throwIfAborted();
 const describesDiff=['changes','patch','review'].includes(job.action);
 if(job.exactCommit&&!describesDiff||job.action==='review'&&!job.exactCommit)throw Error('封存 Git 差异只允许读取');
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(job.turnId))throw Error('回合标识无效');
 const cwd=await fs.realpath(job.cwd),identity=await fs.stat(cwd);if(!identity.isDirectory())throw Error('工作根不可用');
 const configuredStorage=resolve(job.storage);
 if(job.action==='capture')await fs.mkdir(configuredStorage,{recursive:true,mode:0o700});
 const storage=await fs.realpath(configuredStorage).catch(error=>{if(missing(error))return configuredStorage;throw error;});
 const shadow=join(storage,shadowName(cwd,identity.dev,identity.ino));
 if(job.action==='space'||job.action==='collect'||job.action==='discardPrivate'){
  let actual:string;
  try{actual=await fs.realpath(shadow);}catch(error){if(missing(error))return {bytes:0};throw error;}
  if(actual!==shadow||(await fs.lstat(shadow)).isSymbolicLink())throw Error('影子库身份已变化');
  const env={...process.env,GIT_CONFIG_NOSYSTEM:'1'};
  if(job.action==='space')return {bytes:await directoryBytes(shadow)};
  if(job.action==='discardPrivate'&&!(await command(cwd,['--git-dir='+shadow,'for-each-ref','--count=1'],env)).length){
   await fs.rm(shadow,{recursive:true,force:true});
  }else{
   await command(cwd,['--git-dir='+shadow,'prune','--expire=now'],env);
  }
  await fs.rm(statCache(storage,cwd,identity.dev,identity.ino,shadow),{force:true});
  return {collected:true};
 }
 if(job.action==='release'){
  const refs=[job.before,job.after].filter((ref):ref is TreeRef=>!!ref);
  for(const ref of refs){
   const expected=`refs/willyou/turns/${job.turnId}/`;
   if(ref.cwd!==cwd||!['before','after'].some(side=>ref.ref===expected+side)||!/^([a-f0-9]{40}|[a-f0-9]{64})$/.test(ref.commit))throw Error('引用不属于已登记回合');
   let env:NodeJS.ProcessEnv;
   try{env=await refEnv(ref,storage);}catch(error){if(ref.private&&missing(error)){if(!inside(shadow,ref.gitDir)||ref.gitDir!==shadow)throw Error('影子库越界');continue;}throw error;}
   const candidates=(await command(cwd,['for-each-ref','--format=%(refname) %(objectname)',ref.ref],env)).toString().trim().split('\n');
   const existing=candidates.find(line=>line.startsWith(ref.ref+' '));
   if(!existing)continue;
   if(existing!==ref.ref+' '+ref.commit)throw Error('快照引用已由其他写入者修改');
   await command(cwd,['update-ref','-d',ref.ref,ref.commit],env);
  }
  return {released:true};
 }
 if(job.action!=='capture'){
  if(!job.before||!job.after||job.before.cwd!==cwd||job.after.cwd!==cwd||job.before.gitDir!==job.after.gitDir)throw Error('差异快照不属于同一工作根');
  const workTree=job.before.workTree;
  if(job.after.workTree!==workTree||!inside(workTree,cwd))throw Error('差异快照不属于同一工作副本');
  const env=await validate(job.before,storage,job.exactCommit);await validate(job.after,storage,job.exactCommit);
  return job.exactCommit?compareExactTrees(job,job.before,job.after,cwd,env,control):compareTrees(job,job.before,job.after,workTree,env);
 }
 const deadline=Date.now()+(job.timeoutMs??120000);
 const limits={files:20481,bytes:10*1024**3,storage:1024**3,reserve:2*1024**3,...job.limits};
 const disk=await fs.statfs(storage);if(disk.bavail*disk.bsize<limits.reserve)throw Error('可用磁盘不足预留 2 GiB，未捕获差异');
 let svn=false;for(let p=cwd;;p=dirname(p)){try{await fs.lstat(join(p,'.svn'));svn=true;break;}catch{}if(dirname(p)===p)break;}
 let gitDir='',workTree=cwd,isPrivate=true;
 let privateBytes:number|undefined;
 const plainEnv={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1'};commandBudgets.set(plainEnv,deadline);if(control.signal)commandSignals.set(plainEnv,control.signal);
 if(!svn)try{workTree=(await command(cwd,['rev-parse','--show-toplevel'],plainEnv)).toString().trim();gitDir=(await command(cwd,['rev-parse','--absolute-git-dir'],plainEnv)).toString().trim();isPrivate=false;}catch{}
 if(isPrivate){
  workTree=cwd;gitDir=shadow;
  try{await fs.access(join(gitDir,'HEAD'));}
  catch(error){
   if(!missing(error))throw error;
   const staging=await fs.mkdtemp(join(storage,'shadow-'));
   try {
    await command(storage,['init','--bare','-q',staging],plainEnv);
    try{await fs.rename(staging,gitDir);}
    catch(renameError){
     if(!['EEXIST','ENOTEMPTY'].includes((renameError as NodeJS.ErrnoException).code??''))throw renameError;
     await fs.access(join(gitDir,'HEAD'));
    }
   } finally { await fs.rm(staging,{recursive:true,force:true}); }
  }
  if(await fs.realpath(gitDir)!==gitDir)throw Error('影子库身份已变化');
  privateBytes=job.knownPrivateBytes??await directoryBytes(gitDir);
  if(!job.afterReclaim&&privateBytes>=limits.storage*.9)throw Error('影子库空间已满：达到回收阈值');
 }
 const index=join(storage,`index-${job.turnId}-${randomUUID()}`),env={...plainEnv,GIT_DIR:gitDir,GIT_WORK_TREE:workTree,GIT_INDEX_FILE:index,GIT_AUTHOR_NAME:'WillYou',GIT_AUTHOR_EMAIL:'snapshot@willyou.invalid',GIT_COMMITTER_NAME:'WillYou',GIT_COMMITTER_EMAIL:'snapshot@willyou.invalid'};
 commandBudgets.set(env,deadline);if(control.signal)commandSignals.set(env,control.signal);
 let objectBytes=privateBytes??0;const objects=(await command(cwd,['rev-parse','--git-path','objects'],env)).toString().trim(),objectRoot=isAbsolute(objects)?objects:resolve(cwd,objects),algorithm=(await command(cwd,['rev-parse','--show-object-format'],env)).toString().trim()==='sha256'?'sha256':'sha1';
 const cachePath=statCache(storage,cwd,identity.dev,identity.ino,gitDir);let cache:Record<string,{stamp:string;oid:string}>={};try{const info=await fs.lstat(cachePath);if(info.isFile()&&!info.isSymbolicLink()&&info.size<16*1024*1024)cache=JSON.parse(await fs.readFile(cachePath,'utf8'));}catch{}const nextCache:typeof cache={};
 let files=0,bytes=0;const entries:string[]=[];const blocked=[storage,...job.excluded??[]].map(p=>resolve(p));
 try{
  await command(cwd,['read-tree','--empty'],env);
  const listingEnv={...env};commandBudgets.set(listingEnv,deadline);if(control.signal)commandSignals.set(listingEnv,control.signal);if(!isPrivate)delete (listingEnv as NodeJS.ProcessEnv).GIT_INDEX_FILE;
  const pathspec=relative(workTree,cwd)||'.',names=(await command(workTree,['ls-files','--cached','--others','--exclude-standard','-z','--',pathspec],listingEnv).catch(e=>{throw /输出超过 16 MiB/.test(String(e))?Error('文件数量或内容规模超过已验证范围（20481 文件／10 GiB）：文件清单超出读取上限'):e;})).toString('utf8').split('\0').filter(Boolean);
  control.progress?.({files:0,bytes:0});
  for(const name of [...new Set(names)]){
   control.signal?.throwIfAborted();if(files%64===0)control.progress?.({files,bytes});
   if(Date.now()>deadline)throw Error('快照超过本次后台预算，未发布完整引用');
   if(name.split('/').some(x=>x==='.git'||x==='.svn'))continue;const path=resolve(workTree,name);if(!inside(cwd,path)||blocked.some(root=>inside(root,path)))continue;
   let actualParent:string;try{actualParent=await fs.realpath(dirname(path));}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')continue;throw e;}if(!inside(cwd,actualParent))throw Error('文件的目录链接越界，本轮差异不完整');let s;try{s=await fs.lstat(path);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')continue;throw e;}
   if(!s.isFile()&&!s.isSymbolicLink())continue;if(++files>limits.files||(bytes+=s.size)>limits.bytes)throw Error('文件数量或内容规模超过已验证范围（20481 文件／10 GiB）');
   const mode=s.isSymbolicLink()?'120000':s.mode&0o111?'100755':'100644',stamp=JSON.stringify([s.dev,s.ino,s.size,s.mtimeMs,s.ctimeMs,s.mode,actualParent]),prior=cache[name];
   if(prior&&prior.stamp===stamp&&new RegExp('^[a-f0-9]{'+(algorithm==='sha256'?64:40)+'}$').test(prior.oid)){entries.push(`${mode} ${prior.oid}\t${name}\0`);nextCache[name]=prior;continue;}
   const hash=createHash(algorithm),temp=join(objectRoot,`.willyou-${randomUUID()}`);await fs.mkdir(objectRoot,{recursive:true});let oid='';
   const room=await fs.statfs(objectRoot),compressedLimit=Math.min(isPrivate?limits.storage:Number.MAX_SAFE_INTEGER,room.bavail*room.bsize-limits.reserve);if(compressedLimit<=0)throw Error('快照存储空间不足，保留已完成引用');
   const compressor=()=>{const z=createDeflate();let output=0;z.on('data',(b:Buffer)=>{output+=b.length;if(output>compressedLimit)z.destroy(Error(isPrivate&&compressedLimit===limits.storage?'影子库空间已满：单个压缩对象超过存储预算':'压缩产物超过磁盘预留预算'));});return z;};
   try{
    if(s.isSymbolicLink()){const content=Buffer.from(await fs.readlink(path)),header=Buffer.from(`blob ${content.length}\0`);hash.update(header).update(content);oid=hash.digest('hex');const z=compressor(),output=createWriteStream(temp,{flags:'wx',mode:0o444});const done=pipeline(z,output);z.end(Buffer.concat([header,content]));await done;}
    else{
     const f=await fs.open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const a=await f.stat();if(a.dev!==s.dev||a.ino!==s.ino||a.size!==s.size)throw Error('文件在捕获时已替换');const header=Buffer.from(`blob ${s.size}\0`);hash.update(header);const z=compressor();z.write(header);await pipeline(f.createReadStream({autoClose:false}),new Transform({transform(b,_enc,cb){if(control.signal?.aborted){cb(Error('差异捕获已取消'));return;}if(Date.now()>deadline){cb(Error('快照超过本次后台预算'));return;}hash.update(b);cb(null,b);}}),z,createWriteStream(temp,{flags:'wx',mode:0o444}));const b=await f.stat();if(await fs.realpath(dirname(path))!==actualParent)throw Error('目录在捕获期间变化');if(a.size!==b.size||a.mtimeMs!==b.mtimeMs||a.ctimeMs!==b.ctimeMs)throw Error('文件在捕获时发生变化，本轮差异不完整');oid=hash.digest('hex');}finally{await f.close();}}
    const size=(await fs.stat(temp)).size,dir=join(objectRoot,oid.slice(0,2)),target=join(dir,oid.slice(2));let exists=false;try{await fs.access(target);exists=true;}catch{}if(!exists&&isPrivate&&objectBytes+size>limits.storage)throw Error('影子库空间已满：达到 1 GiB 存储预算');await fs.mkdir(dir,{recursive:true});try{await fs.link(temp,target);objectBytes+=size;}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}entries.push(`${mode} ${oid}\t${name}\0`);nextCache[name]={stamp,oid};
   }finally{await fs.rm(temp,{force:true});}
   if(files%128===0){const free=await fs.statfs(storage);if(free.bavail*free.bsize<limits.reserve)throw Error('捕获期间磁盘低于预留空间');}
  }
  await command(cwd,['-c','core.quotePath=false','update-index','-z','--index-info'],env,Buffer.from(entries.join('')));
  const tree=(await command(cwd,['write-tree'],env)).toString().trim(),commit=(await command(cwd,['-c','commit.gpgsign=false','commit-tree',tree],env,Buffer.from(`WillYou observed turn ${job.turnId} ${job.side}\n`))).toString().trim(),ref=`refs/willyou/turns/${job.turnId}/${job.side}`;
  const current=await fs.stat(await fs.realpath(job.cwd));if(current.dev!==identity.dev||current.ino!==identity.ino)throw Error('捕获期间工作目录身份已改变');
  if(isPrivate){
   privateBytes=await directoryBytes(gitDir)+commit.length+1;
   if(privateBytes>limits.storage)throw Error('影子库空间已满：达到 1 GiB 存储预算，未发布本轮引用');
  }
  control.signal?.throwIfAborted();control.progress?.({files,bytes});
  await command(cwd,['update-ref',ref,commit,'0'.repeat(algorithm==='sha256'?64:40)],env);
  const cacheTemp=cachePath+'.'+randomUUID();
  try{await fs.writeFile(cacheTemp,JSON.stringify(nextCache),{flag:'wx',mode:0o600});await fs.rename(cacheTemp,cachePath);}
  catch{/* The ref already exists. Cache failure must not hide it from the host registry. */}
  finally{await fs.rm(cacheTemp,{force:true}).catch(()=>{});}
  return{cwd,dev:String(identity.dev),ino:String(identity.ino),gitDir,workTree,ref,commit,tree,private:isPrivate,privateBytes} satisfies TreeRef;
 }finally{await fs.rm(index,{force:true});await fs.rm(index+'.lock',{force:true});}
}
if(parentPort&&workerData?.kind==='willyou-turn-diff-job'){
 const controller=new AbortController(),cancel=(message:unknown)=>{if(message==='cancel')controller.abort(Error('差异捕获已取消'));};parentPort.on('message',cancel);
 void runDiffJob(workerData as DiffJob,{signal:controller.signal,progress:value=>parentPort!.postMessage({progress:value})}).then(value=>parentPort!.postMessage({ok:true,value}),error=>parentPort!.postMessage({ok:false,error:String(error.message??error)})).finally(()=>{parentPort!.off('message',cancel);parentPort!.close();});
}
