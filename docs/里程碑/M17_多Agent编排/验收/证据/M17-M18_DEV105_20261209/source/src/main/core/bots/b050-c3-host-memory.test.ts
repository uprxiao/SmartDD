// M18-B050 C3 controlled native-reading integration. Exact DEV104 production HostTools/M14/SQLite for authorized local synthetic memories.
// A deliberately inert native-carrier fixture only; no App, real provider, real native launch, or persisted qualification.
// Portable extraction from the independently verified DEV100 E2 fixture; not a substitute for external/OS/E acceptance.
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,mkdtempSync,realpathSync,writeFileSync,rmSync,existsSync,readFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import * as schema from '../../db/schema';
import {AiProfileService} from '../ai/ai-profile-service';
import {SecretsStore} from '../../secrets';
import {migrateAgentProfiles} from '../ai/agent-migration';
import {installOfficialBotDistribution} from './official-seeds';
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import type {z} from 'zod';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {AgentTaskService} from '../agent/agent-task-service';
import {AgentRunService} from '../agent/agent-run-service';
import {DelegationService} from '../agent/delegation-service';
import {GitWorkspaces} from '../agent/git-workspaces';
import {Emitter,type DriverInstance,type DriverOpenOptions,type TurnInput,type TurnStatus,type AgentDriver} from '../agent/driver';
import {observeManagedNativeLaunch,type ManagedLaunchSource} from '../agent/managed-launch';
import {describeManagedTransport} from '../agent/managed-context';
import {isPersistedWorkOwnedTask,type ManagedWorkBoundary} from '../agent/managed-work-boundary';
import type {RunContext} from '../applications/run-registry';
import type {AgentService} from '../ai/agent-service';
import {ResourceStore} from '../applications/resource-store';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotWorkService} from './work-service';
import {BotActorService} from './actor-service';
import {BotPlanService} from './plan-service';
import {OfficialBotMethods} from './official-methods';
import {BotLaunchService} from './launch-service';
import {BotContentStore,botCanonicalDigest} from './content-store';
import {BotArtifactRepository} from './artifact-repository';
import {BotArtifactService} from './artifact-service';
import {BotAttemptService} from './attempt-service';
import {BotEvidenceService} from './evidence-service';
import {BotQualityService} from './quality-service';
import {BotResultService} from './result-service';
import {BotBudgetService} from './budget-service';
import {BotNativeQualification} from './native-qualification';
import {NativeProfileQualificationService} from './native-profile-qualification';
import {nativeProbeEvidenceSchema} from './native-profile-probe';
import {NativeDocumentWorkRuntime} from './native-document-work';
import {DocumentEvidenceAuthority} from './document-evidence-authority';
import {BotAdmissionService} from './admission-service';
import {M14BotResourceAuthority} from './m14-resource-authority';
import {BotWorkControl} from './work-control';
import {createBotControlController} from './control-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {BotPreparationService} from './preparation-service';
import {BotPrivateLeadWorkspace,documentWorkPolicyId} from './private-lead-workspace';
import {BotPrivateWorkspaceService} from './private-workspace';
import {M14ManagedTurnBudget,originalM14TurnTerminal} from './m14-budget-authority';
import {M14ResultAuthority} from './m14-result-authority';
import {M14TerminalResultConsumerAuthority} from './m14-terminal-result-consumer';
import {M14GitInputAuthority} from './m14-git-input-authority';
import {M14GitArtifactAuthority} from './m14-git-artifact-authority';
import {M14EvidenceAuthority,composeM14Evidence} from './m14-evidence-authority';
import {M14AttemptLifecycleAuthority} from './m14-attempt-lifecycle-authority';
import {BotContextRuntime} from './context-runtime';
import {BotHostTools} from './host-tools';
import {BotHostWorkRuntime} from './work-runtime';
import {BotMemoryService} from './memory-service';
import {createBotMemoryController} from './memory-controller';
import {BotMemoryRuntimeAuthority} from './memory-runtime-authority';
import type {BotConfigInput} from '@shared/bot-config';
import type {botPlanDocumentSchema,botPlanTaskSchema,BotPlanActor} from '@shared/bot-plan';
import {missingOutputSupplementInstruction} from '@shared/bot-execution';

// Same fixture on base where this module is genuinely absent.
const snapshotModule=import.meta.glob('./project-snapshot-inputs.ts',{eager:true})['./project-snapshot-inputs.ts'] as {BotProjectSnapshotInputs:new()=>any}|undefined;
const probe=vi.hoisted(()=>vi.fn());
vi.mock('./native-profile-probe',async original=>({...await original<typeof import('./native-profile-probe')>(),probeClaudeHostOnly:probe}));
const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const now=()=>Date.now();
type TaskInput=z.input<typeof botPlanTaskSchema>;
type PlanInput=z.input<typeof botPlanDocumentSchema>;
type Member=ReturnType<BotTeamService['getTeam']>['members'][number];
const selected={kind:'profile' as const,profileId:'fixture-qualified',model:'fixture-document-model',effort:'high'};
const noQualification={...selected,profileId:'fixture-unverified'};
const cleanups:(()=>Promise<void>)[]=[];
let rootBase:string;
const evidenceRoot=process.env.WILLYOU_B050_ROOT;
const checks:Array<{name:string;actual:unknown}>=[];
function evidence(name:string,actual:unknown){
 if(!evidenceRoot)throw Error('exact own evidence root required');checks.push({name,actual});
 writeFileSync(join(evidenceRoot,'evidence','B050-actual-stage-results.json'),JSON.stringify({schema:1,scope:'C3 controlled local carrier with actual production host/services; no real native binary/model/authority',testPid:process.pid,root:rootBase,completed:checks.length,checks},null,2)+'\n',{mode:0o600});
}
beforeEach(()=>{
 if(!evidenceRoot||realpathSync(evidenceRoot)!==evidenceRoot||!evidenceRoot.startsWith('/private/tmp/willyou-b050-dev104-controlled-')||realpathSync(tmpdir())!==join(evidenceRoot,'tmp')||realpathSync(process.cwd())!==join(evidenceRoot,'source')||existsSync(join(evidenceRoot,'evidence','B050-cleanup.json')))throw Error('fresh exact private B050 root only');
 rootBase=realpathSync(mkdtempSync(join(tmpdir(),'b050-actual-controlled-')));
 if(!rootBase.startsWith(join(evidenceRoot,'tmp')+'/'))throw Error('outside exact fresh root');
});
afterEach(async context=>{
 // Preserve the exact private synthetic data. Only close this fixture's own
 // production runtime and inert carrier; do not touch any external process.
 let cleanupError:unknown=null;
 try{for(const cleanup of cleanups.splice(0))await cleanup();}
 catch(e){cleanupError=e;throw e;}
 finally{
  if(evidenceRoot&&rootBase){const dbPath=join(rootBase,'userData','smartdd.db'),st=existsSync(dbPath)?statSync(dbPath):null;
   writeFileSync(join(evidenceRoot,'evidence','B050-cleanup.json'),JSON.stringify({scope:'exact own controlled fixture closure',root:rootBase,testPid:process.pid,state:context.task.result?.state??null,cleanupCompleted:cleanupError===null,cleanupErrorSHA:cleanupError?sha(String(cleanupError)):null,dataPath:dbPath,db:st?{dev:st.dev,ino:st.ino,size:st.size,sha256:sha(readFileSync(dbPath)),sidecars:['-wal','-shm','-journal'].filter(x=>existsSync(dbPath+x))}:null,actualApp:0,actualNativeProcess:0,externalRequests:0,privateRootRetained:true},null,2)+'\n',{mode:0o600});}
  probe.mockReset();vi.restoreAllMocks();rootBase='';
 }
});
const tmp=()=>{const data=join(rootBase,'userData');if(existsSync(data))throw Error('fresh test data only');mkdirSync(data,{mode:0o700});return realpathSync(data);};
const wait=async(fn:()=>unknown)=>vi.waitFor(fn,{interval:20,timeout:15000});

// Strictly controlled adapter events; this object never spawns an executable
// or talks to a model. The actual M14 Host consumes these normal event shapes.
let nextSyntheticPid=400000+process.pid*10;
class ControlledClaude implements DriverInstance{
 readonly driverId='claude-sdk' as const;readonly events=new Emitter();on=this.events.on.bind(this.events);
 options?:DriverOpenOptions;nativeId='';pid=++nextSyntheticPid;turns:TurnInput[]=[];exited=false;interrupts=0;
 async open(options:DriverOpenOptions){
  this.options=options;
  if(!options.managedContext)throw Error('fixture refuses ungoverned execution');
  this.nativeId=options.resumeNativeId??'synthetic-session:'+randomUUID();
  this.events.emit({type:'process',pid:this.pid});
  return {nativeId:this.nativeId,confirmed:true,defaultModel:selected.model,nativeSelection:{model:options.model??'',effort:options.managedEffort??''},
    managedContextTransport:describeManagedTransport(options.managedContext,'system-preset-append','sdk-options-issued')};
 }
 async startTurn(t:TurnInput){this.turns.push(t);const id=this.nativeTurn();this.events.emit({type:'turn.started',nativeTurnId:id,clientInputId:t.clientInputId});return {nativeTurnId:id};}
 nativeTurn(){return 'synthetic-turn:'+this.pid+':'+this.turns.length;}
 finish(text='Synthetic document work fixture',status:TurnStatus='completed'){
  const id=this.nativeTurn();this.events.emit({type:'item.completed',nativeItemId:'item:'+id,nativeTurnId:id,itemType:'assistant',payload:{content:[{type:'text',text}]}});
  this.events.emit({type:'turn.completed',nativeTurnId:id,status});
 }
 async respond(){throw Error('no synthetic permission responses');}
 async interrupt(){this.interrupts++;}
 async close(){this.exit();}
 exit(){if(!this.exited){this.exited=true;this.events.emit({type:'exit',code:0,signal:null});}}
}
function fixture(){
 const root=tmp(),projectDir=join(root,'project-A'),otherDir=join(root,'project-B'),state=join(root,'native-state'),syntheticBinary=join(root,'synthetic-native-identity');
 {
 for(const path of [projectDir,otherDir,state])mkdirSync(path,{mode:0o700});
 writeFileSync(join(projectDir,'project-only.txt'),'PROJECT ROOT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(join(otherDir,'project-only.txt'),'OTHER PROJECT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(syntheticBinary,'synthetic model executable identity only; never executed',{mode:0o600});}
 const db=new Database(join(root,'smartdd.db'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 {db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-qualified','Synthetic fixture','claude',1,2),('fixture-unverified','Unverified fixture','claude',1,2);");
 // Actual legitimate prior legacy default; never persist a fake native qualification.
 const appDb=drizzle(db,{schema}),neverCipher={isAvailable:()=>false,encrypt:()=>{throw Error('No secrets')},decrypt:()=>{throw Error('No secrets')}};
 const legacy=new AiProfileService(appDb,new SecretsStore(appDb,neverCipher));legacy.setDefault('fixture-unverified');expect(legacy.defaultProfileId()).toBe('fixture-unverified');
 const oldProfiles=db.prepare('SELECT * FROM ai_profiles ORDER BY rowid').all();
 const migrated=migrateAgentProfiles(appDb);expect(migrated.migrated).toEqual(['fixture-qualified']);expect(migrated.legacy).toEqual(['fixture-unverified']);expect(db.prepare('SELECT * FROM ai_profiles ORDER BY rowid').all()).toEqual(oldProfiles);expect(db.prepare('SELECT id,is_default FROM ai_profiles ORDER BY rowid').all()).toEqual([{id:'fixture-qualified',is_default:0},{id:'fixture-unverified',is_default:1}]);
 expect(db.prepare('SELECT count(*) FROM ai_providers').pluck().get()).toBe(0);expect(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
 const insertDir=db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)');
 insertDir.run('dir','project',projectDir,1,2);insertDir.run('other-dir','other',otherDir,1,2);}
 const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')}),methods=new OfficialBotMethods(db,root);methods.install();
 const works=new BotWorkService(db,join(root,'bot-work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}); // controlled test clock: sandbox uv_uptime EPERM
 const configurations=new BotConfigurationService(db,join(root,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(configurations,now,undefined,works.clock);
 const official=installOfficialBotDistribution(configurations,teams,methods);expect(official.templateIds).toHaveLength(6);
 const configuration:BotConfigInput={name:'Synthetic document member',description:'Controlled local fixture only',avatar:{kind:'initials',color:'#cccccc'},
  workTypeIds:[],roleKeys:['lead'],model:selected,skills:[],soul:'Only exact current materials',scope:'Only host-only private documents',sop:'Check evidence; never use raw project tools'};
 const templates=['lead','author','reviewer','consumer'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey]}}));
 const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const team=teams.createTeam({projectId:'project',name:'Synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const otherTeam=teams.createTeam({projectId:'other',name:'Other isolated team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const member=(role:string)=>team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
 const author=member('author');
 const driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>new ControlledClaude()};
 const epoch='B050-controlled-private-host:'+process.pid+':'+randomUUID();
 const runs=new AgentRunService({store,drivers:new Map([['claude-sdk',driver]]),
  processes:{read:pid=>({pid,startedAt:'controlled-birth-'+pid}),state:(_identity)=>'unknown'},host:{instanceId:epoch,pid:process.pid,startedAt:null}});
 const profileState={providerRevision:1};
 const agents={configs:()=>[selected,noQualification].map(m=>({id:m.profileId,kind:'claude',source:'provider',providerId:'fixture-provider',toolId:'fixture-tool',available:true,loggedOut:false,models:[m.model],defaultModel:m.model})),
  providers:()=>[{id:'fixture-provider',name:'Synthetic provider only',identityRevision:profileState.providerRevision,endpoints:{anthropic:'http://127.0.0.1:1'},models:[{id:selected.model,name:selected.model,availability:{claude:'available'},claude:{reasoningLevels:['high']}}]}],
  tools:()=>[{id:'fixture-tool',kind:'claude',installed:true,executable:syntheticBinary,version:'2.1.334'}]} as unknown as Pick<AgentService,'configs'|'providers'|'tools'>;
 const profile=(id:string)=>({profileId:id,driverId:'claude-sdk' as const,name:id,revision:'controlled-profile-revision',available:[selected.profileId,noQualification.profileId].includes(id),
   trustedRead:true,models:[selected.model]});
 const sourceBase={driverId:'claude-sdk' as const,profileId:selected.profileId,model:selected.model,managedEffort:selected.effort,
  tier:'ask' as const,readOnly:true,executable:{path:syntheticBinary,version:'2.1.334'},stateRoot:state,compatibility:{source:'provider',extensions:false,governedWorkIsolation:1},
  env:{HOME:state},settingSources:[] as ('local'|'project'|'user')[],extraArgs:[] as string[]};
 const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'claude-sdk',resolveLaunch:async input=>({
  ...sourceBase,profileId:input.profileId,model:selected.model,
  // A deliberately synthetic bridge descriptor only; verify callback checks
  // this controlled effective shape. No process, socket or bridge is opened.
  integrate:async()=>({mcpServers:{'fixture-host-only':{command:syntheticBinary,args:[]}}}),
 })});
 const businessBusy=new Set<string>();
 const git=new GitWorkspaces({store,home:root,command:async()=>{throw Error('Controlled document fixture forbids project commands');}});
 const delegations=new DelegationService({store,runs,tasks,git,roots:id=>{const t=store.task(id);return t?[t.cwd]:[];},
  profile,profiles:()=>[profile(selected.profileId),profile(noQualification.profileId)],project:id=>({id:id??'none',name:'Synthetic project'}),
  drained:async runId=>!businessBusy.has(runId)});
 const actors=new BotActorService(works,teams,actor=>{
  const run=runs.active(actor.runId);return !!run&&!run.closing&&!run.userStop&&run.taskId===actor.taskId&&run.turnId===actor.turnId&&run.bindingId===actor.nativeBindingId&&run.generation===actor.generation;
 });
 const plans=new BotPlanService(works,teams,actors,now,methods);
 const content=new BotContentStore(db,join(root,'bot-work-content')),repo=new BotArtifactRepository(db,content,plans);
 const attempts=new BotAttemptService(works,actors,plans,content,repo,undefined,now,store);
 const gitInputs=new M14GitInputAuthority({store,attempts,artifacts:repo,plans});attempts.attachGitInputs(gitInputs);
 const artifacts=new BotArtifactService(attempts,repo,new M14GitArtifactAuthority(store)),evidence=new BotEvidenceService(attempts,repo);
 artifacts.attachGitInputs((row,proof)=>gitInputs.verifyCandidate(row,proof));
 evidence.attachDeferredMissing((row,target,paths)=>gitInputs.verifyMissing(row,target,paths));
 const quality=new BotQualityService(attempts,repo,evidence,actors,plans),budget=new BotBudgetService(works,new M14ManagedTurnBudget(store));
 const privateLeads=new BotPrivateLeadWorkspace(join(root,'bot-private-leads'),store);
 const privateWorkspaces=new BotPrivateWorkspaceService(join(root,'bot-private-attempts'),db,attempts,plans);
 // Controlled qualification for prior local fixture preparation only.
 // Never persist synthetic native qualification into the actual App store.
 const controlledQualificationOnlyDb=new Database(':memory:');runBundledMigrations(controlledQualificationOnlyDb);
 const controlledQualificationOnlyStore=new AgentStore(controlledQualificationOnlyDb);
 const profiles=new NativeProfileQualificationService({store:controlledQualificationOnlyStore,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in B050 fixture');}),probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
 // Only this final provider/bridge projection proof is controlled here; actual
 // profile proof, runtime observation, actor, current bytes and all Work service
 // checks remain production. Record the exact launch options rather than trust
 // a permissive unconditional authorization.
 vi.spyOn(profiles,'verifyHostOnlyProjection').mockImplementation((target,project,owns,tools,spec,cap,observed,options)=>{
  const row=store.run(observed.runId),task=row&&store.task(row.task_id);
  return !!row&&!!task&&row.task_id===task.id&&task.project_id===project&&owns(row.task_id)&&
    row.binding_id===observed.bindingId&&row.generation===observed.generation&&
    options.cwd===target.root&&observed.target.cwd.path===target.root&&observed.target.cwd.device===target.device&&observed.target.cwd.inode===target.inode&&
    options.tier==='ask'&&options.readOnly===true&&!options.textOnly&&options.model===target.model.model&&
    (options.managedEffort??null)===target.model.effort&&options.settingSources?.length===0&&
    options.managedContext?.payloadDigest===spec.payloadDigest&&!options.hostBusinessCli&&!options.hostBusinessInstructions&&
    !options.projectContextMcp&&!options.browserMcp&&!options.nativeProjectSkillRoots?.length&&!options.skillRoots?.length&&!options.plugins?.length&&
    Array.isArray(options.managedMcpTools)&&botCanonicalDigest(options.managedMcpTools)===botCanonicalDigest(tools)&&
    capabilityMatches(cap,observed)&&Object.keys(options.mcpServers??{}).join(',')==='fixture-host-only';
 });
 const documentEvidence=new DocumentEvidenceAuthority({attempts,plans,actors,artifacts:repo});
 const native=new NativeDocumentWorkRuntime({store,runs,works,teams,actors,plans,attempts,methods,budget,profiles,privateLeads,privateWorkspaces,documentEvidence,...(snapshotModule?{projectInputs:new snapshotModule.BotProjectSnapshotInputs()}:{}),
  businessBusy:id=>businessBusy.has(id)||delegations.businessBusy(id)});
 const qualification=new BotNativeQualification({agents,registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})},methods,plans,budget},native);
 const preparation=new BotPreparationService({store,tasks,works,teams,actors,privateLeads},qualification.preparation);
 const resource=new M14BotResourceAuthority(store,delegations.queue,qualification.resources,()=>[],input=>gitInputs.admission(input));
 const admissions=new BotAdmissionService(store,delegations.queue,actors,plans,attempts,quality,budget,epoch,resource);
 const lifecycle=new M14AttemptLifecycleAuthority(store,delegations.queue,admissions);
 const results=new BotResultService(works,attempts,new M14ResultAuthority(store,new M14TerminalResultConsumerAuthority(store,lifecycle).verify));
 quality.attachMissingOutputResults(results);
 const runtime=new BotContextRuntime({store,runs,actors,teams,works,plans,attempts,artifacts:repo,admissions,officialMethods:methods,quality,lifecycle,privateWorkspaces,privateLeads},qualification.context);
 attempts.attachAuthority(runtime);
 evidence.attachAuthority(composeM14Evidence(new M14EvidenceAuthority(store),qualification.evidence));
 const memoryAuthority=new BotMemoryRuntimeAuthority({actors,runtime,plans,artifacts:repo,attempts,evidence,quality});
 const memory=new BotMemoryService(db,join(root,'bot-memory-content'),memoryAuthority);
 const hostRuntime=new BotHostWorkRuntime({store,runs,tasks,delegations,plans,admissions,attempts,budget,quality,results,memory,memoryAuthority},qualification.control);
 const hostTools=new BotHostTools({actors,runs,runtime,plans,attempts,artifacts,evidence,quality,results,delegations,memory,workRuntime:hostRuntime,privateWorkspaces,documentEvidence});
 const control=new BotWorkControl(works,plans,admissions,quality,hostRuntime);
 hostRuntime.attachControl(control);control.attachDecisionListener(receipt=>hostRuntime.decision(receipt));
 const launches=new BotLaunchService(works,teams,qualification.launch);launches.attachAcceptedListener(id=>hostRuntime.accepted(id));
 const boundary:ManagedWorkBoundary={isManagedTask:id=>actors.isManagedTask(id),isWorkOwnedTask:id=>isPersistedWorkOwnedTask(db,id),
  claim:(id,turn)=>admissions.tryClaim(id,turn).granted,hasCurrentClaim:id=>admissions.hasCurrentClaim(id),
  canWakeRearmedOriginal:(id,t,d)=>!db.prepare('SELECT 1 FROM bot_group_conversations WHERE task_id=?').get(id)&&admissions.canWakeRearmedOriginal(id,t,d),
  readOnlyTask:id=>native.isPrivateTask(id),contextForLaunch:(id,exe,observation)=>runtime.contextForLaunch(id,exe,observation),
  conflictsWithIdentity:(id,identity)=>admissions.conflictsWithIdentity(id,identity),beforeNativeIssue:(id,turn,run,choice)=>{if(!runtime.verifyIssue(id,run))throw Error('original effective host-only scope not verified');return admissions.beforeNativeIssue(id,turn,run,choice);}};
 tasks.attachManagedWork(boundary);delegations.attachManagedWork(boundary);
 cleanups.push(async()=>{
  businessBusy.clear();await hostRuntime.close();await delegations.close();
  await runs.closeAll();await new Promise(r=>setTimeout(r,25));await profiles.close();
  expect(db.prepare('SELECT count(*) FROM bot_native_profile_probes').pluck().get()).toBe(0);
  controlledQualificationOnlyDb.close();db.close();
 });
 async function qualify(){
  const model=selected,source:ManagedLaunchSource={...sourceBase,cwd:projectDir};
  const observation=observeManagedNativeLaunch(source);
  const guard=(n:number)=>({forwarded:n,generationForwarded:n,requestGuardRejected:0,rejected:0,lastGenerationStatus:200,lastGenerationRequest:{ready:true,roleExact:true,hostToolsOnly:true,currentEntryPresent:true,modelMatches:true,effortMatches:true,model:model.model,effort:model.effort}});
  const session='controlled-native-session',boundary=(trigger:'automatic'|'manual',t:number)=>({trigger,nativeSessionId:session,nativeTurnId:'t'+t,nativeEventKey:'key'+t,preTokens:400000,postTokens:50000});
  const e=nativeProbeEvidenceSchema.parse({schema:1,driverId:'claude-sdk',profileRuntimeFingerprint:observation.profileRuntimeFingerprint,executableDigest:observation.executableDigest,version:observation.version,sourceConfigurationDigest:observation.configurationDigest,roleBundleDigest:sha('controlled role'),payloadDigest:sha('controlled payload'),profileId:model.profileId,model:model.model,effort:model.effort,nativeSessionId:session,
   automatic:boundary('automatic',4),manual:boundary('manual',5),postEventReads:true,effectBeforeCurrentDenied:true,invalidatedPriorRead:false,restoredSession:true,pageCount:4,
   turns:[1,2,3,4,5,6,7].map(t=>({turnId:'host'+t,nativeTurnId:t===7?'t1':'t'+t,generation:t===7?2:1,guard:guard(t===7?1:t),toolCatalog:sha('tools')})),
   submissions:[3,4,6,7].map(t=>({ref:'ref'+t,roleDigest:sha('role'),delta:t===6?0:t===7?1:-1,verdict:t===6?'match':'mismatch',nativeSessionId:session,nativeTurnId:t===7?'t1':'t'+t,generation:t===7?2:1,receiptId:'receipt'+t})),readReceipts:Array.from({length:12},(_,i)=>sha('read'+i)),originalExits:[true,true],createdAt:123});
  probe.mockResolvedValue(e);const r={target:model,requestId:randomUUID()};expect(profiles.start(r).state).toBe('running');await wait(()=>expect(profiles.status(model).state).toBe('verified'));expect(profiles.profileProof(model)?.digest).toBe(botCanonicalDigest(e));return r;
 }
 function draft({other=false,ordinaryTaskId,confirmed=false,directoryId,title='A028 synthetic Count 17',markdown='Only synthetic host materials. Exact number is 17.'}:{other?:boolean;ordinaryTaskId?:string;confirmed?:boolean;directoryId?:string;title?:string;markdown?:string}={}){
  const t=other?otherTeam:team,d=works.createDraft({projectId:other?'other':'project',teamId:t.id,
    origin:ordinaryTaskId?{kind:'task',taskId:ordinaryTaskId}:{kind:'group',groupId:t.groupId},directoryId:directoryId??(other?'other-dir':'dir'),clientRequestId:randomUUID(),
    requirement:{title,markdown,workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'Current document states 17'}],attachments:[]}});
  return confirmed?confirm(d):d;
 }
 const scope=(w:ReturnType<BotWorkService['getWork']>)=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin});
 const confirm=(w:ReturnType<BotWorkService['getWork']>)=>works.confirmRequirement({...scope(w),revisionId:w.requirement.id,contentDigest:w.requirement.digest});
 const task=(w:ReturnType<BotWorkService['getWork']>,member:Member=author,override:Partial<TaskInput>={}):TaskInput=>({
  kind:'task',id:'one',stageId:'phase',ownerInstanceId:member.id,roleKey:member.revision.config.roleKeys[0],goal:'Construct the requested private document',
  dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:w.requirement.id,digest:w.requirement.digest}],
  outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:documentWorkPolicyId,workspace:'private-work-documents',paths:[]},
  methods:[],
  validation:[{key:'check',criterionIds:['AC1'],expected:'Exact count 17',documentCheck:{kind:'section-text',outputKey:'out',section:'result',match:'contains',text:'Count: 17'}}],
  failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'block'},...override});
 const doc=(w:ReturnType<BotWorkService['getWork']>,entries:PlanInput['entries']=[task(w)],override:Partial<PlanInput>={}):PlanInput=>({
  requirement:{revisionId:w.requirement.id,digest:w.requirement.digest},stages:[{id:'phase',title:'Document work only'}],entries,checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'Fixture governed document',baseRevisionId:null,revisionReason:null,...override});
 function launchInput(w:ReturnType<BotWorkService['getWork']>,plan:ReturnType<BotPlanService['submitPlan']>){
  if(!plan.digest||!w.confirmation)throw Error('original candidate/confirmation unavailable');
  return {...scope(w),clientRequestId:randomUUID(),requirementRevisionId:w.requirement.id,requirementDigest:w.requirement.digest,confirmationId:w.confirmation.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest},previousRejectedReceiptId:null};
 }
 function source(taskId:string):BotPlanActor{const run=runs.runForTask(taskId);if(!run?.turnId)throw Error('original controlled current M14 turn missing');return {taskId,runId:run.runId,turnId:run.turnId};}
 function instance(taskId:string){const run=runs.runForTask(taskId);if(!run)throw Error('controlled run absent');return run.instance as ControlledClaude;}
 const signal=new AbortController().signal;
 async function call(taskId:string,name:string,args:Record<string,unknown>={}){
  const run=runs.runForTask(taskId);if(!run)throw Error('no actual controlled M14 run');
  // This adapter supplies the original active Run to the actual HostTools
  // entry (not a renderer IPC/network/OS native session).
  return hostTools.call({run:{taskId,runId:run.runId},signal} as unknown as RunContext,name,args,signal) as Promise<any>;
 }
 async function readAll(taskId:string,includeOptional=false){
  const current=await call(taskId,'wy_work_context');
  const bodies:Record<string,Buffer>={};
  for(const input of current.inputs){if(input.required===false&&!includeOptional)continue;let next:number|null=0;const chunks:Buffer[]=[];
   while(next!==null){const page=await call(taskId,'wy_work_input',{ref:input.ref,offset:next});chunks.push(Buffer.from(page.base64,'base64'));next=page.nextOffset;}
   bodies[input.ref]=Buffer.concat(chunks);expect(sha(bodies[input.ref])).toBe(input.digest);
  }return {current,bodies};
 }
 const count=(table:string)=>Number(db.prepare('SELECT count(*) FROM '+table).pluck().get()); // fixed test-only table identifiers
 const actualStarted=async(taskId:string)=>{await wait(()=>expect(runs.runForTask(taskId)?.turnId).toBeTruthy());await wait(()=>expect(store.turn(source(taskId).turnId)?.status).toBe('started'));return source(taskId);};
 async function start(w:ReturnType<typeof draft>){
  const r=preparation.start(scope(w));expect(r.state).toBe('queued');expect(r.taskId).toBeTruthy();
  await actualStarted(r.taskId!);return r.taskId!;
 }
 async function submit(w:ReturnType<typeof draft>,taskId:string,document:PlanInput=doc(w)){
  await readAll(taskId);
  return await call(taskId,'wy_work_submit_plan',{workId:w.id,clientRequestId:randomUUID(),document}) as ReturnType<BotPlanService['submitPlan']>;
 }
 const settleInput=(prepared:ReturnType<BotLaunchService['prepareWork']>,w:ReturnType<typeof draft>)=>({...scope(w),clientRequestId:prepared.clientRequestId,intentDigest:prepared.intentDigest,prepareId:prepared.prepareId});
 const finish=async(taskId:string,textOrStatus:string='completed',explicitStatus?:TurnStatus)=>{
  const old=source(taskId);const statuses=['completed','failed','unknown','canceled','interrupted'];
  const status:TurnStatus=explicitStatus??(statuses.includes(textOrStatus)?textOrStatus as TurnStatus:'completed');
  const text=statuses.includes(textOrStatus)&&explicitStatus===undefined?'Controlled exact synthetic result':textOrStatus;
  instance(taskId).finish(text,status);
  await wait(()=>expect(store.turn(old.turnId)?.status).toBe(status));return old;
 };
 const admission=(w:ReturnType<typeof draft>,taskId:string,turnId:string)=>admissions.listForWork(w.id).find(row=>row.input.taskId===taskId&&row.input.turnId===turnId);
 async function accepted(w:ReturnType<typeof draft>,taskId:string,plan:ReturnType<BotPlanService['submitPlan']>){
  const original=source(taskId);await finish(taskId);
  await wait(()=>expect(admission(w,taskId,original.turnId)?.state).toBe('released'));
  const input=launchInput(w,plan),prepared=launches.prepareWork(input);
  expect(prepared.state).toBe('prepared');const a=launches.acceptWork(settleInput(prepared,w));expect(a.state).toBe('accepted');
  return {input,prepared,a,runId:a.run!.id,original};
 }
 return {db,store,works,author,team,otherTeam,member,otherMember:(role:string)=>otherTeam.members.find(m=>m.revision.config.roleKeys.includes(role))!,memory,memoryAuthority,runtime,hostRuntime,runs,tasks,actors,plans,attempts,repo,quality,budget,admissions,privateWorkspaces,results,control,qualify,draft,confirm,task,doc,source,call,readAll,count,actualStarted,start,submit,finish,admission,accepted,native};
}
function capabilityMatches(cap:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[5],o:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[6]){
 return cap.driverId===o.target.driverId&&cap.version===o.target.version&&cap.configurationDigest===o.target.configurationDigest&&cap.executableDigest===o.target.executableDigest;
}

type F=ReturnType<typeof fixture>;
const metadata=(current:{markdown:string})=>JSON.parse(current.markdown.slice(current.markdown.indexOf('\n\n')+2)).metadata;
const effectCount=(f:F,task:string,action:string)=>Number(f.db.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' AND json_extract(payload,'$.source')='before-effect' AND json_extract(payload,'$.action')=?").pluck().get(task,action));
const reserveInput=(f:F,runId:string,nodeKey:string,description='Use exact approved synthetic document')=>{
 const node=f.plans.hostNode(runId,nodeKey).node;
 return {workRunId:runId,node:node.contract.ref,contractDigest:node.row.contract_digest,instruction:description};
};
async function childFor(f:F,leadId:string,runId:string,nodeKey='one'){
 const input=reserveInput(f,runId,nodeKey);await f.readAll(leadId);
 const a=await f.call(leadId,'wy_work_prepare_attempt',input);await f.readAll(leadId);
 const dispatched=await f.call(leadId,'wy_work_dispatch',{attemptId:a.id}),childId=dispatched.childTaskId;
 expect(childId).toBeTruthy();expect(childId).not.toBe(leadId);await f.actualStarted(childId);
 return {input,a,dispatched,childId,source:f.source(childId)};
}
async function submittedDocument(f:F,taskId:string,attemptId:string,result:string){
 await f.readAll(taskId);
 return f.call(taskId,'wy_work_submit_artifact',{attemptId,clientRequestId:'original-document-output',outputKey:'out',
  sections:{goal:'Only approved synthetic host input.',result,evidence:'Original immutable text fixture only',limits:'No supplier or software test'},gitCandidate:null});
}
async function checkedDocument(f:F,taskId:string,attemptId:string,key='original-document-check'){
 await f.readAll(taskId);
 const input={attemptId,clientRequestId:key,kind:'validation',validationKey:'check'};
 return {input,receipt:await f.call(taskId,'wy_work_verify_document',input)};
}


const plainRows=(f:F,sql:string,...args:any[])=>f.db.prepare(sql).all(...args);
const rowFor=(f:F,id:string)=>f.attempts.row(id);
async function waitSettled(f:F,w:ReturnType<F['draft']>,id:string,state:string){
 await wait(()=>{
  const row=rowFor(f,id);
  expect(row.state).toBe(state);
  expect(row.settled_at).not.toBeNull();
  expect(row.agent_turn_id).toBeTruthy();
  expect(f.admission(w,row.agent_task_id!,row.agent_turn_id!)?.state).toBe('released');
  expect(f.db.prepare('SELECT notified_at FROM agent_delegation_attempts WHERE attempt_id=?').pluck().get(row.agent_attempt_id)).toBeTruthy();
 });
 return rowFor(f,id);
}
async function readResultPart(f:F,lead:string,resultId:string,part:any){
 const chunks:Buffer[]=[];let next:number|null=0,count=0;while(next!==null){
  const page=await f.call(lead,'wy_work_result_part',{resultId,ref:part.ref,offset:next});
  expect(page.offset).toBe(next);expect(page.digest).toBe(part.digest);chunks.push(Buffer.from(page.base64,'base64'));next=page.nextOffset;count++;
 }
 const buf=Buffer.concat(chunks);expect(buf.length).toBe(part.bytes);expect(sha(buf)).toBe(part.digest);return {buf,count};
}
function safeReadAllCounts(f:F){
 return {nativeActive:f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get(),openUnknownTurns:f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get(),
  queuedUnknownAdmissions:f.db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')").pluck().get(),nonterminalWorkRuns:f.db.prepare('SELECT count(*) FROM bot_work_runs WHERE ended_at IS NULL').pluck().get(),
  pendingPrepared:f.db.prepare("SELECT count(*) FROM bot_launch_preparations WHERE state='prepared'").pluck().get(),queuedDelegations:f.db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get(),nativeProbe:f.count('bot_native_profile_probes'),providers:f.count('ai_providers'),secrets:f.count('app_secrets'),directoryQueue:f.count('agent_directory_queue')};
}
async function observeNotice(f:F,lead:string,key:string){
 await wait(()=>{const r=f.runs.runForTask(lead);expect(r?.turnId).toBeTruthy();expect(f.store.turn(r!.turnId!)?.client_input_id).toBe(key);expect(f.store.turn(r!.turnId!)?.status).toBe('started');});
 const source=f.source(lead);await f.readAll(lead);const list=await f.call(lead,'wy_work_result_list'),item=list.results.find((v:any)=>'result-'+v.proof.key.attemptId===key);
 expect(item).toBeTruthy();expect(item.state).toBe('consumed');
 const manifest=await f.call(lead,'wy_work_result_manifest',{resultId:item.id});expect(manifest.parts.length).toBeGreaterThan(0);
 const reads=[];for(const part of manifest.parts){const receipt=await readResultPart(f,lead,item.id,part);reads.push({ref:part.ref,digest:part.digest,bytes:receipt.buf.length,pages:receipt.count});}
 return {source,key,actualResult:item.proof.key,manifest:{resultId:manifest.resultId,parts:manifest.parts},reads};
}


async function finishAndClose(f:F,w:ReturnType<F['draft']>,taskId:string,text:string){
 const ended=await f.finish(taskId,text);
 await wait(()=>expect(f.admission(w,taskId,ended.turnId)?.state).toBe('released'));
 const idle=f.runs.runForTask(taskId);
 if(idle){expect(idle.turnId).toBeNull();await f.runs.close(idle.runId);}
 await wait(()=>expect(f.db.prepare("SELECT count(*) FROM capability_runs WHERE task_id=? AND ended_at IS NULL").pluck().get(taskId)).toBe(0));
 return ended;
}

// Only the already approved local-user controller path is exercised. No
// impersonation of another user, no rejected permission action or foreign
// ref lookup. This is real product I, not an Electron/UI action.
function trustedMemory(f:F){
 const handlers=new Map<string,(event:any,...args:any[])=>unknown>(),local={kind:'b050-test-local-user-authorized'};
 const router=createBotMemoryController(f.memory,e=>(e as unknown)===local);
 registerRPCRouter({botMemory:router},{handle:(key:string,fn:any)=>handlers.set(key,fn)} as never);
 return (method:string,input:any)=>{const handler=handlers.get('botMemory.'+method);if(!handler)throw Error('exact trusted memory controller action missing');return handler(local,input) as any;};
}
function safeActor(f:F,taskId:string){
 const s=f.source(taskId),a=f.actors.resolve(s),t=f.store.turn(s.turnId),r=f.store.run(s.runId);
 expect(t?.status).toBe('started');expect(r?.task_id).toBe(s.taskId);
 expect(a.taskId).toBe(s.taskId);expect(a.runId).toBe(s.runId);expect(a.turnId).toBe(s.turnId);
 return {projectId:a.projectId,teamId:a.teamId,memberId:a.memberId,workId:a.workId,workRunId:a.workRunId,phase:a.phase,nodeKey:a.nodeKey,taskId:s.taskId,runId:s.runId,turnId:s.turnId,actorBindingId:a.bindingId,nativeBindingId:a.nativeBindingId,generation:a.generation};
}
const policyText='B050 本轮合成登记规则：纸盒编号须由本轮明确确认；此记忆不授予执行、文件或外部权限。';
const policyDraft={title:'B050 独立合成登记规则',category:'policy' as const,markdown:policyText};
// Complete the own benign controlled document task and its original notice,
// then ask the REAL host delivery gate. No actual provider, file command,
// software project mutation or fabricated task completion is used. The inert
// carrier reports its terminal; production keeps the real durable lifecycle.
async function ownDocumentWork(f:F,member:Member,title:string,other:boolean,during:(own:{lead:string;child:Awaited<ReturnType<typeof childFor>>;work:ReturnType<F['draft']>;runId:string})=>Promise<unknown>){
 const draft=f.draft({other,title,markdown:'本轮合法独立合成文档：只从当前已确认输入记录 Count: 17。不运行项目命令。'});
 const lead=await f.start(draft),work=f.confirm(draft),plan=await f.submit(work,lead,f.doc(work,[f.task(work,member)]));
 expect(plan.state).toBe('validated');const launch=await f.accepted(work,lead,plan),runId=launch.runId;await f.actualStarted(lead);
 const child=await childFor(f,lead,runId),leadActor=safeActor(f,lead),actor=safeActor(f,child.childId);
 expect(actor.memberId).toBe(member.id);expect(actor.workRunId).toBe(runId);expect(leadActor.memberId).not.toBe(actor.memberId);
 evidence(title+'/actual-controlled-admitted-original-identities',{workId:work.id,runId,lead:leadActor,child:actor,actualAttemptId:child.a.id,actualM14Admission:f.admission(work,child.childId,actor.turnId)?.id,scope:'current Host/SQLite; test-only inert carrier, no actual native qualification'});
 const actual=await during({lead,child,work,runId});
 const produced=await submittedDocument(f,child.childId,child.a.id,'Count: 17');
 const checked=await checkedDocument(f,child.childId,child.a.id,'b050-synthetic-document-'+randomUUID());
 expect(checked.receipt.proof.observations).toMatchObject([{kind:'validation',key:'check',status:'pass'}]);
 await f.readAll(child.childId);const registration=await f.call(child.childId,'wy_work_register_evidence',{attemptId:child.a.id,operationRef:checked.receipt.operationRef});
 const ended=await f.finish(child.childId,'Controlled local document result, original member and actual host evidence complete.');expect(ended).toEqual(child.source);
 const terminal=await waitSettled(f,work,child.a.id,'completed');expect(f.attempts.terminalVerified(terminal)).toBe(true);
 expect(f.quality.nodeGate(runId,'one').status).toBe('PASS');expect(f.quality.deliveryReadiness(runId).ready).toBe(true);
 const idle=f.runs.runForTask(child.childId);if(idle){expect(idle.turnId).toBeNull();await f.runs.close(idle.runId);}
 const resultKey='result-'+terminal.agent_attempt_id;
 await wait(()=>expect(f.store.queuedTurns(lead).some(t=>t.client_input_id===resultKey)).toBe(true));
 await f.finish(lead,'Original local dispatcher turn complete; consume the own actual result next.');
 const notice=await observeNotice(f,lead,resultKey);expect(notice.actualResult).toMatchObject({taskId:child.childId,attemptId:terminal.agent_attempt_id,resultRevision:1});
 await f.readAll(lead);const delivered=await f.call(lead,'wy_work_request_delivery',{clientRequestId:'b050-delivery-'+randomUUID(),summary:'Only the own synthetic document and its deterministic actual host evidence; no external action.'});
 expect(delivered.state).toBe('awaiting-original-drain');const finalLead=await finishAndClose(f,work,lead,'Own original delivery request complete, no additional work.');
 await wait(()=>expect(f.plans.hostRun(runId).run.state).toBe('delivered'));
 const rows=f.results.list(runId);expect(rows).toHaveLength(1);expect(rows[0]).toMatchObject({state:'consumed',proof:{key:{taskId:child.childId,attemptId:terminal.agent_attempt_id,resultRevision:1}}});
 const ownAdmissions=f.admissions.listForWork(work.id);expect(ownAdmissions.every(a=>a.state==='released'&&a.drain?.nativeSafe&&a.drain?.descendantsSafe&&a.drain?.businessSafe&&a.drain?.admissionFrozen)).toBe(true);
 const result={actual,workId:work.id,runId,role:actor,leadFinal:finalLead,childAttempt:terminal.id,artifact:produced.ref,actualEvidenceId:registration.id??null,operationRef:checked.receipt.operationRef,actualOriginalResult:notice.actualResult,deliveryReceipt:delivered.receiptId,deliveryState:'delivered',admissions:ownAdmissions.map(x=>({id:x.id,state:x.state,taskId:x.input.taskId,turnId:x.input.turnId,drain:x.drain}))};
 evidence(title+'/actual-own-work-terminal-and-drain',result);return result;
}

it('B050 exact C3 controlled native read through real M14 HostTools and trusted user publication',async()=>{
 const f=fixture();await f.qualify();expect(f.count('bot_native_profile_probes')).toBe(0);
 const user=trustedMemory(f),scope={projectId:'project',teamId:f.team.id},privateScope={...scope,owner:{kind:'private',instanceId:f.author.id}},teamScope={...scope,owner:{kind:'team'}};
 const original=user('create',{...privateScope,clientRequestId:'b050-own-policy-'+randomUUID(),memory:policyDraft});
 expect(original.owner).toEqual({kind:'private',instanceId:f.author.id});expect(original.revision.memory).toEqual(policyDraft);expect(original.state).toBe('active');
 // The policy is a legitimate explicit local-user draft. It is not fabricated
 // as an automatic verified-work experience; the real rule proposal is by A.
 expect(original.revision.source.kind).toBe('user');
 evidence('B050/local-user-own-policy-source',{id:original.id,revisionId:original.revision.id,digest:original.revision.digest,markdownSHA:sha(policyText),owner:original.owner,scope,source:original.revision.source});
 let proposal:any=null;
 const a=await ownDocumentWork(f,f.author,'B050-A-original-proposal',false,async({lead,child})=>{
  const actor=safeActor(f,child.childId),leadActor=safeActor(f,lead),before=await f.call(child.childId,'wy_work_memory_catalog');
  const own=before.entries.find((x:any)=>x.id===original.id);expect(own).toMatchObject({id:original.id,owner:{kind:'private',instanceId:f.author.id},revisionId:original.revision.id,digest:original.revision.digest,category:'policy'});
  const ownRead=await f.call(child.childId,'wy_work_memory_read',{id:own.id,revisionId:own.revisionId,digest:own.digest});expect(ownRead).toEqual(original.revision);
  await f.readAll(child.childId);proposal=await f.call(child.childId,'wy_work_memory_propose',{id:own.id,revisionId:own.revisionId,clientRequestId:'b050-actual-member-proposal-'+randomUUID()});
  expect(proposal).toMatchObject({project_id:scope.projectId,team_id:scope.teamId,from_member_id:f.author.id,memory_id:original.id,revision_id:original.revision.id,state:'pending',target_memory_id:null,target_revision_id:null});
  const leadPending=await f.call(lead,'wy_work_memory_pending');expect(leadPending.proposals.some((x:any)=>x.proposalId===proposal.id)).toBe(false);
  expect(user('list',teamScope).some((x:any)=>x.id===original.id||x.revision.memory.title===policyDraft.title)).toBe(false);
  evidence('B050/step1-real-current-A-propose-and-legal-L-ordinary-pending-excludes-policy',{actor,leadActor,actualOwnRead:{id:ownRead.id,digest:ownRead.digest,markdownSHA:sha(ownRead.memory.markdown),source:ownRead.source},proposalId:proposal.id,sourceMemoryId:proposal.memory_id,sourceRevisionId:proposal.revision_id,state:proposal.state,leadOrdinaryEligibleCount:leadPending.proposals.length,policyAbsentFromOrdinaryLeadQueue:true,teamNotPublished:true,notActualNativeModel:true});
  return {proposalId:proposal.id,actualProposal:true,leadOrdinaryNoPolicy:true};
 });
 expect(proposal).toBeTruthy();
 let published:any=null,shared:any=null,readAfter:any=null;
 const reader=f.member('consumer');expect(reader.id).not.toBe(f.author.id);
 const b=await ownDocumentWork(f,reader,'B050-B-ordinary-current-reader',false,async({child})=>{
  const actor=safeActor(f,child.childId);expect(actor.memberId).toBe(reader.id);expect(actor.memberId).not.toBe(f.author.id);
  const before=await f.call(child.childId,'wy_work_memory_catalog');expect(before.entries.some((x:any)=>x.id===original.id||x.title===policyDraft.title||x.revisionId===original.revision.id)).toBe(false);
  expect(user('list',teamScope).some((x:any)=>x.revision.memory.title===policyDraft.title)).toBe(false);
  evidence('B050/step1-real-authorized-B-normal-catalog-before-user-decision',{actor,entriesCount:before.entries.length,originalPrivatePolicyAbsent:true,pendingPolicyAbsent:true,onlyNormalOwnCatalogNoForeignRead:true});
  // This exact proposal still has its original approved source revision. The
  // only management change is through the real trusted local-user controller.
  expect(f.memory.listProposals(scope).some((x:any)=>x.proposal.id===proposal.id||x.id===proposal.id)).toBe(true);
  published=user('decideProposal',{...scope,proposalId:proposal.id,decision:'publish',target:null});expect(published).toMatchObject({id:proposal.id,from_member_id:f.author.id,memory_id:original.id,revision_id:original.revision.id,state:'published'});expect(published.target_memory_id).toBeTruthy();expect(published.target_revision_id).toBeTruthy();
  shared=user('list',teamScope).find((x:any)=>x.id===published.target_memory_id);expect(shared).toBeTruthy();expect(shared.revision.id).toBe(published.target_revision_id);expect(shared.owner).toEqual({kind:'team'});
  expect(shared.revision.source).toEqual({kind:'shared-proposal',proposalId:proposal.id,memoryId:original.id,revisionId:original.revision.id,approval:'user'});expect(shared.revision.memory).toEqual(policyDraft);
  const after=await f.call(child.childId,'wy_work_memory_catalog');const entry=after.entries.find((x:any)=>x.id===shared.id);expect(entry).toMatchObject({owner:{kind:'team'},id:shared.id,revisionId:shared.revision.id,digest:shared.revision.digest,category:'policy'});expect(after.entries.some((x:any)=>x.id===original.id)).toBe(false);
  readAfter=await f.call(child.childId,'wy_work_memory_read',{id:entry.id,revisionId:entry.revisionId,digest:entry.digest});expect(readAfter).toEqual(shared.revision);expect(readAfter.memory.markdown).toBe(policyText);
  expect(safeActor(f,child.childId)).toEqual(actor);
  evidence('B050/step3-exact-trusted-user-decision-and-current-B-real-host-read',{actor,originalProposalId:proposal.id,sourceMemoryId:original.id,sourceRevisionId:original.revision.id,published:{memoryId:shared.id,revisionId:shared.revision.id,digest:shared.revision.digest,source:shared.revision.source},actualRead:{revisionId:readAfter.id,digest:readAfter.digest,markdownSHA:sha(readAfter.memory.markdown),markdownBytes:Buffer.byteLength(readAfter.memory.markdown),exactReturnedText:readAfter.memory.markdown},privateOriginalStillNotVisible:true,readUsesActualRuntimeAuthority:true,controlledNativeReadOnly:true});
  return {actualOriginalMemoryRead:true,teamMemoryId:shared.id,revisionId:readAfter.id,digest:readAfter.digest,markdownSHA:sha(readAfter.memory.markdown)};
 });
 expect(shared).toBeTruthy();expect(readAfter).toBeTruthy();expect(a.workId).not.toBe(b.workId);
 const q=f.otherMember('consumer');expect(q.id).not.toBe(reader.id);
 const p2=await ownDocumentWork(f,q,'B050-P2-independent-normal-reader',true,async({child})=>{
  const actor=safeActor(f,child.childId);expect(actor.projectId).toBe('other');expect(actor.teamId).toBe(f.otherTeam.id);expect(actor.memberId).toBe(q.id);
  const own=await f.call(child.childId,'wy_work_memory_catalog');expect(own.entries.some((x:any)=>x.id===original.id||x.id===shared.id||x.title===policyDraft.title||x.revisionId===shared.revision.id)).toBe(false);
  expect(user('list',{projectId:'other',teamId:f.otherTeam.id,owner:{kind:'team'}}).some((x:any)=>x.revision.memory.title===policyDraft.title)).toBe(false);
  evidence('B050/independent-P2-authorized-normal-catalog',{actor,otherEntriesCount:own.entries.length,noP1PrivateOrTeamPolicy:true,normalScopeOnlyNoDisallowedLookup:true});return {otherNormalScopeDistinct:true};
 });
 expect(p2.workId).not.toBe(a.workId);expect(p2.workId).not.toBe(b.workId);
 expect(user('list',privateScope).find((x:any)=>x.id===original.id)?.revision.id).toBe(original.revision.id);
 expect(user('list',teamScope).find((x:any)=>x.id===shared.id)?.revision).toEqual(readAfter);
 const guard=safeReadAllCounts(f);expect(guard).toEqual({nativeActive:0,openUnknownTurns:0,queuedUnknownAdmissions:0,nonterminalWorkRuns:0,pendingPrepared:0,queuedDelegations:0,nativeProbe:0,providers:0,secrets:0,directoryQueue:0});
 expect(f.db.prepare("SELECT COUNT(*) FROM bot_memory_proposals WHERE id=? AND state='published' AND target_memory_id=? AND target_revision_id=?").pluck().get(proposal.id,shared.id,shared.revision.id)).toBe(1);
 evidence('B050/final-all-original-scope-and-closed-controlled-lifecycle',{a:a.workId,b:b.workId,p2:p2.workId,exactProposalId:proposal.id,exactCurrentSharedMemoryId:shared.id,exactCurrentSharedRevisionId:shared.revision.id,allOwnedWorkDelivered:true,actualCounts:guard,actualArtifactVersions:f.count('bot_artifact_versions'),actualStoredM14Tasks:f.count('agent_tasks'),actualStoredM14Turns:f.count('agent_turns'),actualStoredM14Runs:f.count('capability_runs'),actualMemoryPublicationRows:1,realNativeBinaryCalls:0,externalRequests:0,fixtureFakePermissionNotInActualStore:true,oldUINegativeAndESeparate:true,caseBoundary:'B050 controlled C3 I with actual host; earlier true local-user App E separate; not a real model or operating-system permission result'});
},150000);
