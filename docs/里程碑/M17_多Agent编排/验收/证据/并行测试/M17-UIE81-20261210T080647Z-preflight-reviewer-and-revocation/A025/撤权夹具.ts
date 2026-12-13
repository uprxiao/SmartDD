// M17-A025: real AgentService/SQLite provider configuration and Work authority; inert native-carrier and in-memory qualification.
// No external provider, credentials, process launch, loopback or installed App writes.
// Portable extraction from the independently verified DEV100 E2 fixture; not a substitute for external/OS/E acceptance.
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,mkdtempSync,realpathSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import * as schema from '../../db/schema';
import {SecretsStore} from '../../secrets';
import {installOfficialBotDistribution} from './official-seeds';
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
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
import {AgentService} from '../ai/agent-service';
import {observeBotProfile} from './native-qualification';
import type {ProviderInput} from '@shared/ai-agents';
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
import {createBotControlController} from './control-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {BotPreparationService} from './preparation-service';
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
import {missingOutputSupplementInstruction} from '@shared/bot-execution';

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
const cleanups:(()=>Promise<void>)[]=[];
let rootBase:string;
beforeEach(()=>{
 const base=realpathSync(tmpdir());
 expect(base).toMatch(/^\/private\/tmp\/willyou-a025-persisted-revision\.[A-Za-z0-9]+\/tmp$/);
 rootBase=realpathSync(mkdtempSync(join(base,'a025-work-')));
});
afterEach(async context=>{
 // This is newly created synthetic test data only. A failed test retains
 // its private diagnostics; cleanup never cancels or reuses an unknown turn.
 try{for(const cleanup of cleanups.splice(0))await cleanup();
   if(rootBase&&context.task.result?.state==='pass')rmSync(rootBase,{recursive:true,force:true});
   else if(rootBase)console.error('Controlled document regression diagnostics retained:',rootBase);
 }finally{probe.mockReset();vi.restoreAllMocks();rootBase='';}
});
const tmp=()=>{const data=join(rootBase,'userData');if(existsSync(data))throw Error('fresh test data only');mkdirSync(data,{mode:0o700});return realpathSync(data);};
const wait=async(fn:()=>unknown)=>vi.waitFor(fn,{interval:20,timeout:15000});

// Strictly controlled adapter events; this object never spawns an executable
// or talks to a model. The actual M14 Host consumes these normal event shapes.
let nextSyntheticPid=400000+process.pid*10;
class ControlledClaude implements DriverInstance{
 constructor(private readonly allowOrdinary=false){}
 readonly driverId='claude-sdk' as const;readonly events=new Emitter();on=this.events.on.bind(this.events);
 options?:DriverOpenOptions;nativeId='';pid=++nextSyntheticPid;turns:TurnInput[]=[];exited=false;interrupts=0;
 async open(options:DriverOpenOptions){
  this.options=options;
  if(!options.managedContext&&!this.allowOrdinary)throw Error('fixture refuses ungoverned execution');
  this.nativeId=options.resumeNativeId??'synthetic-session:'+randomUUID();
  this.events.emit({type:'process',pid:this.pid});
  return {nativeId:this.nativeId,confirmed:true,defaultModel:selected.model,nativeSelection:{model:options.model??'',effort:options.managedEffort??''},
    ...(options.managedContext?{managedContextTransport:describeManagedTransport(options.managedContext,'system-preset-append','sdk-options-issued')}:{})};
 }
 async startTurn(t:TurnInput){this.turns.push(t);const id=this.nativeTurn();this.events.emit({type:'turn.started',nativeTurnId:id,clientInputId:t.clientInputId});return {nativeTurnId:id};}
 nativeTurn(){return 'synthetic-turn:'+this.pid+':'+this.turns.length;}
 finish(text='Synthetic document work fixture',status:TurnStatus='completed'){
  const id=this.nativeTurn();this.events.emit({type:'item.completed',nativeItemId:'item:'+id,nativeTurnId:id,itemType:'assistant',payload:{content:[{type:'text',text}]}});
  this.events.emit({type:'turn.completed',nativeTurnId:id,status});
 }
 async respond(){throw Error('no synthetic permission responses');}
 async interrupt(){this.interrupts++;}
 async close(){this.exit();}
 exit(){if(!this.exited){this.exited=true;this.events.emit({type:'exit',code:0,signal:null});}}
}
function fixture({allowOrdinary=false}:{allowOrdinary?:boolean}={}){
 const root=tmp(),projectDir=join(root,'project-A'),otherDir=join(root,'project-B'),state=join(root,'native-state'),syntheticBinary=join(root,'synthetic-native-identity');
 {
 for(const path of [projectDir,otherDir,state])mkdirSync(path,{mode:0o700});
 writeFileSync(join(projectDir,'project-only.txt'),'PROJECT ROOT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(join(otherDir,'project-only.txt'),'OTHER PROJECT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(syntheticBinary,'synthetic model executable identity only; never executed',{mode:0o600});}
 const db=new Database(join(root,'smartdd.db'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2)");
 const appDb=drizzle(db,{schema});
 const neverCipher={isAvailable:()=>false,encrypt:()=>{throw Error('No secrets')},decrypt:()=>{throw Error('No secrets')}};
 const agents=new AgentService(appDb,new SecretsStore(appDb,neverCipher),now);
 agents.recordTool({id:'fixture-tool',kind:'claude',installed:true,executable:syntheticBinary,version:'2.1.334',login:'none'});
 const providerInput:ProviderInput={name:'A025 isolated inert provider',endpoints:{anthropic:'https://original-a025.invalid'},
  models:[{id:selected.model,name:selected.model,availability:{claude:'available'},claude:{reasoningLevels:['high']}}]};
 const provider=agents.saveProvider(providerInput);
 const profileView=agents.saveConfig({name:'A025 isolated metadata only',toolId:'fixture-tool',source:'provider',providerId:provider.id,
  models:[selected.model],defaultModel:selected.model});
 selected.profileId=profileView.id;
 expect(provider).toMatchObject({identityRevision:1,hasKey:false});
 expect(profileView).toMatchObject({available:true,loggedOut:false});
 expect(observeBotProfile(agents,selected).ready).toBe(true);
 const insertDir=db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)');
 insertDir.run('dir','project',projectDir,1,2);insertDir.run('other-dir','other',otherDir,1,2);
 const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')}),methods=new OfficialBotMethods(db,root);methods.install();
 const works=new BotWorkService(db,join(root,'bot-work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}); // controlled test clock: sandbox uv_uptime EPERM
 const configurations=new BotConfigurationService(db,join(root,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(configurations,now,undefined,works.clock);
 const official=installOfficialBotDistribution(configurations,teams,methods);expect(official.templateIds).toHaveLength(6);
 const configuration:BotConfigInput={name:'Synthetic document member',description:'Controlled local fixture only',avatar:{kind:'initials',color:'#cccccc'},
  workTypeIds:[],roleKeys:['lead'],model:selected,skills:[],soul:'Only exact current materials',scope:'Only host-only private documents',sop:'Check evidence; never use raw project tools'};
 const templates=['lead','author','reviewer','consumer'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey]}}));
 const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const team=teams.createTeam({projectId:'project',name:'Synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const otherTeam=teams.createTeam({projectId:'other',name:'Other isolated team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const member=(role:string)=>team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
 const author=member('author');
 const driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>new ControlledClaude(allowOrdinary)};
 const epoch='A028-controlled-private-host:'+process.pid+':'+randomUUID();
 const runs=new AgentRunService({store,drivers:new Map([['claude-sdk',driver]]),
  processes:{read:pid=>({pid,startedAt:'controlled-birth-'+pid}),state:(_identity)=>'unknown'},host:{instanceId:epoch,pid:process.pid,startedAt:null}});
 const profile=(id:string)=>({profileId:id,driverId:'claude-sdk' as const,name:id,revision:'isolated-delegation-metadata',available:id===selected.profileId,
   trustedRead:true,models:[selected.model]});
 const sourceBase={driverId:'claude-sdk' as const,profileId:selected.profileId,model:selected.model,managedEffort:selected.effort,
  tier:'ask' as const,readOnly:true,executable:{path:syntheticBinary,version:'2.1.334'},stateRoot:state,compatibility:{source:'provider',extensions:false,governedWorkIsolation:1},
  env:{HOME:state},settingSources:[] as ('local'|'project'|'user')[],extraArgs:[] as string[]};
 const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'claude-sdk',resolveLaunch:async input=>({
  ...sourceBase,profileId:input.profileId,model:selected.model,
  // A deliberately synthetic bridge descriptor only; verify callback checks
  // this controlled effective shape. No process, socket or bridge is opened.
  integrate:async()=>({mcpServers:{'fixture-host-only':{command:syntheticBinary,args:[]}}}),
 })});
 const businessBusy=new Set<string>();
 const git=new GitWorkspaces({store,home:root,command:async()=>{throw Error('Controlled document fixture forbids project commands');}});
 const delegations=new DelegationService({store,runs,tasks,git,roots:id=>{const t=store.task(id);return t?[t.cwd]:[];},
  profile,profiles:()=>[profile(selected.profileId)],project:id=>({id:id??'none',name:'Synthetic project'}),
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
 // Controlled qualification for prior local fixture preparation only.
 // Never persist synthetic native qualification into the actual App store.
 const controlledQualificationOnlyDb=new Database(':memory:');runBundledMigrations(controlledQualificationOnlyDb);
 const controlledQualificationOnlyStore=new AgentStore(controlledQualificationOnlyDb);
 const resolveNative=vi.fn(async()=>{throw Error('No supplier traffic allowed in this test');});
 const profiles=new NativeProfileQualificationService({store:controlledQualificationOnlyStore,runs,agents,resolve:resolveNative,probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
 // Only this final provider/bridge projection proof is controlled here; actual
 // profile proof, runtime observation, actor, current bytes and all Work service
 // checks remain production. Record the exact launch options rather than trust
 // a permissive unconditional authorization.
 vi.spyOn(profiles,'verifyHostOnlyProjection').mockImplementation((target,project,owns,tools,spec,cap,observed,options)=>{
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
 quality.attachMissingOutputResults(results);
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
  readOnlyTask:id=>native.isPrivateTask(id),privateWorkDirectory:id=>native.privateWorkDirectory(id),contextForLaunch:(id,exe,observation)=>runtime.contextForLaunch(id,exe,observation),
  conflictsWithIdentity:(id,identity)=>admissions.conflictsWithIdentity(id,identity),beforeNativeIssue:(id,turn,run,choice)=>{if(!runtime.verifyIssue(id,run))throw Error('original effective host-only scope not verified');return admissions.beforeNativeIssue(id,turn,run,choice);}};
 tasks.attachManagedWork(boundary);delegations.attachManagedWork(boundary);
 cleanups.push(async()=>{
  businessBusy.clear();await hostRuntime.close();await delegations.close();
  await runs.closeAll();await new Promise(r=>setTimeout(r,25));await profiles.close();
  expect(db.prepare('SELECT count(*) FROM bot_native_profile_probes').pluck().get()).toBe(0);
  expect(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
  controlledQualificationOnlyDb.close();db.close();
  const readonly=new Database(join(root,'smartdd.db'),{readonly:true,fileMustExist:true});
  try{
    expect(readonly.pragma('quick_check',{simple:true})).toBe('ok');
    const connection=readonly.prepare('SELECT id,name,endpoints,identity_revision FROM ai_providers').get();
    const state={sourceClosed:!db.open,connection,delegations:readonly.prepare('SELECT count(*) FROM agent_delegations').pluck().get(),
      activeRuns:readonly.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get(),
      nativeProofs:readonly.prepare('SELECT count(*) FROM bot_native_profile_probes').pluck().get(),
      credentials:readonly.prepare('SELECT count(*) FROM app_secrets').pluck().get(),
      foreignKeyViolations:readonly.pragma('foreign_key_check')};
    expect(state).toMatchObject({sourceClosed:true,connection:{identity_revision:2},delegations:0,activeRuns:0,nativeProofs:0,credentials:0,foreignKeyViolations:[]});
    const evidence=process.env.WILLYOU_A025_EVIDENCE!;
    writeFileSync(join(evidence,'closed-audit.json'),JSON.stringify(state,null,2)+'\n',{flag:'wx',mode:0o600});
  } finally {readonly.close();}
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
 function draft({other=false,ordinaryTaskId,confirmed=false,directoryId,title='A028 synthetic Count 17',markdown='Only synthetic host materials. Exact number is 17.'}:{other?:boolean;ordinaryTaskId?:string;confirmed?:boolean;directoryId?:string;title?:string;markdown?:string}={}){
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
  methods:[],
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
 return {db,store,works,author,runs,tasks,actors,plans,attempts,repo,quality,budget,admissions,privateWorkspaces,results,control,qualify,draft,scope,confirm,task,doc,source,call,readAll,count,actualStarted,start,submit,finish,admission,accepted,native,runtime,instance,privateLeads,preparation,projectDir,root,profiles,agents,provider,providerInput,resolveNative};
}
function capabilityMatches(cap:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[5],o:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[6]){
 return cap.driverId===o.target.driverId&&cap.version===o.target.version&&cap.configurationDigest===o.target.configurationDigest&&cap.executableDigest===o.target.executableDigest;
}

type F=ReturnType<typeof fixture>;
const metadata=(current:{markdown:string})=>JSON.parse(current.markdown.slice(current.markdown.indexOf('\n\n')+2)).metadata;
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


it('A025 an already-active managed role cannot use complete pre-revocation reads after its profile changes',async()=>{
 const f=fixture();
 await f.qualify();
 const draft=f.draft({title:'A025 distinct local in-flight authority',markdown:'Write the private exact Count: 17 document.'});
 const lead=await f.start(draft),w=f.confirm(draft);
 const plan=await f.submit(w,lead);
 expect(plan.state).toBe('validated');
 const launch=await f.accepted(w,lead,plan);
 const source=await f.actualStarted(lead),active=f.runs.runForTask(lead);
 const actor=f.actors.resolve(source);
 expect(actor).toMatchObject({phase:'accepted',workRunId:launch.runId,profileId:selected.profileId});
 expect(f.runtime.verifyIssue(source.taskId,source.runId)).toBe(true);
 const beforeValid=await f.readAll(lead);
 const reserve=await f.call(lead,'wy_work_prepare_attempt',{node:{itemId:'one'},instruction:'Only the authorized private text document.'});
 expect(reserve).toMatchObject({state:'prepared'});
 const completeRead=await f.readAll(lead);
 expect(Object.keys(completeRead.bodies).length).toBeGreaterThan(0);
 const sourceAttempt=f.attempts.row(reserve.id),originalRun=f.plans.hostRun(launch.runId).run;
 const qty=()=>Object.fromEntries(['agent_tasks','capability_runs','agent_delegations','bot_execution_attempts','bot_artifact_versions','bot_work_runs'].map(k=>[k,f.count(k)]));
 const before=qty();
 const old=f.profiles.profileProof(selected);
 expect(old).toBeTruthy();
 expect(active?.runId).toBe(source.runId);
 expect(f.store.turn(source.turnId)?.status).toBe('started');
 const lookups=f.db.prepare("SELECT seq,event_type,payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt'").all(lead);
 expect(lookups.length).toBeGreaterThan(0);

 // The real AgentService writes both edits to the same SQLite database.
 const observation=f.agents.providers()[0];
 const renamedInput={...f.providerInput,name:'A025 isolated provider renamed'};
 const renamed=f.agents.saveProvider(renamedInput,observation.id);
 expect(renamed.identityRevision).toBe(observation.identityRevision);
 expect(f.profiles.profileProof(selected)).toEqual(old);
 expect(f.runtime.verifyIssue(source.taskId,source.runId)).toBe(true);
 await f.readAll(lead);
 const newInput={...renamedInput,endpoints:{anthropic:'https://changed-a025.invalid'}};
 const changed=f.agents.saveProvider(newInput,observation.id);
 expect(changed).toMatchObject({identityRevision:2,hasKey:false,models:[{availability:{claude:'untested'}}]});
 expect(f.profiles.status(selected).state).toBe('unavailable');
 expect(f.profiles.profileProof(selected)).toBeNull();
 expect(f.runtime.verifyIssue(source.taskId,source.runId)).toBe(false);
 const failures=[];
 async function denied(operation:string,action:()=>Promise<unknown>){
   try{await action();}
   catch(error){failures.push({operation,detail:error instanceof Error?error.message:String(error)});return;}
   throw Error('Unexpected protected action accepted: '+operation);
 }
 await denied('dispatch-after-complete-read',()=>f.call(lead,'wy_work_dispatch',{attemptId:reserve.id}));
 await denied('fresh-context-after-revision',()=>f.call(lead,'wy_work_context'));

 // Synthetic offering restoration on the changed endpoint still cannot
 // restore the old qualification. The actual qualification identity uses
 // the persisted revision in addition to the current offering.
 const reoffered=f.agents.saveProvider(newInput,observation.id);
 expect(reoffered).toMatchObject({identityRevision:2,hasKey:false,models:[{availability:{claude:'available'}}]});
 const oldObservation=observeBotProfile({configs:()=>f.agents.configs(),tools:()=>f.agents.tools(),providers:()=>[observation]},selected);
 const newObservation=observeBotProfile(f.agents,selected);
 expect(oldObservation.ready&&newObservation.ready).toBe(true);
 expect(newObservation.digest).not.toBe(oldObservation.digest);
 expect(f.profiles.status(selected).state).toBe('unverified');
 expect(f.profiles.profileProof(selected)).toBeNull();
 expect(f.runtime.verifyIssue(source.taskId,source.runId)).toBe(false);
 await denied('dispatch-after-synthetic-offering-restored',()=>f.call(lead,'wy_work_dispatch',{attemptId:reserve.id}));
 await denied('fresh-context-after-synthetic-offering-restored',()=>f.call(lead,'wy_work_context'));
 expect(failures).toHaveLength(4);
 expect(f.resolveNative).not.toHaveBeenCalled();
 expect(f.runs.runForTask(lead)?.runId).toBe(source.runId);
 expect(f.store.turn(source.turnId)?.status).toBe('started');
 expect(qty()).toEqual(before);
 expect(f.attempts.row(reserve.id)).toEqual(sourceAttempt);
 expect(f.plans.hostRun(launch.runId).run).toEqual(originalRun);
 expect(f.count('agent_delegations')).toBe(0);
 expect(f.db.prepare("SELECT 1 FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent'").get(launch.runId)).toBeUndefined();

 // End the controlled in-flight event source through real M14 close path.
 // A stopped process is observable here, while product business permission
 // must stay revoked and any unsettled authority remains visible.
 await f.finish(lead,'Controlled original response after the profile changed.', 'completed');
 if(f.runs.runForTask(lead)?.runId===source.runId)await f.runs.close(source.runId);
 await wait(()=>expect(f.runs.runForTask(lead)).toBeUndefined());
 const row=f.store.run(source.runId),turn=f.store.turn(source.turnId);
 expect(row?.ended_at).not.toBeNull();
 expect(turn?.status).toBe('completed');
 const activeNative=Number(f.db.prepare("SELECT count(*) FROM capability_runs WHERE ended_at IS NULL").pluck().get());
 expect(activeNative).toBe(0);
 expect(f.attempts.row(reserve.id)).toEqual(sourceAttempt);
 expect(f.count('agent_delegations')).toBe(0);
 const record={scope:'production persisted AgentService provider edit and Work rights; local synthetic offering and inert Claude probe/transport; no actual ACL or supplier',
  source,actor,originalWorkId:w.id,workRunId:launch.runId,originalReceipt:launch.a.receipt,legitimatePrepared:sourceAttempt,
  oldProfileProof:old,providerEdits:{
    original:{id:observation.id,revision:observation.identityRevision},renamed:{id:renamed.id,revision:renamed.identityRevision},
    changed:{id:changed.id,revision:changed.identityRevision,offering:changed.models[0].availability.claude},
    reoffered:{id:reoffered.id,revision:reoffered.identityRevision,offering:reoffered.models[0].availability.claude},
    oldConfigurationDigest:oldObservation.digest,newConfigurationDigest:newObservation.digest},currentProfileStatus:f.profiles.status(selected),before,after:qty(),failures,
  providerTraffic:0,oldCompletedReadReceipts:lookups.length,preRevocationInputChecks:{first:Object.keys(beforeValid.bodies),last:Object.keys(completeRead.bodies)},
  terminal:{run:row,turn,activeNative,admission:f.admission(w,lead,source.turnId)}};
 const evidence=process.env.WILLYOU_A025_EVIDENCE;
 if(!evidence)throw Error('Private evidence root required');
 writeFileSync(join(evidence,'inflight.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx',mode:0o600});
},30000);
