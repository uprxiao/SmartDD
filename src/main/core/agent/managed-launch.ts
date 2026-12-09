import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,openSync,readSync,realpathSync,type BigIntStats} from 'node:fs';
import {DriverError,type DriverExecutable,type DriverOpenOptions} from './driver';
import type {ManagedContextCapability,ManagedContextSpec} from './managed-context';
import type {Tier} from './permissions';

/** Host observations, not a qualification. In particular a matching file
 * hash does not attest the executable's dependency closure, actual account,
 * sandbox, compression, native model, or native tool effects. */
export interface ManagedLaunchSource {
  driverId:string;profileId:string;executable:DriverExecutable;
  cwd:string;stateRoot:string;compatibility:Record<string,unknown>;
  model?:string;managedEffort?:string;tier:Tier;
  codexSubscriptionBinding?:import('./codex-subscription-binding').CodexSubscriptionBinding;
  env:Record<string,string>;extraArgs?:readonly string[];
  settingSources?:DriverOpenOptions['settingSources'];
  nativeProjectSkillRoots?:readonly string[];
  readOnly?:boolean;textOnly?:boolean;
}
type FileIdentity={device:string;inode:string;size:string;modified:string;changed:string};
type DirectoryIdentity={path:string;device:string;inode:string};
export interface ManagedLaunchObservation {
  driverId:string;profileId:string;version:string;model:string;effort:string|null;tier:Tier;
  executablePath:string;executableDigest:string;executableIdentity:FileIdentity;
  cwd:DirectoryIdentity;stateRoot:DirectoryIdentity;configurationDigest:string;
  environmentDigest:string;
  /** Exact stable runtime/configuration observation with only the task cwd
   * fact separated. It is not a qualification or an approval for a new cwd. */
  profileRuntimeFingerprint:string;
}
export interface ManagedEffectiveLaunchObservation {
  target:ManagedLaunchObservation;runId:string;bindingId:string;generation:number;
  effectiveConfigurationDigest:string;
  environmentUnchanged:boolean;
}
export interface ManagedRunLaunchContext {
  spec:ManagedContextSpec;capability:ManagedContextCapability;
  managedMcpTools?:readonly string[];
  /** The trusted native supplier verifies the actual final run-scoped
   * projection/permissions, not just a caller's requested base profile. */
  verifyEffectiveLaunch?(observation:ManagedEffectiveLaunchObservation,options:Readonly<DriverOpenOptions>):boolean;
}
const digest=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const stable=(value:unknown)=>JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
const fileIdentity=(st:BigIntStats):FileIdentity=>({device:String(st.dev),inode:String(st.ino),size:String(st.size),modified:String(st.mtimeNs),changed:String(st.ctimeNs)});
const identityEqual=(a:unknown,b:unknown)=>stable(a)===stable(b);
const rejected=()=>new DriverError('REJECTED','受管原生可执行文件、实际配置或物理目录与能力凭据不符');

function directory(path:string):DirectoryIdentity{
  const real=realpathSync(path),st=lstatSync(real,{bigint:true});
  if(!st.isDirectory()||st.isSymbolicLink())throw rejected();
  return {path:real,device:String(st.dev),inode:String(st.ino)};
}
function executableIdentity(executable:DriverExecutable){
  const real=realpathSync(executable.path);
  if(real!==executable.path)throw rejected(); // Discovery promises a realpath.
  const st=lstatSync(real,{bigint:true});
  if(!st.isFile()||st.isSymbolicLink())throw rejected();
  return fileIdentity(st);
}
function configuration(source:ManagedLaunchSource,cwd:DirectoryIdentity,stateRoot:DirectoryIdentity){
  // Credential-bearing environment/options are digested only in the host.
  // No raw value is returned as an observation or saved in a receipt.
  return digest(stable({driverId:source.driverId,profileId:source.profileId,
    executable:source.executable,model:source.model??null,effort:source.managedEffort??null,tier:source.tier,
    cwd,stateRoot,compatibility:source.compatibility,readOnly:source.readOnly===true,textOnly:source.textOnly===true,
    environmentDigest:digest(stable(source.env)),extraArgs:source.extraArgs??[],settingSources:source.settingSources??null,
    nativeProjectSkillRoots:source.nativeProjectSkillRoots??null,...(source.codexSubscriptionBinding?{codexSubscriptionBinding:source.codexSubscriptionBinding}:{})}));
}
function profileRuntimeFingerprint(source:ManagedLaunchSource,stateRoot:DirectoryIdentity,executableDigest:string){
  return digest(stable({contractVersion:1,driverId:source.driverId,profileId:source.profileId,
    executable:source.executable,executableDigest,model:source.model??null,effort:source.managedEffort??null,tier:source.tier,
    stateRoot,compatibility:source.compatibility,readOnly:source.readOnly===true,textOnly:source.textOnly===true,
    environmentDigest:digest(stable(source.env)),extraArgs:source.extraArgs??[],settingSources:source.settingSources??null,
    nativeProjectSkillRoots:source.nativeProjectSkillRoots??null,...(source.codexSubscriptionBinding?{codexSubscriptionBinding:source.codexSubscriptionBinding}:{})}));
}

/** Read the bytes from one regular-file descriptor. Check the path and
 * physical identity before and after, not merely basename/driver version. */
export function observeManagedNativeLaunch(source:ManagedLaunchSource):ManagedLaunchObservation{
  let fd:number|undefined;
  try{
    if(typeof source.model!=='string'||!source.model.trim())throw rejected();
    const physical=executableIdentity(source.executable);
    fd=openSync(source.executable.path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
    const before=fstatSync(fd,{bigint:true});
    if(!before.isFile()||!identityEqual(physical,fileIdentity(before)))throw rejected();
    const hash=createHash('sha256'),chunk=Buffer.allocUnsafe(1024*1024);
    for(let count:number;(count=readSync(fd,chunk,0,chunk.length,null))>0;)hash.update(chunk.subarray(0,count));
    if(!identityEqual(physical,fileIdentity(fstatSync(fd,{bigint:true})))||!identityEqual(physical,executableIdentity(source.executable)))throw rejected();
    const cwd=directory(source.cwd),stateRoot=directory(source.stateRoot),executableDigest=hash.digest('hex');
    return Object.freeze({driverId:source.driverId,profileId:source.profileId,version:source.executable.version,model:source.model,
      effort:source.managedEffort??null,tier:source.tier,executablePath:source.executable.path,executableDigest,
      executableIdentity:Object.freeze(physical),cwd:Object.freeze(cwd),stateRoot:Object.freeze(stateRoot),configurationDigest:configuration(source,cwd,stateRoot),
      environmentDigest:digest(stable(source.env)),profileRuntimeFingerprint:profileRuntimeFingerprint(source,stateRoot,executableDigest)});
  }catch{throw rejected();}finally{if(fd!==undefined)closeSync(fd);}
}
export function assertManagedCapabilityMatches(capability:ManagedContextCapability,observation:ManagedLaunchObservation){
  if(capability.driverId!==observation.driverId||capability.version!==observation.version||
    capability.executableDigest!==observation.executableDigest||capability.configurationDigest!==observation.configurationDigest)throw rejected();
}

/** No synchronous rehash on every turn; a file descriptor was fully hashed
 * on launch. Any path/inode/content metadata or actual configuration drift
 * invalidates that observation rather than renewing it silently. */
export function assertManagedLaunchUnchanged(source:ManagedLaunchSource,observation:ManagedLaunchObservation){
  try{
    const cwd=directory(source.cwd),stateRoot=directory(source.stateRoot);
    if(source.executable.path!==observation.executablePath||!identityEqual(executableIdentity(source.executable),observation.executableIdentity)||
      configuration(source,cwd,stateRoot)!==observation.configurationDigest)throw rejected();
  }catch{throw rejected();}
}

export function observeManagedEffectiveLaunch(target:ManagedLaunchObservation,run:{runId:string;bindingId:string;generation:number},options:DriverOpenOptions):ManagedEffectiveLaunchObservation{
  // Include the actual data-bearing fields passed to driver.open(), not
  // live callbacks; their authority is checked by the host separately.
  const effectiveConfigurationDigest=digest(stable({target:target.configurationDigest,run,
    executable:options.executable,cwd:options.cwd,envDigest:digest(stable(options.env)),model:options.model??null,effort:options.managedEffort??null,tier:options.tier,
    resumeNativeId:options.resumeNativeId??null,resumedGoal:options.resumedGoal??null,extraArgs:options.extraArgs??[],
    settingSources:options.settingSources??null,nativeProjectSkillRoots:options.nativeProjectSkillRoots??null,
    role:options.managedContext?.roleBundleDigest??null,payload:options.managedContext?.payloadDigest??null,
    instructionsDigest:options.managedContext?digest(options.managedContext.instructions):null,
    hostBusinessInstructions:options.hostBusinessInstructions===undefined?null:digest(options.hostBusinessInstructions),
    hostBusinessCli:options.hostBusinessCli??null,codexCliPermissions:options.codexCliPermissions??null,
    claudeSettings:options.claudeSettings??null,mcpServers:options.mcpServers??null,projectContextMcp:options.projectContextMcp??null,
    browserMcp:options.browserMcp??null,claudeMcp:options.claudeMcp??null,skillRoots:options.skillRoots??null,plugins:options.plugins??null,
    readOnly:options.readOnly===true,textOnly:options.textOnly===true,recoverGoals:options.recoverGoals===true,requiredMcpServers:options.requiredMcpServers??null,managedMcpTools:options.managedMcpTools??null,
    ...(options.codexSubscriptionBinding?{codexSubscriptionBinding:options.codexSubscriptionBinding}:{})}));
  return Object.freeze({target,...run,effectiveConfigurationDigest,environmentUnchanged:target.environmentDigest===digest(stable(options.env))});
}
