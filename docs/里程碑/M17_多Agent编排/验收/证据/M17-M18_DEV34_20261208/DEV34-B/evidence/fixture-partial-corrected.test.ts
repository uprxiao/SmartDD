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
const tmp=()=>{if(!process.env.TMPDIR||!realpathSync(process.env.TMPDIR).startsWith('/private/tmp/willyou-dev34-b-'))throw Error('private TMPDIR required');return realpathSync(mkdtempSync(join(process.env.TMPDIR,'work-')));};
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
 function draft({other=false,ordinaryTaskId,confirmed=false,markdown='Only synthetic host materials. Exact number is 17.'}:{other?:boolean;ordinaryTaskId?:string;confirmed?:boolean;markdown?:string}={}){
  const t=other?otherTeam:team,d=works.createDraft({projectId:other?'other':'project',teamId:t.id,
    origin:ordinaryTaskId?{kind:'task',taskId:ordinaryTaskId}:{kind:'group',groupId:t.groupId},directoryId:other?'other-dir':'dir',clientRequestId:randomUUID(),
    requirement:{title:'Synthetic count document',markdown,workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'Current document states 17'}],attachments:[]}});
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

describe('DEV34 B — exact current HostTools node and strict contract',()=>{
 it('current runtime state includes actual node ref and exact contractDigest unambiguously distinct from plan/requirement digest',async()=>{
  const f=fixture();await f.qualify();const {w,taskId,p,runId}=await launchOne(f);
  const state=runtimeState(await f.readAll(taskId)),n=state.nodes.find((x:{nodeKey:string})=>x.nodeKey==='one');
  const expected=f.plans.hostNode(runId,'one').node;
  expect(n).toMatchObject({ref:expected.contract.ref,contractDigest:expected.row.contract_digest,digest:expected.row.contract_digest,state:'pending'});
  expect(n.contractDigest).not.toBe(p.digest);expect(n.contractDigest).not.toBe(w.requirement.digest);
  expect(state.prepareContract).toContain('node');expect(state.prepareContract).toContain('instruction');expect(state.prepareContract).toContain('contractDigest');
  const tool=f.hostTools.list({run:{taskId}} as unknown as RunContext).find(x=>x.name==='wy_work_prepare_attempt')!;
  expect((tool.inputSchema as {required?:string[]}).required?.sort()).toEqual(['instruction','node']);
  expect(attemptCount(f,runId)).toBe(0);
 });
 it('without current read, with missing required state, or partial requirement pages, exact short prepare is denied before any effect or attempt',async()=>{
  const f=fixture();await f.qualify();
  const {w,taskId,runId}=await launchOne(f,f.draft({markdown:'Synthetic approved long required input only.\n'+'m'.repeat(65000)}));
  const short={node:{itemId:'one'},instruction:'Use exact approved synthetic document'};
  const start=effectCount(f,taskId,'prepare-attempt');
  await expect(f.call(taskId,'wy_work_prepare_attempt',short)).rejects.toThrow(/当前|读取/);
  expect(effectCount(f,taskId,'prepare-attempt')).toBe(start);expect(attemptCount(f,runId)).toBe(0);
  await partialInputs(f,taskId,'current-runtime-state');
  await expect(f.call(taskId,'wy_work_prepare_attempt',short)).rejects.toThrow(/必要|读取/);
  expect(effectCount(f,taskId,'prepare-attempt')).toBe(start);expect(attemptCount(f,runId)).toBe(0);
  await partialInputs(f,taskId,'requirement:'+w.requirement.id,true);
  await expect(f.call(taskId,'wy_work_prepare_attempt',short)).rejects.toThrow(/必要|读取/);
  expect(effectCount(f,taskId,'prepare-attempt')).toBe(start);expect(attemptCount(f,runId)).toBe(0);
  expect(f.count('agent_delegations')).toBe(0);expect(f.count('agent_tasks')).toBe(1);
 },15000);
 it('explicit wrong plan/requirement digest, real cross WorkRun, unknown or group-only node and malformed payload cannot create any original attempt',async()=>{
  const f=fixture();await f.qualify();
  const first=await launchOne(f),w2=f.draft({other:true}),id2=await f.start(w2),confirmed=f.confirm(w2),otherAuthor=f.otherTeam.members.find(m=>m.revision.config.roleKeys.includes('author'))!;
  const p2=await f.submit(confirmed,id2,f.doc(confirmed,[f.task(confirmed,otherAuthor)]));expect(p2.state).toBe('validated');
  const a2=await f.accepted(confirmed,id2,p2);await f.actualStarted(id2);
  const {w,taskId,p,runId}=first,base=reserveInput(f,runId,'one');
  expect(a2.runId).not.toBe(runId);expect(f.actors.resolve(f.source(id2)).workRunId).toBe(a2.runId);
  expect(f.plans.hostNode(a2.runId,'one').node.row.contract_digest).not.toBe(base.contractDigest);
  expect(p.digest).not.toBe(base.contractDigest);expect(w.requirement.digest).not.toBe(base.contractDigest);
  const bad=[
   {...base,contractDigest:p.digest},
   {...base,contractDigest:w.requirement.digest},
   {...base,workRunId:a2.runId,contractDigest:f.plans.hostNode(a2.runId,'one').node.row.contract_digest},
   {...base,node:{itemId:'not-a-current-node'}},
   {...base,node:{itemId:'one',ticketId:'not-a-current-ticket'}},
   {...base,node:{itemId:'one',unexpected:'not-contract'}},
   {...base,unexpected:'extra-noncontract-field'},
  ];
  for(const input of bad){await f.readAll(taskId);await expect(f.call(taskId,'wy_work_prepare_attempt',input)).rejects.toThrow();
   expect(attemptCount(f,runId)).toBe(0);expect(attemptCount(f,a2.runId)).toBe(0);
  }
  expect(f.count('agent_delegations')).toBe(0);expect(f.count('agent_tasks')).toBe(2);
  expect(eventCount(f,w.id,'native-dispatch-intent')).toBe(0);expect(eventCount(f,confirmed.id,'native-dispatch-intent')).toBe(0);
 },15000);
 it('only node+instruction from actual full current read reserves exact strict original contract, idempotent key, and one real M14 delegation',async()=>{
  const f=fixture();await f.qualify();const {w,taskId,runId,source}=await launchOne(f);
  const state=runtimeState(await f.readAll(taskId)),chosen=state.nodes.find((n:{nodeKey:string})=>n.nodeKey==='one');
  const short={node:chosen.ref,instruction:'Use exact approved synthetic document'};
  expect(chosen.ref).toEqual({itemId:'one'});
  const a=await f.call(taskId,'wy_work_prepare_attempt',short),row=f.attempts.row(a.id),expected=f.plans.hostNode(runId,'one').node;
  expect(a).toMatchObject({state:'prepared',requestKey:row.request_key,workRunId:runId,nodeKey:'one',contractDigest:expected.row.contract_digest});
  expect(row).toMatchObject({work_run_id:runId,work_id:w.id,node_key:'one',contract_digest:expected.row.contract_digest,source_task_id:taskId,source_run_id:source.runId,source_turn_id:source.turnId,instruction:short.instruction});
  expect(attemptCount(f,runId)).toBe(1);expect(f.count('agent_delegations')).toBe(0);expect(f.count('agent_tasks')).toBe(1);
  await f.readAll(taskId);const same=await f.call(taskId,'wy_work_prepare_attempt',short);expect(same).toEqual(a);
  await f.readAll(taskId);const explicit=await f.call(taskId,'wy_work_prepare_attempt',{...short,workRunId:runId,contractDigest:row.contract_digest});expect(explicit).toEqual(a);
  await f.readAll(taskId);await expect(f.call(taskId,'wy_work_prepare_attempt',{...short,instruction:'Changed actual intent'})).rejects.toThrow('异意图');
  expect(attemptCount(f,runId)).toBe(1);expect(f.attempts.row(a.id).request_key).toBe(row.request_key);
  await f.readAll(taskId);const d=await f.call(taskId,'wy_work_dispatch',{attemptId:a.id});
  await f.actualStarted(d.childTaskId);expect(d.childTaskId).not.toBe(taskId);
  const actual=f.db.prepare('SELECT parent_task_id,child_task_id,parent_run_id,request_key FROM agent_delegations WHERE delegation_id=?').get(d.delegationId);
  expect(actual).toMatchObject({parent_task_id:taskId,child_task_id:d.childTaskId,parent_run_id:source.runId,request_key:row.request_key});
  await f.readAll(taskId);await f.call(taskId,'wy_work_dispatch',{attemptId:a.id});
  expect(f.count('agent_tasks')).toBe(2);expect(f.count('agent_delegations')).toBe(1);expect(f.count('agent_delegation_attempts')).toBe(1);expect(attemptCount(f,runId)).toBe(1);
 });
 it('legitimate group ticket exact current ref works; group only or wrong ticket never substitutes a node',async()=>{
  const f=fixture();await f.qualify();let w=f.draft();const id=await f.start(w);w=f.confirm(w);
  const {kind,stageId,...ticket}=f.task(w,f.author,{id:'t1'});
  const group={kind:'group' as const,id:'g',stageId:'phase',goal:'Single exact scoped group ticket',dependsOn:[],entryTicketIds:['t1'],exitTicketIds:['t1'],tickets:[ticket]};
  const p=await f.submit(w,id,f.doc(w,[group],{delivery:[{node:{itemId:'g',ticketId:'t1'},outputKey:'out'}]}));expect(p.state).toBe('validated');
  const {runId}=await f.accepted(w,id,p);await f.actualStarted(id);
  const state=runtimeState(await f.readAll(id)),selected=state.nodes.find((n:{nodeKey:string})=>n.nodeKey==='g/t1');
  expect(selected.ref).toEqual({itemId:'g',ticketId:'t1'});
  await expect(f.call(id,'wy_work_prepare_attempt',{node:{itemId:'g'},instruction:'Exact group job only'})).rejects.toThrow();
  await f.readAll(id);await expect(f.call(id,'wy_work_prepare_attempt',{node:{itemId:'g',ticketId:'not-t1'},instruction:'Exact group job only'})).rejects.toThrow();
  expect(attemptCount(f,runId)).toBe(0);
  await f.readAll(id);const a=await f.call(id,'wy_work_prepare_attempt',{node:selected.ref,instruction:'Exact group job only'});
  expect(a).toMatchObject({nodeKey:'g/t1',contractDigest:f.plans.hostNode(runId,'g/t1').node.row.contract_digest,state:'prepared'});
  expect(attemptCount(f,runId)).toBe(1);
 });
 it('a real child terminal updates current runtime-state after the lead read; old complete read cannot authorize a new short attempt until re-read',async()=>{
  const f=fixture();await f.qualify();let w=f.draft(),id=await f.start(w);w=f.confirm(w);
  const t1=f.task(w,f.author,{id:'one'}),t2=f.task(w,f.reviewer,{id:'two'});
  const p=await f.submit(w,id,f.doc(w,[t1,t2],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'}]}));expect(p.state).toBe('validated');
  const {runId}=await f.accepted(w,id,p);await f.actualStarted(id);
  const ch=await childFor(f,id,runId),lead=f.source(id);
  const old=await f.readAll(id),oldState=runtimeState(old);
  const before=f.plans.hostNode(runId,'one').node.row.state;
  await f.finish(ch.childId);await wait(()=>expect(f.admission(w,ch.childId,ch.source.turnId)?.state).toBe('released'));
  await wait(()=>expect(f.attempts.row(ch.a.id).settled_at).not.toBeNull());
  expect(f.source(id)).toEqual(lead);
  expect(f.plans.hostNode(runId,'one').node.row.state).not.toBe(before);
  // Read-only diagnostic of the live authority, not a new gate receipt.
  expect(f.runtime.current(f.runtime.identity(lead)).digest).not.toBe(old.current.digest);
  const candidate=oldState.nodes.find((n:{nodeKey:string})=>n.nodeKey==='two').ref,args={node:candidate,instruction:'Second independent host document'};
  const beforeEffects=effectCount(f,id,'prepare-attempt');await expect(f.call(id,'wy_work_prepare_attempt',args)).rejects.toThrow(/变化|重新读取|当前交接/);
  expect(effectCount(f,id,'prepare-attempt')).toBe(beforeEffects);expect(attemptCount(f,runId)).toBe(1);
  const reread=runtimeState(await f.readAll(id));expect(reread.nodes.find((n:{nodeKey:string})=>n.nodeKey==='two').ref).toEqual(candidate);
  const next=await f.call(id,'wy_work_prepare_attempt',args);expect(next).toMatchObject({nodeKey:'two',state:'prepared',contractDigest:f.plans.hostNode(runId,'two').node.row.contract_digest});
  expect(attemptCount(f,runId)).toBe(2);
 },15000);
});

describe('DEV34 B — exact original reattempt contract through real HostTools',()=>{
 it('only original formal leader with current full read and exact previous/reason may prepare omitted-field real reattempt; wrong keys/roles stay closed',async()=>{
  const f=fixture();await f.qualify();let w=f.draft(),id=await f.start(w);w=f.confirm(w);
  const t=f.task(w,f.author,{failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'}});
  const p=await f.submit(w,id,f.doc(w,[t]));expect(p.state).toBe('validated');
  const {runId}=await f.accepted(w,id,p);await f.actualStarted(id);
  const ch=await childFor(f,id,runId),lead=f.source(id);
  const full={...ch.input,previousId:ch.a.id,reason:'business-rework'},short={node:ch.input.node,instruction:ch.input.instruction,previousId:ch.a.id,reason:'business-rework'};
  await f.readAll(ch.childId);await expect(f.call(ch.childId,'wy_work_prepare_reattempt',full)).rejects.toThrow();
  expect(effectCount(f,ch.childId,'prepare-reattempt')).toBe(0);expect(attemptCount(f,runId)).toBe(1);
  const artifact=await submittedDocument(f,ch.childId,ch.a.id,'Count: 18'),checked=await checkedDocument(f,ch.childId,ch.a.id);
  expect(checked.receipt.proof.observations).toMatchObject([{target:artifact.ref,status:'fail'}]);
  await f.readAll(ch.childId);await f.call(ch.childId,'wy_work_register_evidence',{attemptId:ch.a.id,operationRef:checked.receipt.operationRef});
  await f.finish(ch.childId);await wait(()=>expect(f.admission(w,ch.childId,ch.source.turnId)?.state).toBe('released'));await wait(()=>expect(f.attempts.row(ch.a.id).settled_at).not.toBeNull());
  expect(f.quality.refreshNode(runId,'one').status).toBe('FAIL');
  expect(f.lifecycle.authorizeBusinessRework(f.attempts.row(ch.a.id),'business-rework')).toBe(true);
  expect(f.source(id)).toEqual(lead);
  const preEffects=effectCount(f,id,'prepare-reattempt');
  await expect(f.call(id,'wy_work_prepare_reattempt',short)).rejects.toThrow();expect(effectCount(f,id,'prepare-reattempt')).toBe(preEffects);
  await partialInputs(f,id,'current-runtime-state');await expect(f.call(id,'wy_work_prepare_reattempt',short)).rejects.toThrow();expect(effectCount(f,id,'prepare-reattempt')).toBe(preEffects);
  for(const invalid of [
    {node:short.node,instruction:short.instruction,reason:short.reason},
    {node:short.node,instruction:short.instruction,previousId:short.previousId},
    {...short,reason:'not-authorized'},
    {...short,previousId:randomUUID()},
    {...full,contractDigest:p.digest},
    {...full,workRunId:randomUUID()},
    {...full,node:{itemId:'missing-node'}},
  ]){
   await f.readAll(id);await expect(f.call(id,'wy_work_prepare_reattempt',invalid)).rejects.toThrow();
   expect(attemptCount(f,runId)).toBe(1);
  }
  await f.readAll(id);const next=await f.call(id,'wy_work_prepare_reattempt',short),row=f.attempts.row(next.id);
  expect(next).toMatchObject({state:'prepared',ordinal:2,previousAttemptId:ch.a.id,reason:'business-rework',contractDigest:ch.input.contractDigest,workRunId:runId,nodeKey:'one'});
  expect(row).toMatchObject({work_run_id:runId,node_key:'one',contract_digest:ch.input.contractDigest,source_task_id:id,source_run_id:lead.runId,source_turn_id:lead.turnId,member_id:f.author.id,previous_attempt_id:ch.a.id});
  expect(row.request_key).not.toBe(f.attempts.row(ch.a.id).request_key);
  expect(attemptCount(f,runId)).toBe(2);expect(f.count('agent_tasks')).toBe(2);expect(f.count('agent_delegations')).toBe(1);
  // The unchanged common service may return the original next receipt or
  // explicitly reject a previousId no longer current. In either case no new
  // ordinal, task, delegation or key may be minted.
  await f.readAll(id);let duplicate:unknown=null;
  try{duplicate=await f.call(id,'wy_work_prepare_reattempt',short);expect(duplicate).toMatchObject({id:next.id,requestKey:row.request_key});}
  catch(error){expect(String(error)).toContain('原尝试');console.log('ORIGINAL REATTEMPT REPLAY SAFELY REFUSED',String(error));}
  await f.readAll(id);await expect(f.call(id,'wy_work_prepare_reattempt',{...short,instruction:'Different intent'})).rejects.toThrow();
  expect(attemptCount(f,runId)).toBe(2);expect(f.attempts.row(next.id).request_key).toBe(row.request_key);
  await f.readAll(id);const replay=await f.call(id,'wy_work_dispatch',{attemptId:next.id});
  expect(replay).toMatchObject({childTaskId:ch.childId,delegationId:ch.dispatched.delegationId});
  expect(f.count('agent_tasks')).toBe(2);expect(f.count('agent_delegations')).toBe(1);expect(f.count('agent_delegation_attempts')).toBe(2);
 },15000);
});
