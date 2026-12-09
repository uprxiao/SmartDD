import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {existsSync,mkdirSync,realpathSync,readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import type Database from 'better-sqlite3';
import {acquireBusinessHostOwnership} from '../../db/database-access-gate';
import {registerBusinessHostEpoch} from '../../db/business-host-ownership';
import {openManagedDatabase} from '../../db/managed-client';
import {MacProcessIdentityReader,type ProcessIdentity} from '../applications/process-identity';
import {AgentStore} from '../agent/agent-store';
import {DirectoryQueue,directoryIdentity,overlappingIdentity} from '../agent/directory-queue';
import {AgentManualTerminals} from '../agent/manual-terminal';
import {PtyManager} from '../../pty-manager';
import {BotWorkService} from './work-service';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotActorService} from './actor-service';
import {BotPlanService} from './plan-service';
import {BotContentStore,botCanonicalDigest} from './content-store';
import {BotArtifactRepository} from './artifact-repository';
import {BotAttemptService} from './attempt-service';
import {BotEvidenceService} from './evidence-service';
import {BotQualityService} from './quality-service';
import {BotBudgetService} from './budget-service';
import {M14ManagedTurnBudget,originalM14TurnTerminal} from './m14-budget-authority';
import {BotAdmissionService} from './admission-service';
import {M14BotResourceAuthority} from './m14-resource-authority';
import {workspaceCleanupHold} from './workspace-cleanup-journal';
import {OfficialBotMethods} from './official-methods';
import {installOfficialBotDistribution} from './official-seeds';
import {migrateAgentProfiles} from '../ai/agent-migration';
import {AgentService} from '../ai/agent-service';
import {SecretsStore} from '../../secrets';
import type {BotAdmissionRequest,BotAdmissionProof} from '@shared/bot-admission';
const ROOT='/private/tmp/willyou-a052-dev80-ZzsdLM';assert.equal(realpathSync(process.env.WY_A052_ROOT??''),ROOT);assert.match(ROOT,/^\/private\/tmp\/willyou-a052-dev80-[A-Za-z0-9]+$/);
const data=join(ROOT,'userData'),E=join(ROOT,'evidence'),HOME=join(ROOT,'home'),dbPath=join(data,'smartdd.db'),mode=JSON.parse(readFileSync(join(E,'private-mode.json'),'utf8')).mode as 'is'|'seed';assert(['is','seed'].includes(mode));assert.equal(process.env.HOME,HOME);assert.equal(process.env.SHELL,'/bin/sh');assert.equal(existsSync(data),false);
const nodePath=realpathSync('/usr/local/bin/node');assert.match(nodePath,/^[\w/.-]+$/);assert.equal(process.platform,'darwin');
const reader=new MacProcessIdentityReader(join(E,'willyou-process-identity'));
const put=(name:string,v:unknown)=>writeFileSync(join(E,name+'.json'),JSON.stringify(v,null,2)+'\n',{mode:0o600});
const get=(name:string)=>JSON.parse(readFileSync(join(E,name+'.json'),'utf8'));
const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const own=(p:string)=>{const c=realpathSync(p);assert(c===ROOT||c.startsWith(ROOT+'/'));return c;};
const phys=(p:string)=>{const s=lstatSync(p,{bigint:true});return {path:own(p),dev:String(s.dev),ino:String(s.ino),nlink:String(s.nlink)};};
const count=(db:Database.Database,t:string)=>Number(db.prepare('SELECT count(*) FROM '+t).pluck().get());
async function until<T>(fn:()=>T,p:(x:T)=>boolean,label:string,ms=6000):Promise<T>{const end=Date.now()+ms;let actual=fn();while(!p(actual)&&Date.now()<end){await delay(25);actual=fn();}assert(p(actual),'Timed out: '+label);return actual;}
function tableHashes(db:Database.Database){const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[];return Object.fromEntries(tables.map(t=>{assert.match(t,/^[A-Za-z0-9_]+$/);const rows=db.prepare('SELECT * FROM "'+t+'"').all().map(x=>JSON.stringify(x)).sort();return[t,{count:rows.length,sha256:sha(JSON.stringify(rows))}];}));}
function raw(db:Database.Database){return Object.fromEntries(['bot_works','bot_work_runs','bot_work_actor_bindings','bot_admissions','bot_budget_operations','bot_work_events','bot_member_queue_order','agent_turns','agent_events','agent_directory_queue','capability_runs','capability_run_processes','business_host_epochs'].map(t=>[t,db.prepare('SELECT * FROM "'+t+'" ORDER BY rowid').all()]));}
const outcomes:any[]=[];function stage(name:string,v:unknown){outcomes.push({name,pass:true,at:new Date().toISOString(),actual:v});put('actual-stages',outcomes);}
async function main(){
 mkdirSync(data,{mode:0o700});const ownerIdentity=reader.read(process.pid);assert(ownerIdentity);const owner={instanceId:randomUUID(),...ownerIdentity},gate=await acquireBusinessHostOwnership(data,{timeoutMs:1000});
 let client:Awaited<ReturnType<typeof openManagedDatabase>>|undefined;
 const ptys=new PtyManager(),transcript:Record<string,string>={},exitCodes:Record<string,number>={};ptys.on('data',(id:string,s:string)=>{transcript[id]=(transcript[id]??'')+s;});ptys.on('exit',(id:string,code:number)=>{exitCodes[id]=code;});
 const ownPtys:{taskId:string;projectId:string;cwd:string;ptyId:string;identity:ProcessIdentity|null;label:string}[]=[];
 let writer: any=null,closedEvidence:any=null;
 try{
  client=await openManagedDatabase(dbPath,{processes:reader});const db=client.sqlite;registerBusinessHostEpoch(db,gate,owner,reader);gate.assertHeld();
  const store=new AgentStore(db,{artifactDir:join(data,'agent-artifacts')});
  // This test does not test the OS uptime source; use the public test-clock
  // dependency with actual local monotonic time. No production clock change.
  const works=new BotWorkService(db,join(data,'bot-work-content'),{now:Date.now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)});
  const methods=new OfficialBotMethods(db,data),bots=new BotConfigurationService(db,join(data,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true}),teams=new BotTeamService(bots,Date.now,undefined,works.clock);
  if(mode==='seed')installOfficialBotDistribution(bots,teams,methods); // non-tested initial official catalogue, no auth/account
  const actors=new BotActorService(works,teams,()=>false); // no native current actor declared
  const plans=new BotPlanService(works,teams,actors),content=new BotContentStore(db,join(data,'bot-work-content')),repo=new BotArtifactRepository(db,content,plans),attempts=new BotAttemptService(works,actors,plans,content,repo,undefined,Date.now,store),evidence=new BotEvidenceService(attempts,repo),quality=new BotQualityService(attempts,repo,evidence,actors,plans),budget=new BotBudgetService(works,new M14ManagedTurnBudget(store)),queue=new DirectoryQueue(store);
  db.exec("INSERT INTO ai_profiles(id,name,runner,is_default,created_at,updated_at) VALUES('profile-local','A052 synthetic local reference only','codex',1,1,2)");
  if(mode==='seed'){
    const migration=migrateAgentProfiles(client.db);assert.deepEqual(migration.migrated,['profile-local']);
    const secretStore=new SecretsStore(client.db,{isAvailable:()=>false,encrypt:()=>{throw Error('credential operations prohibited in A052 seed')},decrypt:()=>{throw Error('credential operations prohibited in A052 seed')}});
    const service=new AgentService(client.db,secretStore),known=service.tools();assert.equal(known.length,1);assert.equal(known[0].login,'none');assert.equal(known[0].installed,false);
    // Apply normal not-logged-in metadata normalization, using only the
    // actual row just created by the production migration (not a detector).
    service.recordTools(known);
    const configs=service.configs();assert.equal(configs.length,1);assert.equal(configs[0].id,'profile-local');assert.equal(configs[0].available,false);assert.equal(configs[0].loggedOut,true);assert.equal(configs[0].homeVisible,false);assert.equal(configs[0].isDefault,false);
    put('normal-local-profile-initialization',{migration,knownUnqualified:service.tools(),configs,actualDetection:false,noSecretAccess:true});
  }
  const physicalProjects=new Map<string,{id:string;dirId:string;cwd:string;name:string}>();
  function makeProject(label:string){const name='A052 私有域 '+label,id=randomUUID(),dirId=randomUUID(),cwd=join(ROOT,'project-'+label.toLowerCase());mkdirSync(cwd,{mode:0o700});assert.equal(own(cwd),cwd);db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(id,name,1,2);db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(dirId,id,cwd,1,2);const p={id,dirId,cwd,name};physicalProjects.set(id,p);return p;}
  const A=makeProject('A'),B=makeProject('B'),Q=makeProject('Q'),U=mode==='is'?makeProject('U'):null;
  const createTask=(p:typeof A,title:string)=>store.createTask({projectId:p.id,dirId:p.dirId,cwd:p.cwd,title,selection:{driverId:'codex-app-server',profileId:'profile-local',model:'local-synthetic-text',effort:'high',tier:'ask',carryExtensions:false}});
  const makeTarget=(p:typeof A,label:string)=>{
    const template=bots.createTemplate({config:{name:'A052 '+label+' 本地角色',description:'受控合成；不声明真实 native 或 ACL',avatar:{kind:'initials',color:'#648899'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile-local',model:'local-synthetic-text',effort:'high'},skills:[],soul:'仅本轮新合成文档',scope:'仅自有临时根',sop:'不调用模型'}}),slotId=randomUUID(),team=teams.createTeam({projectId:p.id,name:'A052 '+label+' 独立团队',source:{kind:'custom',slots:[{slotId,templateId:template.id,templateRevisionId:template.revision.id}],leadSlotId:slotId}}),member=team.members[0];
    const draft=works.createDraft({projectId:p.id,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:p.dirId,requirement:{title:'A052 '+label+' 原资源请求',markdown:'仅本轮普通确定的本地文本与原资源安全等待；不发起原生写入。',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'已登记同域实际写入时原请求等待；正常释放后核原键，零外部或原生发行'}],attachments:[]}}),scope={projectId:p.id,teamId:team.id,workId:draft.id,origin:draft.origin};
    const work=works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});assert.equal(work.state,'confirmed');assert(work.confirmation);assert.equal(work.run,null);
    const taskId=createTask(p,'A052 '+label+' 原受管准备任务');actors.register({projectId:p.id,teamId:team.id,workId:work.id,instanceId:member.id,instanceRevisionId:member.revision.id,taskId,context:{phase:'preparation'}});
    const clientInputId=randomUUID(),turn=store.acceptTurn({taskId,clientInputId,text:'A052 '+label+' original accepted safe local resource request; no native issue.',sourceKind:'system'}).turn;
    const identity=directoryIdentity(p.cwd,[p.cwd]).identity,originalInput=store.inputForTurn(turn.turn_id);assert(originalInput);return {label,p,workId:work.id,scope,teamId:team.id,teamName:team.name,memberId:member.id,memberName:member.revision.config.name,groupId:team.groupId,taskId,turnId:turn.turn_id,clientInputId,turn,originalInput,work,identity};
  };
  const targetA=makeTarget(A,'A 同域等待'),targetQ=makeTarget(Q,'Q 独立对照'),targetU=U?makeTarget(U,'U 未核替身'):null,targets=[targetA,targetQ,...targetU?[targetU]:[]];
  const ordinaryA=createTask(A,'A052 自有普通终端 A'),ordinaryB=createTask(B,'A052 自有普通终端 B'),ordinaryU=U?createTask(U,'A052 合成末态未核登记（无实际终端）'):null;
  const terminals=new AgentManualTerminals({ptys,taskCwd:id=>{const t=store.task(id);assert(t);assert(!t.archived_at);assert([ordinaryA,ordinaryB].includes(id));return own(t.cwd);},taskProject:id=>store.task(id)?.project_id??null,baseEnv:()=>({HOME,PATH:'/usr/bin:/bin',SHELL:'/bin/sh',ENV:'/dev/null',HISTFILE:join(HOME,'history.txt'),TMPDIR:join(ROOT,'tmp'),LANG:'en_US.UTF-8',TERM:'xterm-256color'})});
  // Unknown is only a deliberately introduced F5 *logical* observation.
  // It has no PID/PTY handle and is never operated on.
  const unknown=U&&ordinaryU?{taskId:ordinaryU,projectId:U.id,initialCwd:U.cwd,currentCwdVerified:false}:null;
  const observedTerminals=()=>[...terminals.activeDirectories(),...unknown?[unknown]:[]];
  function exactTarget(i:BotAdmissionRequest){const t=targets.find(x=>x.taskId===i.taskId);assert(t);assert.equal(i.workId,t.workId);assert.equal(i.turnId,t.turnId);assert.equal(i.memberId,t.memberId);assert.equal(i.workRunId,null);assert.equal(i.profileId,'profile-local');assert.equal(i.model,'local-synthetic-text');assert.equal(i.effort,'high');return t;}
  function actualNoIssue(t:typeof targetA,receiptId:string){const actual=originalM14TurnTerminal(store,t.taskId,t.turnId);assert(actual);assert.equal(actual.receiptId,receiptId);assert.equal(actual.turn.status,'canceled');assert.equal(actual.turn.native_turn_id,null);assert.equal(actual.turn.run_id,null);assert.equal(actual.turn.started_at,null);assert.equal(db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='native-turn-issue-authorized'").pluck().get(t.workId),0);assert.equal(store.pendingRequests(t.taskId).length,0);assert.equal(db.prepare('SELECT count(*) FROM capability_runs WHERE task_id=?').pluck().get(t.taskId),0);assert(!observedTerminals().some(x=>x.projectId===t.p.id||overlappingIdentity(directoryIdentity(x.initialCwd,[x.initialCwd]).identity,t.identity)));return actual;}
  const resources=new M14BotResourceAuthority(store,queue,{
    inspect:(input,obs)=>{try{const t=exactTarget(input);assert.equal(obs.projectId,t.p.id);assert.equal(own(obs.cwd),t.p.cwd);assert.deepEqual(obs.projectRoots,[t.p.cwd]);assert.equal(obs.worktree,null);const actual=directoryIdentity(obs.cwd,obs.projectRoots);assert.equal(actual.identity,t.identity);return {ready:true,proof:{kind:'shared-write',id:'A052-controlled-own-local-'+t.taskId,digest:botCanonicalDigest({controlledF5:true,taskId:t.taskId,identity:t.identity}),allowedIdentity:actual.identity,immutableInputs:false}};}catch(e){return {ready:false,reason:String(e)};}},
    drain:(input,p,runId,receiptId)=>{const t=exactTarget(input);assert.equal(runId,null);assert.equal(p.kind,'shared-write');assert.equal(p.resourceIdentity,t.identity);assert(p.actualQueueId);const actual=actualNoIssue(t,receiptId);const original=queue.get(p.actualQueueId);assert(original);assert.equal(original.task_id,t.taskId);assert.equal(original.state,'released');return {originalReceiptId:receiptId,originalDigest:botCanonicalDigest({actual:actual.digest,resource:p,queue:original,controlledF5:true}),nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true,actualQueueReleased:true};},
  },observedTerminals);
  const admissions=new BotAdmissionService(store,queue,actors,plans,attempts,quality,budget,owner.instanceId,resources);
  terminals.attachWorkGuard((id,cwd)=>{try{return !workspaceCleanupHold(db,cwd)&&!admissions.conflictsWithIdentity(id,directoryIdentity(cwd,[cwd]).identity);}catch{return false;}});
  async function checkTerminal(ownT:typeof ownPtys[number]){assert(ownT.identity);assert.equal(terminals.activePty(ownT.taskId),ownT.ptyId);assert.equal(ptys.nativePid(ownT.ptyId),ownT.identity.pid);assert.equal(reader.state(ownT.identity),'running');assert.equal(terminals.project(ownT.taskId),ownT.projectId);return ownT.identity;}
  async function readback(t:typeof ownPtys[number],label:string){await checkTerminal(t);const marker='A052_'+t.label+'_'+label;const expected=marker+':'+t.cwd;assert(!t.cwd.includes("'")&&!HOME.includes("'"));ptys.writeControlled(t.ptyId,`test "$HOME" = '${HOME}' && printf '%s:%s\\n' '${marker}' "$PWD"\r`);await until(()=>transcript[t.ptyId]??'',s=>s.includes(expected),'real terminal PWD and own HOME '+marker);return {marker,actual:expected,identity:t.identity,ptyId:t.ptyId};}
  async function open(tid:string,p:typeof A,label:string){const {ptyId}=terminals.open(tid);const t={taskId:tid,projectId:p.id,cwd:p.cwd,ptyId,identity:null as ProcessIdentity|null,label};ownPtys.push(t);const pid=await until(()=>ptys.nativePid(ptyId),x=>!!x,'physical native PTY pid');t.identity=await until(()=>reader.read(pid!),x=>!!x,'Darwin birth');await checkTerminal(t);assert.equal(terminals.open(tid).ptyId,ptyId);const before=await readback(t,'BEFORE');return{t,before};}
  async function closeTerminal(t:typeof ownPtys[number]){if(ptys.has(t.ptyId)){await checkTerminal(t);ptys.writeControlled(t.ptyId,'exit\r');await until(()=>exitCodes[t.ptyId],v=>v===0,'normal PTY exit');}assert.equal(exitCodes[t.ptyId],0);assert.equal(terminals.activePty(t.taskId),null);assert(!ptys.has(t.ptyId));assert(t.identity);await until(()=>reader.state(t.identity!),s=>s==='stopped','actual original PTY stopped');return {identity:t.identity,ptyId:t.ptyId,taskId:t.taskId,exitCode:0,actualState:'stopped',group:reader.ownedGroup(t.identity)};}
  const firstA=await open(ordinaryA,A,'A'),firstB=await open(ordinaryB,B,'B');
  let writerBefore:any=null;
  if(mode==='is'){
    // Input to the real PTY is the one fixed local script created for this
    // own root. Nothing from stored model/remote text becomes a command.
    const script=join(ROOT,'driver','writer.cjs');assert(own(script)===script);assert(!existsSync(join(A.cwd,'a052-own-write.txt')));await checkTerminal(firstA.t);ptys.writeControlled(firstA.t.ptyId,`'${nodePath}' '${script}'\r`);
    const ready=await until(()=>existsSync(join(E,'writer-ready.json'))?get('writer-ready'):null,x=>!!x,'actual local writer committed start');assert.equal(ready.parentPid,firstA.t.identity!.pid);assert.equal(ready.execPath,nodePath);assert.equal(ready.cwd,A.cwd);assert.equal(ready.target,join(A.cwd,'a052-own-write.txt'));const birth=await until(()=>reader.read(ready.pid),x=>!!x,'actual writer child birth');assert(birth);writer={...ready,identity:birth};
    // Observe only this newly created child via exact parent & real native
    // executable identity. No other processes are selected or touched.
    const associated=await until(()=>reader.nativeChild?.(firstA.t.identity!,nodePath)??null,x=>!!x,'production exact native own child association',3000);assert(associated);assert.equal(associated.pid,birth.pid);assert.equal(associated.startedAt,birth.startedAt);assert.deepEqual(associated.root,firstA.t.identity);const processRow={pid:ready.pid,parentPid:ready.parentPid,source:'fixed own writer process.ppid corroborated by actual Darwin native-child association'};
    const current=phys(ready.target);assert.equal(current.dev,ready.device);assert.equal(current.ino,ready.inode);await until(()=>lstatSync(ready.target).size,v=>v>ready.initialBytes,'actual append from ongoing own writer');assert.equal(reader.state(birth),'running');writerBefore={...writer,associated,processRow,actualRoot:current,currentBytes:lstatSync(ready.target).size,rootGroup:reader.ownedGroup(firstA.t.identity!),childGroup:reader.ownedGroup(birth)};put('writer-actual-active',writerBefore);
  }
  const live=terminals.activeDirectories();assert.equal(live.length,2);assert(live.some(x=>x.taskId===ordinaryA&&x.projectId===A.id&&x.initialCwd===A.cwd&&!x.currentCwdVerified));assert(live.some(x=>x.taskId===ordinaryB&&x.projectId===B.id&&x.initialCwd===B.cwd&&!x.currentCwdVerified));
  stage('actual-manual-pty-scope-and-write',{A:firstA.before,B:firstB.before,active:live,writer:writerBefore,controlledUnknown:unknown?{...unknown,actualPid:null,actualPty:null,logicalFixtureOnly:true}:null});
  const deniedA=admissions.tryClaim(targetA.taskId,targetA.turnId);assert.equal(deniedA.granted,false);assert(deniedA.admission);assert.equal(deniedA.admission.state,'queued');assert.equal(deniedA.admission.reason,'user-terminal-current-directory-unverified');assert.equal(queue.forTask(targetA.taskId),undefined);assert.equal(budget.summary(targetA.workId).operations.length,0);assert.deepEqual(store.inputForTurn(targetA.turnId),targetA.originalInput);await checkTerminal(firstA.t);await checkTerminal(firstB.t);
  if(writer){assert.equal(reader.state(writer.identity),'running');await until(()=>lstatSync(writer.target).size,v=>v>writerBefore.currentBytes,'real writing continues through Bot request');}
  stage('real-managed-same-domain-waits',{admission:deniedA.admission,originalTurn:store.inputForTurn(targetA.turnId),actualQueue:null,budgetOperations:0,stillActualPtys:terminals.activeDirectories(),writerBytes:writer?lstatSync(writer.target).size:null});
  const grantQ=admissions.tryClaim(targetQ.taskId,targetQ.turnId);assert.equal(grantQ.granted,true);assert(grantQ.admission?.resource?.actualQueueId);const qQueue=queue.get(grantQ.admission.resource.actualQueueId);assert(qQueue);assert.equal(qQueue.state,'active');assert.equal(qQueue.directory_identity,targetQ.identity);assert.equal(budget.summary(targetQ.workId).reservedManagedTurns,1);
  let blockedU:ReturnType<typeof admissions.tryClaim>|null=null;if(targetU){blockedU=admissions.tryClaim(targetU.taskId,targetU.turnId);assert.equal(blockedU.granted,false);assert.equal(blockedU.admission?.reason,'user-terminal-current-directory-unverified');assert.equal(queue.forTask(targetU.taskId),undefined);assert.equal(budget.summary(targetU.workId).operations.length,0);}
  const beforeRetry=tableHashes(db);const exactA=admissions.tryClaim(targetA.taskId,targetA.turnId);assert.equal(exactA.granted,false);assert.equal(exactA.admission?.id,deniedA.admission.id);assert.deepEqual(tableHashes(db),beforeRetry);
  stage('independent-real-directory-claim-and-unknown-retained',{independentGrant:grantQ.admission,independentQueue:qQueue,unknown:blockedU?.admission??null,originalAStillSame:exactA.admission,originalRetryNoTableChange:true});
  let writerAfter:any=null;
  if(writer){assert.equal(reader.state(writer.identity),'running');writeFileSync(join(E,'writer-stop'),'normal end own local write\n',{flag:'wx',mode:0o600});const done=await until(()=>existsSync(join(E,'writer-done.json'))?get('writer-done'):null,x=>!!x,'writer normal completion');assert.equal(done.pid,writer.identity.pid);assert.equal(done.explicit,true);assert.equal(done.code,0);assert(done.ticks>=2);await until(()=>reader.state(writer.identity),s=>s==='stopped','actual writer child stopped');const bytes=readFileSync(writer.target);assert.equal(bytes.length,done.bytes);assert.equal(sha(bytes),done.digest);assert(bytes.toString('utf8').endsWith('normal finish\n'));assert.equal(phys(writer.target).ino,writer.inode);writerAfter={done,identity:writer.identity,state:'stopped',file:phys(writer.target),sha256:sha(bytes),body:bytes.toString('utf8')};await readback(firstA.t,'AFTER-WRITE');}
  const exitA=await closeTerminal(firstA.t);assert.equal(terminals.activeDirectories().length,1);assert.equal(reader.state(firstB.t.identity!),'running');const Bafter=await readback(firstB.t,'AFTER-A');
  let grantA:ReturnType<typeof admissions.tryClaim>|null=null;if(mode==='is'){
    grantA=admissions.tryClaim(targetA.taskId,targetA.turnId);assert.equal(grantA.granted,true);assert.equal(grantA.admission?.id,deniedA.admission.id);assert.equal(grantA.admission?.sequence,deniedA.admission.sequence);assert(grantA.admission?.resource?.actualQueueId);assert.equal(queue.get(grantA.admission.resource.actualQueueId)?.state,'active');assert.equal(queue.get(qQueue.queue_id)?.state,'active');assert.equal(grantA.admission?.input.turnId,targetA.turnId);assert.equal(store.inputForTurn(targetA.turnId)?.client_input_id,targetA.clientInputId);assert.equal(store.inputForTurn(targetA.turnId)?.status,'accepted');assert.equal(store.inputForTurn(targetA.turnId)?.run_id,null);assert.equal(store.inputForTurn(targetA.turnId)?.native_turn_id,null);assert.deepEqual(store.inputForTurn(targetA.turnId),targetA.originalInput);
    if(targetU){const again=admissions.tryClaim(targetU.taskId,targetU.turnId);assert.equal(again.granted,false);assert.deepEqual(again.admission,blockedU?.admission);assert.equal(queue.forTask(targetU.taskId),undefined);}
  }
  assert.deepEqual(Bafter.identity,firstB.before.identity);assert.equal(Bafter.ptyId,firstB.before.ptyId);assert.equal(reader.state(firstB.t.identity!),'running');
  stage('normal-exact-A-drain-original-key-and-independent-B',{writerAfter,Aexit:exitA,Bafter,Aoriginal:idView(grantA?.admission??deniedA.admission!),claimedAfterA:mode==='is',unknownSubstituteStill:blockedU?.admission??null,QActive:queue.get(qQueue.queue_id),seedOnlyRetainsPriorWait:mode==='seed'});
  const exitB=await closeTerminal(firstB.t);assert.equal(ptys.count,0);assert.deepEqual(terminals.activeDirectories(),[]);
  // After all acceptance assertions, normal explicit local teardown of only
  // the known never-issued successful *test* resource reservations. Preserve
  // unknown/waiting original rows; no SQL state replacement or external work.
  const teardown=[];for(const [t,grant] of [[targetQ,grantQ],...grantA?[[targetA,grantA] as const]:[]] as const){assert(grant.admission?.resource?.actualQueueId&&grant.admission.budgetOperationId);const turn=store.inputForTurn(t.turnId);assert(turn);assert.equal(turn.status,'accepted');assert.equal(turn.run_id,null);assert.equal(turn.native_turn_id,null);assert.equal(turn.started_at,null);store.endTurn(t.turnId,'canceled','A052_KNOWN_UNISSUED_TEST_TEARDOWN');const term=originalM14TurnTerminal(store,t.taskId,t.turnId);assert(term);actualNoIssue(t,term.receiptId);const qid=grant.admission.resource.actualQueueId,nativeExited=count(db,'capability_runs')===0,descendantsDrained=nativeExited&&ptys.count===0,businessDrained=store.pendingRequests(t.taskId).length===0,admissionFrozen=term.turn.native_turn_id===null&&term.turn.run_id===null;assert(queue.release(qid,{nativeExited,descendantsDrained,businessDrained,admissionFrozen}));const op=budget.settle(grant.admission.budgetOperationId,term.receiptId);assert.equal(op.state,'cancelled');const release=admissions.release(t.taskId,t.turnId,term.receiptId);assert.equal(release.state,'released');assert.equal(release.drain?.actualQueueReleased,true);teardown.push({label:t.label,originalTerminal:term,queue:queue.get(qid),budget:op,admission:release});}
  assert.equal(db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('claimed','unknown')").pluck().get(),0);assert.equal(db.prepare("SELECT count(*) FROM agent_directory_queue WHERE state IN ('active','queued')").pluck().get(),0);assert.equal(db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='native-turn-issue-authorized'").pluck().get(),0);assert.equal(count(db,'capability_runs'),0);assert.equal(count(db,'bot_execution_attempts'),0);assert.equal(count(db,'bot_work_runs'),0);assert.equal(count(db,'ai_providers'),0);assert.equal(count(db,'app_secrets'),0);assert.equal(count(db,'bot_native_profile_probes'),0);assert.equal(count(db,'ai_tools'),mode==='seed'?1:0);
  const expectedWaiting=mode==='seed'?targetA:targetU!;const waiting=admissions.listForWork(expectedWaiting.workId);assert.equal(waiting.length,1);assert.equal(waiting[0].state,'queued');assert.equal(waiting[0].reason,'user-terminal-current-directory-unverified');assert.equal(store.inputForTurn(expectedWaiting.turnId)?.status,'accepted');assert.equal(store.inputForTurn(expectedWaiting.turnId)?.run_id,null);assert.deepEqual(store.inputForTurn(expectedWaiting.turnId),expectedWaiting.originalInput);
  gate.assertHeld();stage('physical-closed-and-only-known-test-reservations-released',{Aexit:exitA,Bexit:exitB,actualPtYs:ptys.count,teardown,originalWaiting:waiting[0],noNativeIssue:true,actualQualifications:0});
  const final={passed:true,mode,owner,ownerIdentity,gateBinding:gate.binding,db:phys(dbPath),gate:phys(join(data,'.business-host-owner.sqlite')),nativeQualification:{actualProfileProbes:0,actualProviderCount:0,controlledPolicy:'F5 shared-write qualification only for this own local resource test; no real native/ACL'},projects:{A,B,Q,U},targets:{A:targetA,Q:targetQ,U:targetU},ordinary:{A:firstA.t,B:firstB.t,U:ordinaryU},initial:{deniedA:deniedA.admission,grantQ:grantQ.admission,blockedU:blockedU?.admission??null},positiveA:grantA?.admission??null,waiting,teardown,allStages:outcomes,writerBefore,writerAfter,actualExit:{A:exitA,B:exitB},transcript,counts:{activeNative:0,activeQueues:0,activeAdmissions:0,nativeIssued:0,actualPtys:ptys.count,formalWorkRuns:0,unknownEffect:0,providers:0,secrets:0},tables:tableHashes(db),raw:raw(db),integrity:db.pragma('quick_check'),foreignKeys:db.pragma('foreign_key_check'),seedE:mode==='seed'?{work:targetA.work,scope:targetA.scope,memberId:targetA.memberId,memberName:targetA.memberName,teamName:targetA.teamName,groupId:targetA.groupId,admission:waiting[0],independent:{work:targetQ.work,scope:targetQ.scope,memberId:targetQ.memberId,memberName:targetQ.memberName,groupId:targetQ.groupId,teamName:targetQ.teamName},scopedPendingAcceptedOne:true,alreadyConfirmedNotFormallyAccepted:true,neverLaunchNative:true}:null};
  put('actual-result',final);closedEvidence={ownerIdentity,ownPtyExit:{A:exitA,B:exitB},writer:writerAfter?.identity??null,providerCalls:0};
 }finally{
  // Only stop the fixed writer with its own bounded private sentinel; then
  // normal exit exact own captured PTY handles. Never signal unknown or
  // unrelated entities, never force an unobserved process.
  if(writer&&reader.state(writer.identity)==='running'){if(!existsSync(join(E,'writer-stop')))writeFileSync(join(E,'writer-stop'),'normal own fixture stop\n',{flag:'wx',mode:0o600});await until(()=>reader.state(writer.identity),s=>s==='stopped','failure-safe own writer normal drain',15000);}
  for(const t of ownPtys){if(!ptys.has(t.ptyId))continue;if(!t.identity||ptys.nativePid(t.ptyId)!==t.identity.pid||reader.state(t.identity)!=='running')throw Error('Exact own PTY identity unavailable; do not operate');ptys.writeControlled(t.ptyId,'exit\r');await until(()=>exitCodes[t.ptyId],v=>v===0,'owned failure cleanup normal PTY exit',12000);}
  put('physical-close-transcripts',{transcript,exitCodes,ownPtys,writer:writer?.identity??null,ptyCount:ptys.count});client?.close();gate.release();
 }
 assert(closedEvidence);put('worker-closed',{...closedEvidence,dbClosed:true,gateReleased:true});
}
function idView(a:NonNullable<ReturnType<BotAdmissionService['tryClaim']>['admission']>){return {id:a.id,sequence:a.sequence,input:a.input,state:a.state,reason:a.reason,resource:a.resource,budgetOperationId:a.budgetOperationId};}
void main().catch(error=>{put('failure',{pid:process.pid,identity:reader.read(process.pid),error:String(error?.stack??error),stages:outcomes});process.stderr.write(String(error?.stack??error));process.exitCode=1;});
