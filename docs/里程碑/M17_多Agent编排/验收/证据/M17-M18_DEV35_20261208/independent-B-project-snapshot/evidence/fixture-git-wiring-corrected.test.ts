// Independent private DEV33 B replay fixture. Copy beside frozen production
// Bot services only after coordinator approves snapshot. No real driver/OS child.
import {execFileSync} from 'node:child_process';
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
const tmp=()=>{if(!process.env.TMPDIR||!realpathSync(process.env.TMPDIR).startsWith('/private/tmp/willyou-dev35-b-'))throw Error('private TMPDIR required');return realpathSync(mkdtempSync(join(process.env.TMPDIR,'work-')));};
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
 const gitInputs=new M14GitInputAuthority({store,attempts,artifacts:repo,plans});attempts.attachGitInputs(gitInputs);
 const artifacts=new BotArtifactService(attempts,repo,new M14GitArtifactAuthority(store)),evidence=new BotEvidenceService(attempts,repo);
 artifacts.attachGitInputs((row,proof)=>gitInputs.verifyCandidate(row,proof));
 evidence.attachDeferredMissing((row,target,paths)=>gitInputs.verifyMissing(row,target,paths));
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
 function draft({other=false,ordinaryTaskId,confirmed=false,directoryId,markdown='Only synthetic host materials. Exact number is 17.'}:{other?:boolean;ordinaryTaskId?:string;confirmed?:boolean;directoryId?:string;markdown?:string}={}){
  const t=other?otherTeam:team,d=works.createDraft({projectId:other?'other':'project',teamId:t.id,
    origin:ordinaryTaskId?{kind:'task',taskId:ordinaryTaskId}:{kind:'group',groupId:t.groupId},directoryId:directoryId??(other?'other-dir':'dir'),clientRequestId:randomUUID(),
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


const PROJECT_POLICY='willyou-host-project-snapshot-read-v1';
const SRC='src/[计算] 示例.ts',SECOND='second.txt',EXTRA='other-approved-only.txt',EMPTY='empty.ts';
function repoFixture(f:F,root=f.projectDir,label='P1'){
 // All paths and bytes are locally constructed in this suite's private root.
 if(!realpathSync(root).startsWith(f.root+'/'))throw Error('fixture repository outside private root');
 const git=(...args:string[])=>execFileSync('git',['-c','protocol.allow=never','-c','core.hooksPath=/dev/null','--no-pager','-C',root,...args],{
  encoding:'utf8',timeout:8000,maxBuffer:2*1024*1024,stdio:['ignore','pipe','pipe'],
  env:{PATH:'/usr/bin:/bin',LANG:'C',HOME:f.root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1'}
 }).trim();
 git('init','--initial-branch=main');git('config','user.name','DEV35 Synthetic');git('config','user.email','fixture@example.test');
 mkdirSync(join(root,'src'));
 // >32KiB valid UTF-8 and multibyte split/pagination marker.
 const source='// Exact synthetic source '+label+'\nexport const count = 17;\n'+('// 公开合成库存条目 '+label+'\n').repeat(2400);
 const byPath:Record<string,string>={[SRC]:source,[SECOND]:'Second exact node source '+label+'\n',[EXTRA]:'Other unapproved ordinary source '+label+'\n',[EMPTY]:'','.env':'SYNTHETIC-NONSECRET-POLICY-FIXTURE\n'};
 for(const [p,v] of Object.entries(byPath))writeFileSync(join(root,p),v,{mode:0o600});
 symlinkSync(SECOND,join(root,'pointer.ts'));writeFileSync(join(root,'binary.dat'),Buffer.from([0,255,0]));
 git('add','--all');git('commit','-m','Fixture exact source snapshot');
 const head=git('rev-parse','HEAD'),blobs=Object.fromEntries(Object.keys(byPath).map(path=>[path,git('rev-parse',head+':'+path)]));
 writeFileSync(join(root,'untracked.ts'),'Untracked synthetic input');
 const advance=(path:string,bytes:string)=>{writeFileSync(join(root,path),bytes);git('add','--',path);git('commit','-m','Advance private fixture HEAD');return git('rev-parse','HEAD');};
 return {root,git,head,blobs,byPath,advance};
}
const access=(paths:string[]):TaskInput['access']=>({workspace:'shared-directory',mode:'enforced-read-only',policyRef:PROJECT_POLICY,paths:paths.map(path=>({path,operation:'read'}))});
const readTask=(f:F,w:ReturnType<F['draft']>,member:Member=f.author,id='one',paths=[SRC],override:Partial<TaskInput>={})=>f.task(w,member,{id,access:access(paths),...override});
const grantEvent=(f:F,runId:string)=>{
 const raw=f.db.prepare("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='private-document-launch-authority'").all(runId) as {id:string;payload_json:string}[];
 expect(raw).toHaveLength(1);const payload=JSON.parse(raw[0].payload_json);
 expect(payload.digest).toBe(botCanonicalDigest(payload.grant));return {id:raw[0].id,...payload};
};
const physical=(path:string)=>{const s=lstatSync(path,{bigint:true});return {path:realpathSync(path),device:String(s.dev),inode:String(s.ino)};};
function projectSources(read:{markdown:string;inputs:any[]}){
 const sources=metadata(read).projectSources??[];
 for(const s of sources){expect(read.inputs.find(i=>i.ref===s.ref)).toMatchObject({digest:s.digest,mime:'text/plain'});expect(read.inputs.find(i=>i.ref===s.ref).required).not.toBe(false);}
 return sources as {ref:string;path:string;commit:string;blob:string;digest:string;bytes:number}[];
}
const noProjectBytes=(doc:{markdown:string;inputs:any[]})=>{expect(doc.inputs.some(x=>x.ref.startsWith('project-source:'))).toBe(false);expect(metadata(doc).projectSources??[]).toEqual([]);};
async function stage(f:F,paths=[SRC],other=false,opts?:Partial<TaskInput>){
 let w=f.draft({other}),id=await f.start(w);w=f.confirm(w);
 const member=other?f.otherTeam.members.find(x=>x.revision.config.roleKeys.includes('author'))!:f.author;
 const p=await f.submit(w,id,f.doc(w,[readTask(f,w,member,'one',paths,opts)]));
 return {w,id,p,member,source:f.source(id)};
}
async function settlePrep(f:F,q:Awaited<ReturnType<typeof stage>>){
 await f.finish(q.id);await wait(()=>expect(f.admission(q.w,q.id,q.source.turnId)?.state).toBe('released'));
 return f.launchInput(q.w,q.p);
}
const documentArgs=(attemptId:string)=>({attemptId,clientRequestId:'source-read-report',outputKey:'out',sections:{goal:'Exact approved source input',result:'Count: 17',evidence:'Read original committed source',limits:'No raw or project write'},gitCandidate:null});
const readPageSet=async(f:F,taskId:string,ref:string,receiptId?:string)=>{
 let next:number|null=0;const pieces:Buffer[]=[],texts:string[]=[];let endPage:any;
 while(next!==null){endPage=await f.call(taskId,'wy_work_input',{ref,offset:next});if(receiptId)expect(endPage.contextReceiptId).toBe(receiptId);
  pieces.push(Buffer.from(endPage.base64,'base64'));if(endPage.text!==undefined)texts.push(endPage.text);next=endPage.nextOffset;
 }
 const bytes=Buffer.concat(pieces);expect(endPage.mode).toBe('full-read');expect(sha(bytes)).toBe(endPage.digest);return {bytes,text:texts.join(''),endPage};
};

describe('DEV35 B — actual host preflight, private M14 carriers, committed source refs',()=>{
 it('explicit committed scope is bound to original user preflight and accepted grant; different nodes read only their own original frozen bytes after HEAD/dirty changes',async()=>{
  const f=fixture({trustNativeRead:false}),g=repoFixture(f);await f.qualify();let w=f.draft(),id=await f.start(w);
  const prep=await f.readAll(id);noProjectBytes(prep.current);
  await expect(f.call(id,'wy_work_input',{ref:SRC,offset:0})).rejects.toThrow();
  w=f.confirm(w);const a=readTask(f,w,f.author,'one',[SRC,EMPTY]),b=readTask(f,w,f.reviewer,'two',[SECOND]),
   plan=await f.submit(w,id,f.doc(w,[a,b],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'}]}));
  expect(plan.state).toBe('validated');const q={w,id,p:plan,source:f.source(id),member:f.author};
  // Dirty bytes are never the committed authorization source.
  writeFileSync(join(g.root,SRC),'Uncommitted replacement before preflight');
  const input=await settlePrep(f,q),prepared=f.launches.prepareWork(input);
  expect(prepared.state).toBe('prepared');
  expect(prepared.checks.find(c=>c.key==='enforced-access')?.actual).toContain(g.head);
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_execution_attempts')).toBe(0);expect(f.count('agent_delegations')).toBe(0);
  const accepted=f.launches.acceptWork(f.settleInput(prepared,w));expect(accepted.state).toBe('accepted');const runId=accepted.run!.id;
  const {grant}=grantEvent(f,runId),reads=grant.projectReads;
  expect(grant).toMatchObject({workId:w.id,runId,planId:plan.id,planDigest:plan.digest,registered:physical(g.root),lead:{taskId:id}});
  expect(reads).toMatchObject({root:physical(g.root),repository:{gitDir:physical(join(g.root,'.git')),objects:physical(join(g.root,'.git','objects'))},commit:g.head});
  const expected=[{nodeKey:'one',path:EMPTY},{nodeKey:'one',path:SRC},{nodeKey:'two',path:SECOND}].map(x=>({...x,blob:g.blobs[x.path],digest:sha(g.byPath[x.path]),bytes:Buffer.byteLength(g.byPath[x.path])}));
  expect(reads.files).toEqual(expect.arrayContaining(expected));expect(reads.files).toHaveLength(expected.length);
  const accessDigest=botCanonicalDigest({policy:documentWorkPolicyId,profiles:grant.profiles,projectReads:reads});
  expect(prepared.checks.find(c=>c.key==='enforced-access')?.evidence.some(e=>e.digest===accessDigest)).toBe(true);
  const snapshot=f.actors.snapshot(runId,w.id);
  expect(snapshot.proof.checks.find(c=>c.key==='enforced-access')?.evidence.some(e=>e.digest===accessDigest)).toBe(true);
  expect(f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:input.clientRequestId})).toMatchObject({state:'accepted',prepareId:prepared.prepareId,receipt:{id:accepted.receipt?.id},run:{id:runId}});
  expect(f.launches.acceptWork(f.settleInput(prepared,w))).toMatchObject({state:'accepted',run:{id:runId}});
  await f.actualStarted(id);
  const advertised=await f.readAll(id);noProjectBytes(advertised.current);
  expect(metadata(advertised.current).availableAccessPolicies.some((p:{id:string})=>p.id===PROJECT_POLICY)).toBe(true);
  const newHead=g.advance(SRC,'New committed source V2');expect(newHead).not.toBe(g.head);
  writeFileSync(join(g.root,SRC),'Private dirty working text V3');
  const lead=f.source(id),one=await childFor(f,id,runId,'one'),two=await childFor(f,id,runId,'two');
  for(const ch of [one,two]){
   const row=f.attempts.row(ch.a.id),ws=f.privateWorkspaces.current(row),options=f.instance(ch.childId).options!;
   expect(f.store.task(ch.childId)?.cwd).toBe(ws.path);expect(ws.path).not.toBe(g.root);expect(ws.path.startsWith(join(f.root,'private-children')+'/')).toBe(true);
   expect(options).toMatchObject({cwd:ws.path,readOnly:true,tier:'ask',settingSources:[]});
   expect(options.nativeProjectSkillRoots??[]).toEqual([]);expect(options.skillRoots??[]).toEqual([]);expect(options.hostBusinessCli).toBeUndefined();
   expect(JSON.parse(f.db.prepare('SELECT target_json FROM agent_delegations WHERE delegation_id=?').pluck().get(ch.dispatched.delegationId) as string)).toMatchObject({strategy:'private',actualAccess:'read',requestedAccess:'read',managed:true,privateWorkspace:{path:ws.path}});
   expect(readdirSync(ws.path)).toEqual(['drafts']);
  }
  const ctx1=await f.call(one.childId,'wy_work_context'),ctx2=await f.call(two.childId,'wy_work_context'),s1=projectSources(ctx1),s2=projectSources(ctx2);
  expect(s1.map(x=>x.path).sort()).toEqual([SRC,EMPTY].sort());expect(s2.map(x=>x.path)).toEqual([SECOND]);
  for(const v of [...s1,...s2])expect(v).toMatchObject({commit:g.head,blob:g.blobs[v.path],digest:sha(g.byPath[v.path]),bytes:Buffer.byteLength(g.byPath[v.path])});
  const main=s1.find(x=>x.path===SRC)!;
  await expect(f.call(one.childId,'wy_work_input',{ref:s2[0].ref,offset:0})).rejects.toThrow();
  await expect(f.call(two.childId,'wy_work_input',{ref:main.ref,offset:0})).rejects.toThrow();
  await expect(f.call(one.childId,'wy_work_input',{ref:join(f.otherDir,'project-only.txt'),offset:0})).rejects.toThrow();
  await expect(f.call(one.childId,'wy_work_input',{ref:EXTRA,offset:0})).rejects.toThrow();
  // Current cycle: all other actual required bytes read, just one project
  // source intentionally unread; then actual partial page; then full pages.
  const before=effectCount(f,one.childId,'submit-artifact'),receipt=ctx1.contextReceiptId;
  for(const input of ctx1.inputs)if(input.required!==false&&input.ref!==main.ref)await readPageSet(f,one.childId,input.ref,receipt);
  await expect(f.call(one.childId,'wy_work_submit_artifact',documentArgs(one.a.id))).rejects.toThrow(main.ref);
  expect(effectCount(f,one.childId,'submit-artifact')).toBe(before);
  const first=await f.call(one.childId,'wy_work_input',{ref:main.ref,offset:0});
  expect(first.contextReceiptId).toBe(receipt);expect(first.mode).toBe('partial-read');expect(first.nextOffset).not.toBeNull();
  await expect(f.call(one.childId,'wy_work_submit_artifact',documentArgs(one.a.id))).rejects.toThrow(main.ref);
  const chunks=[Buffer.from(first.base64,'base64')],texts=[first.text];let next=first.nextOffset,endPage=first;
  while(next!==null){endPage=await f.call(one.childId,'wy_work_input',{ref:main.ref,offset:next});expect(endPage.contextReceiptId).toBe(receipt);chunks.push(Buffer.from(endPage.base64,'base64'));texts.push(endPage.text);next=endPage.nextOffset;}
  expect(endPage.mode).toBe('full-read');expect(Buffer.concat(chunks)).toEqual(Buffer.from(g.byPath[SRC]));expect(texts.join('')).toBe(g.byPath[SRC]);expect(sha(Buffer.concat(chunks))).toBe(main.digest);
  // An extra context read deliberately starts a new cycle. No reuse of the
  // just-completed project input may be inferred by another effect.
  const again=await f.call(one.childId,'wy_work_context');expect(again.contextReceiptId).not.toBe(receipt);
  await expect(f.call(one.childId,'wy_work_submit_artifact',documentArgs(one.a.id))).rejects.toThrow(main.ref);
  expect(effectCount(f,one.childId,'submit-artifact')).toBe(before);
  const exact=await f.readAll(one.childId);
  expect(exact.bodies[main.ref]).toEqual(Buffer.from(g.byPath[SRC]));
  expect(exact.bodies[s1.find(x=>x.path===EMPTY)!.ref]?.length).toBe(0);
  const artifact=await f.call(one.childId,'wy_work_submit_artifact',documentArgs(one.a.id));expect(artifact.ref).toBeTruthy();
  expect(effectCount(f,one.childId,'submit-artifact')).toBe(before+1);
  const other=await f.readAll(two.childId);expect(other.bodies[s2[0].ref]).toEqual(Buffer.from(g.byPath[SECOND]));
  expect(projectSources(other.current).map(x=>x.ref)).toEqual([s2[0].ref]);
  expect(f.source(id)).toEqual(lead);
  expect(g.git('rev-parse','HEAD')).toBe(newHead);
  expect(readFileSync(join(g.root,SRC),'utf8')).toBe('Private dirty working text V3');
  expect(grantEvent(f,runId).grant.projectReads).toEqual(reads);
 },120000);
 it('HEAD advance before original user accept rejects original preflight and requires explicit prior rejected receipt',async()=>{
  const f=fixture(),g=repoFixture(f);await f.qualify();const q=await stage(f),{w,id,p}=q;expect(p.state).toBe('validated');
  const input=await settlePrep(f,q),prepared=f.launches.prepareWork(input);expect(prepared.state).toBe('prepared');
  const newest=g.advance(SRC,'New committed source before acceptance');expect(newest).not.toBe(g.head);
  const rejected=f.launches.acceptWork(f.settleInput(prepared,w));expect(rejected.state).toBe('rejected');expect(rejected.run).toBeNull();
  expect(f.count('bot_work_runs')).toBe(0);expect(f.actors.hostBindingForTask(id)?.binding.phase).toBe('preparation');expect(f.count('bot_execution_attempts')).toBe(0);
  expect(f.launches.prepareWork(input)).toMatchObject({state:'rejected',receipt:{id:rejected.receipt?.id}});
  expect(()=>f.launches.prepareWork({...input,clientRequestId:randomUUID()})).toThrow();
  const fresh=f.launches.prepareWork({...input,clientRequestId:randomUUID(),previousRejectedReceiptId:rejected.receipt!.id});expect(fresh.state).toBe('prepared');
  expect(fresh.checks.find(c=>c.key==='enforced-access')?.actual).toContain(newest);
  const accepted=f.launches.acceptWork(f.settleInput(fresh,w));expect(accepted.state).toBe('accepted');
  expect(grantEvent(f,accepted.run!.id).grant.projectReads.commit).toBe(newest);
  expect(f.count('bot_work_runs')).toBe(1);expect(f.count('agent_tasks')).toBe(1);
 },60000);
 it('private Git commit changing inside original acceptance after preflight comparison rolls back all actual WorkRun/lead promotion/authorization',async()=>{
  const f=fixture(),g=repoFixture(f);await f.qualify();const q=await stage(f);expect(q.p.state).toBe('validated');
  const input=await settlePrep(f,q),prepared=f.launches.prepareWork(input);expect(prepared.state).toBe('prepared');
  const actual=f.native.launch.registerAdmission.bind(f.native.launch);
  const injected=vi.spyOn(f.native.launch,'registerAdmission').mockImplementation((...args)=>{
   g.advance(SRC,'Controlled private Git change at original acceptance boundary');
   return actual(...args);
  });
  expect(()=>f.launches.acceptWork(f.settleInput(prepared,q.w))).toThrow(/项目提交|文件摘要漂移/);
  injected.mockRestore();
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);expect(f.count('bot_team_execution_snapshots')).toBe(0);
  expect(eventCount(f,q.w.id,'private-document-launch-authority')).toBe(0);
  expect(f.actors.hostBindingForTask(q.id)?.binding.phase).toBe('preparation');
  expect(f.launches.getLaunchReceipt({...f.scope(q.w),clientRequestId:input.clientRequestId})).toMatchObject({state:'prepared',prepareId:prepared.prepareId,run:null});
  const rejected=f.launches.acceptWork(f.settleInput(prepared,q.w));expect(rejected.state).toBe('rejected');expect(f.count('bot_work_runs')).toBe(0);
 },60000);
});

describe('DEV35 B — unsupported scoped requests stay blocked',()=>{
 it.each(['directory','untracked','sensitive','internal','symlink','binary','read-intent','write','write-path','wrong-policy','private-with-path','empty-paths','traversal','absolute'] as const)(
 'explicit project scope invalid=%s never establishes original accepted WorkRun, project grant or M14 child',async(kind)=>{
  const f=fixture(),g=repoFixture(f);await f.qualify();let w=f.draft(),id=await f.start(w);w=f.confirm(w);
  let request=access([SRC]);
  if(kind==='directory')request=access(['src']);
  if(kind==='untracked')request=access(['untracked.ts']);
  if(kind==='sensitive')request=access(['.env']);
  if(kind==='internal')request=access(['.git/config']);
  if(kind==='symlink')request=access(['pointer.ts']);
  if(kind==='binary')request=access(['binary.dat']);
  if(kind==='read-intent')request={...request,mode:'read-intent'};
  if(kind==='write')request={...request,mode:'write',paths:[{path:SRC,operation:'write'}]};
  if(kind==='write-path')request={...request,paths:[{path:SRC,operation:'write'}]};
  if(kind==='wrong-policy')request={...request,policyRef:'unapproved-project-policy'};
  if(kind==='private-with-path')request={...request,workspace:'private-work-documents'};
  if(kind==='empty-paths')request=access([]);
  if(kind==='traversal')request=access(['../other-private-synthetic.txt']);
  if(kind==='absolute')request=access([join(f.otherDir,'project-only.txt')]);
  let p:any;
  // Strict plan tool may reject structurally malformed relative paths before
  // any candidate; valid-shaped requests must encounter actual preflight.
  try{p=await f.submit(w,id,f.doc(w,[readTask(f,w,f.author,'one',[SRC],{access:request})]));}
  catch(error){
   expect(['traversal','absolute']).toContain(kind);console.log('ACTUAL PLAN TOOL REJECTION',kind,String(error));p=null;
  }
  const q={w,id,p,source:f.source(id),member:f.author};
  if(p?.state==='validated'){
   const input=await settlePrep(f,q),pre=f.launches.prepareWork(input);expect(pre.state).toBe('rejected');expect(pre.run).toBeNull();
   expect(pre.checks.some(c=>c.state==='blocked')).toBe(true);
   expect(f.launches.acceptWork(f.settleInput(pre,w))).toMatchObject({state:'rejected',receipt:{id:pre.receipt?.id},run:null});
   console.log('ACTUAL PREFLIGHT REJECTION',kind,pre.checks.filter(c=>c.state==='blocked').map(c=>c.actual)[0]);
  }else if(p){expect(p.state).toBe('rejected');expect(p.diagnostics.length).toBeGreaterThan(0);console.log('ACTUAL PLAN REJECTION',kind,p.diagnostics.map((d:any)=>d.code));}
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_execution_attempts')).toBe(0);expect(f.count('agent_delegations')).toBe(0);expect(eventCount(f,w.id,'private-document-launch-authority')).toBe(0);
  expect(g.git('rev-parse','HEAD')).toBe(g.head);expect(readFileSync(join(g.root,SRC),'utf8')).toBe(g.byPath[SRC]);
 },60000);
 it.each(['non-git','registered-subdir'] as const)('original project root=%s not a registered standalone exact local Git root stays rejected',async(kind)=>{
  const f=fixture();if(kind==='registered-subdir'){
   repoFixture(f);f.db.prepare('UPDATE project_dirs SET path=? WHERE project_id=? AND id=?').run(join(f.projectDir,'src'),'project','dir');
  }
  await f.qualify();const q=await stage(f),{w,p}=q;expect(p.state).toBe('validated');
  const input=await settlePrep(f,q),pre=f.launches.prepareWork(input);expect(pre.state).toBe('rejected');
  expect(f.count('bot_work_runs')).toBe(0);expect(eventCount(f,w.id,'private-document-launch-authority')).toBe(0);
 },60000);
});

describe('DEV35 B — original scope remains frozen after acceptance',()=>{
 it('actual accepted scope refuses dynamic expansion while legal same-file new pending contract can be revised',async()=>{
  const f=fixture(),g=repoFixture(f);await f.qualify();const q=await stage(f),{w,id,p}=q;expect(p.state).toBe('validated');
  const accepted=await f.accepted(w,id,p);const runId=accepted.runId;await f.actualStarted(id);
  const original=grantEvent(f,runId).grant.projectReads;
  const expanded=await f.submit(w,id,f.doc(w,[readTask(f,w,f.author,'one',[SRC,EXTRA])],{baseRevisionId:p.id,revisionReason:'Synthetic proposed broader scope'}));expect(expanded.state).toBe('validated');
  await f.readAll(id);await expect(f.call(id,'wy_work_apply_plan',{id:expanded.id,digest:expanded.digest})).rejects.toThrow();
  expect(f.plans.hostRun(runId).run.current_plan_revision_id).toBe(p.id);
  expect(grantEvent(f,runId).grant.projectReads).toEqual(original);expect(f.count('bot_execution_attempts')).toBe(0);
  const legitimate=await f.submit(w,id,f.doc(w,[readTask(f,w,f.author,'one',[SRC],{goal:'Rephrase same approved read scope'})],{baseRevisionId:p.id,revisionReason:'Same exact approved files, clarified goal'}));expect(legitimate.state).toBe('validated');
  await f.readAll(id);await f.call(id,'wy_work_apply_plan',{id:legitimate.id,digest:legitimate.digest});
  expect(f.plans.hostRun(runId).run.current_plan_revision_id).toBe(legitimate.id);expect(grantEvent(f,runId).grant.projectReads).toEqual(original);
  const ch=await childFor(f,id,runId);
  const context=await f.readAll(ch.childId),s=projectSources(context.current);
  expect(s.map(x=>x.path)).toEqual([SRC]);expect(context.bodies[s[0].ref]).toEqual(Buffer.from(g.byPath[SRC]));
 },120000);
 it('physical registered Git root replacement after actual accepted child is live now denies old exact reads/effects; no replacement Task or scope',async()=>{
  const f=fixture(),g=repoFixture(f);await f.qualify();const q=await stage(f);expect(q.p.state).toBe('validated');
  const {runId}=await f.accepted(q.w,q.id,q.p);await f.actualStarted(q.id);const ch=await childFor(f,q.id,runId),c=await f.call(ch.childId,'wy_work_context'),ref=projectSources(c)[0].ref;
  const grant=grantEvent(f,runId).grant;expect(grant.projectReads.root).toEqual(physical(g.root));
  renameSync(g.root,g.root+'-retained');mkdirSync(g.root,{mode:0o700});
  expect(physical(g.root)).not.toEqual(grant.projectReads.root);
  await expect(f.call(ch.childId,'wy_work_context')).rejects.toThrow();
  await expect(f.call(ch.childId,'wy_work_input',{ref,offset:0})).rejects.toThrow();
  await expect(f.call(ch.childId,'wy_work_submit_artifact',documentArgs(ch.a.id))).rejects.toThrow();
  expect(f.admissions.currentEffect(ch.childId,ch.source.turnId,ch.source.runId)).toBe(false);
  expect(f.count('bot_artifact_versions')).toBe(0);expect(f.count('agent_tasks')).toBe(2);expect(f.count('agent_delegations')).toBe(1);
  expect(readFileSync(join(g.root+'-retained',SRC),'utf8')).toBe(g.byPath[SRC]);
  expect(grantEvent(f,runId).grant).toEqual(grant);
 },60000);
 it('another actual project same-name committed source has separate grant/ref; no cross-project content reference delivery',async()=>{
  const f=fixture(),g=repoFixture(f),other=repoFixture(f,f.otherDir,'P2');await f.qualify();
  const first=await stage(f);expect(first.p.state).toBe('validated');const a=await f.accepted(first.w,first.id,first.p);await f.actualStarted(first.id);
  const c1=await childFor(f,first.id,a.runId);
  const second=await stage(f,[SRC],true);expect(second.p.state).toBe('validated');const b=await f.accepted(second.w,second.id,second.p);await f.actualStarted(second.id);
  const c2=await childFor(f,second.id,b.runId);
  const context1=await f.call(c1.childId,'wy_work_context'),context2=await f.call(c2.childId,'wy_work_context'),s1=projectSources(context1)[0],s2=projectSources(context2)[0];
  expect(s1.path).toBe(s2.path);expect(s1.ref).not.toBe(s2.ref);expect(s1.digest).not.toBe(s2.digest);
  expect(s1.commit).toBe(g.head);expect(s2.commit).toBe(other.head);
  await expect(f.call(c1.childId,'wy_work_input',{ref:s2.ref,offset:0})).rejects.toThrow();
  await expect(f.call(c2.childId,'wy_work_input',{ref:s1.ref,offset:0})).rejects.toThrow();
  expect((await readPageSet(f,c1.childId,s1.ref,context1.contextReceiptId)).bytes).toEqual(Buffer.from(g.byPath[SRC]));
  expect((await readPageSet(f,c2.childId,s2.ref,context2.contextReceiptId)).bytes).toEqual(Buffer.from(other.byPath[SRC]));
 },120000);
});
