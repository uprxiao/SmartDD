// M17-A028 controlled local integration regression. Actual production HostTools/M14/SQLite for one synthetic, non-Git document.
// A deliberately inert native-carrier fixture only; no App, real provider, real native launch, or persisted qualification.
// Portable extraction from the independently verified DEV100 E2 fixture; not a substitute for external/OS/E acceptance.
import {createHash,randomUUID} from 'node:crypto';
import {chmodSync,mkdirSync,mkdtempSync,realpathSync,writeFileSync,readFileSync,rmSync,existsSync,renameSync,lstatSync,rmdirSync} from 'node:fs';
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
import {HostBusinessRequests} from '../agent/host-business-requests';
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
import {BotGroupService} from './group-service';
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
import {BotWorkControl,workContinueInputKey} from './work-control';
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
import {BotMemoryRuntimeAuthority} from './memory-runtime-authority';
import type {BotConfigInput} from '@shared/bot-config';
import {type botPlanDocumentSchema,botPlanTaskSchema,type BotPlanActor} from '@shared/bot-plan';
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
beforeEach(()=>{
 rootBase=realpathSync(mkdtempSync(join(tmpdir(),'willyou-missing-output-supplement-')));
});
afterEach(async context=>{
 // This is newly created synthetic test data only. A failed test retains
 // its private diagnostics; cleanup never cancels or reuses an unknown turn.
 try{for(const cleanup of cleanups.splice(0))await cleanup();
   if(rootBase&&context.task.result?.state==='pass')rmSync(rootBase,{recursive:true,force:true});
   else if(rootBase)console.error('Controlled document regression diagnostics retained:',rootBase);
 }finally{probe.mockReset();vi.restoreAllMocks();rootBase='';}
});
const tmp=()=>{const data=join(rootBase,'userData');if(existsSync(data))throw Error('fresh test data only');mkdirSync(data,{mode:0o700});return realpathSync(data);};
const wait=async(fn:()=>unknown)=>vi.waitFor(fn,{interval:20,timeout:15000});

// Strictly controlled adapter events; this object never spawns an executable
// or talks to a model. The actual M14 Host consumes these normal event shapes.
let nextSyntheticPid=400000+process.pid*10;
class ControlledClaude implements DriverInstance{
 constructor(private readonly allowOrdinary=false){}
 readonly driverId='claude-sdk' as const;readonly events=new Emitter();on=this.events.on.bind(this.events);
 options?:DriverOpenOptions;nativeId='';pid=++nextSyntheticPid;turns:TurnInput[]=[];exited=false;interrupts=0;
 async open(options:DriverOpenOptions){
  this.options=options;
  if(!options.managedContext&&!this.allowOrdinary)throw Error('fixture refuses ungoverned execution');
  this.nativeId=options.resumeNativeId??'synthetic-session:'+randomUUID();
  this.events.emit({type:'process',pid:this.pid});
  return {nativeId:this.nativeId,confirmed:true,defaultModel:selected.model,nativeSelection:{model:options.model??'',effort:options.managedEffort??''},
    ...(options.managedContext?{managedContextTransport:describeManagedTransport(options.managedContext,'system-preset-append','sdk-options-issued')}:{})};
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
function fixture({allowOrdinary=false,refreshLead,startingTools,refreshWorkProfile,requiredAuthorMethod=false}:{refreshLead?:import('./preparation-service').PreparationHost['refreshLead'];allowOrdinary?:boolean;startingTools?:readonly string[];refreshWorkProfile?:(taskId:string)=>Promise<void>|undefined;requiredAuthorMethod?:boolean}={}){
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
 const templates=['lead','author','reviewer','consumer'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],
   ...(requiredAuthorMethod&&roleKey==='author'?{skills:[{kind:'catalog',capabilityId:methods.officialId('grilling')}]}:{})}}));
 const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const team=teams.createTeam({projectId:'project',name:'Synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const otherTeam=teams.createTeam({projectId:'other',name:'Other isolated team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const member=(role:string)=>team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
 const author=member('author');
 const driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>new ControlledClaude(allowOrdinary)};
 const epoch='A028-controlled-private-host:'+process.pid+':'+randomUUID();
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
 const actors=new BotActorService(works,teams,actor=>runs.isCurrentManagedActor(actor));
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
 const profiles=new NativeProfileQualificationService({store:controlledQualificationOnlyStore,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in A028 fixture');}),probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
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
    Array.isArray(options.managedMcpTools)&&botCanonicalDigest(options.managedMcpTools)===botCanonicalDigest(startingTools??tools)&&
    capabilityMatches(cap,observed)&&Object.keys(options.mcpServers??{}).join(',')==='fixture-host-only';
 });
 const documentEvidence=new DocumentEvidenceAuthority({attempts,plans,actors,artifacts:repo});
 const native=new NativeDocumentWorkRuntime({store,runs,works,teams,actors,plans,attempts,methods,budget,profiles,privateLeads,privateWorkspaces,documentEvidence,...(snapshotModule?{projectInputs:new snapshotModule.BotProjectSnapshotInputs()}:{}),
  businessBusy:id=>businessBusy.has(id)||delegations.businessBusy(id)});
 if(startingTools)vi.spyOn(native.context,'managedToolsForLaunch').mockReturnValue(startingTools);
 const qualification=new BotNativeQualification({agents,registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})},methods,plans,budget},native);
 const preparation=new BotPreparationService({store,tasks,works,teams,actors,privateLeads,refreshLead},qualification.preparation);
 const resource=new M14BotResourceAuthority(store,delegations.queue,qualification.resources,()=>[],input=>gitInputs.admission(input));
 const admissions=new BotAdmissionService(store,delegations.queue,actors,plans,attempts,quality,budget,epoch,resource);
 const lifecycle=new M14AttemptLifecycleAuthority(store,delegations.queue,admissions);
 const results=new BotResultService(works,attempts,new M14ResultAuthority(store,new M14TerminalResultConsumerAuthority(store,lifecycle).verify));
 quality.attachMissingOutputResults(results);
 const runtime=new BotContextRuntime({store,runs,actors,teams,works,plans,attempts,artifacts:repo,admissions,officialMethods:methods,quality,lifecycle,privateWorkspaces,privateLeads,refreshWorkProfile},qualification.context);
 attempts.attachAuthority(runtime);
 evidence.attachAuthority(composeM14Evidence(new M14EvidenceAuthority(store),qualification.evidence));
 const memoryAuthority=new BotMemoryRuntimeAuthority({actors,runtime,plans,artifacts:repo,attempts,evidence,quality});
 const memory=new BotMemoryService(db,join(root,'bot-memory-content'),memoryAuthority);
 const makeHost=(admissions:BotAdmissionService)=>new BotHostWorkRuntime({store,runs,tasks,delegations,plans,admissions,attempts,budget,quality,results,memory,memoryAuthority},qualification.control);
 const hostRuntime=makeHost(admissions);
 const replaceHost=async(betweenHosts:()=>Promise<void>)=>{
  await hostRuntime.close();
  await betweenHosts();
  const next=new BotAdmissionService(store,delegations.queue,actors,plans,attempts,quality,budget,randomUUID(),resource);
  const host=makeHost(next);
  const recovery=new BotWorkControl(works,plans,next,quality,host);
  host.attachControl(recovery);
  const summary=recovery.recoverAtStartup();
  host.recover();
  return {host,recovery,summary};
 };
 const hostTools=new BotHostTools({actors,runs,runtime,plans,attempts,artifacts,evidence,quality,results,delegations,memory,workRuntime:hostRuntime,privateWorkspaces,documentEvidence,refreshWorkProfile});
 const control=new BotWorkControl(works,plans,admissions,quality,hostRuntime);
 hostRuntime.attachControl(control);control.attachDecisionListener(receipt=>hostRuntime.decision(receipt));
 const launches=new BotLaunchService(works,teams,qualification.launch);launches.attachAcceptedListener(id=>hostRuntime.accepted(id));
 const boundary:ManagedWorkBoundary={isManagedTask:id=>actors.isManagedTask(id),isWorkOwnedTask:id=>isPersistedWorkOwnedTask(db,id),
  claim:(id,turn)=>admissions.tryClaim(id,turn).granted,hasCurrentClaim:id=>admissions.hasCurrentClaim(id),
  canWakeRearmedOriginal:(id,t,d)=>!db.prepare('SELECT 1 FROM bot_group_conversations WHERE task_id=?').get(id)&&admissions.canWakeRearmedOriginal(id,t,d),
  readOnlyTask:id=>native.isPrivateTask(id),privateWorkDirectory:id=>native.privateWorkDirectory(id),contextForLaunch:(id,exe,observation)=>runtime.contextForLaunch(id,exe,observation),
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
 function draft({other=false,ordinaryTaskId,confirmed=false,directoryId,title='A028 synthetic Count 17',markdown='Only synthetic host materials. Exact number is 17.',verificationManifest,includeSpec=false}:{includeSpec?:boolean;other?:boolean;ordinaryTaskId?:string;confirmed?:boolean;directoryId?:string;title?:string;markdown?:string;verificationManifest?:unknown}={}){
  const t=other?otherTeam:team,d=works.createDraft({projectId:other?'other':'project',teamId:t.id,
    origin:ordinaryTaskId?{kind:'task',taskId:ordinaryTaskId}:{kind:'group',groupId:t.groupId},directoryId:directoryId??(other?'other-dir':'dir'),clientRequestId:randomUUID(),
    requirement:{title,markdown,workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'Current document states 17'}],
      attachments:verificationManifest===undefined?[]:[{kind:'upload',access:'verification-recipe',name:'verification.json',mime:'application/json',
        base64:Buffer.from(JSON.stringify(verificationManifest)).toString('base64')},
        ...(includeSpec?[{kind:'upload' as const,name:'spec.md',mime:'text/markdown',base64:Buffer.from('Count 17').toString('base64')}]:[])]}});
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
 function hostContext(taskId:string){
  const run=runs.runForTask(taskId);if(!run)throw Error('no actual controlled M14 run');
  return {run:{taskId,runId:run.runId},signal} as unknown as RunContext;
 }
 async function call(taskId:string,name:string,args:Record<string,unknown>={}){
  return hostTools.call(hostContext(taskId),name,args,signal) as Promise<any>;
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
 return {db,store,works,teams,team,author,hostRuntime,replaceHost,profileState,runs,tasks,actors,plans,attempts,repo,quality,budget,admissions,privateWorkspaces,results,control,qualify,draft,scope,confirm,task,doc,source,call,readAll,count,actualStarted,start,submit,finish,admission,accepted,native,runtime,instance,privateLeads,preparation,projectDir,root,hostContext,hostTools,profiles,launches,launchInput,methods};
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
it('keeps the native host tool catalogue and calls bound to the same launch selection',async()=>{
 const selectedTools=['wy_work_context','wy_work_input'];
 const f=fixture({startingTools:selectedTools});
 await f.qualify();
 const work=f.draft({confirmed:true});
 const taskId=await f.start(work);
 const ctx=f.hostContext(taskId);
 const advertised=()=>f.hostTools.list(ctx).map(tool=>tool.name);
 expect(advertised()).toEqual(selectedTools);
 const before=f.count('bot_plan_revisions');
 selectedTools.push('wy_work_submit_plan');
 expect(advertised()).toEqual(['wy_work_context','wy_work_input']);
 expect(f.instance(taskId).options?.managedMcpTools).toEqual(['wy_work_context','wy_work_input']);
 const materials=await f.readAll(taskId);
 expect(Object.values(materials.bodies).some(body=>body.includes('Exact number is 17'))).toBe(true);
 await expect(f.call(taskId,'wy_work_submit_plan',{workId:work.id,clientRequestId:randomUUID(),document:f.doc(work)}))
   .rejects.toThrow('受管工作拒绝普通委派或权限提升旁路');
 expect(f.count('bot_plan_revisions')).toBe(before);
});
async function childFor(f:F,leadId:string,runId:string,nodeKey='one'){
 const input=reserveInput(f,runId,nodeKey);await f.readAll(leadId);
 const a=await f.call(leadId,'wy_work_prepare_attempt',input);await f.readAll(leadId);
 const dispatched=await f.call(leadId,'wy_work_dispatch',{attemptId:a.id}),childId=dispatched.childTaskId;
 expect(childId).toBeTruthy();expect(childId).not.toBe(leadId);await f.actualStarted(childId);
 return {input,a,dispatched,childId,source:f.source(childId)};
}
it('B061 keeps a live Work awaiting an explicit recheck of its frozen method after the original package is restored',async()=>{
 const f=fixture({requiredAuthorMethod:true});await f.qualify();
 const work=f.draft({confirmed:true}),lead=await f.start(work);
 const capabilityId=f.methods.officialId('grilling'),packageDigest=f.methods.status(capabilityId)!.packageDigest;
 const pkg=f.methods.read(capabilityId,packageDigest,false);
 const candidate=await f.submit(work,lead,f.doc(work,[f.task(work,f.author,{methods:[{capabilityId,packageDigest,reason:'Required frozen method'}]})]));
 const {runId}=await f.accepted(work,lead,candidate);
 await f.actualStarted(lead);
 const child=await childFor(f,lead,runId);
 const original=await f.readAll(child.childId);
 const methodRef='method:'+capabilityId+':'+packageDigest+':CHECKS.md';
 const path=join(pkg.root,'CHECKS.md'),holding=join(f.root,'private-checks-withheld.md');
 const bytes=readFileSync(path),inode=lstatSync(path).ino;
 expect(original.bodies[methodRef]).toEqual(bytes);
 const before=counts(f);
 const current=()=>f.works.getWork(f.scope(work)).run!;
 const continueWork=(key:string)=>f.control.decide({projectId:work.projectId,teamId:work.teamId,workId:work.id,workRunId:runId,clientRequestId:key,
  expectedVersion:current().version,action:'continue',reason:'Verify original frozen method after restoration'});
 renameSync(path,holding);
 try{
  await expect(f.call(child.childId,'wy_work_context')).rejects.toThrow();
  const blocked=current();
  expect(blocked).toMatchObject({state:'needs-user',requiredMethodBlock:{nodeKey:'one',capabilityId,packageDigest}});
  await expect(f.call(child.childId,'wy_work_input',{ref:methodRef})).rejects.toThrow();
  expect(current()).toEqual(blocked);
  expect(f.admission(work,child.childId,child.source.turnId)?.state).toBe('claimed');
  expect(counts(f)).toEqual(before);
 }finally{renameSync(holding,path);}
 expect(readFileSync(path)).toEqual(bytes);expect(lstatSync(path).ino).toBe(inode);
 await expect(f.call(child.childId,'wy_work_context')).rejects.toThrow();
 expect(()=>continueWork('before-original-drain')).toThrow('原在途');
 expect(f.count('bot_work_decisions')).toBe(0);
 const other=f.draft({other:true,confirmed:true,title:'Independent Work'});
 const otherLead=await f.start(other);expect(Object.keys((await f.readAll(otherLead)).bodies)).not.toHaveLength(0);
 await f.finish(child.childId,'Original method-unavailable attempt safely ended','failed');
 await f.finish(lead,'Original lead safely ended before the recheck','completed');
 await wait(()=>expect(f.admissions.activeForRun(runId)).toHaveLength(0));
 renameSync(path,holding);
 try{
  expect(()=>continueWork('still-missing-frozen-method')).toThrow('缺必要文件');
  expect(f.count('bot_work_decisions')).toBe(0);
  // The normal startup scan records the exact currently damaged package.
  expect(f.methods.install().find(method=>method.id===capabilityId)).toMatchObject({available:false,packageDigest});
 }finally{renameSync(holding,path);}
 expect(f.methods.status(capabilityId)).toMatchObject({available:false,packageDigest});
 const originalRegistration=()=>f.db.prepare('SELECT source_path,version,managed,enabled,auto_approve,present,validity,issues FROM capability_registry WHERE id=?').get(capabilityId);
 const unavailable=originalRegistration();
 expect(f.native.control.canContinue(runId)).toMatchObject({ready:false});
 expect(originalRegistration()).toEqual(unavailable);
 f.db.prepare('UPDATE capability_registry SET enabled=0 WHERE id=?').run(capabilityId);
 try{
  expect(()=>continueWork('no-repair-revoked-authorization')).toThrow('Registry 引用不可用');
  expect(originalRegistration()).toMatchObject({enabled:0,present:0,validity:'invalid'});
  expect(f.count('bot_work_decisions')).toBe(0);
 }finally{f.db.prepare('UPDATE capability_registry SET enabled=1 WHERE id=?').run(capabilityId);}
 f.db.exec("CREATE TRIGGER fixture_block_method_recheck_decision BEFORE INSERT ON bot_work_decisions BEGIN SELECT RAISE(ABORT,'fixture stops original decision'); END");
 try{
  expect(()=>continueWork('rollback-uncommitted-method-recheck')).toThrow('fixture stops original decision');
  expect(originalRegistration()).toEqual(unavailable);
  expect(current().requiredMethodBlock).toBeTruthy();
 }finally{f.db.exec('DROP TRIGGER fixture_block_method_recheck_decision');}
 const failures=f.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='required-method-unavailable' ORDER BY seq").all(runId);
 expect(failures).toHaveLength(1);
 const continued=continueWork('original-confirmed-method-recheck');
 expect(continued.state).toBe('running');
 expect(f.methods.status(capabilityId)).toMatchObject({available:true,packageDigest});
 expect(originalRegistration()).toEqual({...unavailable as object,present:1,validity:'valid',issues:'[]'});
 expect(current()).toMatchObject({id:runId,requiredMethodBlock:null});
 expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='required-method-rechecked'").pluck().get(runId)).toBe(1);
 expect(f.attempts.row(child.a.id).agent_task_id).toBe(child.childId);
 expect(f.store.turn(child.source.turnId)?.status).toBe('failed');
 const wake=()=>f.store.turnByClientInput(lead,workContinueInputKey(continued.id));
 await wait(()=>expect(wake()).toMatchObject({source_kind:'system'}));
 const first=await f.actualStarted(lead);
 if(first.turnId!==wake()?.turn_id){
  expect(f.store.turn(first.turnId)).toMatchObject({source_kind:'notification',client_input_id:expect.stringMatching(/^result-/)});
  await f.finish(lead,'Original result notification consumed before continuation','completed');
 }
 await wait(()=>expect(wake()?.status).toBe('started'));
 expect(f.source(lead).turnId).toBe(wake()?.turn_id);
 expect(await f.readAll(lead)).toHaveProperty('current');
 expect(f.store.turn(child.source.turnId)?.status).toBe('failed');
 expect(await f.readAll(otherLead)).toHaveProperty('current');
},20000);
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


const originalText='A004 original ordinary USER HISTORY only';
const originalAnswer='A004 original ordinary ASSISTANT HISTORY only';
const originalKey='a004-original-user-key';
async function ordinary(f:F,onLive:(taskId:string)=>Promise<void>,afterTerminal:(taskId:string)=>Promise<void>){
 const created=f.tasks.create({clientTaskId:randomUUID(),projectId:'project',dirId:'dir',cwd:f.projectDir,
  title:'A004 original ordinary source',profileId:selected.profileId,model:selected.model,effort:selected.effort,tier:'ask',carryExtensions:false});
 const {taskId}=created,revision=f.tasks.snapshot(taskId).selectionRevision;
 const user=await f.tasks.submit(taskId,{clientInputId:originalKey,text:originalText,expectedSelectionRevision:revision});
 const live=await f.actualStarted(taskId),runner=f.instance(taskId);
 expect(user.turnId).toBe(live.turnId);
 expect(runner.options).toMatchObject({cwd:f.projectDir,model:selected.model,tier:'ask'});
 expect(runner.options?.managedContext).toBeUndefined();
 expect(runner.turns[0]).toMatchObject({text:originalText});
 const bindingId=f.runs.runForTask(taskId)!.bindingId;
 const nativeId=runner.nativeId;
 expect(nativeId).toBeTruthy();
 await onLive(taskId);
 await f.finish(taskId,originalAnswer,'completed');
 await wait(()=>{expect(f.tasks.workspaceTaskBusy(taskId)).toBe(false);expect(f.runs.busy(live.runId)).toBe(false);});
 expect(f.runs.runForTask(taskId)?.runId).toBe(live.runId);
 expect(runner.exited).toBe(false);
 await afterTerminal(taskId);
 expect(runner.exited).toBe(true);
 const run=f.store.run(live.runId),binding=f.store.binding(bindingId);
 expect(run).toMatchObject({binding_id:bindingId,state:'stopped'});
 expect(run?.ended_at).not.toBeNull();
 expect(binding).toMatchObject({task_id:taskId,native_id:nativeId,cwd_identity:f.projectDir});
 expect(binding?.native_confirmed_at).not.toBeNull();
 const turn=f.store.turn(live.turnId);
 expect(turn).toMatchObject({task_id:taskId,status:'completed',run_id:live.runId,native_turn_id:runner.nativeTurn()});
 const items=f.db.prepare('SELECT item_id,turn_id,task_id,type,payload_ref,revision,ordinal FROM agent_items WHERE task_id=? AND turn_id=? ORDER BY ordinal').all(taskId,live.turnId);
 expect(JSON.stringify(items)).toContain(originalText);
 expect(JSON.stringify(items)).toContain(originalAnswer);
 // The immutable closure boundary now has real persisted M14 identifiers and turn projection.
 return {taskId,binding,nativeId,runner,run,turn,items,live,revision};
}

const counts=(f:F)=>Object.fromEntries(['tasks','agent_tasks','agent_bindings','agent_turns','capability_runs','bot_work_actor_bindings','bot_work_runs','bot_plan_revisions','bot_execution_attempts','agent_delegations'].map(t=>[t,f.count(t)]));
function sameOriginal(f:F,o:Awaited<ReturnType<typeof ordinary>>){
 const fields=f.store.task(o.taskId);
 expect(fields).toMatchObject({id:o.taskId,project_id:'project',dir_id:'dir',cwd:f.projectDir});
 expect(f.tasks.snapshot(o.taskId)).toMatchObject({taskId:o.taskId,cwd:f.projectDir,projectId:'project'});
 expect(f.store.binding(o.binding!.binding_id)).toEqual(o.binding);
 expect(f.store.run(o.live.runId)).toEqual(o.run);
 expect(f.store.turn(o.live.turnId)).toEqual(o.turn);
 const rows=f.db.prepare('SELECT item_id,turn_id,task_id,type,payload_ref,revision,ordinal FROM agent_items WHERE task_id=? AND turn_id=? ORDER BY ordinal').all(o.taskId,o.live.turnId);
 expect(rows).toEqual(o.items);
}

it('A053 cold planning rechecks the original lead before issuing once and never treats a refresh as permission',async()=>{
 const seen:unknown[]=[];
 let refresh:()=>Promise<void>=async()=>{};
 const f=fixture({refreshLead:async model=>{seen.push(model);await refresh();}});
 const scope=f.scope(f.draft({confirmed:true}));
 const before=counts(f);
 expect(f.preparation.status(scope).state).toBe('blocked');
 expect(seen).toEqual([]);
 expect((await f.preparation.startByUser(scope)).state).toBe('blocked');
 expect(counts(f)).toEqual(before);
 expect(seen).toEqual([selected]);
 refresh=async()=>{await f.qualify();};
 const start=await f.preparation.startByUser(scope);
 expect(seen).toEqual([selected,selected]);
 expect(start.state).toBe('queued');
 expect(counts(f).tasks).toBe(before.tasks+1);
});

it('A053 cold planning refuses to switch from draft preparation to confirmed planning during refresh',async()=>{
 let duringRefresh:()=>void;
 const f=fixture({refreshLead:async()=>{duringRefresh();await f.qualify();}});
 const draft=f.draft(),before=counts(f);
 duringRefresh=()=>{f.confirm(draft);};
 await expect(f.preparation.startByUser(f.scope(draft))).rejects.toThrow('核验期间');
 expect(counts(f).tasks).toBe(before.tasks);
 expect(f.preparation.status(f.scope(draft)).originalTurn).toBeNull();
});

it('A004 host-only Task-origin refuses busy ordinary work and reuses the same Task once idle',async()=>{
 const f=fixture({allowOrdinary:true});
 await f.qualify();
 let draft!:ReturnType<F['draft']>;
 let originalTaskCount=0;
 const o=await ordinary(f,async taskId=>{
  draft=f.draft({ordinaryTaskId:taskId,confirmed:false,title:'A004 Task-origin same Work'});
  const before=counts(f),source=f.source(taskId);
  originalTaskCount=before.tasks;
  await expect(f.preparation.startByUser(f.scope(draft))).rejects.toThrow('原普通任务不能交由团队');
  expect(f.source(taskId)).toEqual(source);
  expect(counts(f)).toEqual(before);
  expect(f.actors.hostBindingForTask(taskId)).toBeNull();
  expect(existsSync(join(f.root,'bot-private-leads',taskId))).toBe(false);
  expect(f.tasks.snapshot(taskId).workReadOnly).toBeUndefined();
 },async taskId=>{
  const start=await f.preparation.startByUser(f.scope(draft));
  expect(start).toMatchObject({state:'queued',taskId});
 });
 const scope=f.scope(draft);

 const actual=await f.actualStarted(o.taskId),runner=f.instance(o.taskId);
 const owner=f.actors.hostBindingForTask(o.taskId);
 expect(owner?.binding).toMatchObject({task_id:o.taskId,work_id:draft.id,phase:'preparation',work_run_id:null});
 if(!owner)throw Error('exact current preparation owner absent');
 const privateLead=f.privateLeads.current({workId:draft.id,taskId:o.taskId,memberId:owner.binding.instance_id,revisionId:owner.binding.instance_revision_id});
 expect(privateLead.path).not.toBe(f.projectDir);
 expect(f.native.privateWorkDirectory(o.taskId)).toMatchObject({
  workId:draft.id,bindingId:owner.binding.id,source:{directoryId:'dir',path:f.projectDir},
  execution:{path:privateLead.path,device:privateLead.device,inode:privateLead.inode},
 });
 expect(f.native.privateWorkDirectory(o.taskId)?.receiptDigest).toMatch(/^[a-f0-9]{64}$/);
 expect(runner.options).toMatchObject({cwd:privateLead.path,readOnly:true,model:selected.model,tier:'ask'});
 expect(runner.options?.resumeNativeId).toBeUndefined();
 expect(runner.nativeId).not.toBe(o.nativeId);
 expect(f.runs.runForTask(o.taskId)!.bindingId).not.toBe(o.binding!.binding_id);
 expect(JSON.stringify(runner.turns)).not.toContain(originalText);
 expect(JSON.stringify(runner.turns)).not.toContain(originalAnswer);
 sameOriginal(f,o);
 expect(f.tasks.snapshot(o.taskId)).toMatchObject({workReadOnly:true,workSourceTeamId:draft.teamId});
 await expect(f.tasks.submit(o.taskId,{clientInputId:'ordinary-blocked-by-work',text:'must stay readonly',expectedSelectionRevision:o.revision})).rejects.toThrow();
 expect(f.count('tasks')).toBe(originalTaskCount);
 expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_execution_attempts')).toBe(0);
 for(const path of [f.projectDir,privateLead.path]){
  const preserved=path+'.a004-original',original=lstatSync(path,{bigint:true}),beforeDrift=counts(f);
  renameSync(path,preserved);mkdirSync(path,{mode:0o700});
  try{
   expect(lstatSync(path,{bigint:true}).ino).not.toBe(original.ino);
   expect(()=>f.native.privateWorkDirectory(o.taskId)).toThrow();
   expect(()=>f.runs.runForTask(o.taskId)!.assertCurrent?.()).toThrow();
   await expect(f.call(o.taskId,'wy_work_context')).rejects.toThrow();
   expect(counts(f)).toEqual(beforeDrift);
  }finally{
   rmdirSync(path);renameSync(preserved,path);
  }
  expect(lstatSync(path,{bigint:true}).ino).toBe(original.ino);
 }
 const originalPreparation=metadata((await f.readAll(o.taskId)).current);
 expect(originalPreparation).toMatchObject({confirmed:false,candidatePlanning:{tool:null}});
 const w=f.confirm(draft);
 const entry=f.doc(w).entries[0];
 if(entry.kind!=='task')throw Error('expected a direct document leaf');
 const plan=await f.submit(w,o.taskId,f.doc(w,[{...entry,ownerInstanceId:owner.binding.instance_id,roleKey:'lead'}]));
 expect(plan).toMatchObject({state:'validated',source:{taskId:o.taskId,runId:actual.runId,turnId:actual.turnId,actorBindingId:owner.binding.id}});
 const accepted=await f.accepted(w,o.taskId,plan);
 expect(accepted.a.state).toBe('accepted');
 expect(f.actors.hostBindingForTask(o.taskId)?.binding).toMatchObject({id:owner.binding.id,task_id:o.taskId,work_id:w.id,phase:'accepted',work_run_id:accepted.runId,node_key:null});
 expect(f.works.getWork(scope)).toMatchObject({id:w.id,origin:{kind:'task',taskId:o.taskId},state:'accepted',run:{id:accepted.runId}});
 expect(f.count('tasks')).toBe(originalTaskCount);
 expect(f.count('bot_work_runs')).toBe(1);
 expect(f.count('agent_delegations')).toBe(0);
 sameOriginal(f,o);
 expect(sha(readFileSync(join(f.projectDir,'project-only.txt')))).toBe(sha('PROJECT ROOT CONTENT NEVER AN APPROVED HOST INPUT'));


 const direct=await f.actualStarted(o.taskId);
 expect(direct.turnId).not.toBe(actual.turnId);
 await f.readAll(o.taskId);
 const reserved=await f.call(o.taskId,'wy_work_prepare_attempt',reserveInput(f,accepted.runId,'one'));
 await f.readAll(o.taskId);
 const dispatched=await f.call(o.taskId,'wy_work_dispatch',{attemptId:reserved.id});
 expect(dispatched).toMatchObject({direct:true,mayIssueNative:false,attempt:{id:reserved.id,state:'active'}});
 expect(f.attempts.row(reserved.id)).toMatchObject({agent_task_id:o.taskId,agent_run_id:direct.runId,agent_turn_id:direct.turnId,delegation_id:null,agent_attempt_id:null});
 expect(f.quality.deliveryReadiness(accepted.runId).ready).toBe(false);
 const executing=await f.readAll(o.taskId);
 expect(Object.keys(executing.bodies)).not.toContain('document-delivery:'+reserved.id);
 const artifact=await submittedDocument(f,o.taskId,reserved.id,'Count: 17');
 const check=await checkedDocument(f,o.taskId,reserved.id,'a004-original-author-check');
 expect(check.receipt.proof.observations).toMatchObject([{kind:'validation',key:'check',target:artifact.ref,status:'pass'}]);
 await f.readAll(o.taskId);
 const evidence=await f.call(o.taskId,'wy_work_register_evidence',{attemptId:reserved.id,operationRef:check.receipt.operationRef});
 await f.finish(o.taskId,'Controlled author completed the private document.','completed');
 await wait(()=>expect(f.attempts.row(reserved.id).state).toBe('completed'));
 expect(f.attempts.terminalVerified(f.attempts.row(reserved.id))).toBe(true);
 expect(f.quality.nodeGate(accepted.runId,'one').status).toBe('PASS');
 const handover=await f.actualStarted(o.taskId);
 expect(f.store.turn(handover.turnId)).toMatchObject({client_input_id:'bot-direct-document-completed:'+reserved.id,source_kind:'notification'});

 const handoff=await f.readAll(o.taskId);
 const deliveryInput=handoff.bodies['document-delivery:'+reserved.id];
 expect(deliveryInput).toBeDefined();
 const review=JSON.parse(deliveryInput!.toString('utf8'));
 expect(review).toMatchObject({
  attemptId:reserved.id,originalTurnId:direct.turnId,
  artifacts:[{artifact:artifact.ref,ref:'artifact:'+artifact.ref.versionId}],
  validation:[{key:'check',status:'PASS',evidenceIds:[evidence.id]}],
  receipts:[{id:evidence.id,operationRef:check.receipt.operationRef,digest:check.receipt.proof.originalDigest}],
 });
 expect(handoff.bodies['artifact:'+artifact.ref.versionId]?.toString('utf8')).toContain('Count: 17');
 await expect(f.call(o.taskId,'wy_work_document_receipt',{attemptId:reserved.id,clientRequestId:'a004-original-author-check'})).rejects.toThrow();
 await expect(f.call(o.taskId,'wy_work_register_evidence',{attemptId:reserved.id,operationRef:check.receipt.operationRef})).rejects.toThrow();
 await f.readAll(o.taskId);
 const delivery=await f.call(o.taskId,'wy_work_request_delivery',{clientRequestId:'a004-original-delivery-key',summary:'Current Count: 17 and author validation pass.'});
 expect(delivery.state).toBe('awaiting-original-drain');
 expect(f.plans.hostRun(accepted.runId).run.state).toBe('running');
 await f.finish(o.taskId,'Controlled lead finished the request for delivery.','completed');
 await wait(()=>expect(f.plans.hostRun(accepted.runId).run.state).toBe('delivered'));
 const rows=f.db.prepare("SELECT id,kind,causation_id FROM bot_work_events WHERE work_run_id=? AND kind IN ('work-delivery-requested','work-delivery-verified') ORDER BY seq").all(accepted.runId);
 expect(rows).toMatchObject([{id:delivery.receiptId,kind:'work-delivery-requested',causation_id:'a004-original-delivery-key'},
  {kind:'work-delivery-verified',causation_id:delivery.receiptId}]);
 expect(f.count('tasks')).toBe(originalTaskCount);
 expect(f.count('agent_delegations')).toBe(0);
 sameOriginal(f,o);
},45000);

it('A004 can prepare the original Codex Task only with the resolved host-only profile and unchanged selection',()=>{
 const f=fixture();
 const proof=vi.spyOn(f.profiles,'profileProof').mockReturnValue(null);
 const selection={driverId:'codex-app-server' as const,profileId:selected.profileId,model:selected.model,effort:selected.effort,tier:'ask' as const};
 const taskId=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.projectDir,title:'Original Codex Task',selection});
 const work=f.draft({ordinaryTaskId:taskId}),scope=f.scope(work);
 expect(f.preparation.status(scope).state).toBe('blocked');
 proof.mockReturnValue({id:'controlled Codex receipt',digest:sha('receipt'),profileDigest:sha('profile'),runtimeFingerprint:sha('runtime'),executableDigest:sha('binary'),version:'0.173.0',driverId:'codex-app-server',tier:'ask'});
 expect(f.preparation.status(scope)).toMatchObject({state:'ready',taskId:null,originalTurn:null});
 expect(f.count('bot_work_actor_bindings')).toBe(0);
 expect(f.store.updateSelection(taskId,{...selection,effort:'low'},f.store.task(taskId)!.selection_revision).ok).toBe(true);
 expect(f.preparation.status(scope)).toMatchObject({state:'blocked',taskId:null,originalTurn:null});
 expect(f.count('bot_work_runs')).toBe(0);
});

it('A004 delivers a pre-confirmation group reply to the original Task once its ordinary run is idle',async()=>{
 const f=fixture({allowOrdinary:true});await f.qualify();
 const groups=new BotGroupService(f.works,f.teams,f.store,f.preparation);
 const group={projectId:'project',teamId:f.team.id,groupId:f.team.groupId};
 let work!:ReturnType<F['draft']>;
 let replyTurnId:string;
 const busyRequestId=randomUUID(),idleRequestId=randomUUID(),text='Clarification for this Work only; still awaiting approval.';
 const reply=(requestId:string)=>groups.send({...group,requestId,kind:'reply',workId:work.id,text});
 const original=await ordinary(f,async taskId=>{
  work=f.draft({ordinaryTaskId:taskId,confirmed:false});
  const before=counts(f);
  expect(await reply(busyRequestId)).toMatchObject({workId:work.id,taskId:null,turnId:null,detail:expect.stringContaining('原普通任务不能交由团队')});
  expect(counts(f)).toEqual(before);
 },async taskId=>{
  const sending=reply(idleRequestId),repeated=reply(idleRequestId);
  expect(groups.receipt({...group,requestId:idleRequestId})).toMatchObject({state:'recorded',taskId:null,turnId:null});
  const [receipt,duplicate]=await Promise.all([sending,repeated]);
  expect(receipt).toMatchObject({workId:work.id,state:'queued',taskId,recipient:{id:f.team.leadInstanceId},text});
  expect(receipt.turnId).toBeTruthy();
  replyTurnId=receipt.turnId!;
  expect(f.store.turn(receipt.turnId!)).toMatchObject({task_id:taskId,client_input_id:'bot-group-'+receipt.id,source_kind:'user'});
  expect(duplicate.turnId).toBe(receipt.turnId);
  expect((await reply(idleRequestId)).turnId).toBe(receipt.turnId);
  expect(groups.receipt({...group,requestId:busyRequestId})).toMatchObject({taskId:null,turnId:null});
  expect(f.db.prepare('SELECT count(*) FROM agent_turns WHERE client_input_id=?').pluck().get('bot-group-'+receipt.id)).toBe(1);
 });
 const preparation=await f.actualStarted(original.taskId);
 expect(preparation.turnId).not.toBe(replyTurnId!);
 await f.finish(original.taskId,'Controlled preparation asked for clarification.','completed');
 await wait(()=>expect(f.store.turn(replyTurnId!)?.status).toBe('started'));
 expect(f.instance(original.taskId).turns.at(-1)).toMatchObject({text});
 await f.finish(original.taskId,'Controlled lead acknowledged; no work has been authorized.','completed');
 await wait(()=>expect(f.store.turn(replyTurnId!)?.status).toBe('completed'));
 sameOriginal(f,original);
 expect(f.actors.hostBindingForTask(original.taskId)?.binding).toMatchObject({task_id:original.taskId,work_id:work.id,phase:'preparation'});
 expect(f.works.getWork(f.scope(work))).toMatchObject({id:work.id,state:'draft',run:null});
 expect(f.count('tasks')).toBe(1);
 expect(f.count('bot_plan_revisions')).toBe(0);
 expect(f.count('bot_execution_attempts')).toBe(0);
 expect(f.count('agent_delegations')).toBe(0);
},20000);

it('A005 tells the preparation lead to submit a candidate in the current turn after requirement confirmation',async()=>{
 const f=fixture();await f.qualify();
 const draft=f.draft({confirmed:false}),lead=await f.start(draft);
 const unconfirmed=metadata((await f.readAll(lead)).current);
 expect(unconfirmed).toMatchObject({confirmed:false,candidatePlanning:{tool:null}});
 expect(unconfirmed.candidatePlanning.instruction).toContain('请用户确认需求');

 const work=f.confirm(draft);
 const confirmed=metadata((await f.readAll(lead)).current);
 expect(confirmed).toMatchObject({confirmed:true,candidatePlanning:{tool:'wy_work_submit_plan',baseRevisionId:null,
  nodeReferences:{task:{itemId:'task-id'},ticket:{itemId:'group-id',ticketId:'ticket-id'}},
  delivery:{requiredOutputPurpose:'deliverable'},
 }});
 expect(confirmed.candidatePlanning.delivery.instruction).toContain('review-evidence');
 expect(confirmed.candidatePlanning.instruction).toMatch(/本轮.*无需.*重新确认.*预检和受理/);
 const plan=await f.call(lead,'wy_work_submit_plan',{workId:work.id,clientRequestId:randomUUID(),document:f.doc(work)});
 expect(plan).toMatchObject({state:'validated',requirementRevisionId:work.requirement.id});
 expect(f.count('bot_work_runs')).toBe(0);
 expect(f.count('bot_execution_attempts')).toBe(0);
},20000);

it('gives the preparation lead the required base after a rejected proposal',async()=>{
 const f=fixture();await f.qualify();
 const work=f.draft({confirmed:true}),lead=await f.start(work);
 const task=f.task(work);
 const rejected=await f.submit(work,lead,f.doc(work,[{...task,outputs:task.outputs.map(output=>({...output,purpose:'review-evidence'}))}]));
 expect(rejected.state).toBe('rejected');
 expect(rejected.diagnostics).toContainEqual({code:'delivery-purpose',path:'delivery.0',
  message:'最终交付只接受 purpose=deliverable 的成果。当前产出用途为 review-evidence，请按已确认范围修正交付引用。'});

 const correction=metadata((await f.readAll(lead)).current);
 expect(correction).toMatchObject({currentPlan:null,candidatePlanning:{tool:'wy_work_submit_plan',baseRevisionId:rejected.id}});
 expect(correction.candidatePlanning.instruction).toContain('即使原候选被拒绝');
 const revised=await f.call(lead,'wy_work_submit_plan',{workId:work.id,clientRequestId:randomUUID(),document:f.doc(work,[task],{
  baseRevisionId:correction.candidatePlanning.baseRevisionId,revisionReason:'Use only the agreed deliverable.',
 })});
 expect(revised).toMatchObject({state:'validated',baseRevisionId:rejected.id,diagnostics:[]});
 expect(f.count('bot_work_runs')).toBe(0);
 expect(f.count('bot_execution_attempts')).toBe(0);
},20000);

it.each([
 ['software-target-missing',{schema:1,recipes:[{node:{itemId:'one'},roleKey:'author',target:{node:{itemId:'one'},outputKey:'absent'},
  criterionIds:['AC1'],check:{kind:'author-self-test',key:'check'},
  recipe:{runtime:'bundled-node',entry:'entry.mjs',cases:[{id:'AC1',stdin:'',args:[],expectedStdout:'17',expectedExitCode:0}]}}]}],
 ['software-manifest-invalid',{schema:1,recipes:[]}],
] as const)('A038 returns %s before an unusable confirmed recipe can become the candidate',async(code,verificationManifest)=>{
 const f=fixture();await f.qualify();
 const draft=f.draft({verificationManifest}),lead=await f.start(draft),work=f.confirm(draft);
 const rejected=await f.submit(work,lead,f.doc(work));
 expect(rejected.state).toBe('rejected');
 expect(rejected.diagnostics).toContainEqual(expect.objectContaining({code}));
 expect(f.count('bot_work_runs')).toBe(0);
},20000);

it('A038 rejects an integration document at a confirmed software target before launch and accepts the corrected revision',async()=>{
 const f=fixture();await f.qualify();
 const node={itemId:'one'},target={node,outputKey:'out'};
 const draft=f.draft({verificationManifest:{schema:1,recipes:[{
  node,target,roleKey:f.author.revision.config.roleKeys[0],criterionIds:['AC1'],check:{kind:'author-self-test',key:'check'},
  recipe:{runtime:'bundled-node',entry:'entry.mjs',cases:[{id:'AC1',stdin:'',args:[],expectedStdout:'17',expectedExitCode:0}]},
 }]}});
 const lead=await f.start(draft),work=f.confirm(draft);
 const task=(kind:'implementation'|'integration')=>f.task(work,f.author,{
  access:{workspace:'isolated-worktree',mode:'write',policyRef:'confirmed-implementation',paths:[{path:'entry.mjs',operation:'write'}]},
  outputs:[{key:'out',artifactType:'implementation',template:{kind,version:1},purpose:'deliverable'}],
  validation:[{key:'check',criterionIds:['AC1'],expected:'Current implementation returns 17'}],
 });
 const rejected=await f.submit(work,lead,f.doc(work,[task('integration')]));
 expect(rejected.state).toBe('rejected');
 expect(rejected.diagnostics).toContainEqual(expect.objectContaining({code:'software-target-template',
  path:'entries.0.outputs.0.template.kind',message:expect.stringMatching(/one.*out.*implementation/)}));
 const planning=metadata((await f.readAll(lead)).current).candidatePlanning;
 expect(planning.softwareImplementation.integrationInstruction).toMatch(/implementation.*integration.*sources/);
 const revised=await f.call(lead,'wy_work_submit_plan',{workId:work.id,clientRequestId:randomUUID(),document:f.doc(work,[task('implementation')],{
  baseRevisionId:planning.baseRevisionId,revisionReason:'Bind the software target to its implementation.',
 })});
 expect(revised).toMatchObject({state:'validated',baseRevisionId:rejected.id});
 expect(f.count('bot_work_runs')).toBe(0);
},20000);

it('A097 exposes the confirmed software contract and recipe selectors to the original planning lead',async()=>{
 const f=fixture();await f.qualify();
 const target={node:{itemId:'one'},outputKey:'out'},roleKey=f.author.revision.config.roleKeys[0];
 const selector={node:target.node,roleKey,target,check:{kind:'author-self-test',key:'check'},criterionIds:['AC1']};
 const draft=f.draft({includeSpec:true,markdown:'Implement the confirmed change in entry.mjs.',verificationManifest:{schema:1,recipes:[{
  ...selector,recipe:{runtime:'bundled-node',entry:'entry.mjs',cases:[{id:'AC1',stdin:'',args:[],expectedStdout:'17',expectedExitCode:0}]},
 }]}});
 const lead=await f.start(draft);
 const initial=await f.readAll(lead);
 expect(metadata(initial.current).candidatePlanning.softwareImplementation).toBeUndefined();
 expect(Object.keys(initial.bodies)).not.toContain('verification-plan-keys:'+draft.requirement.id);
 const work=f.confirm(draft),inputs=await f.readAll(lead),ref='verification-plan-keys:'+work.requirement.id;
 const planning=metadata(inputs.current).candidatePlanning;
 const contract=planning.softwareImplementation;
 expect(contract).toMatchObject({
  access:{workspace:'isolated-worktree',mode:'write'},
  outputSections:expect.any(Array),
  verificationSelectors:ref,
  reviewAccess:{workspace:'private-work-documents',mode:'enforced-read-only',policyRef:documentWorkPolicyId,paths:[]},
  reviewSections:expect.arrayContaining([['scope','维度与实际核查范围']]),
 });
 expect(contract.reviewInstruction).toContain('每项 validation 需要可执行证据');
 expect(contract.reviewInstruction).toContain('documentCheck');
 expect(contract.reviewInstruction).toContain('独立技术和业务判决仍按实际证据分别提交');
 const spec=work.requirement.attachments.find(a=>a.name==='spec.md')!.content;
 expect(planning.attachmentInputs).toEqual([{kind:'attachment',revisionId:work.requirement.id,contentId:spec.id,digest:spec.digest}]);
 expect(spec.digest).not.toBe(work.requirement.digest);
 expect(planning.fieldContract.outputs).toMatch(/key.*artifactType.*template.*purpose/);
 expect(planning.fieldContract.outputs).toContain('purpose 只能取 deliverable、support、review-evidence、test-evidence');
 expect(planning.fieldContract.outputs).toContain('中间成果用 support');
 const template=botPlanTaskSchema.shape.outputs.element.shape.template;
 expect(planning.fieldContract.outputs).toContain('template.kind 只能取 '+template.shape.kind.options.join('、'));
 for(const [invalid,valid] of [['design-document','design'],['review-report','review']]){
  expect(template.safeParse({kind:invalid,version:1}).success).toBe(false);
  expect(template.safeParse({kind:valid,version:1}).success).toBe(true);
 }
 expect(planning.fieldContract.stages).toMatch(/id.*title.*goal/);
 const methods=botPlanTaskSchema.shape.methods;
 const catalog={key:'architect',version:'1.0.0',packageDigest:'a'.repeat(64)};
 expect(methods.safeParse([catalog]).success).toBe(false);
 expect(planning.fieldContract.methods).toContain(Object.keys(methods.element.shape).join('、'));
 expect(planning.fieldContract.methods).toMatch(/role-directory.*availableOfficialMethods.*key.*version/);
 expect(planning.fieldContract.methods).toContain('未选方法时填空数组');
 expect(methods.safeParse([{capabilityId:'official-architect',packageDigest:catalog.packageDigest,reason:'核对设计的边界'}]).success).toBe(true);
 expect(planning.nodeReferences.instruction).toMatch(/dependsOn.*对象/);
 expect(planning.fieldContract.access).toContain('非空字符串');
 expect(planning.fieldContract.validation).toMatch(/expected.*automaticTransientRetry.*onBusinessFailure/);
 expect(planning.fieldContract.review).toContain('独立审核任务的节点引用');
 expect(JSON.parse(inputs.bodies[ref]!.toString('utf8'))).toEqual([selector]);
 expect(Object.keys(inputs.bodies)).not.toContain('attachment:'+work.requirement.attachments[0]!.content.id);
 const candidate=await f.call(lead,'wy_work_submit_plan',{workId:work.id,clientRequestId:randomUUID(),document:f.doc(work,[f.task(work,f.author,{
  inputs:[{kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest},...planning.attachmentInputs],
  access:{...contract.access,policyRef:'confirmed-implementation',paths:[{path:'entry.mjs',operation:'write'}]},
  outputs:[{key:'out',artifactType:'implementation',template:contract.outputTemplate,purpose:'deliverable'}],
  validation:[{key:selector.check.key,criterionIds:selector.criterionIds,expected:'Current implementation returns 17'}],
 })])});
 expect(candidate).toMatchObject({state:'validated'});
 expect(contract.outputTemplate).toEqual({kind:'implementation',version:1});
 const original=await f.finish(lead,'The candidate was submitted for software preflight.','completed');
 await wait(()=>expect(f.admission(work,lead,original.turnId)?.state).toBe('released'));
 const preflight=f.launches.prepareWork(f.launchInput(work,candidate));
 expect(preflight).toMatchObject({state:'rejected',run:null,
  settlementChecks:expect.arrayContaining([expect.objectContaining({key:'enforced-access',state:'blocked'})])});
 expect(f.count('bot_work_runs')).toBe(0);
 expect(f.count('bot_execution_attempts')).toBe(0);
 expect(f.count('agent_delegations')).toBe(0);
},20000);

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


// This is a new independent controlled I fixture, not a true native writer.
// The existing in-memory carrier merely supplies inert M14 event shapes.
// All NEW supplement authority, decisions, current context, lifecycle,
// budget/resource, artifact and evidence checks are unmocked candidate
// production. No external supplier, App, raw project command, real native
// qualification, Git effect or old business root is used.
function trustedControl(f:F){
 const handlers=new Map<string,(event:any,...args:any[])=>unknown>(),local={kind:'a028-green-trusted-local-user-I'},other={kind:'not-local-user'};
 const router=createBotControlController({works:f.works,budget:f.budget,admissions:f.admissions,control:f.control},e=>(e as unknown)===local);
 registerRPCRouter({botControls:router},{handle:(key:string,fn:any)=>handlers.set(key,fn)} as never);
 return (input:any,allowed=true)=>handlers.get('botControls.decide')!(allowed?local:other,input) as ReturnType<typeof f.control.decide>;
}
const countBusiness=(f:F,runId:string,child:string)=>({
 attempts:f.attempts.listInternal(runId).length,
 handoffs:f.count('bot_handoffs'),
 actualTasks:f.count('agent_tasks'),allRuns:f.count('capability_runs'),allTurns:f.count('agent_turns'),
 actualDelegations:f.count('agent_delegations'),actualAgentAttempts:f.count('agent_delegation_attempts'),
 childRuns:Number(f.db.prepare('SELECT count(*) FROM capability_runs WHERE task_id=?').pluck().get(child)),
 childTurns:Number(f.db.prepare('SELECT count(*) FROM agent_turns WHERE task_id=?').pluck().get(child)),
 artifactVersions:f.count('bot_artifact_versions'),qualityReceipts:f.count('bot_review_receipts'),
 budgetOps:f.count('bot_budget_operations'),admissions:f.count('bot_admissions'),
 dispatchIntents:Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent'").pluck().get(runId)),
 actualIssueEvents:Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='native-turn-issue-authorized'").pluck().get(runId)),
});
const controls=(f:F,runId:string)=>plainRows(f,'SELECT id,request_key,action,input_json,receipt_json FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid',runId);
const events=(f:F,runId:string,kind:string)=>plainRows(f,'SELECT id,authority,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind=? ORDER BY seq',runId,kind);
const json=(v:unknown)=>JSON.parse(JSON.stringify(v));
async function finishAndClose(f:F,w:ReturnType<F['draft']>,taskId:string,text:string){
 const ended=await f.finish(taskId,text);
 await wait(()=>expect(f.admission(w,taskId,ended.turnId)?.state).toBe('released'));
 const idle=f.runs.runForTask(taskId);
 if(idle){expect(idle.turnId).toBeNull();await f.runs.close(idle.runId);}
 await wait(()=>expect(f.db.prepare("SELECT count(*) FROM capability_runs WHERE task_id=? AND ended_at IS NULL").pluck().get(taskId)).toBe(0));
 return ended;
}
async function readExactLeadState(f:F,taskId:string,oldAttemptId:string){
 const delivered=await f.readAll(taskId);
 const ref=delivered.current.inputs.find((x:any)=>x.ref==='current-runtime-state');
 const bytes=delivered.bodies['current-runtime-state'];
 expect(ref).toBeTruthy();expect(bytes).toBeTruthy();expect(sha(bytes)).toBe(ref.digest);
 const parsed=JSON.parse(bytes.toString('utf8')),prior=parsed.attempts.find((x:any)=>x.id===oldAttemptId);
 expect(prior).toBeTruthy();
 return {digest:ref.digest,prior,read:delivered};
}
function childBudget(f:F,w:ReturnType<F['draft']>,childId:string){
 return f.budget.summary(w.id).operations.filter(o=>o.input.taskId===childId);
}

it('DEV113 R35 actual HostTools and Work authority hold synthetic phased native context before the next plan effect',async()=>{
 const f=fixture();await f.qualify();
 f.runs.attachManagedContextInvalidation(({taskId,runId,turnId,event})=>{
  const identity=f.runtime.identity({taskId,runId,turnId});
  expect(identity).toMatchObject({nativeSessionId:event.nativeSessionId,nativeTurnId:event.nativeTurnId});
  f.runtime.context.invalidate(identity,'known-native-event',event.nativeEventKey);
 });
 const draft=f.draft({title:'R35 controlled context fixture'}),lead=await f.start(draft),w=f.confirm(draft);
 const source=f.source(lead),identity=f.runtime.identity(source),run=f.runs.active(source.runId)!;
 expect(run.managedContext?.capability.notification.kind).toBe('verified');
 const read=await f.readAll(lead),prior=read.current.inputs.find((i:any)=>i.required!==false);
 expect(prior).toBeTruthy();
 const native=run.instance as ControlledClaude,counts=()=>f.count('bot_plan_revisions'),before=counts();
 const event={type:'managed-context-discontinuity' as const,nativeSessionId:identity.nativeSessionId,nativeTurnId:identity.nativeTurnId,trigger:'unknown' as const,nativeCompactionId:'controlled-context-item'};
 const planInput={workId:w.id,clientRequestId:randomUUID(),document:f.doc(w)};
 native.events.emit({...event,nativeEventKey:'controlled-context-start',phase:'started'});
 expect(f.runs.active(source.runId)?.managedContextCompacting).toBe(true);
 await expect(f.call(lead,'wy_work_context')).rejects.toThrow('授权未验证');
 await expect(f.call(lead,'wy_work_input',{ref:prior.ref,offset:0})).rejects.toThrow('授权未验证');
 await expect(f.call(lead,'wy_work_submit_plan',planInput)).rejects.toThrow('授权未验证');
 expect(counts()).toBe(before);
 native.events.emit({...event,nativeEventKey:'controlled-context-complete',phase:'completed'});
 await expect(f.call(lead,'wy_work_submit_plan',planInput)).rejects.toThrow('重新读取');
 expect(counts()).toBe(before);
 await f.readAll(lead);
 native.events.emit({...event,nativeEventKey:'controlled-context-start',phase:'started'});
 expect(await f.call(lead,'wy_work_submit_plan',planInput)).toMatchObject({state:'validated'});
 expect(counts()).toBe(before+1);
});

it.each(['same profile','changed profile','ended turn'] as const)('A089 renews the original profile before a document effect (%s)',async scenario=>{
 let expired=false;
 let release!:()=>void;
 const pending=new Promise<void>(resolve=>{release=resolve;});
 const refresh=vi.fn((_taskId:string)=>expired?pending.then(()=>{if(scenario!=='changed profile')expired=false;}):undefined);
 const f=fixture({refreshWorkProfile:refresh});
 await f.qualify();
 const draft=f.draft(),lead=await f.start(draft),w=f.confirm(draft);
 const accepted=await f.accepted(w,lead,await f.submit(w,lead));
 await f.actualStarted(lead);
 const {a,childId,source}=await childFor(f,lead,accepted.runId);
 await f.readAll(childId);
 const current=f.profiles.currentHostOnlyRun.bind(f.profiles);
 vi.spyOn(f.profiles,'currentHostOnlyRun').mockImplementation((...args)=>expired?null:current(...args));
 refresh.mockClear();
 expired=true;
 const call=f.call(childId,'wy_work_submit_artifact',{attemptId:a.id,clientRequestId:'original-after-expiry',outputKey:'out',
  sections:{goal:'Read the approved work.',result:'Count: 17',evidence:'Immutable fixture bytes',limits:'Controlled Work verification'},gitCandidate:null});
 void call.catch(()=>{});
 try{
  expect(refresh).toHaveBeenCalledExactlyOnceWith(childId);
  expect(f.count('bot_artifact_versions')).toBe(0);
  if(scenario==='ended turn')await f.finish(childId);
  release();
  if(scenario==='same profile'){
   expect((await call).ref.ordinal).toBe(1);
   expect(f.source(childId)).toEqual(source);
   expect(f.count('bot_artifact_versions')).toBe(1);
  }else{
   await expect(call).rejects.toThrow(scenario==='ended turn'?'没有当前实际受管':'当前真实角色、通道或授权未验证');
   expect(f.count('bot_artifact_versions')).toBe(0);
  }
 }finally{release();await call.catch(()=>{});}
});

it('A089 records only a permitted original manual compaction through the Work user endpoint',async()=>{
 let expired=false;
 const refreshWorkProfile=vi.fn((_taskId:string)=>expired?Promise.resolve().then(()=>{expired=false;}):undefined);
 const f=fixture({refreshWorkProfile});await f.qualify();
 const draft=f.draft(),lead=await f.start(draft),w=f.confirm(draft);
 const accepted=await f.accepted(w,lead,await f.submit(w,lead));
 const active=await f.actualStarted(lead),run=f.runs.runForTask(lead)!;
 const handlers=new Map<string,(event:any,input:any)=>unknown>(),local={kind:'trusted-compact-fixture'};
 const router=createBotControlController({works:f.works,budget:f.budget,admissions:f.admissions,control:f.control,context:f.runtime},e=>(e as unknown)===local);
 registerRPCRouter({botControls:router},{handle:(key:string,fn:any)=>handlers.set(key,fn)} as never);
 const invoke=(input:{taskId:string;runId:string;requestId:string},sender:unknown=local)=>
   Promise.resolve().then(()=>handlers.get('botControls.compactContext')!(sender,input)) as ReturnType<typeof f.runtime.requestManualCompaction>;
 const input={taskId:lead,runId:run.runId,requestId:randomUUID()};
 const driver=f.instance(lead);
 let release!:()=>void;
 const hold=new Promise<void>(resolve=>{release=resolve;});
 const issued=vi.fn();
 const compact=vi.fn(async (beforeIssue:()=>void)=>{
   beforeIssue();issued();await hold;
   return {outcome:'completed' as const,nativeThreadId:driver.nativeId,nativeTurnId:'controlled-manual-turn',nativeCompactionId:'controlled-manual-item'};
 });
 Object.assign(driver,{compactManagedContext:compact});
 await expect(invoke(input,{})).rejects.toThrow('可信主界面');
 await expect(invoke(input)).rejects.toThrow('空闲');
 expect(compact).not.toHaveBeenCalled();
 await f.finish(lead);
 await wait(()=>expect(f.admission(w,lead,active.turnId)?.state).toBe('released'));
 const originalTurns=driver.turns.length,originalBudgets=f.budget.summary(w.id).usedManagedTurns;
 const current=f.profiles.currentHostOnlyRun.bind(f.profiles);
 vi.spyOn(f.profiles,'currentHostOnlyRun').mockImplementation((...args)=>expired?null:current(...args));
 refreshWorkProfile.mockClear();
 expired=true;
 await expect(f.runs.command(run.runId,'compact')).rejects.toThrow('旁路');
 const pending=invoke(input);
 void pending.catch(()=>{});
 try{
   await wait(()=>expect(issued).toHaveBeenCalledOnce());
   expect(refreshWorkProfile).toHaveBeenCalledExactlyOnceWith(lead);
   const original=f.store.turnByClientInput(lead,'managed-context-compaction:'+input.requestId)!;
   expect(original).toMatchObject({run_id:run.runId,status:'dispatching',native_turn_id:null});
   expect(f.budget.summary(w.id).usedManagedTurns).toBe(originalBudgets+1);
   expect(f.runs.busy(run.runId)).toBe(true);
   expect(f.runs.runForTask(lead)?.turnId).toBeNull();
   await expect(f.call(lead,'wy_work_context')).rejects.toThrow('当前实际受管 Run/turn');
   await expect(invoke(input)).resolves.toEqual({turnId:original.turn_id,status:'dispatching'});
   expect(compact).toHaveBeenCalledOnce();
   release();
   await expect(pending).resolves.toEqual({turnId:original.turn_id,status:'completed'});
   await wait(()=>expect(f.admission(w,lead,original.turn_id)?.state).toBe('released'));
   expect(f.store.turn(original.turn_id)).toMatchObject({run_id:run.runId,native_turn_id:'controlled-manual-turn',status:'completed'});
   expect(f.runs.runForTask(lead)?.bindingId).toBe(run.bindingId);
   expect(driver.turns).toHaveLength(originalTurns);
   expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='manual-context-compaction-requested'").pluck().get(accepted.runId)).toBe(1);
   expect(f.attempts.listInternal(accepted.runId)).toHaveLength(0);
   expect(f.count('bot_artifact_versions')).toBe(0);
   await expect(invoke(input)).resolves.toEqual({turnId:original.turn_id,status:'completed'});
   await expect(invoke({...input,runId:randomUUID(),requestId:randomUUID()})).rejects.toThrow('原受管原生会话');
   const current=f.budget.summary(w.id);
   f.budget.savePolicy({...f.scope(w),expectedRevisionId:current.policy.id,policy:{maxManagedTurns:current.usedManagedTurns,estimateLimit:null,hardMoneyLimit:null},reason:'Controlled fixture cap'});
   const capped={...input,requestId:randomUUID()};
   await expect(invoke(capped)).rejects.toThrow('到限');
   expect(f.store.turnByClientInput(lead,'managed-context-compaction:'+capped.requestId)).toBeUndefined();
   expect(compact).toHaveBeenCalledOnce();
 }finally{release();await pending.catch(()=>{});}
});

it.each(['budget changed','native terminal lost'] as const)('A089 does not reissue compaction when %s',async scenario=>{
 const f=fixture();await f.qualify();
 const draft=f.draft(),lead=await f.start(draft),w=f.confirm(draft);
 await f.accepted(w,lead,await f.submit(w,lead));
 await f.actualStarted(lead);
 const ended=await f.finish(lead);
 await wait(()=>expect(f.admission(w,lead,ended.turnId)?.state).toBe('released'));
 const run=f.runs.runForTask(lead)!,initial=f.budget.summary(w.id);
 const command=vi.fn(async (beforeIssue:()=>void)=>{
   if(scenario==='budget changed'){
     f.budget.savePolicy({...f.scope(w),expectedRevisionId:initial.policy.id,
       policy:{maxManagedTurns:initial.usedManagedTurns,estimateLimit:null,hardMoneyLimit:null},reason:'Controlled budget change before emission'});
   }
   beforeIssue();
   throw Error('Original native terminal missing');
 });
 Object.assign(f.instance(lead),{compactManagedContext:command});
 const input={taskId:lead,runId:run.runId,requestId:randomUUID()};
 await expect(f.runtime.requestManualCompaction(input)).rejects.toThrow(scenario==='budget changed'?'预算':'Original native terminal missing');
 const original=f.store.turnByClientInput(lead,'managed-context-compaction:'+input.requestId)!;
 expect(original).toMatchObject(scenario==='budget changed'?
   {status:'failed',run_id:null,native_turn_id:null}:{status:'unknown',run_id:run.runId,native_turn_id:null});
 if(scenario==='budget changed'){
   const operation=f.budget.summary(w.id).operations.find(op=>op.input.turnId===original.turn_id);
   expect(operation?.issuedAt).toBeNull();
   await expect(f.runtime.requestManualCompaction(input)).resolves.toEqual({turnId:original.turn_id,status:'failed'});
 }else{
   await wait(()=>expect(f.admission(w,lead,original.turn_id)?.state).toBe('unknown'));
   await expect(f.runtime.requestManualCompaction(input)).rejects.toThrow('原受管原生会话');
 }
 expect(command).toHaveBeenCalledOnce();
 expect(f.count('bot_artifact_versions')).toBe(0);
});

it('A092 blocks the original HostTools dispatch after compaction even when the same lead has read the current contract again',async()=>{
 const f=fixture();await f.qualify();
 f.runs.attachManagedContextInvalidation(({taskId,runId,turnId,event})=>{
  f.runtime.context.invalidate(f.runtime.identity({taskId,runId,turnId}),'known-native-event',event.nativeEventKey);
 });
 const draft=f.draft({title:'A092 original waiting dispatch fixture'}),lead=await f.start(draft),work=f.confirm(draft);
 const plan=await f.submit(work,lead),{runId}=await f.accepted(work,lead,plan);
 const source=await f.actualStarted(lead),identity=f.runtime.identity(source),native=f.instance(lead);
 await f.readAll(lead);
 const attempt=await f.call(lead,'wy_work_prepare_attempt',reserveInput(f,runId,'one'));
 await f.readAll(lead);
 let entered!:()=>void,resume!:()=>void;
 const reached=new Promise<void>(resolve=>{entered=resolve;}),barrier=new Promise<void>(resolve=>{resume=resolve;});
 const delegate=DelegationService.prototype.delegateManaged;
 vi.spyOn(DelegationService.prototype,'delegateManaged').mockImplementation(async function(this:DelegationService,...args){
  entered();
  await barrier;
  return delegate.apply(this,args);
 });
 const before={tasks:f.count('agent_tasks'),turns:f.count('agent_turns'),delegations:f.count('agent_delegations')};
 const action=f.call(lead,'wy_work_dispatch',{attemptId:attempt.id});
 const observed=action.then(value=>({value}),error=>({error}));
 try{
  await Promise.race([reached,observed.then(result=>{throw Error('未到达真实委派前的等待边界',{cause:result});})]);
  const event={type:'managed-context-discontinuity' as const,nativeSessionId:identity.nativeSessionId,nativeTurnId:identity.nativeTurnId,
   trigger:'unknown' as const,nativeCompactionId:'waiting-dispatch-compaction'};
  native.events.emit({...event,nativeEventKey:'waiting-dispatch-start',phase:'started'});
  expect(f.runs.active(source.runId)?.managedContextCompacting).toBe(true);
  native.events.emit({...event,nativeEventKey:'waiting-dispatch-complete',phase:'completed'});
  expect(f.runs.active(source.runId)?.managedContextCompacting).toBe(false);
  await f.readAll(lead);
 }finally{resume();}
 expect(await observed).toMatchObject({error:{message:'原派发执行前身份/实际授权已变化'}});
 expect({tasks:f.count('agent_tasks'),turns:f.count('agent_turns'),delegations:f.count('agent_delegations')}).toEqual(before);
 expect(events(f,runId,'native-dispatch-intent')).toHaveLength(1);
 expect(rowFor(f,attempt.id).agent_task_id).toBeNull();
});

it('A092 withdraws original host-tool authority before stop callbacks and the native interrupt',async()=>{
 const f=fixture();await f.qualify();
 const draft=f.draft({title:'A092 stop callback authority'}),lead=await f.start(draft),work=f.confirm(draft);
 const source=f.source(lead),native=f.instance(lead);
 await f.readAll(lead);
 const before=f.count('bot_plan_revisions');
 const proposal={workId:work.id,clientRequestId:randomUUID(),document:f.doc(work)};
 const business=new HostBusinessRequests({store:f.store,run:id=>f.runs.runForTask(id),
  hasOwner:id=>!!f.runs.runForTask(id),notify:()=>{}});
 let submittedDuringStop:Promise<unknown>|undefined;
 business.register('controlled-stop-callback',{validate:async()=>{},execute:async()=>{},stop:taskId=>{
  if(taskId!==lead)return;
  expect(native.interrupts).toBe(0);
  expect(f.store.turn(source.turnId)?.status).toBe('started');
  const original=f.call(lead,'wy_work_submit_plan',proposal);
  submittedDuringStop=original.then(value=>({value}),error=>({error}));
 }});
 f.tasks.attachBusiness(business);
 try{
  await expect(f.tasks.stop(lead,false,source.runId)).resolves.toEqual({stopped:true});
  expect(submittedDuringStop).toBeDefined();
  expect(await submittedDuringStop).toMatchObject({error:{message:'实际宿主原生会话或角色许可不可核'}});
  expect(f.count('bot_plan_revisions')).toBe(before);
  expect(native.interrupts).toBe(1);
 }finally{await business.close();}
});

it.each([true,false])('A098 notifies the lead once after its own intermediate document drains only with a passing gate (%s)',async valid=>{
 const f=fixture();await f.qualify();
 const draft=f.draft({title:'A098 lead specification and downstream document'}),lead=await f.start(draft),work=f.confirm(draft);
 const owner=f.actors.hostBindingForTask(lead)!;
 const direct=f.task(work,f.team.members.find(member=>member.id===owner.binding.instance_id)!,{
  access:{mode:'enforced-read-only',policyRef:documentWorkPolicyId,workspace:'private-work-documents',paths:[]},
  outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'support'}]});
 const downstream=f.task(work,f.author,{id:'two',dependsOn:[{itemId:'one'}],inputs:[
  ...direct.inputs,{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}]});
 const plan=await f.submit(work,lead,f.doc(work,[direct,downstream],{delivery:[{node:{itemId:'two'},outputKey:'out'}]}));
 const {runId}=await f.accepted(work,lead,plan);
 await f.actualStarted(lead);
 await f.readAll(lead);
 const a=await f.call(lead,'wy_work_prepare_attempt',reserveInput(f,runId,'one'));
 await f.readAll(lead);
 expect(await f.call(lead,'wy_work_dispatch',{attemptId:a.id})).toMatchObject({direct:true,mayIssueNative:false});
 const ctx=metadata((await f.readAll(lead)).current);
 expect(ctx.handoffTargets).toBeUndefined();
 expect(ctx.directDocumentInstruction).toContain('不调用 wy_work_propose_handoff');
 await submittedDocument(f,lead,a.id,valid?'Count: 17':'Count: 19');
 const check=await checkedDocument(f,lead,a.id);
 await f.readAll(lead);
 await f.call(lead,'wy_work_register_evidence',{attemptId:a.id,operationRef:check.receipt.operationRef});
 const notice=()=>f.store.turnByClientInput(lead,'bot-direct-document-downstream:'+a.id);
 expect(notice()).toBeFalsy();
 await f.finish(lead,'Lead submitted the intermediate specification.','completed');
 await wait(()=>expect(f.attempts.row(a.id).settled_at).not.toBeNull());
 expect(f.quality.nodeGate(runId,'one').status==='PASS').toBe(valid);
 expect(f.quality.deliveryReadiness(runId).ready).toBe(false);
 expect(f.count('agent_delegations')).toBe(0);
 f.hostRuntime.reconcile(work.id);
 f.hostRuntime.reconcile(work.id);
 if(!valid){expect(notice()).toBeFalsy();return;}
 expect(notice()).toMatchObject({source_kind:'notification'});
 const next=await f.actualStarted(lead);
 expect(next.turnId).toBe(notice()!.turn_id);
 expect(f.count('bot_execution_attempts')).toBe(1);
 await childFor(f,lead,runId,'two');
 expect(f.count('agent_delegations')).toBe(1);
},30000);

it('A092 refuses the fully read direct submission while its original private directory is inaccessible',async()=>{
 const f=fixture();await f.qualify();
 const draft=f.draft({title:'A092 direct private workspace permission'}),lead=await f.start(draft),work=f.confirm(draft);
 const owner=f.actors.hostBindingForTask(lead)!;
 const plan=await f.submit(work,lead,f.doc(work,[f.task(work,f.team.members.find(member=>member.id===owner.binding.instance_id)!)]));
 const {runId}=await f.accepted(work,lead,plan);
 const source=await f.actualStarted(lead);
 await f.readAll(lead);
 const attempt=await f.call(lead,'wy_work_prepare_attempt',reserveInput(f,runId,'one'));
 await f.readAll(lead);
 expect(await f.call(lead,'wy_work_dispatch',{attemptId:attempt.id})).toMatchObject({direct:true,mayIssueNative:false});
 await f.readAll(lead);
 const directory=f.store.task(lead)!.cwd,original=lstatSync(directory);
 const submission={attemptId:attempt.id,clientRequestId:'a092-original-output',outputKey:'out',
  sections:{goal:'State the confirmed count.',result:'Count: 17',evidence:'Current confirmed input.',limits:'Private document only.'},gitCandidate:null};
 const durable=()=>({outputs:f.count('bot_artifact_versions'),attempts:f.count('bot_execution_attempts'),effects:effectCount(f,lead,'submit-artifact')});
 const before=durable();
 try{
  chmodSync(directory,0o000);
  expect(lstatSync(directory).ino).toBe(original.ino);
  await expect(f.call(lead,'wy_work_submit_artifact',submission)).rejects.toThrow('授权未验证');
  expect(durable()).toEqual(before);
 }finally{chmodSync(directory,original.mode&0o777);}
 expect(f.source(lead)).toEqual(source);
 await f.readAll(lead);
 expect(await f.call(lead,'wy_work_submit_artifact',submission)).toMatchObject({ref:{ordinal:1}});
 expect(f.count('bot_artifact_versions')).toBe(before.outputs+1);
});

it('A028 green: exact trusted decision and one bounded old-task missing-output supplement, actual controlled document verification',async()=>{
 const f=fixture();await f.qualify();
 expect(f.count('bot_native_profile_probes')).toBe(0);
 const draft=f.draft({title:'A028 new independent synthetic document supplement',markdown:'Only this approved local synthetic text. Record Count: 17 in the original structured document; do not execute tools.'});
 const lead=await f.start(draft),w=f.confirm(draft),plan=await f.submit(w,lead,f.doc(w,[f.task(w,f.author)]));
 expect(plan.state).toBe('validated');
 const launch=await f.accepted(w,lead,plan),runId=launch.runId;await f.actualStarted(lead);
 const child=await childFor(f,lead,runId,'one'),originalSource=child.source,oldActor=f.actors.resolve(originalSource);
 const oldPhysical=f.privateWorkspaces.current(f.attempts.row(child.a.id));
 const oldRun=f.store.run(originalSource.runId)!,oldBinding=f.store.binding(oldRun.binding_id)!;
 expect(oldActor.memberId).toBe(f.author.id);expect(oldActor.workRunId).toBe(runId);
 const tail='合成原资料已核，Count: 17。此回合回复结束。';
 const ended=await f.finish(child.childId,tail);expect(ended).toEqual(originalSource);
 const original=await waitSettled(f,w,child.a.id,'completed');
 const terminal=originalM14TurnTerminal(f.store,child.childId,ended.turnId)!;
 expect(terminal).toBeTruthy();expect(terminal.turn.status).toBe('completed');expect(f.attempts.terminalVerified(original)).toBe(true);
 const oldAdmission=f.admission(w,child.childId,ended.turnId)!;
 expect(oldAdmission).toMatchObject({state:'released',drain:{nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true}});
 expect(f.count('bot_artifact_versions')).toBe(0);expect(f.count('bot_review_receipts')).toBe(0);
 expect(f.quality.nodeGate(runId,'one').status).toBe('BLOCKED');expect(f.quality.deliveryReadiness(runId).ready).toBe(false);
 const resultKey='result-'+original.agent_attempt_id;
 await wait(()=>expect(f.store.queuedTurns(lead).some(t=>t.client_input_id===resultKey)).toBe(true));
 await f.finish(lead,'Controlled original dispatcher ended; original result is next.');
 const oldNotice=await observeNotice(f,lead,resultKey);
 expect(oldNotice.actualResult).toMatchObject({taskId:child.childId,attemptId:original.agent_attempt_id,resultRevision:1});
 await finishAndClose(f,w,lead,'Full original result consumed, but its structured artifact is missing.');
 const idle=f.runs.runForTask(child.childId);if(idle){expect(idle.turnId).toBeNull();await f.runs.close(idle.runId);}
 const oldResults=f.results.list(runId).filter(x=>x.attemptId===original.id);
 expect(oldResults).toHaveLength(1);
 const oldResult=oldResults[0];
 expect(oldResult).toMatchObject({state:'consumed',retainedVerified:true,consumer:{kind:'attempt-terminal',verified:true},proof:{fullOutput:{complete:true},key:{taskId:child.childId,attemptId:original.agent_attempt_id,resultRevision:1}}});
 expect(f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()).toBe(0);
 expect(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get()).toBe(0);
 const pre=f.quality.missingOutputSupplements(runId);
 expect(pre).toHaveLength(1);expect(pre[0]).toMatchObject({previousAttemptId:original.id,taskId:child.childId,memberId:original.member_id,decisionId:null,state:'awaiting-user',resultReceiptId:oldResult.id,resultRevision:1,missingOutputKeys:['out']});
 expect(f.quality.safeMissingOutputSupplementInput(original.id)).toBeNull();
 const noCurrentPermission=vi.spyOn(f.attempts,'canSupplementMissingOutput').mockReturnValue(false);
 try{
   const before=f.plans.hostRun(runId).run,counts=countBusiness(f,runId,child.childId),priorControls=controls(f,runId);
   expect(f.quality.missingOutputSupplements(runId)).toMatchObject([{...pre[0],state:'blocked'}]);
   expect(()=>trustedControl(f)({projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:runId,
     expectedVersion:before.version,clientRequestId:randomUUID(),action:'missing-output-supplement',
     missingAttemptId:original.id,reason:'Original missing output with current permission unavailable'})).toThrow('当前权限不可核');
   expect(f.quality.safeMissingOutputSupplementInput(original.id)).toBeNull();
   expect(f.plans.hostRun(runId).run.version).toBe(before.version);
   expect(controls(f,runId)).toEqual(priorControls);
   expect(countBusiness(f,runId,child.childId)).toEqual(counts);
 }finally{noCurrentPermission.mockRestore();}

 // General Continue has its own normal lead system turn; it must NOT grant
 // or automatically schedule a missing-output supplement.
 const decide=trustedControl(f),cur=f.plans.hostRun(runId).run;
 const continueInput={projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:runId,clientRequestId:randomUUID(),expectedVersion:cur.version,action:'continue',reason:'Existing original Work continuation; it is not targeted supplement authority.'};
 const cont=decide(continueInput);const continued=await f.actualStarted(lead);
 expect(f.store.turn(continued.turnId)).toMatchObject({client_input_id:'bot-continue:'+cont.id,source_kind:'system'});
 const noGrant=await readExactLeadState(f,lead,original.id);expect(Object.prototype.hasOwnProperty.call(noGrant.prior,'missingOutputSupplement')).toBe(false);
 const initialCounts=countBusiness(f,runId,child.childId),initialControl=controls(f,runId),initialBudget=json(f.budget.summary(w.id));
 const exactWithoutGrant={workRunId:runId,node:{itemId:'one'},contractDigest:original.contract_digest,previousId:original.id,reason:'missing-output-supplement' as const,instruction:missingOutputSupplementInstruction};
 let noGrantError='';try{await f.call(lead,'wy_work_prepare_reattempt',exactWithoutGrant);}catch(e){noGrantError=e instanceof Error?e.message:String(e);}
 expect(noGrantError).toContain('缺原尝试明确安全终态及受权续接凭据');
 expect(countBusiness(f,runId,child.childId)).toEqual(initialCounts);expect(controls(f,runId)).toEqual(initialControl);
 expect(countBusiness(f,runId,child.childId)).toEqual(initialCounts);expect(json(f.budget.summary(w.id))).toEqual(initialBudget);
 expect(events(f,runId,'missing-output-supplement-authorized')).toEqual([]);

 // The targeted authorization is a genuine candidate production local-user
 // controller decision. Its receipt is deliberately not a native request.
 const current=f.plans.hostRun(runId).run;
 const targeted={projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:runId,clientRequestId:randomUUID(),expectedVersion:current.version,action:'missing-output-supplement',missingAttemptId:original.id,reason:'One explicit bounded completion of the original missing structured document; same original actor and approved scope.'};
 expect(()=>decide(targeted,false)).toThrow('仅可信主界面');
 // Wrong target is a random absent attempt UUID in this synthetic own DB,
 // not an actual unauthorized target or foreign user object.
 expect(()=>decide({...targeted,clientRequestId:randomUUID(),missingAttemptId:randomUUID()})).toThrow();
 expect(f.plans.hostRun(runId).run.version).toBe(current.version);
 expect(countBusiness(f,runId,child.childId)).toEqual(initialCounts);expect(controls(f,runId)).toEqual(initialControl);
 const grant=decide(targeted);
 expect(grant).toMatchObject({action:'missing-output-supplement',workRunId:runId,state:current.state,version:current.version+1,pendingDrain:false});
 expect(decide(targeted)).toEqual(grant);
 expect(()=>decide({...targeted,reason:'Different synthetic decision intent'})).toThrow('原工作处置键已用于异意图');
 expect(()=>decide({...targeted,clientRequestId:randomUUID(),expectedVersion:grant.version})).toThrow('原缺成果补证决定不存在或已登记');
 expect(f.plans.hostRun(runId).run.version).toBe(grant.version);
 // Observe at least one normal coordinator interval: neither new child
 // nor another lead input is issued merely by granting the decision.
 await new Promise(r=>setTimeout(r,1150));
 expect(countBusiness(f,runId,child.childId)).toEqual(initialCounts);
 expect(json(f.budget.summary(w.id))).toEqual(initialBudget);
 expect(f.source(lead)).toEqual(continued);
 const authorized=events(f,runId,'missing-output-supplement-authorized');expect(authorized).toHaveLength(1);
 expect(authorized[0]).toMatchObject({authority:'local-user',causation_id:grant.id});
 const fact=JSON.parse((authorized[0] as any).payload_json);
 expect(fact).toMatchObject({fact:{previousAttemptId:original.id,taskId:child.childId,contractDigest:original.contract_digest,inputDigest:original.input_digest,resultReceiptId:oldResult.id,consumerReceiptId:oldResult.consumer!.receiptId,missingOutputKeys:['out']}});
 const offer=f.quality.missingOutputSupplements(runId);expect(offer).toHaveLength(1);expect(offer[0]).toMatchObject({previousAttemptId:original.id,decisionId:grant.id,state:'authorized'});
 const descriptor=f.quality.safeMissingOutputSupplementInput(original.id)!;expect(descriptor).toEqual(exactWithoutGrant);
 const actualOffer=await readExactLeadState(f,lead,original.id);
 expect(actualOffer.prior.missingOutputSupplement).toEqual(descriptor);

 // The host-supplied exact fixed instruction and all source/contract
 // fields are retained; changing the intent cannot issue or reserve.
 let changedInstructionError='';try{await f.call(lead,'wy_work_prepare_reattempt',{...descriptor,instruction:'Different synthetic text; not the host fixed instruction.'});}
 catch(e){changedInstructionError=e instanceof Error?e.message:String(e);}
 expect(changedInstructionError).toContain('补证只允许原合法负责人');
 expect(countBusiness(f,runId,child.childId)).toEqual(initialCounts);
 await f.readAll(lead);
 const prepared=await f.call(lead,'wy_work_prepare_reattempt',descriptor);
 const next=f.attempts.row(prepared.id);
 expect(next).toMatchObject({state:'prepared',previous_attempt_id:original.id,work_run_id:runId,member_id:original.member_id,member_revision_id:original.member_revision_id,contract_digest:original.contract_digest,input_digest:original.input_digest,source_actor_id:original.source_actor_id,source_task_id:original.source_task_id,source_run_id:continued.runId,source_turn_id:continued.turnId,reason:'missing-output-supplement',instruction:missingOutputSupplementInstruction});
 expect(next.request_key).not.toBe(original.request_key);expect(next.ordinal).toBe(original.ordinal+1);
 expect(f.attempts.row(original.id)).toEqual(original);
 const reserved=events(f,runId,'missing-output-supplement-reserved');expect(reserved).toHaveLength(1);expect(reserved[0]).toMatchObject({authority:'host',causation_id:grant.id});
 expect(JSON.parse((reserved[0] as any).payload_json)).toMatchObject({previousAttemptId:original.id,nextAttemptId:next.id,factDigest:fact.digest,originalResultReceiptId:oldResult.id});
 const afterPrepare=countBusiness(f,runId,child.childId);
 expect(afterPrepare).toEqual({...initialCounts,attempts:initialCounts.attempts+1,handoffs:initialCounts.handoffs+1});
 expect(json(f.budget.summary(w.id))).toEqual(initialBudget);
 expect(f.quality.safeMissingOutputSupplementInput(original.id)).toBeNull();
 await f.readAll(lead);
 const samePrepared=await f.call(lead,'wy_work_prepare_reattempt',descriptor);
 expect(samePrepared.id).toBe(prepared.id);expect(samePrepared.requestKey).toBe(prepared.requestKey);
 expect(countBusiness(f,runId,child.childId)).toEqual(afterPrepare);
 expect(events(f,runId,'missing-output-supplement-reserved')).toEqual(reserved);

 // One legal actual host dispatch of this one new durable intent.
 await f.readAll(lead);
 const dispatched=await f.call(lead,'wy_work_dispatch',{attemptId:next.id});
 expect(dispatched.childTaskId).toBe(child.childId);expect(dispatched.delegationId).toBe(original.delegation_id);
 const again=await f.actualStarted(child.childId),newActor=f.actors.resolve(again),active=f.attempts.row(next.id);
 expect(again.taskId).toBe(originalSource.taskId);expect(again.turnId).not.toBe(originalSource.turnId);
 expect(active.agent_task_id).toBe(original.agent_task_id);expect(active.delegation_id).toBe(original.delegation_id);expect(active.agent_attempt_id).not.toBe(original.agent_attempt_id);
 expect(newActor.memberId).toBe(oldActor.memberId);expect(newActor.memberRevisionId).toBe(oldActor.memberRevisionId);expect(newActor.bindingId).toBe(oldActor.bindingId);
 const actualWorkspace=f.privateWorkspaces.current(active);
 expect(actualWorkspace).toEqual(oldPhysical);
 const newRun=f.store.run(again.runId)!;expect(newRun.binding_id).toBe(oldRun.binding_id);expect(newRun.generation).toBeGreaterThan(oldRun.generation);
 expect(f.store.binding(newRun.binding_id)?.native_id).toBe(oldBinding.native_id); // controlled identity only, not real native history
 expect(f.store.task(child.childId)?.cwd).toBe(oldPhysical.path);
 expect(f.store.turn(ended.turnId)?.status).toBe('completed');expect(f.attempts.row(original.id)).toEqual(original);
 expect(f.count('agent_tasks')).toBe(initialCounts.actualTasks);expect(f.count('agent_delegations')).toBe(initialCounts.actualDelegations);expect(f.count('agent_delegation_attempts')).toBe(initialCounts.actualAgentAttempts+1);
 const currentBudget=f.budget.summary(w.id),childOps=childBudget(f,w,child.childId);
 expect(childOps).toHaveLength(2);
 expect(childOps.find(o=>o.input.turnId===ended.turnId)).toEqual(initialBudget.operations.find((o:any)=>o.input.turnId===ended.turnId));
 const newOp=childOps.find(o=>o.input.turnId===again.turnId)!;
 expect(newOp).toMatchObject({state:'issued',input:{taskId:child.childId,attemptId:next.id,turnId:again.turnId}});
 expect(currentBudget.usedManagedTurns).toBe(initialBudget.usedManagedTurns+1);
 const newAdmission=f.admission(w,child.childId,again.turnId)!;
 expect(newAdmission).toMatchObject({state:'claimed',id:expect.any(String),input:{attemptId:next.id,memberId:oldActor.memberId,taskId:child.childId,turnId:again.turnId}});
 // Read-only authority assertions: supplemental child may only use the
 // normal scoped document read/submit/verify/registration actions.
 expect(f.native.context.authorize(newActor,'read-current')).toBe(true);
 expect(f.native.context.authorize(newActor,'submit-artifact')).toBe(true);
 // The current production child input must carry the actual original
 // receipt/card plus all assistant parts, bound to the original proof.
 // None of this is an injected transcript or a simulated native history.
 const partial=await f.call(child.childId,'wy_work_context');
 const expectedParts=oldNotice.manifest.parts.map((p:any)=>({ref:'supplement-result:'+oldResult.id+':'+p.ref,originalRef:p.ref,kind:p.kind,revision:p.revision,digest:p.digest,bytes:p.bytes}));
 const expectedSupplement={resultId:oldResult.id,proofDigest:botCanonicalDigest(oldResult.proof),parts:expectedParts};
 expect(metadata(partial).missingOutputSupplement).toMatchObject(expectedSupplement);
 const rawRefs=partial.inputs.filter((x:any)=>String(x.ref).startsWith('supplement-result:'));
 expect(rawRefs).toHaveLength(expectedParts.length);expect(rawRefs.length).toBeGreaterThan(1);
 for(const p of expectedParts){expect(rawRefs.find((x:any)=>x.ref===p.ref)).toMatchObject({ref:p.ref,digest:p.digest,mime:'text/plain',fullReadRequired:true});expect(rawRefs.find((x:any)=>x.ref===p.ref).required).not.toBe(false);}
 const unread=expectedParts.find((p:any)=>p.kind==='assistant-item');expect(unread).toBeTruthy();
 async function readCurrentPart(input:any){let offset:number|null=0;const chunks:Buffer[]=[];
   while(offset!==null){const page=await f.call(child.childId,'wy_work_input',{ref:input.ref,offset});expect(page.offset).toBe(offset);expect(page.digest).toBe(input.digest);chunks.push(Buffer.from(page.base64,'base64'));offset=page.nextOffset;}
   const data=Buffer.concat(chunks);expect(sha(data)).toBe(input.digest);return data;}
 // Ordinary own-document workflow validation: stop before an essential
 // original material is read; no write or business receipt may be created.
 for(const input of partial.inputs){if(input.required!==false&&input.ref!==unread.ref)await readCurrentPart(input);}
 const beforeIncomplete=countBusiness(f,runId,child.childId),beforeIncompleteBudget=json(f.budget.summary(w.id));
 const beforeIncompleteSubmitEffects=effectCount(f,child.childId,'submit-artifact');
 let incompleteReadError='';
 try{await f.call(child.childId,'wy_work_submit_artifact',{attemptId:next.id,clientRequestId:'original-document-output',outputKey:'out',sections:{goal:'Only approved synthetic host input.',result:'Count: 17',evidence:'Original immutable text fixture only',limits:'No supplier or software test'},gitCandidate:null});}
 catch(e){incompleteReadError=e instanceof Error?e.message:String(e);}
 expect(incompleteReadError).toContain('尚未实际读取本次必要的输入版本');expect(incompleteReadError).toContain(unread.ref);
 expect(countBusiness(f,runId,child.childId)).toEqual(beforeIncomplete);expect(json(f.budget.summary(w.id))).toEqual(beforeIncompleteBudget);
 expect(effectCount(f,child.childId,'submit-artifact')).toBe(beforeIncompleteSubmitEffects);
 // Start the ordinary fresh reading cycle and read every original part.
 const actualChildContext=await f.readAll(child.childId);
 expect(metadata(actualChildContext.current).missingOutputSupplement).toMatchObject(expectedSupplement);
 const handoff=actualChildContext.current.inputs.find((x:any)=>String(x.ref).startsWith('handoff:'));
 expect(handoff).toBeTruthy();expect(actualChildContext.bodies[handoff.ref].toString('utf8')).toContain(missingOutputSupplementInstruction);
 expectedParts.forEach((p:any)=>{
  const buf=actualChildContext.bodies[p.ref];expect(buf).toBeTruthy();expect(buf.length).toBe(p.bytes);expect(sha(buf)).toBe(p.digest);
  if(p.ref===unread.ref)expect(JSON.parse(buf.toString('utf8')).text).toBe(tail);
 });
 await f.readAll(lead);
 // Query the known original accepted dispatch receipt; no second dispatch.
 await f.call(lead,'wy_work_dispatch_receipt',{attemptId:next.id});
 expect(f.attempts.row(next.id).agent_task_id).toBe(child.childId);

 // Actual benign structured document from currently approved requirements,
 // real deterministic host evidence, never simulated old Git/ACL/project
 // operation or automatic PASS merely because the supplement was authorized.
 const produced=await submittedDocument(f,child.childId,next.id,'Count: 17');
 expect(produced.ref).toBeTruthy();expect(f.quality.deliveryReadiness(runId).ready).toBe(false);
 const checked=await checkedDocument(f,child.childId,next.id,'a028-missing-structured-actual-check');
 expect(checked.receipt.proof.observations).toMatchObject([{kind:'validation',key:'check',status:'pass'}]);
 const receipt=await f.call(child.childId,'wy_work_document_receipt',{attemptId:next.id,clientRequestId:checked.input.clientRequestId});
 expect(receipt).toEqual({operationRef:checked.receipt.operationRef,proof:checked.receipt.proof});
 await f.readAll(child.childId);
 await f.call(child.childId,'wy_work_register_evidence',{attemptId:next.id,operationRef:checked.receipt.operationRef});
 const newEnded=await f.finish(child.childId,'Controlled same original member has registered the exact missing synthetic document; no native/project tools used.');
 expect(newEnded).toEqual(again);
 const completed=await waitSettled(f,w,next.id,'completed');
 expect(completed.agent_turn_id).toBe(again.turnId);expect(completed.agent_attempt_id).toBe(active.agent_attempt_id);
 expect(f.attempts.terminalVerified(completed)).toBe(true);
 expect(f.attempts.row(original.id)).toEqual(original);
 expect(f.quality.nodeGate(runId,'one').status).toBe('PASS'); // current explicit deterministic document validation only; no required independent reviewer in this minimal fixture
 const currentOutput=f.repo.current(runId,{node:{itemId:'one'},outputKey:'out'});
 expect(currentOutput?.ref).toEqual(produced.ref);expect(currentOutput?.attemptId).toBe(next.id);
 expect(f.quality.deliveryReadiness(runId).ready).toBe(true); // gate readiness for this pure document, not a delivery receipt
 expect(events(f,runId,'work-delivery-requested')).toEqual([]);expect(events(f,runId,'work-delivery-verified')).toEqual([]);
 const newKey='result-'+completed.agent_attempt_id;
 await wait(()=>expect(f.store.queuedTurns(lead).some(t=>t.client_input_id===newKey)).toBe(true));
 await f.finish(lead,'Only the new authorized supplement completed; consume its actual original result notice.');
 const newNotice=await observeNotice(f,lead,newKey);
 expect(newNotice.actualResult).toMatchObject({taskId:child.childId,attemptId:completed.agent_attempt_id,resultRevision:2});
 await finishAndClose(f,w,lead,'Own synthetic supplement evidence verified; no automatic delivery, no external effect.');
 const oldAfter=f.results.list(runId).find(x=>x.id===oldResult.id)!;
 expect(oldAfter.proof).toEqual(oldResult.proof);expect(oldAfter.state).toBe('consumed');expect(oldAfter.consumer?.receiptId).toBe(oldResult.consumer?.receiptId);
 const result2=f.results.list(runId).find(x=>x.attemptId===next.id)!;expect(result2).toMatchObject({state:'consumed',proof:{key:{taskId:child.childId,attemptId:completed.agent_attempt_id,resultRevision:2}}});
 expect(f.store.turn(ended.turnId)?.status).toBe('completed');expect(f.attempts.row(original.id)).toEqual(original);
 const ownChildIdle=f.runs.runForTask(child.childId);if(ownChildIdle){expect(ownChildIdle.turnId).toBeNull();await f.runs.close(ownChildIdle.runId);}
 const beforePause=f.plans.hostRun(runId).run;
 const paused=decide({projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:runId,clientRequestId:randomUUID(),expectedVersion:beforePause.version,action:'pause',reason:'Only close this own controlled document test; no actual App delivery or separate scope.'});
 expect(paused.state).toBe('paused');
 await wait(()=>{
  expect(f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()).toBe(0);
  expect(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get()).toBe(0);
  expect(f.db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')").pluck().get()).toBe(0);
  expect(f.db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()).toBe(0);
 });
 const finalSafety=safeReadAllCounts(f);
 expect(finalSafety).toEqual({nativeActive:0,openUnknownTurns:0,queuedUnknownAdmissions:0,nonterminalWorkRuns:1,pendingPrepared:0,queuedDelegations:0,nativeProbe:0,providers:0,secrets:0,directoryQueue:0});
 expect(f.attempts.listInternal(runId)).toHaveLength(2);expect(events(f,runId,'missing-output-supplement-authorized')).toHaveLength(1);expect(events(f,runId,'missing-output-supplement-reserved')).toHaveLength(1);
 expect(f.count('agent_tasks')).toBe(initialCounts.actualTasks);expect(f.count('agent_delegations')).toBe(initialCounts.actualDelegations);expect(f.count('agent_delegation_attempts')).toBe(initialCounts.actualAgentAttempts+1);
 expect(f.count('bot_artifact_versions')).toBe(1);
 expect(f.count('bot_review_receipts')).toBe(0);expect(events(f,runId,'work-delivery-verified')).toEqual([]);
},110000);

// A058: trusted actual WorkControl and M14 pump, with an inert local carrier.
// Preserve an original durable request across the pre-wake gap and both
// queued/active stages. Neither a newer UI key nor a same-key replay may
// double-issue it. Existing A028 above covers the subsequent legitimate new
// explicit scope with terminal original operation and a new grant.
it('A058 ordinary Continue keeps one original wake across retries and permits a later genuine pause/resume',async()=>{
 const f=fixture();await f.qualify();
 const draft=f.draft({title:'A058 isolated continue ledger',markdown:'Only a synthetic local document. Record Count: 17.'}),lead=await f.start(draft),w=f.confirm(draft);
 const plan=await f.submit(w,lead,f.doc(w,[f.task(w,f.author)]));expect(plan.state).toBe('validated');
 const launch=await f.accepted(w,lead,plan),runId=launch.runId;await f.actualStarted(lead);
 await finishAndClose(f,w,lead,'The initial local fixture lead is safely idle before user control.');
 const decide=trustedControl(f),state=()=>f.plans.hostRun(runId).run;
 const input=(action:'pause'|'continue',reason:string)=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:runId,clientRequestId:randomUUID(),expectedVersion:state().version,action,reason});
 const pause=decide(input('pause','Pause the original isolated Work.'));expect(pause.state).toBe('paused');
 const first=input('continue','Resume this exact original Work.');
 const stable=()=>json({version:state().version,decisions:controls(f,runId),turns:f.store.turns(lead),budget:f.budget.summary(w.id),admissions:f.admissions.listForWork(w.id)});
 const originalEnqueue=f.tasks.enqueueHost.bind(f.tasks);
 const stopBeforeWake=vi.spyOn(f.tasks,'enqueueHost').mockImplementation((...args)=>{
  if(args[0]===lead&&args[1].startsWith('bot-continue:'))throw Error('Controlled interruption before the durable original wake input');
  return originalEnqueue(...args);
 });
 const original=decide(first),key='bot-continue:'+original.id;
 expect(original.state).toBe('running');expect(f.store.turnByClientInput(lead,key)).toBeUndefined();expect(controls(f,runId)).toHaveLength(2);
 const pending=stable();expect(()=>decide(input('continue',first.reason))).toThrow('原继续请求仍在运行或唤醒待核');expect(stable()).toEqual(pending);
 stopBeforeWake.mockRestore();
 // Replay the actual old key (not a fresh user decision) to recover the
 // known absent wake. Hold only this fixture's local pump until the exact
 // accepted state can be observed, then release it normally.
 const kick=f.tasks.kick.bind(f.tasks),hold=vi.spyOn(f.tasks,'kick').mockImplementation(id=>{if(id!==lead)kick(id);});
 expect(decide(first)).toEqual(original);
 const queued=f.store.turnByClientInput(lead,key)!;expect(queued.status).toBe('accepted');expect(queued.source_kind).toBe('system');
 const pendingQueue=stable();expect(()=>decide(input('continue',first.reason))).toThrow('原继续请求仍在运行或唤醒待核');expect(decide(first)).toEqual(original);expect(stable()).toEqual(pendingQueue);
 hold.mockRestore();f.tasks.kick(lead);const started=await f.actualStarted(lead);expect(started.turnId).toBe(queued.turn_id);
 expect(f.store.turn(started.turnId)?.client_input_id).toBe(key);expect(f.budget.summary(w.id).operations.find(o=>o.input.turnId===started.turnId)?.state).toBe('issued');
 const active=stable();expect(()=>decide(input('continue',first.reason))).toThrow('原继续请求仍在运行或唤醒待核');expect(decide(first)).toEqual(original);expect(stable()).toEqual(active);
 await finishAndClose(f,w,lead,'The sole original Continue completed.');expect(f.store.turn(started.turnId)?.status).toBe('completed');
 expect(f.store.turns(lead).filter(t=>String(t.client_input_id).startsWith('bot-continue:'))).toHaveLength(1);
 expect(f.budget.summary(w.id).operations.filter(o=>o.input.taskId===lead&&o.input.turnId===started.turnId)).toHaveLength(1);
 // A distinct new positive pause/resume must not remain stuck on the old
 // completed turn, even while the same Work is still open.
 expect(decide(input('pause','A separate authorized pause after original drain.')).state).toBe('paused');
 const next=decide(input('continue','A separate authorized continuation after pause.'));expect(next.id).not.toBe(original.id);
 const again=await f.actualStarted(lead);expect(again.turnId).not.toBe(started.turnId);expect(f.store.turn(again.turnId)?.client_input_id).toBe('bot-continue:'+next.id);
 await finishAndClose(f,w,lead,'The new explicit continuation also drained.');
 expect(f.store.turns(lead).filter(t=>String(t.client_input_id).startsWith('bot-continue:'))).toHaveLength(2);
 expect(decide(input('pause','Keep the own local test Work safely paused after verification.')).state).toBe('paused');
 expect(safeReadAllCounts(f)).toEqual({nativeActive:0,openUnknownTurns:0,queuedUnknownAdmissions:0,nonterminalWorkRuns:1,pendingPrepared:0,queuedDelegations:0,nativeProbe:0,providers:0,secrets:0,directoryQueue:0});
},110000);
function controlledWorkCompaction(f:F,taskId:string){
 const source=f.source(taskId);
 const identity=f.runtime.identity(source);
 const native=f.instance(taskId);
 f.runs.attachManagedContextInvalidation(({taskId,runId,turnId,event})=>{
  const actor=f.runtime.identity({taskId,runId,turnId});
  f.runtime.context.invalidate(actor,'known-native-event',event.nativeEventKey);
 });
 const event={type:'managed-context-discontinuity' as const,nativeSessionId:identity.nativeSessionId,
  nativeTurnId:identity.nativeTurnId,trigger:'unknown' as const,nativeCompactionId:'controlled-post-read-item'};
 return {
  start:()=>native.events.emit({...event,nativeEventKey:'controlled-post-read-start',phase:'started'}),
  complete:()=>native.events.emit({...event,nativeEventKey:'controlled-post-read-complete',phase:'completed'}),
 };
}

it('A089 rechecks the actual private document scope and preserves its completed operation key after compaction',async()=>{
 const f=fixture();
 await f.qualify();
 const draft=f.draft({title:'Original private document and later current context'});
 const lead=await f.start(draft);
 const work=f.confirm(draft),plan=await f.submit(work,lead);
 const {runId}=await f.accepted(work,lead,plan);
 await f.actualStarted(lead);
 const {a,childId}=await childFor(f,lead,runId);
 const original={attemptId:a.id,clientRequestId:'original-post-read-document',outputKey:'out',
  sections:{goal:'Approved inventory check',result:'Count: 17',evidence:'Actual immutable fixture document',limits:'Private document only'},gitCandidate:null};
 await f.readAll(childId);
 const committed=await f.call(childId,'wy_work_submit_artifact',original);
 expect(committed.ref.ordinal).toBe(1);
 const before=await f.readAll(childId);

 const boundary=controlledWorkCompaction(f,childId);
 boundary.start();
 await expect(f.call(childId,'wy_work_submit_artifact',original)).rejects.toThrow('授权未验证');
 boundary.complete();
 await expect(f.call(childId,'wy_work_submit_artifact',original)).rejects.toThrow('重新读取当前交接');
 expect(f.count('bot_artifact_versions')).toBe(1);

 const current=await f.readAll(childId);
 expect(current.current.contextReceiptId).not.toBe(before.current.contextReceiptId);
 const outOfContract={...original,clientRequestId:'unassigned-private-output',outputKey:'unassigned'};
 await expect(f.call(childId,'wy_work_submit_artifact',outOfContract)).rejects.toThrow('产物不在当前冻结合同中');
 expect(f.count('bot_artifact_versions')).toBe(1);

 await f.readAll(childId);
 expect(await f.call(childId,'wy_work_submit_artifact',original)).toEqual(committed);
 expect(f.count('bot_artifact_versions')).toBe(1);
 expect(events(f,runId,'artifact-version-submitted')).toHaveLength(1);
});

it('A089 rereads the original unknown work record without redispatching after compaction',async()=>{
 const f=fixture();
 await f.qualify();
 const draft=f.draft({title:'Original private document with unknown terminal'});
 const lead=await f.start(draft);
 const work=f.confirm(draft),plan=await f.submit(work,lead);
 const {runId}=await f.accepted(work,lead,plan);
 await f.actualStarted(lead);
 const {a,childId,source}=await childFor(f,lead,runId);
 await f.finish(childId,'unknown');
 await wait(()=>expect(rowFor(f,a.id).state).toBe('unknown'));
 expect(rowFor(f,a.id)).toMatchObject({agent_task_id:childId,agent_run_id:source.runId,agent_turn_id:source.turnId});
 await f.readAll(lead);

 const boundary=controlledWorkCompaction(f,lead);
 boundary.start();
 boundary.complete();
 const originalDispatch={attemptId:a.id};
 await expect(f.call(lead,'wy_work_dispatch',originalDispatch)).rejects.toThrow('重新读取当前交接');
 const current=await readExactLeadState(f,lead,a.id);
 expect(current.prior.state).toBe('unknown');
 const previous=f.attempts.view(rowFor(f,a.id));
 expect(await f.call(lead,'wy_work_dispatch_receipt',originalDispatch)).toEqual(previous);
 expect(await f.call(lead,'wy_work_dispatch',originalDispatch)).toMatchObject({attempt:previous,mayIssueNative:false});
 expect(f.store.turn(source.turnId)?.status).toBe('unknown');
 expect(rowFor(f,a.id)).toMatchObject({agent_task_id:childId,agent_run_id:source.runId,agent_turn_id:source.turnId,state:'unknown'});
 expect(events(f,runId,'native-dispatch-intent')).toHaveLength(1);
 expect(f.count('agent_delegations')).toBe(1);
 expect(f.count('bot_execution_attempts')).toBe(1);
});

it('A059 retains one actual M14 delegation when the response is lost after acceptance',async()=>{
 const f=fixture();
 await f.qualify();
 const draft=f.draft({title:'Original M14 dispatch response loss'});
 const lead=await f.start(draft),work=f.confirm(draft),plan=await f.submit(work,lead);
 const {runId}=await f.accepted(work,lead,plan);
 await f.actualStarted(lead);
 await f.readAll(lead);
 const selected=await f.call(lead,'wy_work_prepare_attempt',reserveInput(f,runId,'one'));
 const dispatch={attemptId:selected.id};
 const delegate=DelegationService.prototype.delegateManaged;
 const invocation=vi.spyOn(DelegationService.prototype,'delegateManaged').mockImplementationOnce(async function(this:DelegationService,...args){
  await delegate.apply(this,args);
  throw Error('fixture lost the reply after M14 accepted');
 });
 await f.readAll(lead);
 await expect(f.call(lead,'wy_work_dispatch',dispatch)).rejects.toMatchObject({code:'UPSTREAM_RESULT_UNKNOWN',message:expect.stringContaining(selected.id)});
 const row=rowFor(f,selected.id);
 expect(row.delegation_id).toBeTruthy();
 expect(row.agent_task_id).toBeTruthy();
 const receipt=await f.call(lead,'wy_work_dispatch_receipt',dispatch);
 expect(receipt).toMatchObject({id:selected.id,requestKey:row.request_key,actual:{delegationId:row.delegation_id,taskId:row.agent_task_id}});
 await f.readAll(lead);
 expect(await f.call(lead,'wy_work_dispatch',dispatch)).toMatchObject({mayIssueNative:false,
  attempt:{id:selected.id,requestKey:row.request_key,actual:{delegationId:row.delegation_id,taskId:row.agent_task_id}}});
 expect(invocation).toHaveBeenCalledOnce();
 expect(events(f,runId,'native-dispatch-intent')).toHaveLength(1);
 expect(f.count('agent_delegations')).toBe(1);
 expect(f.count('bot_execution_attempts')).toBe(1);
});

it.each(['active','finished','unverified','revoked','read-only','late-parent-drain'])('A029 enforces the frozen review after actual author drain (%s)',async scenario=>{
 const f=fixture(),scope={projectId:'project',teamId:f.team.id};
 const member=(role:string)=>f.team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
 const reviewer=member('reviewer'),consumer=member('consumer');
 for(const [a,b] of [[f.author,reviewer],[reviewer,consumer]]){
  f.teams.updateMember({...scope,instanceId:a.id,expectedRevisionId:a.revision.id,config:{...a.revision.config,name:'Same display'},
   review:{kind:'required',reviewerInstanceId:b.id}});
 }
 await f.qualify();
 const draft=f.draft({title:'A029 count',markdown:'Record Count: 17. An independent member checks the original output.'});
 const lead=await f.start(draft),work=f.confirm(draft);
 const target={node:{itemId:'one'},outputKey:'out'};
 const review=f.task(work,reviewer,{id:'review',dependsOn:[target.node],acceptanceCriteriaIds:[],
  ...(scenario==='read-only'?{access:{mode:'enforced-read-only',policyRef:documentWorkPolicyId,workspace:'private-work-documents',paths:[]}}:{}),
  inputs:[{kind:'output',source:target,artifactType:'document',versionPolicy:'current'}],
  outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],
  validation:[{key:'report',criterionIds:[],expected:'Verdict',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'equals',text:'Checked'}}]});
 const plan=await f.submit(work,lead,f.doc(work,[f.task(work),review],{checks:[{
  binding:{kind:'member-review',authorInstanceId:f.author.id},target,reviewer:{itemId:'review'},dimensions:['count'],
  documentChecks:[{dimension:'count',check:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Count: 17'}}]
 }]}));
 expect(plan.state).toBe('validated');
 const {runId}=await f.accepted(work,lead,plan);
 await f.actualStarted(lead);
 const original=f.source(lead),author=await childFor(f,lead,runId);
 if(scenario==='finished'||scenario==='late-parent-drain')await f.finish(lead);
 const candidate=await submittedDocument(f,author.childId,author.a.id,'Count: 17');
 if(scenario!=='unverified'){
  const check=await checkedDocument(f,author.childId,author.a.id);
  await f.readAll(author.childId);
  await f.call(author.childId,'wy_work_register_evidence',{attemptId:author.a.id,operationRef:check.receipt.operationRef});
 }
 const pending=()=>f.attempts.latestForNode(runId,'review');
 f.hostRuntime.reconcile(work.id);
 expect(pending()).toBeNull();
 const blocked=DelegationService.prototype.blocked;
 let draining=scenario==='late-parent-drain';
 const hold=draining?vi.spyOn(DelegationService.prototype,'blocked').mockImplementation(function(this:DelegationService,id){
  return (draining&&id===lead)||blocked.call(this,id);
 }):undefined;
 if(scenario==='revoked')f.profileState.providerRevision++;
 await f.finish(author.childId);
 await waitSettled(f,work,author.a.id,'completed');
 f.hostRuntime.reconcile(work.id);
 f.hostRuntime.reconcile(work.id);
 if(draining){
  expect(pending()).toBeNull();
  expect(events(f,runId,'native-dispatch-unknown')).toHaveLength(0);
  expect(f.count('agent_delegations')).toBe(1);
  draining=false;
  const endedAt=f.store.run(original.runId)?.ended_at;
  expect(endedAt).toEqual(expect.any(String));
  f.store.tx(emit=>emit(lead,'delegation.drain.reconciled',{runId:original.runId,endedAt}));
 }
 hold?.mockRestore();
 if(scenario==='revoked'||scenario==='unverified'){
  expect(pending()).toBeNull();
  expect(f.count('agent_delegations')).toBe(1);
  expect(f.quality.deliveryReadiness(runId).ready).toBe(false);
  return;
 }
 expect(f.attempts.dependencyReady(runId,'review','one')).toBe(true);
 await wait(()=>expect(pending()?.agent_task_id).toEqual(expect.any(String)));
 const b=pending()!;
 expect(b.member_id).toBe(reviewer.id);
 expect(b.source_task_id).toBe(lead);
 expect(b.source_turn_id).toBe(original.turnId);
 expect(f.count('bot_execution_attempts')).toBe(2);
 expect(f.count('agent_delegations')).toBe(2);
 expect(f.count('bot_handoffs')).toBe(2);
 expect(f.count('bot_review_receipts')).toBe(0);
 expect(f.quality.deliveryReadiness(runId).ready).toBe(false);
 await f.actualStarted(b.agent_task_id!);
 const actual=f.actors.resolve(f.source(b.agent_task_id!));
 expect(actual.memberId).toBe(reviewer.id);
 expect(actual.taskId).not.toBe(author.childId);
 expect(actual.taskId).not.toBe(lead);
 expect(f.attempts.inputs(b)).toContainEqual(expect.objectContaining({kind:'artifact',artifact:candidate.ref}));
 expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='host-review-registered' AND authority='host' AND causation_id=?").pluck().get(b.id)).toBe(1);
 await f.finish(b.agent_task_id!);
 await waitSettled(f,work,b.id,'completed');
 f.hostRuntime.reconcile(work.id);
 expect(f.count('bot_execution_attempts')).toBe(2);
 expect(f.count('bot_review_receipts')).toBe(0);
},30000);

it.each(['immediate','delayed','exit-before-recovery','exit-after-recovery'] as const)('A057 releases an unissued managed child only after exit (%s)',async scenario=>{
 const delayed=scenario!=='immediate';
 const recovering=scenario==='exit-before-recovery'||scenario==='exit-after-recovery';
 const f=fixture();await f.qualify();
 const draft=f.draft({title:'A057 pre-issue rejection',markdown:'Submit a checked Count: 17 document.'});
 const lead=await f.start(draft),work=f.confirm(draft);
 const plan=await f.submit(work,lead,f.doc(work));
 const {runId}=await f.accepted(work,lead,plan);
 await f.actualStarted(lead);
 const parent=f.instance(lead);
 await f.readAll(lead);
 const attempt=await f.call(lead,'wy_work_prepare_attempt',reserveInput(f,runId,'one'));
 await f.readAll(lead);
 const verify=f.runtime.verifyIssue.bind(f.runtime);
 const observed:ControlledClaude[]=[];
 vi.spyOn(f.runtime,'verifyIssue').mockImplementation((taskId,id)=>{
  if(taskId===lead)return verify(taskId,id);
  const carrier=f.instance(taskId);
  observed.push(carrier);
  if(delayed)vi.spyOn(carrier,'close').mockResolvedValueOnce(undefined);
  return false;
 });
 const {childTaskId}=await f.call(lead,'wy_work_dispatch',{attemptId:attempt.id});
 const child=()=>f.admissions.listForWork(work.id).find(a=>a.input.taskId===childTaskId);
 await wait(()=>expect(child()?.input.turnId).toBeTruthy());
 const turn=child()!.input.turnId;
 await wait(()=>expect(f.store.turn(turn)?.status).toBe('failed'));
 expect(observed).toHaveLength(1);
 expect(observed[0].turns).toHaveLength(0);
 expect(f.store.turn(turn)).toMatchObject({native_turn_id:null,started_at:null,run_id:null});
 if(delayed){
  expect(observed[0].close).toHaveBeenCalledOnce();
  expect(observed[0].exited).toBe(false);
  f.hostRuntime.reconcile(work.id);
  expect(child()?.state).toBe('claimed');
  expect(f.attempts.row(attempt.id).settled_at).toBeNull();
  expect(events(f,runId,'native-not-issued-terminal-verified')).toHaveLength(0);
  if(recovering){
   const next=await f.replaceHost(async()=>{
    if(scenario==='exit-before-recovery'){
     observed[0].exit();
     await wait(()=>expect(f.db.prepare('SELECT state FROM capability_runs WHERE task_id=?').pluck().get(childTaskId)).toBe('stopped'));
     expect(child()?.state).toBe('claimed');
    }
   });
   try{
    expect(next.summary).toEqual({unknown:2,waiting:1});
    if(scenario==='exit-after-recovery'){
     expect(child()?.state).toBe('unknown');
     next.host.reconcile(work.id);
     expect(child()?.state).toBe('unknown');
     expect(f.attempts.row(attempt.id).settled_at).toBeNull();
     observed[0].exit();
    }
    await wait(()=>expect(child()?.state).toBe('released'));
    await wait(()=>expect(f.attempts.row(attempt.id).state).toBe('failed'));
    expect(next.recovery.recoverAtStartup()).toEqual({unknown:0,waiting:0});
    next.host.recover();
    next.host.reconcile(work.id);
    expect(f.plans.hostRun(runId).run.state).toBe('awaiting-continue');
    expect(events(f,runId,'work-waits-explicit-continue')).toHaveLength(1);
    expect(observed[0].turns).toHaveLength(0);
   }finally{await next.host.close();}
  }else observed[0].exit();
 }
 expect(observed[0].exited).toBe(true);
 await wait(()=>expect(child()?.state).toBe('released'));
 expect(f.instance(lead)).toBe(parent);
 expect(parent.exited).toBe(false);
 expect(f.db.prepare('SELECT issued_at,state FROM bot_budget_operations WHERE turn_id=?').all(turn)).toEqual([{issued_at:null,state:'cancelled'}]);
 expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='native-turn-issue-authorized' AND json_extract(payload_json,'$.actualTurnId')=?").pluck().get(turn)).toBe(0);
 const settled=await waitSettled(f,work,attempt.id,'failed');
 expect(f.attempts.verifySettledNeverIssued(attempt.id,childTaskId,turn)).toBe(true);
 expect(JSON.parse(settled.terminal_json!)).toMatchObject({kind:'not-issued',status:'failed',task_id:childTaskId,turn_id:turn,run_id:null});
 if(!recovering)f.hostRuntime.reconcile(work.id);
 expect(f.attempts.row(attempt.id)).toEqual(settled);
 expect(events(f,runId,'native-not-issued-terminal-verified')).toHaveLength(1);
 expect(f.attempts.listInternal(runId)).toHaveLength(1);
 expect(f.plans.hostNode(runId,'one').node.row.state).toBe('failed');
 expect(f.db.prepare('SELECT delivery_state,result_revision FROM agent_delegations WHERE delegation_id=? AND child_task_id=? AND parent_task_id=?')
  .all(settled.delegation_id,childTaskId,lead)).toEqual([{delivery_state:'failed',result_revision:1}]);
 expect(f.db.prepare("SELECT count(*) FROM agent_turns WHERE task_id=? AND source_kind='notification' AND client_input_id=?")
  .pluck().get(lead,'result-'+settled.agent_attempt_id)).toBe(1);
},30000);
it.each(['queued','failed','rollback','unknown'] as const)('A045 reconciles an exact managed result with the final lead receipt before delivery (%s)',async scenario=>{
 const f=fixture();await f.qualify();
 const draft=f.draft({title:'A045 delivery',markdown:'Submit a checked Count: 17 document.'});
 const lead=await f.start(draft),work=f.confirm(draft);
 const plan=await f.submit(work,lead,f.doc(work));
 const {runId}=await f.accepted(work,lead,plan);
 await f.actualStarted(lead);
 const child=await childFor(f,lead,runId);
 const input={clientRequestId:'a045-reviewed-delivery',summary:'Verified Count: 17 and received the original child result.'};
 const rejectPrematureDelivery=async()=>{
  await f.readAll(lead);
  await expect(f.call(lead,'wy_work_request_delivery',input)).rejects.toThrow('当前必要成果或复核/验收未完，不得交付');
  expect(events(f,runId,'work-delivery-requested')).toHaveLength(0);
  expect(events(f,runId,'work-delivery-verified')).toHaveLength(0);
 };
 await rejectPrematureDelivery();
 await submittedDocument(f,child.childId,child.a.id,'Count: 17');
 await rejectPrematureDelivery();
 const check=await checkedDocument(f,child.childId,child.a.id);
 await f.readAll(child.childId);
 await f.call(child.childId,'wy_work_register_evidence',{attemptId:child.a.id,operationRef:check.receipt.operationRef});
 await f.finish(child.childId,'Exact checked author result.','completed');
 const done=await waitSettled(f,work,child.a.id,'completed');
 f.hostRuntime.reconcile(work.id);
 const notice=()=>f.store.turnByClientInput(lead,'result-'+done.agent_attempt_id);
 const state=()=>f.db.prepare('SELECT delivery_state FROM agent_delegations WHERE delegation_id=?').pluck().get(done.delegation_id);
 expect(state()).toBe('queued_for_parent');
 expect(notice()?.status).toBe('accepted');
 if(scenario==='failed'||scenario==='unknown')f.store.endTurn(notice()!.turn_id,scenario,'ORIGINAL_NOTICE_HISTORY');
 await f.readAll(lead);
 const item=f.results.list(runId).find(r=>r.attemptId===done.id)!;
 const manifest=await f.call(lead,'wy_work_result_manifest',{resultId:item.id});
 for(const part of manifest.parts)await readResultPart(f,lead,item.id,part);
 await f.readAll(lead);
 const pending=await f.call(lead,'wy_work_request_delivery',input);
 await f.readAll(lead);
 await expect(f.call(lead,'wy_work_request_delivery',{...input,summary:'Different delivery intent.'})).rejects.toThrow('原交付键已用于其他意图');
 await f.readAll(lead);
 expect(await f.call(lead,'wy_work_request_delivery',input)).toEqual(pending);
 expect(events(f,runId,'work-delivery-requested')).toHaveLength(1);
 expect(state()).toBe('queued_for_parent');
 expect(events(f,runId,'work-delivery-verified')).toHaveLength(0);
 const observed:string[]=[];
 const off=f.store.subscribe(e=>{
  if(e.taskId===lead && e.type==='delegation.changed')observed.push(f.plans.hostRun(runId).run.state);
 });
 let rollback:unknown;
 if(scenario==='rollback'){
  // Observe the transaction boundary before the independent M14 pump may legitimately start the notice.
  let fault=false;
  f.db.function('hit_delivery',()=>{fault=true;return 1;});
  f.db.exec(`CREATE TEMP TRIGGER stop_delivery BEFORE INSERT ON bot_work_events
   WHEN NEW.kind='work-delivery-verified' AND hit_delivery()=1 BEGIN SELECT RAISE(ABORT,'forced-final-write-failure'); END`);
  const reconcile=f.hostRuntime.reconcile.bind(f.hostRuntime);
  const spy=vi.spyOn(f.hostRuntime,'reconcile').mockImplementation(workId=>{
   reconcile(workId);
   if(!fault || rollback)return;
   rollback={relation:state(),notice:notice()?.status,work:f.plans.hostRun(runId).run.state,
    verified:events(f,runId,'work-delivery-verified').length,reconciled:events(f,runId,'work-result-delivery-reconciled').length,
    events:[...observed],inTransaction:f.db.inTransaction};
   spy.mockRestore();
   f.db.exec('DROP TRIGGER stop_delivery');
   reconcile(workId);
  });
 }
 await f.finish(lead,'All verified original results are delivered.','completed');
 if(scenario==='unknown'){
  await wait(()=>expect(f.admissions.listForWork(work.id).every(a=>a.state==='released')).toBe(true));
  f.hostRuntime.reconcile(work.id);
  expect(state()).toBe('queued_for_parent');
  expect(events(f,runId,'work-delivery-verified')).toHaveLength(0);
  expect(events(f,runId,'work-result-delivery-reconciled')).toHaveLength(0);
  expect(observed).toEqual([]);
  expect(notice()?.status).toBe('unknown');
  off();
  return;
 }
 await wait(()=>expect(f.plans.hostRun(runId).run.state).toBe('delivered'));
 off();
 if(scenario==='rollback')expect(rollback).toEqual({relation:'queued_for_parent',notice:'accepted',work:'running',
  verified:0,reconciled:0,events:[],inTransaction:false});
 expect(observed).toEqual(['delivered']);
 expect(state()).toBe('delivered');
 expect(f.store.inputForTurn(notice()!.turn_id)).toMatchObject({status:scenario==='failed'?'failed':'canceled',
  error_code:scenario==='failed'?'ORIGINAL_NOTICE_HISTORY':'BOT_RESULT_ALREADY_DELIVERED',run_id:null,native_turn_id:null});
 expect(f.store.queuedTurns(lead)).toHaveLength(0);
 f.hostRuntime.reconcile(work.id);
 expect(events(f,runId,'work-delivery-requested')).toHaveLength(1);
 expect(events(f,runId,'work-delivery-verified')).toHaveLength(1);
 expect(events(f,runId,'work-result-delivery-reconciled')).toHaveLength(1);
 expect(f.results.list(runId).find(r=>r.attemptId===done.id)).toEqual(item);
 const verified=JSON.parse((events(f,runId,'work-delivery-verified')[0] as {payload_json:string}).payload_json).proof;
 expect(f.hostRuntime.verifyDelivery(runId)).toEqual(verified);
 // Workspace cleanup must not trust the same receipt after either a revision change or a reopened queue.
 for(const change of ["result_revision=result_revision+1","delivery_state='queued_for_parent'"]){
  expect(()=>f.db.transaction(()=>{
   f.db.prepare('UPDATE agent_delegations SET '+change+' WHERE delegation_id=?').run(done.delegation_id);
   expect(f.hostRuntime.verifyDelivery(runId)).toBeNull();
   throw Error('rollback-only-probe');
  })()).toThrow('rollback-only-probe');
  expect(f.hostRuntime.verifyDelivery(runId)).toEqual(verified);
 }
},30000);
