// M17-A028 controlled local integration regression. Actual production HostTools/M14/SQLite for one synthetic, non-Git document.
// A deliberately inert native-carrier fixture only; no App, real provider, real native launch, or persisted qualification.
// Portable extraction from the independently verified DEV100 E2 fixture; not a substitute for external/OS/E acceptance.
import {createHash,randomUUID} from 'node:crypto';
import {chmodSync,mkdirSync,mkdtempSync,realpathSync,writeFileSync,rmSync,existsSync,lstatSync,readFileSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import type {RunIntegrationContext} from '../agent/run-integration';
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
import {OfficialBotMethods as ControlledCatalogUpgrade} from './official-methods-fixture-release.private';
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
 constructor(private readonly markProcess:(pid:number,live:boolean)=>void){}
 options?:DriverOpenOptions;nativeId='';pid=++nextSyntheticPid;turns:TurnInput[]=[];exited=false;interrupts=0;
 async open(options:DriverOpenOptions){
  this.options=options;
  if(!options.managedContext)throw Error('fixture refuses ungoverned execution');
  this.nativeId=options.resumeNativeId??'synthetic-session:'+randomUUID();
  this.markProcess(this.pid,true);this.events.emit({type:'process',pid:this.pid});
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
 exit(){if(!this.exited){this.exited=true;this.markProcess(this.pid,false);this.events.emit({type:'exit',code:0,signal:null});}}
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
 const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')});
 let installedMethods=new OfficialBotMethods(db,root);installedMethods.install();
 const methods=new Proxy(installedMethods,{get(_target,key){
  const value=Reflect.get(installedMethods,key);
  return typeof value==='function'?value.bind(installedMethods):value;
 }});
 function publishControlledCatalogUpgrade(){
  const newMethods=new ControlledCatalogUpgrade(db,root);
  const result=newMethods.install();
  installedMethods=newMethods as unknown as OfficialBotMethods;
  return result;
 }
 const works=new BotWorkService(db,join(root,'bot-work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}); // controlled test clock: sandbox uv_uptime EPERM
 const configurations=new BotConfigurationService(db,join(root,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(configurations,now,undefined,works.clock);
 const official=installOfficialBotDistribution(configurations,teams,methods);expect(official.templateIds).toHaveLength(6);
 const configuration:BotConfigInput={name:'Synthetic document member',description:'Controlled local fixture only',avatar:{kind:'initials',color:'#cccccc'},
  workTypeIds:[],roleKeys:['lead'],model:selected,skills:[],soul:'Only exact current materials',scope:'Only host-only private documents',sop:'Check evidence; never use raw project tools'};
 const methodKeys=['code-review','principle-prove-it-works','diagnosing-bugs'] as const;
 const knownMethods=methodKeys.map(key=>{const id=methods.officialId(key),present=methods.status(id)!;return {id,packageDigest:present.packageDigest,key};});
 const selection=knownMethods.slice(0,2).map((value,index)=>({capabilityId:value.id,packageDigest:value.packageDigest,reason:index===0?'Primary approved code review':'Auxiliary approved proof method'}));
 const templates=['lead','author','reviewer','consumer'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],skills:roleKey==='author'?knownMethods.map(({id:capabilityId})=>({kind:'catalog' as const,capabilityId})):[]}}));
 const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const team=teams.createTeam({projectId:'project',name:'Synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const otherTeam=teams.createTeam({projectId:'other',name:'Other isolated team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const member=(role:string)=>team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
 const author=member('author');
 const births=new Map([[process.pid,'fixture-process-'+process.pid]]),carriers:ControlledClaude[]=[];
 const controlledBirths=new Map<number,string>();
 const processes={read:(pid:number)=>births.has(pid)?{pid,startedAt:births.get(pid)!}:null,
  state:(i:{pid:number;startedAt:string})=>births.get(i.pid)===i.startedAt?'running' as const:'stopped' as const,
  ownedGroup:(i:{pid:number;startedAt:string})=>controlledBirths.get(i.pid)!==i.startedAt?null:
   births.has(i.pid)?{state:'running' as const,processes:[i]}:{state:'stopped' as const,processes:[]}};
 const markProcess=(pid:number,live:boolean)=>{
  if(live){const birth='fixture-process-'+pid;births.set(pid,birth);controlledBirths.set(pid,birth);}
  else births.delete(pid);
 };
 const driver:AgentDriver={id:'claude-sdk',command:'fixture-never-executed',create:()=>{const carrier=new ControlledClaude(markProcess);carriers.push(carrier);return carrier;}};
 const epoch='A028-controlled-private-host:'+process.pid+':'+randomUUID();
 const runs=new AgentRunService({store,drivers:new Map([['claude-sdk',driver]]),
  processes,host:{instanceId:epoch,pid:process.pid,startedAt:births.get(process.pid)!}});
 const profileState={providerRevision:1};
 const agents={configs:()=>[selected,noQualification].map(m=>({id:m.profileId,kind:'claude',source:'provider',providerId:'fixture-provider',toolId:'fixture-tool',available:true,loggedOut:false,models:[m.model],defaultModel:m.model})),
  providers:()=>[{id:'fixture-provider',name:'Synthetic provider only',identityRevision:profileState.providerRevision,endpoints:{anthropic:'http://127.0.0.1:1'},models:[{id:selected.model,name:selected.model,availability:{claude:'available'},claude:{reasoningLevels:['high']}}]}],
  tools:()=>[{id:'fixture-tool',kind:'claude',installed:true,executable:syntheticBinary,version:'2.1.334'}]} as unknown as Pick<AgentService,'configs'|'providers'|'tools'>;
 const profile=(id:string)=>({profileId:id,driverId:'claude-sdk' as const,name:id,revision:'controlled-profile-revision',available:[selected.profileId,noQualification.profileId].includes(id),
   trustedRead:true,models:[selected.model]});
 const sourceBase={driverId:'claude-sdk' as const,profileId:selected.profileId,model:selected.model,managedEffort:selected.effort,
  tier:'ask' as const,readOnly:true,executable:{path:syntheticBinary,version:'2.1.334'},stateRoot:state,compatibility:{source:'provider',extensions:false,governedWorkIsolation:1},
  env:{HOME:state},settingSources:[] as ('local'|'project'|'user')[],extraArgs:[] as string[]};
 const resources=new ResourceStore(db,root);
 const projections:{runId:string;taskId:string;bindingId:string;generation:number;expectedResume?:string;bootstrap?:string;descriptorDigest?:string;inode?:string;removed?:boolean;omitted?:boolean}[]=[];
 const projectionFolder=join(root,'controlled-native-projections');
 mkdirSync(projectionFolder,{mode:0o700});
 const projectionMatches=(mark:typeof projections[number])=>{
  if(!mark.bootstrap||!mark.descriptorDigest||mark.removed||!existsSync(mark.bootstrap))return false;
  const st=lstatSync(mark.bootstrap,{bigint:true});
  return st.isFile()&&!st.isSymbolicLink()&&st.mode===0o100600n&&String(st.ino)===mark.inode&&realpathSync(mark.bootstrap)===mark.bootstrap&&sha(readFileSync(mark.bootstrap))===mark.descriptorDigest;
 };
 async function integrate(taskId:string,c:RunIntegrationContext,omit=false){
  const known={runId:c.runId,taskId,bindingId:c.bindingId,generation:c.generation,expectedResume:c.nativeId};
  if(omit){projections.push({...known,omitted:true});return {};}
  const dir=mkdtempSync(join(projectionFolder,'issued-')),bootstrap=join(dir,'carrier.json');
  const bytes=JSON.stringify(known);
  writeFileSync(bootstrap,bytes,{mode:0o600,flag:'wx'});
  const mark={...known,bootstrap,descriptorDigest:sha(bytes),inode:String(lstatSync(bootstrap,{bigint:true}).ino),removed:false};
  projections.push(mark);
  const close=async()=>{rmSync(dir,{recursive:true,force:true});mark.removed=true;};
  return {mcpServers:{'controlled-host-only':{command:syntheticBinary,args:[bootstrap]}},exited:close,cancelBeforeFork:close,
    assertCurrent:()=>{if(c.startupCancelled()||!projectionMatches(mark))throw Error('当前受控试件私有投影已经释放或身份错误');}};
 }
 const beforeLaunch=new Map<string,{arrived():void;release:Promise<void>}>();
 function holdBeforeLaunch(taskId:string){
  let arrived!:()=>void,release!:()=>void;
  const reached=new Promise<void>(resolve=>{arrived=resolve;});
  const pending=new Promise<void>(resolve=>{release=resolve;});
  beforeLaunch.set(taskId,{arrived,release:pending});
  return {reached,release};
 }
 const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'claude-sdk',resolveLaunch:async input=>{
  const hold=beforeLaunch.get(input.taskId);
  if(hold){beforeLaunch.delete(input.taskId);hold.arrived();await hold.release;}
  return {...sourceBase,profileId:input.profileId,model:selected.model,integrate:(c:RunIntegrationContext)=>integrate(input.taskId,c)};
 }});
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
 const profiles=new NativeProfileQualificationService({store,runs,agents,resolve:vi.fn(async()=>{throw Error('NEVER invoke a supplier in A073 fixture');}),probeRoot:join(root,'bot-native-probes'),groupRoot:join(root,'bot-group-conversations'),resources,hostContract:sha('a073-controlled-test-build')});
 // Only the final native/broker binding is a controlled physical projection.
 // All other profile, actor, Work, Run/turn identity, archive, method reads,
 // sealed output and dispatch/rework checks stay in the actual production path.
 vi.spyOn(profiles,'verifyHostOnlyProjection').mockImplementation((target,project,owns,tools,spec,cap,observed,options)=>{
   const mark=projections.find(r=>r.runId===observed.runId);
   const row=store.run(observed.runId),task=row&&store.task(row.task_id);
   if(!mark||!row||!task||!projectionMatches(mark))return false;
   const servers=options.mcpServers??{},tool=servers['controlled-host-only'];
   return mark.taskId===task.id&&mark.bindingId===observed.bindingId&&mark.generation===observed.generation&&owns(task.id)&&
      row.binding_id===mark.bindingId&&row.generation===mark.generation&&task.project_id===project&&
      Object.keys(servers).length===1&&tool?.command===syntheticBinary&&tool?.args.length===1&&tool.args[0]===mark.bootstrap&&
      options.requiredMcpServers?.length===1&&options.requiredMcpServers[0]==='controlled-host-only'&&
      options.cwd===target.root&&observed.target.cwd.path===target.root&&observed.target.cwd.device===target.device&&observed.target.cwd.inode===target.inode&&
      options.tier==='ask'&&options.readOnly===true&&options.model===target.model.model&&options.managedEffort===target.model.effort&&
      options.settingSources?.length===0&&options.managedContext?.payloadDigest===spec.payloadDigest&&
      !options.browserMcp&&!options.hostBusinessCli&&!options.projectContextMcp&&!options.skillRoots?.length&&!options.nativeProjectSkillRoots?.length&&
      Array.isArray(options.managedMcpTools)&&botCanonicalDigest(options.managedMcpTools)===botCanonicalDigest(tools)&&
      cap.driverId===observed.target.driverId&&cap.version===observed.target.version&&
      cap.configurationDigest===observed.target.configurationDigest&&cap.executableDigest===observed.target.executableDigest;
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
 store.subscribe(e=>{if(e.type==='run.ended'){const runId=(e.payload as {runId?:string}).runId;if(runId)runtime.context.forgetRun(runId);}});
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
  expect(projections.filter(p=>p.bootstrap).every(p=>p.removed&&!existsSync(p.bootstrap!))).toBe(true);
  expect([...births.keys()]).toEqual([process.pid]);
  expect(db.prepare('SELECT count(*) FROM ai_providers').pluck().get()).toBe(0);
  expect(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);db.close();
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
  methods:member.id===author.id?selection:[],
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
 async function preflightRestoreWithoutProjection(taskId:string){
  const base={...sourceBase,taskId,cwd:store.task(taskId)!.cwd,integrate:(c:RunIntegrationContext)=>integrate(taskId,c,true)};
  return runs.open({...base,managedContext:runtime.contextForLaunch(taskId,sourceBase.executable,observeManagedNativeLaunch(base))});
 }
 function attemptWithOnlyPriorProjection(taskId:string,previousRun:string){
  const run=runs.runForTask(taskId),owner=actors.hostBindingForTask(taskId);
  const older=carriers.find(c=>c.options?.mcpServers?.['controlled-host-only']?.args[0]===projections.find(m=>m.runId===previousRun)?.bootstrap);
  if(!run?.managedEffectiveLaunch||!run.managedContext||!owner||!older?.options)throw Error('controlled comparison requires actual prior/current rows');
  const current=carriers.find(c=>c.options?.mcpServers?.['controlled-host-only']?.args[0]===projections.find(m=>m.runId===run.runId)?.bootstrap);
  if(!current?.options)throw Error('current controlled native descriptor absent');
  const call=(options:DriverOpenOptions)=>profiles.verifyHostOnlyProjection({model:selected,root:current.options!.cwd,
   device:run.managedEffectiveLaunch!.target.cwd.device,inode:run.managedEffectiveLaunch!.target.cwd.inode},owner.scope.project_id,
   id=>id===taskId,current.options!.managedMcpTools!,run.managedContext!.spec,run.managedContext!.capability,run.managedEffectiveLaunch!,options);
  return {actual:call(current.options),without:call({...current.options,mcpServers:undefined}),
          old:call({...current.options,mcpServers:older.options.mcpServers})};
 }
 return {root,db,store,works,author,runs,tasks,carriers,projections,methods,publishControlledCatalogUpgrade,knownMethods,selection,attemptWithOnlyPriorProjection,projectDir,preflightRestoreWithoutProjection,actors,plans,attempts,repo,quality,budget,admissions,privateWorkspaces,results,control,holdBeforeLaunch,qualify,draft,confirm,task,doc,source,call,readAll,count,actualStarted,start,submit,finish,admission,accepted,native,runtime};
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


async function collectOriginalInputs(f:F,taskId:string,current:any,skip?:string){
 const returned=[];
 for(const input of current.inputs){
  if(input.ref===skip||input.required===false)continue;
  const pages=[];let offset:number|null=0;const chunks:Buffer[]=[];
  while(offset!==null){const page=await f.call(taskId,'wy_work_input',{ref:input.ref,offset});chunks.push(Buffer.from(page.base64,'base64'));pages.push({offset,receiptId:page.receiptId,contextReceiptId:page.contextReceiptId,mode:page.mode});offset=page.nextOffset;}
  const bytes=Buffer.concat(chunks);expect(sha(bytes)).toBe(input.digest);
  returned.push({ref:input.ref,digest:input.digest,bytes:bytes.length,receiptId:pages.at(-1)!.receiptId,pages});
 }
 return returned;
}
const a073Evidence=process.env.A073_DUAL_OUT!;
const noNewEffects=(f:F,child:string)=>({
  versions:f.count('bot_artifact_versions'),
  evidence:f.count('bot_operation_evidence'),
  attempts:f.count('bot_execution_attempts'),
  tasks:f.count('agent_tasks'),
  turns:f.count('agent_turns'),
  beforeEffect:effectCount(f,child,'submit-artifact'),
});
it('A070/A073 original rework reopens the same task and native session with exact mandatory files of two approved methods',async()=>{
 const f=fixture(),facts:Record<string,any>={stage:'create private actual Work',runnerPid:process.pid,
   scope:'Actual Work, AgentRunService, SQLite, HostTools, current qualification and operation gates. Controlled physical projection, inert native process/event carrier and probe. No broker, external provider, permission escalation or App.'};
 try{
  await f.qualify();
  const draft=f.draft({title:'A070/A073 production double method author reopens approved task'}),
   lead=await f.start(draft),w=f.confirm(draft);
  const task=f.task(w,f.author,{failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'}});
  const plan=await f.submit(w,lead,f.doc(w,[task]));
  expect(plan.state,JSON.stringify(plan.diagnostics)).toBe('validated');
  const currentPlan=plan.document!.entries[0];
  expect(currentPlan).toMatchObject({methods:f.selection});
  const accepted=await f.accepted(w,lead,plan),runId=accepted.runId;
  expect(accepted.prepared.checks.find(c=>c.key==='required-methods')?.state).toBe('verified');
  await f.actualStarted(lead);
  const original=await childFor(f,lead,runId),child=original.childId,oldSource=original.source,oldIdentity=f.runtime.identity(oldSource);
  const oldProjection=f.projections.find(x=>x.runId===oldSource.runId)!;
  expect(oldProjection.bootstrap).toBeTruthy();expect(existsSync(oldProjection.bootstrap!)).toBe(true);
  const packages=f.knownMethods.map(k=>f.methods.read(k.id,k.packageDigest,true));
  const [a,b,excluded]=packages;
  const fileRef=(p:typeof a,n:string)=>`method:${p.id}:${p.packageDigest}:${n}`;
  const required=packages.slice(0,2).flatMap(p=>p.files.filter(file=>['SKILL.md','CHECKS.md'].includes(file.name)).map(file=>({ref:fileRef(p,file.name),digest:sha(file.bytes),bytes:file.bytes.length,method:p.key})));
  expect(required).toHaveLength(4);
  const omitted=fileRef(b,'CHECKS.md'),shadow=join(f.projectDir,'.agents','skills',b.key,'SKILL.md');
  mkdirSync(dirname(shadow),{recursive:true});
  writeFileSync(shadow,Buffer.from('Inert non-authoritative same-name third party shadow bytes.'));
  const originalShadow=sha(readFileSync(shadow));
  const denyExcluded=async()=>{
    const message=await f.call(child,'wy_work_input',{ref:fileRef(excluded,'SKILL.md'),offset:0}).then(()=>'',e=>String(e.message));
    expect(message).toBe('该资料不属于当前合同获准输入');return message;
  };
  const initial=await f.call(child,'wy_work_context');
  expect(metadata(initial).methods).toEqual(packages.slice(0,2).map((p,i)=>({id:p.id,key:p.key,version:p.version,packageDigest:p.packageDigest,
    reason:f.selection[i].reason,delivery:'scoped-host-input',
    files:p.files.map(file=>({path:file.name,ref:fileRef(p,file.name),sha256:file.sha256,required:['SKILL.md','CHECKS.md'].includes(file.name)}))})));
  const originalDenied=await denyExcluded();
  const onlyThree=await collectOriginalInputs(f,child,initial,omitted);
  expect(onlyThree.filter(x=>required.some(r=>r.ref===x.ref))).toHaveLength(3);
  const artifactInput={attemptId:original.a.id,clientRequestId:randomUUID(),outputKey:'out',sections:{
    goal:'Read both package checkpoints in the frozen host contract.',result:'Count: 12',evidence:'Original immutable text fixture',
    limits:'Only an inert native carrier used.'},gitCandidate:null};
  const onlyThreeCounts=noNewEffects(f,child);
  await expect(f.call(child,'wy_work_submit_artifact',artifactInput)).rejects.toThrow('尚未实际读取本次必要的输入版本：'+omitted);
  expect(noNewEffects(f,child)).toEqual(onlyThreeCounts);
  const checkFirst=await f.call(child,'wy_work_input',{ref:omitted,offset:0});
  expect(checkFirst.nextOffset).toBeNull();
  expect(Buffer.from(checkFirst.base64,'base64')).toEqual(b.files.find(x=>x.name==='CHECKS.md')!.bytes);
  const priorReads=[...onlyThree.filter(r=>required.some(x=>x.ref===r.ref)),{ref:omitted,digest:checkFirst.digest,
      bytes:Buffer.from(checkFirst.base64,'base64').length,receiptId:checkFirst.receiptId}];
  expect(priorReads.map(({ref,digest,bytes})=>({ref,digest,bytes})).sort((a,b)=>a.ref.localeCompare(b.ref)))
    .toEqual(required.map(({ref,digest,bytes})=>({ref,digest,bytes})).sort((a,b)=>a.ref.localeCompare(b.ref)));
  const bad=await f.call(child,'wy_work_submit_artifact',artifactInput);
  const badRef=bad.artifact?.ref??bad.ref;
  expect(badRef).toMatchObject({ordinal:1});
  const validation=await checkedDocument(f,child,original.a.id);
  await f.readAll(child);
  const checked=await f.call(child,'wy_work_register_evidence',{attemptId:original.a.id,operationRef:validation.receipt.operationRef});
  expect(checked.proof.observations[0].status).toBe('fail');
  facts.original={workId:w.id,runId,childId:child,originalAttempt:original.a.id,oldIdentity,oldProjection,contract:{id:plan.id,digest:plan.digest},
    methods:metadata(initial).methods,required,excluded:{id:excluded.id,denial:originalDenied},omitted,onlyThreeCounts,priorReads,artifact:badRef,
    businessValidation:checked.proof.observations};
  facts.stage='close original native carrier after actual Work validation failure';
  await f.finish(child,'The accepted fixed business check found the original output invalid.');
  const previous=await waitSettled(f,w,original.a.id,'completed');
  expect(f.quality.nodeGate(runId,'one').status).toBe('FAIL');
  const active=f.runs.runForTask(child);
  if(active){expect(active.turnId).toBeNull();await f.runs.close(active.runId);}
  await wait(()=>expect(f.runs.runForTask(child)).toBeUndefined());
  await wait(()=>expect(existsSync(oldProjection.bootstrap!)).toBe(false));
  expect(f.store.binding(oldIdentity.bindingId)?.native_id).toBe(oldIdentity.nativeSessionId);
  expect(()=>f.runtime.context.readCurrent(oldIdentity)).toThrow();
  writeFileSync(shadow,'Changed unmanaged same-name source after physical close.');
  const shadowAfter=sha(readFileSync(shadow));expect(shadowAfter).not.toBe(originalShadow);
  facts.stage='authorized same node business rework and physical new projection';
  const node=f.plans.hostNode(runId,'one').node;
  const changed=f.publishControlledCatalogUpgrade();
  expect(changed).toHaveLength(27);expect(changed.every(x=>x.available)).toBe(true);
  const activeMethod=f.methods.status(a.id)!;
  expect(activeMethod).toMatchObject({available:true,version:'1.1.0'});
  expect(activeMethod.packageDigest).not.toBe(a.packageDigest);
  const activePackage=f.methods.read(a.id,activeMethod.packageDigest,false);
  expect(activePackage.files.find(file=>file.name==='CHECKS.md')?.sha256).not.toBe(a.files.find(file=>file.name==='CHECKS.md')?.sha256);
  expect(()=>f.methods.read(a.id,a.packageDigest,false)).toThrow('当前 Registry 完整包版本不符');
  expect(f.methods.read(a.id,a.packageDigest,true).packageDigest).toBe(a.packageDigest);
  const prepareAgain={workRunId:runId,node:node.contract.ref,contractDigest:node.row.contract_digest,
    previousId:previous.id,reason:'business-rework',instruction:'Use both previously frozen original complete methods and correct the count.'};
  await f.readAll(lead);
  const reserved=await f.call(lead,'wy_work_prepare_reattempt',prepareAgain);
  const latch=f.holdBeforeLaunch(child);
  let dispatched,missing;
  try{
   await f.readAll(lead);
   dispatched=await f.call(lead,'wy_work_dispatch',{attemptId:reserved.id});
   expect(dispatched.childTaskId).toBe(child);
   await Promise.race([latch.reached,new Promise<never>((_,reject)=>{const timer=setTimeout(()=>reject(Error('normal launch did not reach input resolver')),5000);timer.unref();})]);
   const beforeFailedRestore=noNewEffects(f,child);
   await expect(f.preflightRestoreWithoutProjection(child)).rejects.toThrow('受管原生最终启动参数及真实权限尚未核证');
   missing=f.projections.find(x=>x.omitted)!;
   expect(missing).toMatchObject({taskId:child,bindingId:oldIdentity.bindingId,expectedResume:oldIdentity.nativeSessionId,omitted:true});
   expect(missing.generation).toBeGreaterThan(oldIdentity.generation);
   expect(f.store.run(missing.runId)).toMatchObject({state:'failed',pid:null,error_code:'OPEN_FAILED_UNFORKED'});
   expect(noNewEffects(f,child)).toEqual(beforeFailedRestore);
   expect(f.runs.runForTask(child)).toBeUndefined();
  }finally{latch.release();}
  const resumed=await f.actualStarted(child),identity=f.runtime.identity(resumed),newProject=f.projections.find(x=>x.runId===resumed.runId)!;
  expect(newProject.expectedResume).toBe(oldIdentity.nativeSessionId);
  expect(identity).toMatchObject({taskId:child,bindingId:oldIdentity.bindingId,nativeSessionId:oldIdentity.nativeSessionId});
  expect(identity.generation).toBeGreaterThan(missing.generation);
  expect(identity.runId).not.toBe(oldIdentity.runId);expect(identity.turnId).not.toBe(oldIdentity.turnId);
  expect(newProject.bootstrap).not.toBe(oldProjection.bootstrap);
  expect(existsSync(newProject.bootstrap!)).toBe(true);
  const physicalCheck=f.attemptWithOnlyPriorProjection(child,oldIdentity.runId);
  expect(physicalCheck).toEqual({actual:true,without:false,old:false});
  const correction={...artifactInput,attemptId:reserved.id,clientRequestId:randomUUID(),sections:{...artifactInput.sections,result:'Count: 17'}};
  const projectionNoEffects=noNewEffects(f,child),temporarilyAbsent=newProject.bootstrap!+'.private-hold';
  renameSync(newProject.bootstrap!,temporarilyAbsent);
  try{
   await expect(f.call(child,'wy_work_context')).rejects.toThrow('当前受控试件私有投影已经释放或身份错误');
   await expect(f.call(child,'wy_work_submit_artifact',correction)).rejects.toThrow('当前受控试件私有投影已经释放或身份错误');
   expect(noNewEffects(f,child)).toEqual(projectionNoEffects);
  }finally{renameSync(temporarilyAbsent,newProject.bootstrap!);}

  const earlyAsk=await f.call(child,'wy_work_input',{ref:omitted,offset:0}).then(()=>'',e=>String(e.message));
  expect(earlyAsk).toContain('缺少本轮真实读取');
  const restored=await f.call(child,'wy_work_context');
  const refNotGranted=await f.call(child,'wy_work_input',
    {ref:fileRef(activePackage,'CHECKS.md'),offset:0}).then(()=>'',e=>String(e.message));
  expect(refNotGranted).toBe('该资料不属于当前合同获准输入');
  expect(metadata(restored).methods).toEqual(metadata(initial).methods);
  expect(restored.contextReceiptId).not.toBe(initial.contextReceiptId);
  const secondDenied=await denyExcluded();expect(secondDenied).toBe(originalDenied);
  const staleReceipts:Record<string,string>={};
  for(const prior of priorReads){
    const error=await f.call(child,'wy_work_reuse_input',{ref:prior.ref,digest:prior.digest,previousReceiptId:prior.receiptId}).then(()=>'',e=>String(e.message));
    expect(error).toContain('缺同一实际绑定的有效原全文读取回执');
    staleReceipts[prior.ref]=error;
  }
  const remainder=await collectOriginalInputs(f,child,restored,omitted),preFailure=noNewEffects(f,child);
  expect(remainder.filter(x=>required.some(v=>v.ref===x.ref))).toHaveLength(3);
  await expect(f.call(child,'wy_work_submit_artifact',correction)).rejects.toThrow('尚未实际读取本次必要的输入版本：'+omitted);
  expect(noNewEffects(f,child)).toEqual(preFailure);
  const currentChecklist=join(b.root,'CHECKS.md'),bytes=b.files.find(v=>v.name==='CHECKS.md')!.bytes;
  rmSync(currentChecklist);
  expect(()=>f.methods.read(b.id,b.packageDigest,true)).toThrow();
  expect(f.runtime.capability(identity)).toBeNull();
  await expect(f.call(child,'wy_work_context')).rejects.toThrow('当前真实角色、通道或授权未验证');
  await expect(f.call(child,'wy_work_submit_artifact',correction)).rejects.toThrow('当前真实角色、通道或授权未验证');
  expect(noNewEffects(f,child)).toEqual(preFailure);
  writeFileSync(currentChecklist,bytes,{flag:'wx',mode:0o400});
  expect(f.methods.read(b.id,b.packageDigest,true).packageDigest).toBe(b.packageDigest);
  const fresh=await f.call(child,'wy_work_context'),freshReads=await collectOriginalInputs(f,child,fresh),liveMethods=freshReads.filter(r=>required.some(x=>x.ref===r.ref));
  expect(metadata(fresh).methods).toEqual(metadata(initial).methods);
  expect(liveMethods).toHaveLength(4);
  for(const receipt of liveMethods){
    const before=priorReads.find(p=>p.ref===receipt.ref)!;
    expect(receipt.digest).toBe(before.digest);expect(receipt.bytes).toBe(before.bytes);expect(receipt.receiptId).not.toBe(before.receiptId);
  }
  const corrected=await f.call(child,'wy_work_submit_artifact',correction),correctedRef=corrected.artifact?.ref??corrected.ref;
  expect(correctedRef).toMatchObject({ordinal:2});
  expect(correctedRef.versionId).not.toBe(badRef.versionId);
  expect(f.count('bot_work_runs')).toBe(1);expect(f.count('agent_delegations')).toBe(1);expect(f.count('agent_tasks')).toBe(2);expect(f.count('bot_execution_attempts')).toBe(2);
  const resolved=await checkedDocument(f,child,reserved.id,'a073-actual-frozen-check-after-reopen');
  await f.readAll(child);const verified=await f.call(child,'wy_work_register_evidence',{attemptId:reserved.id,operationRef:resolved.receipt.operationRef});
  expect(verified.proof.observations[0].status).toBe('pass');
  await f.finish(child,'Original same member verified the corrected second document.');
  await waitSettled(f,w,reserved.id,'completed');
  const second=f.runs.runForTask(child);
  if(second){expect(second.turnId).toBeNull();await f.runs.close(second.runId);}
  await wait(()=>expect(f.runs.runForTask(child)).toBeUndefined());
  await wait(()=>expect(existsSync(newProject.bootstrap!)).toBe(false));
  expect(f.quality.nodeGate(runId,'one').status).toBe('PASS');
  facts.restored={reserved,dispatched,identity,shape:physicalCheck,projection:newProject,earlyAsk,staleReceipts,liveMethods,corrected:correctedRef,
    explicitlyMissingProjection:{...missing,originalBeforeForkFailure:f.store.run(missing.runId)},
    publishedNewCatalog:{oldPkg:a.packageDigest,currentPkg:activeMethod.packageDigest,rejectedNewRefForOldWork:refNotGranted},
    sameSelectedMethods:metadata(fresh).methods,unchangedDespiteShadow:{path:shadow,before:originalShadow,after:shadowAfter},
    sameEffectCountsWhileChecklistMissing:preFailure,sameEffectCountsWhileProjectionUnreachable:projectionNoEffects,businessValidation:verified.proof.observations};
  facts.stage='finished';
 }catch(error){facts.error=error instanceof Error?error.stack:String(error);throw error;}
 finally{facts.projections=f.projections;writeFileSync(a073Evidence,JSON.stringify(facts,null,2)+'\n',{mode:0o600});}
},60000);
