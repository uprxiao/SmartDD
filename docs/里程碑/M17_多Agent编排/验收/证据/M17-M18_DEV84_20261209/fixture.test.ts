// A053: actual fresh same-repository Git setup and bounded, independent inert author processes.
// Controlled inert document carrier/qualification (never real provider, never persisted native qualification).
import {spawnSync,execFile} from 'node:child_process';
import {MacProcessIdentityReader} from '../applications/process-identity';
import {directoryIdentity} from '../agent/directory-queue';
import {managedContextCapabilitySchema} from '../agent/managed-context';


import {OwnedInertCarrier} from './a053-owned-carrier.mjs';
import type {BotEvidenceProof} from '@shared/bot-execution';
import {botLaunchCheckKeys} from '@shared/bot-work';
import type {QualifiedNativeRuntime} from './native-qualification';
import {createHash,randomUUID} from 'node:crypto';
import {chmodSync,lstatSync,mkdirSync,mkdtempSync,realpathSync,readFileSync,writeFileSync,renameSync,rmSync,symlinkSync,existsSync,readdirSync} from 'node:fs';
import {dirname,join} from 'node:path';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import * as schema from '../../db/schema';
import {AiProfileService} from '../ai/ai-profile-service';
import {SecretsStore} from '../../secrets';
import {migrateAgentProfiles} from '../ai/agent-migration';
import {installOfficialBotDistribution} from './official-seeds';
import {afterEach,describe,expect,it,vi} from 'vitest';
import type {z} from 'zod';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {TimelineProjector} from '../agent/timeline';
import {AgentTaskService} from '../agent/agent-task-service';
import {AgentRunService} from '../agent/agent-run-service';
import {DelegationService} from '../agent/delegation-service';
import {GitWorkspaces,runWorkspaceCommand} from '../agent/git-workspaces';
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



import {DocumentEvidenceAuthority,observeDocumentText} from './document-evidence-authority';
import {markdownTemplate,renderArtifact} from './work-markdown';
import {BotAdmissionService} from './admission-service';
import {M14BotResourceAuthority} from './m14-resource-authority';
import {BotWorkControl} from './work-control';
import {createBotControlController} from './control-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {BotPreparationService,preparationInputKey} from './preparation-service';
import {BotPrivateLeadWorkspace,documentWorkPolicyId} from './private-lead-workspace';
import {BotPrivateWorkspaceService} from './private-workspace';
import {M14ManagedTurnBudget,originalM14TurnTerminal,originalM14NeverIssued} from './m14-budget-authority';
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


const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const now=()=>Date.now();
type TaskInput=z.input<typeof botPlanTaskSchema>;
type PlanInput=z.input<typeof botPlanDocumentSchema>;
type Member=ReturnType<BotTeamService['getTeam']>['members'][number];
const selected={kind:'profile' as const,profileId:'fixture-qualified',model:'fixture-document-model',effort:'high'};
const noQualification={...selected,profileId:'fixture-unverified'};
const cleanups:(()=>Promise<void>)[]=[];
afterEach(async()=>{for(const cleanup of cleanups.splice(0))await cleanup();vi.restoreAllMocks();});
const toolCatalog=['wy_work_memory_catalog','wy_work_memory_read','wy_work_memory_propose','wy_work_memory_pending','wy_work_memory_approve','wy_work_context','wy_work_input','wy_work_reuse_input','wy_work_submit_plan','wy_work_apply_plan','wy_work_prepare_attempt','wy_work_prepare_reattempt','wy_work_dispatch','wy_work_dispatch_receipt','wy_work_result_list','wy_work_result_manifest','wy_work_result_part','wy_work_submit_artifact','wy_work_operation_receipts','wy_work_verify_document','wy_work_register_evidence','wy_work_submit_review','wy_work_request_delivery'];
const phaseBeforeNative='fixture-source';
const rootBase=realpathSync(process.env.A053_ROOT??'/never');
if(!["/private/tmp/willyou-bot-development.g3HVpS/DEV80-A053-run.or4uxX"].includes(rootBase)||realpathSync(process.env.TMPDIR??'/never')!==join(rootBase,'tmp'))throw Error('exact fresh A053 private root required');
const tmp=()=>{const data=join(rootBase,'userData');if(existsSync(data))throw Error('A053 fresh data only');mkdirSync(data,{mode:0o700});return realpathSync(data);};
const wait=async(fn:()=>unknown)=>vi.waitFor(fn,{interval:20,timeout:15000});

// Strictly controlled adapter events; this object never spawns an executable
// or talks to a model. The actual M14 Host consumes these normal event shapes.
// The actual inert local Node carrier has a real host-owned process. The
// simulated conversation and model transport are controlled test facts and
// NEVER represent a real Claude CLI, provider, sandbox or qualification.
const identityHelper='/private/tmp/willyou-bot-development.g3HVpS/DEV76-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity';
const processReader=new MacProcessIdentityReader(identityHelper);
const localNode=realpathSync('/Users/liubu/.local/bin/node');
const safeOwn=(r:string,p:string)=>{const x=realpathSync(p);return x===p&&p.startsWith(r+'/');};
const actualGit=(root:string,cwd:string,args:readonly string[])=>{
 if(!safeOwn(root,cwd)||args.some(v=>['clone','fetch','push','pull','--force','-f','gc','repack','prune','remove','reset','checkout','merge','cherry-pick','rebase'].includes(v)))throw Error('A053 only fixed benign local Git in this fresh private root');
 const value=spawnSync('/usr/bin/git',['-c','core.hooksPath=/dev/null',...args],{cwd,env:{PATH:'/usr/bin:/bin',HOME:join(rootBase,'home'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1'},encoding:'utf8',timeout:5000,maxBuffer:1024*1024,shell:false});
 if(value.error||value.status!==0)throw Error('fixed private local Git fixture failed: '+value.stderr);
 return value.stdout.trim();
};
class ControlledClaude implements DriverInstance{
 readonly driverId='claude-sdk' as const;readonly events=new Emitter();on=this.events.on.bind(this.events);
 options?:DriverOpenOptions;nativeId='';pid=0;turns:TurnInput[]=[];delayedExit=false;exited=false;interrupts=0;
 readonly carrier=new OwnedInertCarrier({exactFreshRoot:rootBase,privateHome:join(rootBase,'home'),reader:processReader});
 private closure:Promise<void>|undefined;
 async open(options:DriverOpenOptions){
  this.options=options;if(!options.managedContext||options.executable.path!==localNode)throw Error('only fixed inert controlled test carrier');
  const facts=await this.carrier.open(options.cwd);this.pid=facts.identity.pid;
  this.nativeId=options.resumeNativeId??'controlled-inert-session:'+randomUUID();
  this.events.emit({type:'process',pid:this.pid});
  return {nativeId:this.nativeId,confirmed:true,defaultModel:selected.model,nativeSelection:{model:options.model??'',effort:options.managedEffort??''},
    managedContextTransport:describeManagedTransport(options.managedContext,'system-preset-append','sdk-options-issued')};
 }
 async startTurn(t:TurnInput){this.turns.push(t);const id=this.nativeTurn();this.events.emit({type:'turn.started',nativeTurnId:id,clientInputId:t.clientInputId});return {nativeTurnId:id};}
 nativeTurn(){return 'controlled-inert-turn:'+this.pid+':'+this.turns.length;}
 finish(text='Controlled local fixture original terminal',status:TurnStatus='completed'){
  const id=this.nativeTurn();this.events.emit({type:'item.completed',nativeItemId:'item:'+id,nativeTurnId:id,itemType:'assistant',payload:{content:[{type:'text',text}]}});
  this.events.emit({type:'turn.completed',nativeTurnId:id,status});
 }
 async respond(){throw Error('no external or synthetic approval responses');}
 async interrupt(){this.interrupts++;}
 async close(){
  if(this.closure)return this.closure;
  this.closure=(async()=>{if(!this.pid)return;const actual=await this.carrier.closeNormal();this.exited=true;this.events.emit({type:'exit',code:actual.exit.code,signal:actual.exit.signal});})();return this.closure;
 }
 exit(){void this.close();}
}
function fixture({leadMethod=false,childMethod=false,unverifiedLead=false,unverifiedChild=false,trustNativeRead=true,retain=false,openFaults=[],reopenRoot}:{leadMethod?:boolean;childMethod?:boolean;unverifiedLead?:boolean;unverifiedChild?:boolean;trustNativeRead?:boolean;retain?:boolean;openFaults?:Array<'TIMEOUT'|'EXITED'|'REJECTED'>;reopenRoot?:string}={}){
 if(reopenRoot||!retain)throw Error('A053 fresh data only; preserve every fixture, no directory deletion');
 const root=tmp(),projectDir=join(root,'shared-project-repo'),otherDir=projectDir,disjointDir=join(root,'disjoint-project-repo'),state=join(root,'native-state'),syntheticBinary=localNode;
 {
 for(const path of [projectDir,disjointDir,state])mkdirSync(path,{mode:0o700});
 for(const dir of [projectDir,disjointDir]){
  actualGit(root,dir,['init','-q','-b','main']);
  actualGit(root,dir,['config','user.name','A053 private synthetic fixture']);actualGit(root,dir,['config','user.email','fixture@example.invalid']);
  writeFileSync(join(dir,'sample.txt'),'Original retained project bytes.\n',{mode:0o600});
  actualGit(root,dir,['add','--','sample.txt']);actualGit(root,dir,['commit','-qm','Fixed harmless private baseline']);
 }}
 const db=new Database(join(root,'smartdd.db'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 if(!reopenRoot){db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A shared repository',1,2),('other','B same repository',1,2),('disjoint','Disjoint normal repository',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-qualified','Synthetic fixture','claude',1,2),('fixture-unverified','Unverified fixture','claude',1,2);");
 // Actual legitimate prior legacy default; never persist a fake native qualification.
 const appDb=drizzle(db,{schema}),neverCipher={isAvailable:()=>false,encrypt:()=>{throw Error('No secrets')},decrypt:()=>{throw Error('No secrets')}};
 const legacy=new AiProfileService(appDb,new SecretsStore(appDb,neverCipher));legacy.setDefault('fixture-unverified');expect(legacy.defaultProfileId()).toBe('fixture-unverified');
 const oldProfiles=db.prepare('SELECT * FROM ai_profiles ORDER BY rowid').all();
 const migrated=migrateAgentProfiles(appDb);expect(migrated.migrated).toEqual(['fixture-qualified']);expect(migrated.legacy).toEqual(['fixture-unverified']);expect(db.prepare('SELECT * FROM ai_profiles ORDER BY rowid').all()).toEqual(oldProfiles);expect(db.prepare('SELECT id,is_default FROM ai_profiles ORDER BY rowid').all()).toEqual([{id:'fixture-qualified',is_default:0},{id:'fixture-unverified',is_default:1}]);
 expect(db.prepare('SELECT count(*) FROM ai_providers').pluck().get()).toBe(0);expect(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
 const insertDir=db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)');
 insertDir.run('dir','project',projectDir,1,2);insertDir.run('other-dir','other',otherDir,1,2);insertDir.run('disjoint-dir','disjoint',disjointDir,1,2);}
 const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')}),methods=new OfficialBotMethods(db,root);if(!reopenRoot)methods.install();
 const methodId=methods.officialId('grilling'),method=methods.status(methodId)!;
 const works=new BotWorkService(db,join(root,'bot-work-content'),{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}); // controlled test clock: sandbox uv_uptime EPERM
 const configurations=new BotConfigurationService(db,join(root,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(configurations,now,undefined,works.clock);
 const official=installOfficialBotDistribution(configurations,teams,methods);expect(official.templateIds).toHaveLength(6);
 const configuration:BotConfigInput={name:'Synthetic document member',description:'Controlled local fixture only',avatar:{kind:'initials',color:'#cccccc'},
  workTypeIds:[],roleKeys:['lead'],model:selected,skills:[],soul:'Only exact current materials',scope:'Only host-only private documents',sop:'Check evidence; never use raw project tools'};
 let team:ReturnType<BotTeamService['getTeam']>,otherTeam:ReturnType<BotTeamService['getTeam']>;
 if(reopenRoot){const originalTeam=db.prepare("SELECT id FROM bot_teams WHERE project_id='project'").pluck().get() as string,otherOriginal=db.prepare("SELECT id FROM bot_teams WHERE project_id='other'").pluck().get() as string;expect(originalTeam).toBeTruthy();expect(otherOriginal).toBeTruthy();team=teams.getTeam({projectId:'project',teamId:originalTeam});otherTeam=teams.getTeam({projectId:'other',teamId:otherOriginal});}else{
 const templates=['lead','author','reviewer','consumer'].map(roleKey=>configurations.createTemplate({config:{...configuration,name:roleKey,roleKeys:[roleKey],
  model:roleKey==='lead'&&unverifiedLead||roleKey==='author'&&unverifiedChild?noQualification:selected,skills:(roleKey==='lead'&&leadMethod||roleKey==='author'&&childMethod)?[{kind:'catalog',capabilityId:methodId}]:[]}}));
 const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 team=teams.createTeam({projectId:'project',name:'Synthetic team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 otherTeam=teams.createTeam({projectId:'other',name:'Other isolated team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 }
 const member=(role:string)=>team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
 const leader=member('lead'),author=member('author'),reviewer=member('reviewer'),consumer=member('consumer');
 const launchFaults=[...openFaults];const openObservations:{cwd:string;fault:string|null}[]=[];
 const instances:ControlledClaude[]=[],driver:AgentDriver={id:'claude-sdk',command:'controlled-inert-local-node-not-provider',
  permissions:{supportedTiers:['ask']},
  // The documented injected adapter declares only its supported CONTROLLED
  // test transport capabilities. No fake SDK version, actual provider,
  // Native tools/Skills or auto-compression proof is claimed.
  capabilities:()=>({basic:{state:'enabled'},resume:{state:'enabled'},mcp:{state:'disabled',reason:'not-declared'},skills:{state:'disabled',reason:'not-declared'},
   nativeSubagents:{state:'disabled',reason:'not-declared'},steer:{state:'disabled',reason:'not-declared'},approvalsReviewer:{state:'disabled',reason:'not-declared'},
   goal:{state:'disabled',reason:'not-declared'},plan:{state:'disabled',reason:'not-declared'}}),
  create:()=>{const instance=new ControlledClaude();instances.push(instance);
  const originalOpen=instance.open.bind(instance);
  instance.open=async options=>{
   const isChild=options.cwd.startsWith(join(root,'bot-private-attempts')+'/'),fault=isChild?launchFaults.shift():undefined;
   openObservations.push({cwd:options.cwd,fault:fault??null});
   if(fault)throw new DriverError(fault,'Controlled benign pre-open failure before process observation');
   return originalOpen(options);
  };return instance;}};
 const epoch='A053-controlled-local-test:'+process.pid+':'+randomUUID();
 const runs=new AgentRunService({store,drivers:new Map([['claude-sdk',driver]]),
  processes:processReader,host:{instanceId:epoch,pid:process.pid,startedAt:null}});
 const profileState={providerRevision:1};
 const agents={configs:()=>[selected,noQualification].map(m=>({id:m.profileId,kind:'claude',source:'provider',providerId:'fixture-provider',toolId:'fixture-tool',available:true,loggedOut:false,models:[m.model],defaultModel:m.model})),
  providers:()=>[{id:'fixture-provider',name:'Synthetic provider only',identityRevision:profileState.providerRevision,endpoints:{anthropic:'http://127.0.0.1:1'},models:[{id:selected.model,name:selected.model,availability:{claude:'available'},claude:{reasoningLevels:['high']}}]}],
  tools:()=>[{id:'fixture-tool',kind:'claude',installed:true,executable:syntheticBinary,version:'a053-controlled-inert-node-v1'}]} as unknown as Pick<AgentService,'configs'|'providers'|'tools'>;
 const profile=(id:string)=>({profileId:id,driverId:'claude-sdk' as const,name:id,revision:'controlled-profile-revision',available:[selected.profileId,noQualification.profileId].includes(id),
   trustedRead:trustNativeRead,models:[selected.model]});
 const sourceBase={driverId:'claude-sdk' as const,profileId:selected.profileId,model:selected.model,managedEffort:selected.effort,
  tier:'ask' as const,readOnly:true,executable:{path:syntheticBinary,version:'a053-controlled-inert-node-v1'},stateRoot:state,compatibility:{source:'provider',extensions:false,governedWorkIsolation:1},
  env:{HOME:state,PATH:'/usr/bin:/bin'},settingSources:[] as const,extraArgs:[] as const};
 const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'claude-sdk',resolveLaunch:async input=>({
  ...sourceBase,profileId:input.profileId,model:selected.model,
  // A deliberately synthetic bridge descriptor only; verify callback checks
  // this controlled effective shape. No process, socket or bridge is opened.
  integrate:async()=>({mcpServers:{'fixture-host-only':{command:syntheticBinary,args:[]}}}),
 })});
 const businessBusy=new Set<string>();
 const clock=()=>process.hrtime.bigint().toString();
 type MetaEvent={kind:string,timeNs:string,cwd:string,taskId?:string,parentTaskId?:string,argv?:string[],pid?:number,identity?:unknown,code?:number,detail?:string};
 const metadataEvents:MetaEvent[]=[],metaActive=new Map<string,number>(),metaPeak=new Map<string,number>();
 const meta=(kind:string,cwd:string,more:Omit<MetaEvent,'kind'|'timeNs'|'cwd'>={})=>{const event={kind,cwd,timeNs:clock(),...more};metadataEvents.push(event);return event;};
 let held=false,released=false,resolveFirst!:()=>void;
 const gate=new Promise<void>(resolve=>resolveFirst=resolve);
 const git=new GitWorkspaces({store,home:root,command:async(cwd,command,args,timeout,options)=>{
  if(command!=='git'||!safeOwn(root,cwd))throw Error('A053 only actual fixed Git in this new private root');
  if(args.some(v=>['clone','fetch','push','pull','--force','-f','gc','repack','prune','remove','reset','checkout','merge','cherry-pick','rebase'].includes(v)))throw Error('A053 no destructive/remote/extra integration operation');
  if(args[0]!=='worktree')return runWorkspaceCommand(cwd,command,args,timeout,options);
  if(args[1]!=='add'||args.length!==6||args[2]!=='-b'||!options?.taskId||![projectDir,disjointDir].includes(cwd))throw Error('A053 sole actual registered worktree-add metadata operation');
  const target=args[4];
  if(!target.startsWith(join(root,'.willyou/worktrees')+'/')||!safeOwn(root,dirname(target))||existsSync(target)||!(/^[a-f0-9]{40,64}$/.test(args[5])))throw Error('A053 worktree creation only uniquely fresh registered private checkout');
  const taskId=options.taskId,argv=[...args];
  const n=(metaActive.get(cwd)??0)+1;metaActive.set(cwd,n);metaPeak.set(cwd,Math.max(n,metaPeak.get(cwd)??0));
  meta('metadata-enter',cwd,{taskId,argv});
  try{
   // This test barrier keeps only the *first owned, not yet issued* preparation
   // inside the actual production GitWorkspaces metadata section. It is not
   // a performance measurement and launches no process until explicitly released.
   if(cwd===projectDir&&!held){held=true;meta('first-test-hold',cwd,{taskId});let timer:ReturnType<typeof setTimeout>|undefined;
    try{await Promise.race([gate,new Promise<never>((_,reject)=>timer=setTimeout(()=>reject(Error('A053 bounded pre-issue observation expired; no Git invocation')),20000))]);}
    finally{if(timer)clearTimeout(timer);}
   }
   const result=await new Promise<{stdout:string;stderr:string;code:number}>((resolve)=>{
    const child=execFile('/usr/bin/git',['-c','core.hooksPath=/dev/null',...argv],{cwd,signal:options.signal,timeout:Math.min(timeout??120000,15000),maxBuffer:1024*1024,encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:join(rootBase,'home'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'',GIT_NO_LAZY_FETCH:'1'}},(e,stdout,stderr)=>{
     const code=e?(typeof e.code==='number'?e.code:-1):0;meta('metadata-settled',cwd,{taskId,pid:child.pid,code});resolve({stdout,stderr,code});
    });
    if(!child.pid)meta('metadata-spawn-unverified',cwd,{taskId,argv});
    else meta('metadata-spawn',cwd,{taskId,argv,pid:child.pid,identity:processReader.read(child.pid)??null});
   });
   return result;
  }finally{metaActive.set(cwd,(metaActive.get(cwd)??1)-1);}
 }});
 const originalCreate=git.create.bind(git);
 vi.spyOn(git,'create').mockImplementation(async input=>{
  if(![projectDir,disjointDir].includes(input.cwd)||!safeOwn(root,input.cwd))throw Error('A053 only its own two known repository roots');
  meta('create-enter',input.cwd,{taskId:input.childTaskId,parentTaskId:input.parentTaskId});
  try{const out=await originalCreate(input);meta('create-return',input.cwd,{taskId:input.childTaskId,parentTaskId:input.parentTaskId});return out;}
  catch(e){meta('create-error',input.cwd,{taskId:input.childTaskId,parentTaskId:input.parentTaskId,detail:String(e)});throw e;}
 });
 const metadata={events:metadataEvents,peak:metaPeak,get held(){return held;},get released(){return released;},releaseFirst:()=>{
  if(!held||released)throw Error('A053 one exact test barrier only');released=true;meta('first-test-release',projectDir);resolveFirst();
 }};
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
 const gitAuthority=new M14GitArtifactAuthority(store),artifacts=new BotArtifactService(attempts,repo,gitAuthority),evidence=new BotEvidenceService(attempts,repo);
 artifacts.attachGitInputs((row,proof)=>gitInputs.verifyCandidate(row,proof));
 evidence.attachDeferredMissing((row,target,paths)=>gitInputs.verifyMissing(row,target,paths));
 const quality=new BotQualityService(attempts,repo,evidence,actors,plans),budget=new BotBudgetService(works,new M14ManagedTurnBudget(store));
 const privateLeads=new BotPrivateLeadWorkspace(join(root,'bot-private-leads'),store);
 const privateWorkspaces=new BotPrivateWorkspaceService(join(root,'bot-private-attempts'),db,attempts,plans);
 // Explicit test adapter for this one entirely new local text Git fixture.
 // It is not NativeDocumentWorkRuntime, not a persisted real provider/probe,
 // and cannot be loaded by the application. No carrier receives raw tools or
 // actual project shell access. All Git effects are fixed local test facts.
 const documentEvidence=new DocumentEvidenceAuthority({attempts,plans,actors,artifacts:repo});
 const allowedRoot=(projectId:string)=>projectId==='project'?projectDir:projectId==='other'?otherDir:null;
 const currentOwner=(taskId:string)=>{
  const b=actors.hostBindingForTask(taskId),t=store.task(taskId);
  if(!b||!t||b.binding.state!=='active'||t.project_id!==b.scope.project_id||t.archived_at!==null)throw Error('fixture actual owner absent');
  const projectRoot=allowedRoot(b.scope.project_id);if(!projectRoot||!safeOwn(root,t.cwd))throw Error('not this fixture project');
  const cwd=realpathSync(t.cwd);
  if(b.binding.node_key===null){
   if(cwd!==projectRoot)throw Error('fixture exact lead root differs');
   return {b,t,cwd,projectRoot,kind:'proven-read' as const,resourceRoot:projectRoot};
  }
  if(b.binding.node_key==='one'){
   const w=git.workspace(taskId);
   if(!w||w.state!=='ready'||w.repo_root!==projectRoot||w.path!==cwd||!w.path.startsWith(join(root,'.willyou/worktrees')+'/'))throw Error('fixture exact registered Git author absent');
   return {b,t,cwd,projectRoot,kind:'isolated-worktree' as const,resourceRoot:w.path};
  }
  if(b.binding.node_key==='review'&&cwd.startsWith(join(root,'bot-private-attempts')+'/'))
   return {b,t,cwd,projectRoot,kind:'private-documents' as const,resourceRoot:cwd};
  throw Error('fixture only the fixed author and independent review nodes');
 };
 const assertPlan=(d:PlanInput,workId:string)=>{
  if(d.entries.length<1||d.entries.length>2||d.entries.some(e=>e.kind!=='task'))throw Error('A053 one ordinary fixed synthetic Git ticket with its optional review only');
  const one=d.entries.find(e=>e.kind==='task'&&e.id==='one');
  if(!one||one.kind!=='task'||one.access.workspace!=='isolated-worktree'||one.access.mode!=='write'||one.access.policyRef!=='a053-private-test-text-v1'||(one.access.paths.length!==1||one.access.paths[0].path!=='sample.txt'||one.access.paths[0].operation!=='write')||
    one.integration||one.methods.length||one.outputs.length!==1||one.outputs[0].template.kind!=='implementation')throw Error('fixture only fixed exact harmless sample.txt contract');
  const review=d.entries.find(e=>e.kind==='task'&&e.id==='review');
  if(review&&review.kind==='task'&&(review.access.workspace!=='private-work-documents'||review.methods.length||review.integration||review.outputs[0]?.template.kind!=='review'))throw Error('fixture independent review private only');
  if(!workId)throw Error('original work required');
 };
 const capFor=(taskId:string,spec:any,o:any)=>{
  const b=currentOwner(taskId);
  if(o.executablePath!==localNode||o.cwd.path!==b.cwd||o.profileId!==selected.profileId||o.driverId!=='claude-sdk'||o.model!==selected.model||o.effort!==selected.effort||o.tier!=='ask')throw Error('fixture fixed actual controlled Node transport differs');
  const d=botCanonicalDigest({classification:'controlled-inert-local-test-not-native-qualification',taskId,binding:b.b.binding.id,role:spec.roleBundleDigest,target:o.configurationDigest});
  return managedContextCapabilitySchema.parse({proofId:'a053-test-carrier:'+taskId,proofDigest:d,driverId:o.driverId,executableDigest:o.executableDigest,version:o.version,configurationDigest:o.configurationDigest,
   channel:'system-preset-append',continuity:'controlled-reload',staticProof:d,manualCompressionProof:d,automaticCompressionProof:d,currentReadProof:d,effectBoundaryProof:d,frozenRestoreProof:d,notification:{kind:'none'}});
 };
 const fixedExpected=(project:string)=>project==='project'?'A053 independent author A fixed private text.':project==='other'?'A053 independent author B fixed private text.':(()=>{throw Error('no third Work author');})();
 const nativeTestFacts=new Map<string,{attemptId:string,source:any,proof:BotEvidenceProof,rawPath:string,rawDigest:string,repo:string,head:string,target:any,expected:string}>();
 const exactGitFact=(actor:any,attempt:any,opRef:string)=>{
  const fact=nativeTestFacts.get(opRef);
  if(!fact||fact.attemptId!==attempt.id||fact.source.taskId!==actor.taskId||fact.source.runId!==actor.runId||fact.source.turnId!==actor.turnId||!safeOwn(root,fact.repo)||!safeOwn(rootBase,fact.rawPath)||!fact.rawPath.startsWith(join(rootBase,'evidence')+'/'))throw Error('fixture exact semantic operation missing');
  const artifact=repo.exact(attempt.work_run_id,fact.target,true);
  if(artifact.gitProof?.commitSha!==fact.head||sha(readFileSync(fact.rawPath))!==fact.rawDigest||actualGit(root,fact.repo,['show',fact.head+':sample.txt'])!==fact.expected)throw Error('fixture actual Git predicate/retained bytes differ');
  if(fact.proof.observations.some(v=>v.kind==='change-fact')){
   const baseline=artifact.gitProof!.baseCommit;
   if(actualGit(root,fact.repo,['show',baseline+':sample.txt'])!=='Original retained project bytes.'||actualGit(root,fact.repo,['diff','--name-status',baseline,fact.head])!=='M\tsample.txt')throw Error('original actual update-only Git classification no longer provable');
  }
  return fact.proof;
 };
 const testEvidence=async(actor:any,attemptId:string,target:any,kind:'validation'|'review-observation'|'author-self-test'|'change-fact',key:string)=>{
  const attempt=attempts.row(attemptId);expect(attempt.agent_task_id).toBe(actor.taskId);
  const art=repo.exact(attempt.work_run_id,target,true);expect(art.gitProof).toBeTruthy();
  const w=git.workspace(art.source.taskId);expect(w?.workspace_id).toBe(art.gitProof!.workspaceId);
  const rootOfRepo=w!.repo_root,head=art.gitProof!.commitSha;
  const actual=actualGit(root,rootOfRepo,['show',head+':sample.txt']),expected=fixedExpected(plans.hostRun(attempt.work_run_id).run.project_id);expect(actual).toBe(expected);
  const originalBase=art.gitProof!.baseCommit;
  const change=kind==='change-fact'?{before:actualGit(root,rootOfRepo,['show',originalBase+':sample.txt']),actualDiff:actualGit(root,rootOfRepo,['diff','--name-status',originalBase,head])}:null;
  if(change){expect(change.before).toBe('Original retained project bytes.');expect(change.actualDiff).toBe('M\tsample.txt');}
  const opRef='a053-fixed-local-git-fact:'+randomUUID(),rawPath=join(rootBase,'evidence','a053-git-fact-'+randomUUID()+'.json');
  const raw={kind:'actual fixed harmless Git object read independent of controlled carrier, not software/native provider execution',source:{taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId},attemptId,target,head,base:originalBase,repo:rootOfRepo,observationKind:kind,key,expected,actual,change,pass:true};
  writeFileSync(rawPath,JSON.stringify(raw,null,2)+'\n',{mode:0o600});const digest=sha(readFileSync(rawPath));
  const proof:BotEvidenceProof={originalOperationId:opRef,originalDigest:botCanonicalDigest(raw),observedAt:now(),fullOutput:{ref:'fixture-original:'+opRef,digest,complete:true},
   observations:[{kind,key,status:'pass',target,changeFact:kind==='change-fact'?'update':null,detail:kind==='change-fact'?'Actual before/after committed text and exact one modified tracked path; non-Bug update only, no review waiver':'Actual exact local committed synthetic sample.txt equals fixed expected text; no software test or real native model claim'}]};
  nativeTestFacts.set(opRef,{attemptId,source:raw.source,proof,rawPath,rawDigest:digest,repo:rootOfRepo,head,target,expected});return {opRef,rawPath,digest,proof};
 };
 const qualified:QualifiedNativeRuntime={
  preparation:{inspect:(work,lead,cwd)=>{
   const expected=allowedRoot(work.projectId);
   if(work.origin.kind!=='group'||!expected||expected!==cwd||!safeOwn(root,cwd)||lead.revision.config.model.kind!=='profile'||lead.revision.config.model.profileId!==selected.profileId||lead.revision.config.skills.length) return {ready:false,reason:'A053 fixture only its own known lead/registered repository'};
   return {ready:true,driverId:'claude-sdk',tier:'ask',proof:{id:'controlled-a053-preparation:'+work.id,digest:botCanonicalDigest({work:work.id,member:lead.id,revision:lead.revision.id,cwd,head:actualGit(root,cwd,['rev-parse','HEAD'])})}};
  }},
  launch:{
   inspect:context=>{
    const p=plans.getPlan({projectId:context.input.projectId,teamId:context.input.teamId,workId:context.input.workId,revisionId:context.input.plan.id});
    const own=allowedRoot(context.input.projectId);if(!own||context.directory.actual?.path!==own||!p.document||p.digest!==context.input.plan.digest)throw Error('A053 exact fixture preflight absent');
    assertPlan(p.document,context.input.workId);const source=p.source;
    const term=originalM14TurnTerminal(store,source.taskId,source.turnId);
    if(!term||term.turn.status!=='completed'||term.turn.run_id!==source.runId)throw Error('original completed preparation missing');
    const prior=admissions.listForWork(context.input.workId).find(a=>a.input.taskId===source.taskId&&a.input.turnId===source.turnId);
    if(prior?.state!=='released'||prior.drain?.originalReceiptId!==term.receiptId)throw Error('original real preparation carrier drain missing');
    const planCheck=plans.checkForLaunch(context);if(planCheck.state!=='verified')throw Error(planCheck.actual);
    const facts={fixture:'controlled private local Git ordinary text test, no actual native ACL/provider proof',work:context.input.workId,plan:p.id,contract:p.digest,root:own,base:actualGit(root,own,['rev-parse','HEAD']),prepReceipt:term.receiptId};
    return {executionFactsDigest:botCanonicalDigest(facts),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?planCheck:{key,state:'verified' as const,expected:'Original fixed owned controlled test precondition, not production Native scope',actual:'A053 fresh synthetic local only',evidence:[{id:'a053-controlled:'+key,digest:botCanonicalDigest({...facts,key})}]})};
   },
   registerAdmission:(context,runId)=>{
    const current=plans.hostRun(runId);expect(current.run.work_id).toBe(context.input.workId);expect(current.plan.id).toBe(context.input.plan.id);expect(current.plan.state).toBe('sealed');
    assertPlan(current.plan.document!,current.run.work_id); // no fake qualification/receipt writes
   }
  },
  context:{
   capabilityForLaunch:(id,exe,spec,o)=>{try{return exe.path===localNode?capFor(id,spec,o):null;}catch{return null;}},
   verifyEffectiveLaunch:(id,spec,cap,o,options)=>{try{return o.environmentUnchanged&&options.executable.path===localNode&&options.cwd===currentOwner(id).cwd&&options.readOnly===true&&!options.projectContextMcp&&!options.browserMcp&&!options.nativeProjectSkillRoots?.length&&botCanonicalDigest(cap)===botCanonicalDigest(capFor(id,spec,o.target));}catch{return false;}},
   managedToolsForLaunch:id=>{try{currentOwner(id);return toolCatalog;}catch{return undefined;}},
   verifyIssue:(id,spec,runId)=>{try{const r=runs.active(runId);return !!r&&r.taskId===id&&!!r.managedLaunch&&!!r.managedContext&&botCanonicalDigest(r.managedContext.capability)===botCanonicalDigest(capFor(id,spec,r.managedLaunch));}catch{return false;}},
   currentCapability:(actor,spec)=>{try{const r=runs.active(actor.runId);if(!r||r.taskId!==actor.taskId||r.turnId!==actor.turnId||!r.managedLaunch)return null;return capFor(actor.taskId,spec,r.managedLaunch);}catch{return null;}},
   authorize:(actor,action)=>{try{currentOwner(actor.taskId);
    if(['read-current','read-input','read-memory'].includes(action))return true;
    if(actor.phase==='preparation')return action==='submit-plan'&&actor.nodeKey===null;
    if(actor.nodeKey===null)return ['prepare-attempt','dispatch','read-dispatch-receipt','request-delivery'].includes(action);
    return ['submit-artifact','register-evidence','verify-document','submit-review'].includes(action);
   }catch{return false;}},
   dispatchAllowed:(actor,row,direct)=>{try{const b=currentOwner(actor.taskId);if(direct||actor.nodeKey!==null||row.work_run_id!==actor.workRunId||row.work_id!==actor.workId||b.b.binding.work_id!==row.work_id)return false;assertPlan(plans.hostRun(row.work_run_id).plan.document!,row.work_id);return ['one','review'].includes(row.node_key);}catch{return false;}},
   hostOnlyReadTarget:()=>false,
   terminal:()=>false,
  },
  resources:{
   inspect:(input,observed)=>{
    try{const a=currentOwner(input.taskId),b=a.b.binding;if(b.work_id!==input.workId||b.instance_id!==input.memberId||b.work_run_id!==input.workRunId||observed.projectId!==a.b.scope.project_id||observed.cwd!==a.cwd||input.profileId!==selected.profileId||input.model!==selected.model)throw Error('fixture original resource mismatch');
     const rootIdentity=directoryIdentity(a.cwd,[a.resourceRoot]).identity;
     return {ready:true,proof:{id:'a053-physical-test:'+input.taskId,digest:botCanonicalDigest({classification:'actual physical root for controlled test only',task:input.taskId,binding:b.id,kind:a.kind,root:rootIdentity}),kind:a.kind,allowedIdentity:rootIdentity,immutableInputs:true}};
    }catch(e){return {ready:false,reason:String(e)};}
   },
   drain:(input,proof,runId,receiptId)=>{
    const t=runId===null?originalM14NeverIssued(store,input.taskId,input.turnId):originalM14TurnTerminal(store,input.taskId,input.turnId);
    if(!t||t.receiptId!==receiptId||t.turn.run_id!==runId||t.turn.status==='unknown'||store.pendingRequests(input.taskId).length||delegations.businessBusy(input.taskId))throw Error('fixture original terminal/business not safely drained');
    const owned=[];
    if(runId){
     const r=store.run(runId);if(!r||r.task_id!==input.taskId||!r.ended_at||!['stopped','failed'].includes(r.state)||!r.pid||!r.process_started_at||runs.active(runId)||runs.nativeBusy(runId))throw Error('original own actual run not yet exited');
     const id={pid:r.pid,startedAt:r.process_started_at};
     if(processReader.state(id)!=='stopped')throw Error('original exact own process still running');
     const group=processReader.ownedGroup(id);if(group?.state!=='stopped'||group.processes.length)throw Error('original own detached group not yet stopped');
     if(db.prepare("SELECT 1 FROM capability_run_activities WHERE run_id=? AND ended_at IS NULL").get(runId)||db.prepare("SELECT 1 FROM capability_run_processes WHERE run_id=? AND ended_at IS NULL").get(runId))throw Error('actual own process/activity not settled');
     owned.push({id,group,ended:r.ended_at});
    }
    return {originalReceiptId:receiptId,originalDigest:botCanonicalDigest({fixture:'actual own inert process and terminal',terminal:t.digest,proof,owned}),actualQueueReleased:true,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true};
   }
  },
  control:{
   canContinue:runId=>{try{const c=plans.hostRun(runId);assertPlan(c.plan.document!,c.run.work_id);const repo=allowedRoot(c.run.project_id);if(!repo||c.run.ended_at!==null)throw Error('not current original fixture work');
    return {ready:true,proof:{receiptId:'a053-controlled-local-continue:'+runId,digest:botCanonicalDigest({runId,work:c.run.work_id,plan:c.plan.id,digest:c.plan.digest,repo})}};}catch(e){return {ready:false,reason:String(e)};}},
   verifyCancellation:()=>null,verifyDelivery:()=>null,
  },
  evidence:{
   resolve:(actor,attempt,op)=>nativeTestFacts.has(op)?exactGitFact(actor,attempt,op):documentEvidence.resolve(actor,attempt,op),
   verifyRetained:(source,attempt,proof)=>{try{return nativeTestFacts.has(proof.originalOperationId)?botCanonicalDigest(exactGitFact(source,attempt,proof.originalOperationId))===botCanonicalDigest(proof):documentEvidence.verifyRetained(source,attempt,proof);}catch{return false;}}
  }
 };
 const qualification=new BotNativeQualification({agents,registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})},methods,plans,budget},qualified);
 const preparation=new BotPreparationService({store,tasks,works,teams,actors,privateLeads},qualification.preparation);

 const resource=new M14BotResourceAuthority(store,delegations.queue,qualification.resources,()=>[],input=>gitInputs.admission(input));
 const admissions=new BotAdmissionService(store,delegations.queue,actors,plans,attempts,quality,budget,epoch,resource);
 const lifecycle=new M14AttemptLifecycleAuthority(store,delegations.queue,admissions);
 const results=new BotResultService(works,attempts,new M14ResultAuthority(store,new M14TerminalResultConsumerAuthority(store,lifecycle).verify));
 const runtime=new BotContextRuntime({store,runs,actors,teams,works,plans,attempts,artifacts:repo,admissions,officialMethods:methods,quality,lifecycle,privateWorkspaces},qualification.context);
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
  readOnlyTask:()=>true,contextForLaunch:(id,exe,observation)=>runtime.contextForLaunch(id,exe,observation),
  conflictsWithIdentity:(id,identity)=>admissions.conflictsWithIdentity(id,identity),beforeNativeIssue:(id,turn,run,choice)=>{if(!runtime.verifyIssue(id,run))throw Error('original effective host-only scope not verified');return admissions.beforeNativeIssue(id,turn,run,choice);}};
 tasks.attachManagedWork(boundary);delegations.attachManagedWork(boundary);
 cleanups.push(async()=>{
  businessBusy.clear();
  for(const instance of instances)if(instance.delayedExit){instance.delayedExit=false;instance.exit();}
  await hostRuntime.close();await delegations.close();
  // No fixture cleanup may cancel/rewrite an old queue to make E safe.
  // Preserve actual original work and all receipts; no queue is cancelled merely for test boot.
  const queueBeforeClose=store.tasksWithQueue().flatMap(id=>store.queuedTurns(id).map(q=>({taskId:id,turnId:q.turn_id,clientInputId:q.client_input_id})));
  for(const instance of instances){instance.delayedExit=false;}
  await runs.closeAll();await new Promise(r=>setTimeout(r,25));expect(db.prepare('SELECT count(*) FROM bot_native_profile_probes').pluck().get()).toBe(0);
  const finalCounts={activeRuns:Number(db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()),openTurns:Number(db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started')").pluck().get()),queuedDelegations:Number(db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()),unresolvedAdmissions:Number(db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')").pluck().get()),secrets:Number(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()),providers:Number(db.prepare('SELECT count(*) FROM ai_providers').pluck().get())};
  const fixtureAudit={admissions:db.prepare("SELECT id,state,task_id,turn_id,run_id FROM bot_admissions ORDER BY sequence").all(),delegations:db.prepare('SELECT delegation_id,child_task_id,parent_task_id,delivery_state,result_revision FROM agent_delegations').all(),runs:db.prepare('SELECT run_id,task_id,state,ended_at FROM capability_runs').all(),turns:db.prepare('SELECT task_id,turn_id,client_input_id,status FROM agent_turns').all()};
  db.close();
  if(retain){
   const cleanupRecord={scope:'synthetic private fixture only',root,workerPid:process.pid,driverInstances:instances.length,controlledTurnCount:instances.reduce((s,i)=>s+i.turns.length,0),databaseClosed:!db.open,walExists:existsSync(join(root,'smartdd.db-wal')),shmExists:existsSync(join(root,'smartdd.db-shm')),openObservations,actualInertOsSpawnCount:instances.filter(i=>i.pid>0).length,actualCarrierProofs:instances.map(i=>i.carrier.facts()),actualNativeModelSpawnCount:0,actualAppLaunchCount:0,providerCalls:0,queueBeforeClose,explicitQueueCancellationCount:0,finalCounts,fixtureAudit};
   writeFileSync(join(root,reopenRoot?'cleanup-successor.json':'cleanup-original.json'),JSON.stringify(cleanupRecord,null,2)+'\n');
  }
 });
 async function qualify(){expect(db.prepare('SELECT count(*) FROM bot_native_profile_probes').pluck().get()).toBe(0);expect(safeOwn(root,projectDir)&&safeOwn(root,otherDir)).toBe(true);}
 function draft({other=false,ordinaryTaskId,confirmed=false,directoryId,title='A042 exact synthetic Count 17',markdown='Only synthetic host materials. Exact number is 17.'}:{other?:boolean;ordinaryTaskId?:string;confirmed?:boolean;directoryId?:string;title?:string;markdown?:string}={}){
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
 const finish=async(taskId:string,textOrStatus:string='completed',explicitStatus?:TurnStatus)=>{
  const old=source(taskId);const statuses=['completed','failed','unknown','canceled','interrupted'];
  const status:TurnStatus=explicitStatus??(statuses.includes(textOrStatus)?textOrStatus as TurnStatus:'completed');
  const text=statuses.includes(textOrStatus)&&explicitStatus===undefined?'Controlled exact synthetic result':textOrStatus;
  instance(taskId).finish(text,status);
  await wait(()=>expect(store.turn(old.turnId)?.status).toBe(status));
  // Admission will not release this controlled Git proof until the original
  // owned OS carrier really exits. Close only that original idle run.
  const live=runs.active(old.runId);
  if(live){expect(live.taskId).toBe(taskId);await wait(()=>expect(runs.active(old.runId)?.turnId??null).toBeNull());if(runs.active(old.runId))await runs.close(old.runId);}
  await wait(()=>expect(store.run(old.runId)?.ended_at).toBeTruthy());
  return old;
 };
 const admission=(w:ReturnType<typeof draft>,taskId:string,turnId:string)=>admissions.listForWork(w.id).find(row=>row.input.taskId===taskId&&row.input.turnId===turnId);
 async function accepted(w:ReturnType<typeof draft>,taskId:string,plan:ReturnType<BotPlanService['submitPlan']>){
  const original=source(taskId);await finish(taskId);
  await wait(()=>expect(admission(w,taskId,original.turnId)?.state).toBe('released'));
  const input=launchInput(w,plan),prepared=launches.prepareWork(input);
  expect(prepared.state).toBe('prepared');const a=launches.acceptWork(settleInput(prepared,w));expect(a.state).toBe('accepted');
  return {input,prepared,a,runId:a.run!.id,original};
 }
 return {root,projectDir,otherDir,disjointDir,state,db,store,configurations,git,gitAuthority,processReader,testEvidence,metadata,methods,method,methodId,works,teams,team,otherTeam,leader,author,reviewer,consumer,runs,tasks,delegations,actors,plans,attempts,artifacts,repo,content,evidence,documentEvidence,quality,budget,privateLeads,privateWorkspaces,resource,admissions,lifecycle,results,runtime,hostRuntime,hostTools,control,preparation,launches,instances,businessBusy,profileState,qualify,draft,scope,confirm,task,doc,launchInput,source,instance,call,readAll,owner,count,actualStarted,start,submit,settleInput,finish,admission,accepted,qualification,epoch,openObservations};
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
 const evidence=join(rootBase,'evidence');
 if(realpathSync(evidence)!==evidence)throw Error('exact private evidence directory required');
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



// A019: the real Host performs one bounded group and ordinary current
// document work; the actual native carrier/qualification is explicitly
// controlled in private test memory, non-executing/no provider.


async function waitNoticeAndRead(f:F,lead:string,key:string){
 await wait(()=>{const r=f.runs.runForTask(lead);expect(r?.turnId).toBeTruthy();expect(f.store.turn(r!.turnId!)?.client_input_id).toBe(key);expect(f.store.turn(r!.turnId!)?.status).toBe('started');});
 const source=f.source(lead);await f.readAll(lead);const all=await f.call(lead,'wy_work_result_list'),item=all.results.find((v:any)=>'result-'+v.proof.key.attemptId===key);
 expect(item?.state).toBe('consumed');expect(item?.retainedVerified).toBe(true);
 const manifest=await f.call(lead,'wy_work_result_manifest',{resultId:item.id});const reads=[];
 for(const part of manifest.parts){const read=await readResultPart(f,lead,item.id,part);reads.push({ref:part.ref,sha256:part.digest,bytes:read.buf.length,pages:read.count});}
 return {source,original:item,manifest,reads};
}
const ownScope=(f:F,w:ReturnType<F['draft']>)=>({projectId:w.projectId,teamId:w.teamId,workId:w.id});
const acceptedRoot=(f:F,other:boolean)=>other?f.otherDir:f.projectDir;
function membersFor(f:F,other:boolean){
 const t=other?f.otherTeam:f.team;
 const current=f.teams.getTeam({projectId:t.projectId,teamId:t.id});
 return {author:current.members.find(m=>m.revision.config.roleKeys.includes('author'))!,reviewer:current.members.find(m=>m.revision.config.roleKeys.includes('reviewer'))!};
}

// A053 I/S only. The host performs the original ordinary registered Git
// worktree preparations from two independently accepted Work plans. The two
// actual owned detached carriers are intentionally inert, with no model/CLI,
// raw project tools, integration, arbitrary shell, network or real ACL claim.
// All controlled local text writes below are exactly fixed test data in the
// original registered author checkout and made by this trusted test process.
async function prepareIndependentGitWork(f:F,other:boolean){
 const member=membersFor(f,other),label=other?'B':'A';
 let w=f.draft({other,title:`A053 independent harmless same-repository Work ${label}`,markdown:`Owned synthetic Work ${label}: only fixed sample.txt in its unique isolated checkout; no main repository or other Work writes.`});
 const lead=await f.start(w);w=f.confirm(w);
 const author=f.task(w,member.author,{goal:`Fixed synthetic author ${label} private sample.txt`,access:{mode:'write',policyRef:'a053-private-test-text-v1',workspace:'isolated-worktree',paths:[{path:'sample.txt',operation:'write'}]},
   outputs:[{key:'out',artifactType:'document',template:{kind:'implementation',version:1},purpose:'deliverable'}],validation:[{key:'check',criterionIds:['AC1'],expected:'Actual exact fixed sample.txt bytes at its sealed Git commit'}]});
 const plan=await f.submit(w,lead,f.doc(w,[author],{purpose:'A053 independent actual Git text result; controlled transport only',checks:[]}));
 expect(plan.state).toBe('validated');const accepted=await f.accepted(w,lead,plan);await f.actualStarted(lead);
 const input=reserveInput(f,accepted.runId,'one',`Use only the exact approved fixed synthetic sample.txt ${label}`);await f.readAll(lead);
 const a=await f.call(lead,'wy_work_prepare_attempt',input);await f.readAll(lead);
 return {w,lead,plan,accepted,runId:accepted.runId,member,other,label,input,a};
}
type PreparedGitWork=Awaited<ReturnType<typeof prepareIndependentGitWork>>;
async function originalAuthor(f:F,x:PreparedGitWork,dispatched:any){
 expect(dispatched.childTaskId).toBeTruthy();expect(dispatched.childTaskId).not.toBe(x.lead);
 const childId=dispatched.childTaskId;await f.actualStarted(childId);const source=f.source(childId),actor=f.actors.resolve(source);
 expect(actor.memberId).toBe(x.member.author.id);expect(actor.workId).toBe(x.w.id);expect(actor.workRunId).toBe(x.runId);
 const workspace=f.git.workspace(childId);expect(workspace?.state).toBe('ready');expect(workspace?.repo_root).toBe(f.projectDir);expect(f.store.task(childId)?.cwd).toBe(workspace?.path);
 const p=f.store.run(actor.runId)!;const identity={pid:p.pid!,startedAt:p.process_started_at!};expect(f.processReader.read(identity.pid)).toEqual(identity);expect(f.processReader.ownedGroup(identity)).toMatchObject({state:'running',processes:[identity]});
 const intent=plainRows(f,"SELECT intent_id,state,head_before,result_json FROM agent_intents WHERE action='worktree_add' AND task_id=? AND target_ref=?",x.lead,workspace!.path) as any[];
 expect(intent).toHaveLength(1);expect(intent[0].state).toBe('done');expect(intent[0].head_before).toBe(workspace!.base_commit);expect(JSON.parse(intent[0].result_json)).toMatchObject({childTaskId:childId,branch:workspace!.branch});
 const d=f.db.prepare('SELECT target_json,parent_task_id FROM agent_delegations WHERE child_task_id=?').get(childId) as any;
 expect(d.parent_task_id).toBe(x.lead);expect(JSON.parse(d.target_json)).toMatchObject({managed:true,strategy:'git'});
 const admission=f.admission(x.w,childId,source.turnId);expect(admission?.state).toBe('claimed');expect(admission?.input.memberId).toBe(x.member.author.id);
 expect(f.store.turn(source.turnId)?.status).toBe('started');
 return {...x,dispatched,childId,source,actor,workspace:workspace!,identity,intent:intent[0],admission};
}
type OriginalGitAuthor=Awaited<ReturnType<typeof originalAuthor>>;
function verifyLive(f:F,x:OriginalGitAuthor){
 const birth=f.processReader.read(x.identity.pid),group=f.processReader.ownedGroup(x.identity),state=f.processReader.state(x.identity),turn=f.store.turn(x.source.turnId)?.status,admission=f.admission(x.w,x.childId,x.source.turnId);
 expect(birth).toEqual(x.identity);expect(group).toMatchObject({state:'running',processes:[x.identity]});expect(state).toBe('running');expect(turn).toBe('started');expect(admission?.state).toBe('claimed');
 return {label:x.label,observedAtNs:process.hrtime.bigint().toString(),source:x.source,birth,group,state,turn,admissionId:admission!.id,workId:x.w.id,path:x.workspace.path};
}
const processStopped=(f:F,id:{pid:number;startedAt:string})=>f.processReader.state(id)==='stopped'&&f.processReader.ownedGroup(id)?.state==='stopped'&&f.processReader.ownedGroup(id)?.processes.length===0;
async function authoredFixedLocalResult(f:F,x:OriginalGitAuthor){
 const path=x.workspace.path,base=actualGit(f.root,path,['rev-parse','HEAD']);expect(base).toBe(x.workspace.base_commit);expect(actualGit(f.root,path,['status','--porcelain=v1','-uall'])).toBe('');
 const expected=`A053 independent author ${x.label} fixed private text.`,file=join(path,'sample.txt');expect(readFileSync(file,'utf8')).toBe('Original retained project bytes.\n');
 // Fixed test facts only in the already registered author's exact own checkout.
 // No raw tool is given to, or executed by, either inert carrier.
 writeFileSync(file,expected+'\n',{mode:0o600});actualGit(f.root,path,['add','--','sample.txt']);actualGit(f.root,path,['commit','-qm',`A053 only fixed private sample ${x.label}`]);
 const head=actualGit(f.root,path,['rev-parse','HEAD']);expect(head).not.toBe(base);expect(actualGit(f.root,path,['rev-parse','HEAD^'])).toBe(base);expect(actualGit(f.root,path,['status','--porcelain=v1','-uall'])).toBe('');expect(actualGit(f.root,path,['diff','--name-status',base,head])).toBe('M\tsample.txt');
 const sections=Object.fromEntries(markdownTemplate('implementation').sections.map(([k])=>[k,`A053 actual private synthetic result ${x.label}, ${k}; no native qualification or software test claim`]));
 await f.readAll(x.childId);const artifact=await f.call(x.childId,'wy_work_submit_artifact',{attemptId:x.a.id,clientRequestId:`a053-${x.label}-exact-original-git-candidate`,outputKey:'out',sections,gitCandidate:{workspaceId:x.workspace.workspace_id,commitSha:head}});
 expect(artifact.gitProof).toMatchObject({workspaceId:x.workspace.workspace_id,commitSha:head,baseCommit:base});
 const facts=[];
 for(const [kind,key] of [['validation','check'],['author-self-test','fixed-text-self-check'],['change-fact','fixed-actual-update']] as const){
  const fact=await f.testEvidence(x.actor,x.a.id,artifact.ref,kind,key);await f.readAll(x.childId);const receipt=await f.call(x.childId,'wy_work_register_evidence',{attemptId:x.a.id,operationRef:fact.opRef});expect(receipt.proof.observations[0]).toMatchObject({kind,target:artifact.ref,status:'pass'});if(kind==='change-fact')expect(receipt.proof.observations[0].changeFact).toBe('update');facts.push({fact,receipt});
 }
 return {base,head,file,fileSHA256:sha(readFileSync(file)),artifact,facts,expected};
}
async function closeAuthorAndDeliver(f:F,x:OriginalGitAuthor,art:Awaited<ReturnType<typeof authoredFixedLocalResult>>){
 const ended=await f.finish(x.childId,`A053 original independent synthetic author ${x.label} normal terminal.`);expect(ended).toEqual(x.source);expect(processStopped(f,x.identity)).toBe(true);
 const settled=await waitSettled(f,x.w,x.a.id,'completed');const gate=f.quality.refreshNode(x.runId,'one');expect(gate.status).toBe('PASS');expect(f.quality.deliveryReadiness(x.runId).ready).toBe(true);
 await f.finish(x.lead,`A053 only consume the original author ${x.label} result notification.`);
 const notice=await waitNoticeAndRead(f,x.lead,'result-'+settled.agent_attempt_id);
 await f.readAll(x.lead);const delivery=await f.call(x.lead,'wy_work_request_delivery',{clientRequestId:`a053-${x.label}-original-delivery`,summary:`A053 actual exact fixed private result ${x.label} and all original checks complete; retain own original Git history.`});
 expect(delivery.state).toBe('awaiting-original-drain');await f.finish(x.lead,`A053 original independent lead ${x.label} final text.`);
 await wait(()=>expect(f.works.getWork(f.scope(x.w)).run?.state).toBe('delivered'));
 const deliveryProof=f.hostRuntime.verifyDelivery(x.runId),result=f.results.list(x.runId).find(r=>r.attemptId===x.a.id);
 expect(deliveryProof?.receiptId).toBe(delivery.receiptId);expect(result?.state).toBe('consumed');expect(result?.retainedVerified).toBe(true);expect(result?.consumer?.verified).toBe(true);expect(f.repo.exact(x.runId,art.artifact.ref).gitProof?.commitSha).toBe(art.head);
 return {ended,settled,gate,notice,delivery,deliveryProof,result,processStopped:true};
}
it('A053 DEV80 actual two same-repo Work metadata preparation serialized, disjoint repo advances, original independent owned carriers overlap and both actual fixed results safely deliver',async()=>{
 const f=fixture({retain:true});await f.qualify();
 try{
  const originalHead=actualGit(f.root,f.projectDir,['rev-parse','HEAD']),disjointHead=actualGit(f.root,f.disjointDir,['rev-parse','HEAD']);
  const sentinel=join(f.projectDir,'MAIN-private-retained.txt');writeFileSync(sentinel,'A053 original main untracked retained bytes; never a cleanup target.\n',{mode:0o600});const sentinelDigest=sha(readFileSync(sentinel));
  const mainStatus=actualGit(f.root,f.projectDir,['status','--porcelain=v1','-uall']);expect(mainStatus).toBe('?? MAIN-private-retained.txt');
  // Work identities are independent, while their explicitly registered
  // project directory rows intentionally identify the exact same physical repo.
  const A=await prepareIndependentGitWork(f,false),B=await prepareIndependentGitWork(f,true);
  expect(A.w.id).not.toBe(B.w.id);expect(A.w.projectId).not.toBe(B.w.projectId);expect(A.w.teamId).not.toBe(B.w.teamId);expect(A.member.author.id).not.toBe(B.member.author.id);expect(A.lead).not.toBe(B.lead);
  expect(f.actors.resolve(f.source(A.lead)).memberId).not.toBe(f.actors.resolve(f.source(B.lead)).memberId);
  record(f,'A053-01-independent-accepted-work',{originalHead,disjointHead,sentinel,sentinelDigest,mainStatus,sharedRepository:f.projectDir,workA:{scope:f.scope(A.w),run:A.runId,member:A.member.author.id,lead:A.lead,attempt:A.a.id},workB:{scope:f.scope(B.w),run:B.runId,member:B.member.author.id,lead:B.lead,attempt:B.a.id},realSupplierCalls:0,actualNativeQualification:false});
  const requests=Promise.all([f.call(A.lead,'wy_work_dispatch',{attemptId:A.a.id}),f.call(B.lead,'wy_work_dispatch',{attemptId:B.a.id})]);void requests.catch(()=>{});
  const events=f.metadata.events,shared=f.projectDir,disjoint=f.disjointDir,eventsFor=(kind:string,root:string)=>events.filter(e=>e.kind===kind&&e.cwd===root);
  await wait(()=>{expect(f.metadata.held).toBe(true);expect(eventsFor('create-enter',shared)).toHaveLength(2);});
  expect(eventsFor('metadata-enter',shared)).toHaveLength(1);expect(eventsFor('metadata-spawn',shared)).toHaveLength(0);expect(f.metadata.released).toBe(false);
  const queuedSnapshot=plainRows(f,"SELECT task_id,child_task_id,repo_root,state,path FROM agent_workspaces WHERE repo_root=?",shared);expect(queuedSnapshot).toHaveLength(1);
  // Ordinary third-repository positive control, no Work/turn issuance.
  // This is only a new benign ordinary registered preparation, not another
  // autonomous task or a disallowed operation. It remains retained.
  const selection={driverId:'claude-sdk' as const,profileId:'fixture-unverified',tier:'ask'},dParent=f.store.createTask({projectId:'disjoint',dirId:'disjoint-dir',cwd:disjoint,title:'A053 disjoint ordinary metadata control',selection}),dChild=f.store.createTask({projectId:'disjoint',dirId:'disjoint-dir',cwd:disjoint,title:'A053 disjoint owned child only',selection,parentTaskId:dParent});
  const control=await f.git.create({parentTaskId:dParent,childTaskId:dChild,projectId:'disjoint',projectName:'Disjoint private fixture',title:'A053 independent repository metadata',cwd:disjoint,expectedBranch:'main',baseCommit:disjointHead,expectedRoot:disjoint});
  expect(control?.workspace.state).toBe('ready');expect(eventsFor('metadata-spawn',disjoint)).toHaveLength(1);expect(eventsFor('metadata-settled',disjoint)).toHaveLength(1);expect(eventsFor('metadata-settled',disjoint)[0].code).toBe(0);expect(eventsFor('metadata-spawn',shared)).toHaveLength(0);
  record(f,'A053-02-disjoint-completes-while-shared-metadata-pending',{actualEvents:events,queuedSnapshot,disjointControl:control,itsOriginalTasks:{dParent,dChild},qualification:'Actual normal Git own root; no admission/turn/native issuance for this independent control'});
  f.metadata.releaseFirst();const [dispatchA,dispatchB]=await requests;
  const [a,b]=await Promise.all([originalAuthor(f,A,dispatchA),originalAuthor(f,B,dispatchB)]);
  const enters=eventsFor('metadata-enter',shared),spawns=eventsFor('metadata-spawn',shared),ends=eventsFor('metadata-settled',shared),creates=eventsFor('create-enter',shared),releases=eventsFor('first-test-release',shared);
  expect(enters).toHaveLength(2);expect(spawns).toHaveLength(2);expect(ends).toHaveLength(2);expect(creates).toHaveLength(2);expect(releases).toHaveLength(1);expect(f.metadata.peak.get(shared)).toBe(1);expect(f.metadata.peak.get(disjoint)).toBe(1);
  const ns=(e:{timeNs:string})=>BigInt(e.timeNs);
  expect(ns(creates[1])<ns(ends[0])).toBe(true);expect(ns(enters[1])>=ns(ends[0])).toBe(true);expect(ns(eventsFor('metadata-settled',disjoint)[0])<ns(releases[0])).toBe(true);
  for(let i=0;i<2;i++){expect(ends[i].taskId).toBe(enters[i].taskId);expect(spawns[i].taskId).toBe(enters[i].taskId);expect(ends[i].pid).toBe(spawns[i].pid);expect(spawns[i].pid).toBeGreaterThan(0);expect(ends[i].code).toBe(0);expect(ns(spawns[i])>=ns(enters[i])).toBe(true);expect(ns(ends[i])>=ns(spawns[i])).toBe(true);}
  expect(new Set(spawns.map(e=>e.taskId))).toEqual(new Set([a.childId,b.childId]));
  expect(a.workspace.workspace_id).not.toBe(b.workspace.workspace_id);expect(a.workspace.path).not.toBe(b.workspace.path);expect(a.workspace.branch).not.toBe(b.workspace.branch);expect(a.identity.pid).not.toBe(b.identity.pid);
  expect(a.workspace.base_commit).toBe(originalHead);expect(b.workspace.base_commit).toBe(originalHead);
  const commonA=realpathSync(actualGit(f.root,a.workspace.path,['rev-parse','--path-format=absolute','--git-common-dir'])),commonB=realpathSync(actualGit(f.root,b.workspace.path,['rev-parse','--path-format=absolute','--git-common-dir']));expect(commonA).toBe(commonB);expect(commonA).toBe(realpathSync(join(shared,'.git')));
  expect(a.admission!.input.profileId).toBe(b.admission!.input.profileId);expect(a.admission!.input.memberId).not.toBe(b.admission!.input.memberId);
  const overlapBefore=[verifyLive(f,a),verifyLive(f,b),verifyLive(f,a)];
  record(f,'A053-03-actual-metadata-critical-period-and-live-overlap',{metadataEvents:events,sharedPeak:f.metadata.peak.get(shared),disjointPeak:f.metadata.peak.get(disjoint),commonGitDirectory:commonA,authorA:{source:a.source,workspace:a.workspace,identity:a.identity,intent:a.intent,admission:a.admission},authorB:{source:b.source,workspace:b.workspace,identity:b.identity,intent:b.intent,admission:b.admission},overlapBefore,holdBoundary:'Pre-issue test barrier inside the genuine GitWorkspaces per-canonical-root preparation lock; actual commands run after release; no artificial latency or capacity claim'});
  const artA=await authoredFixedLocalResult(f,a),middle=[verifyLive(f,a),verifyLive(f,b)],artB=await authoredFixedLocalResult(f,b),overlapAfter=[verifyLive(f,a),verifyLive(f,b),verifyLive(f,a)];
  expect(artA.head).not.toBe(artB.head);expect(actualGit(f.root,shared,['show',artA.head+':sample.txt'])).toBe(artA.expected);expect(actualGit(f.root,shared,['show',artB.head+':sample.txt'])).toBe(artB.expected);
  expect(actualGit(f.root,shared,['rev-parse','HEAD'])).toBe(originalHead);expect(readFileSync(join(shared,'sample.txt'),'utf8')).toBe('Original retained project bytes.\n');expect(sha(readFileSync(sentinel))).toBe(sentinelDigest);
  record(f,'A053-04-fixed-local-results-while-both-owned-carriers-live',{artA,artB,overlapBefore,middle,overlapAfter,commonGitDirectory:commonA,noRealNativeOrSoftwareQualification:true});
  const endA=await closeAuthorAndDeliver(f,a,artA),bDuringAfterA=verifyLive(f,b);expect(processStopped(f,a.identity)).toBe(true);expect(f.works.getWork(f.scope(b.w)).run?.state).not.toBe('delivered');
  const endB=await closeAuthorAndDeliver(f,b,artB);expect(processStopped(f,b.identity)).toBe(true);
  await f.runs.closeAll();await wait(()=>expect(f.count('capability_runs')).toBeGreaterThanOrEqual(6));expect(f.store.tasksWithQueue()).toEqual([]);
  const safetyQueries={activeRuns:'SELECT count(*) FROM capability_runs WHERE ended_at IS NULL',activeProcessRecords:'SELECT count(*) FROM capability_run_processes WHERE ended_at IS NULL',activeActivities:'SELECT count(*) FROM capability_run_activities WHERE ended_at IS NULL',openOrUnknownTurns:"SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",unresolvedAdmissions:"SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')",outstandingDelegations:"SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent','unknown')",nativeProfileProbes:'SELECT count(*) FROM bot_native_profile_probes',providers:'SELECT count(*) FROM ai_providers',secrets:'SELECT count(*) FROM app_secrets',incompleteGitIntents:"SELECT count(*) FROM agent_intents WHERE state<>'done'",archivedWorkspaces:"SELECT count(*) FROM agent_workspaces WHERE state='archived'"};
  const safety=Object.fromEntries(Object.entries(safetyQueries).map(([k,q])=>[k,f.db.prepare(q).pluck().get()]));expect(Object.values(safety)).toEqual(Array(Object.keys(safety).length).fill(0));
  const roots=plainRows(f,'SELECT workspace_id,task_id,child_task_id,state,path,branch,base_commit,repo_root,deps_result FROM agent_workspaces ORDER BY rowid');expect(roots).toHaveLength(3);expect(roots.every((v:any)=>v.state==='ready')).toBe(true);
  const intents=plainRows(f,'SELECT intent_id,task_id,action,target_ref,head_before,state,result_json FROM agent_intents ORDER BY rowid');expect(intents).toHaveLength(3);expect(intents.every((v:any)=>v.action==='worktree_add'&&v.state==='done')).toBe(true);
  const treeFacts=[a,b].map((x,i)=>({label:x.label,workId:x.w.id,runId:x.runId,attemptId:x.a.id,source:x.source,workspace:x.workspace,ref:i===0?artA.artifact.ref:artB.artifact.ref,currentHead:actualGit(f.root,x.workspace.path,['rev-parse','HEAD']),branchHead:actualGit(f.root,shared,['rev-parse','refs/heads/'+x.workspace.branch]),status:actualGit(f.root,x.workspace.path,['status','--porcelain=v1','-uall']),actualText:readFileSync(join(x.workspace.path,'sample.txt'),'utf8'),processStopped:processStopped(f,x.identity)}));
  expect(treeFacts[0]).toMatchObject({currentHead:artA.head,branchHead:artA.head,status:'',actualText:artA.expected+'\n',processStopped:true});expect(treeFacts[1]).toMatchObject({currentHead:artB.head,branchHead:artB.head,status:'',actualText:artB.expected+'\n',processStopped:true});
  expect(actualGit(f.root,shared,['rev-parse','HEAD'])).toBe(originalHead);expect(actualGit(f.root,shared,['status','--porcelain=v1','-uall'])).toBe(mainStatus);expect(readFileSync(join(shared,'sample.txt'),'utf8')).toBe('Original retained project bytes.\n');expect(sha(readFileSync(sentinel))).toBe(sentinelDigest);expect(actualGit(f.root,disjoint,['rev-parse','HEAD'])).toBe(disjointHead);expect(actualGit(f.root,control!.workspace.path,['rev-parse','HEAD'])).toBe(disjointHead);expect(actualGit(f.root,control!.workspace.path,['status','--porcelain=v1','-uall'])).toBe('');
  record(f,'A053-05-original-terminal-receipts-and-preservation',{actualSafeCounts:safety,safetyQueries,physicalRoots:roots,intents,deliveryA:endA,deliveryB:endB,bStillLiveAfterDeliveryA:bDuringAfterA,treeFacts,main:{path:shared,head:originalHead,status:mainStatus,sentinel,sentinelDigest},disjoint:{path:disjoint,head:disjointHead,workspace:control!.workspace},providerCalls:0,actualNativeModels:0,actualAppLaunches:0,deletedPaths:0,realSoftwareOrGeneralACLQualification:false,actualControlledGitPreparation:true,actualControlledIntegration:false});
  expect(f.works.getWork(f.scope(a.w)).run?.state).toBe('delivered');expect(f.works.getWork(f.scope(b.w)).run?.state).toBe('delivered');
 }finally{record(f,'A053-raw-metadata-journal',{events:f.metadata.events,peak:Object.fromEntries(f.metadata.peak),firstHeld:f.metadata.held,firstReleased:f.metadata.released});}
},120000);
