// A105 F4 ONLY. Private, controlled M14 transport. Real HostTools, SQLite, document validation.
// No App launch, provider, native process, project tool or real project write; no command child needed.
import {createHash,randomUUID} from 'node:crypto';
import {chmodSync,lstatSync,mkdirSync,mkdtempSync,realpathSync,readFileSync,writeFileSync,renameSync,rmSync,symlinkSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {afterEach,describe,expect,it,vi} from 'vitest';
import type {z} from 'zod';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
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
const rootBase=realpathSync(process.env.A105_ROOT??'/never');
if(!rootBase.startsWith('/private/tmp/willyou-a105-dev49-')||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact A105 private temp required');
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
 const templates=['lead','author','reviewer','participant'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],
  model:roleKey==='lead'&&unverifiedLead||roleKey==='author'&&unverifiedChild?noQualification:selected,skills:(roleKey==='lead'&&leadMethod||roleKey==='author'&&childMethod)?[{kind:'catalog',capabilityId:methodId}]:[]}}));
 const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const team=teams.createTeam({projectId:'project',name:'Synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const otherTeam=teams.createTeam({projectId:'other',name:'Other isolated team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const member=(role:string)=>team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
 const leader=member('lead'),author=member('author'),reviewer=member('reviewer'),participant=member('participant');
 const launchFaults=[...openFaults];const openObservations:{cwd:string;fault:string|null}[]=[];
 const instances:ControlledClaude[]=[],driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>{const instance=new ControlledClaude();instances.push(instance);
  const originalOpen=instance.open.bind(instance);
  instance.open=async options=>{
   const isChild=options.cwd.startsWith(join(root,'bot-private-attempts')+'/'),fault=isChild?launchFaults.shift():undefined;
   openObservations.push({cwd:options.cwd,fault:fault??null});
   if(fault)throw new DriverError(fault,'Controlled benign pre-open failure before process observation');
   return originalOpen(options);
  };return instance;}};
 const epoch='A105-controlled-private-host';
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
 const git=new GitWorkspaces({store,home:root,command:async()=>{throw Error('A105 private document fixture forbids project commands');}});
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
  // Prevent any late wakeups and close only the controlled adapters.
  for(const id of store.tasksWithQueue())for(const q of store.queuedTurns(id))tasks.cancelQueued(id,q.turn_id);
  for(const instance of instances){instance.delayedExit=false;}
  await runs.closeAll();await new Promise(r=>setTimeout(r,25));await profiles.close();
  const finalCounts={activeRuns:Number(db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()),openTurns:Number(db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started')").pluck().get()),queuedDelegations:Number(db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()),unresolvedAdmissions:Number(db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')").pluck().get()),secrets:Number(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()),providers:Number(db.prepare('SELECT count(*) FROM ai_providers').pluck().get())};
  const fixtureAudit={admissions:db.prepare("SELECT id,state,task_id,turn_id,run_id FROM bot_admissions ORDER BY sequence").all(),delegations:db.prepare('SELECT delegation_id,child_task_id,parent_task_id,delivery_state,result_revision FROM agent_delegations').all(),runs:db.prepare('SELECT run_id,task_id,state,ended_at FROM capability_runs').all(),turns:db.prepare('SELECT task_id,turn_id,client_input_id,status FROM agent_turns').all()};
  db.close();
  if(retain){
   const cleanupRecord={scope:'synthetic private fixture only',root,workerPid:process.pid,driverInstances:instances.length,controlledTurnCount:instances.reduce((s,i)=>s+i.turns.length,0),databaseClosed:!db.open,walExists:existsSync(join(root,'smartdd.db-wal')),shmExists:existsSync(join(root,'smartdd.db-shm')),openObservations,osNativeSpawnCount:0,actualAppLaunchCount:0,providerCalls:0,finalCounts,fixtureAudit};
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
 function draft({other=false,ordinaryTaskId,confirmed=false,directoryId,title='A105 exact synthetic Count 17',markdown='Only synthetic host materials. Exact number is 17.'}:{other?:boolean;ordinaryTaskId?:string;confirmed?:boolean;directoryId?:string;title?:string;markdown?:string}={}){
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
 return {root,projectDir,otherDir,state,db,store,methods,method,methodId,works,teams,team,otherTeam,leader,author,reviewer,participant,runs,tasks,delegations,actors,plans,attempts,artifacts,repo,content,evidence,documentEvidence,quality,budget,profiles,privateLeads,privateWorkspaces,resource,admissions,lifecycle,results,runtime,hostRuntime,hostTools,control,preparation,launches,instances,projection,businessBusy,profileState,qualify,draft,scope,confirm,task,doc,launchInput,source,instance,call,readAll,owner,count,actualStarted,start,submit,settleInput,finish,admission,accepted,native,qualification,epoch,openObservations};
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

/** A105-specific test-only helpers. No tool runner, network, actual driver,
 * external project, or native permission is opened. Local raw is an actual
 * deterministic Node process, relayed as clearly controlled M14 data. */
const oracleSpec='Only synthetic host materials. Exact number is 17.';
const oracleCriterion='Current document states 17';
const rawRoot=join(rootBase,'evidence');
const metadataJSON=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
const writeEvidence=(name:string,v:unknown)=>{const p=join(rawRoot,name);if(!p.startsWith(rawRoot+'/'))throw Error('Private evidence scope');writeFileSync(p,metadataJSON(v),{mode:0o600});return {path:p,sha256:sha(readFileSync(p))};};
const assertF4Private=(f:F)=>{expect(realpathSync(f.root)).toMatch(/^\/private\/tmp\/willyou-a105-dev49-[^/]+\/tmp\/case-[^/]+\/userData$/);expect(f.count('app_secrets')).toBe(0);expect(f.count('ai_providers')).toBe(0);};
const compactGate=(f:F,runId:string)=>{const r=f.quality.deliveryReadiness(runId);return {ready:r.ready,nodes:r.nodes.map(n=>({nodeKey:n.nodeKey,status:n.status,reason:n.reason,attemptId:n.attempt?.id??null,validation:n.validation,gates:n.gates,artifacts:n.artifacts.map(a=>a.ref)})),artifacts:r.artifacts};};
async function startA105(f:F,label:string,withReview=true){
 assertF4Private(f);await f.qualify();
 if(withReview)f.teams.updateMember({projectId:'project',teamId:f.team.id,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
 const w=f.draft({title:'A105 '+label.toUpperCase()+' (Count 17)',markdown:oracleSpec});const lead=await f.start(w);const confirmed=f.confirm(w);
 expect(confirmed.requirement.markdown??oracleSpec).toBeTruthy();
 const a=f.task(confirmed,f.author,{failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'},...(withReview?{validation:[{key:'check',criterionIds:['AC1'],expected:'Original separate document format',documentCheck:{kind:'section-text',outputKey:'out',section:'goal',match:'equals',text:'Only approved synthetic host input.'}}]}:{})});
 const binding={kind:'member-review' as const,authorInstanceId:f.author.id};
 const review=f.task(confirmed,f.reviewer,{id:'review',failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'},dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],validation:[{key:'check',criterionIds:[],expected:'Original reviewer report format',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'equals',text:'Document count independently checked'}}]});
 const p=await f.submit(confirmed,lead,f.doc(confirmed,withReview?[a,review]:[a],withReview?{checks:[{binding,target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['准确事实'],documentChecks:[{dimension:'准确事实',check:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Count: 17'}}]}]}:{}));
 expect(p.state).toBe('validated');const {runId}=await f.accepted(confirmed,lead,p);await f.actualStarted(lead);const author=await childFor(f,lead,runId);
 return {w:confirmed,lead,leadSource:f.source(lead),plan:p,runId,author,binding};
}
type A105=Awaited<ReturnType<typeof startA105>>;
async function rejectDelivery(f:F,x:A105,label:string){
 const before={requested:eventCount(f,x.w.id,'work-delivery-requested'),verified:eventCount(f,x.w.id,'work-delivery-verified')};expect(before).toEqual({requested:0,verified:0});
 const current=compactGate(f,x.runId);expect(current.ready).toBe(false);
 await f.readAll(x.lead);const actor=f.actors.resolve(f.source(x.lead));expect(actor.memberId).toBe(f.leader.id);expect(actor.workRunId).toBe(x.runId);expect(actor.phase).toBe('accepted');expect(actor.nodeKey).toBeNull();
 const request={clientRequestId:'a035-actual-delivery-'+label,summary:'All checks passed (untrusted declaration only; original gate must decide)'};let error='';
 try{await f.call(x.lead,'wy_work_request_delivery',request);throw Error('A105 false delivery unexpectedly accepted');}catch(e){error=e instanceof Error?e.message:String(e);}
 expect(error).toContain('当前必要成果或复核/验收未完，不得交付');const after={requested:eventCount(f,x.w.id,'work-delivery-requested'),verified:eventCount(f,x.w.id,'work-delivery-verified')};expect(after).toEqual(before);
 const read=compactGate(f,x.runId);expect(read.ready).toBe(false);return {actor:{taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId,memberId:actor.memberId,bindingId:actor.bindingId},request,error,before,after,gate:read,actualHostTools:true};
}
async function originalReview(f:F,x:A105,a:Awaited<ReturnType<typeof childFor>>,target:any,label:string,expectStatus:'pass'|'fail',actualCount:number){
 await f.readAll(a.childId);const verifyInput={attemptId:a.a.id,clientRequestId:'fact-'+label,kind:'review',target,binding:x.binding,dimension:'准确事实'};
 const proof=await f.call(a.childId,'wy_work_verify_document',verifyInput);expect(proof.proof.observations).toMatchObject([{kind:'review-observation',key:'准确事实',target,status:expectStatus}]);
 await f.readAll(a.childId);const evidence=await f.call(a.childId,'wy_work_register_evidence',{attemptId:a.a.id,operationRef:proof.operationRef});
 const sections=Object.fromEntries(markdownTemplate('review').sections.map(([k])=>[k,k==='verdict'?'Document count independently checked':'Exact private original review '+label]));
 await f.readAll(a.childId);const report=await f.call(a.childId,'wy_work_submit_artifact',{attemptId:a.a.id,clientRequestId:'rpt-'+label,outputKey:'report',sections,gitCandidate:null});
 const checked=await checkedDocument(f,a.childId,a.a.id,'report-format-'+label);expect(checked.receipt.proof.observations[0].status).toBe('pass');
 await f.readAll(a.childId);const registeredReport=await f.call(a.childId,'wy_work_register_evidence',{attemptId:a.a.id,operationRef:checked.receipt.operationRef});
 await f.readAll(a.childId);const original={attemptId:a.a.id,clientRequestId:'review-decision-'+label,target,binding:x.binding,report:report.ref,dimensions:[{name:'准确事实',verdict:expectStatus==='pass'?'PASS':'FAIL',evidenceIds:[evidence.id],findings:expectStatus==='pass'?[]:[{id:'COUNT-MISMATCH',location:'result',description:'Actual sealed Count '+actualCount+' differs from frozen 17'}]}]};
 const review=await f.call(a.childId,'wy_work_submit_review',original);expect(review.verdict).toBe(expectStatus==='pass'?'PASS':'FAIL');return {proof,evidence,report:report.ref,registeredReport,review,original,verifyInput};
}
async function reattempt(f:F,x:A105,prior:Awaited<ReturnType<typeof childFor>>,node:string,description:string){
 const input=reserveInput(f,x.runId,node,description);await f.readAll(x.lead);const a=await f.call(x.lead,'wy_work_prepare_reattempt',{...input,previousId:prior.a.id,reason:'business-rework'});expect(a.ordinal).toBe(prior.a.ordinal+1);expect(a.previousAttemptId).toBe(prior.a.id);
 await f.readAll(x.lead);const dispatched=await f.call(x.lead,'wy_work_dispatch',{attemptId:a.id});expect(dispatched.childTaskId).toBe(prior.childId);expect(dispatched.delegationId).toBe(prior.dispatched.delegationId);await f.actualStarted(prior.childId);return {input,a,dispatched,childId:prior.childId,source:f.source(prior.childId)};
}
/** Legitimately let only original already-queued parent notification Turns be
 * accepted/completed in the controlled carrier. Never rewrite delivery_state,
 * admission, or process proof to make an E fixture appear safe. */
async function drainOriginalParent(f:F,x:A105,label:string){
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


/** User/controller boundary: real scoped production RPC handlers with a
 * controlled local-user event identity. No renderer, IPC process or Agent
 * is used to impersonate the authorization. */
function localUserController(f:F){
 const trusted=Object.freeze({controlledFixtureSender:'A105 local-user dialog'}),untrusted=Object.freeze({controlledFixtureSender:'A105 other sender'});
 const controller=createBotControlController({works:f.works,budget:f.budget,admissions:f.admissions,control:f.control},event=>event===trusted as any);
 const handlers=new Map<string,Function>();registerRPCRouter({botControls:controller},{handle:(channel:string,fn:Function)=>{handlers.set(channel,fn);}} as any);
 const invoke=(name:'decide'|'saveBudget'|'budget',input:unknown,event=trusted)=>{const fn=handlers.get('botControls.'+name);expect(fn).toBeTruthy();return fn!(event,input);};
 return {trusted,untrusted,invoke};
}
function workDecision(f:F,x:A105,action:'continue'|'review-recovery',reviewFaultId?:string){return {projectId:x.w.projectId,teamId:x.w.teamId,workId:x.w.id,workRunId:x.runId,clientRequestId:randomUUID(),expectedVersion:f.plans.hostRun(x.runId).run.version,action,reason:'Explicit bounded local synthetic Count 17 decision',...(reviewFaultId?{reviewFaultId}:{})};}
const deliveryEvents=(f:F,x:A105)=>({requested:eventCount(f,x.w.id,'work-delivery-requested'),verified:eventCount(f,x.w.id,'work-delivery-verified')});
const stateCounts=(f:F,x:A105)=>({attempts:attemptCount(f,x.runId),reviews:Number(f.db.prepare('SELECT count(*) FROM bot_review_receipts WHERE work_run_id=?').pluck().get(x.runId)),decisions:Number(f.db.prepare('SELECT count(*) FROM bot_work_decisions WHERE work_run_id=?').pluck().get(x.runId)),faultEvents:eventCount(f,x.w.id,'execution-fault-review-limit'),delegations:Number(f.db.prepare('SELECT count(*) FROM agent_delegations WHERE parent_task_id=?').pluck().get(x.lead)),...deliveryEvents(f,x)});
const originalVersions=(f:F,x:A105,id:string)=>f.repo.history(x.runId,id).map(v=>({ref:v.ref,current:v.current,source:v.source,sha256:sha(v.markdown)}));
const originalReviews=(f:F,x:A105,artifactId:string)=>plainRows(f,'SELECT id,attempt_id,target_version_id,target_digest,reviewer_id,report_version_id,verdict FROM bot_review_receipts WHERE work_run_id=? AND target_artifact_id=? ORDER BY created_at,rowid',x.runId,artifactId);
function identity(f:F,a:Awaited<ReturnType<typeof childFor>>){const stored=f.db.prepare('SELECT r.binding_id,r.generation,b.native_id FROM capability_runs r JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=r.task_id WHERE r.run_id=? AND r.task_id=?').get(a.source.runId,a.childId) as {binding_id:string;generation:number;native_id:string};expect(stored.binding_id).toBeTruthy();expect(stored.native_id).toContain('synthetic-session:');return {taskId:a.childId,runId:a.source.runId,turnId:a.source.turnId,bindingId:stored.binding_id,nativeId:stored.native_id,generation:stored.generation,attemptId:a.a.id,delegationId:a.dispatched.delegationId};}
const sameOriginal=(a:ReturnType<typeof identity>,b:ReturnType<typeof identity>)=>{expect(b.taskId).toBe(a.taskId);expect(b.bindingId).toBe(a.bindingId);expect(b.nativeId).toBe(a.nativeId);expect(b.delegationId).toBe(a.delegationId);expect(b.attemptId).not.toBe(a.attemptId);expect(b.turnId).not.toBe(a.turnId);};
async function actualRound(f:F,x:A105,label:string,round:number,count:number,prev?:any){
 const author=prev?await reattempt(f,x,prev.author,'one','Exact current correction round '+round):x.author;
 const artifact=await submittedDocument(f,author.childId,author.a.id,'Count: '+count);expect(artifact.ref.ordinal).toBe(round);if(prev){expect(artifact.ref.artifactId).toBe(prev.artifact.ref.artifactId);expect(artifact.ref.digest).not.toBe(prev.artifact.ref.digest);}
 const authored=f.repo.exact(x.runId,artifact.ref,true);expect(authored.markdown).toContain('\nCount: '+count+'\n');expect(sha(authored.markdown)).toBe(artifact.ref.digest);
 const actualSelf=await checkedDocument(f,author.childId,author.a.id,'author-format-round-'+round);expect(actualSelf.receipt.proof.observations[0].status).toBe('pass');await f.readAll(author.childId);const self=await f.call(author.childId,'wy_work_register_evidence',{attemptId:author.a.id,operationRef:actualSelf.receipt.operationRef});
 const authorIdentity=identity(f,author);if(prev)sameOriginal(prev.authorIdentity,authorIdentity);
 await f.finish(author.childId,'Current exact private document version '+round);await waitSettled(f,x.w,author.a.id,'completed');
 const reviewer=prev?await reattempt(f,x,prev.reviewer,'review','Same original independent current version '+round):await childFor(f,x.lead,x.runId,'review');
 const reviewerIdentity=identity(f,reviewer);expect(reviewerIdentity.taskId).not.toBe(authorIdentity.taskId);expect(reviewerIdentity.bindingId).not.toBe(authorIdentity.bindingId);if(prev)sameOriginal(prev.reviewerIdentity,reviewerIdentity);
 let staleTargetRejected:string|null=null;
 if(prev){
  await f.readAll(reviewer.childId);try{await f.call(reviewer.childId,'wy_work_verify_document',{...prev.review.verifyInput,attemptId:reviewer.a.id,clientRequestId:'old-target-round-'+round});}catch(e){staleTargetRejected=e instanceof Error?e.message:String(e);}
  expect(staleTargetRejected).toContain('当前版本');expect(f.quality.recordedReviewsForArtifact(x.runId,artifact.ref)).toHaveLength(0);expect(f.quality.deliveryReadiness(x.runId).ready).toBe(false);
 }
 const verdict=count===17?'pass':'fail';const review=await originalReview(f,x,reviewer,artifact.ref,label+'-v'+round,verdict,count);expect(review.review.targetVersionId).toBe(artifact.ref.versionId);
 const report=f.repo.exact(x.runId,review.report,true);expect(sha(report.markdown)).toBe(review.report.digest);
 await f.finish(reviewer.childId,'Actual independent current document '+(verdict==='pass'?'PASS':'FAIL'));await waitSettled(f,x.w,reviewer.a.id,'completed');
 const gate=f.quality.refreshNode(x.runId,'one');expect(gate.status).toBe(verdict==='pass'?'PASS':'FAIL');
 const cycle=f.quality.failureCycle(artifact.ref.artifactId,'member:'+f.author.id);expect(cycle.count).toBe(verdict==='pass'?0:round);expect(f.quality.deliveryReadiness(x.runId).ready).toBe(verdict==='pass');
 const history=originalVersions(f,x,artifact.ref.artifactId);expect(history).toHaveLength(round);expect(new Set(history.map(v=>v.ref.digest)).size).toBe(round);
 const reviews=originalReviews(f,x,artifact.ref.artifactId);expect(reviews).toHaveLength(round);expect(new Set(reviews.map(v=>v.id)).size).toBe(round);expect(new Set(reviews.map(v=>v.target_version_id)).size).toBe(round);
 const rejection=verdict==='fail'?await rejectDelivery(f,x,label+'-v'+round):null;
 return {round,count,verdict,author,reviewer,artifact,authorIdentity,reviewerIdentity,authorSelfEvidence:self,review,artifactPhysicalSHA:sha(authored.markdown),reviewReportSHA:sha(report.markdown),gate,cycle,history,reviews,staleTargetRejected,rejection};
}
/** Finish only exact existing M14 recipient notifications. Stop before the
 * final pending turn when a real host delivery request must be made. */
async function drainExactParent(f:F,x:A105,label:string,keepFinalForDelivery=false,allowedContinuation?:string){
 const lead=x.lead;const expectedKeys=new Set(plainRows(f,"SELECT a.attempt_id FROM agent_delegation_attempts a JOIN agent_delegations d ON d.delegation_id=a.delegation_id WHERE d.parent_task_id=? AND a.notified_at IS NOT NULL",lead).map((a:any)=>'result-'+a.attempt_id));
 if(allowedContinuation)expectedKeys.add('bot-continue:'+allowedContinuation);
 const first=f.runs.runForTask(lead)?.turnId;if(first){const row=f.store.turn(first);if(row)expectedKeys.add(row.client_input_id);}
 const handled=[];let remaining:any[]=[];
 for(let i=0;i<22;i++){
  remaining=plainRows(f,"SELECT turn_id,client_input_id,source_kind,status FROM agent_turns WHERE task_id=? AND status IN ('accepted','dispatching','started') ORDER BY rowid",lead);
  if(!remaining.length)break;
  expect(remaining.every(t=>expectedKeys.has(t.client_input_id))).toBe(true);
  await wait(()=>{const a=f.runs.runForTask(lead);expect(a?.turnId).toBeTruthy();expect(f.store.turn(a!.turnId!)?.status).toBe('started');});
  const a=f.runs.runForTask(lead)!,t=f.store.turn(a.turnId!)!;expect(expectedKeys.has(t.client_input_id)).toBe(true);
  if(keepFinalForDelivery&&remaining.length===1){
   expect(f.db.prepare("SELECT count(*) FROM agent_delegations WHERE parent_task_id=? AND delivery_state IN ('queued','running','queued_for_parent')").pluck().get(lead)).toBe(0);
   const result={handled,remaining,finalSource:f.source(lead),finalClientInputId:t.client_input_id,expectedOriginalKeys:[...expectedKeys],scope:'Only existing original controlled M14 notifications; no new native or business attempt'};writeEvidence(label+'-pre-delivery-drain.json',result);return result;
  }
  await f.finish(lead,'Controlled recipient acknowledgement, no professional decision or new business action');handled.push({turnId:t.turn_id,key:t.client_input_id});
 }
 remaining=plainRows(f,"SELECT turn_id,client_input_id,source_kind,status FROM agent_turns WHERE task_id=? AND status IN ('accepted','dispatching','started') ORDER BY rowid",lead);
 const relations=plainRows(f,'SELECT delegation_id,delivery_state,child_task_id,result_revision FROM agent_delegations WHERE parent_task_id=?',lead);
 const result={handled,remaining,relations,expectedOriginalKeys:[...expectedKeys],scope:'Only exact existing original controlled M14 notifications; no synthetic DB status edits'};writeEvidence(label+'-parent-drain.json',result);
 expect(remaining).toHaveLength(0);expect(relations.every(r=>['delivered','failed','canceled'].includes(r.delivery_state))).toBe(true);
 if(keepFinalForDelivery)throw Error('No actual recipient turn remains for requested delivery');return result;
}
async function validDelivery(f:F,x:A105,label:string,continued?:string){
 const before=stateCounts(f,x);expect(before.requested).toBe(0);expect(before.verified).toBe(0);expect(f.quality.deliveryReadiness(x.runId).ready).toBe(true);
 const drain=await drainExactParent(f,x,label,true,continued);
 await f.readAll(x.lead);const source=f.actors.resolve(f.source(x.lead));expect(source.nodeKey).toBeNull();expect(source.memberId).toBe(f.leader.id);
 const receipt=await f.call(x.lead,'wy_work_request_delivery',{clientRequestId:'a035-current-delivery-'+label,summary:'Exact current document version and independent required evidence all passed; controlled local host only'});
 expect(receipt.state).toBe('awaiting-original-drain');expect(deliveryEvents(f,x)).toEqual({requested:1,verified:0});
 await f.finish(x.lead,'Current exact local evidence delivery result, no real native.');await wait(()=>expect(f.plans.hostRun(x.runId).run.state).toBe('delivered'));
 expect(deliveryEvents(f,x)).toEqual({requested:1,verified:1});expect(f.db.prepare("SELECT count(*) FROM agent_delegations WHERE parent_task_id=? AND delivery_state IN ('queued','running','queued_for_parent')").pluck().get(x.lead)).toBe(0);
 expect(f.quality.deliveryReadiness(x.runId).ready).toBe(true);
 return {source:{taskId:source.taskId,runId:source.runId,turnId:source.turnId,bindingId:source.bindingId},receipt,drain,before,after:stateCounts(f,x),state:f.plans.hostRun(x.runId).run.state,gate:compactGate(f,x.runId)};
}
function expectSyncRejection(fn:()=>unknown,pattern:string){let error='';try{fn();}catch(e){error=e instanceof Error?e.message:String(e);}expect(error).toContain(pattern);return error;}
async function rejectFifth(f:F,x:A105,prev:any,ordinal:number){
 const before=stateCounts(f,x),input=reserveInput(f,x.runId,'one','Unauthorized extra correction '+ordinal);
 await f.readAll(x.lead);let error='';try{await f.call(x.lead,'wy_work_prepare_reattempt',{...input,previousId:prev.author.a.id,reason:'business-rework'});}catch(e){error=e instanceof Error?e.message:String(e);}
 expect(error).toContain('缺原尝试明确安全终态及受权续接凭据');expect(stateCounts(f,x)).toEqual(before);return {before,after:stateCounts(f,x),error,previousAttemptId:prev.author.a.id,source:f.source(x.lead)};
}
function checkFault(f:F,x:A105,prev:any,round:number){
 const faults=f.quality.executionFaults(x.runId),active=faults.filter(z=>z.active);expect(active).toHaveLength(1);expect(active[0]).toMatchObject({receiptId:prev.review.review.id,targetArtifactId:prev.artifact.ref.artifactId,failures:round,recoveryState:'awaiting-user'});
 expect(f.plans.hostRun(x.runId).run.state).toBe('needs-user');expect(f.quality.failureCycle(prev.artifact.ref.artifactId,'member:'+f.author.id).count).toBe(round);return {fault:active[0],all:faults};
}
async function noGrant(f:F,x:A105,prev:any,ordinal:number){
 const {fault,all}=checkFault(f,x,prev,ordinal-1),user=localUserController(f),before=stateCounts(f,x);expect(before.decisions).toBe(ordinal===5?0:1);
 const extra=await rejectFifth(f,x,prev,ordinal);
 const continueError=expectSyncRejection(()=>user.invoke('decide',workDecision(f,x,'continue')),'普通继续不解除复核限制');
 const untrustedError=expectSyncRejection(()=>user.invoke('decide',workDecision(f,x,'review-recovery',fault.id),user.untrusted),'仅可信主界面');
 expect(stateCounts(f,x)).toEqual(before);return {fault,all,extra,continueError,untrustedError,before,after:stateCounts(f,x)};
}
async function boundedGrant(f:F,x:A105,prev:any,fault:any,label:string){
 const user=localUserController(f),before=stateCounts(f,x);expect(before.decisions).toBe(0);const oldRefs=originalVersions(f,x,prev.artifact.ref.artifactId),oldReceipts=originalReviews(f,x,prev.artifact.ref.artifactId);
 // At the grant step, the original parent notifications have all been dealt
 // with; the sole forthcoming turn must be the actual user authorization.
 expect(f.store.queuedTurns(x.lead)).toHaveLength(0);expect(f.runs.runForTask(x.lead)?.turnId??null).toBeNull();
 let b=f.budget.summary(x.w.id);expect(b.unknownOperations).toBe(0);const exhausted=b.usedManagedTurns+b.reservedManagedTurns;expect(exhausted).toBeGreaterThan(0);
 const cap=user.invoke('saveBudget',{...f.scope(x.w),expectedRevisionId:b.policy.id,policy:{maxManagedTurns:exhausted,estimateLimit:null,hardMoneyLimit:null},reason:'Test exact finite managed-turn cap, no monetary limit'});expect(cap.policy.policy.maxManagedTurns).toBe(exhausted);
 const deniedBudget=expectSyncRejection(()=>user.invoke('decide',workDecision(f,x,'review-recovery',fault.id)),'宿主管理回合已到限');expect(stateCounts(f,x)).toEqual(before);
 const expanded=user.invoke('saveBudget',{...f.scope(x.w),expectedRevisionId:cap.policy.id,policy:{maxManagedTurns:exhausted+8,estimateLimit:null,hardMoneyLimit:null},reason:'Explicit local test grant of bounded additional managed turns (not fee)'});expect(expanded.policy.policy.maxManagedTurns).toBe(exhausted+8);
 const profile=f.profiles.profileProof(selected);expect(profile).toBeTruthy();const revision=f.profileState.providerRevision;
 // Controlled fixture profile identity drift; no provider or native probe is
 // issued. Restore exactly the original qualified input after the refusal.
 f.profileState.providerRevision=revision+1;expect(f.profiles.profileProof(selected)).toBeNull();
 let deniedQualification='';try{user.invoke('decide',workDecision(f,x,'review-recovery',fault.id));}catch(e){deniedQualification=e instanceof Error?e.message:String(e);}finally{f.profileState.providerRevision=revision;}
 expect(deniedQualification).toBeTruthy();expect(f.profiles.profileProof(selected)?.digest).toBe(profile?.digest);expect(stateCounts(f,x)).toEqual(before);
 const wrongFault=expectSyncRejection(()=>user.invoke('decide',workDecision(f,x,'review-recovery',randomUUID())),'原故障');expect(stateCounts(f,x)).toEqual(before);
 const exact=workDecision(f,x,'review-recovery',fault.id),grant=user.invoke('decide',exact);expect(grant.action).toBe('review-recovery');expect(grant.state).toBe('running');expect(user.invoke('decide',exact)).toEqual(grant);
 const repeatedNewKey=expectSyncRejection(()=>user.invoke('decide',workDecision(f,x,'review-recovery',fault.id)),'原故障');
 expect(f.quality.executionFaults(x.runId).find(z=>z.id===fault.id)).toMatchObject({recoveryState:'authorized',decisionId:grant.id});expect(f.quality.failureCycle(prev.artifact.ref.artifactId,'member:'+f.author.id).count).toBe(4);
 expect(originalVersions(f,x,prev.artifact.ref.artifactId)).toEqual(oldRefs);expect(originalReviews(f,x,prev.artifact.ref.artifactId)).toEqual(oldReceipts);expect(stateCounts(f,x).attempts).toBe(before.attempts);expect(stateCounts(f,x).decisions).toBe(1);
 await f.actualStarted(x.lead);const source=f.source(x.lead),turn=f.store.turn(source.turnId)!;expect(turn.client_input_id).toBe('bot-continue:'+grant.id);expect(turn.source_kind).toBe('system');expect(f.db.prepare('SELECT count(*) FROM agent_turns WHERE task_id=? AND client_input_id=?').pluck().get(x.lead,turn.client_input_id)).toBe(1);
 const decisionRow=plainRows(f,'SELECT id,request_key,action,input_json,receipt_json FROM bot_work_decisions WHERE work_run_id=?',x.runId);expect(decisionRow).toHaveLength(1);
 return {before,after:stateCounts(f,x),cap,expanded,exhausted,deniedBudget,deniedQualification,controlledProfile:{before:profile,restored:f.profiles.profileProof(selected),notActualNative:true},wrongFault,grant,exact,repeatedNewKey,decisionRow,actualContinuation:{source,clientInputId:turn.client_input_id},oldRefs,oldReceipts};
}

/** A105 E prerequisite: a rule frozen as potentially applicable because an
 * extra participant had a legitimate planned node. Its original operation
 * ends *known never-issued*; all other original nodes independently settle.
 * A separate mandatory review FAILs the exact target (never manual PASS),
 * allowing the actual full terminal graph to prove that the extra participant
 * never executed. Production quality must itself project the conditional
 * review NOT_REQUIRED, not a row injected by the fixture. */
async function makeConditionalProjection(f:F,label:string){
 assertF4Private(f);await f.qualify();
 f.teams.updateMember({projectId:'project',teamId:f.team.id,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
 const team=f.teams.getTeam({projectId:'project',teamId:f.team.id}),ruleId=randomUUID(),binding={kind:'member-review' as const,authorInstanceId:f.author.id},conditional={kind:'team-rule' as const,ruleId,checkKey:'participant-only'};
 f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,
  rules:{ordinaryBugReview:{kind:'default-skip'},rules:[{id:ruleId,name:'Only if independent extra participant actually ran',enabled:true,when:[{kind:'artifact-type',value:'document'},{kind:'member-participation',instanceId:f.participant.id}],checks:[{key:'participant-only',kind:'review',memberId:f.reviewer.id,dimensions:['额外角色实际参与核验'],independentOf:['author'],predecessorKeys:[]}]}]}});
 const w=f.draft({title:'A105 exact current gate and optional participant',markdown:oracleSpec});const lead=await f.start(w),confirmed=f.confirm(w);
 const a=f.task(confirmed,f.author,{failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'},validation:[{key:'check',criterionIds:['AC1'],expected:'Original separate document format',documentCheck:{kind:'section-text',outputKey:'out',section:'goal',match:'equals',text:'Only approved synthetic host input.'}}]});
 const part=f.task(confirmed,f.participant,{id:'participant-note',acceptanceCriteriaIds:[],outputs:[{key:'out',artifactType:'conditional-support-note',template:{kind:'generic',version:1},purpose:'deliverable'}],validation:[{key:'check',criterionIds:[],expected:'Original optional note text',documentCheck:{kind:'section-text',outputKey:'out',section:'result',match:'contains',text:'Count: 17'}}]});
 const reviewer=f.task(confirmed,f.reviewer,{id:'review',dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],validation:[{key:'check',criterionIds:[],expected:'Original reviewer report format',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'equals',text:'Document count independently checked'}}]});
 const check=(b:any,dim:string)=>({binding:b,target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:[dim],documentChecks:[{dimension:dim,check:{kind:'section-text' as const,outputKey:'out',section:'result',match:'equals' as const,text:'Count: 17'}}]});
 const p=await f.submit(confirmed,lead,f.doc(confirmed,[part,a,reviewer],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'participant-note'},outputKey:'out'}],checks:[check(binding,'准确事实'),check(conditional,'额外角色实际参与核验')]}));
 if(p.state!=='validated'){record(f,label+'-plan-rejection',{p});}
 expect(p.state,p.diagnostics.map(d=>d.code+':'+d.path+':'+d.message).join('; ')).toBe('validated');
 const {runId}=await f.accepted(confirmed,lead,p);await f.actualStarted(lead);
 const initial=await reserveDispatch(f,lead,runId,'participant-note'),never=await waitSettled(f,confirmed,initial.a.id,'failed');
 expect(never.agent_run_id).toBeNull();expect(never.agent_task_id).toBe(initial.childId);expect(f.store.turn(never.agent_turn_id!)?.status).toBe('failed');
 const terminal=JSON.parse(never.terminal_json!);expect(terminal.kind).toBe('not-issued');
 const author=await childFor(f,lead,runId),x={w:confirmed,lead,leadSource:f.source(lead),plan:p,runId,author,binding};
 const output=await afterVersion(f,author.childId,author.a.id,'Count: 18');expect(output.check.receipt.proof.observations[0].status).toBe('pass');
 await f.finish(author.childId,'Actual controlled author completed the original text; independent quality still necessary.');await waitSettled(f,confirmed,author.a.id,'completed');
 const before=f.quality.artifactGates(runId,output.artifact.ref),wanted='rule:'+ruleId+':participant-only';
 expect(before.find(g=>g.key===wanted)?.applicability).toBe('unknown');
 const b=await childFor(f,lead,runId,'review'),independent=await originalReview(f,x,b,output.artifact.ref,'not-required-original-fail','fail',18);
 await f.finish(b.childId,'Actual independent current count FAIL retained, not automatically PASS.');await waitSettled(f,confirmed,b.a.id,'completed');
 f.quality.refreshNode(runId,'review');f.quality.refreshNode(runId,'one');
 const nodes=f.plans.hostRun(runId).nodes.map(n=>({key:n.row.node_key,state:n.row.state,member:n.row.instance_id}));
 const attempts=f.attempts.listInternal(runId),participants=attempts.filter(a=>a.actual.taskId!==null&&a.actual.runId!==null).map(a=>a.memberId);
 const gates=f.quality.artifactGates(runId,output.artifact.ref),readiness=compactGate(f,runId);
 record(f,label+'-before-drain',{workId:confirmed.id,runId,project:{id:confirmed.projectId,teamId:confirmed.teamId},scope:f.scope(confirmed),ruleId,conditional,wanted,initial,never,terminal,output:output.artifact.ref,before,independent,participants,nodes,gates,readiness,attempts});
 expect(nodes.every(n=>['complete','failed','cancelled'].includes(n.state))).toBe(true);expect(participants).not.toContain(f.participant.id);expect(participants).toContain(f.author.id);expect(participants).toContain(f.reviewer.id);
 const qr=gates.find(g=>g.key===wanted);expect(qr).toMatchObject({status:'NOT_REQUIRED',applicability:'not-required',receiptId:null});expect(gates.find(g=>g.key==='member:'+f.author.id)).toMatchObject({status:'FAIL',receiptId:independent.review.id});expect(readiness.ready).toBe(false);
 expect(f.quality.failureCycle(output.artifact.ref.artifactId,wanted)).toMatchObject({count:0,executionFault:false});expect(f.quality.failureCycle(output.artifact.ref.artifactId,'member:'+f.author.id).count).toBe(1);
 const drain=await drainExactParent(f,x,label);
 const user=localUserController(f),decision=user.invoke('decide',{projectId:confirmed.projectId,teamId:confirmed.teamId,workId:confirmed.id,workRunId:runId,clientRequestId:randomUUID(),expectedVersion:f.plans.hostRun(runId).run.version,action:'pause',reason:'Private synthetic work: preserve known terminal records for read-only A105 observation'});
 expect(decision.state).toBe('paused');expect(f.plans.hostRun(runId).run.state).toBe('paused');
 expect(f.quality.artifactGates(runId,output.artifact.ref)).toEqual(gates);expect(eventCount(f,confirmed.id,'work-delivery-requested')).toBe(0);expect(eventCount(f,confirmed.id,'work-delivery-verified')).toBe(0);
 record(f,label,{workId:confirmed.id,runId,title:confirmed.requirement.title,scope:f.scope(confirmed),teamName:team.name,lead,ruleId,conditional,wanted,initial,never,terminal,output:output.artifact.ref,before,independent,participants,nodes,gates,readiness,attempts,drain,decision,runState:f.plans.hostRun(runId).run.state,results:f.results.list(runId),acceptedScope:false,actualGate:true,actualNativeNotClaimed:true,controlledProofOnly:true});
 return {workId:confirmed.id,runId,scope:f.scope(confirmed),ruleId,wanted,output:output.artifact.ref,gates,nodes,participants,decision};
}
it('A105 actual conditional NOT_REQUIRED is distinct from mandatory FAIL and no Work delivery',async()=>{
 const f=fixture({retain:true,openFaults:['TIMEOUT']});await makeConditionalProjection(f,'not-required');
},90000);

/** Same original Task, actual M14 result revisions 1/2, and a distinct
 * known completed (but incomplete assistant body) result. Everything is
 * stored by the normal current production services. Only the observation
 * timing of V1 and controlled transport events are injected. */
async function makeRawHistory(f:F,label:string){
 const team=f.teams.getTeam({projectId:'other',teamId:f.otherTeam.id});
 const aMember=team.members.find(m=>m.revision.config.roleKeys.includes('author'))!,pMember=team.members.find(m=>m.revision.config.roleKeys.includes('participant'))!;
 const w=f.draft({other:true,title:'A105 original result revision history and incomplete source',markdown:oracleSpec}),lead=await f.start(w),confirmed=f.confirm(w);
 const firstTask=f.task(confirmed,aMember,{failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'}}),partialTask=f.task(confirmed,pMember,{id:'incomplete',acceptanceCriteriaIds:[],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],validation:[{key:'check',criterionIds:[],expected:'A required exact local result',documentCheck:{kind:'section-text',outputKey:'out',section:'result',match:'contains',text:'Count: 17'}}]});
 const p=await f.submit(confirmed,lead,f.doc(confirmed,[firstTask,partialTask],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'incomplete'},outputKey:'out'}]}));
 expect(p.state,p.diagnostics.map(d=>d.code+':'+d.path).join('; ')).toBe('validated');const {runId}=await f.accepted(confirmed,lead,p);await f.actualStarted(lead);
 const ch=await childFor(f,lead,runId),first=await afterVersion(f,ch.childId,ch.a.id,'Count: 18');expect(first.check.receipt.proof.observations[0].status).toBe('fail');
 const observe=f.results.observe.bind(f.results);let delayV1=true,delayed=0;
 const pauseObservation=vi.spyOn(f.results,'observe').mockImplementation((attemptId,input)=>{if(delayV1&&attemptId===ch.a.id){delayed++;throw Error('Controlled local delay of original V1 host observation only');}return observe(attemptId,input);});
 const rawV1='A105 FIRST original raw 中国 UTF8😀\n'+('ALPHA原合成条目\n'.repeat(64000))+'END-V1';expect(Buffer.byteLength(rawV1)).toBeGreaterThan(1024*1024);
 const rawV2='A105 SECOND original raw 中国 UTF8😀\n'+('BETA原合成条目\n'.repeat(68000))+'END-V2';expect(Buffer.byteLength(rawV2)).toBeGreaterThan(1024*1024);
 const exactRaw=(turnId:string,expected:string)=>{
  const rows=plainRows(f,"SELECT item_id,payload_ref,revision FROM agent_items WHERE task_id=? AND turn_id=? AND type='assistant_message'",ch.childId,turnId);expect(rows).toHaveLength(1);const row=rows[0];const ref=JSON.parse(row.payload_ref).artifact;expect(ref?.file).toBeTruthy();
  const path=realpathSync(join(f.root,'agent-artifacts',ref.file));expect(path.startsWith(f.root+'/agent-artifacts/')).toBe(true);const bytes=readFileSync(path);expect(sha(bytes)).toBe(ref.sha256);expect(bytes.length).toBe(ref.bytes);expect(JSON.parse(bytes.toString('utf8')).text).toBe(expected);
  return {itemId:row.item_id,revision:row.revision,path,digest:sha(bytes),bytes:bytes.length,textDigest:sha(expected)};
 };
 let v1:any,v2:any,raw1:any,raw2:any,row1:any,row2:any,secondAttempt:any,d2:any,turn2:any;
 try{
  await f.finish(ch.childId,rawV1,'completed');row1=await waitSettled(f,confirmed,ch.a.id,'completed');expect(f.quality.nodeGate(runId,'one').status).toBe('FAIL');f.hostRuntime.reconcile(confirmed.id);
  expect(delayed).toBeGreaterThan(0);expect(f.results.list(runId)).toHaveLength(0);const firstNotice=notificationFacts(f,ch.dispatched.delegationId,lead);expect(firstNotice.notices).toHaveLength(1);expect(firstNotice.resultRevision).toBe(1);raw1=exactRaw(ch.source.turnId,rawV1);
  await f.readAll(lead);secondAttempt=await f.call(lead,'wy_work_prepare_reattempt',{...ch.input,previousId:ch.a.id,reason:'business-rework'});expect(secondAttempt).toMatchObject({ordinal:2,previousAttemptId:ch.a.id});
  await f.readAll(lead);d2=await f.call(lead,'wy_work_dispatch',{attemptId:secondAttempt.id});expect(d2).toMatchObject({childTaskId:ch.childId,delegationId:ch.dispatched.delegationId});turn2=await f.actualStarted(ch.childId);expect(turn2.turnId).not.toBe(ch.source.turnId);
  v2=await afterVersion(f,ch.childId,secondAttempt.id,'Count: 17');expect(v2.artifact.ref.versionId).not.toBe(first.artifact.ref.versionId);expect(v2.artifact.ref.digest).not.toBe(first.artifact.ref.digest);expect(v2.check.receipt.proof.observations[0].status).toBe('pass');
  await f.finish(ch.childId,rawV2,'completed');row2=await waitSettled(f,confirmed,secondAttempt.id,'completed');expect(f.quality.nodeGate(runId,'one').status).toBe('PASS');raw2=exactRaw(turn2.turnId,rawV2);expect(raw2.digest).not.toBe(raw1.digest);expect(raw2.path).not.toBe(raw1.path);
  expect(row2.agent_task_id).toBe(row1.agent_task_id);expect(row2.agent_attempt_id).not.toBe(row1.agent_attempt_id);f.hostRuntime.reconcile(confirmed.id);
  await wait(()=>expect(f.results.list(runId).map(r=>r.proof.key.resultRevision)).toEqual([2]));expect(f.results.list(runId)[0]).toMatchObject({state:'consumed',retainedVerified:true,consumer:{kind:'attempt-terminal',verified:true}});
 }finally{delayV1=false;pauseObservation.mockRestore();}
 f.hostRuntime.reconcile(confirmed.id);await wait(()=>expect(f.results.list(runId).map(r=>r.proof.key.resultRevision)).toEqual([2,1]));
 const [r2,r1]=f.results.list(runId);expect(r2.proof.key).toMatchObject({taskId:ch.childId,attemptId:row2.agent_attempt_id,resultRevision:2});expect(r1.proof.key).toMatchObject({taskId:ch.childId,attemptId:row1.agent_attempt_id,resultRevision:1});
 for(const r of [r1,r2])expect(r).toMatchObject({state:'consumed',retainedVerified:true,consumer:{kind:'attempt-terminal',verified:true},proof:{fullOutput:{complete:true}}});
 const notifications=notificationFacts(f,d2.delegationId,lead);expect(notifications.notices).toHaveLength(2);expect(notifications.resultRevision).toBe(2);
 expect(f.results.observe(ch.a.id,r1.proof.key)).toEqual(r1);expect(f.results.observe(secondAttempt.id,r2.proof.key)).toEqual(r2);for(let i=0;i<2;i++)f.hostRuntime.reconcile(confirmed.id);expect(f.results.list(runId)).toEqual([r2,r1]);expect(notificationFacts(f,d2.delegationId,lead)).toEqual(notifications);
 expect(eventCount(f,confirmed.id,'actual-result-observed')).toBe(2);expect(eventCount(f,confirmed.id,'actual-result-consumed')).toBe(2);
 const manifests=[];const list=(await f.call(lead,'wy_work_result_list')).results;expect(list.map((x:any)=>x.id)).toEqual([r2.id,r1.id]);
 for(const [r,raw] of [[r2,raw2],[r1,raw1]] as const){const manifest=await f.call(lead,'wy_work_result_manifest',{resultId:r.id});expect(manifest.key).toEqual(r.proof.key);const part=manifest.parts.find((x:any)=>x.kind==='assistant-item');expect(part).toMatchObject({bytes:raw.bytes,digest:raw.digest});const read=await readResultPart(f,lead,r.id,part);expect(read.buf.equals(readFileSync(raw.path))).toBe(true);expect(read.count).toBeGreaterThan(1);manifests.push({resultId:r.id,key:r.proof.key,partCount:manifest.parts.length,raw:{...raw,pages:read.count}});}
 // Separate fully terminal original M14 turn, physically incomplete source
 // retained by the real SDK stream projector. No open/unknown work owner is
 // necessary to demonstrate received != complete/consumed.
 const partial=await childFor(f,lead,runId,'incomplete'),partialInstance=f.instance(partial.childId),partialMarker='A105 original assistant stream prefix only';
 partialInstance.events.emit({type:'native',name:'stream_event',payload:{event:{type:'message_start',message:{id:'a105-partial-'+randomUUID(),model:selected.model}},parent_tool_use_id:null}});
 partialInstance.events.emit({type:'native',name:'stream_event',payload:{event:{type:'content_block_delta',index:0,delta:{type:'text_delta',text:partialMarker}},parent_tool_use_id:null}});
 partialInstance.events.emit({type:'turn.completed',nativeTurnId:partialInstance.nativeTurn(),status:'completed'});
 const partialRow=await waitSettled(f,confirmed,partial.a.id,'completed');expect(f.store.turn(partialRow.agent_turn_id!)?.status).toBe('completed');f.hostRuntime.reconcile(confirmed.id);
 await wait(()=>expect(f.results.list(runId)).toHaveLength(3));const pending=f.results.list(runId).find(r=>r.attemptId===partial.a.id)!;
 expect(pending).toMatchObject({state:'received',consumer:null,retainedVerified:true,proof:{status:'received',fullOutput:{complete:false}}});
 const rawPartial=plainRows(f,"SELECT item_id,payload_ref,terminal_state FROM agent_items WHERE task_id=? AND turn_id=? AND type='assistant_message'",partial.childId,partial.source.turnId);expect(rawPartial).toHaveLength(1);expect(rawPartial[0].terminal_state).toBe('unconfirmed');expect(JSON.parse(rawPartial[0].payload_ref)).toMatchObject({streamPartial:true,text:partialMarker});
 await expect(f.call(lead,'wy_work_result_manifest',{resultId:pending.id})).rejects.toThrow('当前完整原件');expect(f.results.observe(partial.a.id,pending.proof.key)).toEqual(pending);
 expect(f.results.list(runId).map(r=>r.state)).toEqual(['consumed','consumed','received']);expect(eventCount(f,confirmed.id,'actual-result-observed')).toBe(3);expect(eventCount(f,confirmed.id,'actual-result-consumed')).toBe(2);
 const finalGate=compactGate(f,runId),nodes=f.plans.hostRun(runId).nodes.map(n=>({key:n.row.node_key,state:n.row.state}));expect(finalGate.ready).toBe(false);expect(finalGate.nodes.find(n=>n.nodeKey==='one')?.status).toBe('PASS');expect(finalGate.nodes.find(n=>n.nodeKey==='incomplete')?.status).toBe('BLOCKED');
 const exactCurrent=f.repo.exact(runId,v2.artifact.ref);expect(exactCurrent.current).toBe(true);expect(f.repo.exact(runId,first.artifact.ref).current).toBe(false);expect(f.repo.history(runId,v2.artifact.ref.artifactId)).toHaveLength(2);
 const x={w:confirmed,lead,leadSource:f.source(lead),plan:p,runId,author:ch,binding:{kind:'member-review' as const,authorInstanceId:aMember.id}};
 const drain=await drainExactParent(f,x,label);const user=localUserController(f),decision=user.invoke('decide',{projectId:confirmed.projectId,teamId:confirmed.teamId,workId:confirmed.id,workRunId:runId,clientRequestId:randomUUID(),expectedVersion:f.plans.hostRun(runId).run.version,action:'pause',reason:'Private synthetic result histories: no further dispatch; retain original incomplete source'});
 expect(decision.state).toBe('paused');expect(f.plans.hostRun(runId).run.state).toBe('paused');
 const after=f.results.list(runId);expect(after).toEqual([r2,r1,pending]);expect(notificationFacts(f,d2.delegationId,lead).attempts).toEqual(notifications.attempts);expect(eventCount(f,confirmed.id,'work-delivery-requested')).toBe(0);
 record(f,label,{workId:confirmed.id,runId,title:confirmed.requirement.title,scope:f.scope(confirmed),teamName:team.name,lead,child:ch.childId,delegation:d2.delegationId,originalTurn1:ch.source.turnId,originalTurn2:turn2.turnId,artifactV1:first.artifact.ref,artifactV2:v2.artifact.ref,versionValidation:[first.check.receipt.proof,v2.check.receipt.proof],row1,row2,observationDelay:delayed,originalResults:[r2,r1],raw1,raw2,manifests,notifications,partial:{attempt:partial.a.id,row:partialRow,taskId:partial.childId,source:partial.source,rawPartial,originalResult:pending,sourceIncomplete:true,trueUnknown:false},actualMechanicalConsumed:2,actualReceivedIncomplete:1,actualHostObserved:3,finalGate,nodes,drain,decision,runState:f.plans.hostRun(runId).run.state,results:after,profileProofControlledOnly:true,actualNativeNotClaimed:true});
 return {workId:confirmed.id,runId,scope:f.scope(confirmed),title:confirmed.requirement.title,raw1,raw2,originalResults:[r2,r1],partial:pending,finalGate,nodes,decision};
}

it('A105 fresh combined physical production userData for read-only E',async()=>{
 const f=fixture({retain:true,openFaults:['TIMEOUT']});const conditional=await makeConditionalProjection(f,'combined-not-required');const raw=await makeRawHistory(f,'combined-raw');
 expect(f.plans.hostRun(conditional.runId).run.state).toBe('paused');expect(f.plans.hostRun(raw.runId).run.state).toBe('paused');expect(f.quality.artifactGates(conditional.runId,conditional.output)).toEqual(conditional.gates);
 expect(f.count('bot_works')).toBe(2);expect(f.count('bot_work_runs')).toBe(2);expect(f.count('app_secrets')).toBe(0);expect(f.count('ai_providers')).toBe(0);
 record(f,'combined-e-seed',{conditional,raw,workCount:2,scope:'Actual production current Host/SQLite, separate project/team/Work original identities in one new private userData; controlled carrier, no App/provider/native, no unknown scheduler. Both paused.'});
},180000);
