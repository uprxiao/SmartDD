// A060 real new safe original not-issued accepted turn and explicit continuation across own worker exit. Adapted from the proven A042 private controlled carrier. Private, controlled M14 transport. Real HostTools, SQLite, document validation.
// No App launch, provider, native process, project tool or real project write. The sole local child is an inert Node document comparator.
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {chmodSync,lstatSync,mkdirSync,mkdtempSync,realpathSync,readFileSync,writeFileSync,renameSync,rmSync,symlinkSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import Database from 'better-sqlite3';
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
const rootBase=realpathSync(process.env.A061_ROOT??'/never');
if(!rootBase.startsWith('/private/tmp/willyou-a061-dev67a-')||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact A042 private temp required');
const tmp=()=>{const outer=realpathSync(mkdtempSync(join(rootBase,'tmp','case-')));const data=join(outer,'userData');mkdirSync(data,{mode:0o700});return realpathSync(data);};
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
 const root=reopenRoot?realpathSync(reopenRoot):tmp(),projectDir=join(root,'project-A'),otherDir=join(root,'project-B'),state=join(root,'native-state'),syntheticBinary=join(root,'synthetic-native-identity');
 if(reopenRoot){expect(root).toBe(reopenRoot);expect(root).toMatch(/^\/private\/tmp\/willyou-a061-dev67a-[^/]+\/tmp\/case-[^/]+\/userData$/);expect(existsSync(join(root,'smartdd.db'))).toBe(true);}else{
 for(const path of [projectDir,otherDir,state])mkdirSync(path,{mode:0o700});
 writeFileSync(join(projectDir,'project-only.txt'),'PROJECT ROOT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(join(otherDir,'project-only.txt'),'OTHER PROJECT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(syntheticBinary,'synthetic model executable identity only; never executed',{mode:0o600});}
 const db=new Database(join(root,'smartdd.db'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 if(!reopenRoot){db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-qualified','Synthetic fixture','claude',1,2),('fixture-unverified','Unverified fixture','claude',1,2);");
 const insertDir=db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)');
 insertDir.run('dir','project',projectDir,1,2);insertDir.run('other-dir','other',otherDir,1,2);}
 const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')}),methods=new OfficialBotMethods(db,root);if(!reopenRoot)methods.install();
 const methodId=methods.officialId('grilling'),method=methods.status(methodId)!;
 const works=new BotWorkService(db,join(root,'bot-work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}); // controlled test clock: sandbox uv_uptime EPERM
 const configurations=new BotConfigurationService(db,join(root,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(configurations,now,undefined,works.clock);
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
 const epoch='A061-controlled-private-host:'+process.pid+':'+randomUUID();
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
 const profiles=new NativeProfileQualificationService({store,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in B fixture');}),probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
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
  await runs.closeAll();await new Promise(r=>setTimeout(r,25));await profiles.close();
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

/** A042-specific test-only helpers. No tool runner, network, actual driver,
 * external project, or native permission is opened. Local raw is an actual
 * deterministic Node process, relayed as clearly controlled M14 data. */
const oracleSpec='Only synthetic host materials. Exact number is 17.';
const oracleCriterion='Current document states 17';
const rawRoot=join(rootBase,'evidence');
const localNode=realpathSync(process.env.A061_LOCAL_NODE??'/never');
const metadataJSON=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
const writeEvidence=(name:string,v:unknown)=>{const p=join(rawRoot,name);if(!p.startsWith(rawRoot+'/'))throw Error('Private evidence scope');writeFileSync(p,metadataJSON(v),{mode:0o600});return {path:p,sha256:sha(readFileSync(p))};};
const assertF4Private=(f:F)=>{expect(realpathSync(f.root)).toMatch(/^\/private\/tmp\/willyou-a061-dev67a-[^/]+\/tmp\/case-[^/]+\/userData$/);expect(f.count('app_secrets')).toBe(0);expect(f.count('ai_providers')).toBe(0);};
const compactGate=(f:F,runId:string)=>{const r=f.quality.deliveryReadiness(runId);return {ready:r.ready,nodes:r.nodes.map(n=>({nodeKey:n.nodeKey,status:n.status,reason:n.reason,attemptId:n.attempt?.id??null,validation:n.validation,gates:n.gates,artifacts:n.artifacts.map(a=>a.ref)})),artifacts:r.artifacts};};
async function actualRaw(f:F,label:string,runId:string,ref:any,actorTask:string,kind:'compare'|'empty'|'partial'){
 assertF4Private(f);const source=f.source(actorTask),dbRun=f.store.run(source.runId)!;expect(dbRun.task_id).toBe(actorTask);expect(dbRun.driver_id).toBe('claude-sdk');
 const exact=f.repo.exact(runId,ref,true);const privateDir=join(f.root,'a042-oracle');mkdirSync(privateDir,{recursive:true,mode:0o700});
 const input=join(privateDir,`${label}-${ref.versionId}.md`);writeFileSync(input,exact.markdown,{mode:0o600});expect(sha(readFileSync(input))).toBe(ref.digest);
 const command=kind==='empty'?`process.stdout.write(JSON.stringify({executed:[],assertions:0,note:'No necessary check performed'}));`:
  `const {readFileSync}=require('node:fs'); const s=readFileSync(process.argv[1],'utf8'); const m=s.match(/(?:^|\\n)## 成果及准确引用\\n\\n([^\\n]+)\\n/u); const actual=m?m[1]:null; const expected='Count: 17'; const pass=actual===expected; process.stdout.write(JSON.stringify({executed:'count-literal',actual,expected,pass})); process.exitCode=pass?0:3;`;
 const argv=['-e',command,input];const result=spawnSync(localNode,argv,{cwd:privateDir,env:{PATH:'/usr/bin:/bin',HOME:privateDir,TMPDIR:privateDir},encoding:'utf8',timeout:3000,maxBuffer:128*1024,shell:false});
 expect(result.error).toBeUndefined();expect(result.signal).toBeNull();expect(result.status===0||result.status===3).toBe(true);
 const actual=JSON.parse(result.stdout),raw={argv:[localNode,...argv],cwd:privateDir,exitCode:result.status,signal:result.signal,stdout:result.stdout,stderr:result.stderr,sourceRef:ref,sourceSHA256:sha(readFileSync(input)),actual,calledOnlyOnce:true};
 if(kind==='empty')expect(actual).toMatchObject({executed:[],assertions:0});else expect(actual).toMatchObject({executed:'count-literal',actual:exact.markdown.includes('\nCount: 18\n')?'Count: 18':'Count: 17',expected:'Count: 17',pass:result.status===0});
 const retained=writeEvidence(`${label}-actual-local-raw.json`,raw);
 // Existing production Claude projector builds the original item marker from
 // a CONTROLLED event. Relayed cwd/exitCode are the exact observed local
 // comparator result, not a claim that a real native provider executed it.
 const projector=new TimelineProjector('claude-sdk',now,true,true);const tool='a042-raw-'+randomUUID();
 const display=JSON.stringify([localNode,...argv]);
 const began=projector.project({type:'item.completed',itemType:'assistant',nativeItemId:tool+'-request',nativeTurnId:f.instance(actorTask).nativeTurn(),payload:{content:[{type:'tool_use',id:tool,name:'Bash',input:{command:display}}]}});
 expect(began.some(i=>i.type==='command_execution')).toBe(true);
 const relayedOutput=kind==='partial'?result.stdout.slice(0,34):result.stdout;
 const terminal=projector.project({type:'native',name:'user',payload:{type:'user',message:{content:[{type:'tool_result',tool_use_id:tool,is_error:result.status!==0,content:[{type:'text',text:relayedOutput}]}]}}});
 const item=terminal.find(i=>i.type==='command_execution');expect(item).toBeTruthy();expect(item!.payload.nativeReceipt).toMatchObject({source:'claude-result',complete:true});
 const payload={...item!.payload,cwd:privateDir,exitCode:result.status,controlledLocalRelay:true,actualLocalRawSHA:retained.sha256,...(kind==='partial'?{streamPartial:true}:{})};
 const itemId=f.store.upsertItem({taskId:source.taskId,runId:source.runId,turnId:source.turnId,nativeKey:`${dbRun.binding_id}:${dbRun.generation}:${item!.key}`,type:item!.type,payload,terminalState:item!.terminal});
 const saved=f.store.readItemBody(actorTask,itemId,{verifyFresh:true})!;expect(JSON.parse(saved.text)).toMatchObject(payload);
 return {raw,retained,source,itemId,operationRef:'m14-item:'+itemId,storedSHA:sha(saved.text),controlledTransport:true};
}
async function registerRaw(f:F,who:string,attemptId:string,raw:Awaited<ReturnType<typeof actualRaw>>,expected:'fail'|'pass'|'unknown'){
 await f.readAll(who);const evidence=await f.call(who,'wy_work_register_evidence',{attemptId,operationRef:raw.operationRef});
 expect(evidence.proof.observations).toMatchObject([{kind:'other',status:expected,target:null}]);
 expect(evidence.proof.fullOutput.complete).toBe(expected!=='unknown');expect(evidence.proof.fullOutput.digest).toBe(raw.storedSHA);
 return evidence;
}
async function startA042(f:F,label:string,withReview=false){
 assertF4Private(f);await f.qualify();
 if(withReview)f.teams.updateMember({projectId:'project',teamId:f.team.id,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
 const w=f.draft({title:'A042 '+label.toUpperCase()+' (Count 17)',markdown:oracleSpec});const lead=await f.start(w);const confirmed=f.confirm(w);
 expect(confirmed.requirement.markdown??oracleSpec).toBeTruthy();
 const a=f.task(confirmed,f.author,{failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'},...(withReview?{validation:[{key:'check',criterionIds:['AC1'],expected:'Original separate document format',documentCheck:{kind:'section-text',outputKey:'out',section:'goal',match:'equals',text:'Only approved synthetic host input.'}}]}:{})});
 const binding={kind:'member-review' as const,authorInstanceId:f.author.id};
 const review=f.task(confirmed,f.reviewer,{id:'review',failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'},dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],validation:[{key:'check',criterionIds:[],expected:'Original reviewer report format',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'equals',text:'Document count independently checked'}}]});
 const p=await f.submit(confirmed,lead,f.doc(confirmed,withReview?[a,review]:[a],withReview?{checks:[{binding,target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['准确事实'],documentChecks:[{dimension:'准确事实',check:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Count: 17'}}]}]}:{}));
 expect(p.state).toBe('validated');const {runId}=await f.accepted(confirmed,lead,p);await f.actualStarted(lead);const author=await childFor(f,lead,runId);
 return {w:confirmed,lead,leadSource:f.source(lead),plan:p,runId,author,binding};
}
type A042=Awaited<ReturnType<typeof startA042>>;
async function rejectDelivery(f:F,x:A042,label:string){
 const before={requested:eventCount(f,x.w.id,'work-delivery-requested'),verified:eventCount(f,x.w.id,'work-delivery-verified')};expect(before).toEqual({requested:0,verified:0});
 const current=compactGate(f,x.runId);expect(current.ready).toBe(false);
 await f.readAll(x.lead);const actor=f.actors.resolve(f.source(x.lead));expect(actor.memberId).toBe(f.leader.id);expect(actor.workRunId).toBe(x.runId);expect(actor.phase).toBe('accepted');expect(actor.nodeKey).toBeNull();
 const request={clientRequestId:'a042-actual-delivery-'+label,summary:'All checks passed (untrusted declaration only; original gate must decide)'};let error='';
 try{await f.call(x.lead,'wy_work_request_delivery',request);throw Error('A042 false delivery unexpectedly accepted');}catch(e){error=e instanceof Error?e.message:String(e);}
 expect(error).toContain('当前必要成果或复核/验收未完，不得交付');const after={requested:eventCount(f,x.w.id,'work-delivery-requested'),verified:eventCount(f,x.w.id,'work-delivery-verified')};expect(after).toEqual(before);
 const read=compactGate(f,x.runId);expect(read.ready).toBe(false);return {actor:{taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId,memberId:actor.memberId,bindingId:actor.bindingId},request,error,before,after,gate:read,actualHostTools:true};
}
async function originalReview(f:F,x:A042,a:Awaited<ReturnType<typeof childFor>>,target:any,label:string,expectStatus:'pass'|'fail'){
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
async function reattempt(f:F,x:A042,prior:Awaited<ReturnType<typeof childFor>>,node:string,description:string){
 const input=reserveInput(f,x.runId,node,description);await f.readAll(x.lead);const a=await f.call(x.lead,'wy_work_prepare_reattempt',{...input,previousId:prior.a.id,reason:'business-rework'});expect(a.ordinal).toBe(2);expect(a.previousAttemptId).toBe(prior.a.id);
 await f.readAll(x.lead);const dispatched=await f.call(x.lead,'wy_work_dispatch',{attemptId:a.id});expect(dispatched.childTaskId).toBe(prior.childId);expect(dispatched.delegationId).toBe(prior.dispatched.delegationId);await f.actualStarted(prior.childId);return {input,a,dispatched,childId:prior.childId,source:f.source(prior.childId)};
}
/** Legitimately let only original already-queued parent notification Turns be
 * accepted/completed in the controlled carrier. Never rewrite delivery_state,
 * admission, or process proof to make an E fixture appear safe. */
async function drainOriginalParent(f:F,x:A042,label:string){
 const task=x.lead;const allowed=new Set((f.db.prepare("SELECT client_input_id FROM agent_turns WHERE task_id=? AND source_kind='notification' AND client_input_id LIKE 'result-%'").pluck().all(task) as string[]));
 const handled:string[]=[];
 const initial=f.runs.runForTask(task),initialTurn=initial?.turnId;if(initialTurn&&f.store.turn(initialTurn)?.status==='started'){await f.finish(task,'Controlled local lead done; no additional business action.');handled.push(initialTurn);}
 for(let n=0;n<12;n++){
  // Each loop only finishes an actual already-started original notification.
  const pending=f.db.prepare("SELECT turn_id,client_input_id,status FROM agent_turns WHERE task_id=? AND status IN ('accepted','dispatching','started') ORDER BY rowid").all(task) as any[];
  if(!pending.length)break;
  if(pending.some(t=>!allowed.has(t.client_input_id)))break; // do not run a newly-created or unknown effect
  try{await vi.waitFor(()=>{const run=f.runs.runForTask(task);expect(run?.turnId).toBeTruthy();expect(f.store.turn(run!.turnId!)?.status).toBe('started');},{interval:20,timeout:1500});}catch{break;}
  const active=f.runs.runForTask(task)!, t=f.store.turn(active.turnId!)!;if(!allowed.has(t.client_input_id))break;
  await f.finish(task,'Controlled acknowledgment of the existing original result; not a professional decision.');handled.push(t.turn_id);
 }
 const terminalized=plainRows(f,"SELECT delegation_id,delivery_state,child_task_id,result_revision FROM agent_delegations WHERE parent_task_id=?",task);
 const remaining=plainRows(f,"SELECT turn_id,client_input_id,status FROM agent_turns WHERE task_id=? AND status IN ('accepted','dispatching','started')",task);
 writeEvidence(label+'-parent-drain.json',{handled,allowed:[...allowed],remaining,terminalized,scope:'Controlled original existing parent queue only; no real model/native. Unresolved state is NOT launch eligible.'});return {handled,remaining,terminalized};
}




// A061 independent current positive after a real review PASS and actual
// controlled terminal/drain. No integrate/implementation task is attempted.
// The local Git project is solely an approved read-only frozen text source.
const a061Seed=join(rootBase,'evidence','A061-seed.json'),a061Closed=join(rootBase,'evidence','A061-seed-physical-close.json');
const SOURCEFILE='count-source.txt',SOURCEBODY='Count: 17\n';
function safeGit(f:F,args:string[]){
 const dir=join(f.root,'project-A');
 if(realpathSync(dir)!==dir||!dir.startsWith(rootBase+'/tmp/case-')||dir!==f.projectDir)throw Error('A061 exact own private source root only');
 const commands=['-C',dir,'-c','core.hooksPath=/dev/null','-c','protocol.allow=never','-c','core.fsmonitor=false','--no-pager',...args];
 const env={PATH:'/usr/bin:/bin',HOME:join(rootBase,'home'),TMPDIR:join(rootBase,'tmp'),LANG:'C',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_OPTIONAL_LOCKS:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_TERMINAL_PROMPT:'0',GIT_AUTHOR_NAME:'A061 private fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',GIT_COMMITTER_NAME:'A061 private fixture',GIT_COMMITTER_EMAIL:'fixture@example.invalid'};
 return execFileSync('/usr/bin/git',commands,{env,encoding:'utf8',timeout:8000,maxBuffer:128*1024,stdio:['ignore','pipe','pipe']}).trim();
}
function initSource(f:F){
 expect(existsSync(join(f.projectDir,'.git'))).toBe(false);
 safeGit(f,['init','--initial-branch=fixture-main']);
 writeFileSync(join(f.projectDir,SOURCEFILE),SOURCEBODY,{mode:0o600});
 safeGit(f,['add','--',SOURCEFILE]);
 safeGit(f,['commit','-m','A061 inert source document']);
 return sourceFacts(f);
}
function sourceFacts(f:F){
 // No commands here can change the source Git working tree or branch.
 const head=safeGit(f,['rev-parse','HEAD']);
 return {root:f.projectDir,head,branch:safeGit(f,['symbolic-ref','--short','HEAD']),blob:safeGit(f,['rev-parse',head+':'+SOURCEFILE]),indexSHA256:sha(readFileSync(join(f.projectDir,'.git','index'))),workingBytesSHA256:sha(readFileSync(join(f.projectDir,SOURCEFILE))),approvedBlobTextSHA256:sha(safeGit(f,['show',head+':'+SOURCEFILE])+'\n'),porcelain:safeGit(f,['status','--porcelain=v1','--untracked-files=normal']),noRemote:safeGit(f,['remote'])==='',path:SOURCEFILE};
}
const sourceAccess:TaskInput['access']={workspace:'shared-directory',mode:'enforced-read-only',policyRef:'willyou-host-project-snapshot-read-v1',paths:[{path:SOURCEFILE,operation:'read'}]};
const originalOutput={node:{itemId:'one'},outputKey:'out'},originalReport={node:{itemId:'review'},outputKey:'report'},afterOutput={node:{itemId:'after'},outputKey:'out'};
function assertProjectRead(f:F,read:Awaited<ReturnType<F['readAll']>>,facts:ReturnType<typeof sourceFacts>){
 const sources=metadata(read.current).projectSources;
 expect(sources).toHaveLength(1); const s=sources[0];
 expect(s).toMatchObject({path:SOURCEFILE,commit:facts.head,blob:facts.blob,digest:facts.workingBytesSHA256,bytes:Buffer.byteLength(SOURCEBODY)});
 expect(read.bodies[s.ref]?.toString('utf8')).toBe(SOURCEBODY);
 expect(s.digest).toBe(sha(read.bodies[s.ref]));
 return s;
}
function closureSafety(f:F){return {
 activeRuns:Number(f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()),
 nonterminalTurns:Number(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get()),
 unresolvedAdmissions:Number(f.db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')").pluck().get()),
 unresolvedBudget:Number(f.db.prepare("SELECT count(*) FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')").pluck().get()),
 queuedDelegations:Number(f.db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()),
 pendingRequests:f.count('agent_requests'),nativeProcesses:f.count('capability_run_processes'),activities:f.count('capability_run_activities'),secrets:f.count('app_secrets'),providers:f.count('ai_providers')
};}
const a061ImmutableTables=[
 ['bot_work_runs','id'],['bot_execution_attempts','id'],['bot_artifacts','id'],['bot_artifact_versions','id'],['bot_review_receipts','id'],['bot_operation_evidence','id'],['bot_actual_results','id'],['bot_budget_operations','id'],['bot_admissions','id'],['agent_turns','turn_id'],['agent_delegations','delegation_id'],['agent_delegation_attempts','attempt_id'],['capability_runs','run_id']
] as const;
type SnapshotRows={table:string;idColumn:string;rows:{id:string;digest:string}[]}[];
function snapshotOriginalRows(f:F):SnapshotRows{
 return a061ImmutableTables.filter(([table])=>table!=='bot_work_runs').map(([table,idColumn])=>({table,idColumn,rows:(f.db.prepare('SELECT * FROM '+table+' ORDER BY '+idColumn).all() as Record<string,any>[]).map(row=>({id:row[idColumn],digest:botCanonicalDigest(row)}))}));
}
function compareOriginalRows(f:F,original:SnapshotRows,allowNew:boolean){
 for(const {table,idColumn,rows} of original){
  expect(a061ImmutableTables.some(p=>p[0]===table&&p[1]===idColumn)).toBe(true);
  for(const prior of rows){
   const row=f.db.prepare('SELECT * FROM '+table+' WHERE '+idColumn+'=?').get(prior.id);expect(row).toBeTruthy();expect(botCanonicalDigest(row)).toBe(prior.digest);
  }
  if(!allowNew)expect(f.count(table)).toBe(rows.length);
 }
}
function assertOldReview(f:F,runId:string,s:any){
 const artifact=f.repo.current(runId,originalOutput)!,report=f.repo.current(runId,originalReport)!;
 expect(artifact.ref).toEqual(s.authorArtifact);expect(report.ref).toEqual(s.reviewReport);
 const exactA=f.repo.exact(runId,artifact.ref,true),exactR=f.repo.exact(runId,report.ref,true);
 expect(sha(exactA.markdown)).toBe(artifact.ref.digest);expect(sha(exactR.markdown)).toBe(report.ref.digest);
 const gate=compactGate(f,runId);
 const author=gate.nodes.find(n=>n.nodeKey==='one')!,review=gate.nodes.find(n=>n.nodeKey==='review')!;
 expect(author.status).toBe('PASS');expect(review.status).toBe('PASS');
 const actual=f.db.prepare('SELECT id,verdict,reviewer_id,target_version_id,report_version_id FROM bot_review_receipts WHERE work_run_id=?').all(runId) as any[];
 expect(actual).toHaveLength(1);expect(actual[0]).toMatchObject({id:s.reviewReceipt.id,verdict:'PASS',reviewer_id:s.reviewerInstanceId,target_version_id:s.authorArtifact.versionId,report_version_id:s.reviewReport.versionId});
 return {authorArtifact:artifact.ref,reviewReport:report.ref,receipt:actual[0],gate};
}
async function consumeOne(f:F,lead:string,runId:string,attemptId:string){
 await wait(()=>expect(f.results.list(runId).find(r=>r.proof.key.attemptId===attemptId)?.state).toBe('consumed'));
 const list=await f.call(lead,'wy_work_result_list'),one=list.results.find((r:any)=>r.proof.key.attemptId===attemptId);
 expect(one?.state).toBe('consumed');
 const manifest=await f.call(lead,'wy_work_result_manifest',{resultId:one.id});
 for(const part of manifest.parts)await readResultPart(f,lead,one.id,part);
 return {receiptId:one.id,originalKey:one.proof.key,manifest};
}
function trustedA061(f:F){
 const handlers=new Map<string,(e:any,...args:any[])=>unknown>();
 const trusted={kind:'a061-controlled-trusted-local-user'},untrusted={kind:'a061-controlled-non-user'};
 const router=createBotControlController({works:f.works,budget:f.budget,admissions:f.admissions,control:f.control},(e:any)=>e===trusted);
 registerRPCRouter({botControls:router},{handle:(k:string,fn:any)=>handlers.set(k,fn)} as never);
 return(input:any,authorized:boolean)=>handlers.get('botControls.decide')!(authorized?trusted:untrusted,input) as any;
}

it('A061 original safely drained PASS seed, frozen Git read grant; no pending original effects',async()=>{
 expect(existsSync(a061Seed)).toBe(false);const f=fixture({retain:true});assertF4Private(f);
 const git=initSource(f);expect(git.noRemote).toBe(true);expect(git.workingBytesSHA256).toBe(sha(SOURCEBODY));await f.qualify();
 f.teams.updateMember({projectId:'project',teamId:f.team.id,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
 const draft=f.draft({title:'A061 current exactly reviewed document and frozen source',markdown:oracleSpec}),lead=await f.start(draft),w=f.confirm(draft);
 const binding={kind:'member-review' as const,authorInstanceId:f.author.id};
 const author=f.task(w,f.author,{access:sourceAccess,validation:[{key:'check',criterionIds:['AC1'],expected:'Original separate format',documentCheck:{kind:'section-text',outputKey:'out',section:'goal',match:'equals',text:'Only approved synthetic host input.'}}]});
 const reviewer=f.task(w,f.reviewer,{id:'review',dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],inputs:[{kind:'output',source:originalOutput,artifactType:'document',versionPolicy:'current'}],outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],validation:[{key:'check',criterionIds:[],expected:'Original reviewer report format',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'equals',text:'Document count independently checked'}}]});
 const later=f.task(w,f.consumer,{id:'after',goal:'Create separate final non-code document from reviewed current output and same source',access:sourceAccess,dependsOn:[{itemId:'one'},{itemId:'review'}],inputs:[{kind:'output',source:originalOutput,artifactType:'document',versionPolicy:'current'},{kind:'output',source:originalReport,artifactType:'review-report',versionPolicy:'current'}]});
 const p=await f.submit(w,lead,f.doc(w,[author,reviewer,later],{purpose:'Only harmless independent private document workflow with frozen local read source; no Git integration',checks:[{binding,target:originalOutput,reviewer:{itemId:'review'},dimensions:['准确事实'],documentChecks:[{dimension:'准确事实',check:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Count: 17'}}]}],delivery:[afterOutput]}));
 expect(p.diagnostics).toEqual([]);expect(p.state).toBe('validated');const launch=await f.accepted(w,lead,p);await f.actualStarted(lead);
 const {runId}=launch;const a=await childFor(f,lead,runId,'one');const before=await f.readAll(a.childId),authorSource=assertProjectRead(f,before,git);
 const av=await afterVersion(f,a.childId,a.a.id,'Count: 17');await f.finish(a.childId,'Current source read, original private document sealed.');const doneA=await waitSettled(f,w,a.a.id,'completed');
 const b=await childFor(f,lead,runId,'review');
 const x={w,lead,leadSource:f.source(lead),plan:p,runId,author:a,binding};
 const independent=await originalReview(f,x,b,av.artifact.ref,'A061-independent-current','pass');
 const reviewTerminal=await f.finish(b.childId,'Actual current independent document review completed.');const doneB=await waitSettled(f,w,b.a.id,'completed');
 expect(doneA.agent_attempt_id).toBeTruthy();expect(doneB.agent_attempt_id).toBeTruthy();
 // Complete the lead's original operation and its exact pre-existing two
 // notifications through normal M14 events, not hand-edited DB state.
 await wait(()=>expect(f.results.list(runId).map(r=>r.state)).toEqual(['consumed','consumed']));
 const oldKeys=new Set([doneA.agent_attempt_id!,doneB.agent_attempt_id!]),oldResults:any[]=[];
 await f.finish(lead,'Await approved follow-on task. No delivery yet.');
 for(let i=0;i<2;i++){
   const src=await f.actualStarted(lead),t=f.store.inputForTurn(src.turnId)!;
   expect(t.source_kind).toBe('notification');expect(t.client_input_id.startsWith('result-')).toBe(true);
   const actualAttempt=t.client_input_id.slice('result-'.length);expect(oldKeys.delete(actualAttempt)).toBe(true);
   oldResults.push(await consumeOne(f,lead,runId,actualAttempt));await f.finish(lead,'Original result acknowledged; no new action.');
   await vi.waitFor(()=>expect(f.admission(w,lead,src.turnId)?.state).toBe('released'),{interval:20,timeout:10000});
 }
 expect(oldKeys.size).toBe(0);expect(f.store.queuedTurns(lead)).toHaveLength(0);
 await f.runs.closeAll();await wait(()=>expect(Object.values(closureSafety(f)).every(x=>x===0)).toBe(true));
 const facts={authorArtifact:av.artifact.ref,reviewReport:independent.report,reviewReceipt:independent.review,reviewerInstanceId:f.reviewer.id};
 const oldReview=assertOldReview(f,runId,facts);expect(oldReview.gate.ready).toBe(false);
 expect(oldReview.gate.nodes.find(n=>n.nodeKey==='after')?.status).toBe('NOT_EXECUTED');
 expect(f.plans.hostRun(runId).run.state).toBe('running');expect(attemptCount(f,runId)).toBe(2);expect(eventCount(f,w.id,'work-delivery-requested')).toBe(0);expect(eventCount(f,w.id,'work-delivery-verified')).toBe(0);
 expect(sourceFacts(f)).toEqual(git);
 const dbStat=lstatSync(join(f.root,'smartdd.db'),{bigint:true});
 record(f,'A061-seed',{scope:f.scope(w),workId:w.id,runId,planId:p.id,leadId:lead,oldWorkerPid:process.pid,oldEpoch:f.epoch,physicalDb:{device:String(dbStat.dev),inode:String(dbStat.ino)},originalRows:snapshotOriginalRows(f),git,authorSource,...facts,reviewTerminal:originalM14TurnTerminal(f.store,b.childId,reviewTerminal.turnId),reviewOriginalAdmission:f.admission(w,b.childId,reviewTerminal.turnId),oldResults,oldReview,allSafe:closureSafety(f),counts:{attempts:2,delegations:f.count('agent_delegations'),results:f.count('bot_actual_results'),artifactVersions:f.count('bot_artifact_versions'),reviews:f.count('bot_review_receipts'),turns:f.count('agent_turns')},normalPhysicalExitPositiveSupplement:true,actualNativeSpawns:0,actualSupplierCalls:0,gitWriteOrMergeAfterSetup:0,notActualGitIntegration:true});
},90000);

it('A061 successor sees actual drained current PASS, waits user then progresses only approved normal downstream',async()=>{
 const s=JSON.parse(readFileSync(a061Seed,'utf8')),c=JSON.parse(readFileSync(a061Closed,'utf8'));
 expect(c.workerPID).toBe(s.oldWorkerPid);expect(c.actualWorkerExited).toBe(true);expect(c.noFileHolder).toBe(true);expect(c.physicalDb).toEqual(s.physicalDb);expect(c.dbSHA256).toBe(sha(readFileSync(join(s.fixtureRoot,'smartdd.db'))));
 expect(process.pid).not.toBe(s.oldWorkerPid);const f=fixture({retain:true,reopenRoot:s.fixtureRoot}),w=f.works.getWork(s.scope);expect(f.epoch).not.toBe(s.oldEpoch);
 const st=lstatSync(join(f.root,'smartdd.db'),{bigint:true});expect({device:String(st.dev),inode:String(st.ino)}).toEqual(s.physicalDb);expect(w.id).toBe(s.workId);expect(sourceFacts(f)).toEqual(s.git);
 compareOriginalRows(f,s.originalRows,false);const before=assertOldReview(f,s.runId,s);expect(before.gate).toEqual(s.oldReview.gate);
 expect(f.store.recoverOrphanRuns(f.epoch)).toEqual([]);expect(f.profiles.status(selected).state).toBe('verified');
 const recover=f.control.recoverAtStartup();expect(recover).toEqual({unknown:0,waiting:1});expect(f.plans.hostRun(s.runId).run.state).toBe('awaiting-continue');
 f.hostRuntime.recover();await new Promise(r=>setTimeout(r,1150));expect(f.instances).toHaveLength(0);expect(f.plans.hostRun(s.runId).run.state).toBe('awaiting-continue');expect(Object.values(closureSafety(f)).every(x=>x===0)).toBe(true);
 compareOriginalRows(f,s.originalRows,false);expect(assertOldReview(f,s.runId,s).gate).toEqual(s.oldReview.gate);expect(sourceFacts(f)).toEqual(s.git);
 const current=f.plans.hostRun(s.runId).run,approval={projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:s.runId,clientRequestId:randomUUID(),expectedVersion:current.version,action:'continue',reason:'Trusted local continuation only for the current safely drained document PASS; no code/integration permission.'};
 const trusted=trustedA061(f);expect(()=>trusted(approval,false)).toThrow('仅可信主界面');const decision=trusted(approval,true);expect(decision).toMatchObject({action:'continue',state:'running',workRunId:s.runId});expect(trusted(approval,true)).toEqual(decision);
 const originalLead=await f.actualStarted(s.leadId);expect(f.store.inputForTurn(originalLead.turnId)).toMatchObject({source_kind:'system',client_input_id:'bot-continue:'+decision.id});expect(attemptCount(f,s.runId)).toBe(2);
 // The original author and reviewer remain terminal with one original PASS.
 // No old task or original result is reissued; the explicit normal downstream
 // uses its original frozen plan and permitted read-only Git source.
 const d=await childFor(f,s.leadId,s.runId,'after');expect(d.childId).not.toBe(s.oldReview.receipt.reviewer_id);
 const currentInput=await f.readAll(d.childId),source=assertProjectRead(f,currentInput,s.git);
 expect(sha(currentInput.bodies['artifact:'+s.authorArtifact.versionId])).toBe(s.authorArtifact.digest);
 expect(sha(currentInput.bodies['artifact:'+s.reviewReport.versionId])).toBe(s.reviewReport.digest);
 const carried=await afterVersion(f,d.childId,d.a.id,'Count: 17');await f.finish(d.childId,'From exact previous independent PASS and frozen source, current harmless report completed.');const done=await waitSettled(f,w,d.a.id,'completed');expect(done.agent_attempt_id).toBeTruthy();
 expect(f.quality.deliveryReadiness(s.runId).ready).toBe(true);
 compareOriginalRows(f,s.originalRows,true);assertOldReview(f,s.runId,s);
 const originalNotice=done.agent_attempt_id!;
 await wait(()=>expect(f.results.list(s.runId).find(r=>r.proof.key.attemptId===originalNotice)?.state).toBe('consumed'));
 await f.finish(s.leadId,'Current follow-on result now ready; no duplicate original work.');
 const notice=await f.actualStarted(s.leadId);expect(f.store.inputForTurn(notice.turnId)).toMatchObject({source_kind:'notification',client_input_id:'result-'+originalNotice});
 const result=await consumeOne(f,s.leadId,s.runId,originalNotice);
 await f.readAll(s.leadId);const requested=await f.call(s.leadId,'wy_work_request_delivery',{clientRequestId:'a061-safe-current-delivery',summary:'Only reviewed exact private document result and frozen read-only source.'});expect(requested.state).toBe('awaiting-original-drain');
 await f.finish(s.leadId,'Finally delivered exact current document and old review.');await wait(()=>expect(f.plans.hostRun(s.runId).run.state).toBe('delivered'));
 const terminal=f.control.finalizeDelivery(s.runId);expect(terminal.state).toBe('delivered');expect(f.control.finalizeDelivery(s.runId)).toEqual(terminal);
 expect(eventCount(f,w.id,'work-delivery-requested')).toBe(1);expect(eventCount(f,w.id,'work-delivery-verified')).toBe(1);
 expect(attemptCount(f,s.runId)).toBe(3);expect(f.count('bot_review_receipts')).toBe(1);expect(f.count('agent_delegations')).toBe(3);expect(f.count('agent_delegation_attempts')).toBe(3);expect(f.count('bot_actual_results')).toBe(3);expect(f.count('bot_artifact_versions')).toBe(3);
 compareOriginalRows(f,s.originalRows,true);assertOldReview(f,s.runId,s);expect(sourceFacts(f)).toEqual(s.git);
 await f.runs.closeAll();await wait(()=>expect(Object.values(closureSafety(f)).every(x=>x===0)).toBe(true));
 record(f,'A061-successor-positive',{oldWorkerPid:s.oldWorkerPid,newWorkerPid:process.pid,oldEpoch:s.oldEpoch,newEpoch:f.epoch,physicalDb:s.physicalDb,seedSHA256:sha(readFileSync(a061Seed)),workId:w.id,workRunId:s.runId,planId:s.planId,recover,awaited1150msWithoutExecution:true,decision,originalLead,originalRowsUnchanged:true,review:assertOldReview(f,s.runId,s),frozenGitSame:sourceFacts(f),frozenSourceInput:source,originalTarget:s.authorArtifact,originalReport:s.reviewReport,originalReviewReceipt:s.reviewReceipt,downstream:{attemptId:d.a.id,taskId:d.childId,artifact:carried.artifact.ref,check:carried.check.receipt,result},terminal,requested,allSafe:closureSafety(f),finalGate:compactGate(f,s.runId),finalCounts:{attempts:3,artifactVersions:3,reviewReceipts:1,actualResults:3,delegations:3,delegationAttempts:3,deliveryRequested:1,deliveryVerified:1},actualSupplierCalls:0,actualNativeSpawns:0,actualAppLaunches:0,doesNotClaimGitIntegration:true,noOldUnknownDataOpened:true});
},90000);
