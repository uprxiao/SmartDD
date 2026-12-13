// DEV98 A064 exact new W1/W2/O cross-Work recovery I only. Controlled inert ordinary document carrier, never App/provider.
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
const rootBase=realpathSync(process.env.A064_ROOT??'/never');
if(!["/private/tmp/willyou-m17-a064-native-K1748Jtf"].includes(rootBase)||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact fresh A064 private root required');
const tmp=()=>{const data=join(rootBase,'userData');if(existsSync(data))throw Error('A064 fresh data only');mkdirSync(data,{mode:0o700});return realpathSync(data);};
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
 if(!retain)throw Error('A064 retains every result and original evidence');
 const expected=join(rootBase,'userData');
 if(reopenRoot&&(process.env.A064_PHASE!=='successor'||reopenRoot!==expected||realpathSync(reopenRoot)!==expected||!existsSync(join(expected,'smartdd.db'))))throw Error('A064 only independently closed own exact same physical seed may be reopened once');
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
 const epoch='A064-controlled-private-host:'+process.pid+':'+randomUUID();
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
 const profiles=new NativeProfileQualificationService({store:controlledQualificationOnlyStore,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in A064 fixture');}),probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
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
   const cleanupRecord={scope:'A064 isolated controlled I only: synthetic native and qualification, never real provider',root,workerPid:process.pid,driverInstances:instances.length,controlledTurnCount:instances.reduce((s,i)=>s+i.turns.length,0),databaseClosed:!db.open,walExists:existsSync(join(root,'smartdd.db-wal')),shmExists:existsSync(join(root,'smartdd.db-shm')),openObservations,osNativeSpawnCount:0,actualAppLaunchCount:0,providerCalls:0,queueBeforeClose,explicitQueueCancellationCount:0,finalCounts,fixtureAudit};
   writeFileSync(join(root,reopenRoot?'cleanup-successor.json':'cleanup-original.json'),JSON.stringify(cleanupRecord,null,2)+'\n');
  }else throw Error('A064 must retain own exact database and evidence');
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
const seedPath=join(rootBase,'evidence','A064-original-seed.json');
const releasePath=join(rootBase,'evidence','A064-old-close.json');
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
 const d=f.draft({title:'A064 '+label+' independent private synthetic count',markdown:'Only this approved independent text; the document states Count: 17.'});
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

it('A064 seed two independent Work and exact ordinary queued input',async()=>{
 expect(process.env.A064_PHASE).toBe('seed');expect(existsSync(seedPath)).toBe(false);expect(existsSync(releasePath)).toBe(false);
 const f=fixture({retain:true});const qual=await f.qualify();
 expect(f.count('bot_native_profile_probes')).toBe(0);
 const held:string[]=[],ordinaryId=randomUUID(),originalKick=f.tasks.kick.bind(f.tasks);
 vi.spyOn(f.tasks,'kick').mockImplementation(id=>{
   // Inert carrier's pre-issue scheduling seam only. Both child inputs and
   // ordinary O are known never-issued; other services and guards are real.
   if(f.actors.hostBindingForTask(id)?.binding.node_key==='one'||id===ordinaryId){held.push(id);return;}
   return originalKick(id);
 });
 const w1=await holdNewWork(f,'W1'),w2=await holdNewWork(f,'W2');
 expect(w1.workId).not.toBe(w2.workId);expect(w1.runId).not.toBe(w2.runId);expect(w1.childTaskId).not.toBe(w2.childTaskId);expect(w1.admission.input.memberId).toBe(w2.admission.input.memberId);
 expect(w1.admission.sequence).toBeLessThan(w2.admission.sequence);
 const c=f.tasks.create({clientTaskId:ordinaryId,projectId:'project',dirId:'dir',cwd:f.projectDir,title:'A064 ordinary O synthetic accepted original',profileId:selected.profileId,tier:'ask',model:selected.model,effort:selected.effort});
 expect(c.taskId).toBe(ordinaryId);f.tasks.assertOrdinaryUiMutation(ordinaryId);
 // O is non-tested fixture initialization: use production durable acceptance,
 // never call submit's deliberate dispatch pump. The actual tested cancel is
 // the existing M14 UI-equivalent guard + real task service after recovery.
 const ordinaryAccepted=f.store.acceptTurn({taskId:ordinaryId,clientInputId:'a064-ordinary-'+randomUUID(),text:'A064 new independent ordinary local queued document note.',sourceKind:'user'});
 expect(ordinaryAccepted.duplicate).toBe(false);
 const turn=safeNever(f,ordinaryId,ordinaryAccepted.turn.turn_id);expect(turn.source_kind).toBe('user');
 const O={taskId:ordinaryId,turnId:turn.turn_id,originalKey:compareKey(turn)};
 // Actual legitimate bounded count control on W2 only. It is already at its
 // prior issued count while W1 and O remain independent. No hard money limit.
 const summary2=f.budget.summary(w2.workId);expect(summary2.usedManagedTurns).toBe(2);expect(summary2.reservedManagedTurns).toBe(0);
 const bounded=f.budget.savePolicy({...w2.scope,expectedRevisionId:f.budget.current(w2.workId).id,policy:{maxManagedTurns:summary2.usedManagedTurns,estimateLimit:null,hardMoneyLimit:null},reason:'Local synthetic W2 count bound, ordinary O is not a managed member.'});
 expect(bounded.usedManagedTurns).toBe(2);expect(f.budget.current(w2.workId).policy.maxManagedTurns).toBe(2);
 expect(f.budget.current(w1.workId).policy.maxManagedTurns).toBeNull();
 f.tasks.assertOrdinaryUiMutation(ordinaryId);
 expect(f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()).toBe(0);
 expect(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','started','dispatching','unknown')").pluck().get()).toBe(3);
 expect(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status='unknown'").pluck().get()).toBe(0);
 expect(f.count('app_secrets')).toBe(0);expect(f.count('ai_providers')).toBe(0);
 // The production admission gate deliberately DOES NOT kick a W2 that is
 // waiting for this same member. Exact durable queue/turn is the contract,
 // not the number of fixture mock calls. Preserve held as diagnostics.
 expect(safeNever(f,w2.childTaskId,w2.turnId)).toBeTruthy();
 const held2=f.admission(f.works.getWork(w2.scope),w2.childTaskId,w2.turnId)!;
 expect(held2).toMatchObject({id:w2.admission.id,sequence:w2.admission.sequence,state:'queued',runId:null,budgetOperationId:null});
 expect(held2.reason).toBe('stable-member-busy-or-unknown');
 expect(f.store.queuedTurns(w2.childTaskId).map(t=>t.turn_id)).toEqual([w2.turnId]);
 const held1=f.admission(f.works.getWork(w1.scope),w1.childTaskId,w1.turnId)!;
 expect(held1).toMatchObject({id:w1.admission.id,sequence:w1.admission.sequence,state:'claimed',runId:null,budgetOperationId:w1.admission.budgetOperationId});
 expect(compareKey(safeNever(f,w1.childTaskId,w1.turnId))).toEqual(w1.originalKey);
 expect(f.store.queuedTurns(w1.childTaskId).map(t=>t.turn_id)).toEqual([w1.turnId]);
 const st=lstatSync(join(f.root,'smartdd.db'),{bigint:true});
 record(f,'A064-original-seed',{caseId:'M17-A064',layer:'controlled I only',oldWorkerPid:process.pid,oldEpoch:f.epoch,physicalDb:{device:String(st.dev),inode:String(st.ino)},controlledQualificationOnly:{requestId:qual.requestId,proof:f.profiles.profileProof(selected),persistedBusinessProbeRows:0},W1:w1,W2:w2,O,held,expectedAccepted:[w1.turnId,w2.turnId,O.turnId],W1Before:workSnapshot(f,w1),W2Before:workSnapshot(f,w2),OBefore:ordinarySnapshot(f,O),dataSafety:{actualApp:0,actualNativeProcess:0,actualProviderCalls:0,knownNeverIssuedChildren:2,knownNeverIssuedOrdinary:1,noUnknown:true}});
},90000);

it('A064 successor exact controls W1 continue W2 sole queued cancel and ordinary O original cancel',async()=>{
 expect(process.env.A064_PHASE).toBe('successor');expect(existsSync(join(rootBase,'evidence','A064-01-recovered.json'))).toBe(false);
 const seed=JSON.parse(readFileSync(seedPath,'utf8')),old=JSON.parse(readFileSync(releasePath,'utf8'));
 expect(seed.fixtureRoot).toBe(join(rootBase,'userData'));expect(old.workerPID).toBe(seed.oldWorkerPid);expect(old.actualWorkerExited).toBe(true);expect(old.noFileHolder).toBe(true);expect(old.originalSeedSHA).toBe(sha(readFileSync(seedPath)));expect(old.physicalDb).toEqual(seed.physicalDb);
 expect(sha(readFileSync(join(seed.fixtureRoot,'smartdd.db')))).toBe(old.dbSHA256);expect(process.pid).not.toBe(seed.oldWorkerPid);
 const f=fixture({retain:true,reopenRoot:seed.fixtureRoot});
 const W1=seed.W1 as W,W2=seed.W2 as W,O=seed.O;
 expect(f.epoch).not.toBe(seed.oldEpoch);
 const stat=lstatSync(join(f.root,'smartdd.db'),{bigint:true});expect({device:String(stat.dev),inode:String(stat.ino)}).toEqual(seed.physicalDb);
 expect(f.count('bot_native_profile_probes')).toBe(0);await f.qualify(seed.controlledQualificationOnly.requestId);
 expect(f.profiles.profileProof(selected)).toEqual(seed.controlledQualificationOnly.proof);
 expect(f.store.recoverOrphanRuns(f.epoch)).toEqual([]);
 expect(JSON.parse(JSON.stringify(workSnapshot(f,W1)))).toEqual(seed.W1Before);expect(JSON.parse(JSON.stringify(workSnapshot(f,W2)))).toEqual(seed.W2Before);expect(JSON.parse(JSON.stringify(ordinarySnapshot(f,O)))).toEqual(seed.OBefore);
 const recovery=f.control.recoverAtStartup();expect(recovery).toEqual({unknown:1,waiting:2});
 const never=originalM14NeverIssued(f.store,W1.childTaskId,W1.turnId);expect(never).toBeTruthy();expect(compareKey(never!.turn)).toEqual(W1.originalKey);
 f.hostRuntime.recover();
 await wait(()=>expect(f.admission(f.works.getWork(W1.scope),W1.childTaskId,W1.turnId)?.state).toBe('released'));
 const released=f.admission(f.works.getWork(W1.scope),W1.childTaskId,W1.turnId)!;
 expect(released).toMatchObject({id:W1.admission.id,sequence:W1.admission.sequence,state:'released',runId:null,budgetOperationId:W1.admission.budgetOperationId,drain:{originalReceiptId:never!.receiptId,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true}});
 const recoveredBudget=budgetOp(f,f.works.getWork(W1.scope),W1.childTaskId,W1.turnId)!;
 expect(recoveredBudget).toMatchObject({id:W1.budget!.id,operationKey:W1.budget!.operationKey,state:'cancelled',issuedAt:null,usage:{outcome:'not-issued',originalReceiptId:never!.receiptId}});
 // A full actual coordinator interval observes no automatic starts.
 await new Promise(r=>setTimeout(r,1150));
 const r1=workSnapshot(f,W1),r2=workSnapshot(f,W2),ro=ordinarySnapshot(f,O);
 expect(r1.runState).toBe('awaiting-continue');expect(r2.runState).toBe('awaiting-continue');
 expect(r1.child).toEqual(W1.originalKey);expect(r2.child).toEqual(W2.originalKey);
 expect(r1.childStatus).toBe('accepted');expect(r2.childStatus).toBe('accepted');expect(JSON.parse(JSON.stringify(ro))).toEqual(seed.OBefore);
 expect(r2.childAdmission).toMatchObject({id:W2.admission.id,sequence:W2.admission.sequence,state:'queued',runId:null});
 expect(r1.childRuns).toEqual([]);expect(r2.childRuns).toEqual([]);expect(f.instances).toHaveLength(0);expect(r1.decisions).toEqual([]);expect(r2.decisions).toEqual([]);
 expect(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status='unknown'").pluck().get()).toBe(0);
 f.tasks.assertOrdinaryUiMutation(O.taskId);
 record(f,'A064-01-recovered',{oldWorkerPid:seed.oldWorkerPid,newWorkerPid:process.pid,physicalDb:seed.physicalDb,oldEpoch:seed.oldEpoch,newEpoch:f.epoch,recovery,originalNeverIssued:never,W1Released:released,W1Budget:recoveredBudget,W1:r1,W2:r2,ordinary:ro,observedWaitingMs:1150,controlledInstances:0,ordinaryNormalUiMutationGuard:true,actualNativeQualificationPersisted:false});
 const decide=getWorkDecision(f),continueInput=authInput(f,W1,'continue');
 expect(()=>decide(continueInput,false)).toThrow('仅可信主界面');
 expect(workSnapshot(f,W1)).toEqual(r1);expect(workSnapshot(f,W2)).toEqual(r2);expect(ordinarySnapshot(f,O)).toEqual(ro);
 const decision1=decide(continueInput);
 expect(decision1).toMatchObject({action:'continue',state:'running',workRunId:W1.runId});
 const src1=await f.actualStarted(W1.childTaskId),lead1=await f.actualStarted(W1.leadTaskId);
 expect(src1.turnId).toBe(W1.turnId);expect(compareKey(fullTurn(f,src1.turnId))).toEqual(W1.originalKey);
 expect(f.store.turn(lead1.turnId)).toMatchObject({source_kind:'system',client_input_id:'bot-continue:'+decision1.id});
 expect(f.attempts.row(W1.attemptId)).toMatchObject({request_key:W1.attemptRequestKey,agent_task_id:W1.childTaskId,agent_attempt_id:W1.agentAttemptId,delegation_id:W1.delegationId});
 const continued=f.admission(f.works.getWork(W1.scope),W1.childTaskId,W1.turnId)!;
 expect(continued).toMatchObject({id:W1.admission.id,sequence:W1.admission.sequence,state:'claimed',runId:src1.runId,budgetOperationId:W1.budget!.id});
 expect(budgetOp(f,f.works.getWork(W1.scope),W1.childTaskId,W1.turnId)).toMatchObject({id:W1.budget!.id,operationKey:W1.budget!.operationKey,state:'issued'});
 expect(workSnapshot(f,W2)).toEqual(r2);expect(ordinarySnapshot(f,O)).toEqual(ro);expect(f.instances).toHaveLength(2);
 const continuedBeforeCancel=workSnapshot(f,W1);expect(decisions(f,W1.runId)).toHaveLength(1);
 record(f,'A064-02-selected-W1-only-continue',{request:continueInput,receipt:decision1,actualChildControlledSource:src1,actualLeadControlledSource:lead1,originalChildKey:W1.originalKey,admission:continued,W1:continuedBeforeCancel,W2Unchanged:workSnapshot(f,W2),ordinaryUnchanged:ordinarySnapshot(f,O),actualRealNativeOrApp:false});
 // W2 has precisely one original target; no other pending target is cancelled.
 expect(f.attempts.listInternal(W2.runId)).toHaveLength(1);
 expect(safeNever(f,W2.childTaskId,W2.turnId)).toBeTruthy();
 const cancelInput=authInput(f,W2,'cancel'),decision2=decide(cancelInput);
 expect(decision2).toMatchObject({action:'cancel',state:'paused',pendingDrain:true,workRunId:W2.runId});
 await wait(()=>{expect(f.plans.hostRun(W2.runId).run.state).toBe('cancelled');expect(f.store.turn(W2.turnId)?.status).toBe('canceled');expect(f.attempts.row(W2.attemptId).state).toBe('cancelled');});
 await wait(()=>{
   expect(f.store.queuedTurns(W2.leadTaskId)).toEqual([]);
   expect(f.store.queuedTurns(W2.childTaskId)).toEqual([]);
   expect(f.db.prepare("SELECT count(*) FROM agent_delegations WHERE delegation_id=? AND delivery_state IN ('queued','running','queued_for_parent')").pluck().get(W2.delegationId)).toBe(0);
   expect(f.attempts.row(W2.attemptId).terminal_json).toBeTruthy();
 });
 const c2=workSnapshot(f,W2);expect(c2.child).toEqual(W2.originalKey);expect(c2.childRuns).toEqual([]);expect(c2.childRunId).toBeNull();expect(c2.childNativeTurnId).toBeNull();expect(c2.childStartedAt).toBeNull();expect(c2.attempt).toMatchObject({request_key:W2.attemptRequestKey,agent_task_id:W2.childTaskId,agent_attempt_id:W2.agentAttemptId,delegation_id:W2.delegationId,state:'cancelled'});
 expect(decisions(f,W2.runId)).toHaveLength(1);
 const c2final=eventKeys(f,W2,'work-cancelled-after-drain');expect(c2final).toHaveLength(1);expect((c2final[0] as any).causation_id).toBe(decision2.id);expect(JSON.parse((c2final[0] as any).payload_json).proof.receiptId).toBe('m14-cancel:'+decision2.id);
 expect(f.store.turn(W1.turnId)?.status).toBe('started');expect(f.source(W1.childTaskId)).toEqual(src1);expect(f.source(W1.leadTaskId)).toEqual(lead1);
 expect(workSnapshot(f,W1)).toEqual(continuedBeforeCancel);expect(ordinarySnapshot(f,O)).toEqual(ro);
 record(f,'A064-03-selected-W2-only-single-target-cancel',{request:cancelInput,receipt:decision2,originalKey:W2.originalKey,oneOriginalTarget:true,exactCancellationReceipt:c2final,W2:c2,W1Unchanged:workSnapshot(f,W1),ordinaryUnchanged:ordinarySnapshot(f,O),zeroNativeChildOfW2:true});
 // Same ordinary M14 mutation boundary as createAgentTaskController.cancelQueued
 // (guard then actual task service). No Work/managed admission belongs to O.
 const plainBefore=ordinarySnapshot(f,O);expect(plainBefore.workBindings).toBe(0);expect(plainBefore.admissions).toBe(0);
 f.tasks.assertOrdinaryUiMutation(O.taskId);f.tasks.cancelQueued(O.taskId,O.turnId);
 const plainAfter=ordinarySnapshot(f,O);expect(plainAfter.status).toBe('canceled');expect(plainAfter.originalKey).toEqual(O.originalKey);expect(plainAfter.runs).toEqual([]);expect(plainAfter.workBindings).toBe(0);expect(plainAfter.admissions).toBe(0);
 expect(workSnapshot(f,W1)).toEqual(continuedBeforeCancel);expect(workSnapshot(f,W2)).toEqual(c2);
 record(f,'A064-04-ordinary-M14-original-cancel',{before:plainBefore,after:plainAfter,ordinaryUserMutationGuard:true,W1Unchanged:workSnapshot(f,W1),W2Unchanged:workSnapshot(f,W2),W2ManagedCountLimit:f.budget.current(W2.workId).policy.maxManagedTurns,W2UsedManagedTurns:f.budget.summary(W2.workId).usedManagedTurns,actualOrdinaryAppInput:false,controlledIAllScopeAssertionsPassed:true});
 // Close only our own W1 remaining controlled in-process work through the
 // normal actual host's document/receipt path. This is test resource closure,
 // not additional A064 acceptance or proof of native provider.
 const w1=f.works.getWork(W1.scope);
 const v=await afterVersion(f,src1.taskId,W1.attemptId,'Count: 17');await f.finish(src1.taskId,'Own synthetic exact current W1 document finished.');const a1=await waitSettled(f,w1,W1.attemptId,'completed');
 expect(a1.agent_turn_id).toBe(W1.turnId);expect(f.quality.deliveryReadiness(W1.runId).ready).toBe(true);
 const key='result-'+W1.agentAttemptId;await wait(()=>expect(f.store.queuedTurns(W1.leadTaskId).filter(t=>t.client_input_id===key)).toHaveLength(1));
 await f.finish(W1.leadTaskId,'Own controlled continued W1 lead completed; original result follows.');
 const notice=await observeNotice(f,W1.leadTaskId,key);
 await f.readAll(W1.leadTaskId);const delivery=await f.call(W1.leadTaskId,'wy_work_request_delivery',{clientRequestId:'a064-own-resource-close-'+randomUUID(),summary:'Private controlled document complete for safe test closure only.'});
 expect(delivery.state).toBe('awaiting-original-drain');await f.finish(W1.leadTaskId,'Own controlled work closure.');await wait(()=>expect(f.plans.hostRun(W1.runId).run.state).toBe('delivered'));
 for(const id of [W1.leadTaskId,W1.childTaskId]){const active=f.runs.runForTask(id);if(active){expect(active.turnId).toBeNull();await f.runs.close(active.runId);}}
 await wait(()=>{const counts=safeReadAllCounts(f);expect(counts).toEqual({nativeActive:0,openUnknownTurns:0,queuedUnknownAdmissions:0,nonterminalWorkRuns:0,pendingPrepared:0,queuedDelegations:0,nativeProbe:0,providers:0,secrets:0,directoryQueue:0});});
 expect(f.count('bot_native_profile_probes')).toBe(0);
 record(f,'A064-05-final-safe-controlled-closure',{caseId:'M17-A064',layer:'controlled I, actual E still absent',originalWorker:seed.oldWorkerPid,newWorker:process.pid,W1OriginalTurn:compareKey(fullTurn(f,W1.turnId)),W1OriginalAttempt:a1,W1Receipt:decision1,W1Document:v.artifact.ref,W1Notice:notice,W1TestClosureDelivery:delivery,W1Final:workSnapshot(f,W1),W2Final:workSnapshot(f,W2),ordinaryFinal:ordinarySnapshot(f,O),W2Decision:decision2,finalSafety:safeReadAllCounts(f),actualAppLaunchCount:0,actualNativeSpawnCount:0,actualProviderCalls:0,neverUseThisDbAsRealAppQualification:true,remainingE:'True packed isolate W1/W2 original authorized current genuine profile plus actual Work continue/cancel UI; old actual ordinary M14 E covered separately, not repeated.'});
},110000);

it('A064 current gate distinguishes old qualification refusal from successful natural queued original wake',async()=>{
 expect(process.env.A064_PHASE).toBe('successor');
 const seed=JSON.parse(readFileSync(seedPath,'utf8')),old=JSON.parse(readFileSync(releasePath,'utf8'));
 expect(seed.fixtureRoot).toBe(join(rootBase,'userData'));
 expect(old.workerPID).toBe(seed.oldWorkerPid);
 expect(old.actualWorkerExited).toBe(true);
 expect(old.originalSeedSHA).toBe(sha(readFileSync(seedPath)));
 expect(old.dbSHA256).toBe(sha(readFileSync(join(seed.fixtureRoot,'smartdd.db'))));
 expect(process.pid).not.toBe(seed.oldWorkerPid);
 const f=fixture({retain:true,reopenRoot:seed.fixtureRoot});
 const W1=seed.W1 as W,W2=seed.W2 as W,O=seed.O;
 const reception=Object.fromEntries([W1,W2].map(w=>[w.runId,{oldPrivateLead:f.store.task(w.leadTaskId)?.cwd,
   oldNativeRun:runRows(f,w.leadTaskId).at(-1),grantRows:eventKeys(f,w,'private-document-launch-authority').length}]));
 expect(Object.values(reception).every(w=>w.oldNativeRun&&w.grantRows===1)).toBe(true);
 expect(f.count('bot_native_profile_probes')).toBe(0);
 const noProfile=f.profiles.status(selected);
 expect(noProfile.state).toBe('unverified');
 expect(f.profiles.profileProof(selected)).toBeNull();
 const rawNoProfile=f.native.control.canContinue(W2.runId);
 expect(rawNoProfile).toEqual({ready:false,reason:noProfile.detail});

 expect(f.control.recoverAtStartup()).toEqual({unknown:1,waiting:2});
 const preNativeW1=f.hostRuntime.canContinue(W1.runId),preNativeW2=f.hostRuntime.canContinue(W2.runId);
 expect(preNativeW1).toEqual({ready:false,reason:'原成员占用待按原键核实，不能续发'});
 expect(preNativeW2).toEqual(rawNoProfile);
 expect(f.admission(f.works.getWork(W2.scope),W2.childTaskId,W2.turnId)).toMatchObject({reason:'stable-member-busy-or-unknown',state:'queued',id:W2.admission.id});
 const beforeUnqualified={w1:workSnapshot(f,W1),w2:workSnapshot(f,W2),ordinary:ordinarySnapshot(f,O)};
 const decide=getWorkDecision(f);
 expect(()=>decide(authInput(f,W1,'continue'))).toThrow(preNativeW1.reason);
 expect(()=>decide(authInput(f,W2,'continue'))).toThrow(noProfile.detail);
 expect({w1:workSnapshot(f,W1),w2:workSnapshot(f,W2),ordinary:ordinarySnapshot(f,O)}).toEqual(beforeUnqualified);
 expect(f.instances).toHaveLength(0);
 record(f,'unqualified-scope-fail-closed',{reception,noProfile,rawNoProfile,preNativeW1,preNativeW2,persistedProfileRows:f.count('bot_native_profile_probes'),decisions:0,instances:0});

 // This in-memory fixture authority isolates the queue-stage behavior
 // after the true negative above. Production qualification is never filled.
 await f.qualify(seed.controlledQualificationOnly.requestId);
 expect(f.count('bot_native_profile_probes')).toBe(0);
 f.hostRuntime.recover();
 await wait(()=>expect(f.admission(f.works.getWork(W1.scope),W1.childTaskId,W1.turnId)?.state).toBe('released'));
 const operation=budgetOp(f,f.works.getWork(W1.scope),W1.childTaskId,W1.turnId)!;
 expect(operation).toMatchObject({id:W1.budget!.id,state:'cancelled',issuedAt:null});
 const priorBudget=f.budget.current(W2.workId);
 expect(priorBudget.policy.maxManagedTurns).not.toBeNull();
 f.budget.savePolicy({...W2.scope,expectedRevisionId:priorBudget.id,policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:null},reason:'Controlled removal of unrelated count hold; keep formerly natural queue unchanged'});
 expect(f.native.control.canContinue(W2.runId).ready).toBe(true);
 f.profileState.providerRevision++;
 expect(f.native.control.canContinue(W2.runId)).toEqual({ready:false,reason:noProfile.detail});
 f.profileState.providerRevision--;
 expect(f.native.control.canContinue(W2.runId).ready).toBe(true);

 const w1Before=workSnapshot(f,W1),oBefore=ordinarySnapshot(f,O);
 const beforeNatural=workSnapshot(f,W2);
 expect(beforeNatural.childAdmission).toMatchObject({id:W2.admission.id,sequence:W2.admission.sequence,state:'queued',runId:null,budgetOperationId:null});
 expect(beforeNatural.childStatus).toBe('accepted');
 const unclaimedTurn=safeNever(f,W2.childTaskId,W2.turnId);
 expect(eventKeys(f,W2,'native-turn-issue-authorized').some(e=>e.causation_id===W2.admission.id)).toBe(false);
 const noIssue=originalM14NeverIssued(f.store,W2.childTaskId,W2.turnId);
 expect(noIssue).toBeNull(); // Special receipt describes an original acquired admission.
 const local=decide(authInput(f,W2,'continue'));
 expect(local).toMatchObject({action:'continue',state:'running',workRunId:W2.runId});
 const activeLead=await f.actualStarted(W2.leadTaskId);
 expect(f.store.turn(activeLead.turnId)).toMatchObject({source_kind:'system',client_input_id:'bot-continue:'+local.id});
 expect(f.admissions.canWakeRearmedOriginal(W2.childTaskId,W2.turnId,local.id)).toBe(false);
 expect(f.tasks.wakeRearmedOriginal(W2.childTaskId,W2.turnId,local.id)).toBe(false);
 const activeChild=await f.actualStarted(W2.childTaskId);
 const afterNatural=workSnapshot(f,W2);
 expect(afterNatural.runState).toBe('running');
 expect(afterNatural.childAdmission).toMatchObject({id:beforeNatural.childAdmission!.id,sequence:beforeNatural.childAdmission!.sequence,
   state:'claimed',runId:activeChild.runId,input:beforeNatural.childAdmission!.input});
 expect(afterNatural.child).toEqual(beforeNatural.child);
 expect(afterNatural.childStatus).toBe('started');
 expect(activeChild.turnId).toBe(W2.turnId);
 expect(afterNatural.childRuns).toHaveLength(1);
 expect(f.store.turns(W2.childTaskId)).toHaveLength(1);
 expect(eventKeys(f,W2,'member-admission-rearmed-original')).toEqual([]);
 const issuance=eventKeys(f,W2,'native-turn-issue-authorized').filter(e=>e.causation_id===W2.admission.id);
 expect(issuance).toHaveLength(1);
 expect(f.instances).toHaveLength(2);
 expect(workSnapshot(f,W1)).toEqual(w1Before);
 expect(ordinarySnapshot(f,O)).toEqual(oBefore);
 record(f,'natural-unissued-selected-original-wake',{
  actualCurrentControl:local,beforeNatural,afterNatural,activeLead,activeChild,issuance,childOriginalAccepted:compareKey(unclaimedTurn),
  originalAcquisitionNeverIssuedReceipt:noIssue,sameChildInputAndAdmission:true,childRuns:1,childTurns:1,
  explicitSpecialRearm:false,extraChildKick:false,w1Unchanged:true,ordinaryUnchanged:true,controlledFixtureProfileRestoredInMemoryOnly:true
 });
 const artifact=await afterVersion(f,W2.childTaskId,W2.attemptId,'Count: 17');
 await f.finish(W2.childTaskId,'Controlled original child finished with the exact synthetic document.');
 await waitSettled(f,f.works.getWork(W2.scope),W2.attemptId,'completed');
 expect(f.quality.deliveryReadiness(W2.runId).ready).toBe(true);
 const resultKey='result-'+W2.agentAttemptId;
 await wait(()=>expect(f.store.queuedTurns(W2.leadTaskId).filter(t=>t.client_input_id===resultKey)).toHaveLength(1));
 await f.finish(W2.leadTaskId,'Controlled continue system input completed.');
 await observeNotice(f,W2.leadTaskId,resultKey);
 await f.readAll(W2.leadTaskId);
 const delivery=await f.call(W2.leadTaskId,'wy_work_request_delivery',{clientRequestId:'qa-natural-closure-'+randomUUID(),summary:'Exact controlled local document finished.'});
 expect(delivery.state).toBe('awaiting-original-drain');
 await f.finish(W2.leadTaskId,'Controlled delivery completion.');
 await wait(()=>expect(f.plans.hostRun(W2.runId).run.state).toBe('delivered'));
 expect(workSnapshot(f,W1)).toEqual(w1Before);
 expect(ordinarySnapshot(f,O)).toEqual(oBefore);
 record(f,'natural-original-controlled-closure',{artifact:artifact.artifact.ref,delivery,selected:workSnapshot(f,W2),w1Unchanged:true,ordinaryUnchanged:true,counts:safeReadAllCounts(f)});
},90000);
