import {randomUUID,createHash} from 'node:crypto';
import {lstatSync,mkdirSync,mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {observeManagedNativeLaunch,type ManagedLaunchSource} from '../agent/managed-launch';
import {compileManagedContext} from '../agent/managed-context';
import type {ResourceStore} from '../applications/resource-store';
import type {AgentRunService} from '../agent/agent-run-service';
import type {AgentService} from '../ai/agent-service';
import {NativeProfileQualificationService} from './native-profile-qualification';
import {nativeProbeEvidenceSchema,NativeProbeUnknownError,NativeProbeKnownFailure,observedNativeProbeFailure,safeNativeProbeFailureDetail} from './native-profile-probe';
import type {GroupTarget} from './group-conversation';
import {observeBotProfile} from './native-qualification';
import type {CodexSubscriptionBinding} from '../agent/codex-subscription-binding';
const native=vi.hoisted(()=>vi.fn());
vi.mock('./native-profile-probe',async original=>({...await original<typeof import('./native-profile-probe')>(),probeClaudeHostOnly:native}));
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const model={kind:'profile' as const,profileId:'p',model:'fixture',effort:'high'};
const spec=compileManagedContext({soul:'s',scope:'only current question',sop:'read and answer',common:'private'});
const cleaners:(()=>Promise<void>)[]=[];
afterEach(async()=>{for(const cleanup of cleaners.splice(0))await cleanup();native.mockReset();});
function fixture(){
  const root=realpathSync(mkdtempSync('/private/tmp/wy-native-profile-test-')),group=join(root,'groups'),cwd=join(group,randomUUID()),other=join(group,randomUUID()),state=join(root,'state'),binary=join(root,'native');
  for(const p of [group,cwd,other,state])mkdirSync(p,{mode:0o700});writeFileSync(binary,'synthetic native identity only',{mode:0o700});const db=new Database(':memory:');runBundledMigrations(db);const store=new AgentStore(db);
  const config={id:'p',source:'provider',available:true,loggedOut:false,kind:'claude',toolId:'tool',models:[model.model],defaultModel:model.model,providerId:'provider'},tool={id:'tool',kind:'claude',installed:true,version:'2.1.334',executable:binary},provider={id:'provider',identityRevision:1,name:'Synthetic provider',endpoints:{anthropic:'http://127.0.0.1:1'},models:[{id:model.model,name:model.model,availability:{claude:'available'},claude:{reasoningLevels:['high','low']}}]};
  const agents={configs:()=>[config],providers:()=>[provider],tools:()=>[tool]} as unknown as Pick<AgentService,'configs'|'providers'|'tools'>;
  const deps={store,runs:{active:()=>undefined} as unknown as AgentRunService,agents,resolve:vi.fn(),probeRoot:join(root,'probes'),groupRoot:group,resources:{} as ResourceStore,hostContract:sha('synthetic build')};
  const service=new NativeProfileQualificationService(deps);cleaners.push(async()=>{await service.close();db.close();rmSync(root,{recursive:true,force:true});});
  const source:ManagedLaunchSource={driverId:'claude-sdk',profileId:model.profileId,model:model.model,managedEffort:model.effort,tier:'ask',readOnly:true,executable:{path:binary,version:tool.version},cwd,stateRoot:state,compatibility:{governedWorkIsolation:1},env:{HOME:state},settingSources:[]};
  const observation=observeManagedNativeLaunch(source);
  function target(path=cwd):GroupTarget{const st=lstatSync(path,{bigint:true});return {projectId:'project',teamId:'team',groupId:'group',memberId:'member',revisionId:'revision',model,root:path,device:String(st.dev),inode:String(st.ino)};}
  const guard=(n:number)=>({forwarded:n,generationForwarded:n,requestGuardRejected:0,rejected:0,lastGenerationStatus:200,lastGenerationRequest:{ready:true,roleExact:true,hostToolsOnly:true,currentEntryPresent:true,modelMatches:true,effortMatches:true,model:model.model,effort:model.effort}});
  const session='fixture-native-session',boundary=(trigger:'automatic'|'manual',t:number)=>({trigger,nativeSessionId:session,nativeTurnId:'t'+t,nativeEventKey:'key'+t,preTokens:400000,postTokens:50000});
  const evidence=nativeProbeEvidenceSchema.parse({schema:1,driverId:'claude-sdk',profileRuntimeFingerprint:observation.profileRuntimeFingerprint,executableDigest:observation.executableDigest,version:observation.version,sourceConfigurationDigest:observation.configurationDigest,roleBundleDigest:sha('synthetic role'),payloadDigest:sha('synthetic payload'),profileId:model.profileId,model:model.model,effort:model.effort,nativeSessionId:session,
    automatic:boundary('automatic',4),manual:boundary('manual',5),postEventReads:true,effectBeforeCurrentDenied:true,invalidatedPriorRead:false,restoredSession:true,pageCount:4,
    turns:[1,2,3,4,5,6,7].map(t=>({turnId:'host'+t,nativeTurnId:t===7?'t1':'t'+t,generation:t===7?2:1,guard:guard(t===7?1:t),toolCatalog:sha('tools')})),
    submissions:[3,4,6,7].map(t=>({ref:'ref'+t,roleDigest:sha('role'),delta:t===6?0:t===7?1:-1,verdict:t===6?'match':'mismatch',nativeSessionId:session,nativeTurnId:t===7?'t1':'t'+t,generation:t===7?2:1,receiptId:'receipt'+t})),readReceipts:Array.from({length:12},(_,i)=>sha('read'+i)),originalExits:[true,true],createdAt:123});
  return {db,store,service,deps,provider,config,source,observation,target,cwd,other,evidence};
}
const request=()=>({target:model,requestId:randomUUID()});
async function wait(f:ReturnType<typeof fixture>,status:string){await vi.waitFor(()=>expect(f.service.status(model).state).toBe(status));}
describe('actual Profile qualification store and narrow group scope (controlled runner, no real supplier)',()=>{
  it('does not run on status or allow renderer-supplied native proof; exact request starts once and observes original receipt',async()=>{
    const f=fixture(),r=request();let finish!:(v:unknown)=>void;native.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
    expect(f.service.status(model).state).toBe('unverified');expect(native).not.toHaveBeenCalled();expect(f.service.group.inspect(f.target(),spec).ready).toBe(false);
    expect(()=>f.service.start({...r,proof:f.evidence})).toThrow();expect(native).not.toHaveBeenCalled();
    expect(f.service.start(r)).toMatchObject({state:'running',requestId:r.requestId});expect(f.service.start(r).requestId).toBe(r.requestId);expect(native).toHaveBeenCalledTimes(1);
    expect(()=>f.service.start(request())).toThrow();finish(f.evidence);await wait(f,'verified');expect(f.service.receipt(r)).toMatchObject({state:'verified',requestId:r.requestId});
    expect(f.service.start(request()).requestId).toBe(r.requestId);expect(native).toHaveBeenCalledTimes(1);
  });
  it('binds proof to actual runtime while deriving a different exact private cwd configuration; no out-of-root or drifted native admission',async()=>{
    const f=fixture();native.mockResolvedValue(f.evidence);f.service.start(request());await wait(f,'verified');
    const target=f.target(),c=f.service.group.capabilityForLaunch(target,spec,f.source.executable,f.observation);expect(c?.configurationDigest).toBe(f.observation.configurationDigest);
    const alternate=observeManagedNativeLaunch({...f.source,cwd:f.other});const second=f.service.group.capabilityForLaunch(f.target(f.other),spec,f.source.executable,alternate);expect(second?.configurationDigest).toBe(alternate.configurationDigest);expect(second?.configurationDigest).not.toBe(c?.configurationDigest);expect(second?.proofDigest).toBe(c?.proofDigest);
    expect(f.service.group.capabilityForLaunch({...target,root:f.source.stateRoot},spec,f.source.executable,f.observation)).toBeNull();
    const drift=observeManagedNativeLaunch({...f.source,env:{...f.source.env,LANG:'different'}});
    expect(f.service.group.capabilityForLaunch(target,spec,f.source.executable,drift)).toBeNull();expect(f.service.status(model).state).toBe('unverified');
    expect(f.db.prepare("SELECT state,evidence_digest,invalidated_at FROM bot_native_profile_probes").get()).toMatchObject({state:'verified',evidence_digest:c?.proofDigest});
    expect(f.service.group.capabilityForLaunch(target,spec,f.source.executable,f.observation)).toBeNull();
  });
  it('does not treat an offering/profile revision change or altered evidence bytes as a current qualification',async()=>{
    const f=fixture();native.mockResolvedValue(f.evidence);f.service.start(request());await wait(f,'verified');
    f.provider.identityRevision++;expect(f.service.status(model).state).toBe('unverified');expect(f.service.group.inspect(f.target(),spec).ready).toBe(false);
    f.provider.identityRevision--;f.db.prepare("UPDATE bot_native_profile_probes SET evidence_json='{}'").run();expect(f.service.status(model).state).toBe('unknown');expect(f.service.group.capabilityForLaunch(f.target(),spec,f.source.executable,f.observation)).toBeNull();
  });
  it('preserves the unknown original request and refuses a new attempt; known failed run may be explicitly started again',async()=>{
    const f=fixture(),r=request();native.mockRejectedValueOnce(new NativeProbeUnknownError('original unknown'));f.service.start(r);await wait(f,'unknown');expect(f.service.receipt(r)?.state).toBe('unknown');expect(()=>f.service.start(request())).toThrow();expect(native).toHaveBeenCalledTimes(1);
    f.provider.identityRevision++;expect(f.service.status(model)).toMatchObject({state:'unknown',requestId:r.requestId});expect(()=>f.service.start(request())).toThrow('不能换配置');
    expect(f.service.status({...model,effort:'low'}).state).toBe('unknown');expect(()=>f.service.start({target:{...model,effort:'low'},requestId:randomUUID()})).toThrow();
    expect(native).toHaveBeenCalledTimes(1);expect(f.service.receipt(r)?.state).toBe('unknown');
    const independent=fixture();native.mockRejectedValueOnce(Error('known rejected'));independent.service.start(request());await wait(independent,'failed');native.mockResolvedValue(independent.evidence);independent.service.start(request());await wait(independent,'verified');expect(native).toHaveBeenCalledTimes(3);
  });
  it('retains only host-observed safe failure facts on an original failed probe, without granting qualification or copying supplier text',async()=>{
    const f=fixture(),r=request(),raw={source:'host-transport',requestGuardRejected:1,generationForwarded:2,
      firstGenerationFailure:{sequence:1,kind:'http-response',status:400},lastGenerationStatus:403,
      rawSupplierError:'SYNTHETIC PRIVATE RESPONSE NOT FOR THE RECEIPT'};
    const observed=observedNativeProbeFailure(raw,0);expect(observed).toEqual({hostGuardRejected:true,transport:{sequence:1,kind:'http-response',status:400}});
    expect(observedNativeProbeFailure({...raw,source:'external-message'},0)).toBeNull();
    expect(observedNativeProbeFailure({...raw,requestGuardRejected:0},1)).toBeNull();
    expect(observedNativeProbeFailure({...raw,requestGuardRejected:0,firstGenerationFailure:{sequence:1,kind:'http-response',status:200}},0)).toBeNull();
    expect(safeNativeProbeFailureDetail(new NativeProbeKnownFailure({hostGuardRejected:false,transport:{sequence:1,kind:'connection-error',status:null}}))).toContain('未核到原 HTTP 响应');
    const failure=new NativeProbeKnownFailure(observed!);
    native.mockRejectedValueOnce(failure);f.service.start(r);await wait(f,'failed');
    const receipt=f.service.receipt(r);expect(receipt?.detail).toContain('HTTP 400');expect(receipt?.detail).toContain('具体错误原因未核');
    expect(receipt?.detail).toContain('工具范围未过宿主核验');expect(receipt?.detail).not.toContain(raw.rawSupplierError);
    expect(f.service.profileProof(model)).toBeNull();expect(f.service.group.inspect(f.target(),spec).ready).toBe(false);
    expect(f.db.prepare('SELECT state,evidence_json,evidence_digest,stage FROM bot_native_profile_probes WHERE request_id=?').get(r.requestId))
      .toMatchObject({state:'failed',evidence_json:null,evidence_digest:null,stage:receipt?.detail});
    expect(f.service.start(r)).toMatchObject({state:'failed',requestId:r.requestId});expect(native).toHaveBeenCalledTimes(1);
  });
  it('marks a previously running original after host restart unknown without performing any supplier call',()=>{
    const f=fixture(),r=request();f.db.prepare("INSERT INTO bot_native_profile_probes(request_id,profile_id,model,effort,profile_digest,host_contract,state,stage,created_at,updated_at) VALUES(?,?,?,?,?,?,'running','original',1,1)").run(r.requestId,model.profileId,model.model,model.effort,sha('old profile'),f.deps.hostContract);
    const rebuilt=new NativeProfileQualificationService(f.deps);expect(rebuilt.receipt(r)?.state).toBe('unknown');expect(native).not.toHaveBeenCalled();void rebuilt.close();
  });
});

it('treats login models=[] as a native directory target, never as configured static proof or native qualification',()=>{
  const target={kind:'profile' as const,profileId:'subscription-p',model:'fixture-sol',effort:'high'};
  const agents={configs:()=>[{id:target.profileId,source:'login',available:true,loggedOut:false,kind:'codex',toolId:'tool-codex',models:[],defaultModel:null}],
    tools:()=>[{id:'tool-codex',kind:'codex',installed:true,version:'0.173.0',executable:'/fixture/codex',login:'subscription'}],providers:()=>[]} as unknown as Pick<AgentService,'configs'|'providers'|'tools'>;
  const b:CodexSubscriptionBinding={schema:1,version:'0.173.0',profileId:target.profileId,scopeDigest:sha('private scope'),accountDigest:sha('actual account fixture'),model:target.model,requestedEffort:'high',effectiveEffort:'high',offeringDigest:sha('offering')};
  expect(observeBotProfile(agents,target)).toMatchObject({ready:false,reason:expect.stringContaining('当前真实账号')});
  expect(observeBotProfile(agents,target,()=>b)).toMatchObject({ready:true,detail:expect.stringContaining('尚需真实原生资格')});
  expect(observeBotProfile(agents,target,()=>({...b,scopeDigest:sha('another exact private cwd')})).digest).toBe(observeBotProfile(agents,target,()=>b).digest);
  expect(observeBotProfile(agents,{...target,effort:'low'},()=>b).ready).toBe(false);
});
