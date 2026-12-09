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
import {DocumentEvidenceAuthority,observeDocumentText} from './document-evidence-authority';
import {markdownTemplate,renderArtifact} from './work-markdown';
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
const tmp=()=>{if(!process.env.TMPDIR||!realpathSync(process.env.TMPDIR).startsWith('/private/tmp/willyou-dev33a-b-'))throw Error('private TMPDIR required');return realpathSync(mkdtempSync(join(process.env.TMPDIR,'work-')));};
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
 return {root,projectDir,otherDir,state,db,store,methods,method,methodId,works,teams,team,otherTeam,leader,author,reviewer,runs,tasks,delegations,actors,plans,attempts,artifacts,repo,content,evidence,documentEvidence,quality,budget,profiles,privateLeads,privateWorkspaces,resource,admissions,lifecycle,results,runtime,hostRuntime,hostTools,control,preparation,launches,instances,projection,businessBusy,profileState,qualify,draft,scope,confirm,task,doc,launchInput,source,instance,call,readAll,owner,count,actualStarted,start,submit,settleInput,finish,admission,accepted,native,qualification,epoch};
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

describe('DEV33a B — optional method availability and original physical lead',()=>{
 it('optional offered package unavailable: retain exact original version, conceal bytes, nonmethod plan/accept still authorized',async()=>{
  const f=fixture({leadMethod:true});await f.qualify();let w=f.draft(),id=await f.start(w);
  const old=f.actors.resolve(f.source(id)),claim=f.privateLeads.current(f.owner(w,id));
  expect(claim.methods).toEqual([{capabilityId:f.methodId,packageDigest:f.method.packageDigest}]);
  const before=await f.readAll(id,true);expect(before.current.inputs.some((v:{ref:string})=>v.ref.startsWith('method:'))).toBe(true);
  const fault=methodFault(f);w=f.confirm(w);
  expect(f.preparation.status(f.scope(w))).toMatchObject({state:'ready',taskId:id});
  expect(f.preparation.start(f.scope(w))).toMatchObject({state:'queued',taskId:id});
  expect(f.store.turns(id)).toHaveLength(1);
  expect(f.privateLeads.current(f.owner(w,id))).toEqual(claim);
  expect(f.actors.resolve(f.source(id))).toMatchObject({bindingId:old.bindingId,memberRevisionId:old.memberRevisionId});
  expect(f.admissions.currentEffect(id,f.source(id).turnId,f.source(id).runId)).toBe(true);
  const after=await f.readAll(id,true),m=metadata(after.current).methods;
  expect(m).toEqual([expect.objectContaining({id:f.methodId,packageDigest:f.method.packageDigest,delivery:'unavailable-optional'})]);
  expect(after.current.inputs.some((x:{ref:string})=>x.ref.startsWith('method:'))).toBe(false);
  expect(Object.values(after.bodies).some(b=>b.includes('UNAVAILABLE_PRIVATE_OPTIONAL_BYTES'))).toBe(false);
  await expect(f.call(id,'wy_work_input',{ref:fault.ref,offset:0})).rejects.toThrow();
  const p=await f.submit(w,id,f.doc(w));expect(p.state).toBe('validated');
  const accepted=await f.accepted(w,id,p);expect(accepted.a.state).toBe('accepted');
  expect(f.privateLeads.current(f.owner(w,id))).toEqual(claim);expect(f.count('agent_tasks')).toBe(1);
  expect(eventCount(f,w.id,'lead-private-workspace-created')).toBe(1);
  await f.actualStarted(id);
  const formal=await f.readAll(id,true);expect(metadata(formal.current).methods).toEqual([expect.objectContaining({id:f.methodId,packageDigest:f.method.packageDigest,delivery:'unavailable-optional'})]);
  expect(formal.current.inputs.some((x:{ref:string})=>x.ref.startsWith('method:'))).toBe(false);
 });
 it('optional method already unavailable before preparation: new original claim offers none; restoring package cannot silently add it to same task',async()=>{
  const f=fixture({leadMethod:true});await f.qualify();const fault=methodFault(f),w=f.draft(),id=await f.start(w);
  const claim=f.privateLeads.current(f.owner(w,id));expect(claim.methods).toEqual([]);
  const before=await f.readAll(id,true);expect(metadata(before.current).methods).toEqual([]);
  expect(before.current.inputs.some((x:{ref:string})=>x.ref.startsWith('method:'))).toBe(false);
  fault.restore();
  expect(f.preparation.start(f.scope(w))).toMatchObject({state:'queued',taskId:id});
  expect(f.privateLeads.current(f.owner(w,id))).toEqual(claim);
  const after=await f.readAll(id,true);expect(metadata(after.current).methods).toEqual([]);
  await expect(f.call(id,'wy_work_input',{ref:fault.ref,offset:0})).rejects.toThrow();
  expect(f.store.turns(id)).toHaveLength(1);expect(f.count('agent_tasks')).toBe(1);
 });
 it('optional lead policy does not relax an actually selected required method whose original bytes became unavailable',async()=>{
  const f=fixture({leadMethod:true,childMethod:true});await f.qualify();let w=f.draft(),id=await f.start(w);w=f.confirm(w);
  const p=await f.submit(w,id,f.doc(w));expect(p.state).toBe('validated');expect(p.document?.entries[0]).toMatchObject({methods:[{capabilityId:f.methodId,packageDigest:f.method.packageDigest}]});
  const claim=f.privateLeads.current(f.owner(w,id)),source=f.source(id);
  methodFault(f);await f.finish(id);await wait(()=>expect(f.admission(w,id,source.turnId)?.state).toBe('released'));
  const blocked=f.launches.prepareWork(f.launchInput(w,p));expect(blocked.state).toBe('rejected');
  expect(blocked.checks.find(c=>c.key==='required-methods')?.state).toBe('blocked');
  expect(f.launches.acceptWork(f.settleInput(blocked,w))).toMatchObject({state:'rejected',run:null,receipt:{id:blocked.receipt?.id}});
  expect(f.privateLeads.current(f.owner(w,id))).toEqual(claim);
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('agent_delegations')).toBe(0);
  expect(f.instances.flatMap(x=>x.turns)).toHaveLength(1);
 });
 it('presentation-only revision does not replace the original private lead or its method offer',async()=>{
  const f=fixture({leadMethod:true});await f.qualify();const w=f.draft(),id=await f.start(w),a=f.actors.resolve(f.source(id)),claim=f.privateLeads.current(f.owner(w,id));
  const changed=f.teams.updateMember({projectId:'project',teamId:f.team.id,instanceId:f.leader.id,expectedRevisionId:f.leader.revision.id,
    review:f.leader.revision.review,config:{...f.leader.revision.config,name:'Display name only'}});
  // The current exact original execution binding, not the new display version,
  // determines this task and its original offered package digest.
  expect(f.teams.getTeam({projectId:'project',teamId:f.team.id}).members.find(x=>x.id===f.leader.id)!.revision.id).not.toBe(a.memberRevisionId);
  expect(f.preparation.start(f.scope(w))).toMatchObject({state:'queued',taskId:id});
  expect(f.actors.resolve(f.source(id))).toMatchObject({bindingId:a.bindingId,memberRevisionId:a.memberRevisionId});
  expect(f.privateLeads.current(f.owner(w,id))).toEqual(claim);
  expect(f.store.turns(id)).toHaveLength(1);
 });
});

describe('DEV33a B — direct already-issued turn and reattempt role',()=>{
 it('direct logical node consumes the already-issued capped native turn only; different member dispatch cannot reserve another real turn',async()=>{
  const f=fixture();await f.qualify();let w=f.draft();
  f.budget.savePolicy({...f.scope(w),expectedRevisionId:null,policy:{maxManagedTurns:2,estimateLimit:null,hardMoneyLimit:null},reason:'Fixture exact 2 managed turns'});
  const id=await f.start(w);w=f.confirm(w);
  const direct=f.task(w,f.leader,{id:'direct'}),other=f.task(w,f.author,{id:'other'});
  const p=await f.submit(w,id,f.doc(w,[direct,other],{delivery:[{node:{itemId:'direct'},outputKey:'out'},{node:{itemId:'other'},outputKey:'out'}]}));
  expect(p.state).toBe('validated');
  const {runId}=await f.accepted(w,id,p);await f.actualStarted(id);
  const formal=f.source(id),budgetBefore=f.budget.getForUser(f.scope(w));
  expect(budgetBefore.usedManagedTurns).toBe(2);expect(budgetBefore.reservedManagedTurns).toBe(0);expect(budgetBefore.operations).toHaveLength(2);
  expect(f.instances.flatMap(x=>x.turns)).toHaveLength(2);
  await f.readAll(id);
  const ordinary=await f.call(id,'wy_work_prepare_attempt',reserveInput(f,runId,'other'));await f.readAll(id);
  await expect(f.call(id,'wy_work_dispatch',{attemptId:ordinary.id})).rejects.toThrow('准入');
  expect(f.attempts.row(ordinary.id).state).toBe('prepared');
  expect(f.count('agent_delegations')).toBe(0);expect(f.count('agent_tasks')).toBe(1);
  await f.readAll(id);
  const a=await f.call(id,'wy_work_prepare_attempt',reserveInput(f,runId,'direct'));await f.readAll(id);
  const decision=await f.call(id,'wy_work_dispatch',{attemptId:a.id});
  expect(decision).toMatchObject({mayIssueNative:false,direct:true,attempt:{id:a.id,state:'active'}});
  expect(f.attempts.row(a.id)).toMatchObject({agent_task_id:id,agent_run_id:formal.runId,agent_turn_id:formal.turnId,member_id:f.leader.id,delegation_id:null});
  expect(f.budget.getForUser(f.scope(w)).operations).toEqual(budgetBefore.operations);
  expect(f.count('agent_tasks')).toBe(1);expect(f.count('agent_delegations')).toBe(0);
  expect(f.instances.flatMap(x=>x.turns)).toHaveLength(2);
  const artifact=await submittedDocument(f,id,a.id,'Count: 17');
  const checked=await checkedDocument(f,id,a.id);expect(checked.receipt.proof.observations).toMatchObject([{target:artifact.ref,status:'pass'}]);
  await f.readAll(id);await f.call(id,'wy_work_register_evidence',{attemptId:a.id,operationRef:checked.receipt.operationRef});
  expect(f.budget.getForUser(f.scope(w)).operations).toHaveLength(2);
  expect(f.instances.flatMap(x=>x.turns)).toHaveLength(2);
 });
 it('prepare-reattempt only current accepted leader: member denied before effect, original deterministic FAIL can reserve real next attempt',async()=>{
  const f=fixture();await f.qualify();let w=f.draft(),id=await f.start(w);
  const preparation=f.actors.resolve(f.source(id));expect(f.qualification.context.authorize(preparation,'prepare-reattempt')).toBe(false);
  w=f.confirm(w);const t=f.task(w,f.author,{failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'}});
  const p=await f.submit(w,id,f.doc(w,[t]));expect(p.state).toBe('validated');
  const {runId}=await f.accepted(w,id,p);await f.actualStarted(id);
  const leadActor=f.actors.resolve(f.source(id)),ch=await childFor(f,id,runId),actor=f.actors.resolve(ch.source);
  expect(leadActor.phase).toBe('accepted');expect(leadActor.nodeKey).toBeNull();expect(actor.nodeKey).toBe('one');
  expect(f.qualification.context.authorize(actor,'prepare-reattempt')).toBe(false);
  const reattempt={...ch.input,previousId:ch.a.id,reason:'business-rework'};
  await f.readAll(ch.childId);
  await expect(f.call(ch.childId,'wy_work_prepare_reattempt',reattempt)).rejects.toThrow();
  expect(effectCount(f,ch.childId,'prepare-reattempt')).toBe(0);expect(f.count('bot_execution_attempts')).toBe(1);
  const artifact=await submittedDocument(f,ch.childId,ch.a.id,'Count: 18'),check=await checkedDocument(f,ch.childId,ch.a.id);
  expect(check.receipt.proof.observations).toMatchObject([{target:artifact.ref,status:'fail'}]);
  await f.readAll(ch.childId);await f.call(ch.childId,'wy_work_register_evidence',{attemptId:ch.a.id,operationRef:check.receipt.operationRef});
  await f.finish(ch.childId);await wait(()=>expect(f.admission(w,ch.childId,ch.source.turnId)?.state).toBe('released'));await wait(()=>expect(f.attempts.row(ch.a.id).settled_at).not.toBeNull());
  expect(f.quality.refreshNode(runId,'one').status).toBe('FAIL');
  expect(f.lifecycle.authorizeBusinessRework(f.attempts.row(ch.a.id),'business-rework')).toBe(true);
  expect(f.qualification.context.authorize(f.actors.resolve(f.source(id)),'prepare-reattempt')).toBe(true);
  await f.readAll(id);
  const next=await f.call(id,'wy_work_prepare_reattempt',reattempt);
  expect(next).toMatchObject({state:'prepared',previousAttemptId:ch.a.id,ordinal:2,reason:'business-rework'});
  expect(f.attempts.row(next.id)).toMatchObject({member_id:f.author.id,previous_attempt_id:ch.a.id,source_task_id:id});
  expect(effectCount(f,id,'prepare-reattempt')).toBe(1);
  expect(f.count('agent_tasks')).toBe(2);expect(f.count('agent_delegations')).toBe(1);expect(f.count('bot_execution_attempts')).toBe(2);
 });
});

describe('DEV33a B — exact sealed bytes and original document receipt',()=>{
 it('canonical artifact section equality removes one framing LF only, not leading/trailing authored whitespace',()=>{
  const make=(result:string)=>{const artifact=renderArtifact('generic',{fixture:'private only'},{goal:'goal',result,evidence:'evidence',limits:'limit'});return {markdown:artifact.bytes.toString('utf8'),template:artifact.template};};
  const check=(text:string)=>({kind:'section-text' as const,outputKey:'out',section:'result',match:'equals' as const,text});
  expect(observeDocumentText(make('Count: 17'),check('Count: 17'))).toMatchObject({actual:'Count: 17',status:'pass'});
  expect(observeDocumentText(make(' Count: 17 '),check('Count: 17'))).toMatchObject({actual:' Count: 17 ',status:'fail'});
  expect(observeDocumentText(make(' Count: 17 '),check(' Count: 17 '))).toMatchObject({actual:' Count: 17 ',status:'pass'});
  expect(observeDocumentText(make('\nCount: 17\n\n'),check('Count: 17'))).toMatchObject({actual:'\nCount: 17\n',status:'fail'});
  expect(observeDocumentText(make('Count: 17\r\nNext: 2'),check('Count: 17\r\nNext: 2'))).toMatchObject({actual:'Count: 17\nNext: 2',status:'pass'});
 });
 it.each([false,true])('actual document equals whitespace with exact current artifact and receipt key; exact match=%s',async(match)=>{
  const f=fixture();await f.qualify();let w=f.draft(),id=await f.start(w);w=f.confirm(w);
  const t=f.task(w,f.author,{validation:[{key:'check',criterionIds:['AC1'],expected:'Exact literal whitespace counts',documentCheck:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:match?' Count: 17 ':'Count: 17'}}]});
  const p=await f.submit(w,id,f.doc(w,[t]));expect(p.state).toBe('validated');
  const {runId}=await f.accepted(w,id,p);await f.actualStarted(id);
  const ch=await childFor(f,id,runId),artifact=await submittedDocument(f,ch.childId,ch.a.id,' Count: 17 ');
  const checked=await checkedDocument(f,ch.childId,ch.a.id);
  expect(checked.receipt.proof.observations).toMatchObject([{target:artifact.ref,status:match?'pass':'fail'}]);
  const event=f.db.prepare("SELECT payload_json FROM bot_work_events WHERE id=? AND work_run_id=?").pluck().get(checked.receipt.operationRef.slice('document-check:'.length),runId) as string;
  expect(JSON.parse(event).fact.actual).toBe(' Count: 17 ');
  const count=eventCount(f,w.id,'document-validation-executed'),effects=effectCount(f,ch.childId,'verify-document');
  const args={attemptId:ch.a.id,clientRequestId:checked.input.clientRequestId};
  const def=f.hostTools.list({run:{taskId:ch.childId}} as unknown as RunContext).find(x=>x.name==='wy_work_document_receipt');
  expect(def?.annotations).toMatchObject({readOnlyHint:true,idempotentHint:true});
  const recovered=await f.call(ch.childId,'wy_work_document_receipt',args);
  expect(recovered).toEqual({operationRef:checked.receipt.operationRef,proof:checked.receipt.proof});
  expect(await f.call(ch.childId,'wy_work_document_receipt',args)).toEqual(recovered);
  expect(await f.call(ch.childId,'wy_work_document_receipt',{...args,clientRequestId:'different-unknown-key'})).toBeNull();
  await expect(f.call(id,'wy_work_document_receipt',args)).rejects.toThrow();
  await expect(f.call(ch.childId,'wy_work_document_receipt',{...args,attemptId:randomUUID()})).rejects.toThrow();
  expect(eventCount(f,w.id,'document-validation-executed')).toBe(count);expect(effects).toBe(1);
  expect(effectCount(f,ch.childId,'verify-document')).toBe(effects);
  // Fault only this private immutable artifact after taking original receipt;
  // a receipt query must not reissue validation or return unaudited proof.
  const loc=f.repo.content.artifactLocation(f.repo.owner(w.id),artifact.content),path=join(loc.root,loc.relativePath),old=readFileSync(path);
  chmodSync(path,0o600);writeFileSync(path,Buffer.concat([old,Buffer.from('\nprivate changed bytes')]));
  await expect(f.call(ch.childId,'wy_work_document_receipt',args)).rejects.toThrow();
  expect(eventCount(f,w.id,'document-validation-executed')).toBe(count);
  expect(effectCount(f,ch.childId,'verify-document')).toBe(effects);
 });
});
