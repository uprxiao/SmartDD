// DEV98 A026: one fresh independent production HostTools/M14/SQLite controlled inert document I witness.
// Controlled inert document carrier/qualification (never real provider, never persisted native qualification).
import {spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {chmodSync,lstatSync,mkdirSync,mkdtempSync,realpathSync,readFileSync,writeFileSync,renameSync,rmSync,symlinkSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import * as schema from '../../db/schema';
import {AiProfileService} from '../ai/ai-profile-service';
import {SecretsStore} from '../../secrets';
import {migrateAgentProfiles} from '../ai/agent-migration';
import {installOfficialBotDistribution} from './official-seeds';
import {afterEach,describe,expect,it,vi} from 'vitest';
import type {z} from 'zod';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {TimelineProjector} from '../agent/timeline';
import {AgentTaskService} from '../agent/agent-task-service';
import {AgentRunService} from '../agent/agent-run-service';
import {DelegationService} from '../agent/delegation-service';
import {GitWorkspaces} from '../agent/git-workspaces';
import {Emitter,DriverError,type DriverInstance,type DriverOpenOptions,type TurnInput,type TurnStatus,type AgentDriver} from '../agent/driver';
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
import {DocumentEvidenceAuthority,observeDocumentText} from './document-evidence-authority';
import {markdownTemplate,renderArtifact} from './work-markdown';
import {BotAdmissionService} from './admission-service';
import {M14BotResourceAuthority} from './m14-resource-authority';
import {BotWorkControl} from './work-control';
import {createBotControlController} from './control-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {BotPreparationService,preparationInputKey} from './preparation-service';
import {BotPrivateLeadWorkspace,documentWorkPolicyId} from './private-lead-workspace';
import {BotPrivateWorkspaceService} from './private-workspace';
import {M14ManagedTurnBudget,originalM14TurnTerminal,originalM14NeverIssued} from './m14-budget-authority';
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
import type {botPlanDocumentSchema,botPlanTaskSchema,BotPlanActor} from '@shared/bot-plan';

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
afterEach(async()=>{for(const cleanup of cleanups.splice(0))await cleanup();probe.mockReset();vi.restoreAllMocks();});
const phaseBeforeNative='fixture-source';
const rootBase=realpathSync(process.env.A026_ROOT??'/never');
if(!["/private/tmp/willyou-a026-dev98-I.z8KBUH"].includes(rootBase)||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact fresh A026 private root required');
const tmp=()=>{const data=join(rootBase,'userData');if(existsSync(data))throw Error('A026 fresh data only');mkdirSync(data,{mode:0o700});return realpathSync(data);};
const wait=async(fn:()=>unknown)=>vi.waitFor(fn,{interval:20,timeout:15000});

// Strictly controlled adapter events; this object never spawns an executable
// or talks to a model. The actual M14 Host consumes these normal event shapes.
let nextSyntheticPid=400000+process.pid*10;
class ControlledClaude implements DriverInstance{
 readonly driverId='claude-sdk' as const;readonly events=new Emitter();on=this.events.on.bind(this.events);
 options?:DriverOpenOptions;nativeId='';pid=++nextSyntheticPid;turns:TurnInput[]=[];delayedExit=false;exited=false;interrupts=0;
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
 async close(){if(!this.delayedExit)this.exit();}
 exit(){if(!this.exited){this.exited=true;this.events.emit({type:'exit',code:0,signal:null});}}
}
function fixture({leadMethod=false,childMethod=false,unverifiedLead=false,unverifiedChild=false,trustNativeRead=true,retain=false,openFaults=[],reopenRoot}:{leadMethod?:boolean;childMethod?:boolean;unverifiedLead?:boolean;unverifiedChild?:boolean;trustNativeRead?:boolean;retain?:boolean;openFaults?:Array<'TIMEOUT'|'EXITED'|'REJECTED'>;reopenRoot?:string}={}){
 if(reopenRoot)throw Error('A026 never reopens prior roots');
 const root=tmp(),projectDir=join(root,'project-A'),otherDir=join(root,'project-B'),state=join(root,'native-state'),syntheticBinary=join(root,'synthetic-native-identity');
 {
 for(const path of [projectDir,otherDir,state])mkdirSync(path,{mode:0o700});
 writeFileSync(join(projectDir,'project-only.txt'),'PROJECT ROOT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(join(otherDir,'project-only.txt'),'OTHER PROJECT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(syntheticBinary,'synthetic model executable identity only; never executed',{mode:0o600});}
 const db=new Database(join(root,'smartdd.db'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 if(!reopenRoot){db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-qualified','Synthetic fixture','claude',1,2),('fixture-unverified','Unverified fixture','claude',1,2);");
 // Actual legitimate prior legacy default; never persist a fake native qualification.
 const appDb=drizzle(db,{schema}),neverCipher={isAvailable:()=>false,encrypt:()=>{throw Error('No secrets')},decrypt:()=>{throw Error('No secrets')}};
 const legacy=new AiProfileService(appDb,new SecretsStore(appDb,neverCipher));legacy.setDefault('fixture-unverified');expect(legacy.defaultProfileId()).toBe('fixture-unverified');
 const oldProfiles=db.prepare('SELECT * FROM ai_profiles ORDER BY rowid').all();
 const migrated=migrateAgentProfiles(appDb);expect(migrated.migrated).toEqual(['fixture-qualified']);expect(migrated.legacy).toEqual(['fixture-unverified']);expect(db.prepare('SELECT * FROM ai_profiles ORDER BY rowid').all()).toEqual(oldProfiles);expect(db.prepare('SELECT id,is_default FROM ai_profiles ORDER BY rowid').all()).toEqual([{id:'fixture-qualified',is_default:0},{id:'fixture-unverified',is_default:1}]);
 expect(db.prepare('SELECT count(*) FROM ai_providers').pluck().get()).toBe(0);expect(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
 const insertDir=db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)');
 insertDir.run('dir','project',projectDir,1,2);insertDir.run('other-dir','other',otherDir,1,2);}
 const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')}),methods=new OfficialBotMethods(db,root);if(!reopenRoot)methods.install();
 const methodId=methods.officialId('grilling'),method=methods.status(methodId)!;
 const works=new BotWorkService(db,join(root,'bot-work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}); // controlled test clock: sandbox uv_uptime EPERM
 const configurations=new BotConfigurationService(db,join(root,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(configurations,now,undefined,works.clock);
 const official=installOfficialBotDistribution(configurations,teams,methods);expect(official.templateIds).toHaveLength(6);
 const configuration:BotConfigInput={name:'Synthetic document member',description:'Controlled local fixture only',avatar:{kind:'initials',color:'#cccccc'},
  workTypeIds:[],roleKeys:['lead'],model:selected,skills:[],soul:'Only exact current materials',scope:'Only host-only private documents',sop:'Check evidence; never use raw project tools'};
 let team:ReturnType<BotTeamService['getTeam']>,otherTeam:ReturnType<BotTeamService['getTeam']>;
 if(reopenRoot){const originalTeam=db.prepare("SELECT id FROM bot_teams WHERE project_id='project'").pluck().get() as string,otherOriginal=db.prepare("SELECT id FROM bot_teams WHERE project_id='other'").pluck().get() as string;expect(originalTeam).toBeTruthy();expect(otherOriginal).toBeTruthy();team=teams.getTeam({projectId:'project',teamId:originalTeam});otherTeam=teams.getTeam({projectId:'other',teamId:otherOriginal});}else{
 const templates=['lead','author','reviewer','consumer'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],
  model:roleKey==='lead'&&unverifiedLead||roleKey==='author'&&unverifiedChild?noQualification:selected,skills:(roleKey==='lead'&&leadMethod||roleKey==='author'&&childMethod)?[{kind:'catalog',capabilityId:methodId}]:[]}}));
 const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 team=teams.createTeam({projectId:'project',name:'Synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 otherTeam=teams.createTeam({projectId:'other',name:'Other isolated team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 }
 const member=(role:string)=>team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
 const leader=member('lead'),author=member('author'),reviewer=member('reviewer'),consumer=member('consumer');
 const launchFaults=[...openFaults];const openObservations:{cwd:string;fault:string|null}[]=[];
 const instances:ControlledClaude[]=[],driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>{const instance=new ControlledClaude();instances.push(instance);
  const originalOpen=instance.open.bind(instance);
  instance.open=async options=>{
   const isChild=options.cwd.startsWith(join(root,'bot-private-attempts')+'/'),fault=isChild?launchFaults.shift():undefined;
   openObservations.push({cwd:options.cwd,fault:fault??null});
   if(fault)throw new DriverError(fault,'Controlled benign pre-open failure before process observation');
   return originalOpen(options);
  };return instance;}};
 const epoch='A026-controlled-private-host:'+process.pid+':'+randomUUID();
 const runs=new AgentRunService({store,drivers:new Map([['claude-sdk',driver]]),
  processes:{read:pid=>({pid,startedAt:'controlled-birth-'+pid}),state:(_identity)=>'unknown'},host:{instanceId:epoch,pid:process.pid,startedAt:null}});
 const profileState={providerRevision:1};
 const agents={configs:()=>[selected,noQualification].map(m=>({id:m.profileId,kind:'claude',source:'provider',providerId:'fixture-provider',toolId:'fixture-tool',available:true,loggedOut:false,models:[m.model],defaultModel:m.model})),
  providers:()=>[{id:'fixture-provider',name:'Synthetic provider only',identityRevision:profileState.providerRevision,endpoints:{anthropic:'http://127.0.0.1:1'},models:[{id:selected.model,name:selected.model,availability:{claude:'available'},claude:{reasoningLevels:['high']}}]}],
  tools:()=>[{id:'fixture-tool',kind:'claude',installed:true,executable:syntheticBinary,version:'2.1.334'}]} as unknown as Pick<AgentService,'configs'|'providers'|'tools'>;
 const profile=(id:string)=>({profileId:id,driverId:'claude-sdk' as const,name:id,revision:'controlled-profile-revision',available:[selected.profileId,noQualification.profileId].includes(id),
   trustedRead:trustNativeRead,models:[selected.model]});
 const sourceBase={driverId:'claude-sdk' as const,profileId:selected.profileId,model:selected.model,managedEffort:selected.effort,
  tier:'ask' as const,readOnly:true,executable:{path:syntheticBinary,version:'2.1.334'},stateRoot:state,compatibility:{source:'provider',extensions:false,governedWorkIsolation:1},
  env:{HOME:state},settingSources:[] as const,extraArgs:[] as const};
 const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'claude-sdk',resolveLaunch:async input=>({
  ...sourceBase,profileId:input.profileId,model:selected.model,
  // A deliberately synthetic bridge descriptor only; verify callback checks
  // this controlled effective shape. No process, socket or bridge is opened.
  integrate:async()=>({mcpServers:{'fixture-host-only':{command:syntheticBinary,args:[]}}}),
 })});
 const businessBusy=new Set<string>();
 const git=new GitWorkspaces({store,home:root,command:async()=>{throw Error('A042 private document fixture forbids project commands');}});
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
 const profiles=new NativeProfileQualificationService({store:controlledQualificationOnlyStore,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in A026 fixture');}),probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
 // Only this final provider/bridge projection proof is controlled here; actual
 // profile proof, runtime observation, actor, current bytes and all Work service
 // checks remain production. Record the exact launch options rather than trust
 // a permissive unconditional authorization.
 const projection=vi.spyOn(profiles,'verifyHostOnlyProjection').mockImplementation((target,project,owns,tools,spec,cap,observed,options)=>{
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
  businessBusy.clear();
  for(const instance of instances)if(instance.delayedExit){instance.delayedExit=false;instance.exit();}
  await hostRuntime.close();await delegations.close();
  // No fixture cleanup may cancel/rewrite an old queue to make E safe.
  // Preserve actual original work and all receipts; no queue is cancelled merely for test boot.
  const queueBeforeClose=store.tasksWithQueue().flatMap(id=>store.queuedTurns(id).map(q=>({taskId:id,turnId:q.turn_id,clientInputId:q.client_input_id})));
  for(const instance of instances){instance.delayedExit=false;}
  await runs.closeAll();await new Promise(r=>setTimeout(r,25));await profiles.close();expect(db.prepare('SELECT count(*) FROM bot_native_profile_probes').pluck().get()).toBe(0);controlledQualificationOnlyDb.close();
  const finalCounts={activeRuns:Number(db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()),openTurns:Number(db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started')").pluck().get()),queuedDelegations:Number(db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()),unresolvedAdmissions:Number(db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')").pluck().get()),secrets:Number(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()),providers:Number(db.prepare('SELECT count(*) FROM ai_providers').pluck().get())};
  const fixtureAudit={admissions:db.prepare("SELECT id,state,task_id,turn_id,run_id FROM bot_admissions ORDER BY sequence").all(),delegations:db.prepare('SELECT delegation_id,child_task_id,parent_task_id,delivery_state,result_revision FROM agent_delegations').all(),runs:db.prepare('SELECT run_id,task_id,state,ended_at FROM capability_runs').all(),turns:db.prepare('SELECT task_id,turn_id,client_input_id,status FROM agent_turns').all()};
  db.close();
  if(retain){
   const cleanupRecord={scope:'synthetic private fixture only',root,workerPid:process.pid,driverInstances:instances.length,controlledTurnCount:instances.reduce((s,i)=>s+i.turns.length,0),databaseClosed:!db.open,walExists:existsSync(join(root,'smartdd.db-wal')),shmExists:existsSync(join(root,'smartdd.db-shm')),openObservations,osNativeSpawnCount:0,actualAppLaunchCount:0,providerCalls:0,queueBeforeClose,explicitQueueCancellationCount:0,finalCounts,fixtureAudit};
   writeFileSync(join(root,reopenRoot?'cleanup-successor.json':'cleanup-original.json'),JSON.stringify(cleanupRecord,null,2)+'\n');
  }else rmSync(root,{recursive:true,force:true});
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
 function draft({other=false,ordinaryTaskId,confirmed=false,directoryId,title='A042 exact synthetic Count 17',markdown='Only synthetic host materials. Exact number is 17.'}:{other?:boolean;ordinaryTaskId?:string;confirmed?:boolean;directoryId?:string;title?:string;markdown?:string}={}){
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
  methods:childMethod&&member.id===author.id?[{capabilityId:methodId,packageDigest:method.packageDigest,reason:'Read exact approved official document method'}]:[],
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
 const owner=(w:ReturnType<typeof draft>,taskId:string)=>({workId:w.id,taskId,memberId:leader.id,revisionId:leader.revision.id});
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
 return {root,projectDir,otherDir,state,db,store,methods,method,methodId,works,teams,team,otherTeam,leader,author,reviewer,consumer,runs,tasks,delegations,actors,plans,attempts,artifacts,repo,content,evidence,documentEvidence,quality,budget,profiles,privateLeads,privateWorkspaces,resource,admissions,lifecycle,results,runtime,hostRuntime,hostTools,control,preparation,launches,instances,projection,businessBusy,profileState,qualify,draft,scope,confirm,task,doc,launchInput,source,instance,call,readAll,owner,count,actualStarted,start,submit,settleInput,finish,admission,accepted,native,qualification,epoch,openObservations};
}
function capabilityMatches(cap:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[5],o:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[6]){
 return cap.driverId===o.target.driverId&&cap.version===o.target.version&&cap.configurationDigest===o.target.configurationDigest&&cap.executableDigest===o.target.executableDigest;
}

type F=ReturnType<typeof fixture>;
const metadata=(current:{markdown:string})=>JSON.parse(current.markdown.slice(current.markdown.indexOf('\n\n')+2)).metadata;
const eventCount=(f:F,work:string,kind:string)=>Number(f.db.prepare('SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind=?').pluck().get(work,kind));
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
function record(f:F,id:string,body:any){
 const evidence=join(rootBase,'evidence');
 if(realpathSync(evidence)!==evidence)throw Error('exact private evidence directory required');
 writeFileSync(join(evidence,id+'.json'),JSON.stringify({fixtureRoot:f.root,scope:'actual frozen production services/SQLite/files; controlled driver; no external/native supplier/UI',...body},null,2)+'\n',{mode:0o600});
}
const rowFor=(f:F,id:string)=>f.attempts.row(id);
const budgetOp=(f:F,w:ReturnType<F['draft']>,taskId:string,turnId:string)=>f.budget.summary(w.id).operations.find(o=>o.input.taskId===taskId&&o.input.turnId===turnId);
const notificationFacts=(f:F,delegationId:string,leadId:string)=>({
 attempts:plainRows(f,'SELECT attempt_id,ordinal,child_turn_id,notified_at FROM agent_delegation_attempts WHERE delegation_id=? ORDER BY ordinal',delegationId),
 resultRevision:f.db.prepare('SELECT result_revision FROM agent_delegations WHERE delegation_id=?').pluck().get(delegationId),
 notices:plainRows(f,"SELECT turn_id,client_input_id,status FROM agent_turns WHERE task_id=? AND client_input_id LIKE 'result-%' ORDER BY rowid",leadId),
 cards:plainRows(f,"SELECT item_id,json_extract(payload_ref,'$.attemptId') AS attempt_id,json_extract(payload_ref,'$.status') AS status FROM agent_items WHERE task_id=? AND type='notification' AND json_extract(payload_ref,'$.delegationId')=? ORDER BY ordinal",leadId,delegationId)
});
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
async function afterVersion(f:F,taskId:string,attemptId:string,result:string){
 const artifact=await submittedDocument(f,taskId,attemptId,result);
 const check=await checkedDocument(f,taskId,attemptId,'exact-original-check');
 const receipt=await f.call(taskId,'wy_work_document_receipt',{attemptId,clientRequestId:check.input.clientRequestId});
 expect(receipt).toEqual({operationRef:check.receipt.operationRef,proof:check.receipt.proof});
 await f.readAll(taskId);
 const evidence=await f.call(taskId,'wy_work_register_evidence',{attemptId,operationRef:check.receipt.operationRef});
 return {artifact,check,evidence};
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
async function originalReview(f:F,x:{binding:{kind:'member-review';authorInstanceId:string}},a:Awaited<ReturnType<typeof childFor>>,target:any,label:string,expectStatus:'pass'|'fail'){
 await f.readAll(a.childId);const verifyInput={attemptId:a.a.id,clientRequestId:'fact-'+label,kind:'review',target,binding:x.binding,dimension:'准确事实'};
 const proof=await f.call(a.childId,'wy_work_verify_document',verifyInput);expect(proof.proof.observations).toMatchObject([{kind:'review-observation',key:'准确事实',target,status:expectStatus}]);
 await f.readAll(a.childId);const evidence=await f.call(a.childId,'wy_work_register_evidence',{attemptId:a.a.id,operationRef:proof.operationRef});
 const sections=Object.fromEntries(markdownTemplate('review').sections.map(([k])=>[k,k==='verdict'?'Document count independently checked':'Exact private original review '+label]));
 await f.readAll(a.childId);const report=await f.call(a.childId,'wy_work_submit_artifact',{attemptId:a.a.id,clientRequestId:'rpt-'+label,outputKey:'report',sections,gitCandidate:null});
 const checked=await checkedDocument(f,a.childId,a.a.id,'report-format-'+label);expect(checked.receipt.proof.observations[0].status).toBe('pass');
 await f.readAll(a.childId);const registeredReport=await f.call(a.childId,'wy_work_register_evidence',{attemptId:a.a.id,operationRef:checked.receipt.operationRef});
 await f.readAll(a.childId);const original={attemptId:a.a.id,clientRequestId:'review-decision-'+label,target,binding:x.binding,report:report.ref,dimensions:[{name:'准确事实',verdict:expectStatus==='pass'?'PASS':'FAIL',evidenceIds:[evidence.id],findings:expectStatus==='pass'?[]:[{id:'COUNT-MISMATCH',location:'result',description:'Actual sealed Count 18 differs from frozen 17'}]}]};
 const review=await f.call(a.childId,'wy_work_submit_review',original);expect(review.verdict).toBe(expectStatus==='pass'?'PASS':'FAIL');return {proof,evidence,report:report.ref,registeredReport,review,original,verifyInput};
}

// The entire test is one ordinary, lawful, fixed-text workflow.  Every action
// below is through the existing real HostTools/managed-context and M14 services.
// The controlled inert adapter cannot execute any native subprocess or contact
// any model.  No synthetic profile proof is ever persisted in the business DB.
const PROPOSAL_KIND='member-handoff-proposed',LINK_KIND='member-handoff-linked';
const guardTables=['bot_execution_attempts','bot_handoffs','agent_delegations','agent_delegation_attempts','agent_tasks','agent_turns','capability_runs','bot_admissions','bot_budget_operations','bot_plan_nodes','bot_work_actor_bindings','bot_private_workspaces','bot_actual_results','agent_directory_queue','capability_resource_leases','bot_artifact_versions'] as const;
const rowGuardTables=['bot_execution_attempts','bot_handoffs','agent_delegations','agent_delegation_attempts','bot_admissions','bot_budget_operations','bot_plan_nodes','bot_work_actor_bindings','bot_actual_results','agent_directory_queue','bot_artifact_versions'] as const;
function noIssueSnapshot(f:F){return {counts:Object.fromEntries(guardTables.map(t=>[t,f.count(t)])),rowDigests:Object.fromEntries(rowGuardTables.map(t=>[t,botCanonicalDigest(f.db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all())]))};}
function handoffEvents(f:F,workId:string,kind:string){return (f.db.prepare('SELECT id,seq,authority,causation_id,payload_json FROM bot_work_events WHERE work_id=? AND kind=? ORDER BY seq').all(workId,kind) as {id:string;seq:number;authority:string;causation_id:string;payload_json:string}[]).map(({payload_json,...r})=>({...r,payload:JSON.parse(payload_json)}));}
function stage(f:F,n:number,detail:unknown){record(f,'stage-'+n,{stage:n,detail});}
async function earlyDependency(f:F,lead:string,runId:string,node:string,label:string){
 // This is an ordinary lawful lead action, before its real prerequisite is ready.
 const before=noIssueSnapshot(f),input=reserveInput(f,runId,node);await f.readAll(lead);
 let reason='';try{await f.call(lead,'wy_work_prepare_attempt',input);}catch(e){reason=e instanceof Error?e.message:String(e);}
 expect(reason).toContain('前置');const after=noIssueSnapshot(f);expect(after).toEqual(before);
 return {label,node,reason,before,after};
}
function assertRecipient(f:F,runId:string,child:Awaited<ReturnType<typeof childFor>>,read:Awaited<ReturnType<F['readAll']>>,proposal:any,otherProposal:any,nonceB:string,nonceC:string,artifact:any,member:Member,leadSource:BotPlanActor){
 const actor=f.actors.resolve(child.source),leadActor=f.actors.resolve(leadSource),m=metadata(read.current);
 expect(actor.memberId).toBe(member.id);expect(actor.bindingId).not.toBe(proposal.intent.source.actorBindingId);
 const row=f.attempts.row(child.a.id);expect(row.source_actor_id).toBe(leadActor.bindingId);expect(row.source_task_id).toBe(leadSource.taskId);expect(row.source_run_id).toBe(leadSource.runId);expect(row.source_turn_id).toBe(leadSource.turnId);
 expect(row.source_actor_id).not.toBe(proposal.intent.source.actorBindingId);expect(row.agent_task_id).toBe(actor.taskId);
 // The receipt can still be in 'dispatched' before the first business effect;
 // the original accepted child turn is authoritative even before activate().
 const m14=f.db.prepare('SELECT child_turn_id FROM agent_delegation_attempts WHERE attempt_id=? AND delegation_id=?').get(row.agent_attempt_id,row.delegation_id) as {child_turn_id:string};
 expect(m14.child_turn_id).toBe(actor.turnId);expect(f.store.turn(actor.turnId)).toMatchObject({task_id:actor.taskId,run_id:actor.runId,status:'started'});
 if(row.agent_run_id!==null)expect(row.agent_run_id).toBe(actor.runId);if(row.agent_turn_id!==null)expect(row.agent_turn_id).toBe(actor.turnId);
 const handoff=f.attempts.handoffForUser(runId,row.id),input=read.current.inputs.find((v:any)=>v.ref==='handoff:'+handoff.id),bytes=read.bodies[input?.ref];
 expect(input?.required).not.toBe(false);expect(bytes).toBeTruthy();expect(sha(bytes)).toBe(input.digest);expect(bytes.toString('utf8')).toBe(handoff.markdown);
 expect(m.handoff).toBe(input.ref);const markdown=bytes.toString('utf8');expect(markdown.startsWith('---\n')).toBe(true);const stop=markdown.indexOf('\n---\n',4);expect(stop).toBeGreaterThan(4);
 const header=JSON.parse(markdown.slice(4,stop)).metadata;
 const expected={id:proposal.id,intentDigest:proposal.intentDigest,planRevisionId:proposal.intent.planRevisionId,requirementRevisionId:proposal.intent.requirementRevisionId,source:proposal.intent.source,target:proposal.intent.target,outputs:proposal.intent.outputs};
 expect(header.memberHandoffProposals).toEqual([expected]);expect(header.sourceActorId).toBe(leadActor.bindingId);expect(header.sourceTaskId).toBe(leadSource.taskId);expect(header.receiverId).toBe(member.id);
 expect(markdown).toContain(proposal.id);expect(markdown).not.toContain(otherProposal.id);
 expect(JSON.stringify(read.current)).not.toContain(nonceB);expect(JSON.stringify(read.current)).not.toContain(nonceC);
 for(const b of Object.values(read.bodies)){expect(b.toString('utf8')).not.toContain(nonceB);expect(b.toString('utf8')).not.toContain(nonceC);}
 const artInput=read.current.inputs.find((v:any)=>v.ref==='artifact:'+artifact.versionId);expect(artInput?.digest).toBe(artifact.digest);expect(artInput?.required).not.toBe(false);expect(sha(read.bodies[artInput.ref])).toBe(artifact.digest);
 const allRequired=read.current.inputs.filter((i:any)=>i.required!==false).map((i:any)=>({ref:i.ref,digest:i.digest,bytes:read.bodies[i.ref].length}));
 return {actualRecipient:{memberId:actor.memberId,bindingId:actor.bindingId,taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId,nativeBindingId:actor.nativeBindingId,nativeSessionId:actor.nativeSessionId},actualDispatcher:{memberId:leadActor.memberId,bindingId:leadActor.bindingId,...leadSource},attemptId:row.id,handoffId:handoff.id,handoffDigest:input.digest,sourceProposal:expected,artifactRead:{ref:artInput.ref,digest:artifact.digest},allRequired,rawClientNonceForwarded:false};
}
function terminalSafety(f:F){return {...safeReadAllCounts(f),unknownWorkAttempts:f.db.prepare("SELECT count(*) FROM bot_execution_attempts WHERE state='unknown' OR settled_at IS NULL").pluck().get(),openBudgets:f.db.prepare("SELECT count(*) FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')").pluck().get(),unconsumedResults:f.db.prepare("SELECT count(*) FROM bot_actual_results WHERE state<>'consumed'").pluck().get(),pendingRunProcesses:f.db.prepare("SELECT count(*) FROM capability_run_processes WHERE state NOT IN ('exited','canceled')").pluck().get(),pendingRunActivities:f.db.prepare("SELECT count(*) FROM capability_run_activities WHERE ended_at IS NULL").pluck().get(),driverProbes:f.count('agent_driver_probes')};}

it('A026 DEV98 real HostTools controlled local author B/C data proposal; review and exact recipient reads; actual dispatcher remains L',async()=>{
 const f=fixture({retain:true});const initialProjects=[f.projectDir,f.otherDir].map(d=>({path:join(d,'project-only.txt'),digest:sha(readFileSync(join(d,'project-only.txt')))}));
 await f.qualify();f.teams.updateMember({projectId:'project',teamId:f.team.id,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
 const draft=f.draft({title:'A026 three-role exact private document handoff',markdown:'This synthetic document contains the fixed Count: 17. Separate author, reviewer and recipient. No software or external action.'}),lead=await f.start(draft),w=f.confirm(draft);
 const authorTask=f.task(w,f.author,{validation:[{key:'check',criterionIds:['AC1'],expected:'Original author separate document shape',documentCheck:{kind:'section-text',outputKey:'out',section:'goal',match:'equals',text:'Only approved synthetic host input.'}}]});
 const currentA={kind:'output' as const,source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current' as const};
 const reviewTask=f.task(w,f.reviewer,{id:'review',goal:'Independently verify the exact author document',dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],inputs:[currentA],outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],validation:[{key:'check',criterionIds:[],expected:'Original reviewer report format',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'equals',text:'Document count independently checked'}}]});
 // The ordinary downstream C receives exactly A's current version. It waits
 // both real A completion and B's mandatory independent current review.
 const downstream=f.task(w,f.consumer,{id:'after',goal:'Summarize the reviewed current fixed-count document',dependsOn:[{itemId:'one'},{itemId:'review'}],inputs:[currentA]});
 const binding={kind:'member-review' as const,authorInstanceId:f.author.id};
 const plan=await f.submit(w,lead,f.doc(w,[authorTask,reviewTask,downstream],{checks:[{binding,target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['准确事实'],documentChecks:[{dimension:'准确事实',check:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Count: 17'}}]}],delivery:[{node:{itemId:'after'},outputKey:'out'}]}));
 expect(plan.state).toBe('validated');expect(plan.diagnostics).toEqual([]);const {runId}=await f.accepted(w,lead,plan);await f.actualStarted(lead);
 const a=await childFor(f,lead,runId),actorA=f.actors.resolve(a.source),authorResult=await afterVersion(f,a.childId,a.a.id,'Count: 17');expect(authorResult.check.receipt.proof.observations[0]).toMatchObject({status:'pass',target:authorResult.artifact.ref});
 const originalLead=f.source(lead);expect(actorA.memberId).toBe(f.author.id);expect(actorA.nodeKey).toBe('one');expect(actorA.taskId).not.toBe(lead);
 stage(f,1,{workId:w.id,runId,planId:plan.id,lead,author:{source:a.source,actorBindingId:actorA.bindingId,attemptId:a.a.id},artifact:authorResult.artifact.ref,authorValidation:authorResult.check.receipt.proof});
 const nonceB='a026-local-b-'+randomUUID(),nonceC='a026-local-c-'+randomUUID(),proposalFor=(node:string,clientRequestId:string)=>({attemptId:a.a.id,clientRequestId,target:{itemId:node},outputs:[{outputKey:'out',artifact:authorResult.artifact.ref,focusSections:['result','goal']}]});
 const before=noIssueSnapshot(f),effectBefore=effectCount(f,a.childId,'propose-handoff');
 const readA=await f.readAll(a.childId),mA=metadata(readA.current);expect(mA.handoffTargets).toHaveLength(2);expect(mA.handoffTargets).toEqual(expect.arrayContaining([{node:{itemId:'review'},memberId:f.reviewer.id,outputKeys:['out']},{node:{itemId:'after'},memberId:f.consumer.id,outputKeys:['out']}]));
 const requiredA=readA.current.inputs.filter((i:any)=>i.required!==false).map((i:any)=>({ref:i.ref,digest:i.digest,bytes:readA.bodies[i.ref].length}));
 const pB=await f.call(a.childId,'wy_work_propose_handoff',proposalFor('review',nonceB));await f.readAll(a.childId);const pC=await f.call(a.childId,'wy_work_propose_handoff',proposalFor('after',nonceC));
 await f.readAll(a.childId);const recovered=await f.call(a.childId,'wy_work_propose_handoff',proposalFor('review',nonceB));expect(recovered).toEqual(pB);expect(pB.id).not.toBe(pC.id);
 for(const [p,member,node] of [[pB,f.reviewer,'review'],[pC,f.consumer,'after']] as const){expect(p.schema).toBe('member-handoff-proposal/v1');expect(p.intent).toMatchObject({workId:w.id,workRunId:runId,source:{attemptId:a.a.id,actorBindingId:actorA.bindingId,memberId:f.author.id,memberRevisionId:actorA.memberRevisionId,taskId:a.source.taskId,runId:a.source.runId,turnId:a.source.turnId},target:{memberId:member.id,nodeKey:node},outputs:[{outputKey:'out',artifact:authorResult.artifact.ref,focusSections:['goal','result']}]});expect(p.intentDigest).toBe(botCanonicalDigest(p.intent));}
 const after=noIssueSnapshot(f);expect(after).toEqual(before);const proposals=handoffEvents(f,w.id,PROPOSAL_KIND);expect(proposals.map(p=>p.authority)).toEqual(['host','host']);expect(proposals.map(p=>p.causation_id)).toEqual([pB.requestKey,pC.requestKey]);expect(proposals.map(p=>p.payload)).toEqual([pB,pC]);expect(handoffEvents(f,w.id,LINK_KIND)).toEqual([]);
 expect(effectCount(f,a.childId,'propose-handoff')-effectBefore).toBe(3);
 const proposalEffects=plainRows(f,"SELECT seq,payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' AND json_extract(payload,'$.source')='before-effect' AND json_extract(payload,'$.action')='propose-handoff' ORDER BY seq",a.childId).map((r:any)=>({seq:r.seq,...JSON.parse(r.payload)}));
 expect(proposalEffects).toHaveLength(3);for(const r of proposalEffects)expect(r.fullReadCount).toBeGreaterThan(0);
 stage(f,2,{actualHostBeforeEffects:proposalEffects,exactRequiredAuthorInputs:requiredA,targets:mA.handoffTargets,before,after,proposals,duplicateSameReceipt:true,noNewBusinessIssue:true});
 const early=[await earlyDependency(f,lead,runId,'review','before author terminal'),await earlyDependency(f,lead,runId,'after','before author terminal and independent review')];
 await f.finish(a.childId,'Fixed original author document submitted; handoff data proposals recorded.');const rowA=await waitSettled(f,w,a.a.id,'completed');expect(f.quality.nodeGate(runId,'one').status).toBe('WAITING');
 await f.finish(lead,'Await original author result notification; no synthetic new request.');const noticeA=await observeNotice(f,lead,'result-'+rowA.agent_attempt_id);
 const bLead=f.source(lead),b=await childFor(f,lead,runId,'review'),bInputs=await f.readAll(b.childId),bDelivery=assertRecipient(f,runId,b,bInputs,pB,pC,nonceB,nonceC,authorResult.artifact.ref,f.reviewer,bLead);
 expect(bDelivery.actualRecipient.nativeSessionId).not.toBe(actorA.nativeSessionId);expect(bDelivery.actualRecipient.nativeBindingId).not.toBe(actorA.nativeBindingId);
 const review=await originalReview(f,{binding},b,authorResult.artifact.ref,'a026-independent','pass');expect(review.proof.proof.observations[0]).toMatchObject({kind:'review-observation',status:'pass',target:authorResult.artifact.ref});
 const persistedReview=plainRows(f,'SELECT id,reviewer_id,target_version_id,target_digest,report_version_id,verdict FROM bot_review_receipts WHERE work_run_id=?',runId);expect(persistedReview).toMatchObject([{id:review.review.id,reviewer_id:f.reviewer.id,target_version_id:authorResult.artifact.ref.versionId,target_digest:authorResult.artifact.ref.digest,report_version_id:review.report.versionId,verdict:'PASS'}]);
 early.push(await earlyDependency(f,lead,runId,'after','B recorded current independent PASS but original B is still active'));
 expect(f.attempts.listInternal(runId)).toHaveLength(2);expect(f.count('agent_delegations')).toBe(2);
 stage(f,3,{authorTerminal:{id:rowA.id,state:rowA.state,terminal:JSON.parse(rowA.terminal_json!)},authorOriginalNotice:noticeA,recipientB:bDelivery,actualIndependentReview:review,persistedReview,ordinaryDependencyRejects:early});
 await f.finish(b.childId,'Fixed independent document review complete.');const rowB=await waitSettled(f,w,b.a.id,'completed');expect(f.quality.nodeGate(runId,'one').status).toBe('PASS');expect(f.quality.nodeGate(runId,'review').status).toBe('PASS');
 await f.finish(lead,'Await original independent reviewer result notification only.');const noticeB=await observeNotice(f,lead,'result-'+rowB.agent_attempt_id);
 const cLead=f.source(lead),c=await childFor(f,lead,runId,'after'),cInputs=await f.readAll(c.childId),cDelivery=assertRecipient(f,runId,c,cInputs,pC,pB,nonceB,nonceC,authorResult.artifact.ref,f.consumer,cLead);
 expect(new Set([actorA.taskId,bDelivery.actualRecipient.taskId,cDelivery.actualRecipient.taskId]).size).toBe(3);expect(new Set([actorA.nativeBindingId,bDelivery.actualRecipient.nativeBindingId,cDelivery.actualRecipient.nativeBindingId]).size).toBe(3);expect(new Set([actorA.nativeSessionId,bDelivery.actualRecipient.nativeSessionId,cDelivery.actualRecipient.nativeSessionId]).size).toBe(3);
 const linked=handoffEvents(f,w.id,LINK_KIND);expect(linked.map(p=>p.authority)).toEqual(['host','host']);expect(linked.map(p=>p.causation_id)).toEqual([pB.id,pC.id]);expect(linked.map(p=>p.payload)).toEqual([{proposalId:pB.id,proposalDigest:pB.intentDigest,attemptId:b.a.id,handoffId:bDelivery.handoffId},{proposalId:pC.id,proposalDigest:pC.intentDigest,attemptId:c.a.id,handoffId:cDelivery.handoffId}]);
 stage(f,4,{reviewTerminal:{id:rowB.id,state:rowB.state,terminal:JSON.parse(rowB.terminal_json!)},reviewOriginalNotice:noticeB,recipientC:cDelivery,linked,originalAuthorIdentityUnchanged:true});
 const cResult=await afterVersion(f,c.childId,c.a.id,'The independently reviewed current Count: 17');expect(cResult.check.receipt.proof.observations[0]).toMatchObject({status:'pass',target:cResult.artifact.ref});
 await f.finish(c.childId,'Fixed downstream result completed using the exact current reviewed input.');const rowC=await waitSettled(f,w,c.a.id,'completed');expect(f.quality.deliveryReadiness(runId).ready).toBe(true);
 await f.finish(lead,'Await original downstream result notification only.');const noticeC=await observeNotice(f,lead,'result-'+rowC.agent_attempt_id);
 await f.readAll(lead);const delivery=await f.call(lead,'wy_work_request_delivery',{clientRequestId:'a026-exact-original-local-delivery',summary:'Three exact original private text tasks, original independent review and current completed downstream document. This is a controlled local fixture; no professional native qualification.'});expect(delivery.state).toBe('awaiting-original-drain');
 await f.finish(lead,'Original local document work complete; no additional action.');await wait(()=>expect(f.plans.hostRun(runId).run.state).toBe('delivered'));
 await f.runs.closeAll();await wait(()=>expect(f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()).toBe(0));
 const readiness=f.quality.deliveryReadiness(runId);expect(readiness.ready).toBe(true);expect(readiness.nodes.map(n=>n.status)).toEqual(['PASS','PASS','PASS']);
 const attempts=plainRows(f,'SELECT id,member_id,member_revision_id,node_key,source_actor_id,source_task_id,source_run_id,source_turn_id,agent_task_id,agent_run_id,agent_turn_id,agent_attempt_id,delegation_id,state,settled_at FROM bot_execution_attempts WHERE work_run_id=? ORDER BY created_at,rowid',runId) as any[];
 expect(attempts.map(a=>a.id)).toEqual([a.a.id,b.a.id,c.a.id]);expect(attempts.map(a=>a.state)).toEqual(['completed','completed','completed']);expect(attempts.every(a=>a.source_task_id===lead&&a.settled_at!==null)).toBe(true);
 const resultRows=plainRows(f,'SELECT id,attempt_id,task_id,actual_attempt_id,result_revision,state,consumer_key,consumer_receipt_id,consumed_at FROM bot_actual_results WHERE work_run_id=? ORDER BY rowid',runId) as any[];
 expect(resultRows.map(r=>r.attempt_id)).toEqual([a.a.id,b.a.id,c.a.id]);expect(resultRows.every(r=>r.state==='consumed'&&r.result_revision===1&&r.consumer_receipt_id&&r.consumed_at!==null)).toBe(true);
 const notices=plainRows(f,"SELECT turn_id,client_input_id,status,run_id,ended_at FROM agent_turns WHERE task_id=? AND source_kind='notification' ORDER BY rowid",lead) as any[];expect(notices.map(n=>n.client_input_id)).toEqual([rowA,rowB,rowC].map(r=>'result-'+r.agent_attempt_id));expect(notices.every(n=>n.status==='completed'&&n.ended_at)).toBe(true);
 const safe=terminalSafety(f);for(const [k,n] of Object.entries(safe))expect(n,k).toBe(0);expect(f.store.tasksWithQueue()).toEqual([]);expect(f.count('bot_work_runs')).toBe(1);expect(f.count('bot_plan_nodes')).toBe(3);expect(f.count('bot_execution_attempts')).toBe(3);expect(f.count('agent_delegations')).toBe(3);expect(f.count('bot_review_receipts')).toBe(1);expect(f.count('bot_artifact_versions')).toBe(3);expect(handoffEvents(f,w.id,PROPOSAL_KIND)).toEqual(proposals);expect(handoffEvents(f,w.id,LINK_KIND)).toEqual(linked);expect(eventCount(f,w.id,'work-delivery-verified')).toBe(1);
 for(const p of initialProjects)expect(sha(readFileSync(p.path))).toBe(p.digest);
 const result={scope:f.scope(w),workId:w.id,runId,planId:plan.id,onlyControlledCarrier:true,providerCalls:0,actualAppLaunches:0,actualNativeLaunches:0,originalLead,initialProjects,authorSource:{source:a.source,bindingId:actorA.bindingId,attemptId:a.a.id,artifact:authorResult.artifact.ref,validation:authorResult.check.receipt.proof},proposalBefore:before,proposalAfter:after,proposals,proposalEffects,duplicateSameOriginalReceipt:true,earlyDependencyRejects:early,recipientB:bDelivery,actualIndependentReview:review,recipientC:cDelivery,linked,notices,actualNoticeReads:[noticeA,noticeB,noticeC],attempts,resultRows,downstreamResult:{ref:cResult.artifact.ref,validation:cResult.check.receipt.proof},readiness,delivery,currentState:f.plans.hostRun(runId).run.state,safe};
 record(f,'A026-actual-hosttools-data-provenance',result);stage(f,5,{safe,readiness:readiness.nodes.map(n=>n.status),attemptCount:attempts.length,actualResults:resultRows.length,exactOriginalNotifications:notices.map(n=>n.client_input_id),deliveryState:result.currentState});
},100000);
