// M17-A028 controlled local integration regression. Actual production HostTools/M14/SQLite for one synthetic, non-Git document.
// A deliberately inert native-carrier fixture only; no App, real provider, real native launch, or persisted qualification.
// Portable extraction from the independently verified DEV100 E2 fixture; not a substitute for external/OS/E acceptance.
import {createHash,randomUUID} from 'node:crypto';
import {chmodSync,lstatSync,readFileSync,mkdirSync,mkdtempSync,realpathSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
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
import {CapabilityRegistryService} from '../capabilities/capability-registry';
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
 rootBase=realpathSync(mkdtempSync(join(tmpdir(),'willyou-missing-output-supplement-')));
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
 const templates=['lead','author','reviewer','consumer'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],skills:roleKey==='author'?[{kind:'catalog',capabilityId:methods.officialId('grilling')}]:[]}}));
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
 const launches=new BotLaunchService(works,teams,qualification.launch);launches.attachAcceptedListener(id=>hostRuntime.accepted(id));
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
 return {db,store,works,author,runs,root,projectDir,methods,launches,launchInput,settleInput,tasks,actors,plans,attempts,repo,quality,budget,admissions,privateWorkspaces,results,control,qualify,draft,confirm,task,doc,source,call,readAll,count,actualStarted,start,submit,finish,admission,accepted,native,runtime};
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


it('A005 tells the preparation lead to submit a candidate in the current turn after requirement confirmation',async()=>{
 const f=fixture();await f.qualify();
 const draft=f.draft({confirmed:false}),lead=await f.start(draft);
 const unconfirmed=metadata((await f.readAll(lead)).current);
 expect(unconfirmed).toMatchObject({confirmed:false,candidatePlanning:{tool:null}});
 expect(unconfirmed.candidatePlanning.instruction).toContain('请用户确认需求');

 const work=f.confirm(draft);
 const confirmed=metadata((await f.readAll(lead)).current);
 expect(confirmed).toMatchObject({confirmed:true,candidatePlanning:{tool:'wy_work_submit_plan',baseRevisionId:null,
  nodeReferences:{task:{itemId:'task-id'},ticket:{itemId:'group-id',ticketId:'ticket-id'}},
  delivery:{requiredOutputPurpose:'deliverable'},
 }});
 expect(confirmed.candidatePlanning.delivery.instruction).toContain('review-evidence');
 expect(confirmed.candidatePlanning.instruction).toMatch(/本轮.*无需.*重新确认.*预检和受理/);
 const plan=await f.call(lead,'wy_work_submit_plan',{workId:work.id,clientRequestId:randomUUID(),document:f.doc(work)});
 expect(plan).toMatchObject({state:'validated',requirementRevisionId:work.requirement.id});
 expect(f.count('bot_work_runs')).toBe(0);
 expect(f.count('bot_execution_attempts')).toBe(0);
},20000);

it('gives the preparation lead the required base after a rejected proposal',async()=>{
 const f=fixture();await f.qualify();
 const work=f.draft({confirmed:true}),lead=await f.start(work);
 const task=f.task(work);
 const rejected=await f.submit(work,lead,f.doc(work,[{...task,outputs:task.outputs.map(output=>({...output,purpose:'review-evidence'}))}]));
 expect(rejected.state).toBe('rejected');
 expect(rejected.diagnostics).toContainEqual({code:'delivery-purpose',path:'delivery.0',
  message:'最终交付只接受 purpose=deliverable 的成果。当前产出用途为 review-evidence，请按已确认范围修正交付引用。'});

 const correction=metadata((await f.readAll(lead)).current);
 expect(correction).toMatchObject({currentPlan:null,candidatePlanning:{tool:'wy_work_submit_plan',baseRevisionId:rejected.id}});
 expect(correction.candidatePlanning.instruction).toContain('即使原候选被拒绝');
 const revised=await f.call(lead,'wy_work_submit_plan',{workId:work.id,clientRequestId:randomUUID(),document:f.doc(work,[task],{
  baseRevisionId:correction.candidatePlanning.baseRevisionId,revisionReason:'Use only the agreed deliverable.',
 })});
 expect(revised).toMatchObject({state:'validated',baseRevisionId:rejected.id,diagnostics:[]});
 expect(f.count('bot_work_runs')).toBe(0);
 expect(f.count('bot_execution_attempts')).toBe(0);
},20000);

const plainRows=(f:F,sql:string,...args:any[])=>f.db.prepare(sql).all(...args);
const rowFor=(f:F,id:string)=>f.attempts.row(id);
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
async function readResultPart(f:F,lead:string,resultId:string,part:any){
 const chunks:Buffer[]=[];let next:number|null=0,count=0;while(next!==null){
  const page=await f.call(lead,'wy_work_result_part',{resultId,ref:part.ref,offset:next});
  expect(page.offset).toBe(next);expect(page.digest).toBe(part.digest);chunks.push(Buffer.from(page.base64,'base64'));next=page.nextOffset;count++;
 }
 const buf=Buffer.concat(chunks);expect(buf.length).toBe(part.bytes);expect(sha(buf)).toBe(part.digest);return {buf,count};
}
function safeReadAllCounts(f:F){
 return {nativeActive:f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get(),openUnknownTurns:f.db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get(),
  queuedUnknownAdmissions:f.db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')").pluck().get(),nonterminalWorkRuns:f.db.prepare('SELECT count(*) FROM bot_work_runs WHERE ended_at IS NULL').pluck().get(),
  pendingPrepared:f.db.prepare("SELECT count(*) FROM bot_launch_preparations WHERE state='prepared'").pluck().get(),queuedDelegations:f.db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get(),nativeProbe:f.count('bot_native_profile_probes'),providers:f.count('ai_providers'),secrets:f.count('app_secrets'),directoryQueue:f.count('agent_directory_queue')};
}
async function observeNotice(f:F,lead:string,key:string){
 await wait(()=>{const r=f.runs.runForTask(lead);expect(r?.turnId).toBeTruthy();expect(f.store.turn(r!.turnId!)?.client_input_id).toBe(key);expect(f.store.turn(r!.turnId!)?.status).toBe('started');});
 const source=f.source(lead);await f.readAll(lead);const list=await f.call(lead,'wy_work_result_list'),item=list.results.find((v:any)=>'result-'+v.proof.key.attemptId===key);
 expect(item).toBeTruthy();expect(item.state).toBe('consumed');
 const manifest=await f.call(lead,'wy_work_result_manifest',{resultId:item.id});expect(manifest.parts.length).toBeGreaterThan(0);
 const reads=[];for(const part of manifest.parts){const receipt=await readResultPart(f,lead,item.id,part);reads.push({ref:part.ref,digest:part.digest,bytes:receipt.buf.length,pages:receipt.count});}
 return {source,key,actualResult:item.proof.key,manifest:{resultId:manifest.resultId,parts:manifest.parts},reads};
}


// This is a new independent controlled I fixture, not a true native writer.
// The existing in-memory carrier merely supplies inert M14 event shapes.
// All NEW supplement authority, decisions, current context, lifecycle,
// budget/resource, artifact and evidence checks are unmocked candidate
// production. No external supplier, App, raw project command, real native
// qualification, Git effect or old business root is used.
function trustedControl(f:F){
 const handlers=new Map<string,(event:any,...args:any[])=>unknown>(),local={kind:'a028-green-trusted-local-user-I'},other={kind:'not-local-user'};
 const router=createBotControlController({works:f.works,budget:f.budget,admissions:f.admissions,control:f.control},e=>(e as unknown)===local);
 registerRPCRouter({botControls:router},{handle:(key:string,fn:any)=>handlers.set(key,fn)} as never);
 return (input:any,allowed=true)=>handlers.get('botControls.decide')!(allowed?local:other,input) as ReturnType<typeof f.control.decide>;
}
const countBusiness=(f:F,runId:string,child:string)=>({
 attempts:f.attempts.listInternal(runId).length,
 handoffs:f.count('bot_handoffs'),
 actualTasks:f.count('agent_tasks'),allRuns:f.count('capability_runs'),allTurns:f.count('agent_turns'),
 actualDelegations:f.count('agent_delegations'),actualAgentAttempts:f.count('agent_delegation_attempts'),
 childRuns:Number(f.db.prepare('SELECT count(*) FROM capability_runs WHERE task_id=?').pluck().get(child)),
 childTurns:Number(f.db.prepare('SELECT count(*) FROM agent_turns WHERE task_id=?').pluck().get(child)),
 artifactVersions:f.count('bot_artifact_versions'),qualityReceipts:f.count('bot_review_receipts'),
 budgetOps:f.count('bot_budget_operations'),admissions:f.count('bot_admissions'),
 dispatchIntents:Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent'").pluck().get(runId)),
 actualIssueEvents:Number(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='native-turn-issue-authorized'").pluck().get(runId)),
});
const controls=(f:F,runId:string)=>plainRows(f,'SELECT id,request_key,action,input_json,receipt_json FROM bot_work_decisions WHERE work_run_id=? ORDER BY rowid',runId);
const events=(f:F,runId:string,kind:string)=>plainRows(f,'SELECT id,authority,causation_id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind=? ORDER BY seq',runId,kind);
const json=(v:unknown)=>JSON.parse(JSON.stringify(v));
async function finishAndClose(f:F,w:ReturnType<F['draft']>,taskId:string,text:string){
 const ended=await f.finish(taskId,text);
 await wait(()=>expect(f.admission(w,taskId,ended.turnId)?.state).toBe('released'));
 const idle=f.runs.runForTask(taskId);
 if(idle){expect(idle.turnId).toBeNull();await f.runs.close(idle.runId);}
 await wait(()=>expect(f.db.prepare("SELECT count(*) FROM capability_runs WHERE task_id=? AND ended_at IS NULL").pluck().get(taskId)).toBe(0));
 return ended;
}
async function readExactLeadState(f:F,taskId:string,oldAttemptId:string){
 const delivered=await f.readAll(taskId);
 const ref=delivered.current.inputs.find((x:any)=>x.ref==='current-runtime-state');
 const bytes=delivered.bodies['current-runtime-state'];
 expect(ref).toBeTruthy();expect(bytes).toBeTruthy();expect(sha(bytes)).toBe(ref.digest);
 const parsed=JSON.parse(bytes.toString('utf8')),prior=parsed.attempts.find((x:any)=>x.id===oldAttemptId);
 expect(prior).toBeTruthy();
 return {digest:ref.digest,prior,read:delivered};
}
function childBudget(f:F,w:ReturnType<F['draft']>,childId:string){
 return f.budget.summary(w.id).operations.filter(o=>o.input.taskId===childId);
}

const capture=(file:string)=>({path:file,inode:lstatSync(file).ino,mode:lstatSync(file).mode&0o777,digest:sha(readFileSync(file))});
const activity=(f:F)=>Object.fromEntries([
 'bot_work_runs','bot_team_execution_snapshots','bot_plan_nodes','bot_execution_attempts','bot_handoffs',
 'bot_admissions','bot_budget_operations','agent_tasks','agent_turns','capability_runs','agent_delegations','agent_workspaces',
].map(t=>[t,f.count(t)]));
const receiptCount=(f:F,kind:string)=>Number(f.db.prepare('SELECT count(*) FROM bot_work_events WHERE kind=?').pluck().get(kind));

it('A071 exact registered official package gates prepared accept and actual dispatch in presence of old cache and two scope collisions',async()=>{
 const f=fixture(),report:Record<string,any>={stages:[]};
 try{
   const id=f.methods.officialId('grilling'),original=f.methods.status(id)!;
   const pack=f.methods.read(id,original.packageDigest,false),body=new Map(pack.files.map(m=>[m.name,m.bytes]));
   const registryHead=()=>f.db.prepare("SELECT id,source_scope,source_path,version,present,validity FROM capability_registry WHERE id=?").get(id);
   const originalHead=registryHead();
   expect(originalHead).toMatchObject({id,source_scope:'bot-method',source_path:join(pack.root,'SKILL.md'),version:original.version,present:1,validity:'valid'});
   const originalFiles=pack.files.map(m=>capture(join(pack.root,m.name)));
   expect(Object.fromEntries(originalFiles.map((v,i)=>[pack.files[i].name,v.digest]))).toEqual(original.files);
   const fakeHome=join(f.root,'ordinary-home');
   const locations={user:join(fakeHome,'.agents','skills','grilling','SKILL.md'),project:join(f.projectDir,'.agents','skills','grilling','SKILL.md')};
   for(const [kind,p] of Object.entries(locations)){
      mkdirSync(dirname(p),{recursive:true});
      writeFileSync(p,'---\nname: grilling\ndescription: Synthetic independent '+kind+' method\n---\nInert '+kind+' only.\n');
   }
   const registry=new CapabilityRegistryService(drizzle(f.db,{schema}),
     ()=>[{runner:'codex',home:fakeHome,stateRoot:join(fakeHome,'.codex'),cwd:f.projectDir,path:''}],Date.now,{botMethod:id=>f.methods.status(id)});
   const listed=registry.scan().items.filter(m=>m.name==='grilling');
   const user=listed.find(m=>m.sourceScope==='user')!,project=listed.find(m=>m.sourceScope==='project')!;
   expect(listed.filter(m=>['user','project','bot-method'].includes(m.sourceScope))).toHaveLength(3);
   expect(new Set([id,user.id,project.id]).size).toBe(3);
   expect(user.sourcePath).toBe(locations.user);expect(project.sourcePath).toBe(locations.project);
   expect(project.projectRoot).toBe(f.projectDir);
   const collateralPaths=[locations.user,locations.project];
   // Controlled older package with complete valid tree and distinct Notice,
   // held at the same actual immutable-version cache namespace, alongside
   // the current package. No provenance claim about a released old version.
   const old=new Map(body),notice=JSON.parse(body.get('NOTICE.json')!.toString());
   old.set('NOTICE.json',Buffer.from(JSON.stringify({...notice,version:'0.9.0'})));
   old.set('CHECKS.md',Buffer.from('Synthetic earlier version checklist with different conclusions.\n'));
   const oldDigest=botCanonicalDigest(Object.fromEntries([...old].map(([k,b])=>[k,sha(b)])));
   expect(oldDigest).not.toBe(pack.packageDigest);
   const oldRoot=join(dirname(pack.root),oldDigest);
   mkdirSync(oldRoot,{mode:0o700});
   for(const [name,b] of old)writeFileSync(join(oldRoot,name),b,{mode:0o400});
   expect(f.methods.read(id,oldDigest,true)).toMatchObject({id,packageDigest:oldDigest,version:'0.9.0',root:oldRoot});
   expect(()=>f.methods.read(id,oldDigest,false)).toThrow('当前 Registry 完整包版本不符');
   collateralPaths.push(...[...old.keys()].map(n=>join(oldRoot,n)));
   const untouched=collateralPaths.map(capture);
   report.registry={official:{id,original,root:pack.root,head:originalHead,files:originalFiles},
     user:{id:user.id,path:user.sourcePath},project:{id:project.id,path:project.sourcePath,root:project.projectRoot},oldCache:{digest:oldDigest,root:oldRoot,version:'0.9.0',files:untouched.slice(2)}};

   await f.qualify();
   const draft=f.draft({title:'A071 selected genuinely installed official complete method'}),
     lead=await f.start(draft),w=f.confirm(draft);
   const selectedMethod={capabilityId:id,packageDigest:pack.packageDigest,reason:'Required by this private document method contract'};
   const plan=await f.submit(w,lead,f.doc(w,[f.task(w,f.author,{methods:[selectedMethod]})]));
   expect(plan.state).toBe('validated');
   expect(plan.document?.entries[0]).toMatchObject({methods:[selectedMethod]});
   const originalTurn=await f.finish(lead);
   await wait(()=>expect(f.admission(w,lead,originalTurn.turnId)?.state).toBe('released'));
   const initial=f.launchInput(w,plan),before=activity(f);
   expect(before.bot_work_runs).toBe(0);
   const currentCheck=(checks:any[]|null)=>checks?.find(c=>c.key==='required-methods');
   const prep0=f.launches.prepareWork(initial);
   expect(prep0.state).toBe('prepared');
   expect(currentCheck(prep0.checks)?.state).toBe('verified');
   const checks=join(pack.root,'CHECKS.md');
   chmodSync(checks,0o600);writeFileSync(checks,old.get('CHECKS.md')!);chmodSync(checks,0o400);
   const drift=f.launches.acceptWork(f.settleInput(prep0,w));
   expect(drift.state).toBe('rejected');expect(drift.run).toBeNull();
   expect(drift.settlementChecks?.some(c=>c.state==='blocked')).toBe(true);
   expect(f.methods.status(id)).toMatchObject({available:false,reason:expect.stringContaining('完整包摘要不符')});
   expect(activity(f)).toEqual(before);
   expect(registryHead()).toEqual(originalHead);
   expect(collateralPaths.map(capture)).toEqual(untouched);
   report.stages.push({key:'accepted-original-mismatch-with-valid-old-cache',prep0,drift,counts:activity(f),changed:capture(checks)});
   chmodSync(checks,0o600);writeFileSync(checks,body.get('CHECKS.md')!);chmodSync(checks,0o400);
   expect(f.launches.acceptWork(f.settleInput(prep0,w))).toEqual(drift);
   expect(()=>f.launches.prepareWork({...initial,clientRequestId:randomUUID()})).toThrow('原准备的终结拒绝收据');
   const prep1=f.launches.prepareWork({...initial,clientRequestId:randomUUID(),previousRejectedReceiptId:drift.receipt!.id});
   expect(prep1.state).toBe('prepared');
   const missingName=body.has('LICENSE')?'LICENSE':'NOTICE.json',missingPath=join(pack.root,missingName);
   rmSync(missingPath);
   const missing=f.launches.acceptWork(f.settleInput(prep1,w));
   expect(missing.state).toBe('rejected');expect(missing.run).toBeNull();
   expect(f.methods.status(id)?.available).toBe(false);
   expect(activity(f)).toEqual(before);
   expect(receiptCount(f,'launch-accepted')).toBe(0);
   expect(collateralPaths.map(capture)).toEqual(untouched);
   report.stages.push({key:'accept-missing-official-sidecar',missingName,prep1,missing,counts:activity(f)});
   writeFileSync(missingPath,body.get(missingName)!,{flag:'wx',mode:0o400});
   expect(f.methods.status(id)).toEqual(original);
   const prep2=f.launches.prepareWork({...initial,clientRequestId:randomUUID(),previousRejectedReceiptId:missing.receipt!.id});
   expect(prep2.state).toBe('prepared');expect(currentCheck(prep2.checks)?.state).toBe('verified');
   const accepted=f.launches.acceptWork(f.settleInput(prep2,w));
   expect(accepted.state).toBe('accepted');expect(accepted.plan).toEqual(initial.plan);
   const replay=f.launches.acceptWork(f.settleInput(prep2,w));
   expect(replay).toMatchObject({state:'accepted',receipt:accepted.receipt,plan:accepted.plan,run:{id:accepted.run!.id,snapshotId:accepted.run!.snapshotId}});
   expect(receiptCount(f,'launch-accepted')).toBe(1);
   const runId=accepted.run!.id;
   const snapshot=f.actors.snapshot(runId,w.id);
   expect(snapshot.plan).toEqual(initial.plan);
   await f.actualStarted(lead);
   const preparation=reserveInput(f,runId,'one');
   await f.readAll(lead);
   const attempt=await f.call(lead,'wy_work_prepare_attempt',preparation);
   await f.readAll(lead);
   const priorDispatch=activity(f),issueBefore=receiptCount(f,'native-dispatch-intent');
   chmodSync(checks,0o600);writeFileSync(checks,old.get('CHECKS.md')!);chmodSync(checks,0o400);
   expect(f.methods.status(id)).toMatchObject({available:false,reason:expect.stringContaining('完整包摘要不符')});
   const lostScope=f.runtime.identity(f.source(lead));
   expect(f.runtime.capability(lostScope)).toBeNull();
   const failedDispatch=await f.call(lead,'wy_work_dispatch',{attemptId:attempt.id}).then(()=>'',e=>String(e.message));
   // The current production gate fails closed, but the outward error
   // surfaces raw Zod null-shape validation before domain-specific text.
   expect(failedDispatch).toContain('Invalid input: expected object, received null');
   expect(activity(f)).toEqual(priorDispatch);
   expect(receiptCount(f,'native-dispatch-intent')).toBe(issueBefore);
   expect(f.attempts.row(attempt.id).agent_task_id).toBeNull();
   report.stages.push({key:'same-accepted-run-dispatch-fails-closed',runId,attemptId:attempt.id,error:failedDispatch,counts:activity(f),nativeDispatchIntents:issueBefore});
   chmodSync(checks,0o600);writeFileSync(checks,body.get('CHECKS.md')!);chmodSync(checks,0o400);
   await f.readAll(lead);
   const d=await f.call(lead,'wy_work_dispatch',{attemptId:attempt.id});
   expect(d.childTaskId).toBeTruthy();await f.actualStarted(d.childTaskId);
   const read=await f.readAll(d.childTaskId),m=metadata(read.current).methods;
   expect(m).toHaveLength(1);expect(m[0]).toMatchObject({id,key:'grilling',version:original.version,packageDigest:pack.packageDigest,delivery:'scoped-host-input'});
   expect(read.bodies[m[0].files.find((file:any)=>file.path==='CHECKS.md').ref]).toEqual(body.get('CHECKS.md'));
   const deniedRefs:Record<string,string>={};
   for(const candidate of [`method:${id}:${oldDigest}:CHECKS.md`,`method:${user.id}:${pack.packageDigest}:SKILL.md`,`method:${project.id}:${pack.packageDigest}:SKILL.md`]){
     const denial=await f.call(d.childTaskId,'wy_work_input',{ref:candidate,offset:0}).then(()=>'',e=>String(e.message));
     expect(denial).toBe('该资料不属于当前合同获准输入');
     deniedRefs[candidate]=denial;
   }
   expect(registryHead()).toEqual(originalHead);
   expect(collateralPaths.map(capture)).toEqual(untouched);
   expect(pack.files.map(v=>sha(readFileSync(join(pack.root,v.name))))).toEqual(pack.files.map(v=>v.sha256));
   const selectedChecks=m[0].files.find((file:any)=>file.path==='CHECKS.md').ref;
   const reading=await f.call(d.childTaskId,'wy_work_context');
   const document={attemptId:attempt.id,clientRequestId:'a071-original-author-artifact-after-method',
     outputKey:'out',sections:{goal:'Use only exact frozen package inputs',result:'Count: 17',evidence:'Scoped method checklist read by isolated fixture',limits:'Inert controlled host input integration'},gitCandidate:null};
   const originally=f.count('bot_artifact_versions');
   const readInput=async (ref:string)=>{
     let offset:number|null=0;const chunks:Buffer[]=[];
     while(offset!==null){const page=await f.call(d.childTaskId,'wy_work_input',{ref,offset});chunks.push(Buffer.from(page.base64,'base64'));offset=page.nextOffset;}
     return Buffer.concat(chunks);
   };
   for(const o of reading.inputs){if(o.required!==false&&o.ref!==selectedChecks)await readInput(o.ref);}
   const omission=await f.call(d.childTaskId,'wy_work_submit_artifact',document).then(()=>'',e=>String(e.message));
   expect(omission).toContain('尚未实际读取本次必要的输入版本：'+selectedChecks);
   expect(f.count('bot_artifact_versions')).toBe(originally);
   expect(await readInput(selectedChecks)).toEqual(body.get('CHECKS.md'));
   const artifact=await f.call(d.childTaskId,'wy_work_submit_artifact',document);
   expect(f.count('bot_artifact_versions')).toBe(originally+1);
   const cwd=f.store.task(d.childTaskId)?.cwd;
   expect(cwd?.startsWith(join(f.root,'bot-private-attempts'))).toBe(true);
   expect(cwd).not.toBe(f.projectDir);
   const physicalCwd=lstatSync(cwd!);
   expect(physicalCwd.isDirectory()).toBe(true);
   report.stages.push({key:'restored-only-exact-frozen-version-dispatch',prep2,accepted,attempt:d,actualOwner:f.source(d.childTaskId),cwd,cwdInode:physicalCwd.ino,
      methods:m,deniedRefs,missingRequiredRead:{omission,selectedChecks},artifact:artifact.ref,registeredFiles:original.files,unchangedUnselectedScopes:untouched,activity:activity(f)});
   await f.finish(d.childTaskId);
 }catch(error){report.error=error instanceof Error?error.stack:String(error);throw error;}
 finally{writeFileSync(process.env.A071_OUT!,JSON.stringify(report,null,2)+'\n');}
},60000);
