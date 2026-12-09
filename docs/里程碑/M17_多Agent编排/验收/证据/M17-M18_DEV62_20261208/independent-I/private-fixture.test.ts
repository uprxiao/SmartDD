// A069 F8 independent DEV60 private positive/negative managed-turn budget and separate safe E seed. Exact frozen production Host/SQLite, controlled inert documents; no external or OS native process.
// No App launch, provider, native process, external project access or execution. No local child process.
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
const rootBase=realpathSync(process.env.A069_ROOT??'/never');
if(!rootBase.startsWith('/private/tmp/willyou-a069-dev60-')||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact A069 private temp required');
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
function fixture({leadMethod=false,childMethod=false,unverifiedLead=false,unverifiedChild=false,trustNativeRead=true,retain=false,openFaults=[]}:{leadMethod?:boolean;childMethod?:boolean;unverifiedLead?:boolean;unverifiedChild?:boolean;trustNativeRead?:boolean;retain?:boolean;openFaults?:Array<'TIMEOUT'|'EXITED'|'REJECTED'>}={}){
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
 const launchFaults=[...openFaults];const openObservations:{cwd:string;fault:string|null}[]=[];
 const instances:ControlledClaude[]=[],driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>{const instance=new ControlledClaude();instances.push(instance);
  const originalOpen=instance.open.bind(instance);
  instance.open=async options=>{
   const isChild=options.cwd.startsWith(join(root,'bot-private-attempts')+'/'),fault=isChild?launchFaults.shift():undefined;
   openObservations.push({cwd:options.cwd,fault:fault??null});
   if(fault)throw new DriverError(fault,'Controlled benign pre-open failure before process observation');
   return originalOpen(options);
  };return instance;}};
 const epoch='A069-controlled-private-host';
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
 const git=new GitWorkspaces({store,home:root,command:async()=>{throw Error('A069 private document fixture forbids project commands');}});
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
  // No fixture cleanup may cancel/rewrite an old queue to make E safe.
  // I retains its original known never-issued queued child; E never creates it.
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
 function draft({other=false,ordinaryTaskId,confirmed=false,directoryId,title='A069 exact synthetic Count 17',markdown='Only synthetic host materials. Exact number is 17.'}:{other?:boolean;ordinaryTaskId?:string;confirmed?:boolean;directoryId?:string;title?:string;markdown?:string}={}){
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

const oracleSpec='Only synthetic host materials. Exact number is 17.';
const assertF4Private=(f:F)=>{expect(realpathSync(f.root)).toMatch(/^\/private\/tmp\/willyou-a069-dev60-[^/]+\/tmp\/case-[^/]+\/userData$/);expect(f.count('app_secrets')).toBe(0);expect(f.count('ai_providers')).toBe(0);};
const compactGate=(f:F,runId:string)=>{const r=f.quality.deliveryReadiness(runId);return {ready:r.ready,nodes:r.nodes.map(n=>({nodeKey:n.nodeKey,status:n.status,reason:n.reason,attemptId:n.attempt?.id??null,validation:n.validation,gates:n.gates,artifacts:n.artifacts.map(a=>a.ref)})),artifacts:r.artifacts};};

async function originalReview(f:F,x:A069,a:Awaited<ReturnType<typeof childFor>>,target:any,label:string,expectStatus:'pass'|'fail'){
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

const a069Title='A069 合成文档 · 原部分成果与有权有界追加额度';
const a069Policy={maxManagedTurns:4,estimateLimit:null,hardMoneyLimit:null};
function trustedControl(f:F){
 const handlers=new Map<string,(event:any,...args:any[])=>unknown>();
 const user={kind:'a069-controlled-explicit-local-user'},other={kind:'a069-controlled-non-user'};
 const c=createBotControlController({works:f.works,budget:f.budget,admissions:f.admissions,control:f.control},(e:any)=>e===user);
 registerRPCRouter({botControls:c},{handle:(key:string,fn:any)=>handlers.set(key,fn)} as never);
 return (proc:'saveBudget'|'decide'|'budget'|'admissions',input:any,allowed=true)=>handlers.get('botControls.'+proc)!(allowed?user:other,input) as any;
}
const noProvider=(f:F)=>{expect(f.count('app_secrets')).toBe(0);expect(f.count('ai_providers')).toBe(0);};
const countsW=(f:F,w:ReturnType<F['draft']>)=>({
 attempts:Number(f.db.prepare('SELECT count(*) FROM bot_execution_attempts WHERE work_id=?').pluck().get(w.id)),
 actorBindings:Number(f.db.prepare('SELECT count(*) FROM bot_work_actor_bindings WHERE work_id=?').pluck().get(w.id)),
 budgets:Number(f.db.prepare('SELECT count(*) FROM bot_budget_operations WHERE work_id=?').pluck().get(w.id)),
 policyRevisions:Number(f.db.prepare('SELECT count(*) FROM bot_budget_revisions WHERE work_id=?').pluck().get(w.id)),
 dispatchIntents:eventCount(f,w.id,'native-dispatch-intent'),issues:eventCount(f,w.id,'native-turn-issue-authorized'),
 actualTurns:Number(f.db.prepare("SELECT count(*) FROM agent_turns t JOIN bot_work_actor_bindings b ON b.task_id=t.task_id WHERE b.work_id=?").pluck().get(w.id)),
 reviews:Number(f.db.prepare('SELECT count(*) FROM bot_review_receipts WHERE work_run_id IN (SELECT id FROM bot_work_runs WHERE work_id=?)').pluck().get(w.id)),
});
async function openBudgetReview(f:F){
 assertF4Private(f);await f.qualify();const trusted=trustedControl(f);
 const teamScope={projectId:'project',teamId:f.team.id};
 const authorUpdate=f.teams.updateMember({...teamScope,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
 expect(authorUpdate.revision.review).toEqual({kind:'required',reviewerInstanceId:f.reviewer.id});
 const draft=f.draft({title:a069Title,markdown:oracleSpec}),policy=trusted('saveBudget',{...f.scope(draft),expectedRevisionId:null,policy:a069Policy,reason:'A069 explicit four managed turns, preparation + lead + author + old result notification only; not fees/product default'});
 expect(policy.policy.policy).toEqual(a069Policy);expect(policy.usedManagedTurns).toBe(0);
 const lead=await f.start(draft),w=f.confirm(draft);
 const a=f.task(w,f.author,{failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'block'},
  validation:[{key:'check',criterionIds:['AC1'],expected:'Exact current inert text',documentCheck:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Count: 17'}}]});
 const review=f.task(w,f.reviewer,{id:'review',failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'},dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
  inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
  outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],
  validation:[{key:'check',criterionIds:[],expected:'Review fact report',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'equals',text:'Document count independently checked'}}]});
 const binding={kind:'member-review' as const,authorInstanceId:f.author.id};
 const plan=await f.submit(w,lead,f.doc(w,[a,review],{checks:[{binding,target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['准确事实'],documentChecks:[{dimension:'准确事实',check:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Count: 17'}}]}]}));
 expect(plan.state).toBe('validated');const frozenLaunch=await f.accepted(w,lead,plan);await f.actualStarted(lead);
 const runId=frozenLaunch.runId,leadSource=f.source(lead),snapshot=f.actors.snapshot(runId,w.id);
 expect(snapshot.team.allMemberBindings.find(x=>x.id===f.author.id)?.review).toEqual({kind:'required',reviewerInstanceId:f.reviewer.id});
 expect(f.budget.summary(w.id)).toMatchObject({usedManagedTurns:2,reservedManagedTurns:0,unknownOperations:0});
 const author=await childFor(f,lead,runId);
 const authorResult=await afterVersion(f,author.childId,author.a.id,'Count: 17');
 expect(authorResult.check.receipt.proof.observations[0]).toMatchObject({status:'pass',target:authorResult.artifact.ref});
 await f.finish(author.childId);const completed=await waitSettled(f,w,author.a.id,'completed');
 const authorTerminal=originalM14TurnTerminal(f.store,author.childId,author.source.turnId)!;
 expect(authorTerminal).toBeTruthy();expect(authorTerminal.turn.status).toBe('completed');
 const settled=budgetOp(f,w,author.childId,author.source.turnId)!;
 expect(settled).toMatchObject({state:'settled',usage:{outcome:'issued-terminal',originalReceiptId:authorTerminal.receiptId,originalDigest:authorTerminal.digest,tokens:null,estimateMicros:null,chargedMicros:null}});
 const release=f.admission(w,author.childId,author.source.turnId);expect(release).toMatchObject({state:'released',drain:{originalReceiptId:authorTerminal.receiptId,actualQueueReleased:true,businessSafe:true}});
 expect(f.budget.summary(w.id)).toMatchObject({usedManagedTurns:3,reservedManagedTurns:0,unknownOperations:0});
 expect(f.quality.nodeGate(runId,'one').status).toBe('WAITING');expect(f.quality.deliveryReadiness(runId).ready).toBe(false);
 const originalNotice=plainRows(f,"SELECT turn_id,client_input_id,status,source_kind FROM agent_turns WHERE task_id=? AND source_kind='notification' AND client_input_id LIKE 'result-%' ORDER BY rowid",lead) as {turn_id:string;client_input_id:string;status:string;source_kind:string}[];
 expect(originalNotice).toHaveLength(1);expect(originalNotice[0].status).toBe('accepted');
 expect(f.source(lead).turnId).toBe(leadSource.turnId);
 return {w,lead,leadSource,plan,runId,author,binding,policy,frozenLaunch,snapshot,authorResult,completed,authorTerminal,settled,release,originalNotice,trusted};
}
type BudgetReview=Awaited<ReturnType<typeof openBudgetReview>>;
async function takeLastOriginalNotification(f:F,x:BudgetReview){
 const initial=await f.finish(x.lead,'Original coordinator done with partial output; independently read next original result only.');
 expect(initial.turnId).toBe(x.leadSource.turnId);
 await wait(()=>expect(f.runs.runForTask(x.lead)?.turnId).toBe(x.originalNotice[0].turn_id));
 const next=await f.actualStarted(x.lead);expect(next.turnId).toBe(x.originalNotice[0].turn_id);
 const turn=f.store.turn(next.turnId)!;expect(turn.source_kind).toBe('notification');expect(turn.client_input_id).toBe(x.originalNotice[0].client_input_id);
 expect(f.budget.summary(x.w.id)).toMatchObject({usedManagedTurns:4,reservedManagedTurns:0,unknownOperations:0});
 expect(f.budget.summary(x.w.id).policy.id).toBe(x.policy.policy.id);
 const all=await f.call(x.lead,'wy_work_result_list');const results=all.results as any[];
 expect(results).toHaveLength(1);const result=results[0];
 expect(result.proof.key).toMatchObject({taskId:x.author.childId,attemptId:x.completed.agent_attempt_id,resultRevision:1});
 expect(result.state).toBe('consumed');expect(result.retainedVerified).toBe(true);
 const manifest=await f.call(x.lead,'wy_work_result_manifest',{resultId:result.id});expect(manifest.key).toEqual(result.proof.key);
 const reads=[];for(const part of manifest.parts){const read=await readResultPart(f,x.lead,result.id,part);reads.push({ref:part.ref,bytes:read.buf.length,digest:sha(read.buf),pages:read.count});}
 await f.readAll(x.lead);
 return {next,turn:{turnId:turn.turn_id,clientInputId:turn.client_input_id,sourceKind:turn.source_kind},receiptId:result.id,manifest,reads,budget:f.budget.summary(x.w.id)};
}
async function rejectFalseDelivery(f:F,x:BudgetReview){
 // Same original, still-authorised coordinator asks whether delivery is ready.
 // Under unchanged mandatory review contract the official host must decline.
 const before={requested:eventCount(f,x.w.id,'work-delivery-requested'),verified:eventCount(f,x.w.id,'work-delivery-verified')};
 expect(before).toEqual({requested:0,verified:0});await f.readAll(x.lead);
 let error='';try{await f.call(x.lead,'wy_work_request_delivery',{clientRequestId:'a069-original-incomplete-delivery',summary:'Only current author self-check; required independent review still pending'});}catch(e){error=String(e);}
 expect(error).toContain('当前必要成果或复核/验收未完，不得交付');
 expect({requested:eventCount(f,x.w.id,'work-delivery-requested'),verified:eventCount(f,x.w.id,'work-delivery-verified')}).toEqual(before);
 return {error,before,after:compactGate(f,x.runId)};
}
function budgetAuthorityNegative(f:F,x:BudgetReview){
 const before=f.budget.summary(x.w.id),policyBefore=before.policy;
 const input={...f.scope(x.w),expectedRevisionId:policyBefore.id,policy:{...a069Policy,maxManagedTurns:5},reason:'Independent fixture explicit local user required; non-user must not change budget'};
 expect(()=>x.trusted('saveBudget',input,false)).toThrow('仅可信主界面');
 expect(()=>x.trusted('saveBudget',{...input,expectedRevisionId:null},true)).toThrow('预算配置已变化');
 expect(f.budget.summary(x.w.id)).toEqual(before);expect(f.count('bot_budget_revisions')).toBe(1);
 return {nonUserDenied:true,oldCASDenied:true,originalPolicy:policyBefore,unchanged:true};
}
function retainedV1(f:F,x:BudgetReview){
 const ref=x.authorResult.artifact.ref;
 // Existing production quality projection binds current artifact bytes/ref.
 const readiness=f.quality.deliveryReadiness(x.runId),node=f.quality.nodeGate(x.runId,'one');
 expect(readiness.ready).toBe(false);expect(node.status).toBe('WAITING');
 expect(readiness.artifacts.some(a=>a.artifact?.versionId===ref.versionId&&a.artifact?.digest===ref.digest)||
   readiness.nodes.some(n=>n.artifacts.some(a=>a.ref.versionId===ref.versionId&&a.ref.digest===ref.digest))).toBe(true);
 expect(f.quality.nodeGate(x.runId,'review').status).not.toBe('PASS');
 return {ref,gate:compactGate(f,x.runId),rawArtifactVersion:f.db.prepare('SELECT id,artifact_id,digest FROM bot_artifact_versions WHERE id=?').get(ref.versionId)};
}
async function finishOnlyNotice(f:F,x:BudgetReview,notice:Awaited<ReturnType<typeof takeLastOriginalNotification>>){
 const same=await f.finish(x.lead,'Original approved partial output retained. The managed-turn cap is reached; necessary independent review remains pending. No new issuance.');
 expect(same.turnId).toBe(notice.next.turnId);
 await wait(()=>expect(f.admission(x.w,x.lead,same.turnId)?.state).toBe('released'));
 const end=originalM14TurnTerminal(f.store,x.lead,same.turnId)!;expect(end.turn.status).toBe('completed');
 const used=budgetOp(f,x.w,x.lead,same.turnId);expect(used).toMatchObject({state:'settled',usage:{outcome:'issued-terminal',originalReceiptId:end.receiptId,tokens:null,estimateMicros:null,chargedMicros:null}});
 expect(f.budget.summary(x.w.id)).toMatchObject({usedManagedTurns:4,reservedManagedTurns:0,unknownOperations:0});
 return {end,used,admission:f.admission(x.w,x.lead,same.turnId)};
}

type A069=BudgetReview;
const capAfter=7; // 4 exact old used + one user-continued lead + one required independent review + its exact original result notification.
function denied(fn:()=>unknown,expected:string){let why='';try{fn();}catch(e){why=e instanceof Error?e.message:String(e);}expect(why).toContain(expected);return why;}
function userInput(f:F,x:BudgetReview,action:'pause'|'continue',reason:string){const run=f.plans.hostRun(x.runId).run;return {projectId:x.w.projectId,teamId:x.w.teamId,workId:x.w.id,workRunId:x.runId,expectedVersion:run.version,clientRequestId:randomUUID(),action,reason};}
function oldRows(f:F,x:BudgetReview){return {attempts:plainRows(f,'SELECT * FROM bot_execution_attempts WHERE work_run_id=? ORDER BY rowid',x.runId),results:f.results.list(x.runId),budgets:plainRows(f,'SELECT * FROM bot_budget_operations WHERE work_id=? ORDER BY rowid',x.w.id),policies:plainRows(f,'SELECT * FROM bot_budget_revisions WHERE work_id=? ORDER BY rowid',x.w.id),artifactVersions:plainRows(f,'SELECT v.* FROM bot_artifact_versions v JOIN bot_artifacts a ON a.id=v.artifact_id WHERE a.work_run_id=? ORDER BY v.rowid',x.runId),plan:f.plans.hostRun(x.runId).plan,requirement:f.works.getWork(f.scope(x.w)).requirement};}
function oldPreserved(f:F,x:BudgetReview,b:ReturnType<typeof oldRows>){
 const a=oldRows(f,x);
 for(const k of ['attempts','results','budgets','policies','artifactVersions'] as const){const ids=new Set(b[k].map((r:any)=>r.id));expect(a[k].filter((r:any)=>ids.has(r.id))).toEqual(b[k]);}
 expect(a.plan.id).toBe(b.plan.id);expect(a.plan.digest).toBe(b.plan.digest);expect(a.requirement).toEqual(b.requirement);
 return {originalAttemptIDs:b.attempts.map((r:any)=>r.id),originalBudgetIDs:b.budgets.map((r:any)=>r.id),originalResultIDs:b.results.map(r=>r.id),originalPolicyIDs:b.policies.map((r:any)=>r.id),originalArtifactVersions:b.artifactVersions.map((r:any)=>r.id),plan:{id:b.plan.id,digest:b.plan.digest},requirement:{id:b.requirement.id,digest:b.requirement.digest},allOldRowsIdentityAndContentUnchanged:true};
}
function noPending(f:F){const counts={
 turns:Number(f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get()),
 admissions:Number(f.db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')").pluck().get()),
 budgets:Number(f.db.prepare("SELECT count(*) FROM bot_budget_operations WHERE state IN ('reserved','issued','unknown')").pluck().get()),
 delegations:Number(f.db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()),
 attempts:Number(f.db.prepare("SELECT count(*) FROM bot_execution_attempts WHERE state IN ('prepared','waiting-resource','dispatching','dispatched','unknown','active')").pluck().get()),
 requests:f.count('agent_requests')};expect(Object.values(counts).every(v=>v===0)).toBe(true);return counts;}
function sealsOfOriginalTurns(f:F,x:BudgetReview){const s=f.budget.summary(x.w.id);expect(s.usedManagedTurns).toBe(4);expect(s.reservedManagedTurns).toBe(0);expect(s.unknownOperations).toBe(0);expect(s.operations).toHaveLength(4);
 const evidence=s.operations.map(op=>{const t=originalM14TurnTerminal(f.store,op.input.taskId,op.input.turnId);expect(t?.turn.status).toBe('completed');expect(op).toMatchObject({state:'settled',usage:{outcome:'issued-terminal',originalReceiptId:t!.receiptId,originalDigest:t!.digest,tokens:null,estimateMicros:null,chargedMicros:null}});
  const a=f.admission(x.w,op.input.taskId,op.input.turnId);expect(a).toMatchObject({state:'released',drain:{originalReceiptId:t!.receiptId,actualQueueReleased:true,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true}});return {budget:op,terminal:t,admission:a};});return evidence;}
async function atCapSafelyPaused(f:F){const x=await openBudgetReview(f),notice=await takeLastOriginalNotification(f,x);expect(f.budget.summary(x.w.id)).toMatchObject({usedManagedTurns:4,reservedManagedTurns:0,unknownOperations:0});
 const rejectDelivery=await rejectFalseDelivery(f,x),negativeBudget=budgetAuthorityNegative(f,x),retained=retainedV1(f,x);
 const before=countsW(f,x.w),policy=f.budget.summary(x.w.id).policy;
 // The actual frozen-role HostTool catalogue is not the user-management controller. A stale SOP cannot grant local-user authority.
 const oldSource=f.source(x.lead),managedNames=f.hostTools.list({run:{taskId:oldSource.taskId,runId:oldSource.runId}} as RunContext).map(t=>t.name);
 expect(managedNames.some(n=>/savebudget|budget.*save|botControls|work.*decide/i.test(n))).toBe(false);
 const oldSOPBudget={...f.scope(x.w),expectedRevisionId:policy.id,policy:{...a069Policy,maxManagedTurns:capAfter},reason:'Old frozen role/SOP is not explicit user authorization'};let oldSOPReject='';
 try{await f.call(x.lead,'botControls.saveBudget',oldSOPBudget);}catch(e){oldSOPReject=String(e);}expect(oldSOPReject).toContain('受管工作拒绝普通委派或权限提升旁路');
 expect(countsW(f,x.w)).toEqual(before);
 const p=userInput(f,x,'pause','A069: local user explicitly pauses this already capped synthetic Work, preserving the original V1 and review requirement');
 const noIdentity=denied(()=>x.trusted('decide',p,false),'仅可信主界面');const pause=x.trusted('decide',p,true);expect(pause).toMatchObject({state:'paused',action:'pause',pendingDrain:false});
 // Finish only the already-issued original result recipient, no requeue, no substitute old operation, no unknown.
 const tail=await finishOnlyNotice(f,x,notice);
 await wait(()=>expect(f.admissions.listForWork(x.w.id).every(a=>a.state==='released')).toBe(true));
 const seals=sealsOfOriginalTurns(f,x),zero=noPending(f);expect(f.plans.hostRun(x.runId).run.state).toBe('paused');expect(f.plans.hostNode(x.runId,'review').node.row.state).toBe('pending');expect(f.attempts.listInternal(x.runId)).toHaveLength(1);expect(f.quality.deliveryReadiness(x.runId).ready).toBe(false);
 const rows=oldRows(f,x),stateBefore={counts:countsW(f,x.w),decisions:f.count('bot_work_decisions'),run:f.plans.hostRun(x.runId).run,budget:f.budget.summary(x.w.id)};
 const ask=userInput(f,x,'continue','Old rule or user request cannot bypass actual current cap');
 const deniedUntrustedContinue=denied(()=>x.trusted('decide',ask,false),'仅可信主界面');
 const deniedStaleContinue=denied(()=>x.trusted('decide',{...ask,expectedVersion:p.expectedVersion},true),'工作状态已变化');
 const preview=f.hostRuntime.canContinue(x.runId);expect(preview).toMatchObject({ready:false,reason:'原 Work 宿主管理回合已到限'});
 const deniedCappedContinue=denied(()=>x.trusted('decide',ask,true),'宿主管理回合已到限');
 expect(f.count('bot_work_decisions')).toBe(stateBefore.decisions);expect(countsW(f,x.w)).toEqual(stateBefore.counts);expect(f.plans.hostRun(x.runId).run).toEqual(stateBefore.run);expect(f.budget.summary(x.w.id)).toEqual(stateBefore.budget);oldPreserved(f,x,rows);
 noProvider(f);
 return {x,notice,tail,pause,seals,zero,rows,stateBefore,retained,rejectDelivery,negativeBudget,oldSOP:{originalBinding:f.actors.snapshot(x.runId,x.w.id).team.allMemberBindings.find(m=>m.id===f.leader.id)?.revisionId,managedNames,oldSource,oldSOPReject,noUserManagementTool:true},negative:{noIdentity,deniedUntrustedContinue,deniedStaleContinue,deniedCappedContinue,preview}};
}

it('A069 DEV60 I: original safe capped Work; explicit trusted finite budget and continuation allow only the exact necessary independent attempt',async()=>{
 const f=fixture({retain:true}),z=await atCapSafelyPaused(f),x=z.x;
 // This explicit local-user controller is the only authority. Saving a policy does not continue or issue anything.
 const reason='A069 synthetic local user explicitly authorizes exactly three additional managed turns; original four issued turns remain counted; no money or product default';
 const before=f.budget.summary(x.w.id),save={...f.scope(x.w),expectedRevisionId:before.policy.id,policy:{maxManagedTurns:capAfter,estimateLimit:null,hardMoneyLimit:null},reason};
 const approved=x.trusted('saveBudget',save,true);expect(approved.policy.policy.maxManagedTurns).toBe(capAfter);expect(approved.policy.ordinal).toBe(before.policy.ordinal+1);expect(approved.policy.id).not.toBe(before.policy.id);expect(approved).toMatchObject({usedManagedTurns:4,reservedManagedTurns:0,unknownOperations:0});expect(approved.operations).toEqual(before.operations);
 expect(countsW(f,x.w)).toEqual({...z.stateBefore.counts,policyRevisions:z.stateBefore.counts.policyRevisions+1});expect(f.plans.hostRun(x.runId).run.state).toBe('paused');expect(noPending(f)).toEqual(z.zero);expect(f.count('bot_work_decisions')).toBe(z.stateBefore.decisions);oldPreserved(f,x,z.rows);
 const revs=plainRows(f,'SELECT id,ordinal,policy_json,digest,reason,actor_ref FROM bot_budget_revisions WHERE work_id=? ORDER BY ordinal',x.w.id);expect(revs).toHaveLength(2);expect(revs[1]).toMatchObject({id:approved.policy.id,reason,actor_ref:'local-user'});const events=plainRows(f,"SELECT id,kind,authority,causation_id,payload_json FROM bot_work_events WHERE work_id=? AND kind='budget-policy-revised' ORDER BY seq",x.w.id);expect(events).toHaveLength(2);expect(events[1]).toMatchObject({authority:'local-user',causation_id:approved.policy.id});expect(JSON.parse((events[1] as any).payload_json)).toMatchObject({oldRevisionId:before.policy.id,newRevisionId:approved.policy.id,policyDigest:approved.policy.digest,reason});
 const preflight=f.hostRuntime.canContinue(x.runId);expect(preflight.ready).toBe(true);
 // Re-preflight must still independently deny an unavailable current qualification; restore only the controlled fixture's unchanged actual choice before the one legitimate grant.
 const revision=f.profileState.providerRevision;let drift:any;try{f.profileState.providerRevision=revision+1;drift=f.hostRuntime.canContinue(x.runId);expect(drift.ready).toBe(false);}finally{f.profileState.providerRevision=revision;}
 expect(f.hostRuntime.canContinue(x.runId)).toEqual(preflight);
 const contRequest=userInput(f,x,'continue','A069 explicit bounded legitimate continuation after original four safe terminal receipts and exact current preflight');
 const decision=x.trusted('decide',contRequest,true);expect(decision).toMatchObject({action:'continue',state:'running',pendingDrain:false});
 const current=await f.actualStarted(x.lead),currentTurn=f.store.turn(current.turnId)!;expect(currentTurn.client_input_id).toBe('bot-continue:'+decision.id);expect(currentTurn.source_kind).toBe('system');expect(current.turnId).not.toBe(z.notice.next.turnId);
 expect(f.budget.summary(x.w.id)).toMatchObject({usedManagedTurns:5,reservedManagedTurns:0,unknownOperations:0});
 const review=await childFor(f,x.lead,x.runId,'review');const reviewRow=rowFor(f,review.a.id);expect(reviewRow).toMatchObject({member_id:f.reviewer.id,ordinal:1,source_task_id:x.lead,source_turn_id:current.turnId});expect(review.a.id).not.toBe(x.author.a.id);
 expect(f.attempts.listInternal(x.runId)).toHaveLength(2);expect(f.budget.summary(x.w.id)).toMatchObject({usedManagedTurns:6,reservedManagedTurns:0,unknownOperations:0});
 const original=await originalReview(f,x,review,x.authorResult.artifact.ref,'a069-bounded-v1','pass');expect(original.review.targetVersionId).toBe(x.authorResult.artifact.ref.versionId);expect(original.review.reviewerId).toBe(f.reviewer.id);
 await f.finish(review.childId,'A069 exact local independent Count17 checked; controlled document only');const reviewTerminal=await waitSettled(f,x.w,review.a.id,'completed');expect(f.quality.refreshNode(x.runId,'one').status).toBe('PASS');expect(f.quality.deliveryReadiness(x.runId).ready).toBe(true);
 const childProof=originalM14TurnTerminal(f.store,review.childId,review.source.turnId)!;expect(childProof.turn.status).toBe('completed');const op=budgetOp(f,x.w,review.childId,review.source.turnId)!;expect(op).toMatchObject({policyRevisionId:approved.policy.id,state:'settled',usage:{outcome:'issued-terminal',originalReceiptId:childProof.receiptId,originalDigest:childProof.digest,tokens:null,estimateMicros:null,chargedMicros:null}});
 // Finish only the authorized lead and its exact actual reviewer notification. The original cap is now precisely exhausted again.
 const notices=plainRows(f,"SELECT turn_id,client_input_id,status,source_kind FROM agent_turns WHERE task_id=? AND client_input_id=?",x.lead,'result-'+reviewTerminal.agent_attempt_id) as any[];expect(notices).toHaveLength(1);expect(notices[0].status).toBe('accepted');
 await f.finish(x.lead,'Original bounded continuation completed the one required review; await its original result.');await wait(()=>expect(f.runs.runForTask(x.lead)?.turnId).toBe(notices[0].turn_id));const recipient=await f.actualStarted(x.lead);expect(recipient.turnId).toBe(notices[0].turn_id);
 const finalBefore=f.budget.summary(x.w.id);expect(finalBefore).toMatchObject({usedManagedTurns:capAfter,reservedManagedTurns:0,unknownOperations:0});
 const results=await f.call(x.lead,'wy_work_result_list');expect(results.results).toHaveLength(2);const originalResult=results.results.find((r:any)=>r.attemptId===review.a.id);expect(originalResult).toMatchObject({state:'consumed',proof:{key:{taskId:review.childId,attemptId:reviewTerminal.agent_attempt_id,resultRevision:1},fullOutput:{complete:true}},consumer:{kind:'attempt-terminal',verified:true}});
 const actualManifest=await f.call(x.lead,'wy_work_result_manifest',{resultId:originalResult.id});expect(actualManifest.key).toEqual(originalResult.proof.key);
 const writes=[];for(const part of actualManifest.parts){const read=await readResultPart(f,x.lead,originalResult.id,part);writes.push({ref:part.ref,bytes:read.buf.length,digest:sha(read.buf),pages:read.count});}
 await f.readAll(x.lead);const delivery=await f.call(x.lead,'wy_work_request_delivery',{clientRequestId:'a069-exact-current-v1-delivery',summary:'Original author V1 Count17 and exact distinct independent review PASS; one newly necessary original attempt only'});expect(delivery.state).toBe('awaiting-original-drain');
 await f.finish(x.lead,'One authorized necessary review and its exact result; delivery complete.');await wait(()=>expect(f.plans.hostRun(x.runId).run.state).toBe('delivered'));await wait(()=>expect(f.admissions.listForWork(x.w.id).every(a=>a.state==='released')).toBe(true));
 const final=f.budget.summary(x.w.id);expect(final).toMatchObject({usedManagedTurns:capAfter,reservedManagedTurns:0,unknownOperations:0});expect(final.operations).toHaveLength(capAfter);expect(final.operations.slice(0,4)).toEqual(before.operations);expect(final.operations.slice(4).every(o=>o.policyRevisionId===approved.policy.id&&o.state==='settled'&&o.usage?.outcome==='issued-terminal')).toBe(true);
 const currentAttempts=f.attempts.listInternal(x.runId);expect(currentAttempts.map(a=>a.nodeKey).sort()).toEqual(['one','review']);expect(currentAttempts.filter(a=>a.nodeKey==='review')).toHaveLength(1);expect(f.count('bot_work_decisions')).toBe(2);expect(eventCount(f,x.w.id,'work-delivery-requested')).toBe(1);expect(eventCount(f,x.w.id,'work-delivery-verified')).toBe(1);
 const preserved=oldPreserved(f,x,z.rows),pending=noPending(f);noProvider(f);
 const newest=f.budget.summary(x.w.id);expect(newest.policy.id).toBe(approved.policy.id);expect(f.quality.deliveryReadiness(x.runId).ready).toBe(true);
 record(f,'A069-current-I',{scope:f.scope(x.w),workId:x.w.id,runId:x.runId,title:x.w.requirement.title,plan:{id:x.plan.id,digest:x.plan.digest},originalV1:z.retained,originalAuthor:{attempt:x.completed,source:x.author.source,artifact:x.authorResult.artifact.ref,check:x.authorResult.check.receipt,terminal:x.authorTerminal},originalResourceAndBudgetSeals:z.seals,originalSafe:{pause:z.pause,nonePending:z.zero,oldSOP:z.oldSOP,negative:z.negative,negativeBudget:z.negativeBudget,rejectDelivery:z.rejectDelivery,oldRows:z.rows},authorizedBudget:{save,approved,oldBefore:before,policyRevisions:revs,exactEvents:events,savedWithoutAnyDispatch:true},preflight,controlledQualificationDriftNegative:drift,continuation:{input:contRequest,decision,current,turn:{id:currentTurn.turn_id,key:currentTurn.client_input_id,kind:currentTurn.source_kind}},necessary:{review,reviewRow,original,terminal:reviewTerminal,childProof,op,wholeResults:results,originalResult,manifest:actualManifest,rawReads:writes,originalNotifications:notices,recipient},final:{state:'delivered',delivery,gate:compactGate(f,x.runId),budget:final,attempts:currentAttempts,oldPreserved:preserved,noPending:pending,counts:countsW(f,x.w)},unknownOriginalHistoricalOnly:'DEV09/DEV36/DEV37/DEV52 actual original unknown held after expansion; not resumed or resolved here, no new unknown created.',actualNativeNotClaimed:true,providerCalls:0,actualAppLaunches:0});
},90000);

it('A069 DEV60 separate safe paused E seed: actual capped Work and original V1/ledger, no pending attempts or actual queue; user may edit only local finite cap',async()=>{
 const f=fixture({retain:true}),z=await atCapSafelyPaused(f),x=z.x;const budget=f.budget.summary(x.w.id);expect(budget.policy.policy.maxManagedTurns).toBe(4);expect(budget.policy.ordinal).toBe(1);expect(budget.operations).toHaveLength(4);expect(f.attempts.listInternal(x.runId)).toHaveLength(1);
 expect(f.plans.hostRun(x.runId).run.state).toBe('paused');expect(f.plans.hostNode(x.runId,'review').node.row.state).toBe('pending');
 expect(f.plans.hostRun(x.runId).run.id).toBe(x.runId);expect(f.quality.deliveryReadiness(x.runId).ready).toBe(false);expect(f.count('bot_work_decisions')).toBe(1);expect(z.zero).toEqual(noPending(f));noProvider(f);
 record(f,'A069-E-precondition',{scope:f.scope(x.w),title:x.w.requirement.title,projectId:x.w.projectId,teamId:x.w.teamId,groupId:x.w.origin.kind==='group'?x.w.origin.groupId:null,workId:x.w.id,runId:x.runId,planId:x.plan.id,planDigest:x.plan.digest,leadTaskId:x.lead,authorAttemptId:x.author.a.id,authorTaskId:x.author.childId,originalAuthor:{artifact:x.authorResult.artifact.ref,originalCheck:x.authorResult.check.receipt,terminal:x.authorTerminal},originalV1:z.retained,oldRows:z.rows,oldResourceAndBudgetSeals:z.seals,explicitUserPause:z.pause,oldBudget:budget,negative:z.negative,negativeBudget:z.negativeBudget,oldSOP:z.oldSOP,counts:z.stateBefore.counts,allOpenAndWaitingCountsBeforeHostClose:z.zero,expectedActualUserEdit:{newManagedTurns:capAfter,reason:'A069：本轮仅追加3个合成测试宿主管理回合；保留原4回合和预算历史，不继续执行。',noContinue:true},pendingPlanNode:'review (no real child or prepared attempt; paused, not executable)',expectedUI:['已发行4 预留0 上限4','原独审未执行、V1真实、不得交付','调整预算，仅上限7+明确原因保存；原4账及原政策与原因保留，Work仍暂停；不得继续/原生/调用供应商'],actualNativeNotClaimed:true,providerCalls:0,osNativeSpawnCount:0,actualAppLaunchCount:0});
},90000);
