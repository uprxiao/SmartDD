import {randomUUID,createHash} from 'node:crypto';
import {chmodSync,lstatSync,mkdirSync,mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {GitWorkspaces,runWorkspaceCommand} from '../agent/git-workspaces';
import {observeManagedEffectiveLaunch,observeManagedNativeLaunch,type ManagedLaunchSource} from '../agent/managed-launch';
import {compileManagedContext} from '../agent/managed-context';
import type {ResourceStore} from '../applications/resource-store';
import type {AgentRunService} from '../agent/agent-run-service';
import type {AgentService} from '../ai/agent-service';
import {NativeProfileQualificationService} from './native-profile-qualification';
import {nativeProbeEvidenceSchema,codexNativeProbeEvidenceSchema,NativeProbeUnknownError,NativeProbeKnownFailure,observedNativeProbeFailure,safeNativeProbeFailureDetail} from './native-profile-probe';
import type {GroupTarget} from './group-conversation';
import {observeBotProfile} from './native-qualification';
import {codexSubscriptionContinuationBinding,codexSubscriptionTargetSubject,type CodexSubscriptionBinding} from '../agent/codex-subscription-binding';
const {native,codex,author}=vi.hoisted(()=>({native:vi.fn(),codex:vi.fn(),author:vi.fn()}));
vi.mock('./native-profile-probe',async original=>({...await original<typeof import('./native-profile-probe')>(),probeClaudeHostOnly:native,probeCodexHostOnly:codex}));
vi.mock('./native-author-profile-probe',async original=>({...await original<typeof import('./native-author-profile-probe')>(),probeCodexAuthorFiles:author}));
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const model={kind:'profile' as const,profileId:'p',model:'fixture',effort:'high'};
const spec=compileManagedContext({soul:'s',scope:'only current question',sop:'read and answer',common:'private'});
const cleaners:(()=>Promise<void>)[]=[];
afterEach(async()=>{for(const cleanup of cleaners.splice(0))await cleanup();native.mockReset();codex.mockReset();author.mockReset();});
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
  return {db,store,service,deps,provider,config,tool,source,observation,target,cwd,other,evidence};
}
const request=()=>({target:model,requestId:randomUUID()});
async function wait(f:ReturnType<typeof fixture>,status:string){await vi.waitFor(()=>expect(f.service.status(model).state).toBe(status));}
describe('actual Profile qualification store and narrow group scope (controlled runner, no real supplier)',()=>{
  it('A039 creates a private managed Git checkout for the host-only integrator and still rejects a widened directory',async()=>{
    const f=fixture(),r=request();
    native.mockResolvedValue(f.evidence);f.service.start(r);await wait(f,'verified');
    const git=async(...args:string[])=>{
      const result=await runWorkspaceCommand(f.cwd,'git',args);
      if(result.code)throw Error(result.stderr);
      return result.stdout.trim();
    };
    await git('init','-q','-b','main');
    await git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','base','--allow-empty');
    const baseCommit=await git('rev-parse','HEAD'),projectId='project',directoryId='dir';
    f.db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,1,1)').run(projectId,'Fixture');
    f.db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,1,1)').run(directoryId,projectId,f.cwd);
    const task=(title:string)=>f.store.createTask({projectId,dirId:directoryId,cwd:f.cwd,title,
      selection:{driverId:'claude-sdk',profileId:model.profileId,tier:'ask'}});
    const source=f.target(),service=new GitWorkspaces({store:f.store,home:f.other});
    const created=await service.create({parentTaskId:task('lead'),childTaskId:task('integrator'),cwd:f.cwd,title:'integrate',
      projectId,projectName:'Fixture',baseCommit,managedSource:{directoryId,path:f.cwd,device:source.device,inode:source.inode}});
    if(!created)throw Error('missing managed worktree');
    const target=f.target(created.cwd),observation=observeManagedNativeLaunch({...f.source,cwd:created.cwd});
    const capability=()=>f.service.capabilityForHostOnly(target,spec,observation);
    expect(capability()).toMatchObject({proofId:r.requestId});
    expect(lstatSync(created.cwd).mode&0o777).toBe(0o700);
    chmodSync(created.cwd,0o755);
    expect(capability()).toBeNull();
    expect(await git('rev-parse','HEAD')).toBe(baseCommit);
    expect(f.target()).toEqual(source);
  });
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
  it('requires an observation of the current private projection after reopening the same binding',async()=>{
    const f=fixture();native.mockResolvedValue(f.evidence);f.service.start(request());await wait(f,'verified');
    const target=f.target(),capability=f.service.capabilityForHostOnly(target,spec,f.observation);
    if(!capability)throw Error('missing original Profile qualification');
    const original={runId:'initial-run',bindingId:'same-binding',generation:1};
    const reopened={...original,runId:'reopened-run',generation:2};
    const options={executable:f.source.executable,cwd:f.cwd,env:f.source.env,model:model.model,tier:'ask' as const,readOnly:true,managedEffort:model.effort,managedContext:spec};
    const initialProjection=observeManagedEffectiveLaunch(f.observation,original,options);
    const currentProjection=observeManagedEffectiveLaunch(f.observation,reopened,{...options,resumeNativeId:'same-native-session'});
    const run={...reopened,taskId:'task',closing:false,readOnly:true,managedLaunch:f.observation,managedEffectiveLaunch:initialProjection as typeof initialProjection|undefined,managedContext:{spec,capability}};
    vi.spyOn(f.deps.runs,'active').mockReturnValue(run as NonNullable<ReturnType<AgentRunService['active']>>);
    const verifyIssue=f.service.group.verifyIssue;
    if(!verifyIssue)throw Error('missing ordinary group issuing authority');

    for(const projection of [undefined,initialProjection,{...currentProjection,runId:original.runId},{...currentProjection,generation:original.generation},
      {...currentProjection,bindingId:'other-binding'},{...currentProjection,environmentUnchanged:false},
      {...currentProjection,target:{...f.observation,configurationDigest:sha('older launch targets')}}]){
      run.managedEffectiveLaunch=projection;
      expect(f.service.currentHostOnlyRun(target,spec,run.taskId,reopened.runId)).toBeNull();
      expect(verifyIssue(target,spec,reopened.runId)).toBe(false);
    }
    run.managedEffectiveLaunch=currentProjection;
    expect(f.service.currentHostOnlyRun(target,spec,run.taskId,reopened.runId)).toEqual(capability);
    expect(verifyIssue(target,spec,reopened.runId)).toBe(true);
  });
  it('does not treat an offering/profile revision change or altered evidence bytes as a current qualification',async()=>{
    const f=fixture(),original=request();native.mockResolvedValue(f.evidence);f.service.start(original);await wait(f,'verified');
    f.provider.identityRevision++;expect(f.service.status(model).state).toBe('unverified');expect(f.service.group.inspect(f.target(),spec).ready).toBe(false);
    f.provider.identityRevision--;f.db.prepare("UPDATE bot_native_profile_probes SET evidence_json='{}'").run();expect(f.service.status(model).state).toBe('unknown');expect(f.service.group.capabilityForLaunch(f.target(),spec,f.source.executable,f.observation)).toBeNull();
    expect(f.service.start(original)).toMatchObject({state:'unknown',requestId:original.requestId});
    expect(()=>f.service.start(request())).toThrow('原资格验证结果未知');
    expect(native).toHaveBeenCalledTimes(1);
    expect(f.db.prepare('SELECT request_id FROM bot_native_profile_probes').all()).toEqual([{request_id:original.requestId}]);
  });
  it('reports the shared Profile as busy without attributing the other target’s request or offering old authority',async()=>{
    const f=fixture(),first=request();native.mockResolvedValueOnce(f.evidence);f.service.start(first);await wait(f,'verified');
    const alternate={target:{...model,effort:'low'},requestId:randomUUID()};
    let fail!:(error:Error)=>void;
    native.mockImplementationOnce(()=>new Promise((_resolve,reject)=>{fail=reject;}));
    f.service.start(alternate);
    try{
      expect(f.service.status(alternate.target)).toMatchObject({state:'running',requestId:alternate.requestId});
      expect(f.service.status(model)).toMatchObject({state:'running',requestId:null,proofDigest:null});
      expect(f.service.profileProof(model)).toBeNull();
      expect(()=>f.service.start(request())).toThrow('同一 Profile 已有原生资格验证');
      expect(f.service.receipt(first)).toMatchObject({state:'verified',requestId:first.requestId});
      expect(native).toHaveBeenCalledTimes(2);
    }finally{fail(Error('known alternate failure'));}
    await wait(f,'verified');
    expect(f.service.receipt(alternate)).toMatchObject({state:'failed',requestId:alternate.requestId});
    expect(f.service.profileProof(model)?.id).toBe(first.requestId);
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

function codexFixture(verifyCodexBridge?:()=>boolean){
  const f=fixture();
  Object.assign(f.config,{source:'login',kind:'codex',models:[],providerId:null,defaultModel:null});
  Object.assign(f.tool,{kind:'codex',version:'0.173.0',login:'subscription'});
  const binding:CodexSubscriptionBinding={schema:1,version:'0.173.0',profileId:model.profileId,scopeDigest:sha('private cwd'),
    profileScopeDigest:sha('subscription scope'),accountDigest:sha('logged in account'),model:model.model,
    requestedEffort:'high',effectiveEffort:'high',offeringDigest:sha('exact offering')};
  let current:CodexSubscriptionBinding|null=null;
  const startHost=(hostContract=f.deps.hostContract)=>{
    const service=new NativeProfileQualificationService({...f.deps,hostContract,subscriptionBinding:()=>current,verifyCodexBridge,authorProcesses:{read:()=>null,state:()=> 'unknown'}});
    cleaners.unshift(()=>service.close());
    return service;
  };
  const service=startHost();
  const {nativeSessionId}=f.evidence;
  const turns=[
    {generation:1,nativeTurnId:'inventory',turnId:'first'},
    {generation:1,nativeTurnId:'new-contract',turnId:'second'},
    {generation:2,nativeTurnId:'restored',turnId:'third'},
  ].map(t=>({...t,accountVerified:true,nativeTerminal:true,toolCatalog:sha('one local catalogue')}));
  const evidence=codexNativeProbeEvidenceSchema.parse({...f.evidence,driverId:'codex-app-server',version:binding.version,pageCount:1,turns,
    profileDigest:codexSubscriptionTargetSubject(binding),
    automatic:{nativeSessionId,nativeTurnId:'inventory',nativeCompactionId:'auto-item'},
    manual:{nativeSessionId,nativeTurnId:'manual',nativeCompactionId:'manual-item'},
    submissions:turns.map((t,i)=>({...f.evidence.submissions[0],generation:t.generation,nativeTurnId:t.nativeTurnId,ref:'ref'+i,
      receiptId:'receipt'+i,delta:i===1?0:1,verdict:i===1?'match':'mismatch'}))});
  return {...f,service,binding,evidence,startHost,observe:(v:CodexSubscriptionBinding|null=binding)=>{current=v;}};
}

it('R09: renews a frozen writer proof across host contracts with both original and fresh qualifications for the same runtime',async()=>{
  const f=codexFixture(),originalReader=request(),originalWriter=request();
  f.observe();
  const before=sha('original qualification fixture\n');
  const writerEvidence=(build:string)=>({schema:1,driverId:'codex-app-server',version:'0.173.0',
    profileDigest:f.evidence.profileDigest,executableDigest:f.evidence.executableDigest,profileId:model.profileId,model:model.model,effort:model.effort,
    allowed:{thread:sha(build+' allowed thread'),turn:sha(build+' allowed turn'),before,after:sha('updated by the native author\n'),workerDrained:true,observation:sha(build+' response')},
    refused:{thread:sha(build+' refused thread'),turn:sha(build+' refused turn'),before,after:before,workerDrained:true,denied:true}});
  codex.mockResolvedValue(f.evidence);
  author.mockResolvedValueOnce(writerEvidence('original')).mockResolvedValueOnce(writerEvidence('reopened'));
  f.service.start(originalReader);
  await vi.waitFor(()=>expect(f.service.profileProof(model)?.id).toBe(originalReader.requestId));
  f.service.startAuthor(originalWriter);
  await vi.waitFor(()=>expect(f.service.authorFileProof(model)?.id).toBe(originalWriter.requestId));
  const original={reader:f.service.profileProof(model)!,author:f.service.authorFileProof(model)!};
  await f.service.close();

  const reopened=f.startHost(sha('different signed build')),reader=request(),writer=request();
  const renew=()=>reopened.canRenewAuthorFileProof(model,original.reader,original.author);
  expect(renew()).toBe(false);
  reopened.start(reader);
  await vi.waitFor(()=>expect(reopened.profileProof(model)?.id).toBe(reader.requestId));
  expect(renew()).toBe(false);
  reopened.startAuthor(writer);
  await vi.waitFor(()=>expect(reopened.authorFileProof(model)?.id).toBe(writer.requestId));
  expect(reopened.authorFileProof(model)?.digest).not.toBe(original.author.digest);
  expect(renew()).toBe(true);
  expect(reopened.canRenewAuthorFileProof(model,original.reader,{...original.author,digest:sha('wrong frozen digest')})).toBe(false);
  expect(reopened.canRenewAuthorFileProof(model,original.reader,reopened.authorFileProof(model)!)).toBe(false);
  expect(reopened.canRenewAuthorFileProof({...model,effort:'low'},original.reader,original.author)).toBe(false);
  f.observe({...f.binding,accountDigest:sha('a different account')});
  expect(renew()).toBe(false);
  f.observe();
  const invalidate=f.db.prepare('UPDATE bot_native_profile_probes SET invalidated_at=? WHERE request_id=?');
  invalidate.run(1,originalReader.requestId);
  expect(renew()).toBe(false);
  invalidate.run(null,originalReader.requestId);
  invalidate.run(1,originalWriter.requestId);
  expect(renew()).toBe(false);
  invalidate.run(null,originalWriter.requestId);
  expect(renew()).toBe(true);
  expect(f.db.prepare('SELECT evidence_digest FROM bot_native_profile_probes WHERE request_id=?').pluck().get(originalWriter.requestId)).toBe(original.author.digest);
});

it('keeps the explicit writer receipt independent and verifies only its exact live profile',async()=>{
  const f=codexFixture(()=>true),reader=request(),writer=request();
  const source:ManagedLaunchSource={...f.source,driverId:'codex-app-server',executable:{...f.source.executable,version:f.binding.version},
    codexSubscriptionBinding:f.binding,compatibility:{source:'login',governedWorkIsolation:1,codexSubscriptionBinding:codexSubscriptionContinuationBinding(f.binding)}};
  const observedReader=observeManagedNativeLaunch(source);
  const permit={receiptDigest:sha('actual Work receipt'),commandDigest:sha('actual Work command'),
    codex:{profile:'work-author',configSha256:sha('approved named configuration'),filesystem:{}}};
  const writerSource:ManagedLaunchSource={...source,cwd:f.other,readOnly:false,extraArgs:['-c','default_permissions="work-author"'],
    compatibility:{...source.compatibility,gitAuthorConfiguration:permit.codex.configSha256}};
  const observedWriter=observeManagedNativeLaunch(writerSource);
  expect((await f.service.authorStatus(model)).state).toBe('unavailable');
  expect(()=>f.service.startAuthor(writer)).toThrow();
  expect(author).not.toHaveBeenCalled();
  f.observe();codex.mockResolvedValue({...f.evidence,profileRuntimeFingerprint:observedReader.profileRuntimeFingerprint});f.service.start(reader);
  await vi.waitFor(()=>expect(f.service.profileProof(model)?.id).toBe(reader.requestId));
  expect((await f.service.authorStatus(model)).state).toBe('unverified');
  const before=sha('original qualification fixture\n');
  const fact={schema:1,driverId:'codex-app-server',version:'0.173.0',profileDigest:f.evidence.profileDigest,executableDigest:f.evidence.executableDigest,
    profileId:model.profileId,model:model.model,effort:model.effort,
    allowed:{thread:sha('allowed thread'),turn:sha('allowed turn'),before,after:sha('updated by the native author\n'),workerDrained:true,observation:sha('native response')},
    refused:{thread:sha('refused thread'),turn:sha('refused turn'),before,after:before,workerDrained:true,denied:true}};
  let finish!:(value:unknown)=>void;
  author.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  try{
    expect(()=>f.service.startAuthor({...writer,proof:fact})).toThrow();
    expect(f.service.startAuthor(writer).state).toBe('running');
    expect(f.service.startAuthor(writer).requestId).toBe(writer.requestId);
    expect((await f.service.authorStatus(model)).state).toBe('running');
    expect(f.service.authorFileProof(model)).toBeNull();
    expect(author).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({model,profileDigest:f.evidence.profileDigest,executableDigest:f.evidence.executableDigest}));
  }finally{finish?.(fact);}
  await vi.waitFor(()=>expect(f.service.authorFileProof(model)?.id).toBe(writer.requestId));
  const writerTarget=f.target(f.other);
  expect(observedWriter.configurationDigest).not.toBe(observedReader.configurationDigest);
  expect(observedWriter.codexAuthor?.readerRuntimeFingerprint).toBe(observedReader.profileRuntimeFingerprint);
  expect(f.service.capabilityForGitAuthor(writerTarget,spec,observedWriter,permit)).toMatchObject({proofId:writer.requestId,configurationDigest:observedWriter.configurationDigest});
  expect(f.service.capabilityForGitAuthor(f.target(),spec,observedWriter,permit)).toBeNull();
  expect(f.service.capabilityForGitAuthor(writerTarget,spec,observedWriter,{...permit,codex:{...permit.codex,configSha256:sha('different config')}})).toBeNull();
  expect(f.service.capabilityForGitAuthor(writerTarget,spec,observeManagedNativeLaunch({...writerSource,env:{...source.env,FIXTURE_DRIFT:'1'}}),permit)).toBeNull();
  expect(f.service.capabilityForHostOnly(writerTarget,spec,observedWriter)).toBeNull();
  expect(f.service.capabilityForHostOnly(f.target(),spec,observedReader)).toMatchObject({proofId:reader.requestId});
  expect(f.service.profileProof(model)?.id).toBe(reader.requestId);
  expect(f.service.startAuthor(request()).requestId).toBe(writer.requestId);
  expect(()=>f.service.authorReceipt(reader)).toThrow();
  f.observe({...f.binding,accountDigest:sha('a distinct account')});
  expect(f.service.authorFileProof(model)).toBeNull();
  expect(f.service.authorReceipt(writer)?.state).toBe('verified');
});

it('bootstraps a Codex probe only on explicit request, then binds the result to the live exact account',async()=>{
  const f=codexFixture(),r=request();
  let finish!:(v:unknown)=>void;
  codex.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  expect(f.service.status(model).state).toBe('unverified');
  expect(f.service.profileProof(model)).toBeNull();
  expect(codex).not.toHaveBeenCalled();
  expect(f.service.start(r)).toMatchObject({state:'running',requestId:r.requestId});
  expect(f.service.status(model).state).toBe('running');
  expect(f.service.start(r).requestId).toBe(r.requestId);
  expect(()=>f.service.start(request())).toThrow('同一 Profile 已有原生资格验证');
  expect(codex).toHaveBeenCalledTimes(1);
  expect(native).not.toHaveBeenCalled();
  f.observe();
  finish(f.evidence);
  await vi.waitFor(()=>expect(f.service.status(model).state).toBe('verified'));
  expect(f.service.profileProof(model)).toMatchObject({driverId:'codex-app-server',id:r.requestId,profileDigest:f.evidence.profileDigest});
  expect(f.service.group.inspect(f.target(),spec)).toMatchObject({ready:false});
  expect(f.service.capabilityForHostOnly(f.target(),spec,f.observation)).toBeNull();
  f.observe({...f.binding,accountDigest:sha('changed account')});
  expect(f.service.profileProof(model)).toBeNull();
  expect(f.service.status(model).state).toBe('unverified');
  f.observe(null);
  expect(f.service.profileProof(model)).toBeNull();
});

it('rechecks a persisted Codex qualification on cold open without creating or rerunning a qualification request',async()=>{
  const f=codexFixture(),original=request();
  codex.mockImplementationOnce(async()=>{f.observe();return f.evidence;});
  f.service.start(original);
  await vi.waitFor(()=>expect(f.service.receipt(original)?.state).toBe('verified'));
  const proof=f.service.profileProof(model);
  await f.service.close();
  f.observe(null);
  mkdirSync(f.deps.probeRoot,{mode:0o700});
  let observedBinding:CodexSubscriptionBinding|null=null;
  let release!:()=>void;
  const carrier=new Promise<void>(resolve=>{release=resolve;});
  const recheckCodexQualification=vi.fn(async()=>{
    await carrier;
    observedBinding=f.binding;
    return {driverId:'codex-app-server' as const,executable:f.source.executable,env:f.source.env,stateRoot:f.source.stateRoot,
      compatibility:f.source.compatibility,extraArgs:[]};
  });
  const reopenedDeps={...f.deps,subscriptionBinding:()=>observedBinding,resolve:recheckCodexQualification};
  const reopened=new NativeProfileQualificationService(reopenedDeps);
  cleaners.unshift(()=>reopened.close());
  expect(reopened.status(model).state).toBe('unverified');
  expect(reopened.profileProof(model)).toBeNull();
  const different=await reopened.statusForRenderer({...model,effort:'low'});
  expect(different.state).toBe('unverified');
  expect(recheckCodexQualification).not.toHaveBeenCalled();
  const inFlight=reopened.refreshOriginalSubscription(model);
  let status:ReturnType<typeof reopened.statusForRenderer>;
  try{
    expect(inFlight).toBeDefined();
    expect(reopened.refreshOriginalSubscription(model)).toBe(inFlight);
    status=reopened.statusForRenderer(model);
  }finally{release();}
  const [,reading]=await Promise.all([inFlight,status!]);
  expect(reading).toMatchObject({state:'verified',requestId:original.requestId,proofDigest:proof?.digest});
  expect(reopened.profileProof(model)).toEqual(proof);
  expect(reopened.refreshOriginalSubscription(model)).toBeUndefined();
  expect(recheckCodexQualification).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    profileId:model.profileId,model:model.model,effort:model.effort,cwd:f.deps.probeRoot,
    originalQualification:{profileDigest:f.evidence.profileDigest,version:f.evidence.version,
      executableDigest:f.evidence.executableDigest,profileRuntimeFingerprint:f.evidence.profileRuntimeFingerprint},
  }));
  expect(codex).toHaveBeenCalledTimes(1);
  observedBinding=null;
  recheckCodexQualification.mockRejectedValueOnce(new Error('actual account changed'));
  expect(await reopened.statusForRenderer(model)).toMatchObject({state:'unverified',proofDigest:null});
  expect(reopened.profileProof(model)).toBeNull();
  expect(reopened.receipt(original)).toMatchObject({state:'verified',requestId:original.requestId,proofDigest:proof?.digest});
  const changedBuild=new NativeProfileQualificationService({...reopenedDeps,hostContract:sha('another immutable host')});
  cleaners.unshift(()=>changedBuild.close());
  expect(await changedBuild.statusForRenderer(model)).toMatchObject({state:'unverified',proofDigest:null});
  expect(recheckCodexQualification).toHaveBeenCalledTimes(2);
  expect(f.db.prepare('SELECT count(*) FROM bot_native_profile_probes').pluck().get()).toBe(1);
});

it('rejects changed subscription identity, unpaired proof and reports original unknown without retry',async()=>{
  const f=codexFixture(),first=request();
  codex.mockImplementationOnce(async()=>{
    f.observe({...f.binding,accountDigest:sha('other account')});
    return f.evidence;
  });
  f.service.start(first);
  await vi.waitFor(()=>expect(f.service.receipt(first)?.state).toBe('failed'));
  expect(f.service.profileProof(model)).toBeNull();
  expect(codexNativeProbeEvidenceSchema.safeParse({...f.evidence,automatic:{...f.evidence.automatic,nativeTurnId:'other-turn'}}).success).toBe(false);
  expect(codexNativeProbeEvidenceSchema.safeParse({...f.evidence,turns:f.evidence.turns.map(t=>({...t,toolCatalog:sha(t.turnId)}))}).success).toBe(false);
  const unknown=request();
  codex.mockRejectedValueOnce(new NativeProbeUnknownError('native terminal unknown'));
  f.service.start(unknown);
  await vi.waitFor(()=>expect(f.service.receipt(unknown)?.state).toBe('unknown'));
  f.observe(null);
  expect(()=>f.service.start(request())).toThrow('不能换配置');
  expect(codex).toHaveBeenCalledTimes(2);
});

describe('UI351 Codex subscription qualification live freshness',()=>{
  const ttl=300_000;
  const remaining=3_000;

  async function freshnessFixture(){
    const f=codexFixture(),original=request();
    codex.mockImplementationOnce(async()=>{f.observe();return f.evidence;});
    f.service.start(original);
    await vi.waitFor(()=>expect(f.service.receipt(original)?.state).toBe('verified'));
    const proof=f.service.profileProof(model);
    expect(proof).toMatchObject({id:original.requestId,profileDigest:f.evidence.profileDigest});
    await f.service.close();
    mkdirSync(f.deps.probeRoot,{mode:0o700});

    let observedAt=1_000_000,now=observedAt;
    const sameTarget=(target:import('@shared/bot-native-profile').BotNativeProfileTarget)=>
      target.profileId===model.profileId&&target.model===model.model&&target.effort===model.effort;
    const subscriptionBinding:NonNullable<ConstructorParameters<typeof NativeProfileQualificationService>[0]['subscriptionBinding']>=
      target=>sameTarget(target)&&now-observedAt<ttl?f.binding:null;
    const subscriptionRefreshDue=vi.fn((target:Parameters<typeof subscriptionBinding>[0])=>
      sameTarget(target)&&now-observedAt>=ttl-remaining&&now-observedAt<ttl);
    let release!:()=>void;
    const barrier=new Promise<void>(resolve=>{release=resolve;});
    const resolve=vi.fn(async()=>{
      await barrier;
      observedAt=now;
      return {driverId:'codex-app-server' as const,executable:f.source.executable,env:f.source.env,stateRoot:f.source.stateRoot,
        compatibility:f.source.compatibility,extraArgs:[]};
    });
    const deps={...f.deps,resolve,subscriptionBinding,subscriptionRefreshDue,now:()=>now,verifyCodexBridge:()=>true};
    const reopened=new NativeProfileQualificationService(deps);
    cleaners.unshift(()=>reopened.close());
    const retained=()=>f.db.prepare(`SELECT request_id,state,evidence_digest,invalidated_at,updated_at
      FROM bot_native_profile_probes ORDER BY rowid`).all();
    return {f,original,proof,reopened,resolve,release,retained,advance:(ms:number)=>{now+=ms;}};
  }

  it('pre-renews an unexpired exact target once and preserves its proof across a four-second read',async()=>{
    const f=await freshnessFixture();
    const retained=f.retained();
    const otherEffort={...model,effort:'low'};
    f.advance(ttl-remaining);
    expect(f.reopened.status(model).state).toBe('verified');
    expect(f.reopened.profileProof(model)).toEqual(f.proof);
    let renewal:ReturnType<typeof f.reopened.refreshOriginalSubscription>;
    let otherRead:ReturnType<typeof f.reopened.statusForRenderer>;
    try{
      renewal=f.reopened.refreshOriginalSubscription(model);
      expect(renewal,'pre-renewal is due while the original proof is still valid').toBeDefined();
      expect(f.reopened.refreshOriginalSubscription({...model})).toBe(renewal);
      otherRead=f.reopened.statusForRenderer(otherEffort);
      expect(f.reopened.profileProof(model)).toEqual(f.proof);
      expect(f.retained()).toEqual(retained);
      expect(f.resolve).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        profileId:model.profileId,model:model.model,effort:model.effort,cwd:f.f.deps.probeRoot,
        originalQualification:{profileDigest:f.f.evidence.profileDigest,version:f.f.evidence.version,
          executableDigest:f.f.evidence.executableDigest,profileRuntimeFingerprint:f.f.evidence.profileRuntimeFingerprint},
      }));
    }finally{f.release();}
    await renewal!;
    expect(await otherRead!).toMatchObject({state:'unverified',proofDigest:null});
    f.advance(4_000);
    expect(f.reopened.status(model)).toMatchObject({state:'verified',requestId:f.original.requestId,proofDigest:f.proof?.digest});
    expect(f.reopened.profileProof(model)).toEqual(f.proof);
    expect(f.reopened.refreshOriginalSubscription(model)).toBeUndefined();
    expect(f.retained()).toEqual(retained);
    expect(f.resolve).toHaveBeenCalledTimes(1);
    expect(codex).toHaveBeenCalledTimes(1);
  });

  it('does not renew a fresh qualified target or grant the near-expiry identity to another target',async()=>{
    const f=await freshnessFixture();
    const retained=f.retained();
    try{
      f.advance(ttl-remaining-1);
      expect(f.reopened.refreshOriginalSubscription(model)).toBeUndefined();
      expect(await f.reopened.statusForRenderer(model)).toMatchObject({state:'verified',requestId:f.original.requestId});
      f.advance(1);
      const otherEffort={...model,effort:'low'};
      expect(f.reopened.refreshOriginalSubscription(otherEffort)).toBeUndefined();
      expect(await f.reopened.statusForRenderer(otherEffort)).toMatchObject({state:'unverified',proofDigest:null});
      expect(f.reopened.profileProof(otherEffort)).toBeNull();
      expect(f.retained()).toEqual(retained);
      expect(f.resolve).not.toHaveBeenCalled();
    }finally{f.release();}
  });

  it('cannot renew an original qualification invalidated by the existing runtime identity gate',async()=>{
    const f=await freshnessFixture();
    f.advance(ttl-remaining);
    const physical=f.f.target();
    const source:ManagedLaunchSource={...f.f.source,driverId:'codex-app-server',
      executable:{...f.f.source.executable,version:f.f.binding.version},
      codexSubscriptionBinding:f.f.binding,compatibility:{source:'login',governedWorkIsolation:1,
        codexSubscriptionBinding:codexSubscriptionContinuationBinding(f.f.binding)}};
    const changedRuntime={...observeManagedNativeLaunch(source),profileRuntimeFingerprint:sha('changed live runtime')};
    const launchScope={model,root:physical.root,device:physical.device,inode:physical.inode};
    try{
      expect(f.reopened.profileProof(model)?.id).toBe(f.original.requestId);
      expect(f.reopened.capabilityForHostOnly(launchScope,spec,changedRuntime)).toBeNull();
      const invalidated=f.retained();
      expect(invalidated).toEqual([expect.objectContaining({
        request_id:f.original.requestId,state:'verified',evidence_digest:f.proof?.digest,invalidated_at:1_000_000+ttl-remaining,
      })]);
      expect(f.reopened.refreshOriginalSubscription(model)).toBeUndefined();
      expect(await f.reopened.statusForRenderer(model)).toMatchObject({state:'unverified',proofDigest:null});
      expect(f.reopened.profileProof(model)).toBeNull();
      expect(f.retained()).toEqual(invalidated);
      expect(f.resolve).not.toHaveBeenCalled();
    }finally{f.release();}
  });
});
