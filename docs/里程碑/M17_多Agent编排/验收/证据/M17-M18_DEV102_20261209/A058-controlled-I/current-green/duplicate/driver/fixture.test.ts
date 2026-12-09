// DEV101 A058 fresh single controlled duplicate-continue behavior I. No App, actual native provider, or persisted qualification.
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
const rootBase=realpathSync(process.env.A058_ROOT??'/never');
if(!["/private/tmp/willyou-a058-dev102-duplicate-I.WXxkuH"].includes(rootBase)||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact fresh A058 private root required');
const tmp=()=>{const data=join(rootBase,'userData');if(existsSync(data))throw Error('A058 fresh data only');mkdirSync(data,{mode:0o700});return realpathSync(data);};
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
 if(!retain)throw Error('A058 retains every result and original evidence');
 const expected=join(rootBase,'userData');
 if(reopenRoot&&(process.env.A058_PHASE!=='successor'||reopenRoot!==expected||realpathSync(reopenRoot)!==expected||!existsSync(join(expected,'smartdd.db'))))throw Error('A058 only independently closed own exact same physical seed may be reopened once');
 const root=reopenRoot?realpathSync(reopenRoot):tmp(),projectDir=join(root,'project-A'),otherDir=join(root,'project-B'),state=join(root,'native-state'),syntheticBinary=join(root,'synthetic-native-identity');
 if(!reopenRoot){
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
 if(!reopenRoot){const official=installOfficialBotDistribution(configurations,teams,methods);expect(official.templateIds).toHaveLength(6);}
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
 const epoch='A058-controlled-private-host:'+process.pid+':'+randomUUID();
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
 const profiles=new NativeProfileQualificationService({store:controlledQualificationOnlyStore,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in A058 fixture');}),probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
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
   const cleanupRecord={scope:'A058 isolated controlled I only: synthetic native and qualification, never real provider',root,workerPid:process.pid,driverInstances:instances.length,controlledTurnCount:instances.reduce((s,i)=>s+i.turns.length,0),databaseClosed:!db.open,walExists:existsSync(join(root,'smartdd.db-wal')),shmExists:existsSync(join(root,'smartdd.db-shm')),openObservations,osNativeSpawnCount:0,actualAppLaunchCount:0,providerCalls:0,queueBeforeClose,explicitQueueCancellationCount:0,finalCounts,fixtureAudit};
   writeFileSync(join(root,reopenRoot?'cleanup-successor.json':'cleanup-original.json'),JSON.stringify(cleanupRecord,null,2)+'\n');
  }else throw Error('A058 must retain own exact database and evidence');
 });
 async function qualify(requestId=randomUUID()){
  const model=selected,source:ManagedLaunchSource={...sourceBase,cwd:projectDir};
  const observation=observeManagedNativeLaunch(source);
  const guard=(n:number)=>({forwarded:n,generationForwarded:n,requestGuardRejected:0,rejected:0,lastGenerationStatus:200,lastGenerationRequest:{ready:true,roleExact:true,hostToolsOnly:true,currentEntryPresent:true,modelMatches:true,effortMatches:true,model:model.model,effort:model.effort}});
  const session='controlled-native-session',boundary=(trigger:'automatic'|'manual',t:number)=>({trigger,nativeSessionId:session,nativeTurnId:'t'+t,nativeEventKey:'key'+t,preTokens:400000,postTokens:50000});
  const e=nativeProbeEvidenceSchema.parse({schema:1,driverId:'claude-sdk',profileRuntimeFingerprint:observation.profileRuntimeFingerprint,executableDigest:observation.executableDigest,version:observation.version,sourceConfigurationDigest:observation.configurationDigest,roleBundleDigest:sha('controlled role'),payloadDigest:sha('controlled payload'),profileId:model.profileId,model:model.model,effort:model.effort,nativeSessionId:session,
   automatic:boundary('automatic',4),manual:boundary('manual',5),postEventReads:true,effectBeforeCurrentDenied:true,invalidatedPriorRead:false,restoredSession:true,pageCount:4,
   turns:[1,2,3,4,5,6,7].map(t=>({turnId:'host'+t,nativeTurnId:t===7?'t1':'t'+t,generation:t===7?2:1,guard:guard(t===7?1:t),toolCatalog:sha('tools')})),
   submissions:[3,4,6,7].map(t=>({ref:'ref'+t,roleDigest:sha('role'),delta:t===6?0:t===7?1:-1,verdict:t===6?'match':'mismatch',nativeSessionId:session,nativeTurnId:t===7?'t1':'t'+t,generation:t===7?2:1,receiptId:'receipt'+t})),readReceipts:Array.from({length:12},(_,i)=>sha('read'+i)),originalExits:[true,true],createdAt:123});
  probe.mockResolvedValue(e);const r={target:model,requestId};expect(profiles.start(r).state).toBe('running');await wait(()=>expect(profiles.status(model).state).toBe('verified'));expect(profiles.profileProof(model)?.digest).toBe(botCanonicalDigest(e));return r;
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
async function reserveDispatch(f:F,lead:string,runId:string,node:string){
 const input=reserveInput(f,runId,node);await f.readAll(lead);
 const a=await f.call(lead,'wy_work_prepare_attempt',input);
 await f.readAll(lead);const dispatch=await f.call(lead,'wy_work_dispatch',{attemptId:a.id});
 expect(dispatch.childTaskId).toBeTruthy();expect(dispatch.delegationId).toBeTruthy();
 return {input,a,dispatch,childId:dispatch.childTaskId as string};
}

// New cross-Work contract only; run exactly these two selected tests in two
// independent Node workers. Both roots are this single newly created fixture.
// Qualification exists in a private in-memory test DB only. No real native
// thread, provider, ACL or user UI is represented by controlled events.
const seedPath=join(rootBase,'evidence','A058-original-seed.json');
const releasePath=join(rootBase,'evidence','A058-old-close.json');
const fullTurn=(f:F,id:string)=>f.store.inputForTurn(id)!;
function safeNever(f:F,taskId:string,turnId:string){
 const t=fullTurn(f,turnId);
 expect(t).toMatchObject({task_id:taskId,status:'accepted',run_id:null,native_turn_id:null,started_at:null,ended_at:null});
 expect(f.db.prepare('SELECT count(*) FROM capability_runs WHERE task_id=?').pluck().get(taskId)).toBe(0);
 expect(f.runs.runForTask(taskId)).toBeFalsy();
 return t;
}
function getWorkDecision(f:F){
 const handlers=new Map<string,(event:any,...args:any[])=>unknown>(),local={kind:'a064-local-user-controller-I-fixture'},outside={kind:'not-local-user'};
 const router=createBotControlController({works:f.works,budget:f.budget,admissions:f.admissions,control:f.control},(e:any)=>e===local);
 registerRPCRouter({botControls:router},{handle:(key:string,fn:any)=>handlers.set(key,fn)} as never);
 return (input:any,localUser=true)=>handlers.get('botControls.decide')!(localUser?local:outside,input) as ReturnType<typeof f.control.decide>;
}
function decisions(f:F,runId:string){
 return plainRows(f,'SELECT id,request_key,action,input_json,receipt_json FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid',runId);
}
function runRows(f:F,taskId:string){
 return plainRows(f,'SELECT run_id,binding_id,generation,state,pid,ended_at FROM capability_runs WHERE task_id=? ORDER BY rowid',taskId);
}
function compareKey(turn:any){
 return {taskId:turn.task_id,turnId:turn.turn_id,clientInputId:turn.client_input_id,sourceKind:turn.source_kind,acceptedAt:turn.accepted_at,inputSHA256:sha(turn.input_ref)};
}
function originalAttempt(f:F,attemptId:string){
 const row=f.attempts.row(attemptId);expect(row.agent_task_id&&row.agent_attempt_id&&row.delegation_id).toBeTruthy();
 const actual=f.db.prepare('SELECT attempt_id,delegation_id,child_turn_id,ordinal,notified_at FROM agent_delegation_attempts WHERE attempt_id=?').get(row.agent_attempt_id) as any;
 expect(actual.delegation_id).toBe(row.delegation_id);expect(actual.child_turn_id).toBeTruthy();expect(actual.notified_at).toBeNull();
 return {row,actual};
}
async function holdNewWork(f:F,label:'W1'|'W2'){
 const d=f.draft({title:'A058 '+label+' independent private synthetic count',markdown:'Only this approved independent text; the document states Count: 17.'});
 const lead=await f.start(d),w=f.confirm(d),plan=await f.submit(w,lead,f.doc(w,[f.task(w,f.author)]));
 expect(plan.state).toBe('validated');
 const launch=await f.accepted(w,lead,plan);await f.actualStarted(lead);const leadSource=f.source(lead);
 const dispatched=await reserveDispatch(f,lead,launch.runId,'one');
 const a=originalAttempt(f,dispatched.a.id),t=safeNever(f,dispatched.childId,a.actual.child_turn_id);
 const grant=f.admission(w,t.task_id,t.turn_id)!;
 expect(grant).toBeTruthy();expect(grant.state).toBe(label==='W1'?'claimed':'queued');expect(grant.runId).toBeNull();
 expect(grant.input).toMatchObject({workId:w.id,workRunId:launch.runId,taskId:t.task_id,turnId:t.turn_id,memberId:f.author.id});
 const op=budgetOp(f,w,t.task_id,t.turn_id);
 if(label==='W1'){expect(op).toMatchObject({id:grant.budgetOperationId,state:'reserved',issuedAt:null});}
 else expect(op).toBeUndefined();
 const ended=await f.finish(lead,'Controlled inert plan/dispatch already finished; exact child has NOT issued.');
 await wait(()=>expect(f.admission(w,lead,ended.turnId)?.state).toBe('released'));
 const idle=f.runs.runForTask(lead);if(idle){expect(idle.turnId).toBeNull();await f.runs.close(idle.runId);}
 await wait(()=>expect(f.db.prepare('SELECT count(*) FROM capability_runs WHERE task_id=? AND ended_at IS NULL').pluck().get(lead)).toBe(0));
 const exact=safeNever(f,t.task_id,t.turn_id);expect(compareKey(exact)).toEqual(compareKey(t));
 expect(f.plans.hostRun(launch.runId).run.state).toBe('running');
 return {scope:f.scope(w),workId:w.id,runId:launch.runId,planId:plan.id,leadTaskId:lead,leadSource,confirmation:w.confirmation,requirementId:w.requirement.id,requirementDigest:w.requirement.digest,childTaskId:t.task_id,attemptId:a.row.id,attemptRequestKey:a.row.request_key,delegationId:a.row.delegation_id,agentAttemptId:a.actual.attempt_id,turnId:t.turn_id,originalKey:compareKey(t),admission:grant,budget:op??null,budgetSummary:f.budget.summary(w.id),leadTerminal:originalM14TurnTerminal(f.store,lead,ended.turnId)};
}
type W=Awaited<ReturnType<typeof holdNewWork>>;
function workSnapshot(f:F,x:W){
 const w=f.works.getWork(x.scope),cur=f.plans.hostRun(x.runId).run;
 const turn=fullTurn(f,x.turnId);
 return {runState:cur.state,runId:cur.id,version:cur.version,endedAt:cur.ended_at,workId:w.id,requirementId:w.requirement.id,requirementDigest:w.requirement.digest,confirmation:w.confirmation,
  planId:cur.current_plan_revision_id,child:compareKey(turn),childStatus:turn.status,childRunId:turn.run_id,childNativeTurnId:turn.native_turn_id,childStartedAt:turn.started_at,
  childAdmission:f.admission(w,x.childTaskId,x.turnId),attempt:f.attempts.row(x.attemptId),budget:f.budget.summary(w.id),decisions:decisions(f,x.runId),
  childRuns:runRows(f,x.childTaskId),leadRuns:runRows(f,x.leadTaskId),turns:plainRows(f,'SELECT task_id,turn_id,client_input_id,source_kind,status,run_id,native_turn_id FROM agent_turns WHERE task_id IN (?,?) ORDER BY rowid',x.leadTaskId,x.childTaskId),
  workEvents:plainRows(f,'SELECT * FROM bot_work_events WHERE work_id=? ORDER BY seq',x.workId)};
}
function ordinarySnapshot(f:F,o:{taskId:string,turnId:string,originalKey:any}){
 const turn=fullTurn(f,o.turnId),task=f.store.task(o.taskId)!;expect(task).toBeTruthy();
 expect(!f.actors.isManagedTask(o.taskId)&&!isPersistedWorkOwnedTask(f.db,o.taskId)).toBe(true);
 return {originalKey:compareKey(turn),status:turn.status,runId:turn.run_id,nativeTurnId:turn.native_turn_id,accepted:turn.accepted_at,endedAt:turn.ended_at,sourceKind:turn.source_kind,
  task,turns:plainRows(f,'SELECT task_id,turn_id,client_input_id,source_kind,status,run_id,native_turn_id FROM agent_turns WHERE task_id=? ORDER BY rowid',o.taskId),
  workBindings:Number(f.db.prepare('SELECT count(*) FROM bot_work_actor_bindings WHERE task_id=?').pluck().get(o.taskId)),
  admissions:Number(f.db.prepare('SELECT count(*) FROM bot_admissions WHERE task_id=?').pluck().get(o.taskId)),runs:runRows(f,o.taskId)};
}
function authInput(f:F,x:W,action:'continue'|'cancel'){
 const current=f.plans.hostRun(x.runId).run;
 return {projectId:x.scope.projectId,teamId:x.scope.teamId,workId:x.workId,workRunId:x.runId,clientRequestId:randomUUID(),expectedVersion:current.version,action,
  reason:action==='continue'?'Continue only this exact known unsent W1 in a controlled local I fixture.':'Cancel only W2, which has exactly one known unsent original target.'};
}
function eventKeys(f:F,x:W,kind:string){
 return plainRows(f,'SELECT id,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind=? ORDER BY seq',x.runId,kind);
}

// Focused ordinary operation red: the same trusted local-user intent remains
// idempotent with its original key; an already-running Work must not get an
// extra lead system turn when a normal UI repeats Continue with a new key and
// its now-current version. Only a local inert controlled carrier may issue.
it('A058 repeat ordinary Continue on running Work via current trusted controller must not advance twice',async()=>{
 const f=fixture({retain:true});await f.qualify();expect(f.count('bot_native_profile_probes')).toBe(0);
 // Actual production accepted Work, exact child accepted but never issued.
 // Reuse only the previously audited local carrier pre-issue holding seam.
 const originalKick=f.tasks.kick.bind(f.tasks);
 const hold=vi.spyOn(f.tasks,'kick').mockImplementation(id=>{if(f.actors.hostBindingForTask(id)?.binding.node_key==='one')return;return originalKick(id);});
 const W=await holdNewWork(f,'W1');expect(safeNever(f,W.childTaskId,W.turnId)).toBeTruthy();
 const controller=getWorkDecision(f),state=()=>f.plans.hostRun(W.runId).run,w=f.works.getWork(W.scope);
 const fixedReason='Explicitly continue the same one controlled private document Work; no additional task or side effect.';
 const decisionArgs=(action:'pause'|'continue',reason=fixedReason)=>({projectId:W.scope.projectId,teamId:W.scope.teamId,workId:W.workId,workRunId:W.runId,clientRequestId:randomUUID(),expectedVersion:state().version,action,reason});
 // This focused regression uses a genuine ordinary pause/continue, not a
 // fabricated restart row. Original physical restart was separately verified
 // in DEV67/99. Do not call recovery inside an already-running host.
 const pauseInput=decisionArgs('pause','Pause only the original known unsent synthetic child');const paused=controller(pauseInput);expect(paused.state).toBe('paused');expect(state().state).toBe('paused');
 expect(compareKey(safeNever(f,W.childTaskId,W.turnId))).toEqual(W.originalKey);hold.mockRestore();
 const first=decisionArgs('continue');const receipt=controller(first);expect(receipt.state).toBe('running');expect(state().state).toBe('running');
 const child=await f.actualStarted(W.childTaskId),lead=await f.actualStarted(W.leadTaskId);expect(child.turnId).toBe(W.turnId);expect(compareKey(fullTurn(f,child.turnId))).toEqual(W.originalKey);
 expect(f.store.turn(lead.turnId)).toMatchObject({status:'started',source_kind:'system',client_input_id:'bot-continue:'+receipt.id});
 const leadContinuations=()=>plainRows(f,"SELECT turn_id,task_id,client_input_id,source_kind,status,run_id,native_turn_id,started_at,ended_at FROM agent_turns WHERE task_id=? AND client_input_id LIKE 'bot-continue:%' ORDER BY rowid",W.leadTaskId) as any[];
 const summary=()=>({state:state().state,version:state().version,decisions:decisions(f,W.runId),leadContinuations:leadContinuations(),originalChild:compareKey(fullTurn(f,W.turnId)),childStatus:f.store.turn(W.turnId)?.status,attempt:f.attempts.row(W.attemptId),childRuns:runRows(f,W.childTaskId),leadRuns:runRows(f,W.leadTaskId),admission:f.admission(w,W.childTaskId,W.turnId),budget:f.budget.summary(W.workId),controlledIssuedTurns:f.instances.reduce((total,i)=>total+i.turns.length,0),safety:{persistedNativeProbe:f.count('bot_native_profile_probes'),providers:f.count('ai_providers'),secrets:f.count('app_secrets'),actualApp:0,actualProvider:0,actualNativeSpawn:0}});
 const once=summary();expect(once.leadContinuations).toHaveLength(1);expect(once.decisions).toHaveLength(2);expect(once.admission).toMatchObject({id:W.admission.id,sequence:W.admission.sequence,budgetOperationId:W.budget!.id,state:'claimed'});expect(once.budget.operations.find((x:any)=>x.id===W.budget!.id)?.state).toBe('issued');
 // Exact original input key replay is a legitimate repeated operation and
 // must return the original receipt; don't invent another business input.
 const replay=controller(first);expect(replay).toEqual(receipt);await new Promise(r=>setTimeout(r,100));const sameKey=summary();expect(sameKey.leadContinuations).toEqual(once.leadContinuations);expect(sameKey.decisions).toEqual(once.decisions);expect(sameKey.controlledIssuedTurns).toBe(once.controlledIssuedTurns);expect(sameKey.originalChild).toEqual(once.originalChild);expect(sameKey.budget.operations).toEqual(once.budget.operations);
 record(f,'A058-01-first-and-same-key-repeat',{scope:'Local controlled I, no restart/actual provider',originalWork:W,pauseInput,paused,firstInput:first,firstReceipt:receipt,sameKeyReplayReceipt:replay,first:once,sameKeyRepeat:sameKey});
 // Same UI action after the renderer receives the latest running version:
 // its actual onClick creates a fresh newId() and exact current version.
 // Test only one such ordinary trusted operation on this synthetic Work.
 expect(state().state).toBe('running');const second=decisionArgs('continue');expect(second.reason).toBe(first.reason);expect(second.clientRequestId).not.toBe(first.clientRequestId);expect(second.expectedVersion).toBe(receipt.version);
 let secondReceipt:ReturnType<typeof f.control.decide>|null=null,secondError:string|null=null;try{secondReceipt=controller(second);}catch(e){secondError=e instanceof Error?e.message:String(e);}
 await new Promise(r=>setTimeout(r,100));const fresh=summary();expect(fresh.originalChild).toEqual(once.originalChild);expect(fresh.childRuns).toEqual(once.childRuns);expect(fresh.childStatus).toBe('started');expect(fresh.attempt.id).toBe(W.attemptId);expect(f.count('bot_native_profile_probes')).toBe(0);
 const redundant=secondReceipt?fresh.leadContinuations.find(x=>x.client_input_id==='bot-continue:'+secondReceipt!.id&&x.turn_id!==lead.turnId):undefined;
 const red=!!redundant;const observed={caseId:'M17-A058',scope:'Actual trusted controller / WorkControl / WorkRuntime / AgentTaskService / SQLite with in-memory single-use test qualification and inert controlled carrier, not native or provider',firstInput:first,firstReceipt:receipt,secondUIEquivalentInput:second,secondReceipt,secondError,firstAndReplayStable:true,firstControlledLead:lead,firstControlledChild:child,afterNewKey:fresh,redundantLeadTurn:redundant??null,observedExtraDurableTurn:red,actualOriginalChildUnchanged:true,additionalActualProviderCalls:0};
 record(f,'A058-02-fresh-key-observation',observed);
 let redundantIssue:any=null;
 // Close original controlled lead normally. If the product persisted a
 // redundant ordinary continuation, merely observe the worker's natural
 // next inherited queue turn (no extra tool or business dispatch by test).
 await f.finish(W.leadTaskId,'Own controlled first continue carrier complete.');
 await wait(()=>expect(f.admission(w,W.leadTaskId,lead.turnId)?.state).toBe('released'));
 if(redundant){
  expect(redundant.status).toBe('accepted');expect(redundant.run_id).toBeNull();expect(redundant.native_turn_id).toBeNull();expect(redundant.started_at).toBeNull();
  await wait(()=>{expect(f.runs.runForTask(W.leadTaskId)?.turnId).toBe(redundant.turn_id);expect(f.store.turn(redundant.turn_id)?.status).toBe('started');});
  const actualExtra=f.source(W.leadTaskId);const extraAdmission=f.admission(w,W.leadTaskId,actualExtra.turnId);expect(extraAdmission?.state).toBe('claimed');const extraBudget=budgetOp(f,w,W.leadTaskId,actualExtra.turnId);expect(extraBudget?.state).toBe('issued');const afterIssue=summary();expect(afterIssue.controlledIssuedTurns).toBe(once.controlledIssuedTurns+1);expect(afterIssue.originalChild).toEqual(once.originalChild);expect(afterIssue.childRuns).toEqual(once.childRuns);
  redundantIssue={actualExtra,extraAdmission,extraBudget,afterIssue,controlNoAdditionalChildDispatch:true,actualProviderCalls:0,actualOSNativeSpawns:0,actualControlledDriverStartObserved:true};record(f,'A058-03-extra-controlled-issue',redundantIssue);
  // No host tools are called in the redundant continuation. Finish its own
  // inert carrier only and retain both original receipts for audit.
  await f.finish(W.leadTaskId,'Redundant controlled text notice observed; no new business effect or tool call.');await wait(()=>expect(f.admission(w,W.leadTaskId,actualExtra.turnId)?.state).toBe('released'));
 }
 // Close the intended original child through its exact already-authorized
 // benign document, verification, original notification and delivery. This
 // is isolated test resource closure, not extra acceptance credit.
 const v=await afterVersion(f,child.taskId,W.attemptId,'Count: 17');await f.finish(child.taskId,'Own original exact synthetic child document finished.');const a=await waitSettled(f,w,W.attemptId,'completed');expect(a.agent_turn_id).toBe(W.turnId);expect(f.quality.deliveryReadiness(W.runId).ready).toBe(true);
 const notice=await observeNotice(f,W.leadTaskId,'result-'+W.agentAttemptId);await f.readAll(W.leadTaskId);const delivery=await f.call(W.leadTaskId,'wy_work_request_delivery',{clientRequestId:'a058-only-original-local-close-'+randomUUID(),summary:'Only the original approved private synthetic document has completed.'});expect(delivery.state).toBe('awaiting-original-drain');await f.finish(W.leadTaskId,'Own original controlled Work complete.');await wait(()=>expect(state().state).toBe('delivered'));
 for(const id of [W.leadTaskId,W.childTaskId]){const active=f.runs.runForTask(id);if(active){expect(active.turnId).toBeNull();await f.runs.close(active.runId);}}
 await wait(()=>expect(safeReadAllCounts(f)).toEqual({nativeActive:0,openUnknownTurns:0,queuedUnknownAdmissions:0,nonterminalWorkRuns:0,pendingPrepared:0,queuedDelegations:0,nativeProbe:0,providers:0,secrets:0,directoryQueue:0}));expect(compareKey(fullTurn(f,W.turnId))).toEqual(W.originalKey);expect(f.attempts.listInternal(W.runId)).toHaveLength(1);expect(f.count('agent_delegations')).toBe(1);
 record(f,'A058-04-controlled-closure-and-verdict',{caseId:'M17-A058',scope:'Focused local I ordinary repeated Continue defect only; App E/S and F3 genuine Native qualification remain absent',firstAndSameKeyPassed:true,secondOrdinaryNewKey:second,secondReceipt,secondError,extraDurableLeadTurn:redundant??null,extraControlledIssue:redundantIssue,actualOriginalChildKey:compareKey(fullTurn(f,W.turnId)),oneOriginalChildAttempt:a,oneOriginalChildDocument:v.artifact.ref,resultNotice:notice,finalState:state().state,finalSafety:safeReadAllCounts(f),actualNativeOrProviderCalls:0,actualAppStarts:0,expectedNoExtraLeadTurnOrIssue:true,actualPassed:!red});
 // Keep this as the red original behavior assertion, after the exact own
 // fixture has safely finished. No production change or retry is made.
 expect(red,'Repeated ordinary Continue on already-running Work must not create/issue a second leader system turn').toBe(false);
},110000);
