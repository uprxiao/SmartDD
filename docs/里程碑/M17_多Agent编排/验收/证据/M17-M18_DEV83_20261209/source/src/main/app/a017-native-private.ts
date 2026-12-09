import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {app,ipcMain,type IpcMainInvokeEvent} from 'electron';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,realpathSync,writeFileSync,readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ensureMainWindow,getMainWindowContents,isMainRenderer,markAppQuitting} from './window';
import {getMainShellIdentity,observeMainShell} from './window-host';
import {runBundledMigrations} from '../db/migrations';
import {BotConfigurationService} from '../core/bots/configuration-service';
import {BotTeamService} from '../core/bots/team-service';
import {BotWorkService} from '../core/bots/work-service';
import {BotActorService} from '../core/bots/actor-service';
import {BotPlanService} from '../core/bots/plan-service';
import {BotLaunchService} from '../core/bots/launch-service';
import {botCanonicalDigest} from '../core/bots/content-store';
import {AgentStore} from '../core/agent/agent-store';
import {createBotWorkController} from '../core/bots/work-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {botLaunchCheckKeys} from '@shared/bot-work';
import type {BotConfigInput} from '@shared/bot-config';
import {MacProcessIdentityReader} from '../core/applications/process-identity';

const root=realpathSync(process.env.A017_NATIVE_ROOT??'/never');
assert(root.startsWith('/private/tmp/willyou-bot-development.g3HVpS/DEV83-A017-native.')&&dirname(root)==='/private/tmp/willyou-bot-development.g3HVpS');
assert.equal(realpathSync(process.env.HOME??'/never'),join(root,'home'));
assert.equal(realpathSync(process.env.TMPDIR??'/never'),join(root,'tmp'));
const data=join(root,'userData');assert(!existsSync(data));mkdirSync(data,{mode:0o700});app.setPath('userData',data);app.setName('A017 Own Lifecycle Test');
const evidence=join(root,'evidence'),helper='/private/tmp/willyou-bot-development.g3HVpS/DEV80-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity';
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(readFileSync(helper)),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
const processes=new MacProcessIdentityReader(helper);
const report:any={case:'M17-A017 real Electron native lifecycle original read request only',scope:'Private controlled prepared history, actual original Electron event and production guard; no new stale request, no accepted effect/model/vendor/daily app',root,data,actualProviderCalls:0,actualNativeModelProcesses:0,actualAcceptRequests:0,steps:[],changes:[],errors:[]};
const save=()=>writeFileSync(join(evidence,'result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
const deferred=<T>()=>{let resolve!:(x:T)=>void,reject!:(x:unknown)=>void;const promise=new Promise<T>((r,j)=>{resolve=r;reject=j});return {promise,resolve,reject};};
async function withTimeout<T>(p:Promise<T>,label:string,ms=12000){let timer:ReturnType<typeof setTimeout>|undefined;try{return await Promise.race([p,new Promise<T>((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out')),ms);})]);}finally{if(timer)clearTimeout(timer)}}
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
let db:Database.Database|undefined,mainWin:Awaited<ReturnType<typeof ensureMainWindow>>|undefined;
let releasePending=()=>{};
const tick=(id:string,actual:unknown)=>{report.steps.push({id,state:'observed-pass',actual});save();};
async function run(){
 await app.whenReady();
 assert.equal(app.getPath('userData'),data);
 const pid=process.pid,birth=processes.read(pid);assert(birth);report.appOwner=birth;
 db=new Database(join(data,'smartdd.db'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const now=Date.now,mono=()=>Number(process.hrtime.bigint()/1000000n),active=new Set<string>();
 const works=new BotWorkService(db,join(data,'bot-work-content'),{now,monotonic:mono});
 const bots=new BotConfigurationService(db,join(data,'bot-content'),{now}),teams=new BotTeamService(bots,now,undefined,works.clock),store=new AgentStore(db);
 const actors=new BotActorService(works,teams,a=>active.has(a.runId),now),plans=new BotPlanService(works,teams,actors,now);
 let acceptEffectCount=0;
 const launch=new BotLaunchService(works,teams,{
  inspect:context=>{const p=plans.checkForLaunch(context);assert.equal(p.state,'verified');return {executionFactsDigest:botCanonicalDigest('A017 controlled inert prepared history only'),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?p:{key,state:'verified',expected:'inert controlled local prepared history only',actual:'no native qualification or real execution',evidence:[{id:'a017-test-'+key,digest:botCanonicalDigest(key)}]})}},
  accept:()=>{acceptEffectCount++;throw Error('No acceptance or execution is within this read-only fixture');}
 });
 const profileId=randomUUID(),projectId=randomUUID(),dirId=randomUUID(),cwd=join(root,'project');mkdirSync(cwd,{mode:0o700});writeFileSync(join(cwd,'README.md'),'One synthetic local note, no external operation.\n');
 db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'A017 Synthetic Ordinary Project',now(),now());
 db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(dirId,projectId,cwd,now(),now());
 db.prepare('INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES(?,?,?,?,?)').run(profileId,'A017 inert local profile','codex',now(),now());
 const config:BotConfigInput={name:'A017 Synthetic Lead',description:'Only read-only synthetic history',avatar:{kind:'initials',color:'#557766'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId,model:'a017-inert-no-provider',effort:'high'},skills:[],soul:'Preserve exact inert history',scope:'No tools or external operations',sop:'Read original receipt only'};
 const leadTemplate=bots.createTemplate({config}),authorTemplate=bots.createTemplate({config:{...config,name:'A017 Synthetic Author',roleKeys:['author']}});
 const slots=[leadTemplate,authorTemplate].map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
 const team=teams.createTeam({projectId,name:'A017 Synthetic Team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
 const lead=team.members.find(m=>m.revision.config.roleKeys.includes('lead'))!,author=team.members.find(m=>m.revision.config.roleKeys.includes('author'))!;
 const origin={kind:'group' as const,groupId:team.groupId};
 const draft=works.createDraft({projectId,teamId:team.id,origin,clientRequestId:randomUUID(),directoryId:dirId,requirement:{title:'A017 original pending history',markdown:'Private inert original prepared request only.',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'Read original history'}],attachments:[]}});
 const scope={projectId,teamId:team.id,workId:draft.id,origin};
 const work=works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
 // Explicit controlled historical planning carrier. No model or native process.
 const taskId=store.createTask({projectId,dirId,cwd,title:'A017 controlled planning history',selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
 const stateRoot=join(root,'controlled-state');mkdirSync(stateRoot,{mode:0o700});
 const binding=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:stateRoot,cwd_identity:cwd});
 store.confirmNative(binding,'controlled-history-'+taskId);
 const originalRun=randomUUID();store.insertRun({runId:originalRun,taskId,projectId,driverId:'codex-app-server',bindingId:binding,generation:store.nextGeneration(binding),owner:{instanceId:'a017-controlled-history',pid,startedAt:birth.startedAt},launchPlanHash:botCanonicalDigest(taskId)});
 // Only a controlled fixture's own local host identity for the inert prior record; not a native/model qualification.
 store.attachRunProcess(originalRun,taskId,pid,birth.startedAt);
 const turn=store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Local inert history preparation',sourceKind:'system'}).turn;
 store.dispatchTurn(turn.turn_id,originalRun);store.startTurn(turn.turn_id,'controlled-history-turn');active.add(originalRun);
 actors.register({projectId,teamId:team.id,workId:work.id,instanceId:lead.id,instanceRevisionId:lead.revision.id,taskId,context:{phase:'preparation'}});
 const document={requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'Inert history'}],entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:author.id,roleKey:'author',goal:'Read original history only',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'a017-controlled-history-only',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'Inert history only'}],failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'block'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'Original local prepared history only',baseRevisionId:null,revisionReason:null};
 const plan=plans.submitPlan({taskId,runId:originalRun,turnId:turn.turn_id},{workId:work.id,clientRequestId:randomUUID(),document});assert.equal(plan.state,'validated');assert(plan.digest);
 const prepared=launch.prepareWork({...scope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest},previousRejectedReceiptId:null});
 assert.equal(prepared.state,'prepared');assert.equal(prepared.run,null);
 store.endTurn(turn.turn_id,'completed');store.finishRun(originalRun,taskId,'stopped',null);active.delete(originalRun);
 const safetySQL=["SELECT count(*) FROM bot_work_runs","SELECT count(*) FROM bot_execution_attempts","SELECT count(*) FROM bot_admissions","SELECT count(*) FROM bot_budget_operations","SELECT count(*) FROM agent_delegations","SELECT count(*) FROM agent_directory_queue","SELECT count(*) FROM app_secrets","SELECT count(*) FROM ai_providers","SELECT count(*) FROM bot_native_profile_probes","SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')","SELECT count(*) FROM capability_runs WHERE ended_at IS NULL"];
 const safety=()=>Object.fromEntries(safetySQL.map(q=>[q,Number(db!.prepare(q).pluck().get())]));
 const snapshot=()=>Object.fromEntries((db!.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'bot_launch_clock' ORDER BY name").pluck().all() as string[]).map(t=>{assert(/^[A-Za-z_][A-Za-z_0-9]*$/.test(t));const rows=db!.prepare('SELECT * FROM "'+t+'" ORDER BY rowid').all();return [t,{rows:rows.length,sha256:botCanonicalDigest(rows)}]}));
 const before=snapshot();assert(!Object.values(safety()).some(Boolean));report.prepared={scope,prepareId:prepared.prepareId,clientRequestId:prepared.clientRequestId,state:prepared.state,run:prepared.run};report.before=before;
 const html=join(dirname(__dirname),'renderer','index.html');
 assert(html.startsWith(root+'/source/a017-native-app/'));
 const p=JSON.stringify(scope).replace(/</g,'\\u003c');
 writeFileSync(html,'<!doctype html><html><head><meta charset="utf-8"><title>A017 own inert read</title></head><body><p>Only original read-only history.</p><script type="application/json" id="scope">'+p+'</script><script>const scope=JSON.parse(document.querySelector("#scope").textContent);window.a017History.read(scope).then(v=>{document.body.dataset.observed=String(v.length)}).catch(()=>{document.body.dataset.observed="unavailable"})</script></body></html>');
 assert.equal(process.env.ELECTRON_RENDERER_URL,pathToFileURL(html).href);
 const pending=deferred<{event:IpcMainInvokeEvent;receiptScope:unknown;oldId:number;oldRendererPid:number;oldFrame:{routingId:number;processId:number;url:string};shell:unknown}>();
 const heldDone=deferred<unknown>(),nextDone=deferred<unknown>(),release=deferred<void>();releasePending=()=>release.resolve();
 let count=0;
 const unsubscribe=observeMainShell(c=>{report.changes.push({reason:c.reason,host:c.generation,document:c.documentGeneration,contentsId:c.contents.id});save()});
 const router={botWorks:createBotWorkController(works,launch,isMainRenderer)};
 // Instrument only registration of the existing read-only production
 // procedure. The actual Electron event comes from the ordinary current shell.
 // One authorized read is pending at the transport observer during normal
 // shell disposal. No request is sent from a revoked page; no effect routine
 // is invoked if a stale identity is unexpectedly accepted.
 const registrar={handle(name:string,fn:(e:IpcMainInvokeEvent,...args:any[])=>unknown){
  if(name!=='botWorks.launchHistory')return; // No write/accept channel in this fixture.
  ipcMain.handle(name,async(event,...args)=>{
   assert.deepEqual(args,[scope]);count++;const number=count;
   try{
    assert(isMainRenderer(event));const frame=event.senderFrame!;const oldId=event.sender.id,rendererPid=event.sender.getOSProcessId();
    if(number===1){
     const info={event,receiptScope:args[0],oldId,oldRendererPid:rendererPid,oldFrame:{routingId:frame.routingId,processId:frame.processId,url:frame.url},shell:getMainShellIdentity()};
     pending.resolve(info);
     await release.promise;
     assert(event.sender.isDestroyed());assert.notEqual(getMainWindowContents(),event.sender);
     assert.equal(isMainRenderer(event),false,'No business method will run if old authority unexpectedly persists');
     // The same already lawful read is released once; production read guard
     // must refuse before consulting the Work domain.
     let denial='';try{await fn(event,...args);assert.fail('Original guarded read did not reject');}catch(error){denial=String(error instanceof Error?error.message:error);}
     assert(denial.includes('仅可信主界面'));
     heldDone.resolve({sameActualOriginalEvent:true,formerSenderId:oldId,normalLifecycleDestroyed:true,productionGuard:false,actualReadDenied:denial});
     throw Error('Original read cancelled after source closed');
    }
    assert.equal(number,2);const result=await fn(event,...args);
    assert.deepEqual(result,[prepared]);nextDone.resolve({senderId:oldId,rendererPid,frame:{routingId:frame.routingId,processId:frame.processId,url:frame.url},shell:getMainShellIdentity(),trusted:true,originalHistory:result});return result;
   }catch(error){if(number===1){pending.reject(error);heldDone.reject(error);}else nextDone.reject(error);throw error}
  })
 }};
 registerRPCRouter(router,registrar as any);
 mainWin=await ensureMainWindow();assert(!mainWin.isVisible());
 const observed=await withTimeout(pending.promise,'original actual legitimate IPC pending');
 const old=getMainWindowContents();assert(old&&old===observed.event.sender);assert(isMainRenderer(observed.event));
 assert.equal(old.id,observed.oldId);assert.equal(observed.oldFrame.url,pathToFileURL(html).href);
 const oldProcess=processes.read(observed.oldRendererPid);assert(oldProcess);
 tick('real-current-shell-and-original-pending-read',{sourceWebContents:observed.oldId,frame:observed.oldFrame,shell:observed.shell,actualOwner:oldProcess,scope:observed.receiptScope,originalRequest:prepared.clientRequestId,originalPrepared:prepared.prepareId,actualGuardInitially:true});
 const destroyed=deferred<void>();old.once('destroyed',()=>destroyed.resolve());old.close({waitForBeforeUnload:false});
 await withTimeout(destroyed.promise,'normal original WebContents destruction');assert(old.isDestroyed());assert.equal(getMainWindowContents(),null);
 tick('original-real-native-shell-disposed',{oldWebContents:observed.oldId,oldDestroyed:true,currentTrustedContents:null,oldReadNotForwarded:true,actualGuardAfterClose:isMainRenderer(observed.event)});
 const newWin=await ensureMainWindow();assert.equal(newWin,mainWin);assert(!newWin.isVisible());const fresh=getMainWindowContents();assert(fresh&&fresh!==old&&fresh.id!==observed.oldId);
 release.resolve();const lost=await withTimeout(heldDone.promise,'original guarded read denial');
 tick('same-original-pending-read-denied',lost);
 const next=await withTimeout(nextDone.promise,'new lawful current renderer history');
 const newProcess=processes.read(fresh.getOSProcessId());assert(newProcess);
 tick('new-real-shell-original-history-read',{...next as object,actualOwner:newProcess,retainedOriginalPrepared:true});
 assert.deepEqual(snapshot(),before);assert(!Object.values(safety()).some(Boolean));assert.equal(acceptEffectCount,0);assert.equal(count,2);
 report.after=snapshot();report.safety=safety();report.nativeReadCalls=count;report.actualAcceptanceEffects=acceptEffectCount;report.oldProcess=oldProcess;report.newProcess=newProcess;report.complete=true;save();
 unsubscribe();db.close();db=undefined;
 markAppQuitting();app.quit();
}
run().catch(error=>{report.errors.push(String(error?.stack??error));report.complete=false;save();releasePending();try{db?.close()}catch{};markAppQuitting();app.exit(1)});
