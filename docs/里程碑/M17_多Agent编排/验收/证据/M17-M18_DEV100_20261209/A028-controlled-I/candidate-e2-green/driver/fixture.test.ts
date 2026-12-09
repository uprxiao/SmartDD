// A028 candidate green actual production HostTools/M14/SQLite. Original normal terminal without structured receipt; targeted one-shot supplement. Non-Git synthetic document only.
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
afterEach(async()=>{for(const cleanup of cleanups.splice(0))await cleanup();probe.mockReset();vi.restoreAllMocks();});
const phaseBeforeNative='fixture-source';
const rootBase=realpathSync(process.env.A028_GREEN_ROOT??'/never');
if(!["/private/tmp/willyou-a028-green-e2-eBh73hko"].includes(rootBase)||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact fresh A028 private root required');
const tmp=()=>{const data=join(rootBase,'userData');if(existsSync(data))throw Error('A028 fresh data only');mkdirSync(data,{mode:0o700});return realpathSync(data);};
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
 if(reopenRoot)throw Error('A028 never reopens prior roots');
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
 const epoch='A028-controlled-private-host:'+process.pid+':'+randomUUID();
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
  env:{HOME:state},settingSources:[] as ('local'|'project'|'user')[],extraArgs:[] as string[]};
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
 const profiles=new NativeProfileQualificationService({store:controlledQualificationOnlyStore,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in A028 fixture');}),probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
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
  }else throw Error('A028 always retains own exact fixture; no deletion');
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

it('A028 green: exact trusted decision and one bounded old-task missing-output supplement, actual controlled document verification',async()=>{
 const f=fixture({retain:true});const controlledQualification=await f.qualify();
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
 const oldTurn=f.store.inputForTurn(ended.turnId)!;
 const key={workId:w.id,runId,planId:plan.id,attemptId:original.id,oldRequestKey:original.request_key,childTaskId:child.childId,oldAgentAttemptId:original.agent_attempt_id,delegationId:original.delegation_id,oldTurnId:ended.turnId,oldInputKey:oldTurn.client_input_id,oldInputDigest:sha(oldTurn.input_ref),oldAcceptedAt:oldTurn.accepted_at};
 const pre=f.quality.missingOutputSupplements(runId);
 expect(pre).toHaveLength(1);expect(pre[0]).toMatchObject({previousAttemptId:original.id,taskId:child.childId,memberId:original.member_id,decisionId:null,state:'awaiting-user',resultReceiptId:oldResult.id,resultRevision:1,missingOutputKeys:['out']});
 expect(f.quality.safeMissingOutputSupplementInput(original.id)).toBeNull();
 record(f,'A028-green-01-original-completed-missing',{key,oldActor,oldSource:originalSource,oldAttempt:original,oldAdmission,oldTerminal:terminal,oldResult,oldPhysical,oldNativeBindingControlledOnly:oldBinding,awaitingTargetedDecision:pre[0],oldGate:f.quality.nodeGate(runId,'one'),counts:countBusiness(f,runId,child.childId),nativeQualificationPersisted:false,controlledQualificationRequest:controlledQualification.requestId});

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
 // The prior verified-resume red is already independently preserved;
 // do not repeat that other reason in the new authorized test.
 expect(countBusiness(f,runId,child.childId)).toEqual(initialCounts);expect(json(f.budget.summary(w.id))).toEqual(initialBudget);
 expect(events(f,runId,'missing-output-supplement-authorized')).toEqual([]);
 record(f,'A028-green-02-general-continue-no-grant',{key,actualContinue:cont,actualOriginalLeadSource:continued,contextBeforeGrantDigest:noGrant.digest,actualNoGrantRefusal:noGrantError,before:initialCounts,after:countBusiness(f,runId,child.childId),oldGate:f.quality.nodeGate(runId,'one'),noTargetedGrant:true});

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
 record(f,'A028-green-03-one-targeted-decision-no-issue',{key,actualTargetedRequest:targeted,actualDecision:grant,decisionEvent:authorized[0],ownAbsentTargetAndUntrustedRejected:true,sameIntentIdempotent:true,changedIntentAndSecondGrantRejected:true,decisionCount:controls(f,runId),before:initialCounts,after:countBusiness(f,runId,child.childId),budgetBefore:initialBudget,budgetAfter:f.budget.summary(w.id),normalCoordinatorWaitMs:1150,actualContextDescriptor:actualOffer.prior.missingOutputSupplement,actualContextDigest:actualOffer.digest});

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
 record(f,'A028-green-04-one-prepared-original-scope',{key,grant,prepared,next,reserved:reserved[0],changedInstructionError,duplicateOriginalPreparation:samePrepared,before:initialCounts,after:afterPrepare,budgetUnchanged:true,noNewNativeOrTask:true});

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
 const childInputRefs=actualChildContext.current.inputs.map((x:any)=>({ref:x.ref,digest:x.digest,required:x.required??true,fullReadRequired:x.fullReadRequired??false}));
 const handoff=actualChildContext.current.inputs.find((x:any)=>String(x.ref).startsWith('handoff:'));
 expect(handoff).toBeTruthy();expect(actualChildContext.bodies[handoff.ref].toString('utf8')).toContain(missingOutputSupplementInstruction);
 const priorRawInputRefs=expectedParts.map((p:any)=>{
  const buf=actualChildContext.bodies[p.ref];expect(buf).toBeTruthy();expect(buf.length).toBe(p.bytes);expect(sha(buf)).toBe(p.digest);
  if(p.ref===unread.ref)expect(JSON.parse(buf.toString('utf8')).text).toBe(tail);
  return {...p,readVerified:true,actualReadBytes:buf.length,actualReadDigest:sha(buf)};
 });
 record(f,'A028-green-05-one-same-child-and-budget',{key,grant,prepared,nextActive:active,newSource:again,newActor,oldSource:originalSource,oldPhysical,actualWorkspace,oldControlledNativeBinding:oldBinding.binding_id,newControlledNativeBinding:newRun.binding_id,oldGeneration:oldRun.generation,newGeneration:newRun.generation,newAdmission,newBudgetOperation:newOp,oldChildOperationRetained:true,counts:countBusiness(f,runId,child.childId),actualScopedAuthorizationChecks:true,childInputRefs,priorRawInputRefs,actualOriginalResultManifestMatched:true,originalTailExact:true,requiredFullReadBeforeSubmit:{unread:unread.ref,actualRefusal:incompleteReadError,noWriteOrBudgetChange:true},actualPriorNativeHistoryNotClaimed:true});
 await f.readAll(lead);
 // Query the known original accepted dispatch receipt; no second dispatch.
 const known=await f.call(lead,'wy_work_dispatch_receipt',{attemptId:next.id});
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
 const evidence=await f.call(child.childId,'wy_work_register_evidence',{attemptId:next.id,operationRef:checked.receipt.operationRef});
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
 record(f,'A028-green-06-actual-structured-verification-closed',{key,grant,prepared,dispatchReceipt:known,oldAttemptUnchanged:f.attempts.row(original.id),sameChildNewAttempt:completed,oldResultRetained:oldAfter,newResult:result2,actualArtifact:produced.ref,actualDeterministicVerification:checked.receipt,actualEvidence:evidence,actualCurrentGate:f.quality.nodeGate(runId,'one'),currentQualityReadinessTrueForSingleDocument:true,noIndependentReviewerInMinimalFixture:true,notActualSoftwareOrNativeHistory:true,cleanupOnlyPause:paused,finalSafety,finalCounts:countBusiness(f,runId,child.childId),actualAppLaunches:0,actualNativeSpawns:0,actualProviders:0,doNotOpenThisAsRealQualifiedApp:true});
},110000);
