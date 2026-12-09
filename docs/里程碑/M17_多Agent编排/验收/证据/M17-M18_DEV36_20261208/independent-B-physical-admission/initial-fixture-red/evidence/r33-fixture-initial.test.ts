// Independent private DEV36a R33 B two-worker retained DB fixture, adapted from already proven DEV35 B. Copy beside frozen production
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
import {recoverCapabilityRuns} from '../applications/run-recovery';
import type {ProcessIdentity,ProcessIdentityReader,ProcessState} from '../applications/process-identity';
import {directoryIdentity} from '../agent/directory-queue';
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
const tmp=()=>{if(!process.env.TMPDIR||!realpathSync(process.env.TMPDIR).startsWith('/private/tmp/willyou-dev36a-r33-b-'))throw Error('private TMPDIR required');return realpathSync(mkdtempSync(join(process.env.TMPDIR,'work-')));};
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
function fixture({leadMethod=false,childMethod=false,unverifiedLead=false,unverifiedChild=false,trustNativeRead=true,retain=true,openFaults=[],reopen}:{leadMethod?:boolean;childMethod?:boolean;unverifiedLead?:boolean;unverifiedChild?:boolean;trustNativeRead?:boolean;retain?:boolean;openFaults?:Array<'TIMEOUT'|'EXITED'|'REJECTED'>;reopen?:any}={}){
 const root=reopen?realpathSync(reopen.fixtureRoot):tmp(),projectDir=join(root,'project-A'),otherDir=join(root,'project-B'),state=join(root,'native-state'),syntheticBinary=join(root,'synthetic-native-identity');
 if(!root.startsWith('/private/tmp/willyou-dev36a-r33-b-')||!root.startsWith(realpathSync(process.env.TMPDIR!)+'/'))throw Error('Reopened root must be this group private physical fixture');
 if(reopen){expect(existsSync(join(root,'state.sqlite-wal'))).toBe(false);expect(existsSync(join(root,'state.sqlite-shm'))).toBe(false);}
 else{
  for(const path of [projectDir,otherDir,state])mkdirSync(path,{mode:0o700});
  writeFileSync(join(projectDir,'project-only.txt'),'PROJECT ROOT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
  writeFileSync(join(otherDir,'project-only.txt'),'OTHER PROJECT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
  writeFileSync(syntheticBinary,'synthetic model executable identity only; never executed',{mode:0o600});
 }
 const db=new Database(join(root,'state.sqlite'));db.pragma('foreign_keys=ON');
 if(!reopen){
  runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-qualified','Synthetic fixture','claude',1,2),('fixture-unverified','Unverified fixture','claude',1,2);");
  const insertDir=db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)');
  insertDir.run('dir','project',projectDir,1,2);insertDir.run('other-dir','other',otherDir,1,2);
 }
 const epoch=reopen?'dev36a-b-new-host':'dev36a-b-old-host';
 const store=new AgentStore(db,{artifactDir:join(root,'raw-original-items')}),methods=new OfficialBotMethods(db,root);
 if(!reopen)methods.install();
 const recovered=reopen?store.recoverOrphanRuns(epoch):[];
 const methodId=methods.officialId('grilling'),method=methods.status(methodId)!;
 const works=new BotWorkService(db,join(root,'work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)});
 const configurations=new BotConfigurationService(db,join(root,'config-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(configurations,now,undefined,works.clock);
 const configuration:BotConfigInput={name:'Synthetic document member',description:'Controlled local fixture only',avatar:{kind:'initials',color:'#cccccc'},
  workTypeIds:[],roleKeys:['lead'],model:selected,skills:[],soul:'Only exact current materials',scope:'Only host-only private documents',sop:'Check evidence; never use raw project tools'};
 const createTeams=()=>{
  const templates=['lead','author','reviewer'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],
   model:roleKey==='lead'&&unverifiedLead||roleKey==='author'&&unverifiedChild?noQualification:selected,skills:(roleKey==='lead'&&leadMethod||roleKey==='author'&&childMethod)?[{kind:'catalog',capabilityId:methodId}]:[]}}));
  const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
  return [teams.createTeam({projectId:'project',name:'Synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}}),teams.createTeam({projectId:'other',name:'Other isolated team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}})] as const;
 };
 const [team,otherTeam]=reopen?[teams.getTeam({projectId:'project',teamId:reopen.teamId}),teams.getTeam({projectId:'other',teamId:reopen.otherTeamId})] as const:createTeams();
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
 if(reopen)nextSyntheticPid=510000;
 const identityKey=(p:ProcessIdentity)=>p.pid+':'+p.startedAt;
 const observedStates=new Map<string,ProcessState>(),groups=new Map<string,{state:'running'|'stopped';processes:ProcessIdentity[]}|null>();
 const probes:{type:string;value:unknown}[]=[];
 const observeState=(p:ProcessIdentity)=>observedStates.get(identityKey(p))??'unknown';
 const observations={observedStates,groups,probes,batchOverride:null as ProcessState[]|null,
  state(p:ProcessIdentity,value:ProcessState){observedStates.set(identityKey(p),value);},
  group(p:ProcessIdentity,value:{state:'running'|'stopped';processes:ProcessIdentity[]}|null){groups.set(identityKey(p),value);}};
 const processes:ProcessIdentityReader={read:pid=>({pid,startedAt:'controlled-birth-'+pid}),state:p=>{probes.push({type:'state',value:p});return observeState(p);},
  ownedGroup:p=>{probes.push({type:'group',value:p});return groups.get(identityKey(p))??null;},
  states:ps=>{probes.push({type:'states',value:ps});return observations.batchOverride??ps.map(observeState);}};
 const hostIdentity={instanceId:epoch,pid:process.pid,startedAt:'controlled-host-birth:'+process.pid};
 const runs=new AgentRunService({store,drivers:new Map([['claude-sdk',driver]]),processes,host:hostIdentity});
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
 let cutOldHost=false;
 cleanups.push(async()=>{
  if(cutOldHost){
   // Intentional test-only loss of the old in-memory host; no real
   // supplier/OS process was forked. Preserve actual durable active run,
   // issue/attempt and process-observation input for next worker.
   await hostRuntime.close();await delegations.close();await profiles.close();
   const activeState= db.prepare("SELECT run_id,task_id,state,owner_instance_id FROM capability_runs WHERE state IN ('active','preparing','stopping') ORDER BY rowid").all();
   db.close();
   writeFileSync(join(root,'old-controlled-cut.json'),JSON.stringify({root,oldWorkerPid:process.pid,hostIdentity,actualActiveDatabaseRuns:activeState,dbClosed:!db.open,walExists:existsSync(join(root,'state.sqlite-wal')),shmExists:existsSync(join(root,'state.sqlite-shm')),noNativeSpawn:true,controlledHostAbandonment:true},null,2)+'\n');
   return;
  }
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
 return {root,projectDir,otherDir,state,db,store,methods,method,methodId,works,teams,team,otherTeam,leader,author,reviewer,runs,tasks,delegations,actors,plans,attempts,artifacts,repo,content,evidence,documentEvidence,quality,budget,profiles,privateLeads,privateWorkspaces,resource,admissions,lifecycle,results,runtime,hostRuntime,hostTools,control,preparation,launches,instances,projection,businessBusy,profileState,qualify,draft,scope,confirm,task,doc,launchInput,source,instance,call,readAll,owner,count,actualStarted,start,submit,settleInput,finish,admission,accepted,native,qualification,epoch,openObservations,recovered,observations,processes,hostIdentity,cut:()=>{cutOldHost=true;}};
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
 const evidence=process.env.DEV35_B_EVIDENCE;
 if(!evidence||!realpathSync(evidence).startsWith('/private/tmp/willyou-dev36a-r33-b-'))throw Error('exact private evidence directory required');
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

function registeredControlledProcesses(f:F,source:{taskId:string;runId:string;turnId:string},bridgePid:number){
 const run=f.store.run(source.runId)!;
 expect(run).toMatchObject({task_id:source.taskId,state:'active',owner_instance_id:f.epoch,owner_pid:f.hostIdentity.pid,owner_started_at:f.hostIdentity.startedAt});
 const cli={pid:run.pid!,startedAt:run.process_started_at!},bridge={pid:bridgePid,startedAt:'controlled-bridge-birth:'+bridgePid};
 expect(cli.pid).toBeGreaterThan(0);expect(cli.startedAt).toBeTruthy();
 // Controlled supervisor-ingress prerequisite: no native CLI or bridge is
 // forked in this isolated U/I test. Insert an observed ACTIVE registration
 // (not a stopped/exit proof). Production run-recovery must independently
 // derive terminal process and Run records from exact observer inputs.
 const insert=f.db.prepare("INSERT INTO capability_run_processes(process_id,run_id,kind,launch_key,state,pid,process_started_at,armed_at,attached_at) VALUES(?,?,?,?,'active',?,?,?,?)"),
  time=new Date().toISOString(),records=['cli','bridge'].map((kind,i)=>{const p=i?bridge:cli,id=randomUUID();insert.run(id,source.runId,kind,randomUUID(),p.pid,p.startedAt,time,time);return {id,kind,...p};});
 return {source,runOwner:{instanceId:run.owner_instance_id,pid:run.owner_pid!,startedAt:run.owner_started_at!},cli,bridge,records};
}
const runProcesses=(f:F,runId:string)=>plainRows(f,"SELECT process_id,kind,state,pid,process_started_at,attached_at,ended_at FROM capability_run_processes WHERE run_id=? ORDER BY rowid",runId);
const findAdmission=(f:F,wi:string,task:string,turn:string)=>f.admissions.listForWork(wi).find(a=>a.input.taskId===task&&a.input.turnId===turn)!;
const issuerCount=(f:F,workId:string)=>Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='native-turn-issue-authorized'").pluck().get(workId));
function summarizeUnknown(f:F,old:any){
 const a=findAdmission(f,old.workId,old.child.source.taskId,old.child.source.turnId),attempt=f.attempts.row(old.attemptId),budget=f.budget.summary(old.workId).operations.find(o=>o.id===a.budgetOperationId)!;
 return {admission:a,attempt,originalBudget:budget,turn:f.store.inputForTurn(old.child.source.turnId),workRun:f.plans.hostRun(old.workRunId).run,
  gate:f.quality.nodeGate(old.workRunId,'one').status,issueCount:issuerCount(f,old.workId),
  originalDelegations:plainRows(f,"SELECT delegation_id,child_task_id,request_key,result_revision,delivery_state FROM agent_delegations WHERE parent_task_id=?",old.lead.taskId),
  processRows:runProcesses(f,old.child.source.runId)};
}
describe('DEV36a independent exact old physical private DB',()=>{
 it('R33-stage1: actual accepted managed private child and unlinked preparation, old controlled host abandonment persists original issued records',async()=>{
  const f=fixture();await f.qualify();
  const w=f.draft(),leadId=await f.start(w),confirmed=f.confirm(w);
  const later=f.task(confirmed,f.reviewer,{id:'after',dependsOn:[{itemId:'one'}],inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}]});
  const p=await f.submit(confirmed,leadId,f.doc(confirmed,[f.task(confirmed),later],{delivery:[{node:{itemId:'after'},outputKey:'out'}]}));
  expect(p.state).toBe('validated');const {runId}=await f.accepted(confirmed,leadId,p);await f.actualStarted(leadId);
  const child=await childFor(f,leadId,runId,'one'),lead=f.source(leadId);
  // Actual original physical sealed artifact may already exist, but nothing
  // substitutes for the unknown issued turn or actual terminal validation.
  const artifact=await submittedDocument(f,child.childId,child.a.id,'Count: 17');
  expect(f.attempts.row(child.a.id)).toMatchObject({state:'active',agent_task_id:child.childId,agent_run_id:child.source.runId,agent_turn_id:child.source.turnId});
  const childAdmission=f.admission(w,child.childId,child.source.turnId)!;
  expect(childAdmission).toMatchObject({state:'claimed',resource:{kind:'private-documents',actualQueueId:null,resourceIdentity:null}});
  expect(budgetOp(f,w,child.childId,child.source.turnId)).toMatchObject({state:'issued',usage:null});
  const childRegistration=registeredControlledProcesses(f,child.source,602001);
  await f.finish(leadId);await wait(()=>expect(f.admission(w,leadId,lead.turnId)?.state).toBe('released'));
  const leadTerminal=originalM14TurnTerminal(f.store,leadId,lead.turnId)!;expect(leadTerminal.turn.status).toBe('completed');
  // Independent P2, preparing only: fully stopped on restart is still
  // NOT a linked Work delegation proof. This is a distinct old request.
  const prepWork=f.draft({other:true}),prepId=await f.start(prepWork),prep=f.source(prepId),prepRegistration=registeredControlledProcesses(f,prep,602002);
  const prepAdmission=f.admission(prepWork,prepId,prep.turnId)!;
  expect(prepAdmission).toMatchObject({state:'claimed',input:{attemptId:null,workRunId:null},resource:{kind:'private-documents'}});
  expect(f.store.turn(child.source.turnId)?.status).toBe('started');expect(f.store.turn(prep.turnId)?.status).toBe('started');
  expect(f.quality.deliveryReadiness(runId).ready).toBe(false);expect(f.count('agent_delegations')).toBe(1);
  record(f,'old-stage',{teamId:f.team.id,otherTeamId:f.otherTeam.id,workId:w.id,workRunId:runId,projectId:w.projectId,oldHost:f.hostIdentity,lead,leadTerminal,
   attemptId:child.a.id,attempt:f.attempts.row(child.a.id),requestKey:rowFor(f,child.a.id).request_key,priorArtifact:artifact.ref,child:childRegistration,
   childAdmission,childBudget:budgetOp(f,w,child.childId,child.source.turnId),priorIssueCount:issuerCount(f,w.id),
   prepWorkId:prepWork.id,prep:prepRegistration,prepAdmission,prepBudget:budgetOp(f,prepWork,prepId,prep.turnId),originalRawDB:'same physical file; true test worker closes without synthetic native terminal'});
  f.cut();
 });

 it('R33-stage2: exact stopped predecessor private delegation drains only physical slot; old result, budget, original continue gate stay unknown; independent Work uses same stable member',async()=>{
  const ev=realpathSync(process.env.DEV35_B_EVIDENCE!),old=JSON.parse(readFileSync(join(ev,'old-stage.json'),'utf8'));
  const priorClose=JSON.parse(readFileSync(join(old.fixtureRoot,'old-controlled-cut.json'),'utf8'));
  expect(priorClose.dbClosed).toBe(true);expect(priorClose.oldWorkerPid).not.toBe(process.pid);
  expect(priorClose.noNativeSpawn).toBe(true);
  const f=fixture({reopen:old});
  const child=old.child.source,prep=old.prep.source;
  const observed=f.observations;
  expect(f.recovered.some(r=>r.runId===child.runId&&r.taskId===child.taskId)).toBe(true);
  expect(f.recovered.some(r=>r.runId===prep.runId&&r.taskId===prep.taskId)).toBe(true);
  expect(f.store.run(child.runId)?.state).toBe('orphaned');expect(f.store.turn(child.turnId)).toMatchObject({status:'unknown',error_code:'HOST_RESTARTED'});
  const recovery=f.control.recoverAtStartup();expect(recovery.unknown).toBe(2);expect(recovery.waiting).toBe(1);
  expect(f.plans.hostRun(old.workRunId).run.state).toBe('awaiting-continue');
  expect(f.admissions.activeForMember(f.author.id)?.state).toBe('unknown');
  // Explicit controlled observer gate stops automatic host reconciliation
  // while checking exact missing conditions; never substitutes a proof.
  const actualReconcile=f.hostRuntime.reconcile.bind(f.hostRuntime);let hold=true;
  const held=vi.spyOn(f.hostRuntime,'reconcile').mockImplementation(workId=>{if(hold&&(workId===old.workId||workId===old.prepWorkId))return;actualReconcile(workId);});
  const original=originalM14TurnTerminal(f.store,child.taskId,child.turnId)!;
  expect(original.turn).toMatchObject({run_id:child.runId,status:'unknown',error_code:'HOST_RESTARTED'});
  const a=findAdmission(f,old.workId,child.taskId,child.turnId),op=a.budgetOperationId!;
  expect(a).toMatchObject({id:old.childAdmission.id,state:'unknown',runId:child.runId,resource:{kind:'private-documents',actualQueueId:null,resourceIdentity:null}});
  expect(f.budget.summary(old.workId).operations.find(o=>o.id===op)?.state).toBe('issued');
  const cuts:any[]=[];
  const denied=(label:string,test:()=>unknown,match?:RegExp)=>{
   const originalCount=Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='member-admission-released' AND causation_id=?").pluck().get(old.workId,a.id));
   let error='';try{test();}catch(e){error=(e as Error).message;}
   cuts.push({label,error,actualSlot:findAdmission(f,old.workId,child.taskId,child.turnId).state,originalReleaseEvents:originalCount});
   expect(error, label).not.toBe('');if(match)expect(error,label).toMatch(match);
   expect(findAdmission(f,old.workId,child.taskId,child.turnId).state,label).toBe('unknown');
   expect(Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='member-admission-released' AND causation_id=?").pluck().get(old.workId,a.id))).toBe(originalCount);
  };
  const release=()=>f.admissions.release(child.taskId,child.turnId,original.receiptId);
  // Real run-recovery consumes controlled exact original owner/native
  // observations and writes actual persistent process terminal records.
  // It never forks or signals a process in this fixture.
  const resourceStore=new ResourceStore(f.db,f.root),recoverRun=(runId:string)=>recoverCapabilityRuns(resourceStore,f.processes,()=>false,runId);
  observed.state(old.child.runOwner,'unknown');observed.state(old.child.cli,'stopped');observed.state(old.child.bridge,'stopped');
  const noOwner=await recoverRun(child.runId);expect(noOwner).toEqual([{runId:child.runId,state:'unknown'}]);
  expect(runProcesses(f,child.runId).every(r=>r.state==='active')).toBe(true);
  denied('owner not proved stopped',release,/进程退出不可核/);
  observed.state(old.child.runOwner,'stopped');observed.state(old.child.bridge,'unknown');
  const partial=await recoverRun(child.runId);expect(partial).toEqual([{runId:child.runId,state:'orphaned'}]);
  expect(runProcesses(f,child.runId).map(r=>[r.kind,r.state])).toEqual([['cli','exited'],['bridge','active']]);
  denied('recorded bridge not proved terminal',release,/进程退出不可核/);
  observed.state(old.child.bridge,'stopped');
  const stopped=await recoverRun(child.runId);expect(stopped).toEqual([{runId:child.runId,state:'stopped'}]);
  expect(f.store.run(child.runId)).toMatchObject({state:'stopped',error_code:'HOST_INTERRUPTED'});
  expect(runProcesses(f,child.runId).every(r=>r.state==='exited'&&r.ended_at&&r.attached_at)).toBe(true);
  expect(f.attempts.settleTerminal(old.attemptId).state).toBe('unknown');
  observed.group(old.child.cli,{state:'stopped',processes:[]});
  expect(f.runs.observeStoppedPreviousNativeOwner(child.runId,child.taskId)).toMatchObject({runId:child.runId,taskId:child.taskId,ownerInstanceId:old.oldHost.instanceId,root:old.child.cli,groupState:'stopped'});
  denied('exact issued budget not reconciled to original unknown yet',release,/预算收据不可核/);
  const settled=f.budget.settle(op,original.receiptId).operation;
  expect(settled).toMatchObject({state:'unknown',issuedAt:expect.any(Number),settledAt:null,usage:{outcome:'unknown',tokens:null,estimateMicros:null,chargedMicros:null,originalReceiptId:original.receiptId,originalDigest:original.digest}});
  // A normal accidental wrong original task/turn/receipt/actor/run is
  // rejected via the service. No persisted original row is modified.
  expect(f.runs.observeStoppedPreviousNativeOwner(child.runId,old.lead.taskId)).toBeNull();
  const sameOwner=new AgentRunService({store:f.store,drivers:new Map(),processes:f.processes,host:old.oldHost});
  expect(sameOwner.observeStoppedPreviousNativeOwner(child.runId,child.taskId)).toBeNull();
  denied('different legitimate original turn',()=>f.admissions.release(child.taskId,old.lead.turnId,old.leadTerminal.receiptId));
  denied('different legitimate terminal receipt',()=>f.admissions.release(child.taskId,child.turnId,old.leadTerminal.receiptId),/排空收据不可核/);
  denied('different legitimate Run',()=>f.resource.resolveDrain(a.input,a.resource!,old.lead.runId,original.receiptId),/排空收据不可核/);
  denied('different actual member',()=>f.resource.resolveDrain({...a.input,memberId:f.reviewer.id},a.resource!,child.runId,original.receiptId));
  // A real unrelated ordinary directory lane is recorded independently.
  // Private drained-slot path must not release this shared resource.
  const ordinaryTask=f.store.createTask({projectId:'other',dirId:'other-dir',cwd:f.otherDir,title:'Independent ordinary fixture lane',selection:{driverId:'claude-sdk',profileId:selected.profileId,model:selected.model,effort:selected.effort,tier:'ask'}});
  const q=f.delegations.queue.enter(ordinaryTask,directoryIdentity(f.otherDir,[f.otherDir]).identity);expect(f.delegations.queue.acquire(q.queue_id)).toBe(true);
  const qBefore=f.delegations.queue.get(q.queue_id)!;expect(qBefore.state).toBe('active');
  denied('not a private resource proof',()=>f.resource.resolveDrain(a.input,{...a.resource!,kind:'shared-write',resourceIdentity:q.directory_identity,actualQueueId:q.queue_id},child.runId,original.receiptId),/私有资料排空收据不可核/);
  expect(f.delegations.queue.get(q.queue_id)).toEqual(qBefore);
  observed.group(old.child.cli,null);denied('owned group observation missing',release,/尚未核证排空/);
  observed.group(old.child.cli,{state:'running',processes:[old.child.bridge]});denied('owned descendant still running',release,/尚未核证排空/);
  observed.group(old.child.cli,{state:'stopped',processes:[old.child.bridge]});denied('contradictory stopped group with members',release,/尚未核证排空/);
  observed.group(old.child.cli,{state:'stopped',processes:[]});observed.batchOverride=['stopped','unknown'];denied('one recorded process identity unknown',release,/尚未核证排空/);
  observed.batchOverride=['stopped','running'];denied('one recorded process identity still running',release,/尚未核证排空/);
  observed.batchOverride=['stopped'];denied('incomplete exact identity observations',release,/尚未核证排空/);
  observed.batchOverride=null;f.businessBusy.add(child.taskId);denied('original business operation still in flight',release,/业务调用.*未收口/);f.businessBusy.delete(child.taskId);
  // Negative separate preparation request: positive process observations
  // cannot supply a delegated business attempt that never existed.
  observed.state(old.prep.runOwner,'stopped');observed.state(old.prep.cli,'stopped');observed.state(old.prep.bridge,'stopped');
  expect(await recoverRun(prep.runId)).toEqual([{runId:prep.runId,state:'stopped'}]);
  observed.group(old.prep.cli,{state:'stopped',processes:[]});
  const prepTerminal=originalM14TurnTerminal(f.store,prep.taskId,prep.turnId)!;
  const pAd=findAdmission(f,old.prepWorkId,prep.taskId,prep.turnId);
  expect(pAd.input).toMatchObject({workRunId:null,attemptId:null});
  f.budget.settle(pAd.budgetOperationId!,prepTerminal.receiptId);
  expect(f.runs.observeStoppedPreviousNativeOwner(prep.runId,prep.taskId)).toBeTruthy();
  expect(()=>f.admissions.release(prep.taskId,prep.turnId,prepTerminal.receiptId)).toThrow(/暂无可核私有排空/);
  expect(findAdmission(f,old.prepWorkId,prep.taskId,prep.turnId).state).toBe('unknown');
  // Create another actual accepted Work, same project/team and SAME
  // stable author member. Before positive drain it must wait with its
  // own original M14 receipt, zero native request or budget.
  observed.group(old.child.cli,null);
  expect(f.profiles.status(selected).state).toBe('verified');
  const w2=f.draft(),lead2=await f.start(w2),c2=f.confirm(w2),p2=await f.submit(c2,lead2);
  expect(p2.state).toBe('validated');const {runId:run2}=await f.accepted(c2,lead2,p2);await f.actualStarted(lead2);
  const second=await reserveDispatch(f,lead2,run2,'one');
  const secondRow=rowFor(f,second.a.id);
  const secondTurn=String(f.db.prepare('SELECT child_turn_id FROM agent_delegation_attempts WHERE attempt_id=? AND delegation_id=?').pluck().get(secondRow.agent_attempt_id,secondRow.delegation_id));
  await wait(()=>expect(f.admission(w2,second.childId,secondTurn)).toMatchObject({state:'queued',reason:'stable-member-busy-or-unknown',budgetOperationId:null}));
  expect(secondRow.member_id).toBe(old.attempt.member_id);expect(second.childId).not.toBe(child.taskId);expect(f.runs.runForTask(second.childId)).toBeUndefined();
  const queuedBefore=f.admission(w2,second.childId,secondTurn)!,beforeRelease=summarizeUnknown(f,old);
  expect(beforeRelease.attempt.state).toBe('unknown');expect(beforeRelease.gate).toBe('BLOCKED');expect(beforeRelease.actualBudget??beforeRelease.originalBudget).toMatchObject({state:'unknown'});
  const continueInput={projectId:old.projectId,teamId:old.teamId,workId:old.workId,workRunId:old.workRunId,
   expectedVersion:beforeRelease.workRun.version,clientRequestId:'original-explicit-continue-before-drain',action:'continue',reason:'Independent controlled user intent; do not reissue unknown'};
  expect(()=>f.control.decide(continueInput)).toThrow(/待按原键核实/);
  const beforeRunCount=Number(f.db.prepare('SELECT count(*) FROM capability_runs WHERE task_id=?').pluck().get(child.taskId));
  // Only now all exact observer identities are stopped. Restore normal
  // host reconciliation, which must release the physical slot and wake
  // the independent already accepted second Work (same stable member).
  observed.group(old.child.cli,{state:'stopped',processes:[]});hold=false;held.mockRestore();
  f.hostRuntime.reconcile(old.workId);
  await wait(()=>expect(findAdmission(f,old.workId,child.taskId,child.turnId)).toMatchObject({state:'released',reason:'actual-drain-verified-original-result-unknown'}));
  const released=findAdmission(f,old.workId,child.taskId,child.turnId),proof=released.drain!;
  expect(proof).toMatchObject({originalReceiptId:original.receiptId,actualQueueReleased:true,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true,
   unknownPrivateDrain:{runId:child.runId,taskId:child.taskId,ownerInstanceId:old.oldHost.instanceId,root:old.child.cli,groupState:'stopped',processes:[{kind:'cli',...old.child.cli},{kind:'bridge',...old.child.bridge}]}});
  // Receipt view is idempotent: no extra event, no budget/attempt state.
  expect(f.admissions.release(child.taskId,child.turnId,original.receiptId)).toEqual(released);
  expect(Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='member-admission-released' AND causation_id=?").pluck().get(old.workId,a.id))).toBe(1);
  const secondSource=await f.actualStarted(second.childId);
  expect(secondSource.turnId).toBe(secondTurn);expect(f.admission(w2,second.childId,secondTurn)?.id).toBe(queuedBefore.id);
  expect(f.admissions.activeForMember(f.author.id)?.input.taskId).toBe(second.childId);
  const originalAfter=summarizeUnknown(f,old);expect(originalAfter.attempt.state).toBe('unknown');expect(originalAfter.gate).toBe('BLOCKED');expect(originalAfter.workRun.state).toBe('awaiting-continue');
  expect(originalAfter.originalBudget).toEqual(settled);expect(originalAfter.turn.status).toBe('unknown');expect(originalAfter.issueCount).toBe(old.priorIssueCount);
  expect(f.attempts.reconcileDelegation(old.attemptId)).toMatchObject({state:'unknown',requestKey:old.requestKey});
  expect(f.attempts.safeTransientRetryInput(old.attemptId)).toBeNull();expect(f.admissions.tryClaim(child.taskId,child.turnId).granted).toBe(false);
  const postContinue={...continueInput,clientRequestId:'original-explicit-continue-after-drain',expectedVersion:originalAfter.workRun.version};
  expect(f.hostRuntime.canContinue(old.workRunId)).toEqual({ready:false,reason:'原独立资源已排空，但原实际结果和预算仍待按原键核实，不能续发'});
  expect(()=>f.control.decide(postContinue)).toThrow(/原独立资源已排空.*原实际结果和预算仍待按原键核实/);
  expect(Number(f.db.prepare('SELECT count(*) FROM capability_runs WHERE task_id=?').pluck().get(child.taskId))).toBe(beforeRunCount);
  expect(f.quality.deliveryReadiness(old.workRunId).ready).toBe(false);
  expect(f.delegations.queue.get(q.queue_id)).toEqual(qBefore);
  // Full independent actual host-only document delivery via the already
  // admitted new member's original task, not just a synthetic claim.
  const doc=await afterVersion(f,second.childId,second.a.id,'Count: 17');
  expect(doc.check.receipt.proof.observations[0].status).toBe('pass');
  await f.finish(second.childId);await waitSettled(f,w2,second.a.id,'completed');
  await f.readAll(lead2);const delivery=await f.call(lead2,'wy_work_request_delivery',{clientRequestId:'new-independent-original-delivery',summary:'Independent real sealed document and deterministic check'});
  expect(delivery.state).toBe('awaiting-original-drain');
  const lead2source=f.source(lead2);await f.finish(lead2);await wait(()=>expect(f.admission(w2,lead2,lead2source.turnId)?.state).toBe('released'));
  await wait(()=>expect(f.plans.hostRun(run2).run.state).toBe('delivered'));
  const final=summarizeUnknown(f,old);expect(final.attempt.state).toBe('unknown');expect(final.originalBudget).toEqual(settled);expect(final.issueCount).toBe(old.priorIssueCount);
  expect(f.delegations.queue.get(q.queue_id)).toEqual(qBefore);expect(findAdmission(f,old.prepWorkId,prep.taskId,prep.turnId).state).toBe('unknown');
  // Cleanup only the separate synthetic directory lane after observing that
  // original private release never altered it.
  expect(f.delegations.queue.release(q.queue_id,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true})).toBe(true);
  record(f,'r33-stage2',{workerPid:process.pid,oldWorkerPid:priorClose.oldWorkerPid,recovered:f.recovered,recovery,ownerRecovery:{noOwner,partial,stopped},
   originalTerminal:original,denied:cuts,beforeRelease,afterRelease:originalAfter,finalUnknown:final,proof,oldUnlinkedPrep:{terminal:prepTerminal,admission:findAdmission(f,old.prepWorkId,prep.taskId,prep.turnId),positiveProcessObservation:f.runs.observeStoppedPreviousNativeOwner(prep.runId,prep.taskId)},
   independentOrdinaryLane:{before:qBefore,afterPrivateReleaseUnchanged:true,ownFixtureCleanup:f.delegations.queue.get(q.queue_id)},independentWork:{workId:w2.id,workRunId:run2,childTaskId:second.childId,sameStableMember:secondRow.member_id,originalQueued:queuedBefore,originalStarted:secondSource,delivery,finalState:f.plans.hostRun(run2).run.state},processObserverCalls:observed.probes,
   controlledSupervisorOnly:true,realCapabilityRecovery:true,realPrivateSQLiteSamePhysicalFile:true,physicalOSProvider:false});
 });
});
