// A087 F4/F9: one fresh local, inert document store. No AgentRunService/driver/CLI/model/provider/native launch; the controlled source records are setup only.
// Real production BotArtifactService, physical exact owner/file/journal, independent Node-mode readers, actual same Work R09 controller/transaction.
import { createHash,randomUUID } from 'node:crypto';
import { mkdirSync,mkdtempSync,realpathSync,readFileSync,writeFileSync,renameSync,unlinkSync,existsSync,statSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import * as schema from '../../db/schema';
import {migrateAgentProfiles} from '../ai/agent-migration';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from '../agent/agent-store';
import { DirectoryQueue } from '../agent/directory-queue';
import { BotConfigurationService } from './configuration-service';
import { BotTeamService } from './team-service';
import { BotWorkService } from './work-service';
import { BotActorService,type ActualBotActor } from './actor-service';
import { BotPlanService } from './plan-service';
import { OfficialBotMethods } from './official-methods';
import { installOfficialBotDistribution } from './official-seeds';
import { BotPrivateLeadWorkspace } from './private-lead-workspace';
import { BotLaunchService } from './launch-service';
import { BotContentStore,botCanonicalDigest } from './content-store';
import { BotArtifactRepository } from './artifact-repository';
import { BotArtifactService } from './artifact-service';
import { BotAttemptService } from './attempt-service';
import { BotEvidenceService } from './evidence-service';
import { BotQualityService } from './quality-service';
import { BotBudgetService } from './budget-service';
import { BotAdmissionService } from './admission-service';
import { BotWorkControl } from './work-control';
import { createBotControlController } from './control-controller';
import { registerRPCRouter } from '@shared/ipc/rpc';
import { botLaunchCheckKeys } from '@shared/bot-work';
import { it,expect } from 'vitest';
import type {BotPlanActor} from '@shared/bot-plan';

const R=realpathSync(process.env.A087_ROOT??'/never');if(!/^\/private\/tmp\/willyou-a087-dev60-[^/]+$/.test(R)||realpathSync(process.env.TMPDIR??'/never')!==join(R,'tmp'))throw Error('Exact independent new A087 private fixture required');
const ev=join(R,'evidence'),sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const write=(name:string,x:unknown)=>writeFileSync(join(ev,name),JSON.stringify(x,null,2)+'\n',{mode:0o600});
const count=(db:Database.Database,t:string)=>Number(db.prepare('SELECT count(*) FROM '+t).pluck().get());
const row=(db:Database.Database,t:string)=>db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all();
const zero=(db:Database.Database)=>({activeRuns:Number(db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()),openTurns:Number(db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").pluck().get()),unknownAttempts:Number(db.prepare("SELECT count(*) FROM bot_execution_attempts WHERE state IN ('unknown','prepared','active','dispatching','dispatched') OR settled_at IS NULL").pluck().get()),pendingAdmissions:Number(db.prepare("SELECT count(*) FROM bot_admissions WHERE state IN ('queued','claimed','unknown')").pluck().get()),pendingDelegations:Number(db.prepare("SELECT count(*) FROM agent_delegations WHERE delivery_state IN ('queued','running','queued_for_parent')").pluck().get()),preparedContent:Number(db.prepare("SELECT count(*) FROM bot_content_operations WHERE state='prepared'").pluck().get()),provider:count(db,'ai_providers'),secret:count(db,'app_secrets'),nativeProcessRows:count(db,'capability_run_processes'),requests:count(db,'agent_requests'),activeQueue:count(db,'agent_directory_queue')});
function trusted(services:Parameters<typeof createBotControlController>[0]){
 const user={kind:'A087 explicit synthetic local user only'},nonUser={kind:'A087 non-user fixture'},handlers=new Map<string,(event:any,...args:any[])=>unknown>();
 registerRPCRouter({botControls:createBotControlController(services,(e:any)=>e===user)},{handle:(key:string,fn:any)=>handlers.set(key,fn)} as never);
 return (input:unknown,authorized=true)=>handlers.get('botControls.decide')!(authorized?user:nonUser,input) as any;
}

it('A087 DEV60 same original document restored after actual independent file workers; real local R09 control continues original Work without model or new effects',async()=>{
 const outer=realpathSync(mkdtempSync(join(R,'tmp','case-'))),data=join(outer,'userData');mkdirSync(data,{mode:0o700});const project=join(data,'project-local'),state=join(data,'fixture-source-state');mkdirSync(project,{mode:0o700});mkdirSync(state,{mode:0o700});
 const path=join(data,'smartdd.db'),root=join(data,'bot-work-content'),db=new Database(path);db.pragma('foreign_keys=ON');db.pragma('journal_mode=WAL');db.pragma('busy_timeout=5000');runBundledMigrations(db);
 let info:any;const workerLog:any[]=[];
 try{
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A087 Synthetic Project',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-a087-local','A087 Synthetic Profile','codex',1,2);");db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('dir','project',project,1,2);
  const migration=migrateAgentProfiles(drizzle(db,{schema}));expect(migration.migrated).toEqual(['fixture-a087-local']);expect(count(db,'ai_providers')).toBe(0);expect(count(db,'app_secrets')).toBe(0);
  const now=()=>Date.now(),methods=new OfficialBotMethods(db,data),works=new BotWorkService(db,root,{now,monotonic:()=>Number(process.hrtime.bigint()/1000000n)}),configs=new BotConfigurationService(db,join(data,'bot-content'),{now,officialMethodAvailable:id=>methods.status(id)?.available===true}),teams=new BotTeamService(configs,now,undefined,works.clock);
  const official=installOfficialBotDistribution(configs,teams,methods);expect(official.templateIds).toHaveLength(6);expect(count(db,'bot_works')).toBe(0);expect(count(db,'agent_tasks')).toBe(0);
  write('initialization.json',{scope:'Ordinary initial non-acceptance metadata solely for this fresh local synthetic fixture',migration,official,providers:0,secrets:0,driverCalls:0});
  const selected={kind:'profile' as const,profileId:'fixture-a087-local',model:'a087-inert-document',effort:'high'},template=configs.createTemplate({config:{name:'A087 local author and coordinator',description:'Only inert private synthetic text',avatar:{kind:'initials',color:'#16806e'},workTypeIds:[],roleKeys:['lead'],model:selected,skills:[],soul:'Private inert document only',scope:'Only actual frozen local document bytes',sop:'Check exact owner, key and byte identity; no native/supplier'}}),slotId=randomUUID(),team=teams.createTeam({projectId:'project',name:'A087 Synthetic Team',source:{kind:'custom',slots:[{slotId,templateId:template.id,templateRevisionId:template.revision.id}],leadSlotId:slotId}}),member=team.members[0];
  const draft=works.createDraft({projectId:'project',teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:'dir',requirement:{title:'A087 恢复确证原始文档 · 同一 Work',markdown:'Private synthetic document only. Exact value Count: 17.',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'Read exact original synthetic immutable document'}],attachments:[]}});
  const scope={projectId:draft.projectId,teamId:draft.teamId,workId:draft.id,origin:draft.origin},w=works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
  const store=new AgentStore(db,{artifactDir:join(data,'agent-artifacts')}),privateLead=new BotPrivateLeadWorkspace(join(data,'bot-private-leads'),store,now),taskId=randomUUID(),ownership={workId:w.id,taskId,memberId:member.id,revisionId:member.revision.id},claim=store.tx(()=>{const pinned=privateLead.prepare(ownership,[]);store.createTask({taskId,projectId:w.projectId,dirId:null,cwd:pinned.path,title:'Controlled local original A087 source; no actual model',selection:{driverId:'codex-app-server',profileId:selected.profileId,model:selected.model,effort:selected.effort,tier:'ask',carryExtensions:false}});return pinned;});
  const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:selected.profileId,continuation_hash:botCanonicalDigest(['local-fixture-no-model',taskId]),state_root:state,cwd_identity:claim.path});
  store.confirmNative(bindingId,'controlled-local-fixture-session:'+taskId); // exact SQLite-only source metadata, not an OS/model event.
  let active:BotPlanActor|null=null;
  function sourceMatches(actor:ActualBotActor){return !!active&&actor.taskId===active.taskId&&actor.runId===active.runId&&actor.turnId===active.turnId&&actor.memberId===member.id&&actor.workId===w.id&&actor.nativeBindingId===bindingId;}
  const actors=new BotActorService(works,teams,sourceMatches,now),plans=new BotPlanService(works,teams,actors,now,methods);
  actors.register({projectId:w.projectId,teamId:w.teamId,workId:w.id,instanceId:member.id,instanceRevisionId:member.revision.id,taskId,context:{phase:'preparation'}});
  function localSource(label:string){const runId=randomUUID(),generation=store.nextGeneration(bindingId);store.insertRun({runId,taskId,projectId:w.projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'controlled-test-worker-'+process.pid,pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(['controlled metadata only',label,runId])});
   // No process is spawned. These test-only active/turn rows refer solely to the currently owned inert local Vitest worker. They are closed before any handoff and do not claim a real native session.
   store.attachRunProcess(runId,taskId,process.pid,'controlled-local-metadata');const t=store.acceptTurn({taskId,clientInputId:'a087-local-'+label,text:'Controlled local fixture source for exact inert document only',sourceKind:'system'}).turn;
   store.dispatchTurn(t.turn_id,runId);store.startTurn(t.turn_id,'controlled-local-turn:'+t.turn_id);active={taskId,runId,turnId:t.turn_id};return active;}
  const prep=localSource('preparation'),plan=plans.submitPlan(prep,{workId:w.id,clientRequestId:randomUUID(),document:{requirement:{revisionId:w.requirement.id,digest:w.requirement.digest},stages:[{id:'phase',title:'Only original synthetic document'}],entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:member.id,roleKey:'lead',goal:'Exact Count17 in original inert document',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:w.requirement.id,digest:w.requirement.digest}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'Actual evidence still required',documentCheck:{kind:'section-text',outputKey:'out',section:'result',match:'equals',text:'Count: 17'}}],failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'block'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'Local synthetic document fixture',baseRevisionId:null,revisionReason:null}});expect(plan.state).toBe('validated');
  // Controlled non-acceptance precondition for the historic local document author only. This deliberately does not register any actual Native launch authority or call a driver.
  const launch=new BotLaunchService(works,teams,{inspect:ctx=>({executionFactsDigest:botCanonicalDigest('A087 explicitly controlled fixture, no real native'),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?plans.checkForLaunch(ctx):{key,state:'verified',expected:'Controlled local fixture source only',actual:'No model, no real Native qualification',evidence:[{id:'a087-controlled-'+key,digest:botCanonicalDigest(['fixture-only',key])}]})}),accept:(ctx,runId)=>plans.sealForRun(ctx,runId)});
  const proposed={...scope,clientRequestId:randomUUID(),requirementRevisionId:w.requirement.id,requirementDigest:w.requirement.digest,confirmationId:w.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest!},previousRejectedReceiptId:null},prepared=launch.prepareWork(proposed);expect(prepared.state).toBe('prepared');const accepted=launch.acceptWork({...scope,clientRequestId:prepared.clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest});expect(accepted.state).toBe('accepted');const runId=accepted.run!.id;
  store.endTurn(prep.turnId,'completed');store.finishRun(prep.runId,taskId,'stopped',null);active=null;
  const content=new BotContentStore(db,root,now),repo=new BotArtifactRepository(db,content,plans),attempts=new BotAttemptService(works,actors,plans,content,repo,{
   authorizeDispatch:(a,r,direct)=>direct&&sourceMatches(a)&&r.work_run_id===runId&&r.member_id===member.id&&r.node_key==='one',authorizeAction:(a,r,action)=>sourceMatches(a)&&r.work_run_id===runId&&r.member_id===member.id&&['submit-artifact','read-handoff'].includes(action),
   verifyTerminal:(r,t)=>t.status==='completed'&&r.agent_task_id===taskId&&t.task_id===taskId&&t.run_id===r.agent_run_id&&t.turn_id===r.agent_turn_id&&store.run(t.run_id)?.ended_at!==null&&store.run(t.run_id)?.state==='stopped',authorizeReattempt:()=>false,verifyReattemptReceipt:()=>false},now,store);
  const artifacts=new BotArtifactService(attempts,repo,undefined,now),evidence=new BotEvidenceService(attempts,repo),quality=new BotQualityService(attempts,repo,evidence,actors,plans,now),budget=new BotBudgetService(works),admissions=new BotAdmissionService(store,new DirectoryQueue(store),actors,plans,attempts,quality,budget,'controlled-local-no-native-'+process.pid);
  // Production decision service, test-only controlled initial authority. There is no host runtime/effect listener attached; no new model or scheduler turn can be issued by the local fixture.
  const initAuthority={canContinue:(id:string)=>id===runId&&plans.hostRun(id).plan.digest===plan.digest&&store.turn(prep.turnId)?.status==='completed'&&store.run(prep.runId)?.ended_at!==null?{ready:true as const,proof:{receiptId:'a087-local-initial-preflight',digest:botCanonicalDigest({runId,prep,plan:plan.digest})}}:{ready:false as const,reason:'Original controlled local fixture precondition missing'},verifyCancellation:()=>null,verifyDelivery:()=>null};
  const control=new BotWorkControl(works,plans,admissions,quality,initAuthority,now),decide=trusted({works,budget,admissions,control}),runScope={projectId:w.projectId,teamId:w.teamId,workId:w.id,workRunId:runId};
  const firstDecision=decide({...runScope,clientRequestId:randomUUID(),expectedVersion:plans.hostRun(runId).run.version,action:'continue',reason:'A087 explicit controlled initial local fixture only; no actual Native, no model'});expect(firstDecision.state).toBe('running');
  const formal=localSource('formal-document'),node=plans.hostNode(runId,'one').node,a=attempts.reserve(formal,{workRunId:runId,node:node.contract.ref,contractDigest:node.row.contract_digest,instruction:'Construct one inert private synthetic document only'}),dispatch=attempts.beginDispatch(formal,a.id);expect(dispatch.direct).toBe(true);expect(dispatch.mayIssueNative).toBe(false);
  const input={attemptId:a.id,clientRequestId:randomUUID(),outputKey:'out',sections:{goal:'Read exact private synthetic original',result:'Count: 17',evidence:'Immutable original local bytes only',limits:'No real Native, external provider, professional quality claim, or project command'},gitCandidate:null};
  const art=artifacts.submit(formal,input),owner=repo.owner(w.id),physical=join(root,'objects',botCanonicalDigest(owner),art.content.id),bytes=readFileSync(physical),requirement=content.read(owner,'requirement',w.requirement.content);
  expect(sha(bytes)).toBe(art.ref.digest);expect(repo.exact(runId,art.ref).ref).toEqual(art.ref);expect(repo.byRequest(a.id,input.clientRequestId)?.view.ref).toEqual(art.ref);expect(count(db,'bot_artifact_versions')).toBe(1);
  const originalDBRow=db.prepare('SELECT * FROM bot_artifact_versions WHERE id=?').get(art.ref.versionId),originalObject=db.prepare('SELECT * FROM bot_content_objects WHERE id=?').get(art.content.id) as any;const op=db.prepare('SELECT * FROM bot_content_operations WHERE id=?').get(originalObject.operation_id) as any;expect(op.state).toBe('committed');
  store.endTurn(formal.turnId,'completed');store.finishRun(formal.runId,taskId,'stopped',null);active=null;expect(attempts.settleTerminal(a.id).state).toBe('completed');const gate=quality.refreshNode(runId,'one');expect(gate.status).not.toBe('PASS');expect(quality.deliveryReadiness(runId).ready).toBe(false);
  const safe=zero(db);expect(Object.values(safe).every(v=>v===0)).toBe(true);expect(count(db,'bot_work_runs')).toBe(1);expect(count(db,'agent_tasks')).toBe(1);expect(count(db,'capability_runs')).toBe(2);expect(count(db,'agent_turns')).toBe(2);expect(count(db,'bot_execution_attempts')).toBe(1);expect(count(db,'bot_work_decisions')).toBe(1);expect(count(db,'bot_admissions')).toBe(0);expect(count(db,'bot_budget_operations')).toBe(0);
  expect(db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='private-document-launch-authority'").pluck().get()).toBe(0);expect(count(db,'bot_native_profile_probes')).toBe(0);expect(plans.hostRun(runId).run.state).toBe('running');expect(db.pragma('foreign_key_check')).toEqual([]);
  const proc=statSync(physical);info={scope,runScope,workId:w.id,runId,title:w.requirement.title,plan:{id:plan.id,digest:plan.digest},memberId:member.id,bindingId,taskId,prep,formal,attempt:attempts.row(a.id),acceptedReceipt:accepted.receipt,firstControlledDecision:firstDecision,owner,requirement:{ref:w.requirement.content,sha256:sha(requirement),revisionId:w.requirement.id,digest:w.requirement.digest},artifact:{ref:art.ref,content:art.content,path:physical,sha256:sha(bytes),bytes:bytes.length,device:String(proc.dev),inode:String(proc.ino),originalKey:input.clientRequestId,row:originalDBRow,object:originalObject,operation:op},gate,preRecoveryState:'running',allOriginalRows:{attempts:row(db,'bot_execution_attempts'),artifacts:row(db,'bot_artifact_versions'),objectRows:row(db,'bot_content_objects'),contentOps:row(db,'bot_content_operations'),turns:row(db,'agent_turns'),runs:row(db,'capability_runs'),tasks:row(db,'agent_tasks'),decisions:row(db,'bot_work_decisions'),workRun:row(db,'bot_work_runs'),budget:row(db,'bot_budget_operations')},safeBeforeWorkers:safe};write('initial-committed.json',info);writeFileSync(join(ev,'original-artifact.bin'),bytes,{flag:'wx',mode:0o400});
 }finally{db.close();}
 expect(info).toBeTruthy();expect(!existsSync(path+'-wal')&&!existsSync(path+'-shm')).toBe(true);
 // The prior DEV22 worker pattern is reused for independent processes, but this new fixture only reads the known original (no submit/replay, no unknown recovery or native act).
 const require=createRequire(import.meta.url),esbuild=createRequire(require.resolve('vite/package.json'))('esbuild'),bundle=join(ev,'a087-read-recover-worker.cjs');
 esbuild.buildSync({entryPoints:[join(R,'a087-read-recover-worker.ts')],bundle:true,platform:'node',format:'cjs',outfile:bundle,alias:{'@shared':join(R,'source','src','shared'),'@main':join(R,'source','src','main'),'@root':join(R,'source')},external:['electron','better-sqlite3']});
 const runtime=process.execPath;expect(runtime.includes('Electron')).toBe(true);const dbModule=require.resolve('better-sqlite3'),base={...info,fixtureRoot:R,userData:data,db:path,databaseModule:dbModule};
 async function work(mode:'missing'|'wrong'|'restored'|'recover-continue'){
  const input=join(ev,mode+'-input.json'),output=join(ev,mode+'-observation.json');writeFileSync(input,JSON.stringify({...base,mode,output},null,2),{flag:'wx',mode:0o600});
  const child=spawn(runtime,[bundle,input],{env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin',HOME:join(R,'home-test'),TMPDIR:join(R,'tmp'),ELECTRON_RUN_AS_NODE:'1'},stdio:['ignore','pipe','pipe']});let out='',err='';child.stdout!.on('data',b=>out+=b);child.stderr!.on('data',b=>err+=b);
  const ended=await new Promise<{code:number|null;signal:string|null;error?:string}>(res=>{child.once('error',e=>res({code:null,signal:null,error:String(e)}));child.once('close',(code,signal)=>res({code,signal}));});workerLog.push({mode,pid:child.pid,args:[runtime,bundle,input],...ended,stdout:out,stderr:err});write('child-processes.json',workerLog);
  expect(ended).toEqual({code:0,signal:null});expect(existsSync(output)).toBe(true);const observed=JSON.parse(readFileSync(output,'utf8'));expect(observed.pid).toBe(child.pid);return observed;
 }
 const physical=info.artifact.path,backup=join(outer,'a087-known-exact-original.bin');expect(realpathSync(physical)).toBe(physical);expect(physical.startsWith(data+'/bot-work-content/objects/')).toBe(true);expect(!existsSync(backup)).toBe(true);renameSync(physical,backup);let missing:any,wrong:any,restored:any,continued:any,createdWrong=false;
 try{
  expect(sha(readFileSync(backup))).toBe(info.artifact.sha256);missing=await work('missing');expect(missing.readRejected).toBe(true);
  const bad=Buffer.from(readFileSync(backup));bad[0]^=1;expect(sha(bad)).not.toBe(info.artifact.sha256);writeFileSync(physical,bad,{flag:'wx',mode:0o400});createdWrong=true;wrong=await work('wrong');expect(wrong.readRejected).toBe(true);expect(wrong.physicalSHA256).toBe(sha(bad));expect(wrong.physicalBytes).toBe(info.artifact.bytes);
 }finally{
  if(createdWrong){expect(sha(readFileSync(physical))).not.toBe(info.artifact.sha256);unlinkSync(physical);}if(!existsSync(physical)&&existsSync(backup)){expect(sha(readFileSync(backup))).toBe(info.artifact.sha256);renameSync(backup,physical);}
 }
 expect(!existsSync(backup)).toBe(true);expect(sha(readFileSync(physical))).toBe(info.artifact.sha256);expect(String(statSync(physical).ino)).toBe(info.artifact.inode);
 restored=await work('restored');expect(restored.ref).toEqual(info.artifact.ref);expect(restored.sameKnownKeyReadOnly).toBe(true);
 continued=await work('recover-continue');expect(continued.sameWorkContinued).toBe(true);expect(continued.currentState).toBe('running');expect(continued.noAdditionalBusinessOrNativeEffect).toBe(true);expect(continued.originalFilesAndRecordsUnchanged).toBe(true);
 expect(!existsSync(path+'-wal')&&!existsSync(path+'-shm')).toBe(true);write('A087-private-fixture-ready.json',{fixtureRoot:data,db:path,scope:info.scope,runScope:info.runScope,originalArtifact:info.artifact,originalRequirement:info.requirement,plan:info.plan,preparedControlledSource:info.prep,formalControlledSource:info.formal,attempt:info.attempt,missing,wrong,restored,continued,workerLog,physicalDBClosed:true,originalBytesRestored:true,noDriverOrSupplierInvocations:true,noAppLaunched:true,explicitNativeQualificationAbsent:true,expectedActualApp:'Original same Work startup running→awaiting-continue (R09); actual current native qualification/launch authority absent, real continuation must refuse and issue nothing. Observe exact original V1; no new Task/attempt, artifact or unknown. True positive I is local test-only authority.'});
},90000);
