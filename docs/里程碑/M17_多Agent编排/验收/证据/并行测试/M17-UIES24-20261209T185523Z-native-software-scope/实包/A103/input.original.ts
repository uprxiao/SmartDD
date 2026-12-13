// M17-A028 controlled local integration regression. Actual production HostTools/M14/SQLite for one synthetic, non-Git document.
// A deliberately inert native-carrier fixture only; no App, real provider, real native launch, or persisted qualification.
// Portable extraction from the independently verified DEV100 E2 fixture; not a substitute for external/OS/E acceptance.
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,mkdtempSync,realpathSync,writeFileSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {projectSnapshotReadPolicyId} from './project-snapshot-inputs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import * as schema from '../../db/schema';
import {AiProfileService} from '../ai/ai-profile-service';
import {SecretsStore} from '../../secrets';
import {migrateAgentProfiles} from '../ai/agent-migration';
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
const noQualification={...selected,profileId:'fixture-unverified'};
const cleanups:(()=>Promise<void>)[]=[];
let rootBase:string;
beforeEach(()=>{
 rootBase=realpathSync(mkdtempSync(join(tmpdir(),'willyou-a025-a041-integration-fixture-')));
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
 readonly driverId='claude-sdk' as const;readonly events=new Emitter();on=this.events.on.bind(this.events);
 options?:DriverOpenOptions;nativeId='';pid=++nextSyntheticPid;turns:TurnInput[]=[];exited=false;interrupts=0;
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
 async close(){this.exit();}
 exit(){if(!this.exited){this.exited=true;this.events.emit({type:'exit',code:0,signal:null});}}
}
function fixture(){
 const root=tmp(),projectDir=join(root,'project-A'),otherDir=join(root,'project-B'),state=join(root,'native-state'),syntheticBinary=join(root,'synthetic-native-identity');
 {
 for(const path of [projectDir,otherDir,state])mkdirSync(path,{mode:0o700});
 writeFileSync(join(projectDir,'project-only.txt'),'PROJECT ROOT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(join(otherDir,'project-only.txt'),'OTHER PROJECT CONTENT NEVER AN APPROVED HOST INPUT',{mode:0o600});
 writeFileSync(syntheticBinary,'synthetic model executable identity only; never executed',{mode:0o600});}
 const db=new Database(join(root,'smartdd.db'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 {db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-qualified','Synthetic fixture','claude',1,2),('fixture-unverified','Unverified fixture','claude',1,2);");
 // Actual legitimate prior legacy default; never persist a fake native qualification.
 const appDb=drizzle(db,{schema}),neverCipher={isAvailable:()=>false,encrypt:()=>{throw Error('No secrets')},decrypt:()=>{throw Error('No secrets')}};
 const legacy=new AiProfileService(appDb,new SecretsStore(appDb,neverCipher));legacy.setDefault('fixture-unverified');expect(legacy.defaultProfileId()).toBe('fixture-unverified');
 const oldProfiles=db.prepare('SELECT * FROM ai_profiles ORDER BY rowid').all();
 const migrated=migrateAgentProfiles(appDb);expect(migrated.migrated).toEqual(['fixture-qualified']);expect(migrated.legacy).toEqual(['fixture-unverified']);expect(db.prepare('SELECT * FROM ai_profiles ORDER BY rowid').all()).toEqual(oldProfiles);expect(db.prepare('SELECT id,is_default FROM ai_profiles ORDER BY rowid').all()).toEqual([{id:'fixture-qualified',is_default:0},{id:'fixture-unverified',is_default:1}]);
 expect(db.prepare('SELECT count(*) FROM ai_providers').pluck().get()).toBe(0);expect(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
 const insertDir=db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)');
 insertDir.run('dir','project',projectDir,1,2);insertDir.run('other-dir','other',otherDir,1,2);}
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
 const driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>new ControlledClaude()};
 const epoch='A028-controlled-private-host:'+process.pid+':'+randomUUID();
 const runs=new AgentRunService({store,drivers:new Map([['claude-sdk',driver]]),
  processes:{read:pid=>({pid,startedAt:'controlled-birth-'+pid}),state:(_identity)=>'unknown'},host:{instanceId:epoch,pid:process.pid,startedAt:null}});
 const profileState={providerRevision:1};
 const agents={configs:()=>[selected,noQualification].map(m=>({id:m.profileId,kind:'claude',source:'provider',providerId:'fixture-provider',toolId:'fixture-tool',available:true,loggedOut:false,models:[m.model],defaultModel:m.model})),
  providers:()=>[{id:'fixture-provider',name:'Synthetic provider only',identityRevision:profileState.providerRevision,endpoints:{anthropic:'http://127.0.0.1:1'},models:[{id:selected.model,name:selected.model,availability:{claude:'available'},claude:{reasoningLevels:['high']}}]}],
  tools:()=>[{id:'fixture-tool',kind:'claude',installed:true,executable:syntheticBinary,version:'2.1.334'}]} as unknown as Pick<AgentService,'configs'|'providers'|'tools'>;
 const profile=(id:string)=>({profileId:id,driverId:'claude-sdk' as const,name:id,revision:'controlled-profile-revision',available:[selected.profileId,noQualification.profileId].includes(id),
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
 // Controlled qualification for prior local fixture preparation only.
 // Never persist synthetic native qualification into the actual App store.
 const controlledQualificationOnlyDb=new Database(':memory:');runBundledMigrations(controlledQualificationOnlyDb);
 const controlledQualificationOnlyStore=new AgentStore(controlledQualificationOnlyDb);
 const profiles=new NativeProfileQualificationService({store:controlledQualificationOnlyStore,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in A028 fixture');}),probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources:new ResourceStore(db,root),hostContract:sha('controlled-test-build')});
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
 const launches=new BotLaunchService(works,teams,qualification.launch);
 const boundary:ManagedWorkBoundary={isManagedTask:id=>actors.isManagedTask(id),isWorkOwnedTask:id=>isPersistedWorkOwnedTask(db,id),
  claim:(id,turn)=>admissions.tryClaim(id,turn).granted,hasCurrentClaim:id=>admissions.hasCurrentClaim(id),
  canWakeRearmedOriginal:(id,t,d)=>!db.prepare('SELECT 1 FROM bot_group_conversations WHERE task_id=?').get(id)&&admissions.canWakeRearmedOriginal(id,t,d),
  readOnlyTask:id=>native.isPrivateTask(id),contextForLaunch:(id,exe,observation)=>runtime.contextForLaunch(id,exe,observation),
  conflictsWithIdentity:(id,identity)=>admissions.conflictsWithIdentity(id,identity),beforeNativeIssue:(id,turn,run,choice)=>{if(!runtime.verifyIssue(id,run))throw Error('original effective host-only scope not verified');return admissions.beforeNativeIssue(id,turn,run,choice);}};
 tasks.attachManagedWork(boundary);delegations.attachManagedWork(boundary);
 cleanups.push(async()=>{
  businessBusy.clear();await hostRuntime.close();await delegations.close();
  await runs.closeAll();await new Promise(r=>setTimeout(r,25));await profiles.close();
  expect(db.prepare('SELECT count(*) FROM bot_native_profile_probes').pluck().get()).toBe(0);
  controlledQualificationOnlyDb.close();db.close();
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
 return {root,projectDir,db,store,works,scope,author,teams,team,member,launches,launchInput,settleInput,profileState,profiles,runs,tasks,actors,plans,attempts,repo,quality,budget,admissions,privateWorkspaces,results,control,qualify,draft,confirm,task,doc,source,call,readAll,count,actualStarted,start,submit,finish,admission,accepted,native,runtime};
}
function capabilityMatches(cap:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[5],o:Parameters<NativeProfileQualificationService['verifyHostOnlyProjection']>[6]){
 return cap.driverId===o.target.driverId&&cap.version===o.target.version&&cap.configurationDigest===o.target.configurationDigest&&cap.executableDigest===o.target.executableDigest;
}

type F=ReturnType<typeof fixture>;
const box=process.env.WILLYOU_A025_I_EVIDENCE;
if(!box)throw Error('Expected private evidence directory');
function save(name:string,value:unknown){writeFileSync(join(box!,name),JSON.stringify(value,null,2)+'\n',{mode:0o600});}
function project(f:F){
 const path=realpathSync(f.projectDir),git=(...args:string[])=>execFileSync('/usr/bin/git',['--no-optional-locks','-c','core.hooksPath=/dev/null','-C',path,...args],{encoding:'utf8',timeout:3000,env:{PATH:'/usr/bin:/bin',HOME:f.root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'}}).trim();
 git('init','--initial-branch=main');git('config','user.name','Synthetic acceptance author');git('config','user.email','fixture@example.invalid');
 const contents='Synthetic exact project input 17.\n';writeFileSync(join(path,'source.txt'),contents,{mode:0o600});
 git('add','--','source.txt');git('commit','-m','Private synthetic exact project candidate');
 const snapshot=()=>({commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),blob:git('rev-parse','HEAD:source.txt'),status:git('status','--porcelain=v1'),digest:sha(readFileSync(join(path,'source.txt')))});
 return {path,snapshot,original:snapshot()};
}
function persisted(f:F){
 const tables=['agent_tasks','agent_delegations','agent_delegation_attempts','bot_work_runs','bot_execution_attempts','bot_artifacts','bot_team_execution_snapshots'] as const;
 return Object.fromEntries(tables.map(table=>[table,f.count(table)]));
}
const readScope={mode:'enforced-read-only' as const,policyRef:projectSnapshotReadPolicyId,workspace:'shared-directory' as const,paths:[{path:'source.txt',operation:'read' as const}]};
async function closedPlan(f:F,w:ReturnType<F['draft']>,document:PlanInput){
 const lead=await f.start(w),p=await f.submit(w,lead,document);
 expect(p.state,JSON.stringify(p.diagnostics)).toBe('validated');
 const originalTurn=await f.finish(lead);
 await wait(()=>expect(f.admission(w,lead,originalTurn.turnId)?.state).toBe('released'));
 return {lead,p,originalTurn};
}
it('A025 actual host launch fails closed after original profile revision drift and new qualified proof only accepts a newly linked preparation',{timeout:25000},async()=>{
 const f=fixture(),repo=project(f),qualification1=await f.qualify(),profile1=f.profiles.profileProof(selected)!;
 const w=f.draft({confirmed:true,title:'A025 exact project read before provider identity revision change'});
 const document=f.doc(w,[f.task(w,f.author,{access:readScope})]);
 const {lead,p,originalTurn}=await closedPlan(f,w,document);
 const input=f.launchInput(w,p),prepared=f.launches.prepareWork(input);
 expect(prepared.state).toBe('prepared');
 expect(prepared.checks.find(c=>c.key==='enforced-access')).toMatchObject({state:'verified',actual:expect.stringContaining(repo.original.commit)});
 const durableBefore=persisted(f);
 expect(durableBefore).toMatchObject({agent_tasks:1,agent_delegations:0,agent_delegation_attempts:0,bot_work_runs:0,bot_execution_attempts:0,bot_artifacts:0,bot_team_execution_snapshots:0});
 f.profileState.providerRevision=2;
 expect(f.profiles.profileProof(selected)).toBeNull();
 const invalid=f.profiles.status(selected);expect(invalid.state).toBe('unverified');
 const rejected=f.launches.acceptWork(f.settleInput(prepared,w));
 expect(rejected).toMatchObject({state:'rejected',run:null,receipt:{state:'rejected'}});
 expect(rejected.receipt?.reason).toBe('preflight-blocked');
 expect(rejected.checks.find(c=>c.key==='profile-and-model')).toMatchObject({state:'verified'});
 expect(rejected.settlementChecks?.find(c=>c.key==='profile-and-model')).toMatchObject({state:'blocked',actual:expect.stringContaining('尚未完成真实宿主专用资格验证')});
 expect(persisted(f)).toEqual(durableBefore);
 expect(f.works.getWork(f.scope(w)).run).toBeNull();
 expect(f.launches.acceptWork(f.settleInput(prepared,w))).toEqual(rejected);
 const qualification2=await f.qualify(),profile2=f.profiles.profileProof(selected)!;
 expect(qualification2.requestId).not.toBe(qualification1.requestId);
 expect(profile2.profileDigest).not.toBe(profile1.profileDigest);
 expect(f.launches.acceptWork(f.settleInput(prepared,w))).toEqual(rejected);
 const fresh=f.launches.prepareWork({...input,clientRequestId:randomUUID(),previousRejectedReceiptId:rejected.receipt!.id});
 expect(fresh.state).toBe('prepared');expect(fresh.prepareId).not.toBe(prepared.prepareId);
 expect(fresh.checks.find(c=>c.key==='enforced-access')).toMatchObject({state:'verified',actual:expect.stringContaining(repo.original.commit)});
 const accepted=f.launches.acceptWork(f.settleInput(fresh,w));expect(accepted.state).toBe('accepted');
 const after=persisted(f);
 expect(after).toEqual({...durableBefore,bot_work_runs:1,bot_team_execution_snapshots:1});
 const registered=f.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='private-document-launch-authority' AND authority='host'").pluck().get(accepted.run!.id);
 const grant=JSON.parse(String(registered)).grant;
 expect(grant.projectReads).toMatchObject({commit:repo.original.commit,files:[{nodeKey:'one',path:'source.txt',blob:repo.original.blob,digest:repo.original.digest}]});
 expect(grant.profiles.every((profile:{proof:{profileDigest:string}})=>profile.proof.profileDigest===profile2.profileDigest)).toBe(true);
 expect(repo.snapshot()).toEqual(repo.original);
 save('profile-revision-and-git-launch.json',{scope:'A025 actual product launch transaction with controlled private M14/Claude carrier and qualified probe observations',projectSnapshot:repo.original,
   originalLead:lead,originalTurn,originalPlan:{id:p.id,digest:p.digest},qualificationIds:[qualification1.requestId,qualification2.requestId],
   oldDigest:profile1.profileDigest,newDigest:profile2.profileDigest,providerIdentityRevisions:[1,2],invalid,
   prepared:{id:prepared.prepareId,checks:prepared.checks},rejected,countsBeforeAndAfterRejection:durableBefore,retainedOriginalRejectedReceipt:true,fresh:{id:fresh.prepareId,originalReject:rejected.receipt!.id},accepted,countsAfterFresh:after,grant,authorTreeUnchanged:true});
});

it.each(['software-author-validation','independent-software-gate'] as const)('A041 verified document carrier cannot schedule a real software operation in the same exact candidate: %s',{timeout:25000},async variant=>{
 const f=fixture(),repo=project(f);await f.qualify();
 const w=f.draft({confirmed:true,title:'A041 controlled exact project snapshot host carrier boundary'});
 let document=f.doc(w,[f.task(w,f.author,{access:readScope,validation:[{key:'check',criterionIds:['AC1'],expected:'Run the authored executable tests at the exact current source version'}]})]);
 if(variant==='independent-software-gate'){
  const reviewer=f.member('reviewer'),team=f.teams.getTeam({projectId:f.team.projectId,teamId:f.team.id}),ruleId=randomUUID();
  f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,
   rules:{ordinaryBugReview:{kind:'default-skip'},rules:[{id:ruleId,name:'Independent software actual test',enabled:true,when:[{kind:'artifact-type',value:'document'}],
     checks:[{key:'qa',kind:'test',memberId:reviewer.id,dimensions:['check'],independentOf:['author'],predecessorKeys:[]}]}]}});
  const target={node:{itemId:'one'},outputKey:'out'},qa=f.task(w,reviewer,{id:'qa',dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
   inputs:[{kind:'output',source:target,artifactType:'document',versionPolicy:'current'}],access:readScope,
   outputs:[{key:'report',artifactType:'independent-qa-report',template:{kind:'test-report',version:1},purpose:'test-evidence'}],
   validation:[{key:'report-check',criterionIds:[],expected:'Exact bounded plain result document',documentCheck:{kind:'section-text',outputKey:'report',section:'results',match:'equals',text:'Reports are not actual QA'}}]});
  document=f.doc(w,[f.task(w,f.author,{access:readScope}),qa],{checks:[{binding:{kind:'team-rule',ruleId,checkKey:'qa'},target,reviewer:{itemId:'qa'},dimensions:['check']}]});
 }
 const {lead,p,originalTurn}=await closedPlan(f,w,document);
 const before=persisted(f),input=f.launchInput(w,p),receipt=f.launches.prepareWork(input);
 expect(receipt.state).toBe('rejected');expect(receipt.run).toBeNull();
 expect(receipt.checks.find(c=>c.key==='goal-and-plan')?.state).toBe('verified');
 const why=variant==='software-author-validation'?/实际必要验证器未核/:/实际软件测试或非当前规则不能由文档核对代替/;
 expect(receipt.checks.find(c=>c.key==='enforced-access')).toMatchObject({state:'blocked',actual:expect.stringMatching(why)});
 expect(f.launches.acceptWork(f.settleInput(receipt,w))).toEqual(receipt);
 expect(persisted(f)).toEqual(before);
 expect(before).toMatchObject({agent_tasks:1,agent_delegations:0,agent_delegation_attempts:0,bot_work_runs:0,bot_execution_attempts:0,bot_artifacts:0,bot_team_execution_snapshots:0});
 expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='private-document-launch-authority'").pluck().get()).toBe(0);
 expect(repo.snapshot()).toEqual(repo.original);
 save(variant+'.json',{scope:'A041 production host preflight with controlled private M14/Claude carrier and exact Git fixture; refuses the unsupported software scope before acceptance',variant,
   exactLocalCandidate:repo.original,originalAuthorTreeUnchanged:true,originalLead:lead,originalTurn,plan:{id:p.id,digest:p.digest,validated:true},
   receipt,countsBeforeAndAfter:before,rejectedAtPreflightWithNoChildOrSoftwareIssuance:true});
});
