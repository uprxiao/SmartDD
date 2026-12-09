import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ windows: [] as any[], views: [] as any[], nextLoad: null as null | (() => Promise<void>) }));
vi.mock('./icon', () => ({ appIcon: '' }));
vi.mock('electron', () => ({
  app: { quit: vi.fn() },
  nativeTheme: { shouldUseDarkColors: false },
  BaseWindow: class extends EventEmitter {
    contentView = { children: [] as any[], addChildView: (view: any) => { this.contentView.children = this.contentView.children.filter(v => v !== view); this.contentView.children.push(view); }, removeChildView: (view:any)=>{this.contentView.children=this.contentView.children.filter(v=>v!==view);}};
    visible = false;
    minimized = false;
    destroyed = false;
    constructor() { super(); native.windows.push(this); }
    isDestroyed() { return this.destroyed; }
    isVisible() { return this.visible; }
    isMinimized() { return this.minimized; }
    restore() { this.minimized=false;this.visible=true;this.emit('restore'); }
    show() { if (!this.visible) { this.visible = true; this.emit('show'); } }
    hide() { this.visible = false; }
    getContentBounds() { return { x: 0, y: 0, width: 1400, height: 900 }; }
    setBackgroundColor() {}
    destroy() { if (!this.destroyed) { this.destroyed = true; this.emit('closed'); } }
  },
  WebContentsView: class {
    webContents: any;
    bounds = vi.fn();
    constructor() {
      const wc = new EventEmitter() as any;
      wc.mainFrame = { url: '' };
      wc.destroyed = false;
      wc.isDestroyed = () => wc.destroyed;
      wc.send = vi.fn();
      wc.close = vi.fn(() => { wc.destroyed = true; wc.emit('destroyed'); });
      const load = async (url: string) => {
        wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url });
        const pending = native.nextLoad; native.nextLoad = null;
        if (pending) await pending();
        wc.mainFrame.url = url;
        wc.emit('did-finish-load');
      };
      wc.loadURL = vi.fn(load);
      wc.loadFile = vi.fn((path: string) => load(new URL('file://' + path).href));
      this.webContents = wc;
      native.views.push(this);
    }
    setBounds(value: unknown) { this.bounds(value); }
    setBackgroundColor() {}
  },
}));
import { createMainWindow, ensureMainWindow, getMainWindow, getMainWindowContents, isMainRenderer, showMainWindow } from './window';
import { getMainShellIdentity, mainWindowForContents, observeMainShell } from './window-host';


afterEach(()=>{
  for(const win of native.windows.splice(0))win.destroy();
  native.views.splice(0);native.nextLoad=null;vi.unstubAllEnvs();
});

// Actual production Work/plan/launch/controller/guard on one private SQLite.
// Electron lifecycle here is the existing repo test substitute, NOT true App/S.
// All data and model/terminal carrier are isolated inert controlled history.
import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runBundledMigrations} from '../db/migrations';
import {BotConfigurationService} from '../core/bots/configuration-service';
import {BotTeamService} from '../core/bots/team-service';
import {BotWorkService} from '../core/bots/work-service';
import {BotActorService} from '../core/bots/actor-service';
import {BotPlanService} from '../core/bots/plan-service';
import {BotLaunchService} from '../core/bots/launch-service';
import {BotContentStore,botCanonicalDigest} from '../core/bots/content-store';
import {BotArtifactRepository} from '../core/bots/artifact-repository';
import {BotAttemptService} from '../core/bots/attempt-service';
import {BotEvidenceService} from '../core/bots/evidence-service';
import {BotQualityService} from '../core/bots/quality-service';
import {BotAdmissionService} from '../core/bots/admission-service';
import {BotBudgetService} from '../core/bots/budget-service';
import {M14ManagedTurnBudget} from '../core/bots/m14-budget-authority';
import {BotWorkControl} from '../core/bots/work-control';
import {DirectoryQueue} from '../core/agent/directory-queue';
import {AgentStore} from '../core/agent/agent-store';
import {createBotWorkController} from '../core/bots/work-controller';
import {createBotTeamController} from '../core/bots/team-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {botLaunchCheckKeys} from '@shared/bot-work';
import type {BotConfigInput} from '@shared/bot-config';

const ROOT='/private/tmp/willyou-dev72-a017-I.oDc4oI';
const sha=(x:string)=>createHash('sha256').update(x).digest('hex');
it('A017 exact local production history reopen/authorized original continue/archive and normal trusted shell lifecycle defense (not S)',async()=>{
 const root=realpathSync(process.env.A017_ROOT??'/never');expect(root).toBe(ROOT);expect(realpathSync(process.env.TMPDIR??'/never')).toBe(root+'/tmp');
 const data=join(root,'userData');expect(existsSync(data)).toBe(false);mkdirSync(data,{mode:0o700});
 const profileId=randomUUID(),active=new Set<string>(),now=Date.now,monotonic=()=>Number(process.hrtime.bigint()/1000000n),acceptedControlled:any[]=[];
 let db:Database.Database|undefined,allowAccept:string|null=null;
 const count=(sql:string,...args:any[])=>Number(db!.prepare(sql).pluck().get(...args));
 function services(){
  const sqlite=db!;const works=new BotWorkService(sqlite,join(data,'bot-work-content'),{now,monotonic}),bots=new BotConfigurationService(sqlite,join(data,'bot-content'),{now}),teams=new BotTeamService(bots,now,undefined,works.clock),store=new AgentStore(sqlite);
  const actors=new BotActorService(works,teams,a=>active.has(a.runId),now),plans=new BotPlanService(works,teams,actors,now);
  const content=new BotContentStore(sqlite,join(data,'bot-work-content')),artifacts=new BotArtifactRepository(sqlite,content,plans),attempts=new BotAttemptService(works,actors,plans,content,artifacts),evidence=new BotEvidenceService(attempts,artifacts),quality=new BotQualityService(attempts,artifacts,evidence,actors,plans);
  const budget=new BotBudgetService(works,new M14ManagedTurnBudget(store)),admissions=new BotAdmissionService(store,new DirectoryQueue(store),actors,plans,attempts,quality,budget,'a017-no-resource-authority-controlled-history');
  const launch=new BotLaunchService(works,teams,{
   inspect:context=>{
    const plan=plans.checkForLaunch(context);expect(plan.state).toBe('verified');
    return {executionFactsDigest:botCanonicalDigest({fixture:'A017 controlled history only (not actual native qualification)',work:context.work.workId}),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?plan:{key,state:'verified',expected:'Only inert prior controlled history',actual:'No actual provider/native/project grant',evidence:[{id:'a017-controlled-'+key,digest:botCanonicalDigest(['a017-controlled',key])}]})};
   },
   accept:(context,runId,snapshotId)=>{if(allowAccept!==context.work.workId)throw Error('Only explicitly selected controlled history may be accepted; never execution');plans.sealForRun(context,runId);acceptedControlled.push({workId:context.work.workId,runId,snapshotId});}
  });
  return {works,bots,teams,store,actors,plans,launch,quality,admissions};
 }
 const noIssue=()=>{for(const sql of ['SELECT count(*) FROM bot_execution_attempts','SELECT count(*) FROM bot_admissions','SELECT count(*) FROM bot_budget_operations','SELECT count(*) FROM agent_delegations','SELECT count(*) FROM agent_directory_queue','SELECT count(*) FROM app_secrets','SELECT count(*) FROM ai_providers','SELECT count(*) FROM bot_native_profile_probes',"SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')",'SELECT count(*) FROM capability_runs WHERE ended_at IS NULL'])expect(count(sql),sql).toBe(0);expect(active.size).toBe(0);};
 const row=(id:string)=>db!.prepare('SELECT * FROM bot_launch_preparations WHERE id=?').get(id);
 const originalTables=['bot_launch_preparations','bot_works','bot_requirement_revisions','bot_work_confirmations','bot_plan_revisions','bot_plan_heads','bot_team_execution_snapshots','bot_work_runs','bot_work_events','bot_work_decisions','bot_work_actor_bindings','bot_teams','bot_instances','bot_instance_revisions','agent_tasks','tasks','agent_turns','capability_runs','bot_admissions','bot_budget_operations','bot_execution_attempts','agent_delegations','agent_directory_queue','bot_launch_clock'];
 const snapshot=()=>Object.fromEntries(originalTables.map(t=>[t,botCanonicalDigest(db!.prepare('SELECT * FROM '+t+' ORDER BY rowid').all())]));
 let s:ReturnType<typeof services>;
 type Scope={projectId:string;teamId:string;workId:string;origin:{kind:'group',groupId:string}};
 const currentWork=(scope:Scope)=>s.works.getWork(scope);
 const prepVoucher=(scope:Scope,p:ReturnType<BotLaunchService['prepareWork']>)=>({...scope,clientRequestId:p.clientRequestId,prepareId:p.prepareId,intentDigest:p.intentDigest});
 const runMeta:any[]=[];
 function finishHistory(scope:Scope,p:ReturnType<BotLaunchService['prepareWork']>){
  noIssue();
  const rid=p.run!.id,control=new BotWorkControl(s.works,s.plans,s.admissions,s.quality,{canContinue:()=>({ready:false as const,reason:'No controlled historical native execution'}),verifyCancellation:(runId,decisionId)=>{expect(runId).toBe(rid);noIssue();expect(count("SELECT count(*) FROM bot_work_decisions WHERE id=? AND work_run_id=? AND action='cancel'",decisionId,runId)).toBe(1);return {receiptId:'a017-controlled-never-issued-'+decisionId,digest:botCanonicalDigest({runId,decisionId,controlled:true,issued:0,admissions:0})};},verifyDelivery:()=>null},now);
  const decision=control.decide({projectId:scope.projectId,teamId:scope.teamId,workId:scope.workId,workRunId:rid,clientRequestId:randomUUID(),expectedVersion:p.run!.version,action:'cancel',reason:'Finalize inert test-only history; explicit zero issued and no native execution'});
  expect(decision.pendingDrain).toBe(true);expect(control.finalizeCancellation(rid,decision.id).state).toBe('cancelled');
  const original=s.launch.getLaunchReceipt({...scope,clientRequestId:p.clientRequestId})!;expect(original.state).toBe('accepted');expect(original.receipt).toEqual(p.receipt);expect(original.run?.id).toBe(rid);expect(original.run?.state).toBe('cancelled');return {original,decision};
 }
 try{
  db=new Database(join(data,'smartdd.db'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
  s=services();
  db.prepare('INSERT INTO ai_profiles (id,name,runner,created_at,updated_at) VALUES(?,?,?,?,?)').run(profileId,'A017 inert controlled history profile — no native/provider','codex',now(),now());
  const cfg:BotConfigInput={name:'A017 合成负责人',description:'Controlled local history only',avatar:{kind:'initials',color:'#557766'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId,model:'a017-unavailable-inert-fixture',effort:'high'},skills:[],soul:'Only exact inert historical receipts.',scope:'No external/project tools or actual execution.',sop:'Preserve original histories.'};
  const templates=[s.bots.createTemplate({config:cfg}),s.bots.createTemplate({config:{...cfg,name:'A017 合成作者',roleKeys:['author']}})];
  function project(label:string){
   const projectId=randomUUID(),dirId=randomUUID(),cwd=join(root,'project-'+label);mkdirSync(cwd,{mode:0o700});writeFileSync(join(cwd,'README.md'),'Synthetic A017 history fixture; no project operation.',{mode:0o600});
   db!.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'A017 controlled project '+label,now(),now());
   db!.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(dirId,projectId,cwd,now(),now());
   const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
   const team=s.teams.createTeam({projectId,name:'A017 team '+label,source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
   return {label,projectId,dirId,cwd,team,lead:team.members.find(m=>m.revision.config.roleKeys.includes('lead'))!,author:team.members.find(m=>m.revision.config.roleKeys.includes('author'))!};
  }
  const p1=project('P1'),p2=project('P2');
  function prepare(label:string,p:ReturnType<typeof project>){
   const origin={kind:'group' as const,groupId:p.team.groupId};
   const draft=s.works.createDraft({projectId:p.projectId,teamId:p.team.id,origin,clientRequestId:randomUUID(),directoryId:p.dirId,requirement:{title:'A017 '+label,markdown:'Only inert controlled history evidence, no actual execution.',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'A sole synthetic document contract'}],attachments:[]}});
   const scope:Scope={workId:draft.id,projectId:p.projectId,teamId:p.team.id,origin};
   const work=s.works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
   const taskId=s.store.createTask({projectId:p.projectId,dirId:p.dirId,cwd:p.cwd,title:'A017 inert historic source '+label,selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
   const stateRoot=join(root,'controlled-state-'+label);mkdirSync(stateRoot,{mode:0o700});
   const binding=s.store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:stateRoot,cwd_identity:p.cwd});
   s.store.confirmNative(binding,'controlled-history-'+taskId);
   const runId=randomUUID(),generation=s.store.nextGeneration(binding);
   s.store.insertRun({runId,taskId,projectId:p.projectId,driverId:'codex-app-server',bindingId:binding,generation,owner:{instanceId:'a017-controlled-local-carrier',pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
   s.store.attachRunProcess(runId,taskId,process.pid,null);
   const q=s.store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Controlled local history only',sourceKind:'system'}),turnId=q.turn.turn_id;
   s.store.dispatchTurn(turnId,runId);s.store.startTurn(turnId,'controlled-turn-'+label);active.add(runId);
   const {origin:_,...base}=scope;s.actors.register({...base,instanceId:p.lead.id,instanceRevisionId:p.lead.revision.id,taskId,context:{phase:'preparation'}});
   const document={requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'Inert history'}],entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:p.author.id,roleKey:'author',goal:'Inert private document fixture only',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'a017-controlled-history-only',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'No actual execution, exact history only'}],failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'block'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'Private controlled history',baseRevisionId:null,revisionReason:null};
   const plan=s.plans.submitPlan({taskId,runId,turnId},{workId:scope.workId,clientRequestId:randomUUID(),document});expect(plan.state).toBe('validated');expect(plan.digest).toBeTruthy();
   const input={...scope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest!},previousRejectedReceiptId:null};
   const prepared=s.launch.prepareWork(input);expect(prepared.state).toBe('prepared');
   s.store.endTurn(turnId,'completed');s.store.finishRun(runId,taskId,'stopped',null);active.delete(runId);
   runMeta.push({label,taskId,runId,turnId,actualNative:false,terminal:true});
   return {label,scope,input,prepared,settle:prepVoucher(scope,prepared),planId:plan.id};
  }
  const A=prepare('A original prepared for legitimate continue',p1),B=prepare('B original withdrawn rejection',p1),C=prepare('C original accepted history',p1),D=prepare('D separate team original preparation for archive',p2);
  const bRejected=s.launch.withdrawPreparation(B.settle);expect(bRejected.state).toBe('rejected');expect(bRejected.receipt?.reason).toBe('withdrawn');
  allowAccept=C.scope.workId;const cAccepted=s.launch.acceptWork(C.settle);allowAccept=null;expect(cAccepted.state).toBe('accepted');const cTerminal=finishHistory(C.scope,cAccepted).original;
  expect(count('SELECT count(*) FROM bot_work_runs')).toBe(1);expect(count('SELECT count(*) FROM bot_launch_preparations')).toBe(4);noIssue();
  const before={A:row(A.prepared.prepareId),B:row(B.prepared.prepareId),C:row(C.prepared.prepareId),D:row(D.prepared.prepareId)};
  const ids={A:{scope:A.scope,request:A.prepared.clientRequestId,prepare:A.prepared.prepareId},B:{scope:B.scope,request:B.prepared.clientRequestId,prepare:B.prepared.prepareId},C:{scope:C.scope,request:C.prepared.clientRequestId,prepare:C.prepared.prepareId},D:{scope:D.scope,request:D.prepared.clientRequestId,prepare:D.prepared.prepareId}};
  // Real independent database connection, same exact physical file. No frontend key
  // used in discovery; read history first, then exact original anchor from receipt.
  db.close();db=new Database(join(data,'smartdd.db'));db.pragma('foreign_keys=ON');s=services();
  const shellFile=join(root,'inert-shell.html');writeFileSync(shellFile,'<!doctype html><title>A017 mock owned shell</title>');vi.stubEnv('ELECTRON_RENDERER_URL',pathToFileURL(shellFile).href);
  const oldRoot=await createMainWindow(),oldContents=getMainWindowContents()!;const oldEvent={sender:oldContents,senderFrame:oldContents.mainFrame};expect(isMainRenderer(oldEvent)).toBe(true);
  const handlers=new Map<string,Function>();
  registerRPCRouter({botWorks:createBotWorkController(s.works,s.launch,isMainRenderer),botTeams:createBotTeamController(s.teams,isMainRenderer)},{handle:(k:string,fn:Function)=>handlers.set(k,fn)} as any);
  const invoke=(event:unknown,ns:string,input:unknown)=>handlers.get(ns)!(event,input);
  const listScope=(scope:Scope)=>({projectId:scope.projectId,teamId:scope.teamId,origin:scope.origin});
  const first=Object.fromEntries([A,B,C,D].map(w=>[w.label,invoke(oldEvent,'botWorks.launchHistory',w.scope)])) as any;
  expect(first[A.label]).toEqual([A.prepared]);expect(first[B.label]).toEqual([bRejected]);expect(first[C.label]).toEqual([cTerminal]);expect(first[D.label]).toEqual([D.prepared]);
  const workList=invoke(oldEvent,'botWorks.list',listScope(A.scope)) as any[];expect(new Set(workList.map(w=>w.id))).toEqual(new Set([A.scope.workId,B.scope.workId,C.scope.workId]));
  // Legitimate previous prepared discovered from persisted history, exact same receipt.
  const persistedA=first[A.label][0];expect(invoke(oldEvent,'botWorks.get',A.scope).id).toBe(A.scope.workId);
  expect(invoke(oldEvent,'botWorks.launchReceipt',{...A.scope,clientRequestId:persistedA.clientRequestId})).toEqual(A.prepared);
  allowAccept=A.scope.workId;const aAccepted=invoke(oldEvent,'botWorks.accept',prepVoucher(A.scope,persistedA));allowAccept=null;expect(aAccepted.state).toBe('accepted');expect(aAccepted.prepareId).toBe(A.prepared.prepareId);expect(aAccepted.clientRequestId).toBe(A.prepared.clientRequestId);expect(aAccepted.run.id).not.toBe(cTerminal.run!.id);
  expect(invoke(oldEvent,'botWorks.accept',prepVoucher(A.scope,persistedA))).toEqual(aAccepted);expect(count('SELECT count(*) FROM bot_work_runs')).toBe(2);noIssue();
  // Old previously authorized, exact in-scope D request anchors captured before normal
  // lifecycle. The source is a fixture mock object, no actual unauthorized page,
  // recipient, browser, process or resource is contacted.
  const dOld=invoke(oldEvent,'botWorks.launchHistory',D.scope)[0],dOldSettle=prepVoucher(D.scope,dOld);
  expect(dOld).toEqual(D.prepared);
  const beforeLoss=snapshot();
  oldRoot.destroy();const nextRoot=await createMainWindow(),newContents=getMainWindowContents()!,newEvent={sender:newContents,senderFrame:newContents.mainFrame};
  expect(nextRoot).not.toBe(oldRoot);expect(newContents).not.toBe(oldContents);expect(isMainRenderer(oldEvent)).toBe(false);expect(isMainRenderer(newEvent)).toBe(true);
  const deny:string[]=[];
  for(const [ns,input] of [['botWorks.list',listScope(D.scope)],['botWorks.get',D.scope],['botWorks.launchHistory',D.scope],['botWorks.launchReceipt',{...D.scope,clientRequestId:dOld.clientRequestId}],['botWorks.accept',dOldSettle]] as const){
   expect(()=>invoke(oldEvent,ns,input),ns).toThrow('仅可信主界面');deny.push(ns);
  }
  expect(snapshot()).toEqual(beforeLoss);noIssue();expect(count('SELECT count(*) FROM bot_work_runs')).toBe(2);expect(row(D.prepared.prepareId)).toEqual(before.D);
  expect(invoke(newEvent,'botWorks.launchHistory',D.scope)).toEqual([D.prepared]);
  // Legitimate authorized user/team archive is a separate actual execution
  // revoke; same authorized user's readable original history remains by design.
  const teamNow=invoke(newEvent,'botTeams.team',{projectId:p2.projectId,teamId:p2.team.id});
  const archived=invoke(newEvent,'botTeams.setTeamArchived',{projectId:p2.projectId,teamId:p2.team.id,expectedTeamRevision:teamNow.configRevision,archived:true});expect(archived.state).toBe('archived');
  const post=s.launch.getLaunchReceipt({...D.scope,clientRequestId:dOld.clientRequestId})!;expect(post.state).toBe('rejected');expect(post.receipt?.reason).toBe('team-archived');expect(post.prepareId).toBe(D.prepared.prepareId);expect(post.run).toBeNull();
  expect(invoke(newEvent,'botWorks.launchHistory',D.scope)).toEqual([post]);
  expect(invoke(newEvent,'botWorks.launchReceipt',{...D.scope,clientRequestId:dOld.clientRequestId})).toEqual(post);
  expect(invoke(newEvent,'botWorks.accept',dOldSettle)).toEqual(post); // no new Run, historical rejected receipt is readable
  expect(()=>invoke(oldEvent,'botWorks.accept',dOldSettle)).toThrow('仅可信主界面');
  const dAfter=row(D.prepared.prepareId) as any,dBefore=before.D as any;
  for(const k of ['id','work_id','client_request_id','input_json','candidate_json','candidate_digest','checks_json','expected_config_digest','intent_digest','prepared_at','expires_at'])expect(dAfter[k],k).toEqual(dBefore[k]);
  expect(row(B.prepared.prepareId)).toEqual(before.B);expect(row(C.prepared.prepareId)).toEqual(before.C);expect(s.launch.getLaunchReceipt({...B.scope,clientRequestId:B.prepared.clientRequestId})).toEqual(bRejected);expect(s.launch.getLaunchReceipt({...C.scope,clientRequestId:C.prepared.clientRequestId})).toEqual(cTerminal);
  expect(count('SELECT count(*) FROM bot_launch_preparations')).toBe(4);expect(count('SELECT count(*) FROM bot_work_runs')).toBe(2);noIssue();
  const aTerminal=finishHistory(A.scope,aAccepted).original;expect(aTerminal.receipt).toEqual(aAccepted.receipt);expect(aTerminal.run?.state).toBe('cancelled');
  expect(count('SELECT count(*) FROM bot_work_runs WHERE ended_at IS NULL')).toBe(0);expect(count("SELECT count(*) FROM bot_launch_preparations WHERE state='prepared'")).toBe(0);noIssue();
  const actual={kind:'A017 local I actual Work/SQLite and exact current trusted shell guard with native lifecycle substitute; NO real S, Native qualification, provider, App',root,data,workerPid:process.pid,ids,initial:{prepared:A.prepared,rejected:bRejected,accepted:cTerminal,dPrepared:D.prepared},reopenedHistories:first,actualSameKeyAuthorizedContinue:aAccepted,afterLegitimateDisposalHistory:aTerminal,oldContextGuard:{oldOriginallyTrusted:true,oldAfterLifecycleTrusted:false,newCurrentTrusted:true,deny,beforeAfterAllDomainExact:true},actualOrdinaryTeamArchive:{teamId:p2.team.id,archivedState:archived.state,originalPendingPreservedInput:true,terminal:post,authorizedHistoryStillReadable:true,authorizedOldAcceptSameRejected:true},beforeRawPreparations:before,afterRawPreparations:{A:row(A.prepared.prepareId),B:row(B.prepared.prepareId),C:row(C.prepared.prepareId),D:row(D.prepared.prepareId)},acceptedControlled,runMeta,newActualIssue:0,attempts:0,providerCalls:0,appLaunches:0,nativeProcesses:0,workRunCount:2,nonTerminalWorkRuns:0,preparations:4};
  writeFileSync(join(root,'evidence/A017-local-I.json'),JSON.stringify(actual,null,2)+'\n',{mode:0o600});
 }finally{
  allowAccept=null;
  if(db?.open){db.close();}
  writeFileSync(join(root,'cleanup-original.json'),JSON.stringify({workerPid:process.pid,databaseClosed:!db?.open,walExists:existsSync(join(data,'smartdd.db-wal')),shmExists:existsSync(join(data,'smartdd.db-shm')),activeControlledSources:active.size,osNativeProcesses:0,actualApps:0,providerCalls:0},null,2)+'\n',{mode:0o600});
 }
},40000);
