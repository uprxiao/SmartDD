// A036 current private controlled safe transient retry only. Adapted from the proven A042 private controlled carrier. Private, controlled M14 transport. Real HostTools, SQLite, document validation.
// No App launch, provider, native process, project tool or real project write. The sole local child is an inert Node document comparator.
import {spawnSync} from 'node:child_process';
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
const rootBase=realpathSync(process.env.A036_ROOT??'/never');
if(!rootBase.startsWith('/private/tmp/willyou-a036-dev49-')||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact A042 private temp required');
const tmp=()=>{const outer=realpathSync(mkdtempSync(join(rootBase,'tmp','case-')));const data=join(outer,'userData');mkdirSync(data,{mode:0o700});return realpathSync(data);};
const wait=async(fn:()=>unknown)=>vi.waitFor(fn,{interval:20,timeout:15000});

// Strictly controlled adapter events; this object never spawns an executable
// or talks to a model. The actual M14 Host consumes these normal event shapes.
let nextSyntheticPid=400000;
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
function fixture({leadMethod=false,childMethod=false,unverifiedLead=false,unverifiedChild=false,trustNativeRead=true,retain=false,openFaults=[]}:{leadMethod?:boolean;childMethod?:boolean;unverifiedLead?:boolean;unverifiedChild?:boolean;trustNativeRead?:boolean;retain?:boolean;openFaults?:Array<'TIMEOUT'|'EXITED'|'REJECTED'|null>}={}){
 const root=tmp(),projectDir=join(root,'project-A'),otherDir=join(root,'project-B'),state=join(root,'native-state'),syntheticBinary=join(root,'synthetic-native-identity');
 for(const path of [projectDir,otherDir,state])mkdirSync(path,{mode:0o700});
 writeFileSync(join(projectDir,'project-only.txt'),'PROJECT ROOT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(join(otherDir,'project-only.txt'),'OTHER PROJECT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(syntheticBinary,'synthetic model executable identity only; never executed',{mode:0o600});
 const db=new Database(join(root,'smartdd.db'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-qualified','Synthetic fixture','claude',1,2),('fixture-unverified','Unverified fixture','claude',1,2);");
 const insertDir=db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)');
 insertDir.run('dir','project',projectDir,1,2);insertDir.run('other-dir','other',otherDir,1,2);
 const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')}),methods=new OfficialBotMethods(db,root);methods.install();
 const methodId=methods.officialId('grilling'),method=methods.status(methodId)!;
 const works=new BotWorkService(db,join(root,'bot-work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}); // controlled test clock: sandbox uv_uptime EPERM
 const configurations=new BotConfigurationService(db,join(root,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(configurations,now,undefined,works.clock);
 const configuration:BotConfigInput={name:'Synthetic document member',description:'Controlled local fixture only',avatar:{kind:'initials',color:'#cccccc'},
  workTypeIds:[],roleKeys:['lead'],model:selected,skills:[],soul:'Only exact current materials',scope:'Only host-only private documents',sop:'Check evidence; never use raw project tools'};
 const templates=['lead','author','reviewer','consumer'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],
  model:roleKey==='lead'&&unverifiedLead||roleKey==='author'&&unverifiedChild?noQualification:selected,skills:(roleKey==='lead'&&leadMethod||roleKey==='author'&&childMethod)?[{kind:'catalog',capabilityId:methodId}]:[]}}));
 const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const team=teams.createTeam({projectId:'project',name:'Synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const otherTeam=teams.createTeam({projectId:'other',name:'Other isolated team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const member=(role:string)=>team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
 const leader=member('lead'),author=member('author'),reviewer=member('reviewer'),consumer=member('consumer');
 const launchFaults=[...openFaults];let carrierNotice:null|((notice:{clientInputId:string;nativeTurnId:string;cwd:string;pid:number})=>void)=null;const openObservations:{cwd:string;fault:string|null}[]=[];
 const instances:ControlledClaude[]=[],driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>{const instance=new ControlledClaude();instances.push(instance);
  const originalOpen=instance.open.bind(instance);
  instance.open=async options=>{
   const isChild=options.cwd.startsWith(join(root,'bot-private-attempts')+'/'),fault=isChild?launchFaults.shift():undefined;
   openObservations.push({cwd:options.cwd,fault:fault??null});
   if(fault)throw new DriverError(fault,'Controlled benign pre-open failure before process observation');
   return originalOpen(options);
  };const actualStart=instance.startTurn.bind(instance);instance.startTurn=async input=>{const receipt=await actualStart(input);carrierNotice?.({clientInputId:input.clientInputId,nativeTurnId:receipt.nativeTurnId,cwd:instance.options!.cwd,pid:instance.pid});return receipt;};return instance;}};
 const epoch='A042-controlled-private-host';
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
  readOnlyTask:id=>native.isPrivateTask(id),contextForLaunch:(id,exe,observation)=>runtime.contextForLaunch(id,exe,observation),
  conflictsWithIdentity:(id,identity)=>admissions.conflictsWithIdentity(id,identity),beforeNativeIssue:(id,turn,run,choice)=>{if(!runtime.verifyIssue(id,run))throw Error('original effective host-only scope not verified');return admissions.beforeNativeIssue(id,turn,run,choice);}};
 tasks.attachManagedWork(boundary);delegations.attachManagedWork(boundary);
 cleanups.push(async()=>{
  businessBusy.clear();
  for(const instance of instances)if(instance.delayedExit){instance.delayedExit=false;instance.exit();}
  await hostRuntime.close();await delegations.close();
  // Preserve every original unresolved receipt. No cleanup may cancel or
  // rewrite an actual accepted/unknown queue or claim it safely resumable.
  const queueBeforeClose=store.tasksWithQueue().flatMap(id=>store.queuedTurns(id).map(q=>({taskId:id,turnId:q.turn_id,clientInputId:q.client_input_id})));
  for(const instance of instances){instance.delayedExit=false;}
  await runs.closeAll();await new Promise(r=>setTimeout(r,25));await profiles.close();
  const finalCounts={activeRuns:Number(db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()),openTurns:Number(db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started')").pluck().get()),queuedDelegations:Number(db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()),unresolvedAdmissions:Number(db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')").pluck().get()),secrets:Number(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()),providers:Number(db.prepare('SELECT count(*) FROM ai_providers').pluck().get())};
  const fixtureAudit={admissions:db.prepare("SELECT id,state,task_id,turn_id,run_id FROM bot_admissions ORDER BY sequence").all(),delegations:db.prepare('SELECT delegation_id,child_task_id,parent_task_id,delivery_state,result_revision FROM agent_delegations').all(),runs:db.prepare('SELECT run_id,task_id,state,ended_at FROM capability_runs').all(),turns:db.prepare('SELECT task_id,turn_id,client_input_id,status FROM agent_turns').all()};
  db.close();
  if(retain){
   const cleanupRecord={scope:'synthetic private fixture only',root,workerPid:process.pid,driverInstances:instances.length,controlledTurnCount:instances.reduce((s,i)=>s+i.turns.length,0),databaseClosed:!db.open,walExists:existsSync(join(root,'smartdd.db-wal')),shmExists:existsSync(join(root,'smartdd.db-shm')),openObservations,osNativeSpawnCount:0,actualAppLaunchCount:0,providerCalls:0,queueBeforeClose,explicitQueueCancellationCount:0,finalCounts,fixtureAudit};
   writeFileSync(join(root,'cleanup-receipt.json'),JSON.stringify(cleanupRecord,null,2)+'\n');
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
 return {root,projectDir,otherDir,state,db,store,methods,method,methodId,works,teams,team,otherTeam,leader,author,reviewer,consumer,runs,tasks,delegations,actors,plans,attempts,artifacts,repo,content,evidence,documentEvidence,quality,budget,profiles,privateLeads,privateWorkspaces,resource,admissions,lifecycle,results,runtime,hostRuntime,hostTools,control,preparation,launches,instances,projection,businessBusy,profileState,qualify,draft,scope,confirm,task,doc,launchInput,source,instance,call,readAll,owner,count,actualStarted,start,submit,settleInput,finish,admission,accepted,native,qualification,epoch,openObservations,setCarrierNotice:(notice:typeof carrierNotice)=>{carrierNotice=notice;}};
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
const localNode=realpathSync(process.env.A036_LOCAL_NODE??'/never');
const metadataJSON=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
const writeEvidence=(name:string,v:unknown)=>{const p=join(rawRoot,name);if(!p.startsWith(rawRoot+'/'))throw Error('Private evidence scope');writeFileSync(p,metadataJSON(v),{mode:0o600});return {path:p,sha256:sha(readFileSync(p))};};
const assertF4Private=(f:F)=>{expect(realpathSync(f.root)).toMatch(/^\/private\/tmp\/willyou-a036-dev49-[^/]+\/tmp\/case-[^/]+\/userData$/);expect(f.count('app_secrets')).toBe(0);expect(f.count('ai_providers')).toBe(0);};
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



// A036 controlled F4 carrier. No production auto-dispatch path is invented:
// the actual current host supplies a safe exact contract, normal original
// result notification starts the already admitted lead, and this deterministic
// inert carrier follows that one exact contract through the real HostTools.
// It is not a real model. The outer test never calls the retry tools after the
// first original work dispatch. No provider/native executable is available.
const a036Text='Only a harmless local markdown result. Exact inert count is 17.';
const a036Retry={automaticTransientRetry:1 as const,onBusinessFailure:'block' as const};
function noticesFor(f:F,taskId:string){return plainRows(f,"SELECT turn_id,client_input_id,status,source_kind FROM agent_turns WHERE task_id=? AND source_kind='notification' AND client_input_id LIKE 'result-%' ORDER BY rowid",taskId) as any[];}
function startReactiveCarrier(f:F,lead:string,allowOneAction:boolean){
 const records:any[]=[],errors:string[]=[];const handled=new Set<string>();let actionCount=0,inFlight=0;
 f.setCarrierNotice(o=>{
  if(!o.clientInputId.startsWith('result-'))return;
  const physical=plainRows(f,"SELECT turn_id,client_input_id,status,source_kind,native_turn_id FROM agent_turns WHERE task_id=? AND client_input_id=?",lead,o.clientInputId) as any[];
  // This adapter consumes the original lead's own actual turn only.
  if(physical.length!==1||physical[0].source_kind!=='notification')return;
  const own=physical[0];if(handled.has(own.turn_id))return;handled.add(own.turn_id);inFlight++;
  void Promise.resolve().then(async()=>{
   const src=await f.actualStarted(lead);expect(src.turnId).toBe(own.turn_id);expect(f.store.turn(src.turnId)?.native_turn_id).toBe(o.nativeTurnId);
   const actualAttempt=o.clientInputId.slice('result-'.length);
   const priorContext=await f.readAll(lead);
   const list=await f.call(lead,'wy_work_result_list');const original=(list.results as any[]).filter(x=>x.proof.key.attemptId===actualAttempt);
   expect(original).toHaveLength(1);const result=original[0];let manifest:any=null;const reads:any[]=[];
   if(result.retainedVerified&&result.proof.fullOutput?.complete===true){
    manifest=await f.call(lead,'wy_work_result_manifest',{resultId:result.id});expect(manifest.key).toEqual(result.proof.key);
    for(const part of manifest.parts){const read=await readResultPart(f,lead,result.id,part);reads.push({ref:part.ref,bytes:read.buf.length,sha256:sha(read.buf),pages:read.count});}
   }
   const {bodies,current}=await f.readAll(lead);const body=bodies['current-runtime-state'];expect(body).toBeTruthy();const rt=JSON.parse(body.toString('utf8'));
   const matches=rt.attempts.filter((a:any)=>a.actual?.attemptId===actualAttempt);expect(matches).toHaveLength(1);
   const matching=matches[0],descriptor=matching.safeTransientRetry??null;
   const rec:any={notice:o,source:src,result:{id:result.id,key:result.proof.key,state:result.state,proofDigest:botCanonicalDigest(result.proof),retainedVerified:result.retainedVerified,terminalProof:result.proof},manifest,reads,contextRef:current.inputs.find((i:any)=>i.ref==='current-runtime-state'),contextSHA256:sha(body),originalAttempt:matching,descriptor,policy:rt.retryPolicy,action:null};
   // The only new action can come from the host-issued, current matching
   // original result descriptor. Negative carrier or a second descriptor is
   // a test failure, not permission to try new work.
   if(descriptor!==null){
    if(!allowOneAction||actionCount!==0){records.push({...rec,unexpectedDescriptor:true});throw Error('Unexpected retry descriptor: guard fails closed; no extra request issued');}
    expect(descriptor.previousId).toBe(matching.id);expect(descriptor.reason).toBe('transient-retry');expect(descriptor.contractDigest).toBe(matching.contractDigest);
    actionCount++;
    const prepared=await f.call(lead,'wy_work_prepare_reattempt',descriptor);
    await f.readAll(lead);const dispatch=await f.call(lead,'wy_work_dispatch',{attemptId:prepared.id});
    rec.action={prepared,dispatch,trigger:'actual-original-result-notification',descriptor,explicitUserDecision:false,outerFixtureRetryCall:false};
   }
   // Finish this already-started original lead notification only. The next
   // result is delivered by the actual host event/queue pump.
   const closed=await f.finish(lead,descriptor?'Controlled acknowledgment of the exact host-provided safe retry contract.':'Controlled acknowledgment of the original result; no new action authorized.');expect(closed.turnId).toBe(src.turnId);
   rec.terminalSource=closed;records.push(rec);
  }).catch(e=>{errors.push(String(e));}).finally(()=>{inFlight--;});
 });
 return {records,errors,handled,actions:()=>actionCount,pending:()=>inFlight,stop:()=>f.setCarrierNotice(null)};
}
async function baseA036(f:F,{review=false,cap=null}:{review?:boolean;cap?:number|null}={}){
 assertF4Private(f);await f.qualify();
 if(review){const teamScope={projectId:'project',teamId:f.team.id};const updated=f.teams.updateMember({...teamScope,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});expect(updated.revision.review).toEqual({kind:'required',reviewerInstanceId:f.reviewer.id});}
 const draft=f.draft({title:'A036 benign precise retry document',markdown:a036Text});if(cap!==null)cfgBudget(f,draft,cap);
 const lead=await f.start(draft),w=f.confirm(draft);
 const author=f.task(w,f.author,{failurePolicy:a036Retry});let entries=[author];let checks:PlanInput['checks']=[];
 if(review){const rv=f.task(w,f.reviewer,{id:'review',failurePolicy:a036Retry,dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],validation:[{key:'check',criterionIds:[],expected:'Review inert source fact',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'contains',text:'Document checked'}}]});entries.push(rv);
  checks=[{binding:{kind:'member-review',authorInstanceId:f.author.id},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['准确事实'],documentChecks:[{dimension:'准确事实',check:{kind:'section-text',outputKey:'out',section:'result',match:'contains',text:'Count: 17'}}]}];}
 const plan=await f.submit(w,lead,f.doc(w,entries,{checks}));expect(plan.state).toBe('validated');const accepted=await f.accepted(w,lead,plan);await f.actualStarted(lead);
 return {w,lead,leadInitial:f.source(lead),runId:accepted.runId,plan,accepted};
}
async function neverIssued(f:F,w:ReturnType<F['draft']>,id:string,code:'TIMEOUT'|'EXITED'|'REJECTED'){
 const row=await waitSettled(f,w,id,'failed');expect(row.agent_task_id).toBeTruthy();expect(row.agent_turn_id).toBeTruthy();const terminal=originalM14TurnTerminal(f.store,row.agent_task_id!,row.agent_turn_id!)!;
 expect(terminal.turn).toMatchObject({task_id:row.agent_task_id,turn_id:row.agent_turn_id,status:'failed',error_code:code,run_id:null,native_turn_id:null,started_at:null});
 expect(JSON.parse(row.terminal_json!)).toMatchObject({kind:'not-issued',task_id:row.agent_task_id,turn_id:row.agent_turn_id,status:'failed',run_id:null});
 const budget=budgetOp(f,w,row.agent_task_id!,row.agent_turn_id!)!;expect(budget).toMatchObject({state:'cancelled',issuedAt:null,usage:{outcome:'not-issued',originalReceiptId:terminal.receiptId,originalDigest:terminal.digest}});
 const release=f.admission(w,row.agent_task_id!,row.agent_turn_id!);expect(release).toMatchObject({state:'released',runId:null,drain:{nativeSafe:true,descendantsSafe:true,businessSafe:true,actualQueueReleased:true,originalReceiptId:terminal.receiptId}});
 const delegation=plainRows(f,'SELECT attempt_id,delegation_id,ordinal,child_turn_id,notified_at FROM agent_delegation_attempts WHERE attempt_id=?',row.agent_attempt_id)[0] as any;
 expect(delegation.child_turn_id).toBe(row.agent_turn_id);expect(delegation.notified_at).toBeTruthy();
 const actualInput=f.store.inputForTurn(row.agent_turn_id!)!;expect(actualInput.source_kind).toBe('delegation');
 expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type IN ('turn.dispatching','turn.started') AND json_extract(payload,'$.turnId')=?").pluck().get(row.agent_task_id,row.agent_turn_id)).toBe(0);
 return {row,terminal,budget,release,delegation,actualInput:{taskId:actualInput.task_id,turnId:actualInput.turn_id,clientInputId:actualInput.client_input_id,sourceKind:actualInput.source_kind,acceptedAt:actualInput.accepted_at},safeDescriptor:f.attempts.safeTransientRetryInput(id)};
}
function noA036ReviewFailure(f:F,runId:string){expect(f.quality.executionFaults(runId)).toEqual([]);expect(Number(f.db.prepare('SELECT count(*) FROM bot_review_receipts WHERE work_run_id=?').pluck().get(runId))).toBe(0);return {reviewReceipts:0,executionFaults:0};}
async function finishInitial(f:F,x:Awaited<ReturnType<typeof baseA036>>){const initial=await f.finish(x.lead,'Current original lead turn done; the controlled carrier consumes only the original result notifications.');expect(initial.turnId).toBe(x.leadInitial.turnId);}
async function waitCarrier(f:F,x:Awaited<ReturnType<typeof baseA036>>,c:ReturnType<typeof startReactiveCarrier>,count:number){await wait(()=>{expect(c.errors).toEqual([]);expect(c.records).toHaveLength(count);expect(c.pending()).toBe(0);});for(const rec of c.records)await wait(()=>expect(f.admission(x.w,x.lead,rec.source.turnId)?.state).toBe('released'));c.stop();}

it('A036 F4 automatic controlled carrier consumes actual original safe TIMEOUT and exactly once EXITED retry for mandatory independent review; second stops',async()=>{
 const f=fixture({retain:true,openFaults:[null,'TIMEOUT','EXITED']}),x=await baseA036(f,{review:true});
 const a=await childFor(f,x.lead,x.runId),v1=await afterVersion(f,a.childId,a.a.id,'Count: 17');await f.finish(a.childId);await waitSettled(f,x.w,a.a.id,'completed');
 expect(f.quality.nodeGate(x.runId,'one').status).toBe('WAITING');const carrier=startReactiveCarrier(f,x.lead,true);
 try{
  const b=await reserveDispatch(f,x.lead,x.runId,'review'),first=await neverIssued(f,x.w,b.a.id,'TIMEOUT');
  const expected={...b.input,previousId:b.a.id,reason:'transient-retry'};expect(first.safeDescriptor).toEqual(expected);expect(attemptCount(f,x.runId)).toBe(2);expect(carrier.actions()).toBe(0);
  const pending=noticesFor(f,x.lead);expect(pending).toHaveLength(2);expect(pending.every(t=>t.status==='accepted')).toBe(true);
  // Outer fixture only ends its first original lead turn. Carrier response
  // to real next original notifications is automatic; no direct retry call.
  await finishInitial(f,x);
  await waitCarrier(f,x,carrier,3);expect(carrier.actions()).toBe(1);
  const firstNotice=carrier.records.find(r=>r.originalAttempt.id===b.a.id);expect(firstNotice.descriptor).toEqual(expected);expect(firstNotice.action).toBeTruthy();
  const nextId=firstNotice.action.prepared.id;expect(nextId).not.toBe(b.a.id);const second=await neverIssued(f,x.w,nextId,'EXITED');
  expect(second.row).toMatchObject({previous_attempt_id:first.row.id,ordinal:2,reason:'transient-retry',member_id:first.row.member_id,member_revision_id:first.row.member_revision_id,agent_task_id:first.row.agent_task_id,delegation_id:first.row.delegation_id,contract_digest:first.row.contract_digest,input_digest:first.row.input_digest,instruction:first.row.instruction});
  expect(second.row.request_key).not.toBe(first.row.request_key);expect(second.row.agent_turn_id).not.toBe(first.row.agent_turn_id);expect(second.row.agent_attempt_id).not.toBe(first.row.agent_attempt_id);
  expect(second.terminal.receiptId).not.toBe(first.terminal.receiptId);expect(second.budget.id).not.toBe(first.budget.id);expect(second.delegation.ordinal).toBe(2);expect(second.safeDescriptor).toBeNull();
  const finalNotice=carrier.records.find(r=>r.originalAttempt.id===nextId);expect(finalNotice).toMatchObject({descriptor:null,action:null});
  expect(carrier.records.find(r=>r.originalAttempt.id===a.a.id)).toMatchObject({descriptor:null,action:null});
  const count=attemptCount(f,x.runId),budgetCount=f.budget.summary(x.w.id).operations.length,issues=eventCount(f,x.w.id,'native-turn-issue-authorized');expect(count).toBe(3);
  for(let i=0;i<3;i++)f.hostRuntime.reconcile(x.w.id);
  expect(attemptCount(f,x.runId)).toBe(count);expect(f.budget.summary(x.w.id).operations).toHaveLength(budgetCount);expect(eventCount(f,x.w.id,'native-turn-issue-authorized')).toBe(issues);
  expect(noticesFor(f,x.lead)).toHaveLength(3);expect(f.attempts.safeTransientRetryInput(nextId)).toBeNull();expect(f.attempts.safeTransientRetryInput(b.a.id)).toBeNull();
  expect(f.quality.deliveryReadiness(x.runId).ready).toBe(false);expect(f.quality.nodeGate(x.runId,'review').status).not.toBe('PASS');const noReview=noA036ReviewFailure(f,x.runId);
  const current=f.quality.nodeGate(x.runId,'one');expect(current.artifacts.some(a=>a.ref.versionId===v1.artifact.ref.versionId&&a.ref.digest===v1.artifact.ref.digest)).toBe(true);
  expect(f.count('app_secrets')).toBe(0);expect(f.count('ai_providers')).toBe(0);
  const originalRows=notificationFacts(f,first.row.delegation_id!,x.lead);expect(originalRows.attempts).toHaveLength(2);expect(originalRows.resultRevision).toBe(2);
  record(f,'A036-automatic-controlled',{workId:x.w.id,runId:x.runId,planId:x.plan.id,leadTaskId:x.lead,author:{attemptId:a.a.id,artifact:v1.artifact.ref,check:v1.check.receipt},first,second,originalRows,carrierNotifications:carrier.records,actionCount:carrier.actions(),totalAttempts:count,reviews:noReview,currentGate:compactGate(f,x.runId),actualBudget:f.budget.summary(x.w.id),issues,leadInitial:x.leadInitial,actualFaults:f.openObservations,actualSupplierCalls:0,actualAppLaunches:0,actualNativeSpawnCount:0,carrierBoundary:'controlled driver follows only actual host descriptor on actual original result notification; not actual model; not deterministic direct host issuance; no external fixture manual second attempt'});
 }finally{carrier.stop();}
},90000);

it('A036 permission classification controlled REJECTED actual terminal: original notification consumed but no retry descriptor or action',async()=>{
 const f=fixture({retain:true,openFaults:['REJECTED']}),x=await baseA036(f),carrier=startReactiveCarrier(f,x.lead,false);
 try{const a=await reserveDispatch(f,x.lead,x.runId,'one'),old=await neverIssued(f,x.w,a.a.id,'REJECTED');expect(old.safeDescriptor).toBeNull();await finishInitial(f,x);await waitCarrier(f,x,carrier,1);
  expect(carrier.records[0]).toMatchObject({descriptor:null,action:null});expect(carrier.actions()).toBe(0);expect(attemptCount(f,x.runId)).toBe(1);expect(f.attempts.safeTransientRetryInput(a.a.id)).toBeNull();const gate=compactGate(f,x.runId);expect(gate.ready).toBe(false);
  record(f,'A036-rejected-no-action',{workId:x.w.id,runId:x.runId,leadTaskId:x.lead,old,actualFaults:f.openObservations,originalCarrier:carrier.records,actionCount:carrier.actions(),attemptCount:attemptCount(f,x.runId),gate,reviews:noA036ReviewFailure(f,x.runId),actualSupplierCalls:0,nativeSpawnCount:0,scopeNote:'Controlled REJECTED classification before any native/tool execution; no actual forbidden tool attempted.'});
 }finally{carrier.stop();}
},90000);

it('A036 budget limit uses actual Host guard: no new accepted child or retry descriptor, no added budget',async()=>{
 const f=fixture({retain:true}),x=await baseA036(f,{cap:2}),carrier=startReactiveCarrier(f,x.lead,false);
 try{expect(f.budget.summary(x.w.id)).toMatchObject({usedManagedTurns:2,reservedManagedTurns:0});
  const input=reserveInput(f,x.runId,'one');await f.readAll(x.lead);const a=await f.call(x.lead,'wy_work_prepare_attempt',input);const b=rowFor(f,a.id);expect(b.state).toBe('prepared');
  const before=f.budget.summary(x.w.id),n=eventCount(f,x.w.id,'native-turn-issue-authorized');expect(n).toBe(2);
  const preview=f.budget.preview(before.operations[0].input);expect(preview).toMatchObject({ready:false,reason:'宿主可控制的启动/派发次数已到限'});
  await f.readAll(x.lead);let error='';try{await f.call(x.lead,'wy_work_dispatch',{attemptId:a.id});}catch(e){error=String(e);}expect(error).toContain('缺真实宿主成员/资源/预算/权限准入');
  expect(rowFor(f,a.id)).toMatchObject({state:'prepared',agent_task_id:null,agent_run_id:null,agent_turn_id:null,delegation_id:null});expect(f.attempts.safeTransientRetryInput(a.id)).toBeNull();
  for(let i=0;i<3;i++)f.hostRuntime.reconcile(x.w.id);expect(carrier.actions()).toBe(0);expect(carrier.records).toHaveLength(0);expect(attemptCount(f,x.runId)).toBe(1);expect(f.budget.summary(x.w.id)).toEqual(before);expect(eventCount(f,x.w.id,'native-turn-issue-authorized')).toBe(n);
  await finishInitial(f,x);await wait(()=>expect(f.admission(x.w,x.lead,x.leadInitial.turnId)?.state).toBe('released'));
  expect(f.attempts.safeTransientRetryInput(a.id)).toBeNull();expect(noticesFor(f,x.lead)).toHaveLength(0);
  record(f,'A036-budget-no-action',{workId:x.w.id,runId:x.runId,leadTaskId:x.lead,originalPrepared:rowFor(f,a.id),budgetReason:preview.reason,actualHostRejected:error,actualBudget:f.budget.summary(x.w.id),initialIssuerCount:n,finalIssuerCount:eventCount(f,x.w.id,'native-turn-issue-authorized'),actionCount:carrier.actions(),notifications:carrier.records,attemptCount:attemptCount(f,x.runId),reviews:noA036ReviewFailure(f,x.runId),actualSupplierCalls:0,nativeSpawnCount:0});
 }finally{carrier.stop();}
},90000);

it('A036 independent controlled unknown original key: zero retry descriptor, original unknown budget and receipt retained',async()=>{
 const f=fixture({retain:true}),x=await baseA036(f),a=await childFor(f,x.lead,x.runId);const original=rowFor(f,a.a.id),key=original.request_key,originalSource=a.source;
 await f.finish(a.childId,'Controlled original transport outcome unknown; no external tool, model or side effect.','unknown');
 await wait(()=>{expect(rowFor(f,a.a.id).state).toBe('unknown');expect(f.admission(x.w,a.childId,a.source.turnId)?.state).toBe('unknown');expect(budgetOp(f,x.w,a.childId,a.source.turnId)?.state).toBe('unknown');});
 const terminal=originalM14TurnTerminal(f.store,a.childId,a.source.turnId)!;expect(terminal.turn).toMatchObject({status:'unknown',task_id:a.childId,turn_id:a.source.turnId,run_id:a.source.runId});
 const held=budgetOp(f,x.w,a.childId,a.source.turnId),admission=f.admission(x.w,a.childId,a.source.turnId);
 expect(held).toMatchObject({state:'unknown',usage:{outcome:'unknown',tokens:null,estimateMicros:null,chargedMicros:null,originalReceiptId:terminal.receiptId}});expect(admission).toMatchObject({state:'unknown',input:{taskId:a.childId,turnId:a.source.turnId}});
 const before={attempts:attemptCount(f,x.runId),operations:f.budget.summary(x.w.id).operations.length,issues:eventCount(f,x.w.id,'native-turn-issue-authorized'),used:f.budget.summary(x.w.id).usedManagedTurns,unknown:f.budget.summary(x.w.id).unknownOperations};expect(before).toMatchObject({attempts:1,unknown:1});
 const replies:any[]=[];for(let i=0;i<2;i++){
  const read=await f.readAll(x.lead),body=read.bodies['current-runtime-state'],rt=JSON.parse(body.toString('utf8')),same=rt.attempts.find((n:any)=>n.id===a.a.id);expect(same).toMatchObject({state:'unknown',requestKey:key,safeTransientRetry:null});
  const receipt=await f.call(x.lead,'wy_work_dispatch_receipt',{attemptId:a.a.id});expect(receipt.state).toBe('unknown');expect(rowFor(f,a.a.id).request_key).toBe(key);
  replies.push({originalContextSHA:sha(body),exactAttempt:same,readOnlyReceipt:receipt});f.hostRuntime.reconcile(x.w.id);
 }
 const after={attempts:attemptCount(f,x.runId),operations:f.budget.summary(x.w.id).operations.length,issues:eventCount(f,x.w.id,'native-turn-issue-authorized'),used:f.budget.summary(x.w.id).usedManagedTurns,unknown:f.budget.summary(x.w.id).unknownOperations};expect(after).toEqual(before);
 expect(f.attempts.safeTransientRetryInput(a.a.id)).toBeNull();expect(budgetOp(f,x.w,a.childId,a.source.turnId)).toEqual(held);expect(f.admission(x.w,a.childId,a.source.turnId)).toEqual(admission);expect(f.quality.deliveryReadiness(x.runId).ready).toBe(false);
 await finishInitial(f,x);await wait(()=>expect(f.admission(x.w,x.lead,x.leadInitial.turnId)?.state).toBe('released'));
 const final=f.budget.summary(x.w.id);expect(final.unknownOperations).toBe(1);expect(eventCount(f,x.w.id,'native-turn-issue-authorized')).toBe(before.issues);expect(attemptCount(f,x.runId)).toBe(1);
 record(f,'A036-unknown-no-action',{workId:x.w.id,runId:x.runId,leadTaskId:x.lead,originalAttemptId:a.a.id,originalRequestKey:key,originalSource,terminal,heldOriginalBudget:held,heldOriginalAdmission:admission,exactQueries:replies,before,after,finalUnknown:final.unknownOperations,finalGate:compactGate(f,x.runId),originalNotices:noticesFor(f,x.lead),noRetry:true,reviews:noA036ReviewFailure(f,x.runId),actuallyNoToolCalled:true,actualSupplierCalls:0,actualNativeSpawnCount:0,doNotBoot:true,scopeNote:'Fresh private controlled unknown, never query/reissue old physical work or release this unresolved key.'});
},90000);
