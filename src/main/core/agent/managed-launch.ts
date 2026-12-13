import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,openSync,readSync,realpathSync,type BigIntStats} from 'node:fs';
import {DriverError,type DriverExecutable,type DriverOpenOptions,type NativeGitAuthorExecutor,type NativeGitAuthorPermit} from './driver';
import type {ManagedContextCapability,ManagedContextSpec} from './managed-context';
import type {Tier} from './permissions';
import {codexSubscriptionContinuationBinding,codexSubscriptionTargetSubject} from './codex-subscription-binding';
import type {ManagedNativeGitLaunchPolicy} from './managed-work-boundary';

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
  nativeOptionsDigest:string;
  /** Stable profile runtime, with exact task launch scope checked separately.
   * It is not a qualification or an approval for a new cwd. */
  profileRuntimeFingerprint:string;
  /** A per-worktree writer has its own configuration. These observations
   * link its identity to the separately verified account and reader runtime. */
  codexAuthor?:Readonly<{profileDigest:string;configuration:string;readerRuntimeFingerprint:string}>;
}
export type CodexQualificationReference = Pick<ManagedLaunchObservation,'version'|'executableDigest'|'profileRuntimeFingerprint'> & {profileDigest:string};
export interface QualificationLaunchInput {
  profileId:string;
  cwd:string;
  runId:string;
  model:string;
  effort?:string|null;
  originalQualification?:CodexQualificationReference;
  authorProbePolicy?:ManagedNativeGitLaunchPolicy;
}
export interface ManagedEffectiveLaunchObservation {
  target:ManagedLaunchObservation;runId:string;bindingId:string;generation:number;
  effectiveConfigurationDigest:string;
  environmentUnchanged:boolean;
}
export interface NativeGitAuthorExecutionScope {
  taskId:string;runId:string;bindingId:string;generation:number;turnId:string;clientInputId:string;
  nativeSessionId:string;permit:Readonly<NativeGitAuthorPermit>;
}
export interface ManagedRunLaunchContext {
  spec:ManagedContextSpec;capability:ManagedContextCapability;
  managedMcpTools?:readonly string[];
  nativeGitAuthor?:NativeGitAuthorPermit;
  prepareNativeGitExecutor?(scope:NativeGitAuthorExecutionScope):Promise<NativeGitAuthorExecutor>;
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

export function managedNativeOptionsDigest(options:Pick<ManagedLaunchSource,'extraArgs'|'nativeProjectSkillRoots'|'settingSources'|'codexSubscriptionBinding'>){
  return digest(stable({extraArgs:options.extraArgs??[],nativeProjectSkillRoots:options.nativeProjectSkillRoots??null,
    settingSources:options.settingSources??null,codexSubscriptionBinding:options.codexSubscriptionBinding??null}));
}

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
  const subscription=source.codexSubscriptionBinding;
  const {codexSubscriptionBinding:embedded,...compatibility}=source.compatibility;
  const scopedSubscription=source.driverId==='codex-app-server'&&source.readOnly===true&&source.compatibility.governedWorkIsolation===1&&
    source.compatibility.source==='login'&&subscription?.profileScopeDigest;
  if(scopedSubscription&&(!identityEqual(embedded,codexSubscriptionContinuationBinding(subscription))||subscription.profileId!==source.profileId||
    subscription.version!==source.executable.version||subscription.model!==source.model||subscription.requestedEffort!==(source.managedEffort??null)))
    throw rejected();
  const runtime=scopedSubscription&&subscription
    ?{compatibility,subscriptionSubject:codexSubscriptionTargetSubject(subscription)}
    :{compatibility:source.compatibility,extraArgs:source.extraArgs??[],nativeProjectSkillRoots:source.nativeProjectSkillRoots??null,
      ...(subscription?{codexSubscriptionBinding:subscription}:{})};
  return digest(stable({contractVersion:1,driverId:source.driverId,profileId:source.profileId,
    executable:source.executable,executableDigest,model:source.model??null,effort:source.managedEffort??null,tier:source.tier,
    stateRoot,readOnly:source.readOnly===true,textOnly:source.textOnly===true,
    environmentDigest:digest(stable(source.env)),settingSources:source.settingSources??null,...runtime}));
}

function observeCodexAuthor(source:ManagedLaunchSource,stateRoot:DirectoryIdentity,executableDigest:string){
  const {gitAuthorConfiguration,...readerCompatibility}=source.compatibility;
  if(gitAuthorConfiguration===undefined||source.compatibility.source!=='login')return undefined;
  const binding=source.codexSubscriptionBinding;
  if(source.driverId!=='codex-app-server'||source.readOnly||source.textOnly||source.tier!=='ask'||
    source.compatibility.governedWorkIsolation!==1||!binding?.profileScopeDigest||
    typeof gitAuthorConfiguration!=='string'||!(/^[a-f0-9]{64}$/).test(gitAuthorConfiguration))throw rejected();
  return Object.freeze({profileDigest:codexSubscriptionTargetSubject(binding),configuration:gitAuthorConfiguration,
    readerRuntimeFingerprint:profileRuntimeFingerprint({...source,readOnly:true,compatibility:readerCompatibility},stateRoot,executableDigest)});
}

/** Read the bytes from one regular-file descriptor. Check the path and
 * physical identity before and after, not merely basename/driver version. */
export function observeManagedExecutable(executable:DriverExecutable){
  let fd:number|undefined;
  try{
    const physical=executableIdentity(executable);
    fd=openSync(executable.path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
    const before=fstatSync(fd,{bigint:true});
    if(!before.isFile()||!identityEqual(physical,fileIdentity(before)))throw rejected();
    const hash=createHash('sha256'),chunk=Buffer.allocUnsafe(1024*1024);
    for(let count:number;(count=readSync(fd,chunk,0,chunk.length,null))>0;)hash.update(chunk.subarray(0,count));
    if(!identityEqual(physical,fileIdentity(fstatSync(fd,{bigint:true})))||!identityEqual(physical,executableIdentity(executable)))throw rejected();
    return {executablePath:executable.path,version:executable.version,executableDigest:hash.digest('hex'),executableIdentity:Object.freeze(physical)};
  }catch{throw rejected();}finally{if(fd!==undefined)closeSync(fd);}
}

export function observeManagedNativeLaunch(source:ManagedLaunchSource):ManagedLaunchObservation{
  try{
    if(typeof source.model!=='string'||!source.model.trim())throw rejected();
    const executable=observeManagedExecutable(source.executable);
    const cwd=directory(source.cwd),stateRoot=directory(source.stateRoot);
    const codexAuthor=observeCodexAuthor(source,stateRoot,executable.executableDigest);
    return Object.freeze({driverId:source.driverId,profileId:source.profileId,model:source.model,
      effort:source.managedEffort??null,tier:source.tier,...executable,
      cwd:Object.freeze(cwd),stateRoot:Object.freeze(stateRoot),configurationDigest:configuration(source,cwd,stateRoot),
      environmentDigest:digest(stable(source.env)),nativeOptionsDigest:managedNativeOptionsDigest(source),
      profileRuntimeFingerprint:profileRuntimeFingerprint(source,stateRoot,executable.executableDigest),...(codexAuthor?{codexAuthor}:{})});
  }catch{throw rejected();}
}

export function sameNativeGitAuthorPermit(expected:Readonly<NativeGitAuthorPermit>,actual:Readonly<NativeGitAuthorPermit>|undefined){
  return identityEqual(expected,actual);
}
export function assertManagedCapabilityMatches(capability:ManagedContextCapability,observation:ManagedLaunchObservation){
  if(capability.driverId!==observation.driverId||capability.version!==observation.version||
    capability.executableDigest!==observation.executableDigest||capability.configurationDigest!==observation.configurationDigest)throw rejected();
}
export function assertManagedExecutableCurrent(observation:Pick<ManagedLaunchObservation,'executablePath'|'executableIdentity'|'version'>){
  const executable={path:observation.executablePath,version:observation.version};
  try{if(!identityEqual(executableIdentity(executable),observation.executableIdentity))throw rejected();}
  catch{throw rejected();}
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
    ...(options.codexSubscriptionBinding?{codexSubscriptionBinding:options.codexSubscriptionBinding}:{}),
    ...(options.managedResumeTurnId ? { managedResumeTurnId: options.managedResumeTurnId } : {}),
    ...(options.nativeGitAuthor?{nativeGitAuthor:options.nativeGitAuthor}:{})}));
  return Object.freeze({target,...run,effectiveConfigurationDigest,environmentUnchanged:target.environmentDigest===digest(stable(options.env))});
}
