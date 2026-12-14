import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,realpathSync,readFileSync} from 'node:fs';
import {join,dirname,basename} from 'node:path';
import {z} from 'zod';
import type {AgentService} from '../ai/agent-service';
import type {AgentStore} from '../agent/agent-store';
import type {AgentRunService} from '../agent/agent-run-service';
import type {ResourceStore} from '../applications/resource-store';
import type {ProcessIdentityReader} from '../applications/process-identity';
import {readApplicationRunPlan} from '../applications/run-plan';
import {RuntimeRegistry} from '../applications/runtime-registry';
import {canonicalJson,digest} from '../applications/manifest';
import {storedCapabilitySessionSnapshotSchema} from '@shared/application-session-v3';
import {botNativeProfileTargetSchema,botNativeProfileProbeSchema,type BotNativeProfileTarget} from '@shared/bot-native-profile';
import {managedContextCapabilitySchema,type ManagedContextSpec,type ManagedContextCapability,type ManagedContextIdentity} from '../agent/managed-context';
import {managedNativeOptionsDigest,sameNativeGitAuthorPermit,type ManagedLaunchObservation,type ManagedEffectiveLaunchObservation} from '../agent/managed-launch';
import type {DriverOpenOptions,DriverExecutable,NativeGitAuthorPermit} from '../agent/driver';
import {codexManagedWriterPolicy} from '../agent/codex-managed-writer-policy';
import {codexSubscriptionBindingVersion,codexSubscriptionTargetSubject} from '../agent/codex-subscription-binding';
import {codexHostOnlyBridgeConfig,codexHostOnlyBridgeEnvironment} from '../agent/codex-managed-mcp-catalog';
import {observeBotProfile,type CurrentSubscriptionBinding} from './native-qualification';
import {botCanonicalDigest} from './content-store';
import {groupHostToolNames,type BotGroupNativeAuthority,type GroupTarget} from './group-conversation';
import {originalM14TurnTerminal} from './m14-budget-authority';
import {probeClaudeHostOnly,probeCodexHostOnly,NativeProbeUnknownError,nativeProbeEvidenceSchema,codexNativeProbeEvidenceSchema,safeNativeProbeFailureDetail,type CodexNativeProbeEvidence,type NativeProbeResolver} from './native-profile-probe';
import {nativeAuthorFileEvidenceSchema,probeCodexAuthorFiles} from './native-author-profile-probe';

const hash=z.string().regex(/^[a-f0-9]{64}$/);
const rowSchema=z.object({request_id:z.string().uuid(),profile_id:z.string(),model:z.string(),effort:z.string(),profile_digest:hash,host_contract:hash,
  state:z.enum(['running','verified','failed','unknown']),stage:z.string(),evidence_json:z.string().nullable(),evidence_digest:hash.nullable(),created_at:z.number(),updated_at:z.number(),invalidated_at:z.number().nullable(),invalidation_reason:z.string().nullable()});
type Row=z.infer<typeof rowSchema>;
type QualificationReceipt={id:string;digest:string};
export type NativeHostOnlyScope={model:BotNativeProfileTarget;root:string;device:string;inode:string};
const physicalScope=(target:NativeHostOnlyScope,privateDirectory=true)=>{
  try{const root=realpathSync(target.root),st=lstatSync(root,{bigint:true});return root===target.root&&st.isDirectory()&&!st.isSymbolicLink()&&String(st.dev)===target.device&&String(st.ino)===target.inode&&(!privateDirectory||!(Number(st.mode)&0o077));}catch{return false;}
};
const matchesScope=(target:NativeHostOnlyScope,observation:ManagedLaunchObservation)=>observation.profileId===target.model.profileId&&
  observation.model===target.model.model&&observation.effort===target.model.effort&&observation.tier==='ask'&&
  observation.cwd.path===target.root&&observation.cwd.device===target.device&&observation.cwd.inode===target.inode;
const stageText=(s:string)=>s.slice(0,240);
const profileKey=(m:BotNativeProfileTarget)=>m.effort??'';
const unsupportedReason='此入口验证 API Claude 或已核 Codex 订阅的宿主专用能力。项目执行、方法和原生工具权限需要单独核验';
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
export type NativeProfileProbeStatus={state:'unavailable'|'unverified'|'running'|'verified'|'failed'|'unknown';detail:string;requestId:string|null;updatedAt:number|null;proofDigest:string|null};

/** A profile qualification is obtained only by the host-run live probe. The
 * renderer supplies the already configured target and an idempotency key;
 * there is no API for providing a receipt, flags, an environment or a proof.
 * This narrow qualification is NOT a Work ACL or a native Skill grant. */
export class NativeProfileQualificationService{
  private active=new Map<string,{controller:AbortController;done:Promise<void>}>();
  private rechecks=new Map<string,{target:BotNativeProfileTarget;done:Promise<void>}>();
  private closed=false;
  private get db(){return this.d.store.sqlite;}
  constructor(private readonly d:{store:AgentStore;runs:Pick<AgentRunService,'active'|'closingForTask'|'nativeBusy'|'runForTask'>;agents:Pick<AgentService,'configs'|'providers'|'tools'>;resolve:NativeProbeResolver;probeRoot:string;groupRoot:string;resources?:ResourceStore;hostContract:string;now?:()=>number;subscriptionBinding?:CurrentSubscriptionBinding;
    subscriptionRefreshDue?:(target:BotNativeProfileTarget)=>boolean;
    verifyCodexBridge?:(runId:string,serverName:string,args:readonly string[])=>boolean;authorProcesses?:ProcessIdentityReader}){
    hash.parse(d.hostContract);
    this.db.prepare("UPDATE bot_native_profile_probes SET state='unknown',stage='原主进程中断，原生结果待核；不会自动重发',updated_at=? WHERE state='running'").run(this.now());
  }
  private now(){return this.d.now?.()??Date.now();}
  private codexCandidate(target:BotNativeProfileTarget){
    const profile=this.d.agents.configs().find(p=>p.id===target.profileId);
    if(!this.d.resources||profile?.source!=='login'||profile.kind!=='codex'||!profile.available||profile.loggedOut)return null;
    const tool=this.d.agents.tools().find(t=>t.id===profile.toolId);
    if(!tool?.installed||tool.kind!=='codex'||tool.version!==codexSubscriptionBindingVersion||
      tool.login!=='subscription'||target.model==='default')return null;
    const executable=tool.customPath??tool.executable;
    if(!executable)return null;
    // This only reserves the original request while the live directory and
    // account are bound. It cannot be looked up as a verified subject.
    return botCanonicalDigest({pendingCodexSubscription:target,toolId:tool.id,version:tool.version,executable});
  }
  private configured(target:BotNativeProfileTarget){
    const p=this.d.agents.configs().find(p=>p.id===target.profileId);
    const observed=observeBotProfile(this.d.agents,target,this.d.subscriptionBinding);
    if(p?.source==='login'&&p.kind==='codex'){
      if(this.codexCandidate(target))return observed.ready?{...observed,driverId:'codex-app-server' as const}:observed;
      const tool=this.d.agents.tools().find(t=>t.id===p.toolId);
      const reason=tool?.installed&&tool.login==='subscription'&&tool.version!==codexSubscriptionBindingVersion
        ?'当前 Codex 订阅资格需要已核验版本 '+codexSubscriptionBindingVersion
        :observed.ready?unsupportedReason:observed.reason;
      return {ready:false as const,reason,digest:observed.digest};
    }
    if(!observed.ready)return observed;
    if(p?.source==='provider'&&p.kind==='claude'&&this.d.resources)return {...observed,driverId:'claude-sdk' as const};
    return {ready:false as const,reason:unsupportedReason,digest:observed.digest};
  }
  private find(requestId:string){return rowSchema.optional().parse(this.db.prepare('SELECT * FROM bot_native_profile_probes WHERE request_id=?').get(requestId));}
  private unresolved(profileId:string){return rowSchema.optional().parse(this.db.prepare("SELECT * FROM bot_native_profile_probes WHERE profile_id=? AND state='unknown' ORDER BY created_at DESC,rowid DESC LIMIT 1").get(profileId));}
  private running(profileId:string){return rowSchema.optional().parse(this.db.prepare("SELECT * FROM bot_native_profile_probes WHERE profile_id=? AND state='running' LIMIT 1").get(profileId));}
  private latest(target:BotNativeProfileTarget,profileDigest:string,contract=this.d.hostContract){return rowSchema.optional().parse(this.db.prepare('SELECT * FROM bot_native_profile_probes WHERE profile_id=? AND model=? AND effort=? AND profile_digest=? AND host_contract=? ORDER BY created_at DESC,rowid DESC LIMIT 1').get(target.profileId,target.model,profileKey(target),profileDigest,contract));}
  private readProof(row:Row,target:BotNativeProfileTarget,hostContract=this.d.hostContract){
    if(row.state!=='verified'||!row.evidence_json||!row.evidence_digest)return null;
    try{const raw=JSON.parse(row.evidence_json),e=raw.driverId==='codex-app-server'?codexNativeProbeEvidenceSchema.parse(raw):nativeProbeEvidenceSchema.parse(raw);
      if(botCanonicalDigest(e)!==row.evidence_digest||e.profileId!==target.profileId||e.model!==target.model||e.effort!==target.effort||row.host_contract!==hostContract)return null;
      if(e.driverId==='codex-app-server'&&(e.profileDigest!==row.profile_digest||e.version!==codexSubscriptionBindingVersion))return null;
      return e;
    }catch{return null;}
  }
  private verified(target:BotNativeProfileTarget){
    if(this.closed||this.active.has(target.profileId)||this.unresolved(target.profileId))return null;
    const p=this.configured(target);if(!p.ready)return null;
    const row=this.latest(target,p.digest);if(!row||row.invalidated_at!==null)return null;const evidence=this.readProof(row,target);
    return evidence?.driverId===p.driverId?{row,evidence}:null;
  }
  private get authorContract(){return sha('native-author-files-v1:'+this.d.hostContract);}
  private readAuthorProof(row:Row,target:BotNativeProfileTarget,authorContract=this.authorContract){
    if(row.host_contract!==authorContract||row.state!=='verified'||row.invalidated_at!==null||!row.evidence_json)return null;
    let raw:unknown;
    try{raw=JSON.parse(row.evidence_json);}catch{return null;}
    const parsed=nativeAuthorFileEvidenceSchema.safeParse(raw);
    if(!parsed.success)return null;
    const result=parsed.data;
    return result.profileId===target.profileId&&result.model===target.model&&result.effort===target.effort&&
      result.profileDigest===row.profile_digest&&botCanonicalDigest(result)===row.evidence_digest?result:null;
  }
  private authorView(row:Row,target:BotNativeProfileTarget):NativeProfileProbeStatus{
    const valid=!!this.readAuthorProof(row,target);
    const state=row.state==='verified'&&!valid?'unknown':row.state;
    return {state,requestId:row.request_id,updatedAt:row.updated_at,proofDigest:valid?row.evidence_digest:null,
      detail:state==='verified'?'实际 Codex 文件写入、拒绝及独立执行器排空已核；正式 Work 写权限仍按原任务核对':
        state==='unknown'?'原作者验证结果待核；保留原请求键':row.stage};
  }
  async authorStatus(raw:unknown):Promise<NativeProfileProbeStatus>{
    const target=botNativeProfileTargetSchema.parse(raw);
    const response=(state:NativeProfileProbeStatus['state'],detail:string):NativeProfileProbeStatus=>({state,detail,requestId:null,updatedAt:null,proofDigest:null});
    if(!this.d.authorProcesses||!this.codexCandidate(target))return response('unavailable','需要当前主机支持的独立 Codex 订阅');
    const outstanding=this.unresolved(target.profileId)??this.running(target.profileId);
    if(outstanding)return outstanding.host_contract===this.authorContract&&outstanding.model===target.model&&outstanding.effort===profileKey(target)
      ?this.authorView(outstanding,target):response('unavailable','同一 Profile 有待核的原生验证');
    await this.refreshOriginalSubscription(target);
    const reader=this.verified(target);
    if(reader?.evidence.driverId!=='codex-app-server')return response('unavailable','请先完成本配置的原生角色与上下文资格验证');
    const row=this.latest(target,reader.row.profile_digest,this.authorContract);
    return row?this.authorView(row,target):response('unverified','当前订阅尚未验证受限作者文件动作');
  }
  authorReceipt(raw:unknown):NativeProfileProbeStatus|null{
    const {target,requestId}=botNativeProfileProbeSchema.parse(raw),row=this.find(requestId);
    if(!row)return null;
    if(row.host_contract!==this.authorContract||row.profile_id!==target.profileId||row.model!==target.model||row.effort!==profileKey(target))
      throw Error('原作者验证请求键不属于当前目标');
    return this.authorView(row,target);
  }
  authorFileProof(target:BotNativeProfileTarget){
    if(!this.d.authorProcesses)return null;
    const reader=this.verified(target);
    if(reader?.evidence.driverId!=='codex-app-server')return null;
    const row=this.latest(target,reader.row.profile_digest,this.authorContract),evidence=row&&this.readAuthorProof(row,target);
    return row&&evidence?.executableDigest===reader.evidence.executableDigest?{id:row.request_id,digest:row.evidence_digest!,evidence}:null;
  }
  canRenewAuthorFileProof(target:BotNativeProfileTarget,frozenReader:QualificationReceipt,frozenAuthor:QualificationReceipt){
    const reader=this.verified(target),author=this.authorFileProof(target);
    if(reader?.evidence.driverId!=='codex-app-server'||!author)return false;
    const originalReader=this.find(frozenReader.id),originalAuthor=this.find(frozenAuthor.id);
    if(!originalReader||!originalAuthor||originalReader.host_contract===this.d.hostContract||
      originalReader.invalidated_at!==null||originalReader.evidence_digest!==frozenReader.digest||originalAuthor.evidence_digest!==frozenAuthor.digest||
      originalReader.profile_id!==target.profileId||originalAuthor.profile_id!==target.profileId||
      originalReader.model!==target.model||originalAuthor.model!==target.model||
      originalReader.effort!==profileKey(target)||originalAuthor.effort!==profileKey(target)||
      originalReader.profile_digest!==reader.row.profile_digest||originalAuthor.profile_digest!==reader.row.profile_digest)return false;

    // Build-specific receipts can change when the same subscription and
    // native runtime requalify. The frozen pair must still prove the original
    // identity. The historical receipt alone can never authorize issuance.
    const priorReader=this.readProof(originalReader,target,originalReader.host_contract);
    const priorAuthor=this.readAuthorProof(originalAuthor,target,sha('native-author-files-v1:'+originalReader.host_contract));
    return priorReader?.driverId==='codex-app-server'&&!!priorAuthor&&
      priorReader.profileRuntimeFingerprint===reader.evidence.profileRuntimeFingerprint&&
      priorReader.executableDigest===reader.evidence.executableDigest&&priorReader.version===reader.evidence.version&&
      priorAuthor.executableDigest===author.evidence.executableDigest&&priorAuthor.version===author.evidence.version;
  }
  startAuthor(raw:unknown):NativeProfileProbeStatus{
    const {target,requestId}=botNativeProfileProbeSchema.parse(raw),old=this.authorReceipt(raw);
    if(old)return old;
    const processes=this.d.authorProcesses,reader=this.verified(target);
    if(this.closed||!processes||reader?.evidence.driverId!=='codex-app-server')throw Error('原订阅的角色及上下文资格尚未核对');
    const row=this.db.transaction(()=>{
      const prior=this.latest(target,reader.row.profile_digest,this.authorContract);
      if(prior){
        const state=this.authorView(prior,target).state;
        if(state==='verified')return prior;
        if(state==='unknown')throw Error('原作者验证结果待核，保留原请求键');
      }
      this.assertIdle(target.profileId);
      this.assertNoManagedOwner(target.profileId);
      const now=this.now();
      this.db.prepare("INSERT INTO bot_native_profile_probes(request_id,profile_id,model,effort,profile_digest,host_contract,state,stage,created_at,updated_at) VALUES(?,?,?,?,?,?,'running','准备独立作者文件夹具',?,?)")
        .run(requestId,target.profileId,target.model,profileKey(target),reader.row.profile_digest,this.authorContract,now,now);
      return this.find(requestId)!;
    }).immediate();
    if(row.request_id!==requestId)return this.authorView(row,target);
    const controller=new AbortController(),done=(async()=>{
      try{
        const evidence=nativeAuthorFileEvidenceSchema.parse(await probeCodexAuthorFiles({model:target,root:this.d.probeRoot,resolve:this.d.resolve,processes,profileDigest:reader.row.profile_digest,
          executableDigest:reader.evidence.executableDigest,signal:controller.signal,onStage:stage=>this.db.prepare("UPDATE bot_native_profile_probes SET stage=?,updated_at=? WHERE request_id=? AND state='running'").run(stageText(stage),this.now(),requestId)}));
        const current=this.configured(target),source=this.find(reader.row.request_id);
        if(!current.ready||current.digest!==evidence.profileDigest||evidence.profileId!==target.profileId||evidence.model!==target.model||
          evidence.effort!==target.effort||evidence.executableDigest!==reader.evidence.executableDigest||!source||
          source.invalidated_at!==null||source.evidence_digest!==reader.row.evidence_digest)
          throw Error('原作者验证期间订阅或角色资格已变化');
        controller.signal.throwIfAborted();
        this.db.prepare("UPDATE bot_native_profile_probes SET state='verified',stage='真实作者文件回执已核',evidence_json=?,evidence_digest=?,updated_at=? WHERE request_id=? AND state='running'")
          .run(JSON.stringify(evidence),botCanonicalDigest(evidence),this.now(),requestId);
      }catch(error){
        const unknown=controller.signal.aborted||error instanceof NativeProbeUnknownError,original=this.find(requestId);
        if(original?.state==='running')this.db.prepare("UPDATE bot_native_profile_probes SET state=?,stage=?,updated_at=? WHERE request_id=? AND state='running'")
          .run(unknown?'unknown':'failed',stageText((unknown?'验证已中断，原请求待核：':'真实验证未通过：')+original.stage),this.now(),requestId);
      }finally{this.active.delete(target.profileId);}
    })();
    this.active.set(target.profileId,{controller,done});
    return this.authorView(row,target);
  }
  private view(row:Row,target:BotNativeProfileTarget):NativeProfileProbeStatus{
    if(row.invalidated_at!==null)return {state:'unverified',detail:row.invalidation_reason??'原运行配置已变化，需重新验证',requestId:row.request_id,updatedAt:row.updated_at,proofDigest:null};
    if(row.state==='verified'&&!this.readProof(row,target))return {state:'unknown',detail:'原资格回执字节或身份不可核；不发行受管请求',requestId:row.request_id,updatedAt:row.updated_at,proofDigest:null};
    return {state:row.state,detail:row.state==='verified'?'真实原生角色/自然及手动压缩/当前读取/冻结恢复已核；仅允许已核宿主专用作用域，项目执行权限另核':row.stage,requestId:row.request_id,updatedAt:row.updated_at,proofDigest:row.state==='verified'?row.evidence_digest:null};
  }
  status(raw:unknown):NativeProfileProbeStatus{
    const target=botNativeProfileTargetSchema.parse(raw),unknown=this.unresolved(target.profileId);
    if(unknown)return unknown.model===target.model&&unknown.effort===profileKey(target)?this.view(unknown,target):
      {state:'unknown',detail:'同一原 Profile 仍有原生资格请求结果未知；修改目标或账号不会授权重复发行',requestId:null,updatedAt:unknown.updated_at,proofDigest:null};
    const running=this.running(target.profileId);
    if(running)return running.model===target.model&&running.effort===profileKey(target)?this.view(running,target):
      {state:'running',detail:'同一 Profile 正在验证其他配置，请等待原请求结束',requestId:null,updatedAt:running.updated_at,proofDigest:null};
    const p=this.configured(target);
    const pending=this.codexCandidate(target);
    if(!p.ready&&!pending)return {state:'unavailable',detail:p.reason,requestId:null,updatedAt:null,proofDigest:null};
    const row=(p.ready?this.latest(target,p.digest):null)??(pending?this.latest(target,pending):null);
    return row?this.view(row,target):{state:'unverified',detail:pending&&!p.ready?'先核对真实 Codex 订阅账号及所选模型档位，再运行私有合成资格验证':'当前 Profile、模型、档位和应用版本尚未完成真实宿主专用资格验证',requestId:null,updatedAt:null,proofDigest:null};
  }
  async statusForRenderer(raw:unknown):Promise<NativeProfileProbeStatus>{
    const target=botNativeProfileTargetSchema.parse(raw);
    await this.refreshOriginalSubscription(target);
    return this.status(target);
  }
  refreshOriginalSubscription(target:BotNativeProfileTarget):Promise<void>|undefined{
    if(this.closed||!this.codexCandidate(target)||this.unresolved(target.profileId)||this.running(target.profileId))return;
    if(this.configured(target).ready&&!this.d.subscriptionRefreshDue?.(target))return;
    const running=this.rechecks.get(target.profileId);
    if(running){
      if(running.target.model===target.model&&running.target.effort===target.effort)return running.done;
      return running.done.then(()=>this.refreshOriginalSubscription(target));
    }
    const row=rowSchema.optional().parse(this.db.prepare(`SELECT * FROM bot_native_profile_probes
      WHERE profile_id=? AND model=? AND effort=? AND host_contract=? AND state='verified' AND invalidated_at IS NULL
      ORDER BY created_at DESC,rowid DESC LIMIT 1`).get(target.profileId,target.model,profileKey(target),this.d.hostContract));
    const evidence=row&&this.readProof(row,target);
    if(evidence?.driverId!=='codex-app-server')return;

    // Renew the live identity from the private qualification directory. The
    // native resolver checks the original fingerprint before publishing it.
    const done=this.recheckCodexIdentity(target,evidence).finally(()=>{this.rechecks.delete(target.profileId);});
    this.rechecks.set(target.profileId,{target,done});
    return done;
  }
  private async recheckCodexIdentity(target:BotNativeProfileTarget,evidence:CodexNativeProbeEvidence){
    try{
      const cwd=realpathSync(this.d.probeRoot),directory=lstatSync(this.d.probeRoot);
      if(cwd!==this.d.probeRoot||!directory.isDirectory()||directory.isSymbolicLink()||(directory.mode&0o077)||
        (process.getuid&&directory.uid!==process.getuid()))return;
      await this.d.resolve({profileId:target.profileId,model:target.model,effort:target.effort,cwd,runId:randomUUID(),originalQualification:{
        profileDigest:evidence.profileDigest,version:evidence.version,executableDigest:evidence.executableDigest,
        profileRuntimeFingerprint:evidence.profileRuntimeFingerprint,
      }});
    }catch{/* Current identity is unverified. Keep the original receipt and require explicit qualification. */}
  }
  receipt(raw:unknown):NativeProfileProbeStatus|null{
    const {target,requestId}=botNativeProfileProbeSchema.parse(raw),row=this.find(requestId);
    if(!row)return null;if(row.profile_id!==target.profileId||row.model!==target.model||row.effort!==profileKey(target))throw Error('原资格请求键不属于当前目标');return this.view(row,target);
  }
  private assertIdle(profileId:string){
    if(this.active.has(profileId)||this.running(profileId)||this.rechecks.has(profileId)||this.unresolved(profileId))
      throw Error('同一 Profile 已有原生资格验证，请等待原请求');
  }
  private assertNoManagedOwner(profileId:string){
    if(this.db.prepare(`SELECT 1 FROM capability_runs r JOIN agent_tasks a ON a.task_id=r.task_id
      WHERE r.ended_at IS NULL AND json_extract(a.selection_json,'$.profileId')=? AND (EXISTS(SELECT 1 FROM bot_group_conversations g WHERE g.task_id=r.task_id) OR EXISTS(SELECT 1 FROM bot_work_actor_bindings b WHERE b.task_id=r.task_id))`).get(profileId))
      throw Error('原 Profile 尚有活动受管会话，请先结束原运行');
  }
  start(raw:unknown):NativeProfileProbeStatus{
    const {target,requestId}=botNativeProfileProbeSchema.parse(raw);
    const old=this.receipt({target,requestId});if(old)return old;
    if(this.unresolved(target.profileId))throw Error('同一原 Profile 资格验证结果未知，不能换配置、档位或请求键重发');
    if(this.closed)throw Error('原生资格服务已关闭');
    const p=this.configured(target),pending=this.codexCandidate(target);
    if(!p.ready&&!pending)throw Error(p.reason);
    const driverId=p.ready?p.driverId:'codex-app-server';
    const initialDigest=p.ready?p.digest:pending!;
    const row=this.db.transaction(()=>{
      this.assertIdle(target.profileId);
      const latest=this.latest(target,initialDigest);
      if(latest){
        const status=this.view(latest,target).state;
        if(status==='unknown')throw Error('原资格验证结果未知，保留原请求，不自动重发');
        if(status==='verified')return latest;
      }
      this.assertNoManagedOwner(target.profileId);
      const now=this.now();this.db.prepare("INSERT INTO bot_native_profile_probes(request_id,profile_id,model,effort,profile_digest,host_contract,state,stage,created_at,updated_at) VALUES(?,?,?,?,?,?,'running','准备私有合成资料',?,?)").run(requestId,target.profileId,target.model,profileKey(target),initialDigest,this.d.hostContract,now,now);
      return this.find(requestId)!;
    }).immediate();
    if(row.request_id!==requestId)return this.view(row,target);
    const controller=new AbortController();const updateStage=(stage:string)=>this.db.prepare("UPDATE bot_native_profile_probes SET stage=?,updated_at=? WHERE request_id=? AND state='running'").run(stageText(stage),this.now(),requestId);
    const done=(async()=>{
      try{
        const probe=driverId==='codex-app-server'?probeCodexHostOnly:probeClaudeHostOnly;
        const e=await probe({model:target,root:this.d.probeRoot,resolve:this.d.resolve,signal:controller.signal,onStage:updateStage});
        const current=this.configured(target);
        if(!current.ready||current.driverId!==driverId||e.driverId!==driverId||(p.ready&&current.digest!==p.digest)||
          (e.driverId==='codex-app-server'&&(current.digest!==e.profileDigest||this.codexCandidate(target)!==pending))||
          controller.signal.aborted)throw Error('原验证期间配置已变化');
        this.db.prepare("UPDATE bot_native_profile_probes SET state='verified',stage='真实原生回执已核',profile_digest=?,evidence_json=?,evidence_digest=?,updated_at=? WHERE request_id=? AND state='running'").run(current.digest,JSON.stringify(e),botCanonicalDigest(e),this.now(),requestId);
      }catch(error){
        const unknown=controller.signal.aborted||error instanceof NativeProbeUnknownError;
        // Only host-observed numeric transport outcome and fixed safe
        // classification may accompany failure; no raw supplier diagnostics.
        // Unknown operation keeps
        // its original key; a known probe failure can be explicitly redone.
        const detail=unknown?'':safeNativeProbeFailureDetail(error);
        const original=this.find(requestId);if(original?.state==='running')this.db.prepare("UPDATE bot_native_profile_probes SET state=?,stage=?,updated_at=? WHERE request_id=? AND state='running'").run(unknown?'unknown':'failed',stageText((unknown?'验证已中断，原请求待核：':'真实验证未通过：')+original.stage+(detail?' · '+detail:'')),this.now(),requestId);
      }finally{this.active.delete(target.profileId);}
    })();this.active.set(target.profileId,{controller,done});
    return this.view(row,target);
  }
  async close(){this.closed=true;for(const run of this.active.values())run.controller.abort();await Promise.allSettled([...this.active.values(),...this.rechecks.values()].map(r=>r.done));}
  private root(target:GroupTarget){
    try{const root=realpathSync(target.root),st=lstatSync(root,{bigint:true});return root===target.root&&dirname(root)===realpathSync(this.d.groupRoot)&&st.isDirectory()&&!st.isSymbolicLink()&&String(st.dev)===target.device&&String(st.ino)===target.inode&&!(Number(st.mode)&0o077)&&z.string().uuid().safeParse(basename(root)).success;}catch{return false;}
  }
  // Main-only receipt for the exact configured runtime. Scope-specific
  // authority is separate and must be established by the calling subsystem.
  profileProof(model:BotNativeProfileTarget){
    const proof=this.verified(model);
    return proof?{id:proof.row.request_id,digest:proof.row.evidence_digest!,driverId:proof.evidence.driverId,tier:'ask' as const,profileDigest:proof.row.profile_digest,runtimeFingerprint:proof.evidence.profileRuntimeFingerprint,executableDigest:proof.evidence.executableDigest,version:proof.evidence.version}:null;
  }
  capabilityForHostOnly(target:NativeHostOnlyScope,spec:ManagedContextSpec,observation:ManagedLaunchObservation):ManagedContextCapability|null{
    const proof=this.verified(target.model);if(!proof||!physicalScope(target))return null;
    const e=proof.evidence;
    if(observation.codexAuthor||(e.driverId==='codex-app-server'&&!this.d.verifyCodexBridge)||observation.driverId!==e.driverId||!matchesScope(target,observation))return null;
    if(observation.profileRuntimeFingerprint!==e.profileRuntimeFingerprint||observation.executableDigest!==e.executableDigest||observation.version!==e.version){
      this.db.prepare("UPDATE bot_native_profile_probes SET invalidated_at=?,invalidation_reason='实际运行内核、环境或 Profile 物理身份已变化，重新验证后才允许发行',updated_at=? WHERE request_id=? AND invalidated_at IS NULL").run(this.now(),this.now(),proof.row.request_id);return null;
    }
    return this.transportCapability(proof,spec,observation.configurationDigest);
  }
  private transportCapability(proof:NonNullable<ReturnType<NativeProfileQualificationService['verified']>>,
      spec:ManagedContextSpec,configurationDigest:string){
    const e=proof.evidence;
    const staticTransport=e.driverId==='claude-sdk'?e.turns.map(t=>t.guard):{profile:e.profileDigest,turns:e.turns};
    return managedContextCapabilitySchema.parse({proofId:proof.row.request_id,proofDigest:proof.row.evidence_digest,driverId:e.driverId,executableDigest:e.executableDigest,version:e.version,configurationDigest,
      channel:e.driverId==='codex-app-server'?'developer-instructions':'system-preset-append',continuity:'native-persistent',staticProof:botCanonicalDigest({actual:e.payloadDigest,guards:staticTransport,targetRole:spec.payloadDigest}),manualCompressionProof:botCanonicalDigest(e.manual),automaticCompressionProof:botCanonicalDigest(e.automatic),
      currentReadProof:botCanonicalDigest(e.readReceipts),effectBoundaryProof:botCanonicalDigest({actual:e.submissions,postEventReads:e.postEventReads,effectBeforeCurrentDenied:e.effectBeforeCurrentDenied}),frozenRestoreProof:botCanonicalDigest({session:e.nativeSessionId,restored:e.submissions.filter(s=>s.generation===2),originalExits:e.originalExits}),notification:{kind:'verified',evidence:botCanonicalDigest([e.automatic,e.manual])}});
  }
  /** This verifies the profile side of the launch. The caller still owns
   * the frozen Work, Git preparation, current claim and per-action grant. */
  capabilityForGitAuthor(target:NativeHostOnlyScope,spec:ManagedContextSpec,observation:ManagedLaunchObservation,
      permit:Readonly<NativeGitAuthorPermit>):ManagedContextCapability|null{
    const proof=this.verified(target.model),author=this.authorFileProof(target.model),binding=observation.codexAuthor;
    if(proof?.evidence.driverId!=='codex-app-server'||!author||!binding||!permit.codex||!this.d.verifyCodexBridge||
      !physicalScope(target,false)||!matchesScope(target,observation)||observation.driverId!==proof.evidence.driverId||
      observation.executableDigest!==author.evidence.executableDigest||observation.version!==author.evidence.version||
      binding.profileDigest!==proof.row.profile_digest||binding.configuration!==permit.codex.configSha256||
      binding.readerRuntimeFingerprint!==proof.evidence.profileRuntimeFingerprint)return null;
    const transport=this.transportCapability(proof,spec,observation.configurationDigest);
    return managedContextCapabilitySchema.parse({...transport,proofId:author.id,
      proofDigest:botCanonicalDigest({transport:transport.proofDigest,author:author.digest,permit}),
      effectBoundaryProof:botCanonicalDigest({transport:transport.effectBoundaryProof,files:author.digest,permit})});
  }
  private makeCapability(target:GroupTarget,spec:ManagedContextSpec,observation:ManagedLaunchObservation){
    return this.root(target)?this.capabilityForHostOnly(target,spec,observation):null;
  }
  currentHostOnlyRun(target:NativeHostOnlyScope,spec:ManagedContextSpec,taskId:string,runId:string){
    return this.currentScopedRun(target,spec,taskId,runId);
  }
  currentGitAuthorRun(target:NativeHostOnlyScope,spec:ManagedContextSpec,taskId:string,runId:string,permit:Readonly<NativeGitAuthorPermit>){
    return this.currentScopedRun(target,spec,taskId,runId,permit);
  }
  private currentScopedRun(target:NativeHostOnlyScope,spec:ManagedContextSpec,taskId:string,runId:string,permit?:Readonly<NativeGitAuthorPermit>){
    try{
      const run=this.d.runs.active(runId);
      if(!run||run.runId!==runId||run.taskId!==taskId||run.closing||(run.readOnly===true)===!!permit||!run.managedLaunch||!run.managedContext||run.managedContext.spec.payloadDigest!==spec.payloadDigest||
        (permit?!sameNativeGitAuthorPermit(permit,run.managedContext.nativeGitAuthor):!!run.managedContext.nativeGitAuthor))return null;
      const projection=run.managedEffectiveLaunch;
      // The native session may survive a reopen. Its private projection is
      // issued for one host run and generation only.
      if(!projection?.environmentUnchanged||projection.runId!==runId||projection.bindingId!==run.bindingId||projection.generation!==run.generation||
        (run.managedLaunch.driverId==='codex-app-server'&&!run.assertCurrent)||
        projection.target.configurationDigest!==run.managedLaunch.configurationDigest)return null;
      run.assertCurrent?.();const cap=permit?this.capabilityForGitAuthor(target,spec,run.managedLaunch,permit):this.capabilityForHostOnly(target,spec,run.managedLaunch);
      return cap&&botCanonicalDigest(cap)===botCanonicalDigest(run.managedContext.capability)?cap:null;
    }catch{return null;}
  }
  private current(target:GroupTarget,spec:ManagedContextSpec,i:ManagedContextIdentity){
    try{
      const run=this.d.runs.active(i.runId);if(!run||run.taskId!==i.taskId||run.bindingId!==i.bindingId||run.generation!==i.generation||run.turnId!==i.turnId||run.closing||!run.readOnly||!run.managedLaunch||!run.managedEffectiveLaunch||!run.managedContext||run.managedContext.spec.payloadDigest!==spec.payloadDigest)return null;
      return this.root(target)?this.currentHostOnlyRun(target,spec,i.taskId,i.runId):null;
    }catch{return null;}
  }
  verifyHostOnlyProjection(target:NativeHostOnlyScope,projectId:string,ownsTask:(taskId:string)=>boolean,tools:readonly string[],spec:ManagedContextSpec,cap:ManagedContextCapability,o:ManagedEffectiveLaunchObservation,options:Readonly<DriverOpenOptions>){
    return this.verifyScopedProjection(target,projectId,ownsTask,tools,spec,cap,o,options);
  }
  verifyGitAuthorProjection(target:NativeHostOnlyScope,projectId:string,ownsTask:(taskId:string)=>boolean,tools:readonly string[],spec:ManagedContextSpec,
      cap:ManagedContextCapability,o:ManagedEffectiveLaunchObservation,options:Readonly<DriverOpenOptions>,permit:Readonly<NativeGitAuthorPermit>){
    return this.verifyScopedProjection(target,projectId,ownsTask,tools,spec,cap,o,options,permit);
  }
  private verifyScopedProjection(target:NativeHostOnlyScope,projectId:string,ownsTask:(taskId:string)=>boolean,tools:readonly string[],spec:ManagedContextSpec,
      cap:ManagedContextCapability,o:ManagedEffectiveLaunchObservation,options:Readonly<DriverOpenOptions>,permit?:Readonly<NativeGitAuthorPermit>){
    try{
      if((permit?!sameNativeGitAuthorPermit(permit,options.nativeGitAuthor):!!options.nativeGitAuthor)||
        options.executable.path!==o.target.executablePath||options.executable.version!==o.target.version)return false;
      const fresh=permit?this.capabilityForGitAuthor(target,spec,o.target,permit):this.capabilityForHostOnly(target,spec,o.target);
      const resource=this.d.resources;if(!fresh||botCanonicalDigest(fresh)!==botCanonicalDigest(cap)||!resource||!o.environmentUnchanged||options.cwd!==target.root||options.tier!=='ask'||(options.readOnly===true)===!!permit||options.textOnly||options.model!==target.model.model||(options.managedEffort??null)!==target.model.effort||options.managedContext?.payloadDigest!==spec.payloadDigest||
        options.hostBusinessInstructions||options.hostBusinessCli||options.projectContextMcp||options.browserMcp||options.claudeMcp||options.codexCliPermissions!==permit?.codex?.profile||options.plugins?.length||options.skillRoots?.length||options.nativeSkillDiscovery||options.recoverGoals||options.resumedGoal||Object.keys(options.claudeSettings??{}).length||
        botCanonicalDigest(options.managedMcpTools)!==botCanonicalDigest(tools))return false;
      if(permit)codexManagedWriterPolicy(options);
      const actual=z.object({task_id:z.string(),binding_id:z.string(),generation:z.number(),snapshot_json:z.string(),content_hash:z.string()}).parse(this.db.prepare(`SELECT r.task_id,r.binding_id,r.generation,s.snapshot_json,s.content_hash FROM capability_runs r JOIN agent_capability_sessions s ON s.capability_session_id=r.capability_session_id WHERE r.run_id=? AND r.project_id=? AND r.pid IS NULL AND r.ended_at IS NULL`).get(o.runId,projectId));
      if(actual.binding_id!==o.bindingId||actual.generation!==o.generation||!ownsTask(actual.task_id))return false;
      const wrapper=z.object({kind:z.literal('business'),runId:z.string(),snapshot:storedCapabilitySessionSnapshotSchema}).parse(JSON.parse(actual.snapshot_json));
      if(sha(actual.snapshot_json)!==actual.content_hash||wrapper.runId!==o.runId)return false;
      const snapshot=wrapper.snapshot,plan=readApplicationRunPlan(resource,o.runId,JSON.parse((this.db.prepare('SELECT plan_json FROM capability_resource_operations WHERE operation_id=?').get('application-run-plan:'+o.runId) as {plan_json:string}).plan_json).planHash);
      if(plan.snapshotHash!==digest(canonicalJson(snapshot))||plan.applicationScope!=='host-only'||plan.projectId!==projectId||plan.taskId!==actual.task_id||plan.allowed.length||plan.applications.length||plan.skills.length||!plan.grades.mcp||plan.grades.cli||
        snapshot.taskId!==actual.task_id||snapshot.projectId!==projectId||snapshot.packages.length||snapshot.standardSkills.length||
        (snapshot.schema===3&&snapshot.externalPlugins?.length)||snapshot.mcp.length!==1||snapshot.native.cwd!==target.root||snapshot.native.stateRoot!==o.target.stateRoot.path)return false;
      const bridge=snapshot.mcp[0],servers=options.mcpServers??{},mcp=servers[bridge.serverName];if(bridge.kind!=='applications'||Object.keys(servers).length!==1||!mcp||mcp.command!==process.execPath||botCanonicalDigest(options.requiredMcpServers)!==botCanonicalDigest([bridge.serverName]))return false;
      new RuntimeRegistry(resource).verify(bridge.runtimeHash);
      if(cap.driverId==='codex-app-server'){
        const binding=options.codexSubscriptionBinding,proof=this.verified(target.model);
        const args=options.extraArgs??[];
        return snapshot.runner==='codex'&&!!binding&&!!proof&&binding.profileScopeDigest!==undefined&&codexSubscriptionTargetSubject(binding)===proof.row.profile_digest&&
          options.env.CODEX_HOME===o.target.stateRoot.path&&
          botCanonicalDigest(mcp.env)===botCanonicalDigest(codexHostOnlyBridgeEnvironment)&&
          args.at(-2)==='-c'&&args.at(-1)===codexHostOnlyBridgeConfig(bridge.serverName,mcp.command,mcp.args)&&
          managedNativeOptionsDigest({...options,extraArgs:args.slice(0,-2)})===o.target.nativeOptionsDigest&&
          this.d.verifyCodexBridge?.(o.runId,bridge.serverName,mcp.args)===true;
      }
      if(options.codexSubscriptionBinding||options.settingSources?.length!==0||options.extraArgs?.length||options.nativeProjectSkillRoots?.length||
        mcp.args.length!==3||mcp.args[1]!=='--bootstrap'||mcp.args[0]!==join(resource.root,'runtime',bridge.runtimeHash,'mcp-bridge.cjs')||mcp.env?.ELECTRON_RUN_AS_NODE!=='1')return false;
      const ticket=mcp.args[2],stat=lstatSync(ticket);if(!stat.isFile()||stat.isSymbolicLink()||(stat.mode&0o077))return false;
      const boot=z.object({runId:z.string(),bridgeId:z.string()}).parse(JSON.parse(readFileSync(ticket,'utf8')));
      return boot.runId===o.runId&&!!this.db.prepare("SELECT 1 FROM capability_run_processes WHERE process_id=? AND run_id=? AND kind='bridge' AND state IN ('reserved','armed') AND ended_at IS NULL").get(boot.bridgeId,o.runId);
    }catch{return false;}
  }
  private verifyEffective(target:GroupTarget,spec:ManagedContextSpec,cap:ManagedContextCapability,o:ManagedEffectiveLaunchObservation,options:Readonly<DriverOpenOptions>){
    if(!this.root(target))return false;
    return this.verifyHostOnlyProjection(target,target.projectId,taskId=>!!this.db.prepare('SELECT 1 FROM bot_group_conversations WHERE task_id=? AND project_id=? AND group_id=? AND team_id=? AND member_id=? AND member_revision_id=? AND root_path=? AND root_dev=? AND root_ino=?').get(taskId,target.projectId,target.groupId,target.teamId,target.memberId,target.revisionId,target.root,target.device,target.inode),groupHostToolNames,spec,cap,o,options);
  }
  readonly group:BotGroupNativeAuthority={
    available:()=>!this.closed&&!!this.d.resources,
    inspect:(target,_spec)=>{const proof=this.verified(target.model);return proof&&this.root(target)&&(proof.evidence.driverId==='claude-sdk'||this.d.verifyCodexBridge)?{ready:true,qualification:{driverId:proof.evidence.driverId,tier:'ask',proof:{id:proof.row.request_id,digest:proof.row.evidence_digest!}}}:{ready:false,reason:proof?.evidence.driverId==='codex-app-server'?'Codex 群运行仍需独立核对本次专用工具桥和作用域':this.status(target.model).detail};},
    capabilityForLaunch:(target,spec,executable:DriverExecutable,observation)=>executable.path===observation.executablePath&&executable.version===observation.version?this.makeCapability(target,spec,observation):null,
    verifyEffectiveLaunch:(...a)=>this.verifyEffective(...a),
    verifyIssue:(target,spec,runId)=>{const run=this.d.runs.active(runId);return !!run&&this.root(target)&&!!this.currentHostOnlyRun(target,spec,run.taskId,runId);},
    currentCapability:(target,spec,i)=>this.current(target,spec,i),
    authorize:(target,i,action)=>{if(action!=='read-current'&&action!=='read-input')return false;const run=this.d.runs.active(i.runId);return !!run?.managedContext&&!!this.current(target,run.managedContext.spec,i);},
    drainUnissued:(target,original)=>{
      try{
        const t=originalM14TurnTerminal(this.d.store,original.taskId,original.turnId);if(!t||t.receiptId!==original.receiptId||t.turn.run_id!==null||t.turn.native_turn_id!==null||t.turn.started_at!==null||!['failed','canceled'].includes(t.turn.status)||!this.root(target))return null;
        const owner=this.db.prepare("SELECT 1 FROM bot_group_question_admissions WHERE task_id=? AND turn_id=? AND member_id=? AND run_id IS NULL AND issued_at IS NULL AND state IN ('claimed','unknown')").get(original.taskId,original.turnId,target.memberId);
        if(!owner||this.d.runs.runForTask(original.taskId)||this.d.runs.closingForTask(original.taskId)||this.d.store.pendingRequests(original.taskId).length||this.db.prepare("SELECT 1 FROM agent_events WHERE task_id=? AND event_type IN ('bot.group.native.issue','turn.dispatching','turn.started') AND json_extract(payload,'$.turnId')=?").get(original.taskId,original.turnId))return null;
        if(this.db.prepare("SELECT 1 FROM capability_runs WHERE task_id=? AND (ended_at IS NULL OR state NOT IN ('failed','stopped'))").get(original.taskId)||this.db.prepare("SELECT 1 FROM capability_run_processes p JOIN capability_runs r ON r.run_id=p.run_id WHERE r.task_id=? AND p.state NOT IN ('canceled','exited')").get(original.taskId)||this.db.prepare("SELECT 1 FROM capability_run_activities a JOIN capability_runs r ON r.run_id=a.run_id WHERE r.task_id=? AND a.state='active'").get(original.taskId))return null;
        return {originalReceiptId:t.receiptId,digest:botCanonicalDigest({terminal:t.digest,task:original.taskId,hostIssueAbsent:true,ownerDrained:true}),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true};
      }catch{return null;}
    },
    drain:(target,original)=>{
      try{
        const t=originalM14TurnTerminal(this.d.store,original.taskId,original.turnId);if(!t||t.receiptId!==original.receiptId||t.turn.run_id!==original.runId||t.turn.status==='unknown'||!this.root(target))return null;
        const active=this.d.runs.active(original.runId),run=this.d.store.run(original.runId);if(!run||run.task_id!==original.taskId)return null;
        const owner=this.db.prepare("SELECT 1 FROM bot_group_question_admissions WHERE task_id=? AND turn_id=? AND member_id=? AND run_id=? AND state IN ('claimed','unknown')").get(original.taskId,original.turnId,target.memberId,original.runId);
        if(!owner||this.d.store.pendingRequests(original.taskId).length>0||this.d.runs.nativeBusy(original.runId)||this.db.prepare("SELECT 1 FROM capability_run_activities WHERE run_id=? AND state='active'").get(original.runId)||this.db.prepare("SELECT 1 FROM application_invocations WHERE run_id=? AND ended_at IS NULL").get(original.runId)||this.db.prepare('SELECT 1 FROM agent_delegations WHERE parent_task_id=? LIMIT 1').get(original.taskId))return null;
        const processes=this.db.prepare('SELECT kind,state FROM capability_run_processes WHERE run_id=?').all(original.runId) as {kind:string;state:string}[];
        if(active){if(active.closing||active.turnId||!active.readOnly||!active.managedContext||!active.managedEffectiveLaunch||processes.some(p=>!['cli','bridge'].includes(p.kind)||!['active','exited','canceled'].includes(p.state)))return null;}
        else if(!run.ended_at||!['stopped','failed'].includes(run.state)||processes.some(p=>!['exited','canceled'].includes(p.state)))return null;
        return {originalReceiptId:t.receiptId,digest:botCanonicalDigest({terminal:t.digest,run:run.run_id,activeIdle:!!active,processes}),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true};
      }catch{return null;}
    },
  };
}
