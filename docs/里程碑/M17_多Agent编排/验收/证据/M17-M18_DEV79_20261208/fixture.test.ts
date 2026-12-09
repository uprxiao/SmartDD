// A009: actual frozen production Host/M14/SQLite, two inert terminal private document works; versioned team config only.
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
const toolCatalog=['wy_work_memory_catalog','wy_work_memory_read','wy_work_memory_propose','wy_work_memory_pending','wy_work_memory_approve','wy_work_context','wy_work_input','wy_work_reuse_input','wy_work_submit_plan','wy_work_apply_plan','wy_work_prepare_attempt','wy_work_prepare_reattempt','wy_work_dispatch','wy_work_dispatch_receipt','wy_work_result_list','wy_work_result_manifest','wy_work_result_part','wy_work_submit_artifact','wy_work_operation_receipts','wy_work_verify_document','wy_work_register_evidence','wy_work_submit_review','wy_work_request_delivery'];
const phaseBeforeNative='fixture-source';
const rootBase=realpathSync(process.env.A009_ROOT??'/never');
if(!["/private/tmp/willyou-bot-development.g3HVpS/DEV72-A009-retest.fo0uyy"].includes(rootBase)||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact fresh A009 private root required');
const tmp=()=>{const data=join(rootBase,'userData');if(existsSync(data))throw Error('A009 fresh data only');mkdirSync(data,{mode:0o700});return realpathSync(data);};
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
 if(reopenRoot)throw Error('A019 never reopens prior roots');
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
 const epoch='A009-controlled-private-host:'+process.pid+':'+randomUUID();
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
 const profiles=new NativeProfileQualificationService({store:controlledQualificationOnlyStore,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in B fixture');}),probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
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
 return {root,projectDir,otherDir,state,db,store,configurations,methods,method,methodId,works,teams,team,otherTeam,leader,author,reviewer,consumer,runs,tasks,delegations,actors,plans,attempts,artifacts,repo,content,evidence,documentEvidence,quality,budget,profiles,privateLeads,privateWorkspaces,resource,admissions,lifecycle,results,runtime,hostRuntime,hostTools,control,preparation,launches,instances,projection,businessBusy,profileState,qualify,draft,scope,confirm,task,doc,launchInput,source,instance,call,readAll,owner,count,actualStarted,start,submit,settleInput,finish,admission,accepted,native,qualification,epoch,openObservations};
}
function capabilityMatches(cap:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[5],o:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[6]){
 return cap.driverId===o.target.driverId&&cap.version===o.target.version&&cap.configurationDigest===o.target.configurationDigest&&cap.executableDigest===o.target.executableDigest;
}

type F=ReturnType<typeof fixture>;
function methodFault(f:F){
 const pkg=f.methods.read(f.methodId,f.method.packageDigest,true),check=pkg.files.find(x=>x.name==='CHECKS.md')!,path=join(pkg.root,'CHECKS.md');
 const original=Buffer.from(check.bytes);chmodSync(path,0o600);writeFileSync(path,'UNAVAILABLE_PRIVATE_OPTIONAL_BYTES',{mode:0o600});
 expect(f.methods.status(f.methodId)?.available).toBe(false);
 return {pkg,ref:'method:'+pkg.id+':'+pkg.packageDigest+':CHECKS.md',restore:()=>{writeFileSync(path,original);chmodSync(path,0o400);expect(f.methods.status(f.methodId)?.available).toBe(true);}};
}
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


async function launchOne(f:F,w=f.draft(),entries?:PlanInput['entries'],delivery?:PlanInput['delivery']){
 const taskId=await f.start(w);w=f.confirm(w);
 const doc=entries?f.doc(w,entries,{delivery:delivery??[{node:{itemId:'one'},outputKey:'out'}]}):f.doc(w);
 const p=await f.submit(w,taskId,doc);expect(p.state).toBe('validated');
 const a=await f.accepted(w,taskId,p);await f.actualStarted(taskId);
 return {w,taskId,p,runId:a.runId,source:f.source(taskId)};
}
function runtimeState(read:Awaited<ReturnType<F['readAll']>>){
 const ref=read.current.inputs.find((v:{ref:string})=>v.ref==='current-runtime-state');
 expect(ref).toMatchObject({ref:'current-runtime-state',fullReadRequired:true});
 const bytes=read.bodies[ref.ref];expect(bytes).toBeTruthy();expect(sha(bytes)).toBe(ref.digest);
 return JSON.parse(bytes.toString('utf8'));
}
async function partialInputs(f:F,taskId:string,skip:string,partial=false){
 const current=await f.call(taskId,'wy_work_context');let found=false;
 for(const input of current.inputs){
  if(input.required===false)continue;
  if(input.ref===skip){
   found=true;
   if(partial){const first=await f.call(taskId,'wy_work_input',{ref:input.ref,offset:0});expect(first.nextOffset).not.toBeNull();expect(first.mode).toBe('partial-read');}
   continue;
  }
  let next:number|null=0;const pieces:Buffer[]=[];
  while(next!==null){const page=await f.call(taskId,'wy_work_input',{ref:input.ref,offset:next});pieces.push(Buffer.from(page.base64,'base64'));next=page.nextOffset;}
  expect(sha(Buffer.concat(pieces))).toBe(input.digest);
 }
 expect(found).toBe(true);
 return current;
}
function attemptCount(f:F,runId:string){return f.attempts.listInternal(runId).length;}


// Only fixture controls below: one observation pause and a pre-open/transport
// fault supplied to the controlled adapter. All asserted service, SQLite,
// artifact/file and M14 original receipt code is the frozen production code.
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
async function reserveDispatch(f:F,lead:string,runId:string,node:string){
 const input=reserveInput(f,runId,node);await f.readAll(lead);
 const a=await f.call(lead,'wy_work_prepare_attempt',input);
 await f.readAll(lead);const dispatch=await f.call(lead,'wy_work_dispatch',{attemptId:a.id});
 expect(dispatch.childTaskId).toBeTruthy();expect(dispatch.delegationId).toBeTruthy();
 return {input,a,dispatch,childId:dispatch.childTaskId as string};
}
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
function cfgBudget(f:F,w:ReturnType<F['draft']>,maxManagedTurns:number|null,expectedRevisionId:string|null=null){
 return f.budget.savePolicy({...f.scope(w),expectedRevisionId,policy:{maxManagedTurns,estimateLimit:null,hardMoneyLimit:null},reason:'Explicit independent finite managed turn fixture (not a product default)'});
}



// A019: the real Host performs one bounded group and ordinary current
// document work; the actual native carrier/qualification is explicitly
// controlled in private test memory, non-executing/no provider.
// A009 independent ordinary documents: the current Host/SQLite/MM14 controls
// real immutable business identities. No supplier or actual CLI is contacted.
const programRef=(id:string)=>({itemId:id});
const compactMember=(m:any)=>({id:m.id,revisionId:m.revisionId,config:m.config,review:m.review,digest:m.digest??null});
function frozenMembers(f:F,r:string,w:string){return f.actors.snapshot(r,w).team.allMemberBindings;}
function baseMemberScope(f:F,id:string){return {projectId:'project',teamId:f.team.id,instanceId:id};}
function explicitMemberRevision(f:F,id:string){return f.teams.getMember(baseMemberScope(f,id));}
const frozenMember=(f:F,r:string,w:string,id:string)=>frozenMembers(f,r,w).find(m=>m.id===id)!;
function exactSafety(f:F){return Object.fromEntries(Object.entries({
 activeNative:"SELECT count(*) FROM capability_runs WHERE ended_at IS NULL",
 openUnknownTurn:"SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",
 unresolvedAdmission:"SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",
 unreleasedBudget:"SELECT count(*) FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')",
 nonterminalWorkRun:"SELECT count(*) FROM bot_work_runs WHERE ended_at IS NULL",
 preparedLaunch:"SELECT count(*) FROM bot_launch_preparations WHERE state='prepared'",
 uncertainDelegation:"SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')",
 directoryQueue:'SELECT count(*) FROM agent_directory_queue',
 providers:'SELECT count(*) FROM ai_providers',
 secrets:'SELECT count(*) FROM app_secrets',
 nativeProbe:'SELECT count(*) FROM bot_native_profile_probes',
 groupConversations:'SELECT count(*) FROM bot_group_conversations',
 groupQuestionAdmissions:'SELECT count(*) FROM bot_group_question_admissions'
 }).map(([k,sql])=>[k,Number(f.db.prepare(sql).pluck().get())]));}
async function actualResultNotice(f:F,lead:string,key:string){
 await wait(()=>{const r=f.runs.runForTask(lead);expect(r?.turnId).toBeTruthy();expect(f.store.turn(r!.turnId!)?.client_input_id).toBe(key);expect(f.store.turn(r!.turnId!)?.status).toBe('started');});
 const source=f.source(lead);await f.readAll(lead);const list=await f.call(lead,'wy_work_result_list'),item=list.results.find((v:any)=>'result-'+v.proof.key.attemptId===key);
 expect(item).toBeTruthy();expect(item.state).toBe('consumed');expect(item.retainedVerified).toBe(true);
 const manifest=await f.call(lead,'wy_work_result_manifest',{resultId:item.id});expect(manifest.parts.length).toBeGreaterThan(0);
 const reads=[];for(const part of manifest.parts){const receipt=await readResultPart(f,lead,item.id,part);reads.push({ref:part.ref,digest:part.digest,bytes:receipt.buf.length,pages:receipt.count});}
 return {source,key,resultId:item.id,actualResult:item.proof.key,manifest:{resultId:manifest.resultId,parts:manifest.parts},reads};
}
async function acceptedDocument(f:F,w0:ReturnType<F['draft']>,member:Member,reviewer:Member,withMethod:boolean){
 let w=w0;const lead=await f.start(w);w=f.confirm(w);
 const methods=withMethod?[{capabilityId:f.methodId,packageDigest:f.method.packageDigest,reason:'Approved exact host document method for this new member version'}]:[];
 const a=f.task(w,member,{methods,goal:'Original private document with exact count'});
 const b=f.task(w,reviewer,{id:'review',goal:'Independently verify actual current private output',dependsOn:[programRef('one')],acceptanceCriteriaIds:[],
  inputs:[{kind:'output',source:{node:programRef('one'),outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
  outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],
  validation:[{key:'check',criterionIds:[],expected:'Private review report format',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'equals',text:'Document count independently checked'}}]});
 const binding={kind:'member-review' as const,authorInstanceId:member.id};
 const doc=f.doc(w,[a,b],{purpose:'A009 exact versioned private document and its designated independent review',
  checks:[{binding,target:{node:programRef('one'),outputKey:'out'},reviewer:programRef('review'),dimensions:['准确事实'],
    documentChecks:[{dimension:'准确事实',check:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Count: 17'}}]}]});
 const p=await f.submit(w,lead,doc);expect(p.state).toBe('validated');const accepted=await f.accepted(w,lead,p);
 const runId=accepted.runId;await f.actualStarted(lead);const child=await childFor(f,lead,runId);
 const actor=f.actors.resolve(child.source);
 expect(actor.memberId).toBe(member.id);expect(actor.memberRevisionId).toBe(member.revision.id);expect(actor.profileId).toBe(selected.profileId);
 const frozen=frozenMember(f,runId,w.id,member.id),frozenReviewer=frozenMember(f,runId,w.id,reviewer.id);
 expect(frozen.revisionId).toBe(member.revision.id);expect(frozen.review).toEqual(member.revision.review);expect(frozenReviewer.revisionId).toBe(reviewer.revision.id);
 expect(frozen.config.model).toEqual(member.revision.config.model);
 expect(frozen.config.skills).toEqual(member.revision.config.skills);
 const actual=f.instance(child.childId).options!;
 expect(actual.model).toBe(selected.model);expect(actual.managedEffort).toBe(selected.effort);
 return {w,lead,runId,plan:p,accepted,child,actor,frozen,frozenReviewer,binding,actualSelection:{model:actual.model,effort:actual.managedEffort,profileId:actor.profileId,driverId:actor.driverId,controlledNativeId:actor.nativeSessionId},methods};
}
type AcceptedDocument=Awaited<ReturnType<typeof acceptedDocument>>;
async function documentAndReview(f:F,x:AcceptedDocument,label:string){
 const {w,lead,runId,child,binding}=x;
 const materials=await f.readAll(child.childId,true);
 const pkg=f.methods.read(f.methodId,f.method.packageDigest,true);
 const actualMethodInputs=materials.current.inputs.filter((i:any)=>i.ref.startsWith('method:')).map((i:any)=>({ref:i.ref,digest:i.digest,bytes:materials.bodies[i.ref]?.length??null,readDigest:materials.bodies[i.ref]?sha(materials.bodies[i.ref]):null}));
 if(x.methods.length){
  expect(actualMethodInputs.length).toBe(pkg.files.length);
  for(const file of pkg.files){const ref='method:'+pkg.id+':'+pkg.packageDigest+':'+file.name;const exact=actualMethodInputs.find((i:any)=>i.ref===ref);
    expect(exact?.digest).toBe(file.sha256);expect(exact?.readDigest).toBe(file.sha256);expect(exact?.bytes).toBe(file.bytes.length);}
 }else expect(actualMethodInputs).toEqual([]);
 const authorArtifact=await afterVersion(f,child.childId,child.a.id,'Count: 17');
 expect(authorArtifact.check.receipt.proof.observations[0]).toMatchObject({status:'pass',target:authorArtifact.artifact.ref});
 const finishAuthor=await f.finish(child.childId,'The fixed local content has precise Count: 17 and normal termination.');
 const authorRow=await waitSettled(f,w,child.a.id,'completed');
 expect(authorRow.member_revision_id).toBe(x.frozen.revisionId);expect(f.quality.nodeGate(runId,'one').status).toBe('WAITING');expect(f.quality.deliveryReadiness(runId).ready).toBe(false);
 await f.finish(lead,'Only original author result and assigned review remaining.');
 const authorNotice=await actualResultNotice(f,lead,'result-'+authorRow.agent_attempt_id);
 const actualReviewer=await childFor(f,lead,runId,'review'),reviewerActor=f.actors.resolve(actualReviewer.source);
 expect(reviewerActor.memberId).toBe(x.frozenReviewer.id);expect(reviewerActor.memberRevisionId).toBe(x.frozenReviewer.revisionId);expect(reviewerActor.nativeBindingId).not.toBe(x.actor.nativeBindingId);
 expect(actualReviewer.a.inputs.some((i:any)=>i.kind==='artifact'&&i.artifact.versionId===authorArtifact.artifact.ref.versionId&&i.artifact.digest===authorArtifact.artifact.ref.digest)).toBe(true);
 await f.readAll(actualReviewer.childId);const verifyInput={attemptId:actualReviewer.a.id,clientRequestId:'fact-'+label,kind:'review',target:authorArtifact.artifact.ref,binding,dimension:'准确事实'};
 const proof=await f.call(actualReviewer.childId,'wy_work_verify_document',verifyInput);expect(proof.proof.observations[0]).toMatchObject({kind:'review-observation',key:'准确事实',target:authorArtifact.artifact.ref,status:'pass'});
 await f.readAll(actualReviewer.childId);const reviewEvidence=await f.call(actualReviewer.childId,'wy_work_register_evidence',{attemptId:actualReviewer.a.id,operationRef:proof.operationRef});
 const sections=Object.fromEntries(markdownTemplate('review').sections.map(([k])=>[k,k==='verdict'?'Document count independently checked':'Exact private original review '+label]));
 await f.readAll(actualReviewer.childId);const report=await f.call(actualReviewer.childId,'wy_work_submit_artifact',{attemptId:actualReviewer.a.id,clientRequestId:'rpt-'+label,outputKey:'report',sections,gitCandidate:null});
 const checked=await checkedDocument(f,actualReviewer.childId,actualReviewer.a.id,'report-format-'+label);expect(checked.receipt.proof.observations[0].status).toBe('pass');
 await f.readAll(actualReviewer.childId);const reportEvidence=await f.call(actualReviewer.childId,'wy_work_register_evidence',{attemptId:actualReviewer.a.id,operationRef:checked.receipt.operationRef});
 await f.readAll(actualReviewer.childId);const decision={attemptId:actualReviewer.a.id,clientRequestId:'review-decision-'+label,target:authorArtifact.artifact.ref,binding,report:report.ref,dimensions:[{name:'准确事实',verdict:'PASS',evidenceIds:[reviewEvidence.id],findings:[]}]};
 const review=await f.call(actualReviewer.childId,'wy_work_submit_review',decision);expect(review.verdict).toBe('PASS');
 const finishReview=await f.finish(actualReviewer.childId,'Original independent private document review fact passes.');
 const reviewRow=await waitSettled(f,w,actualReviewer.a.id,'completed');expect(reviewRow.member_revision_id).toBe(x.frozenReviewer.revisionId);
 const gate=f.quality.refreshNode(runId,'one'),reviewGate=f.quality.refreshNode(runId,'review');
 expect(gate.status).toBe('PASS');expect(reviewGate.status).toBe('PASS');expect(f.quality.deliveryReadiness(runId).ready).toBe(true);
 await f.finish(lead,'Original independent review finished; only original result acknowledgment.');
 const reviewNotice=await actualResultNotice(f,lead,'result-'+reviewRow.agent_attempt_id);
 await f.readAll(lead);const delivery=await f.call(lead,'wy_work_request_delivery',{clientRequestId:'a009-actual-delivery-'+label,summary:'Actual current Count 17 sealed and independently verified against frozen review member and version.'});
 expect(delivery.state).toBe('awaiting-original-drain');
 const finalLead=await f.finish(lead,'Original controlled lead final summary; no further work.');
 await wait(()=>expect(f.works.getWork(f.scope(w)).run?.state).toBe('delivered'));
 const current=f.works.getWork(f.scope(w)),ready=f.quality.deliveryReadiness(runId);
 expect(ready.ready).toBe(true);
 const proofOfOriginalDelivery=f.hostRuntime.verifyDelivery(runId);expect(proofOfOriginalDelivery?.receiptId).toBe(delivery.receiptId);
 const row=f.db.prepare("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested' AND id=?").get(runId,delivery.receiptId) as {id:string,payload_json:string};
 const settled=f.db.prepare("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified'").all(runId) as {id:string,payload_json:string}[];
 expect(settled).toHaveLength(1);expect(JSON.parse(settled[0].payload_json).proof).toEqual(proofOfOriginalDelivery);
 expect(JSON.parse(row.payload_json).source.taskId).toBe(lead);expect(JSON.parse(row.payload_json).source.turnId).toBe(finalLead.turnId);
 const original=f.launches.acceptWork(f.settleInput(x.accepted.prepared,w));expect(original.receipt).toEqual(x.accepted.a.receipt);expect(original.run!.id).toBe(runId);
 expect(f.attempts.listInternal(runId)).toHaveLength(2);
 const authorExact=f.repo.exact(runId,authorArtifact.artifact.ref),reviewExact=f.repo.exact(runId,report.ref);expect(sha(authorExact.markdown)).toBe(authorArtifact.artifact.ref.digest);expect(sha(reviewExact.markdown)).toBe(report.ref.digest);
 const historical={label,title:current.requirement.title,scope:f.scope(w),workId:current.id,runId,planId:x.plan.id,planDigest:x.plan.digest,leadTaskId:lead,originalLaunchReceipt:original.receipt,originalRun:current.run,
  frozenMembers:[compactMember(x.frozen),compactMember(x.frozenReviewer)],actualSelection:x.actualSelection,
  author:{node:'one',attemptId:child.a.id,taskId:child.childId,source:child.source,actor:x.actor,artifact:authorArtifact.artifact.ref,actualCheck:authorArtifact.check.receipt.proof,actualMethodInputs,originalTerminal:originalM14TurnTerminal(f.store,child.childId,finishAuthor.turnId),originalNotification:authorNotice},
  reviewer:{node:'review',attemptId:actualReviewer.a.id,taskId:actualReviewer.childId,actor:reviewerActor,artifact:report.ref,originalReview:review,reviewProof:proof.proof,reportEvidenceId:reportEvidence.id,originalTerminal:originalM14TurnTerminal(f.store,actualReviewer.childId,finishReview.turnId),originalNotification:reviewNotice},
  delivery:{original:delivery,source:finalLead,readiness:ready,verifiedReceipt:proofOfOriginalDelivery,verifiedEvent:settled[0].id},sealedSnapshotDigest:botCanonicalDigest(f.actors.snapshot(runId,w.id))};
 expect(historical.author.originalTerminal?.turn.status).toBe('completed');expect(historical.reviewer.originalTerminal?.turn.status).toBe('completed');
 return historical;
}
it('A009 current actual local Work uses old member revision while explicitly selected template update only affects a second new Work, both original independent reviews retained',async()=>{
 const f=fixture({retain:true});await f.qualify();
 const authorInitial=explicitMemberRevision(f,f.author.id),memberScope=baseMemberScope(f,f.author.id),reviewer=explicitMemberRevision(f,f.reviewer.id);
 const templateId=authorInitial.templateId,template1=f.configurations.getTemplate({templateId});
 expect(template1.revision.number).toBe(1);expect(template1.revision.config.skills).toEqual([]);
 const localSop='A009 local author practice: check and preserve exact approved document count.';
 const author1=f.teams.updateMember({...memberScope,expectedRevisionId:authorInitial.revision.id,
  config:{...authorInitial.revision.config,sop:localSop},review:{kind:'required',reviewerInstanceId:reviewer.id}});
 expect(author1.revision.sourceTemplateRevisionId).toBe(template1.revision.id);
 expect(author1.revision.review).toEqual({kind:'required',reviewerInstanceId:reviewer.id});
 const old=await acceptedDocument(f,f.draft({title:'A009 original frozen member V1 work'}),author1,reviewer,false);
 expect(f.works.getWork(f.scope(old.w)).run?.state).toBe('running');expect(f.store.turn(old.child.source.turnId)?.status).toBe('started');
 const stableSnapshot=f.actors.snapshot(old.runId,old.w.id),snapshotDigest=botCanonicalDigest(stableSnapshot),actualBefore=f.actors.resolve(old.child.source);
 const beforeCounts={runs:f.count('bot_work_runs'),attempts:f.count('bot_execution_attempts'),tasks:f.count('tasks'),delegations:f.count('agent_delegations')};
 const template2=f.configurations.updateTemplate({templateId,expectedRevisionId:template1.revision.id,config:{...template1.revision.config,
  skills:[{kind:'catalog',capabilityId:f.methodId}],sop:'A009 upstream template suggested practice (not selected for local overwrite).'}});
 expect(template2.revision.number).toBe(2);expect(template2.revision.id).not.toBe(template1.revision.id);
 const lagging=explicitMemberRevision(f,f.author.id);expect(lagging.revision.id).toBe(author1.revision.id);expect(lagging.updateGap).toBe(1);
 expect(lagging.revision.config.sop).toBe(localSop);expect(lagging.revision.config.skills).toEqual([]);
 expect(botCanonicalDigest(f.actors.snapshot(old.runId,old.w.id))).toBe(snapshotDigest);
 const preview=f.teams.previewUpgrade(memberScope);expect(preview.available).toBe(true);expect(preview.sourceTemplateRevisionId).toBe(template1.revision.id);expect(preview.targetTemplateRevisionId).toBe(template2.revision.id);
 expect(preview.differences.some((d:any)=>d.field==='skills'&&d.templateChanged)).toBe(true);
 expect(preview.differences.some((d:any)=>d.field==='sop'&&d.localChanged&&d.templateChanged)).toBe(true);
 const author2=f.teams.upgradeMember({...memberScope,expectedRevisionId:preview.expectedRevisionId,targetTemplateRevisionId:preview.targetTemplateRevisionId,selectedFields:['skills']});
 expect(author2.id).toBe(author1.id);expect(author2.revision.id).not.toBe(author1.revision.id);expect(author2.revision.sourceTemplateRevisionId).toBe(template2.revision.id);
 expect(author2.revision.config.skills).toEqual(template2.revision.config.skills);
 expect(author2.revision.config.sop).toBe(localSop);expect(author2.revision.review).toEqual(author1.revision.review);
 expect(botCanonicalDigest(f.actors.snapshot(old.runId,old.w.id))).toBe(snapshotDigest);
 expect(f.actors.resolve(old.child.source)).toEqual(actualBefore);expect(f.store.turn(old.child.source.turnId)?.status).toBe('started');
 expect({runs:f.count('bot_work_runs'),attempts:f.count('bot_execution_attempts'),tasks:f.count('tasks'),delegations:f.count('agent_delegations')}).toEqual(beforeCounts);
 expect(explicitMemberRevision(f,reviewer.id).revision.id).toBe(reviewer.revision.id);
 const otherStable=f.otherTeam.members.find(m=>m.templateId===templateId)!;
 expect(f.teams.getMember({projectId:'other',teamId:f.otherTeam.id,instanceId:otherStable.id}).revision.id).toBe(otherStable.revision.id);
 const upgradeFact={templateId,template1:{id:template1.revision.id,digest:template1.revision.digest,number:template1.revision.number,savedAt:template1.revision.savedAt,skills:template1.revision.config.skills},
 template2:{id:template2.revision.id,digest:template2.revision.digest,number:template2.revision.number,savedAt:template2.revision.savedAt,skills:template2.revision.config.skills},
 author1,lagging,author2,reviewer,otherStable:{id:otherStable.id,revisionId:otherStable.revision.id},preview,beforeCounts,oldWorkRun:old.runId,oldSnapshotDigest:snapshotDigest,actualOldActorBefore:actualBefore,actualOldActorAfter:f.actors.resolve(old.child.source),oldM14TurnStatus:f.store.turn(old.child.source.turnId)?.status,selectedFields:['skills'],oldRunNotStopped:true};
 record(f,'A009-actual-explicit-upgrade',upgradeFact);
 const first=await documentAndReview(f,old,'old');
 expect(first.sealedSnapshotDigest).toBe(snapshotDigest);
 const afterOldPhysical=sha(f.repo.exact(first.runId,first.author.artifact).markdown);
 const next=await acceptedDocument(f,f.draft({title:'A009 future upgraded member V2 work'}),author2,reviewer,true);
 expect(next.runId).not.toBe(old.runId);expect(next.child.childId).not.toBe(old.child.childId);expect(next.actor.memberId).toBe(old.actor.memberId);
 expect(next.actor.memberRevisionId).toBe(author2.revision.id);expect(next.actor.memberRevisionId).not.toBe(old.actor.memberRevisionId);
 expect(next.actor.nativeBindingId).not.toBe(old.actor.nativeBindingId);
 const second=await documentAndReview(f,next,'new');
 expect(second.frozenMembers[0].revisionId).toBe(author2.revision.id);
 expect(first.frozenMembers[1].id).toBe(second.frozenMembers[1].id);expect(first.frozenMembers[1].revisionId).toBe(second.frozenMembers[1].revisionId);
 expect(sha(f.repo.exact(first.runId,first.author.artifact).markdown)).toBe(afterOldPhysical);
 expect(botCanonicalDigest(f.actors.snapshot(old.runId,old.w.id))).toBe(snapshotDigest);
 const historicalTemplates=f.configurations.listTemplateHistory({templateId});
 expect(historicalTemplates.map(r=>r.id)).toContain(template1.revision.id);expect(historicalTemplates.map(r=>r.id)).toContain(template2.revision.id);
 const historicalMembers=f.teams.listMemberHistory(memberScope);expect(historicalMembers.find(r=>r.id===author1.revision.id)?.config).toEqual(author1.revision.config);expect(historicalMembers.find(r=>r.id===author2.revision.id)?.config).toEqual(author2.revision.config);
 expect(f.count('bot_work_runs')).toBe(2);expect(f.count('bot_execution_attempts')).toBe(4);expect(f.count('agent_delegations')).toBe(4);expect(f.count('bot_review_receipts')).toBe(2);expect(f.count('bot_artifact_versions')).toBe(4);
 await f.runs.closeAll();await wait(()=>expect(f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()).toBe(0));
 const safety=exactSafety(f);expect(Object.values(safety).every(x=>x===0)).toBe(true);expect(f.store.tasksWithQueue()).toEqual([]);
 record(f,'A009-actual-local-versions',{first,second,upgradeFact,historicalTemplates,historicalMembers,counts:{workRuns:2,actualAttempts:4,delegations:4,independentReviews:2,physicalArtifacts:4},safety,providerCalls:0,osNative:0,actualApp:0,scope:'Actual controlled local Host/M14 and original immutable receipts. No physical native model or actual SDK Skill behavior claimed.'});
},90000);
