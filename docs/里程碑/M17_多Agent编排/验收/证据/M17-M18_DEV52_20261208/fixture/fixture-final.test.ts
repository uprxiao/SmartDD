// Independent private DEV35 recovery B test fixture, adapted from already proven DEV35 B. Copy beside frozen production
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
const tmp=()=>{if(!process.env.TMPDIR||realpathSync(process.env.TMPDIR)!=="/private/tmp/wy-a067.W4YNd4")throw Error('private TMPDIR required');return realpathSync(mkdtempSync(join(process.env.TMPDIR,'work-')));};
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
  const id=this.nativeTurn();this.events.emit({type:'item.completed',nativeItemId:'item:'+id,nativeTurnId:id,itemType:'assistant_message',payload:{text}});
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
 const db=new Database(join(root,'state.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-qualified','Synthetic fixture','claude',1,2),('fixture-unverified','Unverified fixture','claude',1,2);");
 const insertDir=db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)');
 insertDir.run('dir','project',projectDir,1,2);insertDir.run('other-dir','other',otherDir,1,2);
 const store=new AgentStore(db,{artifactDir:join(root,'raw-original-items')}),methods=new OfficialBotMethods(db,root);methods.install();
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
 const launchFaults=[...openFaults];const openObservations:{cwd:string;fault:string|null}[]=[];
 const instances:ControlledClaude[]=[],driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>{const instance=new ControlledClaude();instances.push(instance);
  const originalOpen=instance.open.bind(instance);
  instance.open=async options=>{
   const isChild=options.cwd.startsWith(join(root,'private-children')+'/'),fault=isChild?launchFaults.shift():undefined;
   openObservations.push({cwd:options.cwd,fault:fault??null});
   if(fault)throw new DriverError(fault,'Controlled benign pre-open failure before process observation');
   return originalOpen(options);
  };return instance;}};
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
  if(retain){
   const cleanupRecord={scope:'synthetic private fixture only',root,workerPid:process.pid,driverInstances:instances.length,controlledTurnCount:instances.reduce((s,i)=>s+i.turns.length,0),databaseClosed:!db.open,walExists:existsSync(join(root,'state.sqlite-wal')),shmExists:existsSync(join(root,'state.sqlite-shm')),openObservations,osNativeSpawnCount:0};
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
 return {root,projectDir,otherDir,state,db,store,methods,method,methodId,works,teams,team,otherTeam,leader,author,reviewer,runs,tasks,delegations,actors,plans,attempts,artifacts,repo,content,evidence,documentEvidence,quality,budget,profiles,privateLeads,privateWorkspaces,resource,admissions,lifecycle,results,runtime,hostRuntime,hostTools,control,preparation,launches,instances,projection,businessBusy,profileState,qualify,draft,scope,confirm,task,doc,launchInput,source,instance,call,readAll,owner,count,actualStarted,start,submit,settleInput,finish,admission,accepted,native,qualification,epoch,openObservations};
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
 const evidence=process.env.DEV52_A067_EVIDENCE;
 if(!evidence||realpathSync(evidence)!=="/private/tmp/willyou-bot-development.g3HVpS/DEV52-A067-current/evidence")throw Error('exact private evidence directory required');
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

describe('DEV35 B formal remaining software observations',()=>{
 it('M17-A036: ordinary host-only exact pre-open TIMEOUT/EXITED original safe-retry descriptor, one same-child attempt and no third or invented model issue',async()=>{
  const f=fixture({retain:true,openFaults:['TIMEOUT','EXITED']});await f.qualify();
  const w=f.draft(),lead=await f.start(w),confirmed=f.confirm(w);const p=await f.submit(confirmed,lead,f.doc(confirmed,[f.task(confirmed,f.author,{failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'block'}})]));
  expect(p.state).toBe('validated');const {runId}=await f.accepted(confirmed,lead,p);await f.actualStarted(lead);
  const first=await reserveDispatch(f,lead,runId,'one'),row=await waitSettled(f,confirmed,first.a.id,'failed');
  const terminal=originalM14TurnTerminal(f.store,first.childId,row.agent_turn_id!)!;
  expect(terminal.turn).toMatchObject({status:'failed',error_code:'TIMEOUT',run_id:null,native_turn_id:null,started_at:null});
  const op=budgetOp(f,confirmed,first.childId,row.agent_turn_id!)!;
  expect(op).toMatchObject({state:'cancelled',issuedAt:null,usage:{outcome:'not-issued',originalReceiptId:terminal.receiptId,originalDigest:terminal.digest}});
  expect(f.admission(w,first.childId,row.agent_turn_id!)).toMatchObject({state:'released',drain:{originalReceiptId:terminal.receiptId,actualQueueReleased:true,businessSafe:true}});
  const ctx=runtimeState(await f.readAll(lead)),safe=ctx.attempts.find((a:any)=>a.id===row.id).safeTransientRetry;
  expect(safe).toMatchObject({previousId:row.id,reason:'transient-retry',instruction:first.input.instruction,node:first.input.node});
  expect(f.attempts.safeTransientRetryInput(row.id)).toEqual(safe);
  const before=notificationFacts(f,first.dispatch.delegationId,lead);expect(before.attempts).toHaveLength(1);expect(before.notices).toHaveLength(1);
  // Read the original receipt rather than issuing. Receiver is an adapter,
  // explicitly invoking the host's prescribed next action, NOT an LLM.
  const original=await f.call(lead,'wy_work_dispatch_receipt',{attemptId:row.id});expect(original.requestKey).toBe(row.request_key);
  expect(notificationFacts(f,first.dispatch.delegationId,lead)).toEqual(before);
  await f.readAll(lead);const second=await f.call(lead,'wy_work_prepare_reattempt',safe);
  expect(second).toMatchObject({previousAttemptId:row.id,ordinal:2,inputDigest:first.a.inputDigest,reason:'transient-retry'});
  await f.readAll(lead);const issued=await f.call(lead,'wy_work_dispatch',{attemptId:second.id});
  expect(issued).toMatchObject({childTaskId:first.childId,delegationId:first.dispatch.delegationId});
  const row2=await waitSettled(f,w,second.id,'failed'),terminal2=originalM14TurnTerminal(f.store,first.childId,row2.agent_turn_id!)!;
  expect(row2.agent_attempt_id).not.toBe(row.agent_attempt_id);expect(row2.agent_turn_id).not.toBe(row.agent_turn_id);
  expect(terminal2.turn).toMatchObject({status:'failed',error_code:'EXITED',run_id:null,native_turn_id:null,started_at:null});
  expect(f.attempts.safeTransientRetryInput(row2.id)).toBeNull();
  const newCtx=runtimeState(await f.readAll(lead));expect(newCtx.attempts.find((a:any)=>a.id===row2.id).safeTransientRetry).toBeNull();
  await expect(f.call(lead,'wy_work_prepare_reattempt',{...safe,previousId:row2.id})).rejects.toThrow();
  expect(attemptCount(f,runId)).toBe(2);expect(f.count('agent_delegations')).toBe(1);expect(f.count('bot_review_receipts')).toBe(0);
  const facts=notificationFacts(f,issued.delegationId,lead);expect(facts.resultRevision).toBe(2);expect(facts.notices).toHaveLength(2);
  const childOps=f.budget.summary(w.id).operations.filter(o=>o.input.taskId===first.childId);expect(childOps).toHaveLength(2);expect(childOps.every(o=>o.state==='cancelled'&&o.issuedAt===null&&o.usage?.outcome==='not-issued')).toBe(true);
  expect(f.openObservations.filter(o=>o.fault).map(o=>o.fault)).toEqual(['TIMEOUT','EXITED']);
  expect(f.instances.filter(i=>i.options?.cwd.startsWith(join(f.root,'private-children')+'/')).flatMap(i=>i.turns)).toHaveLength(0);
  record(f,'A036', {workId:w.id,runId,sourceLead:lead,childTask:first.childId,first:{attemptId:row.id,key:row.request_key,terminal,receipt:op.usage},second:{attemptId:row2.id,key:row2.request_key,terminal:terminal2},safe,thirdAllowed:false,childOps,facts,autoModelDecision:false,openObservations:f.openObservations});
 });

 it('M17-A032: actual independent review carrier of sealed document rejects unsupported FAIL; unknown original review terminal only queries original receipt, no inflated review count',async()=>{
  const f=fixture({retain:true});await f.qualify();
  f.teams.updateMember({projectId:'project',teamId:f.team.id,instanceId:f.author.id,expectedRevisionId:f.author.revision.id,config:f.author.revision.config,review:{kind:'required',reviewerInstanceId:f.reviewer.id}});
  const w=f.draft(),id=await f.start(w),confirmed=f.confirm(w);
  const binding={kind:'member-review' as const,authorInstanceId:f.author.id};
  const a=f.task(confirmed),review=f.task(confirmed,f.reviewer,{id:'review',dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
    inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
    outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],
    validation:[{key:'report-check',criterionIds:[],expected:'Exact report text',documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'equals',text:'Review checked'}}]});
  const p=await f.submit(confirmed,id,f.doc(confirmed,[a,review],{checks:[{binding,target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['check']}]}));expect(p.state).toBe('validated');
  const {runId}=await f.accepted(confirmed,id,p);await f.actualStarted(id);
  const author=await childFor(f,id,runId),a1=await afterVersion(f,author.childId,author.a.id,'Count: 17');
  expect(a1.check.receipt.proof.observations[0]).toMatchObject({status:'pass',target:a1.artifact.ref});
  await f.finish(author.childId);await waitSettled(f,w,author.a.id,'completed');
  const r=await childFor(f,id,runId,'review');expect(r.childId).not.toBe(author.childId);expect(f.actors.resolve(r.source).memberId).toBe(f.reviewer.id);
  await f.readAll(r.childId);const result=await f.call(r.childId,'wy_work_verify_document',{attemptId:r.a.id,clientRequestId:'independent-original-review',kind:'review',target:a1.artifact.ref,binding,dimension:'check'});
  expect(result.proof.observations[0]).toMatchObject({status:'pass',kind:'review-observation',target:a1.artifact.ref});
  await f.readAll(r.childId);const ev=await f.call(r.childId,'wy_work_register_evidence',{attemptId:r.a.id,operationRef:result.operationRef});
  const template=markdownTemplate('review');
  const sections=Object.fromEntries(template.sections.map(([key])=>[key,key==='verdict'?'Review checked':'Synthetic original reviewer note']));
  await f.readAll(r.childId);const report=await f.call(r.childId,'wy_work_submit_artifact',{attemptId:r.a.id,clientRequestId:'original-review-report',outputKey:'report',sections,gitCandidate:null});
  const invalid={attemptId:r.a.id,clientRequestId:'invalid-fail',target:a1.artifact.ref,binding,report:report.ref,dimensions:[{name:'check',verdict:'FAIL',evidenceIds:[ev.id],findings:[]}]};
  await f.readAll(r.childId);await expect(f.call(r.childId,'wy_work_submit_review',invalid)).rejects.toThrow();
  expect(f.count('bot_review_receipts')).toBe(0);
  const before=rowFor(f,r.a.id),oldKey=before.request_key,oldTurn=r.source.turnId;
  await f.finish(r.childId,'unknown');await wait(()=>expect(f.admission(w,r.childId,oldTurn)?.state).toBe('unknown'));
  await wait(()=>expect(rowFor(f,r.a.id).state).toBe('unknown'));
  const terminal=originalM14TurnTerminal(f.store,r.childId,oldTurn)!;expect(terminal.turn.status).toBe('unknown');
  const budget=budgetOp(f,w,r.childId,oldTurn)!;expect(budget).toMatchObject({state:'unknown',usage:{outcome:'unknown',tokens:null,estimateMicros:null,chargedMicros:null}});
  expect(rowFor(f,r.a.id).request_key).toBe(oldKey);expect(f.attempts.safeTransientRetryInput(r.a.id)).toBeNull();
  const beforeCalls=f.instances.reduce((n,i)=>n+i.turns.length,0),beforeAttempts=attemptCount(f,runId);
  const originalState=rowFor(f,r.a.id).state,nativeReceiptCount=()=>Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='native-delegation-receipt' AND causation_id=?").pluck().get(runId,r.a.id));
  const originalReceiptCount=nativeReceiptCount();
  // Contract of the read-only query is an attempt view; it does not expose
  // the dispatch effect's mayIssueNative field. Preserve the exact observed
  // receipt, underlying terminal and business state before asserting.
  const rec=await f.call(id,'wy_work_dispatch_receipt',{attemptId:r.a.id});
  const queriedState=rowFor(f,r.a.id).state,queriedReceiptCount=nativeReceiptCount(),queriedGate=f.quality.nodeGate(runId,'review');
  record(f,'A032-observed-query',{workId:w.id,runId,attemptId:r.a.id,requestKey:oldKey,terminal,budget,
   originalState,originalReceiptCount,queriedState,queriedReceiptCount,queriedGateStatus:queriedGate.status,rec,
   afterReadM14Status:f.store.turn(oldTurn)?.status,afterReadAdmission:f.admission(w,r.childId,oldTurn),beforeCalls,afterCalls:f.instances.reduce((n,i)=>n+i.turns.length,0),
   reviewReceiptCount:f.count('bot_review_receipts')});
  expect(rec.requestKey).toBe(oldKey);expect(rec.id).toBe(r.a.id);
  expect(f.instances.reduce((n,i)=>n+i.turns.length,0)).toBe(beforeCalls);expect(attemptCount(f,runId)).toBe(beforeAttempts);
  expect(originalState).toBe('unknown');expect(queriedState).toBe('unknown');
  expect(queriedReceiptCount).toBe(originalReceiptCount);expect(queriedGate.status).toBe('BLOCKED');
  for(let i=0;i<2;i++){const again=await f.call(id,'wy_work_dispatch_receipt',{attemptId:r.a.id});expect(again).toEqual(rec);}

  expect(f.count('bot_review_receipts')).toBe(0);expect(f.quality.failureCycle(a1.artifact.artifactId,'member:'+f.author.id).count).toBe(0);
  expect(f.quality.deliveryReadiness(runId).ready).toBe(false);
  expect(f.hostRuntime.canContinue(runId).ready).toBe(false);
  record(f,'A032',{workId:w.id,runId,author:a1.artifact.ref,authorTask:author.childId,independentReviewer:f.reviewer.id,reviewerTask:r.childId,attemptId:r.a.id,requestKey:oldKey,terminal,budget,reviewCount:0,notification:notificationFacts(f,r.dispatched.delegationId,id),rawProof:result.proof,priorValidFailCountProof:'prior ledger retained, this run does not invent a new valid professional FAIL'});
 });

 it('M17-A067: two accepted actual independent children contend for the same last managed-turn slot and an unknown first result retains it',async()=>{
  const f=fixture({retain:true});await f.qualify();
  const w=f.draft(),policy=cfgBudget(f,w,3);const id=await f.start(w),confirmed=f.confirm(w);
  const p=await f.submit(confirmed,id,f.doc(confirmed,[f.task(confirmed),f.task(confirmed,f.reviewer,{id:'two'})],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'}]}));expect(p.state).toBe('validated');
  const {runId}=await f.accepted(confirmed,id,p);await f.actualStarted(id);
  expect(f.budget.summary(w.id)).toMatchObject({usedManagedTurns:2,reservedManagedTurns:0});
  // Deliberately delay only the two child kicks until both original
  // accepted input rows exist. This is an independent scheduler gate, not
  // physical concurrent provider work. Release once then actual scheduler.
  const originalKick=f.tasks.kick.bind(f.tasks),originalClaim=f.admissions.tryClaim.bind(f.admissions);let hold=true;
  const kick=vi.spyOn(f.tasks,'kick').mockImplementation(taskId=>{if(hold&&f.store.task(taskId)?.parent_task_id===id)return;return originalKick(taskId);});
  // DelegationService also tries the admission before child kick. Pause
  // only that scheduler call until both ORIGINAL accepted turns are durable;
  // the actual admissions transaction below is not mocked or replaced.
  const claim=vi.spyOn(f.admissions,'tryClaim').mockImplementation((taskId,turnId)=>{
   if(hold&&f.store.task(taskId)?.parent_task_id===id)return {managed:true as const,granted:false,admission:null};
   return originalClaim(taskId,turnId);
  });
  const a=await reserveDispatch(f,id,runId,'one'),b=await reserveDispatch(f,id,runId,'two');
  const rows=[rowFor(f,a.a.id),rowFor(f,b.a.id)];expect(rows.map(x=>x.agent_task_id)).toEqual([a.childId,b.childId]);
  expect(a.childId).not.toBe(b.childId);expect(rows[0].member_id).not.toBe(rows[1].member_id);
  const originalTurn=(r:ReturnType<typeof rowFor>)=>String(f.db.prepare('SELECT child_turn_id FROM agent_delegation_attempts WHERE attempt_id=? AND delegation_id=?').pluck().get(r.agent_attempt_id,r.delegation_id));
  const originalTurns=rows.map(originalTurn);for(const t of originalTurns)expect(f.store.turn(t)?.status).toBe('accepted');
  expect(f.budget.summary(w.id).operations.filter(o=>o.input.attemptId===a.a.id||o.input.attemptId===b.a.id)).toHaveLength(0);
  hold=false;claim.mockRestore();
  // The actual production atomic combined claim, for both original rows in
  // the same event-loop turn. No fake quote or cap. Keep kicks held during
  // the immediate on-disk reservation observation.
  const claims=[f.admissions.tryClaim(a.childId,originalTurns[0]),f.admissions.tryClaim(b.childId,originalTurns[1])];
  expect(claims.map(c=>c.granted)).toEqual([true,false]);
  const atReservation=f.budget.summary(w.id);expect(atReservation).toMatchObject({usedManagedTurns:2,reservedManagedTurns:1});
  expect(atReservation.operations.filter(o=>o.state==='reserved')).toHaveLength(1);
  const bothBeforeIssue=[f.admission(w,a.childId,originalTurns[0]),f.admission(w,b.childId,originalTurns[1])];
  expect(bothBeforeIssue.map(a=>a?.state)).toEqual(['claimed','queued']);
  kick.mockRestore();f.tasks.kick(a.childId);f.tasks.kick(b.childId);
  await wait(()=>{
   const ar=f.admission(w,a.childId,originalTurns[0]),br=f.admission(w,b.childId,originalTurns[1]);
   expect([ar?.state,br?.state].sort()).toEqual(['claimed','queued']);
  });
  const [granted,waiting]=[a,b].sort((x,y)=>(f.admission(w,x.childId,originalTurn(rowFor(f,x.a.id)))?.state==='claimed'?-1:1));
  await f.actualStarted(granted.childId);const gt=rowFor(f,granted.a.id),wt=rowFor(f,waiting.a.id),grantTurn=originalTurn(gt),waitTurn=originalTurn(wt);
  const oldBudget=f.budget.summary(w.id);expect(oldBudget).toMatchObject({usedManagedTurns:3,reservedManagedTurns:0,unknownOperations:0});
  expect(oldBudget.operations.filter(o=>o.input.attemptId===granted.a.id||o.input.attemptId===waiting.a.id)).toHaveLength(1);
  expect(f.admission(w,waiting.childId,waitTurn)).toMatchObject({state:'queued',budgetOperationId:null});
  // A real local request to update this Work using a stale revision must
  // not silently raise the budget, nor may a second exact wake own it.
  expect(()=>cfgBudget(f,w,100,null)).toThrow();
  const priorKey=wt.request_key,priorTurn=waitTurn;
  for(const old of [granted,waiting]){const r=await f.call(id,'wy_work_dispatch_receipt',{attemptId:old.a.id});expect(r.requestKey).toBe(rowFor(f,old.a.id).request_key);}
  f.tasks.kick(waiting.childId);await wait(()=>expect(f.admission(w,waiting.childId,priorTurn!)?.state).toBe('queued'));
  await f.finish(granted.childId,'unknown');await wait(()=>expect(f.admission(w,granted.childId,grantTurn)?.state).toBe('unknown'));
  const after=f.budget.summary(w.id);expect(after).toMatchObject({usedManagedTurns:3,reservedManagedTurns:0,unknownOperations:1});
  expect(after.operations.find(o=>o.input.attemptId===granted.a.id)?.usage).toMatchObject({outcome:'unknown',tokens:null,chargedMicros:null});
  f.tasks.kick(waiting.childId);await wait(()=>expect(f.admission(w,waiting.childId,priorTurn!)?.state).toBe('queued'));
  expect(f.store.turn(priorTurn!)?.status).toBe('accepted');expect(rowFor(f,waiting.a.id).request_key).toBe(priorKey);expect(f.runs.runForTask(waiting.childId)).toBeUndefined();
  expect(f.budget.summary(w.id).operations).toHaveLength(3);
  record(f,'A067',{workId:w.id,runId,policy:policy.policy,granted:{attemptId:gt.id,taskId:granted.childId,turnId:grantTurn,key:gt.request_key},waiting:{attemptId:wt.id,taskId:waiting.childId,turnId:priorTurn,key:priorKey},atReservation,bothBeforeIssue,oldBudget,after,admissions:f.admissions.listForWork(w.id),schedulerControlledAdmissionAndKickHold:true,physicalIndependentProvider:false});
 });
});

// DEV52 A067 step 4, actual current host accounting. All native events are
// from the same strictly controlled local adapter; no provider/OS process.
// No changes to original production authority, quota, database or gate.
it('DEV52-A067: original never-issued terminal frees the single parent reservation; issued terminal does not refund the single managed turn',async()=>{
 const f=fixture({retain:true,openFaults:['TIMEOUT']}); await f.qualify();
 const w=f.draft(),policy=cfgBudget(f,w,3),lead=await f.start(w),confirmed=f.confirm(w);
 const entries=[f.task(confirmed,f.author),f.task(confirmed,f.reviewer,{id:'two'}),f.task(confirmed,f.author,{id:'three'})];
 const candidate=await f.submit(confirmed,lead,f.doc(confirmed,entries,{delivery:entries.map(e=>({node:{itemId:e.id},outputKey:'out'}))}));
 expect(candidate.state).toBe('validated');const {runId}=await f.accepted(confirmed,lead,candidate);await f.actualStarted(lead);
 expect(f.budget.summary(w.id)).toMatchObject({usedManagedTurns:2,reservedManagedTurns:0,unknownOperations:0});
 const originalClaim=f.admissions.tryClaim.bind(f.admissions),originalKick=f.tasks.kick.bind(f.tasks);let hold=true;
 const kick=vi.spyOn(f.tasks,'kick').mockImplementation(taskId=>{if(hold&&f.store.task(taskId)?.parent_task_id===lead)return;return originalKick(taskId);});
 const claim=vi.spyOn(f.admissions,'tryClaim').mockImplementation((taskId,turnId)=>{if(hold&&f.store.task(taskId)?.parent_task_id===lead)return {managed:true as const,granted:false,admission:null};return originalClaim(taskId,turnId);});
 const a=await reserveDispatch(f,lead,runId,'one'),b=await reserveDispatch(f,lead,runId,'two'),c=await reserveDispatch(f,lead,runId,'three');
 const children=[a,b,c],originalTurn=(v:typeof a)=>String(f.db.prepare('SELECT child_turn_id FROM agent_delegation_attempts WHERE attempt_id=? AND delegation_id=?').pluck().get(rowFor(f,v.a.id).agent_attempt_id,rowFor(f,v.a.id).delegation_id));
 const originalKeys=children.map(v=>rowFor(f,v.a.id).request_key),turns=children.map(originalTurn);expect(new Set(turns).size).toBe(3);
 expect(children.every((v,i)=>f.store.turn(turns[i])?.status==='accepted')).toBe(true);
 // Restore the actual admission method; hold only scheduled child kicks so
 // the immediate committed reservation and queued rows are observed in situ.
 claim.mockRestore();const decisions=[f.admissions.tryClaim(a.childId,turns[0]),f.admissions.tryClaim(b.childId,turns[1]),f.admissions.tryClaim(c.childId,turns[2])];
 expect(decisions.map(v=>v.granted)).toEqual([true,false,false]);
 const firstReservation=f.budget.summary(w.id);
 expect(firstReservation).toMatchObject({usedManagedTurns:2,reservedManagedTurns:1,unknownOperations:0});
 const initial=children.map((v,i)=>f.admission(w,v.childId,turns[i]));
 expect(initial.map(v=>v?.state)).toEqual(['claimed','queued','queued']);
 expect(initial.slice(1).every(v=>v?.budgetOperationId===null)).toBe(true);
 hold=false;kick.mockRestore();f.tasks.kick(a.childId);f.tasks.kick(b.childId);f.tasks.kick(c.childId);
 const failed=await waitSettled(f,w,a.a.id,'failed'),originalFailure=originalM14TurnTerminal(f.store,a.childId,turns[0]);
 expect(failed.agent_turn_id).toBe(turns[0]);expect(originalFailure).not.toBeNull();
 expect(originalFailure!.turn).toMatchObject({status:'failed',error_code:'TIMEOUT',run_id:null,native_turn_id:null,started_at:null});
 const released=f.admission(w,a.childId,turns[0]);expect(released).toMatchObject({state:'released',drain:{originalReceiptId:originalFailure!.receiptId,actualQueueReleased:true,businessSafe:true}});
 const canceled=budgetOp(f,w,a.childId,turns[0]);expect(canceled).toMatchObject({state:'cancelled',issuedAt:null,usage:{outcome:'not-issued',originalReceiptId:originalFailure!.receiptId,originalDigest:originalFailure!.digest}});
 // No new intent/key or retry: only one of the two already accepted
 // eligible originals may take the released parent slot. R33 orders requests
 // per stable member; these two members differ, so no global winner is implied.
 await wait(()=>expect(children.slice(1).filter((v,i)=>f.store.turn(turns[i+1])?.status==='started')).toHaveLength(1));
 const winIndex=children.slice(1).findIndex((v,i)=>f.store.turn(turns[i+1])?.status==='started')+1;
 expect([1,2]).toContain(winIndex);const waitIndex=winIndex===1?2:1, winner=children[winIndex], waiting=children[waitIndex];
 await f.actualStarted(winner.childId);
 expect(rowFor(f,winner.a.id).request_key).toBe(originalKeys[winIndex]);expect(f.source(winner.childId).turnId).toBe(turns[winIndex]);
 expect(f.admission(w,waiting.childId,turns[waitIndex])).toMatchObject({state:'queued',budgetOperationId:null});
 const afterReplacement=f.budget.summary(w.id);expect(afterReplacement).toMatchObject({usedManagedTurns:3,reservedManagedTurns:0,unknownOperations:0});
 expect(afterReplacement.operations.filter(o=>o.state==='issued').some(o=>o.input.taskId===winner.childId&&o.input.turnId===turns[winIndex])).toBe(true);
 const localDocument=await afterVersion(f,winner.childId,winner.a.id,'Count: 17');
 const end=await f.finish(winner.childId,'completed');expect(end.turnId).toBe(turns[winIndex]);
 await wait(()=>expect(f.admission(w,winner.childId,turns[winIndex])?.state).toBe('released'));
 const originalTerminal=originalM14TurnTerminal(f.store,winner.childId,turns[winIndex]);expect(originalTerminal).not.toBeNull();
 expect(originalTerminal!.turn).toMatchObject({status:'completed',run_id:end.runId});
 expect(originalTerminal!.turn.native_turn_id).toBeTruthy();expect(originalTerminal!.turn.started_at).toBeTruthy();
 const settled=budgetOp(f,w,winner.childId,turns[winIndex]);expect(settled).toMatchObject({state:'settled',usage:{outcome:'issued-terminal',originalReceiptId:originalTerminal!.receiptId,originalDigest:originalTerminal!.digest,tokens:null,estimateMicros:null,chargedMicros:null}});expect(settled!.issuedAt).not.toBeNull();
 const drained=f.admission(w,winner.childId,turns[winIndex]);expect(drained).toMatchObject({state:'released',drain:{originalReceiptId:originalTerminal!.receiptId,actualQueueReleased:true,businessSafe:true}});
 // Actual parent budget re-evaluation against the remaining already original
 // accepted turn independently records no issue, not a test-created PASS.
 const remainingDecision=f.admissions.tryClaim(waiting.childId,turns[waitIndex]);expect(remainingDecision.granted).toBe(false);
 f.tasks.kick(waiting.childId);expect(f.admission(w,waiting.childId,turns[waitIndex])).toMatchObject({state:'queued',budgetOperationId:null});
 expect(f.store.turn(turns[waitIndex])?.status).toBe('accepted');expect(f.runs.runForTask(waiting.childId)).toBeUndefined();
 const finalBudget=f.budget.summary(w.id);expect(finalBudget).toMatchObject({usedManagedTurns:3,reservedManagedTurns:0,unknownOperations:0});
 expect(finalBudget.policy.id).toBe(policy.policy.id);expect(finalBudget.operations.filter(o=>o.input.taskId===waiting.childId)).toHaveLength(0);
 expect(children.map(v=>rowFor(f,v.a.id).request_key)).toEqual(originalKeys);expect(attemptCount(f,runId)).toBe(3);
 expect(f.openObservations.filter(o=>o.fault).map(o=>o.fault)).toEqual(['TIMEOUT']);
 record(f,'A067-completion-recheck',{workId:w.id,runId,policy,children:children.map((v,i)=>({attemptId:v.a.id,memberId:rowFor(f,v.a.id).member_id,taskId:v.childId,turnId:turns[i],originalKey:originalKeys[i]})),firstReservation,initial,originalFailure,released,canceled,replacementIndex:winIndex,remainingIndex:waitIndex,afterReplacement,localDocument:{artifact:localDocument.artifact.ref,observation:localDocument.check.receipt.proof},originalTerminal,settled,drained,remainingDecision,finalBudget,finalAdmissions:f.admissions.listForWork(w.id),physicalProvider:false,osNativeSpawnCount:0,actualSupplierRequests:0});
});
