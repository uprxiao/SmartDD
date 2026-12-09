// Independent private DEV33 B replay fixture. Copy beside frozen production
// Bot services only after coordinator approves snapshot. No real driver/OS child.
import {createHash,randomUUID} from 'node:crypto';
import {chmodSync,lstatSync,mkdirSync,mkdtempSync,realpathSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs';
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
import {Emitter,type DriverInstance,type DriverOpenOptions,type TurnInput,type TurnStatus,type AgentDriver} from '../agent/driver';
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
import {DocumentEvidenceAuthority} from './document-evidence-authority';
import {BotAdmissionService} from './admission-service';
import {M14BotResourceAuthority} from './m14-resource-authority';
import {BotWorkControl} from './work-control';
import {BotPreparationService,preparationInputKey} from './preparation-service';
import {BotPrivateLeadWorkspace,documentWorkPolicyId} from './private-lead-workspace';
import {BotPrivateWorkspaceService} from './private-workspace';
import {M14ManagedTurnBudget,originalM14TurnTerminal} from './m14-budget-authority';
import {M14ResultAuthority} from './m14-result-authority';
import {M14TerminalResultConsumerAuthority} from './m14-terminal-result-consumer';
import {M14EvidenceAuthority,composeM14Evidence} from './m14-evidence-authority';
import {M14AttemptLifecycleAuthority} from './m14-attempt-lifecycle-authority';
import {BotContextRuntime} from './context-runtime';
import {BotHostTools} from './host-tools';
import {BotHostWorkRuntime} from './work-runtime';
import {BotMemoryService} from './memory-service';
import {BotMemoryRuntimeAuthority} from './memory-runtime-authority';
import type {BotConfigInput} from '@shared/bot-config';
import type {botPlanDocumentSchema,botPlanTaskSchema,BotPlanActor} from '@shared/bot-plan';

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
const tmp=()=>{if(!process.env.TMPDIR||!realpathSync(process.env.TMPDIR).startsWith('/private/tmp/willyou-dev33-b-'))throw Error('private TMPDIR required');return realpathSync(mkdtempSync(join(process.env.TMPDIR,'work-')));};
const wait=async(fn:()=>unknown)=>vi.waitFor(fn,{interval:20,timeout:5000});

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
 nativeTurn(){return 'synthetic-turn:'+this.turns.length;}
 finish(text='Synthetic document work fixture',status:TurnStatus='completed'){
  const id=this.nativeTurn();this.events.emit({type:'item.completed',nativeItemId:'item:'+id,nativeTurnId:id,itemType:'assistant_message',payload:{text}});
  this.events.emit({type:'turn.completed',nativeTurnId:id,status});
 }
 async respond(){throw Error('no synthetic permission responses');}
 async interrupt(){this.interrupts++;}
 async close(){if(!this.delayedExit)this.exit();}
 exit(){if(!this.exited){this.exited=true;this.events.emit({type:'exit',code:0,signal:null});}}
}
function fixture({leadMethod=false,childMethod=false,unverifiedLead=false,unverifiedChild=false,trustNativeRead=true}:{leadMethod?:boolean;childMethod?:boolean;unverifiedLead?:boolean;unverifiedChild?:boolean;trustNativeRead?:boolean}={}){
 const root=tmp(),projectDir=join(root,'project-A'),otherDir=join(root,'project-B'),state=join(root,'native-state'),syntheticBinary=join(root,'synthetic-native-identity');
 for(const path of [projectDir,otherDir,state])mkdirSync(path,{mode:0o700});
 writeFileSync(join(projectDir,'project-only.txt'),'PROJECT ROOT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(join(otherDir,'project-only.txt'),'OTHER PROJECT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(syntheticBinary,'synthetic model executable identity only; never executed',{mode:0o600});
 const db=new Database(join(root,'state.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-qualified','Synthetic fixture','claude',1,2),('fixture-unverified','Unverified fixture','claude',1,2);");
 const insertDir=db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)');
 insertDir.run('dir','project',projectDir,1,2);insertDir.run('other-dir','other',otherDir,1,2);
 const store=new AgentStore(db),methods=new OfficialBotMethods(db,root);methods.install();
 const methodId=methods.officialId('grilling'),method=methods.status(methodId)!;
 const works=new BotWorkService(db,join(root,'work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}); // controlled test clock: sandbox uv_uptime EPERM
 const configurations=new BotConfigurationService(db,join(root,'config-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(configurations,now,undefined,works.clock);
 const configuration:BotConfigInput={name:'Synthetic document member',description:'Controlled local fixture only',avatar:{kind:'initials',color:'#cccccc'},
  workTypeIds:[],roleKeys:['lead'],model:selected,skills:[],soul:'Only exact current materials',scope:'Only host-only private documents',sop:'Check evidence; never use raw project tools'};
 const templates=['lead','author','reviewer'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],
  model:roleKey==='lead'&&unverifiedLead||roleKey==='author'&&unverifiedChild?noQualification:selected,skills:(roleKey==='lead'&&leadMethod||roleKey==='author'&&childMethod)?[{kind:'catalog',capabilityId:methodId}]:[]}}));
 const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const team=teams.createTeam({projectId:'project',name:'Synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const otherTeam=teams.createTeam({projectId:'other',name:'Other isolated team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const member=(role:string)=>team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
 const leader=member('lead'),author=member('author'),reviewer=member('reviewer');
 const instances:ControlledClaude[]=[],driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>{const instance=new ControlledClaude();instances.push(instance);return instance;}};
 const epoch='dev33-b-private-host';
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
 const git=new GitWorkspaces({store,home:root});
 const delegations=new DelegationService({store,runs,tasks,git,roots:id=>{const t=store.task(id);return t?[t.cwd]:[];},
  profile,profiles:()=>[profile(selected.profileId),profile(noQualification.profileId)],project:id=>({id:id??'none',name:'Synthetic project'}),
  drained:async runId=>!businessBusy.has(runId)});
 const actors=new BotActorService(works,teams,actor=>{
  const run=runs.active(actor.runId);return !!run&&!run.closing&&!run.userStop&&run.taskId===actor.taskId&&run.turnId===actor.turnId&&run.bindingId===actor.nativeBindingId&&run.generation===actor.generation;
 });
 const plans=new BotPlanService(works,teams,actors,now,methods);
 const content=new BotContentStore(db,join(root,'work-content')),repo=new BotArtifactRepository(db,content,plans);
 const attempts=new BotAttemptService(works,actors,plans,content,repo,undefined,now,store);
 const artifacts=new BotArtifactService(attempts,repo),evidence=new BotEvidenceService(attempts,repo);
 const quality=new BotQualityService(attempts,repo,evidence,actors,plans),budget=new BotBudgetService(works,new M14ManagedTurnBudget(store));
 const privateLeads=new BotPrivateLeadWorkspace(join(root,'private-lead'),store);
 const privateWorkspaces=new BotPrivateWorkspaceService(join(root,'private-children'),db,attempts,plans);
 const profiles=new NativeProfileQualificationService({store,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in B fixture');}),probeRoot:join(root,'probes'),groupRoot:join(root,'groups'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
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
 const native=new NativeDocumentWorkRuntime({store,runs,works,teams,actors,plans,attempts,methods,budget,profiles,privateLeads,privateWorkspaces,documentEvidence,
  businessBusy:id=>businessBusy.has(id)});
 const qualification=new BotNativeQualification({agents,registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})},methods,plans,budget},native);
 const preparation=new BotPreparationService({store,tasks,works,teams,actors,privateLeads},qualification.preparation);
 const resource=new M14BotResourceAuthority(store,delegations.queue,qualification.resources);
 const admissions=new BotAdmissionService(store,delegations.queue,actors,plans,attempts,quality,budget,epoch,resource);
 const lifecycle=new M14AttemptLifecycleAuthority(store,delegations.queue,admissions);
 const results=new BotResultService(works,attempts,new M14ResultAuthority(store,new M14TerminalResultConsumerAuthority(store,lifecycle).verify));
 const runtime=new BotContextRuntime({store,runs,actors,teams,works,plans,attempts,artifacts:repo,admissions,officialMethods:methods,quality,lifecycle,privateWorkspaces,privateLeads},qualification.context);
 attempts.attachAuthority(runtime);
 evidence.attachAuthority(composeM14Evidence(new M14EvidenceAuthority(store),qualification.evidence));
 const memoryAuthority=new BotMemoryRuntimeAuthority({actors,runtime,plans,artifacts:repo,attempts,evidence,quality});
 const memory=new BotMemoryService(db,join(root,'memory-content'),memoryAuthority);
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
  db.close();
  rmSync(root,{recursive:true,force:true});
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
 function draft({other=false,ordinaryTaskId,confirmed=false}:{other?:boolean;ordinaryTaskId?:string;confirmed?:boolean}={}){
  const t=other?otherTeam:team,d=works.createDraft({projectId:other?'other':'project',teamId:t.id,
    origin:ordinaryTaskId?{kind:'task',taskId:ordinaryTaskId}:{kind:'group',groupId:t.groupId},directoryId:other?'other-dir':'dir',clientRequestId:randomUUID(),
    requirement:{title:'Synthetic count document',markdown:'Only synthetic host materials. Exact number is 17.',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'Current document states 17'}],attachments:[]}});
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
 const finish=async(taskId:string,status:TurnStatus='completed')=>{
  const old=source(taskId);instance(taskId).finish('Controlled exact synthetic result',status);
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
 return {root,projectDir,otherDir,state,db,store,methods,method,methodId,works,teams,team,otherTeam,leader,author,reviewer,runs,tasks,delegations,actors,plans,attempts,artifacts,evidence,quality,budget,profiles,privateLeads,privateWorkspaces,resource,admissions,lifecycle,results,runtime,hostRuntime,hostTools,control,preparation,launches,instances,projection,businessBusy,profileState,qualify,draft,scope,confirm,task,doc,launchInput,source,instance,call,readAll,owner,count,actualStarted,start,submit,settleInput,finish,admission,accepted,native,qualification,epoch};
}
function capabilityMatches(cap:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[5],o:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[6]){
 return cap.driverId===o.target.driverId&&cap.version===o.target.version&&cap.configurationDigest===o.target.configurationDigest&&cap.executableDigest===o.target.executableDigest;
}

describe('DEV33 B — actual private Work services with explicitly controlled native/projection boundary',()=>{
 it('A003/A084/B021/B025: original private lead root and prepared input key are unique; unqualified and ordinary-origin requests never create replacements',async()=>{
  const f=fixture(),w=f.draft(),scope=f.scope(w);
  const before=f.count('agent_tasks');
  expect(f.preparation.status(scope).state).toBe('blocked');
  expect(f.preparation.start(scope).state).toBe('blocked');
  expect(f.count('agent_tasks')).toBe(before);expect(f.count('bot_work_runs')).toBe(0);expect(f.instances).toHaveLength(0);
  const originalOrdinary=f.store.createTask({projectId:'project',dirId:'dir',cwd:f.projectDir,title:'Original ordinary task',
   selection:{driverId:'claude-sdk',profileId:selected.profileId,model:selected.model,effort:selected.effort,tier:'ask'}});
  const ordinaryTurn=f.store.acceptTurn({taskId:originalOrdinary,clientInputId:'ordinary-original',text:'Retained ordinary private fixture',sourceKind:'user'}).turn;
  const ordinary=f.draft({ordinaryTaskId:originalOrdinary});
  await f.qualify();
  expect(f.preparation.start(f.scope(ordinary)).state).toBe('blocked');
  expect(f.store.task(originalOrdinary)?.cwd).toBe(f.projectDir);
  expect(f.store.turn(ordinaryTurn.turn_id)).toEqual(ordinaryTurn);
  expect(f.actors.isManagedTask(originalOrdinary)).toBe(false);
  expect(f.count('agent_tasks')).toBe(before+1);
  const id=await f.start(w),source=f.source(id),claim=f.privateLeads.current(f.owner(w,id)),actor=f.actors.resolve(source);
  expect(claim.path).toBe(realpathSync(claim.path));expect(claim.path).not.toBe(f.projectDir);
  expect(claim.path.startsWith(join(f.root,'private-lead')+'/')).toBe(true);
  expect(lstatSync(claim.path).mode&0o777).toBe(0o700);
  expect(f.store.task(id)).toMatchObject({project_id:'project',cwd:claim.path});
  expect(f.db.prepare('SELECT dir_id FROM tasks WHERE id=?').pluck().get(id)).toBeNull();
  expect(actor).toMatchObject({phase:'preparation',taskId:id,workId:w.id,memberId:f.leader.id,workRunId:null});
  expect(source.taskId).toBe(id);
  expect(f.store.turns(id)).toHaveLength(1);
  expect(f.store.turns(id)[0].client_input_id).toBe(preparationInputKey(w.id,w.requirement.id));
  expect(f.preparation.start(scope)).toMatchObject({state:'queued',taskId:id});
  expect(f.store.turns(id)).toHaveLength(1);
  expect(f.count('agent_tasks')).toBe(before+2);
  expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='lead-private-workspace-created'").pluck().get(w.id)).toBe(1);
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('agent_delegations')).toBe(0);
  expect(f.instance(id).turns).toHaveLength(1);
  expect(f.instance(id).options).toMatchObject({cwd:claim.path,readOnly:true,tier:'ask',settingSources:[],managedEffort:selected.effort,model:selected.model});
  expect(f.projection).toHaveBeenCalledTimes(1);
  expect(f.hostTools.list({run:{taskId:id}} as unknown as RunContext).map(t=>t.name).sort()).toEqual([...toolCatalog].sort());
  expect(()=>f.privateLeads.current({...f.owner(w,id),workId:ordinary.id})).toThrow();
  const docs=await f.readAll(id);
  expect(Object.values(docs.bodies).some(b=>b.includes('Exact number is 17.'))).toBe(true);
  expect(Object.values(docs.bodies).some(b=>b.includes('PROJECT ROOT CONTENT NEVER'))).toBe(false);
  await expect(f.call(id,'wy_work_input',{ref:'project-only.txt',offset:0})).rejects.toThrow();
 });
 it('A012/A013/B022/B026: real prepare/accept preserves the exact original lead Task+actor+cwd and receipt',async()=>{
  const f=fixture();await f.qualify();let w=f.draft();const id=await f.start(w);
  const preparation=f.source(id),a0=f.actors.resolve(preparation),root=f.privateLeads.current(f.owner(w,id));
  expect(f.count('bot_work_runs')).toBe(0);
  w=f.confirm(w);
  await expect(f.call(id,'wy_work_submit_plan',{workId:w.id,clientRequestId:randomUUID(),document:f.doc(w)})).rejects.toThrow(); // no current read
  expect(f.count('bot_plan_revisions')).toBe(0);
  const plan=await f.submit(w,id);expect(plan.state).toBe('validated');
  expect(f.count('bot_plan_nodes')).toBe(0);expect(f.count('bot_work_runs')).toBe(0);
  const accepted=await f.accepted(w,id,plan),{input,prepared,a,runId}=accepted;
  expect(f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:input.clientRequestId})).toMatchObject({state:'accepted',prepareId:prepared.prepareId,receipt:{id:a.receipt?.id},run:{id:runId}});
  expect(f.launches.prepareWork(input)).toMatchObject({state:'accepted',prepareId:prepared.prepareId,run:{id:runId}});
  expect(f.launches.acceptWork(f.settleInput(prepared,w))).toMatchObject({state:'accepted',run:{id:runId},receipt:{id:a.receipt?.id}});
  expect(()=>f.launches.prepareWork({...input,requirementDigest:'0'.repeat(64)})).toThrow();
  expect(()=>f.launches.getLaunchReceipt({...f.scope(w),projectId:'other',clientRequestId:input.clientRequestId})).toThrow();
  expect(f.count('bot_work_runs')).toBe(1);expect(f.count('bot_plan_nodes')).toBe(1);expect(f.count('agent_tasks')).toBe(1);
  const b=f.actors.hostBindingForTask(id)!;
  expect(b.binding).toMatchObject({id:a0.bindingId,task_id:id,instance_id:f.leader.id,instance_revision_id:f.leader.revision.id,phase:'accepted',work_run_id:runId,node_key:null});
  expect(f.privateLeads.current(f.owner(w,id))).toEqual(root);
  expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='preparation-lead-transferred'").pluck().get(w.id)).toBe(1);
  expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='lead-private-workspace-created'").pluck().get(w.id)).toBe(1);
  await wait(()=>expect(f.store.turns(id).some(t=>t.client_input_id==='bot-first:'+runId&&t.status==='started')).toBe(true));
  const formal=f.source(id),actor=f.actors.resolve(formal);
  expect(formal.turnId).not.toBe(preparation.turnId);expect(actor).toMatchObject({phase:'accepted',bindingId:a0.bindingId,taskId:id,workRunId:runId,memberId:f.leader.id,nativeBindingId:a0.nativeBindingId,nativeSessionId:a0.nativeSessionId});
  expect(f.store.turns(id).filter(t=>t.client_input_id==='bot-first:'+runId)).toHaveLength(1);
  expect(f.admission(w,id,preparation.turnId)?.state).toBe('released');
  expect(f.admissions.currentEffect(id,preparation.turnId,preparation.runId)).toBe(false);
  const current=await f.readAll(id);
  expect(current.current.markdown).toContain(runId);
  expect(current.current.markdown).toContain(plan.id);
  expect(f.count('agent_delegations')).toBe(0);
 });
 it.each(['policy','paths','worktree','implementation','missing-document-check','hard-money','estimate-money','unqualified-child','method-bytes'] as const)(
  'A011/A025/A066/B023/B044: exact %s negative retains original rejection; no accepted Run or M14 child',async(problem)=>{
   const f=fixture({unverifiedChild:problem==='unqualified-child',childMethod:problem==='method-bytes'});
   await f.qualify();let w=f.draft();const id=await f.start(w);w=f.confirm(w);
   const base=f.task(w);
   let task:TaskInput=base;
   if(problem==='policy')task={...base,access:{...base.access,policyRef:'not-an-approved-policy'}};
   if(problem==='paths')task={...base,access:{...base.access,paths:[{path:'project-only.txt',operation:'read'}]}};
   if(problem==='worktree')task={...base,access:{...base.access,workspace:'isolated-worktree',paths:[{path:'project-only.txt',operation:'read'}]}};
   if(problem==='implementation')task={...base,outputs:[{...base.outputs[0],template:{kind:'implementation',version:1}}],validation:[{key:'check',criterionIds:['AC1'],expected:'software implementation proof'}]};
   if(problem==='missing-document-check')task={...base,validation:[{key:'check',criterionIds:['AC1'],expected:'uncorroborated document validation claim'}]};
   const plan=await f.submit(w,id,f.doc(w,[task]));
   const original=f.source(id);await f.finish(id);await wait(()=>expect(f.admission(w,id,original.turnId)?.state).toBe('released'));
   if(plan.state==='rejected'){
    expect(plan.diagnostics.length).toBeGreaterThan(0);
    // Record an earlier real structural rejection, never claim preflight ran.
    console.log('REAL PLAN REJECTION',problem,plan.diagnostics.map(x=>x.code));
   }else{
    expect(plan.state).toBe('validated');
    if(problem==='hard-money'||problem==='estimate-money'){
     f.budget.savePolicy({...f.scope(w),expectedRevisionId:null,policy:{maxManagedTurns:null,
       estimateLimit:problem==='estimate-money'?{currency:'USD',maxMicros:100}:null,
       hardMoneyLimit:problem==='hard-money'?{currency:'USD',maxMicros:100}:null},reason:'controlled amount policy; unavailable supplier proof'});
    }
    if(problem==='method-bytes'){
     const pkg=f.methods.read(f.methodId,f.method.packageDigest,true),path=join(pkg.root,'CHECKS.md');
     chmodSync(path,0o600);writeFileSync(path,'Benign changed private method fixture',{mode:0o600});
     expect(f.methods.status(f.methodId)?.available).toBe(false);
    }
    const input=f.launchInput(w,plan),prepared=f.launches.prepareWork(input);
    expect(prepared.state).toBe('rejected');expect(prepared.run).toBeNull();
    expect(prepared.checks.some(c=>c.state==='blocked')).toBe(true);
    expect(f.launches.acceptWork(f.settleInput(prepared,w))).toMatchObject({state:'rejected',run:null,receipt:{id:prepared.receipt?.id}});
    expect(f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:input.clientRequestId})).toMatchObject({state:'rejected',receipt:{id:prepared.receipt?.id}});
    console.log('REAL PREFLIGHT REJECTION',problem,prepared.checks.filter(c=>c.state==='blocked').map(c=>({key:c.key,actual:c.actual})));
   }
   expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);
   expect(f.count('agent_delegations')).toBe(0);expect(f.count('agent_tasks')).toBe(1);
   expect(f.instances.flatMap(x=>x.turns)).toHaveLength(1); // only original preparation
  });
 it('A103/A104: replaced physical private root or changed permissions never quietly reauthorize existing lead or another Work',async()=>{
  const f=fixture();await f.qualify();const w=f.draft(),id=await f.start(w);
  const claim=f.privateLeads.current(f.owner(w,id));const old=f.source(id);await f.readAll(id);
  expect(f.admissions.currentEffect(id,old.turnId,old.runId)).toBe(true);
  const parked=claim.path+'-original';renameSync(claim.path,parked);mkdirSync(claim.path,{mode:0o700});
  expect(()=>f.privateLeads.current(f.owner(w,id))).toThrow();
  expect(f.admissions.currentEffect(id,old.turnId,old.runId)).toBe(false);
  await expect(f.call(id,'wy_work_context')).rejects.toThrow();
  const before=f.count('agent_tasks');
  expect(f.preparation.start(f.scope(w)).state).toBe('blocked');
  expect(f.count('agent_tasks')).toBe(before);expect(f.count('bot_work_runs')).toBe(0);
  expect(f.instances.flatMap(i=>i.turns)).toHaveLength(1);
  rmSync(claim.path,{recursive:true});renameSync(parked,claim.path);
  expect(f.privateLeads.current(f.owner(w,id))).toEqual(claim);
  chmodSync(claim.path,0o755);
  expect(()=>f.privateLeads.current(f.owner(w,id))).toThrow();
  expect(f.admissions.currentEffect(id,old.turnId,old.runId)).toBe(false);
  chmodSync(claim.path,0o700);
 });
 it('A023–026/A055–056/A104/B026/B037: actual host-only different member delegation keeps original key and private root; close receipt required',async()=>{
  const f=fixture();await f.qualify();let w=f.draft();const id=await f.start(w);w=f.confirm(w);const plan=await f.submit(w,id);expect(plan.state).toBe('validated');
  const {runId}=await f.accepted(w,id,plan);await f.actualStarted(id);
  const leadSource=f.source(id),node=f.plans.hostNode(runId,'one').node;
  const input={workRunId:runId,node:node.contract.ref,contractDigest:node.row.contract_digest,instruction:'Construct exact synthetic count document from current approved requirement'};
  await f.readAll(id);
  const prepared=await f.call(id,'wy_work_prepare_attempt',input);
  expect(prepared.state).toBe('prepared');expect(prepared.requestKey).toBeTruthy();expect(f.count('agent_delegations')).toBe(0);
  await f.readAll(id);
  const duplicate=await f.call(id,'wy_work_prepare_attempt',input);
  expect(duplicate.id).toBe(prepared.id);expect(duplicate.requestKey).toBe(prepared.requestKey);
  await f.readAll(id);
  const delegated=await f.call(id,'wy_work_dispatch',{attemptId:prepared.id});
  const childId=delegated.childTaskId;expect(childId).toBeTruthy();expect(childId).not.toBe(id);
  await f.actualStarted(childId);
  const row=f.attempts.row(prepared.id),child=f.source(childId),actor=f.actors.resolve(child),workspace=f.privateWorkspaces.current(row);
  expect(row).toMatchObject({request_key:prepared.requestKey,agent_task_id:childId,member_id:f.author.id,delegation_id:delegated.delegationId});
  expect(actor).toMatchObject({phase:'accepted',taskId:childId,workRunId:runId,memberId:f.author.id,nodeKey:'one'});
  expect(actor.memberId).not.toBe(f.leader.id);expect(f.store.task(childId)?.cwd).toBe(workspace.path);
  expect(workspace.path).not.toBe(f.store.task(id)?.cwd);expect(workspace.path).not.toBe(f.projectDir);
  expect(f.instance(childId).options).toMatchObject({cwd:workspace.path,model:selected.model,managedEffort:selected.effort,readOnly:true,tier:'ask',settingSources:[]});
  const delegatedRow=f.db.prepare('SELECT parent_task_id,child_task_id,parent_run_id,request_key,target_json FROM agent_delegations WHERE delegation_id=?').get(delegated.delegationId) as {parent_task_id:string;child_task_id:string;parent_run_id:string;request_key:string;target_json:string};
  expect(delegatedRow).toMatchObject({parent_task_id:id,child_task_id:childId,parent_run_id:leadSource.runId,request_key:prepared.requestKey});
  expect(JSON.parse(delegatedRow.target_json)).toMatchObject({managed:true,strategy:'private',privateWorkspace:{path:workspace.path,identity:workspace.identity}});
  const before=f.count('agent_tasks');await f.readAll(id);
  const original=await f.call(id,'wy_work_dispatch_receipt',{attemptId:prepared.id});expect(original.actual.taskId).toBe(childId);
  await f.readAll(id);await f.call(id,'wy_work_dispatch',{attemptId:prepared.id});
  expect(f.count('agent_tasks')).toBe(before);expect(f.count('agent_delegations')).toBe(1);expect(f.count('agent_delegation_attempts')).toBe(1);
  const inputs=await f.readAll(childId);
  expect(inputs.current.markdown).toContain(prepared.id);
  expect(Object.values(inputs.bodies).some(b=>b.includes('Exact number is 17'))).toBe(true);
  await expect(f.call(childId,'wy_delegate',{})).rejects.toThrow();
  await expect(f.call(childId,'wy_work_submit_plan',{workId:w.id,clientRequestId:randomUUID(),document:f.doc(w)})).rejects.toThrow();
  await expect(f.call(childId,'wy_work_prepare_attempt',input)).rejects.toThrow();
  expect(f.count('agent_delegations')).toBe(1);
  expect(f.admission(w,childId,child.turnId)?.state).toBe('claimed');
  const instance=f.instance(childId);instance.delayedExit=true;f.businessBusy.add(childId);
  await f.finish(childId);
  const terminal=originalM14TurnTerminal(f.store,childId,child.turnId)!;
  expect(terminal).toBeTruthy();
  expect(()=>f.admissions.release(childId,child.turnId,'unrelated-fixture-receipt')).toThrow();
  expect(()=>f.admissions.release(childId,child.turnId,terminal.receiptId)).toThrow();
  expect(f.admission(w,childId,child.turnId)?.state).not.toBe('released');
  expect(f.lifecycle.terminal(row,{task_id:childId,run_id:child.runId,turn_id:child.turnId,status:'completed'})).toBe(false);
  f.businessBusy.delete(childId);instance.delayedExit=false;instance.exit();
  await wait(()=>expect(f.admission(w,childId,child.turnId)?.state).toBe('released'));
  expect(f.admissions.release(childId,child.turnId,terminal.receiptId)).toMatchObject({state:'released'});
  expect(f.db.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type='bot.admission.released'").pluck().get(childId)).toBe(1);
  expect(f.count('agent_delegations')).toBe(1);expect(f.count('agent_delegation_attempts')).toBe(1);
 });
});

describe('DEV33 B — additional original data and admission boundaries',()=>{
 it('A013: controlled fault after production registerAdmission rolls back the same acceptance without partial Run or actor transfer, then the original key succeeds once',async()=>{
  const f=fixture();await f.qualify();let w=f.draft();const id=await f.start(w);w=f.confirm(w);const plan=await f.submit(w,id);expect(plan.state).toBe('validated');
  const old=f.source(id),oldActor=f.actors.resolve(old),owner=f.privateLeads.current(f.owner(w,id));
  await f.finish(id);await wait(()=>expect(f.admission(w,id,old.turnId)?.state).toBe('released'));
  const input=f.launchInput(w,plan),prepared=f.launches.prepareWork(input),settle=f.settleInput(prepared,w);
  expect(prepared.state).toBe('prepared');
  const original=f.native.launch.registerAdmission.bind(f.native.launch);
  const controlled=vi.spyOn(f.native.launch,'registerAdmission').mockImplementation((...args)=>{original(...args);throw Error('controlled commit-before-ack failure');});
  expect(()=>f.launches.acceptWork(settle)).toThrow('controlled');
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);
  expect(f.count('bot_team_execution_snapshots')).toBe(0);expect(f.count('agent_tasks')).toBe(1);
  expect(f.actors.hostBindingForTask(id)!.binding).toMatchObject({id:oldActor.bindingId,phase:'preparation',work_run_id:null});
  expect(f.privateLeads.current(f.owner(w,id))).toEqual(owner);
  expect(f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:input.clientRequestId})).toMatchObject({state:'prepared',prepareId:prepared.prepareId,run:null});
  controlled.mockRestore();
  const a=f.launches.acceptWork(settle);
  expect(a.state).toBe('accepted');expect(f.launches.acceptWork(settle)).toMatchObject({state:'accepted',receipt:{id:a.receipt?.id},run:{id:a.run?.id}});
  expect(f.count('bot_work_runs')).toBe(1);expect(f.count('agent_tasks')).toBe(1);expect(f.count('bot_plan_nodes')).toBe(1);
 });
 it('B023/A011: actual provider revision drift after original preflight is terminal rejection, never silent downgrade, substitution or partial WorkRun',async()=>{
  const f=fixture();await f.qualify();let w=f.draft(),id=await f.start(w);w=f.confirm(w);const plan=await f.submit(w,id);expect(plan.state).toBe('validated');
  const old=f.source(id);await f.finish(id);await wait(()=>expect(f.admission(w,id,old.turnId)?.state).toBe('released'));
  const input=f.launchInput(w,plan),prepared=f.launches.prepareWork(input);expect(prepared.state).toBe('prepared');
  f.profileState.providerRevision++;
  expect(f.profiles.status(selected).state).not.toBe('verified');
  const result=f.launches.acceptWork(f.settleInput(prepared,w));expect(result.state).toBe('rejected');expect(result.run).toBeNull();
  expect(f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:input.clientRequestId})).toMatchObject({state:'rejected',receipt:{id:result.receipt?.id}});
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('agent_tasks')).toBe(1);expect(f.count('agent_delegations')).toBe(0);
  expect(f.actors.hostBindingForTask(id)!.binding.phase).toBe('preparation');
  expect(f.instances.flatMap(i=>i.turns)).toHaveLength(1);
 });
 it('A066–069/B043–044: real work-level managed-turn quota counts preparation; money unavailable before native issue stays blocked without issued budget',async()=>{
  const f=fixture();await f.qualify();let w=f.draft();f.budget.savePolicy({...f.scope(w),expectedRevisionId:null,policy:{maxManagedTurns:1,estimateLimit:null,hardMoneyLimit:null},reason:'controlled 1 turn'});
  const id=await f.start(w);w=f.confirm(w);const plan=await f.submit(w,id);expect(plan.state).toBe('validated');
  const original=f.source(id);await f.finish(id);
  await wait(()=>expect(f.admission(w,id,original.turnId)?.state).toBe('released'));
  const summary=f.budget.getForUser(f.scope(w));
  expect(summary.usedManagedTurns).toBe(1);
  const blocked=f.launches.prepareWork(f.launchInput(w,plan));
  expect(blocked.state).toBe('rejected');expect(blocked.checks.find(c=>c.key==='budget')?.state).toBe('blocked');
  expect(f.count('bot_work_runs')).toBe(0);expect(f.instances.flatMap(i=>i.turns)).toHaveLength(1);
  const other=f.draft();f.budget.savePolicy({...f.scope(other),expectedRevisionId:null,policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:{currency:'USD',maxMicros:100}},reason:'controlled unavailable hard limit'});
  const r=f.preparation.start(f.scope(other));
  // Either preflight or actual member/budget gate may block the task; no
  // actual native issue is allowed at either point for this work.
  if(r.taskId){await wait(()=>expect(f.tasks.isDispatching(r.taskId!)).toBe(false));expect(f.store.turns(r.taskId).every(t=>t.status!=='started')).toBe(true);}
  expect(f.budget.getForUser(f.scope(other)).usedManagedTurns).toBe(0);
  expect(f.budget.getForUser(f.scope(other)).reservedManagedTurns).toBe(0);
  expect(f.instances.flatMap(i=>i.turns)).toHaveLength(1);
 });
 it('A048/B041/B046: same stable member holds one original Work slot, another Work root is distinct and unknown never reissues',async()=>{
  const f=fixture();await f.qualify();const w1=f.draft(),id1=await f.start(w1),first=f.source(id1),a=f.privateLeads.current(f.owner(w1,id1));
  const w2=f.draft(),pending=f.preparation.start(f.scope(w2));expect(pending.state).toBe('queued');expect(pending.taskId).toBeTruthy();const id2=pending.taskId!,b=f.privateLeads.current(f.owner(w2,id2));
  expect(id2).not.toBe(id1);expect(b.identity).not.toBe(a.identity);expect(b.path).not.toBe(a.path);
  await wait(()=>expect(f.store.queuedTurns(id2)).toHaveLength(1));
  const queued=f.store.queuedTurns(id2)[0];
  await wait(()=>expect(f.admission(w2,id2,queued.turn_id)?.state).toBe('queued'));
  expect(f.instances.flatMap(x=>x.turns)).toHaveLength(1);expect(f.admission(w1,id1,first.turnId)?.state).toBe('claimed');
  const original=f.store.turn(first.turnId)!;await f.finish(id1,'unknown');
  await wait(()=>expect(f.admission(w1,id1,first.turnId)?.state).toBe('unknown'));
  const terminal=originalM14TurnTerminal(f.store,id1,first.turnId)!;expect(terminal.turn.status).toBe('unknown');
  expect(()=>f.admissions.release(id1,first.turnId,terminal.receiptId)).toThrow();
  expect(f.preparation.start(f.scope(w1))).toMatchObject({taskId:id1,state:'blocked'});
  expect(f.store.turns(id1)).toHaveLength(1);expect(f.store.turns(id1)[0].client_input_id).toBe(original.client_input_id);
  expect(f.preparation.start(f.scope(w2))).toMatchObject({taskId:id2,state:'queued'});
  expect(f.store.turns(id2)).toHaveLength(1);expect(f.admission(w2,id2,queued.turn_id)?.state).toBe('queued');
  expect(f.instances.flatMap(x=>x.turns)).toHaveLength(1);
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('agent_delegations')).toBe(0);
 });
 it('A104/B021/B026: exact official documentation method package is exposed only as current approved host input, never native Skill or unselected method',async()=>{
  const f=fixture({leadMethod:true});await f.qualify();let w=f.draft();const id=await f.start(w);
  const owner=f.privateLeads.current(f.owner(w,id));
  expect(owner.methods).toEqual([{capabilityId:f.methodId,packageDigest:f.method.packageDigest}]);
  const {current,bodies}=await f.readAll(id,true),pkg=f.methods.read(f.methodId,f.method.packageDigest,true);
  const methodRefs=current.inputs.filter((x:{ref:string})=>x.ref.startsWith('method:'));
  expect(methodRefs.length).toBe(pkg.files.length);expect(methodRefs.every((x:{required?:boolean})=>x.required===false)).toBe(true);
  for(const file of pkg.files){const ref='method:'+pkg.id+':'+pkg.packageDigest+':'+file.name,expected=methodRefs.find((x:{ref:string})=>x.ref===ref);expect(expected?.digest).toBe(file.sha256);}
  for(const file of pkg.files.filter(x=>x.name==='SKILL.md'||x.name==='CHECKS.md')){
   const ref='method:'+pkg.id+':'+pkg.packageDigest+':'+file.name;
   expect(bodies[ref]).toEqual(file.bytes);
  }
  const unused=f.methods.officialId('code-review');expect(methodRefs.every((x:{ref:string})=>!x.ref.includes(unused))).toBe(true);
  expect(f.instance(id).options?.skillRoots??[]).toEqual([]);
  expect(f.instance(id).options?.nativeProjectSkillRoots??[]).toEqual([]);
  expect(f.instance(id).options?.plugins??[]).toEqual([]);
  // The profile qualification says nothing about loading native Skills.
  const configuration=f.instance(id).options!;expect(configuration.readOnly).toBe(true);
  const file=join(pkg.root,'CHECKS.md');chmodSync(file,0o600);writeFileSync(file,'Private changed exact method bytes');
  expect(f.methods.status(f.methodId)?.available).toBe(false);
  expect(f.admissions.currentEffect(id,f.source(id).turnId,f.source(id).runId)).toBe(false);
  await expect(f.call(id,'wy_work_context')).rejects.toThrow();
 });
});

describe('DEV33 B supplements — original prepare terminal and document gate',()=>{
 it('supplement A011/A012/A055: active original preparation cannot be prematurely promoted; only exact acknowledged previous rejection may launch after drain',async()=>{
  const f=fixture();await f.qualify();let w=f.draft(),id=await f.start(w);w=f.confirm(w);
  const original=f.source(id),a=f.actors.resolve(original);const p=await f.submit(w,id);expect(p.state).toBe('validated');
  const input=f.launchInput(w,p),blocked=f.launches.prepareWork(input);
  expect(blocked.state).toBe('rejected');expect(blocked.run).toBeNull();
  expect(f.count('bot_work_runs')).toBe(0);expect(f.actors.resolve(original).bindingId).toBe(a.bindingId);
  expect(f.actors.resolve(original).phase).toBe('preparation');
  expect(f.admission(w,id,original.turnId)?.state).toBe('claimed');
  expect(f.launches.acceptWork(f.settleInput(blocked,w))).toMatchObject({state:'rejected',receipt:{id:blocked.receipt?.id}});
  await f.finish(id);await wait(()=>expect(f.admission(w,id,original.turnId)?.state).toBe('released'));
  expect(f.launches.prepareWork(input)).toMatchObject({state:'rejected',receipt:{id:blocked.receipt?.id}});
  expect(()=>f.launches.prepareWork({...input,clientRequestId:randomUUID()})).toThrow();
  const fresh=f.launches.prepareWork({...input,clientRequestId:randomUUID(),previousRejectedReceiptId:blocked.receipt!.id});
  expect(fresh.state).toBe('prepared');
  const accepted=f.launches.acceptWork(f.settleInput(fresh,w));expect(accepted.state).toBe('accepted');
  expect(f.actors.hostBindingForTask(id)!.binding).toMatchObject({phase:'accepted',id:a.bindingId,work_run_id:accepted.run?.id,task_id:id});
  expect(f.count('agent_tasks')).toBe(1);expect(f.count('bot_work_runs')).toBe(1);
 });
 it('supplement A011/A103/A104: terminal source lacking an original before-effect submit-plan receipt remains rejected',async()=>{
  const f=fixture();await f.qualify();let w=f.draft(),id=await f.start(w);w=f.confirm(w);
  const source=f.source(id);
  // Benign controlled fixture creates a candidate through the *actual*
  // low-level service without the required original HostTools read/effect
  // route, solely to verify the later production admission fails closed.
  const p=f.plans.submitPlan(source,{workId:w.id,clientRequestId:randomUUID(),document:f.doc(w)});
  expect(p.state).toBe('validated');
  await f.finish(id);await wait(()=>expect(f.admission(w,id,source.turnId)?.state).toBe('released'));
  const blocked=f.launches.prepareWork(f.launchInput(w,p));
  expect(blocked.state).toBe('rejected');expect(blocked.checks.some(c=>c.actual.includes('动作前读取收据'))).toBe(true);
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('agent_delegations')).toBe(0);
 });
 it.each([true,false])('supplement A103/A105/B037/B040: host-only read-intent child actual sealed document check pass=%s; original evidence is independent of native result and not software test',async(pass)=>{
  const f=fixture({trustNativeRead:false});await f.qualify();let w=f.draft(),id=await f.start(w);w=f.confirm(w);
  const t=f.task(w);const readIntent=f.task(w,f.author,{access:{...t.access,mode:'enforced-read-only'}});
  const plan=await f.submit(w,id,f.doc(w,[readIntent]));expect(plan.state).toBe('validated');
  const {runId}=await f.accepted(w,id,plan);await f.actualStarted(id);console.log('SUPPLEMENT STAGE accepted',pass);
  const node=f.plans.hostNode(runId,'one').node;await f.readAll(id);
  const a=await f.call(id,'wy_work_prepare_attempt',{workRunId:runId,node:node.contract.ref,contractDigest:node.row.contract_digest,instruction:'Actual controlled host-only read-intent calculation'});
  await f.readAll(id);const d=await f.call(id,'wy_work_dispatch',{attemptId:a.id}),childId=d.childTaskId;
  await f.actualStarted(childId);const source=f.source(childId);console.log('SUPPLEMENT STAGE child-started',pass);
  expect(f.instance(childId).options?.readOnly).toBe(true);
  expect(JSON.parse(f.db.prepare('SELECT target_json FROM agent_delegations WHERE delegation_id=?').pluck().get(d.delegationId) as string)).toMatchObject({strategy:'private',requestedAccess:'read',actualAccess:'read',managed:true});
  await f.readAll(childId);
  const output={attemptId:a.id,clientRequestId:'original-document-output',outputKey:'out',
    sections:{goal:'Only the approved synthetic input.',result:pass?'Count: 17':'Count: 18',evidence:'Exact immutable text fixture only',limits:'No provider output or software test'},gitCandidate:null};
  const artifact=await f.call(childId,'wy_work_submit_artifact',output);expect(artifact.ref.versionId).toBeTruthy();console.log('SUPPLEMENT STAGE artifact',pass);
  await f.readAll(childId);
  const duplicate=await f.call(childId,'wy_work_submit_artifact',output);expect(duplicate.ref).toEqual(artifact.ref);
  expect(f.quality.deliveryReadiness(runId).ready).toBe(false);
  await f.readAll(childId);
  const checkInput={attemptId:a.id,clientRequestId:'original-document-check',kind:'validation',validationKey:'check'};
  const checked=await f.call(childId,'wy_work_verify_document',checkInput);
  expect(checked.proof.observations).toMatchObject([{kind:'validation',key:'check',target:artifact.ref,status:pass?'pass':'fail'}]);
  await f.readAll(childId);
  const checkedAgain=await f.call(childId,'wy_work_verify_document',checkInput);
  expect(checkedAgain).toMatchObject({operationRef:checked.operationRef,duplicate:true,proof:checked.proof});
  await f.readAll(childId);
  await expect(f.call(childId,'wy_work_verify_document',{...checkInput,validationKey:'not-current'})).rejects.toThrow();
  await f.readAll(childId);
  const evidence=await f.call(childId,'wy_work_register_evidence',{attemptId:a.id,operationRef:checked.operationRef});
  expect(evidence.proof).toEqual(checked.proof);
  expect(evidence.source).toEqual(source);console.log('SUPPLEMENT STAGE evidence',pass);
  await f.readAll(childId);
  const again=await f.call(childId,'wy_work_register_evidence',{attemptId:a.id,operationRef:checked.operationRef});
  expect(again.id).toBe(evidence.id);
  expect(f.count('bot_artifact_versions')).toBe(1);
  expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='document-validation-executed'").pluck().get(runId)).toBe(1);
  await f.finish(childId);console.log('SUPPLEMENT STAGE child-terminal',pass);
  await wait(()=>expect(f.admission(w,childId,source.turnId)?.state).toBe('released'));console.log('SUPPLEMENT STAGE admission-released',pass);
  await wait(()=>expect(f.attempts.row(a.id).settled_at).not.toBeNull());console.log('SUPPLEMENT STAGE attempt-settled',pass);
  const gate=f.quality.refreshNode(runId,'one');
  expect(gate.status).toBe(pass?'PASS':'FAIL');expect(f.quality.deliveryReadiness(runId).ready).toBe(pass);console.log('SUPPLEMENT STAGE document gate',pass,gate.status);
  expect(await f.call(id,'wy_work_result_list')).toHaveProperty('results');
  await f.readAll(id);
  if(!pass){await expect(f.call(id,'wy_work_request_delivery',{clientRequestId:'original-delivery',summary:'Only actual current checked document'})).rejects.toThrow();console.log('SUPPLEMENT STAGE delivery rejected',pass);return;}
  const delivered=await f.call(id,'wy_work_request_delivery',{clientRequestId:'original-delivery',summary:'Only actual current checked document'});
  expect(delivered.state).toBe('awaiting-original-drain');
  expect(f.plans.hostRun(runId).run.state).not.toBe('delivered');
  const lead=f.source(id);await f.finish(id);
  await wait(()=>expect(f.admission(w,id,lead.turnId)?.state).toBe('released'));
  // Result notifications may need their own actual coordinator turn; retain
  // this branch's boundary rather than invent a final delivery claim.
  f.hostRuntime.reconcile(w.id);
  const actual=f.plans.hostRun(runId).run;
  console.log('DOCUMENT GATE',JSON.stringify({pass,workRunId:runId,state:actual.state,artifact:artifact.ref,verificationRef:checked.operationRef,lead:lead.taskId,child:childId}));
  if(actual.state!=='delivered')expect(f.admissions.activeForRun(runId).length).toBeGreaterThan(0);
 },15000);
});
