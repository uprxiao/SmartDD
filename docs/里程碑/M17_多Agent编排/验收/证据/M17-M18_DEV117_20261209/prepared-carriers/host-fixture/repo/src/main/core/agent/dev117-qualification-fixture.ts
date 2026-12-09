/** DEV117 private test harness, NOT a production implementation or App/E proof.
 * Parent controller supplies only a fresh, synthetic loopback relay credential.
 * Actual native qualification service/probe and M14/AI/SQLite wiring unchanged.
 * No daily HOME, account, Keychain, actual supplier secret, or direct upstream.
 */
import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join,relative,isAbsolute,basename} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {z} from 'zod';
import {openDbClient} from '../../db/client';
import {runBundledMigrations} from '../../db/migrations';
import {SecretsStore,type SecretCipher} from '../../secrets';
import {AgentService} from '../ai/agent-service';
import {ProviderService} from '../ai/provider-service';
import {ProjectService} from '../projects/project-service';
import {CapabilityService} from '../capabilities/capability-service';
import {MacProcessIdentityReader} from '../applications/process-identity';
import {ResourceStore} from '../applications/resource-store';
import {createAgentWorkspace} from './wiring';
import {observeBotProfile} from '../bots/native-qualification';
import {NativeProfileQualificationService} from '../bots/native-profile-qualification';
import {nativeProbeEvidenceSchema,type NativeProbeResolver} from '../bots/native-profile-probe';
import {botCanonicalDigest} from '../bots/content-store';
import type {BotNativeProfileTarget} from '@shared/bot-native-profile';
import type {ProviderInput} from '@shared/ai-agents';

export const PIN={
  hostContract:'f3afc534c55dd40fc80b5f92cbc8448b2a7856ad0581b4cd879cb36ec5856cc1',
  sourceManifestSha256:'c94668c90723f562ef1efd5798e5e1b0e8b9b624465b1fe5d55d15c68a9ce9fa',
  helperSha256:'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080',
  executableSha256:'99400f510692e6ff7ce1a5b816c2e88ad5ac8f67e4aac6dfca57d3ac6f6a127d',
  capabilityBundlesPath:'/private/tmp/willyou-bot-development.g3HVpS/DEV116-release/mac-arm64/WillYou.app/Contents/Resources/capability-bundles',
  model:'claude-opus-5-5',effort:'high',version:'2.1.334',
} as const;
export const SHARED='/private/tmp/willyou-dev117-native-contract.WftDEX';
const digest=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const pathSchema=z.string().startsWith('/').max(4096).regex(/^[^\x00\r\n]+$/);
// Strip controller-only fields; in particular do not read approved upstream contract files.
export const fixtureConfigSchema=z.object({
  transport:z.literal('host-integration'),mode:z.enum(['preflight','live']),identity:z.string().min(8).max(128).regex(/^[a-zA-Z0-9_.-]+$/),
  localToken:z.string().min(32).max(256).regex(/^[a-zA-Z0-9_.-]+$/),
  model:z.literal(PIN.model),effort:z.literal(PIN.effort),helper:z.literal('/private/tmp/willyou-bot-development.g3HVpS/DEV116-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity'),executable:z.literal('/Users/liubu/.local/share/claude/versions/2.1.334'),
  hostContract:z.literal(PIN.hostContract),sourceManifestSha256:z.literal(PIN.sourceManifestSha256),
  capabilityBundlesPath:z.literal(PIN.capabilityBundlesPath),
  qualificationTimeoutMs:z.number().int().min(30000).max(3300000).optional(),
});
type FixtureConfig=z.infer<typeof fixtureConfigSchema>;
// Same independent egress-deny carrier convention as DEV114: only the exact
// local relay is exempt. No inherited or account proxy is used. Not a claim
// that an environment variable replaces OS/network access control.
const deniedProxy='http://127.0.0.1:9',localNoProxy='127.0.0.1,localhost';
const privateProxyEnv={HTTP_PROXY:deniedProxy,HTTPS_PROXY:deniedProxy,ALL_PROXY:deniedProxy,NO_PROXY:localNoProxy,
  http_proxy:deniedProxy,https_proxy:deniedProxy,all_proxy:deniedProxy,no_proxy:localNoProxy};
const readySchema=z.object({port:z.number().int().min(1024).max(65535),identity:z.string()}).strict();
export function requireFact(ok:unknown,label:string):asserts ok {
  if(!ok)throw new Error('dev117 fixture boundary: '+label);
}
export function inside(root:string,path:string){
  const rel=relative(root,path);
  return rel!==''&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('../');
}
export function relayOrigin(port:number){requireFact(readySchema.shape.port.safeParse(port).success,'local-port');return 'http://127.0.0.1:'+port;}
export function exactRelayRequest(input:RequestInfo|URL,origin:string){
  try{const u=new URL(input instanceof URL?input.href:typeof input==='string'?input:input.url);
    return u.origin===origin&&u.protocol==='http:'&&u.pathname==='/v1/messages'&&u.search===''&&!u.username&&!u.password&&!u.hash;}
  catch{return false;}
}
function privateDir(path:string){
  const s=lstatSync(path);
  requireFact(isAbsolute(path)&&s.isDirectory()&&!s.isSymbolicLink()&&(s.mode&0o077)===0&&s.uid===process.getuid?.()&&realpathSync(path)===path,'private-directory');
  return path;
}
function privateJson(path:string){
  const s=lstatSync(path);
  requireFact(s.isFile()&&!s.isSymbolicLink()&&(s.mode&0o077)===0&&s.uid===process.getuid?.()&&realpathSync(path)===path&&s.size<64*1024,'private-json');
  return JSON.parse(readFileSync(path,'utf8')) as unknown;
}
function pinnedExecutable(path:string,expected:string){
  const p=realpathSync(path),s=lstatSync(p);
  requireFact(s.isFile()&&!s.isSymbolicLink()&&Boolean(s.mode&0o111)&&digest(readFileSync(p))===expected,'pinned-executable');
  return p;
}
function safeFile(path:string,value:unknown){writeFileSync(path,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});}
function noInheritedCredentials(){
  // Check variable names only. No values or actual auth contents read.
  requireFact(!Object.keys(process.env).some(k=>/^(?:ANTHROPIC|CLAUDE_CODE|CLAUDE_CONFIG_DIR|OPENAI|CODEX_HOME|RJMODEL|ULTRACLOUD|MODEL_HUB|GOOGLE|GEMINI|DEEPSEEK|AWS_|AZURE|SMARTDD_CLI_HOME|SSH_|GIT_CONFIG)/i.test(k)||/(?:_KEY|_TOKEN|_SECRET|_PASSWORD|_PROXY)$/i.test(k)),'clean-parent-environment');
}
type CallbackContext = {
  cfg:Omit<FixtureConfig,'localToken'>;runRoot:string;userData:string;
  db:ReturnType<typeof openDbClient>['db'];sqlite:ReturnType<typeof openDbClient>['sqlite'];secrets:SecretsStore;
  projects:ProjectService;capabilities:CapabilityService;workspace:ReturnType<typeof createAgentWorkspace>;
  store:ReturnType<typeof createAgentWorkspace>['store'];runs:ReturnType<typeof createAgentWorkspace>['runs'];
  agents:AgentService;providerService:ProviderService;resources:ResourceStore;profileService:NativeProfileQualificationService;
  provider:Awaited<ReturnType<ProviderService['connect']>>;profile:ReturnType<AgentService['saveConfig']>;target:BotNativeProfileTarget;
  qualificationReceipt:NonNullable<ReturnType<NativeProfileQualificationService['profileProof']>>;
  hostIdentity:{instanceId:string;pid:number;startedAt:string};processes:MacProcessIdentityReader;
  helperPath:string;capabilityBundlesPath:string;deferAfterWorkspaceClose(fn:()=>Promise<void>):void;
};
export type QualificationFixtureContext=CallbackContext;
function syntheticCipher(key:Buffer):SecretCipher{
  return {
    isAvailable:()=>true,
    encrypt(plain){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);const body=Buffer.concat([c.update(plain,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body]);},
    decrypt(value){const d=createDecipheriv('aes-256-gcm',key,value.subarray(0,12));d.setAuthTag(value.subarray(12,28));return Buffer.concat([d.update(value.subarray(28)),d.final()]).toString('utf8');},
  };
}
function count(sqlite:CallbackContext['sqlite'],table:'tasks'|'agent_tasks'|'capability_runs'|'bot_native_profile_probes'|'bot_work_runs'){
  return (sqlite.prepare('SELECT count(*) AS n FROM '+table).get() as {n:number}).n;
}

/** Execute by the coordinating controller only. No retry or alternate proof.
 * preflight permits ONLY synthetic connectivity plus externally rejected native
 * request, so a "verified" receipt is always failure in preflight mode.
 */
export async function runQualificationFixture(afterVerified?:(context:QualificationFixtureContext)=>Promise<void>){
  requireFact(process.platform==='darwin'&&process.env.ELECTRON_RUN_AS_NODE==='1','private-electron-node-runner');
  noInheritedCredentials();
  privateDir(SHARED);
  const configPath=process.env.WY_DEV117_HOST_CONFIG;
  requireFact(configPath&&isAbsolute(configPath)&&basename(configPath)==='config.json'&&dirname(dirname(configPath))===SHARED,'controller-private-config');
  const runRoot=privateDir(dirname(configPath));
  requireFact(/^(preflight|live)-host-qualification$/.test(basename(runRoot)),'new-run-root');
  const parsed=fixtureConfigSchema.safeParse(privateJson(configPath));
  requireFact(parsed.success,'controller-config-contract');
  const cfg=parsed.data;
  requireFact(basename(runRoot)===cfg.mode+'-host-qualification','run-mode');
  const marker=readySchema.safeParse(privateJson(join(runRoot,'ready.json')));
  requireFact(marker.success&&marker.data.identity===cfg.identity,'original-relay-ready');
  const endpoint=relayOrigin(marker.data.port);
  const runnerHome=privateDir(join(runRoot,'runner-home')),runnerTmp=privateDir(join(runRoot,'runner-tmp'));
  requireFact(process.env.HOME===runnerHome&&process.env.USERPROFILE===runnerHome&&(process.env.TMPDIR===runnerTmp||process.env.TMPDIR===runnerTmp+'/'),'runner-environment');
  requireFact(!process.env.ZDOTDIR&&!process.env.CLAUDE_CONFIG_DIR&&!process.env.NODE_OPTIONS,'runner-clean-config');
  const userData=join(runRoot,'userData'),dbPath=join(runRoot,'synthetic.sqlite'),groupRoot=join(userData,'bot-group-conversations');
  for(const p of [userData,dbPath,join(runRoot,'profile-witness.json'),join(runRoot,'launch-witness.json'),join(runRoot,'driver-safe-result.json'),join(runRoot,'qualification-evidence-safe.json')])
    requireFact(!existsSync(p),'never-reopen-an-original-root');
  const executable=pinnedExecutable(cfg.executable,PIN.executableSha256),helperPath=pinnedExecutable(cfg.helper,PIN.helperSha256);
  const capabilityBundlesPath=realpathSync(cfg.capabilityBundlesPath);
  requireFact(capabilityBundlesPath===cfg.capabilityBundlesPath&&lstatSync(capabilityBundlesPath).isDirectory(),'pinned-bundle-directory');
  const baseEnv=()=>({
    HOME:runnerHome,USERPROFILE:runnerHome,TMPDIR:runnerTmp,TMP:runnerTmp,TEMP:runnerTmp,
    PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',SHELL:'/bin/zsh',LANG:'en_US.UTF-8',
    XDG_CONFIG_HOME:join(runnerHome,'.config'),XDG_DATA_HOME:join(runnerHome,'.local','share'),XDG_CACHE_HOME:join(runnerHome,'.cache'),...privateProxyEnv,
  });
  mkdirSync(userData,{mode:0o700});mkdirSync(groupRoot,{mode:0o700});
  const version=execFileSync(executable,['--version'],{cwd:runnerHome,env:baseEnv(),encoding:'utf8',timeout:12000,stdio:['ignore','pipe','ignore'],maxBuffer:65536}).trim();
  requireFact(version===PIN.version+' (Claude Code)'||version===PIN.version,'actual-claude-version');
  const processes=new MacProcessIdentityReader(helperPath),self=processes.read(process.pid);
  requireFact(self?.pid===process.pid&&processes.state(self)==='running','physical-runner-identity');
  const hostIdentity={instanceId:randomUUID(),pid:self.pid,startedAt:self.startedAt};
  const report:Record<string,unknown>={
    schema:1,mode:cfg.mode,identity:cfg.identity,startedAt:new Date().toISOString(),sourceManifestSha256:PIN.sourceManifestSha256,hostContract:PIN.hostContract,
    nativeExecutableSHA256:PIN.executableSha256,nativeProcessIdentitySHA256:PIN.helperSha256,version,hostIdentity,
    syntheticSecretCipher:'AES-256-GCM transient key; no platform safeStorage; only random local token',
    relay:'exact private loopback Anthropic with local egress-deny proxy carrier; coordinator alone controls approved external transport',profileStartCount:0,preflightIsNotQualification:true,
  };
  const {localToken:_syntheticToken,...safeCfg}=cfg;
  const memKey=randomBytes(32);
  let client:ReturnType<typeof openDbClient>|undefined,
    workspace:ReturnType<typeof createAgentWorkspace>|undefined,profileService:NativeProfileQualificationService|undefined;
  let stage='open-fresh-db',failure:string|null=null;
  const afterClose:(()=>Promise<void>)[]=[];
  try{
    client=openDbClient(dbPath);
    const {sqlite,db}=client;
    report.appliedMigrationCount=runBundledMigrations(sqlite).length;
    const secrets=new SecretsStore(db,syntheticCipher(memKey)),agents=new AgentService(db,secrets),projects=new ProjectService(db,secrets);
    const capabilities=new CapabilityService({db,projects,secrets,userData});
    const resources=new ResourceStore(sqlite,userData,undefined,{processes});
    let connectivityAttempts=0;
    const guardedFetch:typeof fetch=async(input,init)=>{
      requireFact(exactRelayRequest(input,endpoint)&&init?.method==='POST','one-local-connectivity-endpoint');
      connectivityAttempts++;
      return fetch(input,{...init,redirect:'error'});
    };
    const providerService=new ProviderService(db,secrets,agents,{fetch:guardedFetch,timeoutMs:60000});
    workspace=createAgentWorkspace({sqlite,agents,providers:providerService,capabilities,userData,baseEnv,processes,host:hostIdentity,emitEvent(){},emitLive(){}});
    stage='actual-provider-connect';
    const providerInput:ProviderInput={name:'DEV115 independent loopback transport',preset:null,endpoints:{anthropic:endpoint},authType:'bearer',key:cfg.localToken,
      models:[{id:cfg.model,name:cfg.model,offline:false,contextWindow:400000,availability:{claude:'untested',codex:'untested'},claude:{reasoningLevels:['high'],defaultReasoning:'high'}}],
      recommended:{claude:cfg.model}};
    const provider=await providerService.connect(providerInput);
    report.connectivityAttempts=connectivityAttempts;
    requireFact(provider.endpoints.anthropic===endpoint&&provider.models.length===1&&provider.models[0].id===cfg.model&&provider.models[0].availability.claude==='available','actual-production-profile-connect');
    agents.recordTool({id:'dev117-exact-native-claude',kind:'claude',executable,version:PIN.version,installed:true,login:'none'});
    const profile=agents.saveConfig({name:'DEV117 original sandbox API profile',toolId:'dev117-exact-native-claude',source:'provider',providerId:provider.id,models:[cfg.model],defaultModel:cfg.model,isDefault:true,homeVisible:true});
    const target:BotNativeProfileTarget={kind:'profile',profileId:profile.id,model:cfg.model,effort:cfg.effort};
    const observed=observeBotProfile(agents,target,workspace.currentSubscriptionBinding);
    requireFact(observed.ready&&profile.available&&profile.source==='provider'&&profile.providerId===provider.id,'current-bound-profile-observation');
    const profileWitness={schema:1,identity:cfg.identity,mode:cfg.mode,profileId:profile.id,providerId:provider.id,
      revision:provider.identityRevision,providerRevision:provider.identityRevision,observationDigest:observed.digest,model:cfg.model,effort:cfg.effort};
    safeFile(join(runRoot,'profile-witness.json'),profileWitness);
    report.profile=profileWitness;
    let launchCount=0;
    const activeWorkspace=workspace;
    // Witness derives only from the unchanged production resolve+materialize return.
    // No mock/injection into the probe, ACL, role, capabilities, or evidence.
    const resolve:NativeProbeResolver=async(input)=>{
      requireFact(input.profileId===target.profileId&&input.model===target.model&&input.effort===target.effort,'original-qualification-target');
      privateDir(input.cwd);privateDir(dirname(input.cwd));
      requireFact(/^bot-native-probes\/probe-[A-Za-z0-9]{6}\/work$/.test(relative(userData,input.cwd)),'exact-private-probe-cwd');
      const launch=await activeWorkspace.resolveQualificationLaunch(input);
      privateDir(launch.stateRoot);
      requireFact(/^agents\/claude\/[a-f0-9]{32}$/.test(relative(userData,launch.stateRoot)),'exact-governed-state-root');
      requireFact(launch.driverId==='claude-sdk'&&launch.executable.path===executable&&launch.executable.version===PIN.version&&launch.model===cfg.model&&
        launch.compatibility.source==='provider'&&launch.compatibility.providerId===provider.id&&launch.compatibility.governedWorkIsolation===1&&
        launch.compatibility.extensions===false&&launch.settingSources?.length===0&&launch.extraArgs.length===0&&launch.env.CLAUDE_CONFIG_DIR===launch.stateRoot&&
        launch.env.HOME===join(launch.stateRoot,'home')&&launch.env.USERPROFILE===join(launch.stateRoot,'home')&&
        launch.env.ANTHROPIC_BASE_URL===endpoint&&(launch.env.ANTHROPIC_AUTH_TOKEN===cfg.localToken||launch.env.ANTHROPIC_API_KEY===cfg.localToken)&&
        Object.entries(privateProxyEnv).every(([k,v])=>launch.env[k]===v)&&
        !Object.keys(launch.env).some(k=>/^(?:OPENAI|RJMODEL|ULTRACLOUD|GEMINI|DEEPSEEK|AWS_|AZURE|SMARTDD_CLI_HOME|SSH_|CLAUDE_AUTOCOMPACT_PCT_OVERRIDE|CLAUDE_CODE_DISABLE_1M_CONTEXT)/i.test(k)),'actual-governed-runtime-boundary');
      launch.assertCurrent?.();
      requireFact(launchCount++===0,'single-original-probe-resolve');
      const witness={schema:1,identity:cfg.identity,profileId:input.profileId,providerId:provider.id,providerRevision:provider.identityRevision,
        model:input.model,effort:input.effort,cwd:input.cwd,stateRoot:launch.stateRoot,driverId:launch.driverId,actualVersion:launch.executable.version,
        nativeExecutableSHA256:PIN.executableSha256,materialized:true,envBoundToPrivateRelay:true,governedWorkIsolation:1};
      safeFile(join(runRoot,'launch-witness.json'),witness);report.launch=witness;
      return launch;
    };
    stage='construct-real-qualification-service';
    profileService=new NativeProfileQualificationService({store:workspace.store,runs:workspace.runs,agents,resolve,
      probeRoot:join(userData,'bot-native-probes'),groupRoot,resources,hostContract:cfg.hostContract,subscriptionBinding:workspace.currentSubscriptionBinding});
    const initial=profileService.status(target);
    report.initialStatus=initial;
    requireFact(initial.state==='unverified'&&initial.requestId===null&&profileService.profileProof(target)===null&&count(sqlite,'bot_native_profile_probes')===0,'no-preexisting-proof');
    const requestId=randomUUID(),request={target,requestId};
    stage='start-one-actual-native-qualification';
    report.requestId=requestId;report.profileStartCount=1;
    const start=profileService.start(request);report.start=start;
    requireFact(start.state==='running'&&start.requestId===requestId,'original-running-receipt');
    const deadline=Date.now()+(cfg.qualificationTimeoutMs??3300000);
    let receipt=profileService.receipt(request);
    while(receipt?.state==='running'&&Date.now()<deadline){await delay(250);receipt=profileService.receipt(request);}
    if(receipt?.state==='running'){
      // Abort/await the original only; never retry on unknown or substitute state.
      report.deadlineExpired=true;
      await profileService.close();
      receipt=profileService.receipt(request);
    }
    requireFact(receipt&&receipt.requestId===requestId&&receipt.state!=='running','bounded-original-receipt');
    report.receipt=receipt;report.liveStatus=profileService.status(target);report.resolveCount=launchCount;
    const row=sqlite.prepare('SELECT request_id,profile_id,model,effort,profile_digest,host_contract,state,evidence_digest,created_at,updated_at,invalidated_at,evidence_json FROM bot_native_profile_probes WHERE request_id=?').get(requestId) as {request_id:string;profile_id:string;model:string;effort:string;profile_digest:string;host_contract:string;state:string;evidence_digest:string|null;created_at:number;updated_at:number;invalidated_at:number|null;evidence_json:string|null}|undefined;
    requireFact(row&&row.request_id===requestId&&row.profile_id===target.profileId&&row.model===cfg.model&&row.effort===cfg.effort&&row.profile_digest===observed.digest&&row.host_contract===cfg.hostContract&&count(sqlite,'bot_native_profile_probes')===1,'original-persisted-profile-identity');
    const {evidence_json,...safeRow}=row;
    report.originalRow={...safeRow,evidencePresent:evidence_json!==null};
    const proof=profileService.profileProof(target);
    report.profileProof=proof;
    if(receipt.state==='verified'){
      // Synthetic preflight must never produce or consume a usable native qualification.
      requireFact(cfg.mode==='live','synthetic-preflight-cannot-qualify');
      requireFact(launchCount===1&&row.state==='verified'&&row.invalidated_at===null&&typeof evidence_json==='string'&&row.evidence_digest===receipt.proofDigest&&proof?.id===requestId&&proof.digest===row.evidence_digest,'original-real-proof-binding');
      const parsedEvidence=nativeProbeEvidenceSchema.safeParse(JSON.parse(evidence_json));
      requireFact(parsedEvidence.success,'actual-production-proof-schema');
      const ev=parsedEvidence.data;
      requireFact(botCanonicalDigest(ev)===row.evidence_digest&&ev.profileId===target.profileId&&ev.model===cfg.model&&ev.effort===cfg.effort&&ev.executableDigest===PIN.executableSha256&&ev.version===PIN.version,'actual-proof-digest-and-native-identity');
      safeFile(join(runRoot,'qualification-evidence-safe.json'),ev);
      report.nativeQualificationVerified=true;
      if(afterVerified){
        stage='approved-same-object-work-continuation';
        await afterVerified({cfg:safeCfg,runRoot,userData,db,sqlite,secrets,projects,capabilities,workspace,store:workspace.store,runs:workspace.runs,agents,
          providerService,resources,profileService,provider,profile,target,qualificationReceipt:proof,hostIdentity,processes,helperPath,capabilityBundlesPath,
          deferAfterWorkspaceClose(fn){afterClose.push(fn);}});
        report.afterVerifiedCompleted=true;
      }else report.afterVerifiedCompleted=false;
    }else{
      requireFact(['failed','unknown'].includes(receipt.state)&&!proof&&row.evidence_digest===null&&evidence_json===null,'failed-or-unknown-preserves-no-proof');
      report.nativeQualificationVerified=false;
      report.afterVerifiedCompleted=false;
    }
    stage='completed-original-observation';
  }catch(error){
    // Errors may have originated in SDK/HTTP; never print raw error or environment.
    failure=stage;
    report.failureStage=stage;
    report.failureClassification=error instanceof Error&&error.message.startsWith('dev117 fixture boundary: ')?error.message:'actual local service failed; raw diagnostics kept out of archive';
  }finally{
    const closed:Record<string,unknown>={};
    try{await profileService?.close();closed.qualification=true;}catch{closed.qualification=false;failure??='qualification-close';}
    try{await workspace?.closeAll();closed.workspace=true;}catch{closed.workspace=false;failure??='workspace-close';}
    closed.deferred=[];
    for(const callback of afterClose){try{await callback();(closed.deferred as boolean[]).push(true);}catch{(closed.deferred as boolean[]).push(false);failure??='work-service-close';}}
    if(client){
      try{
        const sqlite=client.sqlite;
        closed.quickCheck=sqlite.pragma('quick_check',{simple:true});
        const fk=sqlite.pragma('foreign_key_check') as unknown[];
        closed.foreignKeyViolationCount=fk.length;
        closed.counts={tasks:count(sqlite,'tasks'),agentTasks:count(sqlite,'agent_tasks'),capabilityRuns:count(sqlite,'capability_runs'),nativeProbeRows:count(sqlite,'bot_native_profile_probes'),workRuns:count(sqlite,'bot_work_runs')};
        closed.activeCapabilityRuns=(sqlite.prepare('SELECT count(*) AS n FROM capability_runs WHERE ended_at IS NULL').get() as {n:number}).n;
        requireFact(closed.quickCheck==='ok'&&fk.length===0&&closed.activeCapabilityRuns===0,'db-and-original-business-run-close');
        if(!afterVerified||report.afterVerifiedCompleted!==true){
          const counts=closed.counts as {workRuns:number;nativeProbeRows:number;capabilityRuns:number};
          if(!afterVerified)requireFact(counts.workRuns===0&&counts.capabilityRuns===0,'qualification-only-no-business-runs');
        }
      }catch{failure??='db-audit';}
      finally{try{client.close();closed.database=true;}catch{closed.database=false;failure??='db-close';}}
      closed.walPresent=existsSync(dbPath+'-wal');closed.shmPresent=existsSync(dbPath+'-shm');
    }
    memKey.fill(0);report.closed=closed;report.finishedAt=new Date().toISOString();report.failureStage=failure;
    safeFile(join(runRoot,'driver-safe-result.json'),report);
  }
  if(failure)throw Error('DEV117 fixture failed at '+failure);
  return report;
}
