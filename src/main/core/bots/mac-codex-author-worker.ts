import {readWriterExit} from '../agent/interrupted-writer';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,mkdirSync,mkdtempSync,openSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {assertManagedExecutableCurrent,type ManagedLaunchObservation,type NativeGitAuthorExecutionScope} from '../agent/managed-launch';
import {assertManagedNativeGitCheckout,type ManagedNativeGitPreparation} from '../agent/managed-work-boundary';
import {exactCodexWriterPath} from '../agent/codex-managed-writer-policy';
import {codexManagedMcpCatalogVersion} from '../agent/codex-managed-mcp-catalog';
import {restrictWorkGit} from '../agent/profile-launch';
import {exactWorkspaceDirectory,workspacePathWithin,workspacePathsOverlap} from '../agent/registered-workspace-cleanup';
import type {ProcessIdentity,ProcessIdentityReader} from '../applications/process-identity';
import type {CodexAuthorWorker} from './codex-author-executor';
import {botCanonicalDigest} from './content-store';
import {nativeCommandExecutableDigest} from './native-git-author-command';
import {projectNativeGitAuthorPolicy} from './native-git-author-policy';
import type {BotNativeGitRegistration} from './native-git-registration';

const limit=256;
const systemReads=['/System/Library','/System/Volumes/Preboot/Cryptexes/OS','/usr/bin','/usr/lib','/usr/libexec','/usr/share','/bin','/sbin'];
const systemFiles=['/','/dev/null','/dev/urandom'];
const codexPackageDigest='b15508376eb3e35db3175654a4b50233a49c56e9ac07e7035cb76cfd6caf9c57';
type PathFilter={path:string;directory:boolean};
type Rule=PathFilter&{access:'read'|'write'|'deny'};
const contains=(root:PathFilter,path:string)=>root.directory?workspacePathWithin(root.path,path):root.path===path;
const selector=(rule:PathFilter)=>'('+(rule.directory?'subpath ':'literal ')+JSON.stringify(rule.path)+')';
const missing=()=>Error('未能确认独立 Codex 作者进程的原授权或身份');
const forbidOutside=(operation:string,rules:readonly PathFilter[])=>
  '(deny '+operation+' (require-all '+rules.map(rule=>'(require-not '+selector(rule)+')').join(' ')+'))';
type WorkerExit={code:number|null;signal:NodeJS.Signals|null};
type WorkerCustody=Pick<ReturnType<BotNativeGitRegistration['armWorker']>,'recordDrainFailure'|'close'>;
const unverified=(custody:WorkerCustody,failure:Parameters<WorkerCustody['recordDrainFailure']>[0]):false=>{
  try{custody.recordDrainFailure(failure);}catch{/* Retain the existing unclosed record if storage fails. */}
  return false;
};

export function observeMacCodexWriterDrain(exited:Promise<WorkerExit>,root:ProcessIdentity,
  descendants:readonly ProcessIdentity[],processes:ProcessIdentityReader,custody:WorkerCustody,
  finalSnapshot?:()=>readonly ProcessIdentity[]|null):Promise<boolean>{
  // The caller has a bounded wait, but the same child may still exit later.
  // Keep its original exit observation and require the same physical proof.
  const observed=exited.then(async outcome=>{
    if(outcome.code!==0||outcome.signal!==null)
      return unverified(custody,{reason:'worker-exit-unverified',exitCode:outcome.code,signal:outcome.signal});
    if(finalSnapshot){
      const last=finalSnapshot();
      if(!last)return unverified(custody,{reason:'process-tree-unverified'});
      const combined=new Map([...descendants,...last].map(p=>[p.pid+':'+p.startedAt,p]));
      if(combined.size>limit)return unverified(custody,{reason:'process-tree-unverified'});
      descendants=[...combined.values()];
    }
    const until=Date.now()+3000;
    do{
      const states=processes.states?.(descendants)??descendants.map(process=>processes.state(process));
      if(states.length===descendants.length&&states.every(state=>state==='stopped')&&processes.ownedGroup?.(root)?.state==='stopped'){
        custody.close({kind:'drained',root,descendants});
        return true;
      }
      await delay(50);
    }while(Date.now()<until);
    return unverified(custody,{reason:'descendants-unverified'});
  }).catch(()=>unverified(custody,{reason:'drain-observation-failed'}));
  return Promise.race([exited.then(()=>true),delay(3000,false,{ref:false})])
    .then(reachedExit=>reachedExit?observed:unverified(custody,{reason:'worker-exit-timeout'}));
}

function ruleFor(path:string,access:Rule['access']):Rule{
  if(!exactCodexWriterPath(path))throw missing();
  if(access==='deny')return {path,access,directory:true};
  const value=lstatSync(path,{throwIfNoEntry:false});
  if(value&&(!value.isFile()&&!value.isDirectory()||realpathSync(path)!==path||value.isFile()&&value.nlink!==1))throw missing();
  return {path,access,directory:value?.isDirectory()===true};
}
function workerPolicy(observation:ManagedLaunchObservation,checkout:string,home:string,scope:NativeGitAuthorExecutionScope){
  const filesystem=scope.permit.codex?.filesystem;
  if(!filesystem)throw missing();
  const rules=Object.entries(filesystem).filter(([path])=>!path.startsWith(':')).map(([path,mode])=>ruleFor(path,mode));
  if(rules.length>limit||rules.some(rule=>workspacePathsOverlap(home,rule.path)))throw missing();
  const read=rules.filter(rule=>rule.access!=='deny'),write=rules.filter(rule=>rule.access==='write');
  const forbidden=rules.filter(rule=>rule.access==='deny');
  const metadata=join(dirname(dirname(observation.executablePath)),'codex-package.json');
  const file=openSync(metadata,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    const before=fstatSync(file,{bigint:true});
    if(!before.isFile()||before.size>64n*1024n||realpathSync(metadata)!==metadata||
      createHash('sha256').update(readFileSync(file)).digest('hex')!==codexPackageDigest)throw missing();
    const after=lstatSync(metadata,{bigint:true});
    if(!after.isFile()||after.dev!==before.dev||after.ino!==before.ino||after.ctimeNs!==before.ctimeNs||after.mtimeNs!==before.mtimeNs)throw missing();
  }finally{closeSync(file);}
  const policy=[
    '(version 1)','(allow default)','(deny network*)',
    forbidOutside('file-read-data',[
      ...systemReads.map(path=>({path,directory:true})),{path:home,directory:true},
      ...[...systemFiles,checkout,observation.executablePath,metadata].map(path=>({path,directory:false})),...read,
    ]),
    forbidOutside('file-write*',[{path:home,directory:true},{path:'/dev/null',directory:false},...write]),
    ...forbidden.flatMap(rule=>['(deny file-read* '+selector(rule)+')','(deny file-write* '+selector(rule)+')']),
  ];
  for(const rule of read){
    if(rule.access!=='read'||!write.some(entry=>contains(entry,rule.path)))continue;
    const narrower=write.filter(entry=>entry.path!==rule.path&&contains(rule,entry.path));
    policy.push('(deny file-write* (require-all '+[selector(rule),...narrower.map(entry=>'(require-not '+selector(entry)+')')].join(' ')+'))');
  }
  const canRead=(path:string,metadataOnly:boolean)=>{
    if(!exactCodexWriterPath(path)||forbidden.some(rule=>contains(rule,path)))return false;
    if(path===checkout||read.some(rule=>contains(rule,path)))return true;
    return metadataOnly&&workspacePathWithin(checkout,path)&&read.some(rule=>workspacePathWithin(path,rule.path));
  };
  return {profile:policy.join('\n')+'\n',canRead};
}

/** Start only the already qualified writer binary and frozen Git projection.
 * The process receives a new HOME, an OS policy and pipes, never app secrets. */
export async function startMacCodexAuthorWorker(input:{root:string;processes:ProcessIdentityReader;observation:ManagedLaunchObservation;
  prepared:ManagedNativeGitPreparation;scope:NativeGitAuthorExecutionScope;arm:()=>ReturnType<BotNativeGitRegistration['armWorker']>}):Promise<CodexAuthorWorker>{
  const {observation,prepared,scope,processes}=input,checkout=prepared.checkout.path;
  if(process.platform!=='darwin'||process.arch!=='arm64'||observation.driverId!=='codex-app-server'||
    observation.version!==codexManagedMcpCatalogVersion||observation.executableDigest!==nativeCommandExecutableDigest||
    !processes.writerSupervisor||!processes.ownedGroup||!processes.ownedTree||!scope.permit.codex||observation.cwd.path!==checkout)throw missing();
  assertManagedExecutableCurrent(observation);
  assertManagedNativeGitCheckout(prepared,checkout);
  const expected=projectNativeGitAuthorPolicy({workspaceId:prepared.workspaceId,checkout,writerGit:dirname(prepared.objects.path),
    sharedGit:prepared.sharedGit.path,readRoots:prepared.readRoots,writeRoots:prepared.writeRoots,receiptDigest:prepared.receiptDigest,
    commandDigest:scope.permit.commandDigest,softwareNode:prepared.softwareNode?.path});
  if(scope.permit.receiptDigest!==prepared.receiptDigest||scope.permit.codex.profile!==expected.profile||
    botCanonicalDigest(scope.permit.codex.filesystem)!==botCanonicalDigest(expected.filesystem))throw missing();

  exactWorkspaceDirectory(dirname(input.root));
  mkdirSync(input.root,{mode:0o700,recursive:true});
  if(exactWorkspaceDirectory(input.root).path!==input.root||lstatSync(input.root).mode&0o077)throw missing();
  const directory=mkdtempSync(join(input.root,'turn-'));
  const home=join(directory,'home'),state=join(home,'state'),tmp=join(home,'tmp');
  for(const folder of [home,state,tmp])mkdirSync(folder,{mode:0o700});
  const profile=join(directory,'writer.sb'),policy=workerPolicy(observation,checkout,home,scope);
  writeFileSync(profile,policy.profile,{flag:'wx',mode:0o400});

  const custody=input.arm();
  const path=prepared.softwareNode?dirname(prepared.softwareNode.path)+':/usr/bin:/bin':'/usr/bin:/bin';
  const env:Record<string,string>={HOME:home,CODEX_HOME:state,TMPDIR:tmp,PATH:path,LANG:'C.UTF-8',GIT_ATTR_NOSYSTEM:'1'};
  restrictWorkGit(env);
  const fd=openSync(join(directory,'exit.json'),'wx',0o600);
  const supervisor=processes.writerSupervisor;
  const {child,receipt}=(()=>{
    try{
      const {dev,ino}=fstatSync(fd,{bigint:true});
      const receipt={directory:directory.slice(input.root.length+1),dev:String(dev),ino:String(ino)};
      const child=spawn(supervisor,[profile,observation.executablePath],{
        cwd:checkout,env,detached:true,stdio:['pipe','pipe','ignore',fd],
      });
      return {child,receipt};
    }finally{closeSync(fd);}
  })();
  child.stdin!.on('error',()=>{});
  const attached=new Promise<void>((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});
  const exited=new Promise<WorkerExit>(resolve=>{
    child.once('exit',(code,signal)=>resolve({code,signal}));child.once('error',()=>resolve({code:null,signal:null}));
  });
  let identity:ProcessIdentity|undefined,revoked=false,poll:ReturnType<typeof setInterval>|undefined;
  let finishDrain!:(verified:boolean)=>void;
  const drained=new Promise<boolean>(resolve=>{finishDrain=resolve;});
  const descendants=new Map<string,ProcessIdentity>();
  let observationFailed=false,observedTree=false;
  const inspect=()=>{
    const tree=identity?processes.ownedTree!(identity):null;
    if(!tree||observationFailed)return false;
    const previous=descendants.size;
    for(const process of tree)descendants.set(process.pid+':'+process.startedAt,process);
    if(descendants.size>limit)return false;
    if(!observedTree||descendants.size!==previous){
      try{custody.observeDescendants(tree);observedTree=true;}
      catch{observationFailed=true;return false;}
    }
    return true;
  };
  const revoke=()=>{
    if(revoked)return;
    revoked=true;clearInterval(poll);
    const original=identity,observed=inspect();
    child.stdin!.end();
    if(!original){
      finishDrain(child.pid===undefined?false:unverified(custody,{reason:'worker-identity-unverified'}));return;
    }
    if(!observed){finishDrain(unverified(custody,{reason:'process-tree-unverified'}));return;}
    void observeMacCodexWriterDrain(exited,original,[...descendants.values()],processes,custody,
      ()=>readWriterExit(input.root,receipt,original)).then(finishDrain);
  };
  try{
    await attached;
    if(child.pid===undefined)throw missing();
    identity=processes.read(child.pid)??undefined;
    if(!identity||processes.ownedGroup(identity)?.state!=='running')throw missing();
    assertManagedExecutableCurrent(observation);
    assertManagedNativeGitCheckout(prepared,checkout);
    custody.attach(identity,receipt);
    if(!inspect())throw missing();
    poll=setInterval(inspect,200);poll.unref();
  }catch(error){
    revoke();
    if(child.pid===undefined)custody.close({kind:'no-child'});
    throw error;
  }
  const original=identity;
  return {input:child.stdin!,output:child.stdout!,outerSandbox:true,canRead:policy.canRead,revoke,drained,
    assertCurrent:()=>{
      if(revoked||observationFailed||descendants.size>limit||child.exitCode!==null||child.signalCode!==null||processes.state(original)!=='running')throw missing();
      custody.assertCurrent();
    }};
}
