
import {openSync as a060Open,fsyncSync as a060Sync,closeSync as a060Close,lstatSync as a060Stat} from 'node:fs';
const a060SnapTables=['bot_works','bot_work_runs','bot_plan_revisions','bot_work_actor_bindings','bot_execution_attempts','agent_tasks','agent_turns','agent_bindings','capability_runs','bot_admissions','bot_budget_operations','bot_member_queue_order','agent_directory_queue','bot_work_decisions'];
function a060Rows(db:Database.Database){return Object.fromEntries(a060SnapTables.map(t=>[t,db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()]));}
function a060Marker(path:string,body:unknown){writeFileSync(path,JSON.stringify(body,null,2),{flag:'wx'});const fd=a060Open(path,'r');try{a060Sync(fd);}finally{a060Close(fd);}}
function a060Cut(mode:'before'|'authorized'|'dispatch'){
  const f=admissionFixture(),epoch='physical-old-'+process.pid,budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store),()=>timestamp);
  const selected=f.store.task(f.actor.taskId)!;expect(f.store.updateSelection(f.actor.taskId,{model:'sample',effort:'high'},selected.selection_revision).ok).toBe(true);
  const turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:'original-physical-accepted',text:'This exact original payload is retained across a physical cut',sourceKind:'system'}).turn;
  f.policies.set(f.actor.taskId,{kind:'shared-write',ready:true});
  const admissions=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,budget,epoch,f.resource,()=>timestamp);
  const grant=admissions.tryClaim(turn.task_id,turn.turn_id);expect(grant.granted).toBe(true);const original=grant.admission!,queueId=original.resource!.actualQueueId!;
  expect(f.queue.get(queueId)?.state).toBe('active');
  const later=f.pending(f.makeWork('second-dir'),f.leader);
  const other=admissions.tryClaim(later.taskId,later.turnId);expect(other.granted).toBe(false);
  expect(other.admission!.sequence).toBeGreaterThan(original.sequence);
  let nativeRun:string|null=null;
  if(mode!=='before'){
    nativeRun=randomUUID();const binding=f.actor.bindingId;
    // Controlled protocol transport setup only; the actual process is this
    // isolated host worker. No provider/independent CLI is launched or called.
    f.store.insertRun({runId:nativeRun,taskId:turn.task_id,projectId:'project',driverId:'codex-app-server',bindingId:binding,generation:f.store.nextGeneration(binding),owner:{instanceId:epoch,pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(turn.turn_id)});
    f.store.attachRunProcess(nativeRun,turn.task_id,process.pid,null);
    f.queue.bind(queueId,nativeRun);
    expect(admissions.beforeNativeIssue(turn.task_id,turn.turn_id,nativeRun,{model:'sample',effort:'high',tier:'ask'})).toBe(true);
    if(mode==='dispatch')f.store.dispatchTurn(turn.turn_id,nativeRun);
  }
  expect(budget.summary(f.work.id).operations[0].state).toBe(mode==='before'?'reserved':'issued');
  const dbPath=join(f.root,'state.sqlite'),p=a060Stat(dbPath,{bigint:true});
  a060Marker(process.env.WY_A060_MARKER!,{mode,pid:process.pid,ppid:process.ppid,exe:process.execPath,epoch,root:f.root,dbPath,physical:{device:String(p.dev),inode:String(p.ino)},
    runId:f.runId,scope:f.originScope,turn:f.store.inputForTurn(turn.turn_id),original:admissions.listForWork(f.work.id)[0],later,other:other.admission,leaderId:f.leader.id,nativeRun,queueId,rows:a060Rows(f.db),
    qualification:'actual isolated host worker/production SQLite, controlled original bootstrap and scoped adapter/dispatch journal only; no real native invocation/provider/ACL'});
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,30000);throw Error('parent did not terminate exact owned cut process');
}
it('A060 physical before commit barrier',()=>a060Cut('before'),45000);
it('A060 physical authorized commit barrier',()=>a060Cut('authorized'),45000);
it('A060 physical dispatch commit barrier',()=>a060Cut('dispatch'),45000);
it('A060 actual successor private host recovers original admission',()=>{
 const old=JSON.parse(readFileSync(process.env.WY_A060_MARKER!,'utf8')),
  cut=JSON.parse(readFileSync(process.env.WY_A060_DRAIN!,'utf8'));
 expect(cut.exactWorkerPid).toBe(old.pid);expect(cut.psEmpty).toBe(true);expect(old.pid).not.toBe(process.pid);
 const p=a060Stat(old.dbPath,{bigint:true});expect({device:String(p.dev),inode:String(p.ino)}).toEqual(old.physical);
 const db=new Database(old.dbPath);dbs.push(db);db.pragma('foreign_keys=ON');
 const now=()=>timestamp+1000,store=new AgentStore(db),works=new BotWorkService(db,join(old.root,'work-content'),{now,monotonic:()=>1000001}),
  teams=new BotTeamService(new BotConfigurationService(db,join(old.root,'config-content'),{now}),now,undefined,works.clock),
  actors=new BotActorService(works,teams,()=>false,now),plans=new BotPlanService(works,teams,actors,now),
  content=new BotContentStore(db,join(old.root,'work-content'),now),repo=new BotArtifactRepository(db,content,plans),
  attempts=new BotAttemptService(works,actors,plans,content,repo,{authorizeDispatch:()=>false,authorizeAction:()=>false,verifyTerminal:()=>false,authorizeReattempt:()=>false,verifyReattemptReceipt:()=>false},now,store),
  evidence=new BotEvidenceService(attempts,repo,{resolve:()=>{throw Error('no external execution in this test');},verifyRetained:()=>false},now),
  quality=new BotQualityService(attempts,repo,evidence,actors,plans,now),queue=new DirectoryQueue(store),budget=new BotBudgetService(works,new M14ManagedTurnBudget(store),now);
 let controlledDrain=false,controlledContinue=false;
 const resource=new M14BotResourceAuthority(store,queue,{
   inspect:(input,observed)=>{
     const first=input.taskId===old.turn.task_id,kind=first?'shared-write' as const:'private-documents' as const;
     if(!controlledContinue)return {ready:false,reason:'actual native qualification not supplied'};
     return {ready:true,proof:{kind,id:'fixture-policy-'+input.taskId,digest:botCanonicalDigest([input.taskId,kind]),allowedIdentity:directoryIdentity(observed.cwd,first?observed.projectRoots:[observed.cwd]).identity,immutableInputs:!first}};
   },
   drain:(_input,_proof,_runId,id)=>({originalReceiptId:id,originalDigest:botCanonicalDigest(id),actualQueueReleased:controlledDrain,nativeSafe:controlledDrain,descendantsSafe:controlledDrain,businessSafe:controlledDrain,admissionFrozen:controlledDrain}),
 });
 const epoch='physical-successor-'+process.pid,admissions=new BotAdmissionService(store,queue,actors,plans,attempts,quality,budget,epoch,resource,now),
  control=new BotWorkControl(works,plans,admissions,quality,{canContinue:()=>controlledContinue?{ready:true,proof:{receiptId:'controlled-original-proven-non-issue',digest:botCanonicalDigest(old.pid)}}:{ready:false,reason:'unqualified native; no continuation'},verifyCancellation:()=>null,verifyDelivery:()=>null},now);
 expect(a060Rows(db)).toEqual(old.rows);
 const orphaned=store.recoverOrphanRuns(epoch);
 expect(orphaned.map(r=>r.runId)).toEqual(old.nativeRun?[old.nativeRun]:[]);
 const recovery=control.recoverAtStartup();expect(recovery).toEqual({unknown:1,waiting:1});
 expect(control.recoverAtStartup()).toEqual({unknown:0,waiting:0});
 expect(plans.hostRun(old.runId).run.state).toBe('awaiting-continue');
 const original=admissions.listForWork(old.scope.workId)[0],op=original.budgetOperationId!;expect(original).toMatchObject({id:old.original.id,sequence:old.original.sequence,state:'unknown',runId:old.nativeRun});
 expect(queue.get(old.queueId)?.state).toBe('active');expect(admissions.tryClaim(old.later.taskId,old.later.turnId).granted).toBe(false);
 expect(admissions.tryClaim(old.turn.task_id,old.turn.turn_id).granted).toBe(false);
 expect(store.inputForTurn(old.turn.turn_id)?.input_ref).toBe(old.turn.input_ref);
 expect(()=>admissions.release(old.turn.task_id,old.turn.turn_id,'unproved-drain')).toThrow();
 const current=plans.hostRun(old.runId).run;
 const decision={projectId:old.scope.projectId,teamId:old.scope.teamId,workId:old.scope.workId,workRunId:old.runId,clientRequestId:'physical-explicit-continue',expectedVersion:current.version,action:'continue',reason:'Original exact accepted continuation'};
 expect(()=>control.decide(decision)).toThrow(/unqualified/);
 let details:Record<string,unknown>={};
 if(old.mode==='before'){
   const never=originalM14NeverIssued(store,old.turn.task_id,old.turn.turn_id)!;expect(never.turn).toEqual(old.turn);expect(budget.settle(op,never.receiptId).state).toBe('cancelled');
   expect(()=>admissions.release(old.turn.task_id,old.turn.turn_id,never.receiptId)).toThrow();
   // Only for this deliberately bounded host-only test: exact killed own
   // process, no native child/send in before-boundary. Real provider drain
   // remains unqualified; use explicit controlled positive proof separately.
   controlledDrain=true;expect(queue.release(old.queueId,{nativeExited:true,descendantsDrained:true,businessDrained:true,admissionFrozen:true})).toBe(true);
   expect(admissions.release(old.turn.task_id,old.turn.turn_id,never.receiptId).state).toBe('released');
   expect(admissions.tryClaim(old.turn.task_id,old.turn.turn_id).granted).toBe(false);
   controlledContinue=true;const accepted=control.decide(decision);
   const wake=admissions.listForWork(old.scope.workId)[0];expect(wake).toMatchObject({id:original.id,sequence:original.sequence,state:'queued',budgetOperationId:null});
   expect(budget.summary(old.scope.workId).reservedManagedTurns).toBe(0);
   const laterOrder=Number(db.prepare('SELECT sequence FROM bot_member_queue_order WHERE work_admission_id=?').pluck().get(old.other.id));
   expect(admissions.hasEarlierReady(old.leaderId,laterOrder)).toBe(true);
   expect(admissions.tryClaim(old.later.taskId,old.later.turnId).granted).toBe(false);
   const resumed=admissions.tryClaim(old.turn.task_id,old.turn.turn_id);expect(resumed).toMatchObject({granted:true,admission:{id:original.id,sequence:original.sequence,budgetOperationId:op,state:'claimed'}});
   expect(control.decide(decision)).toEqual(accepted);expect(budget.summary(old.scope.workId).operations).toHaveLength(1);
   expect(store.inputForTurn(old.turn.turn_id)).toEqual(old.turn);
   expect(db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='budget-rearmed-after-not-issued' AND causation_id=?").pluck().get(op)).toBe(1);
   details={neverIssued:never,controlledDrainAndContinue:true,originalRearmedSameIdAndSequence:true,groupEarlierReady:true,newerClaimBlocked:true,priorQueue:queue.get(old.queueId),resumed:resumed.admission,decision:accepted};
 }else{
   expect(originalM14NeverIssued(store,old.turn.task_id,old.turn.turn_id)).toBeNull();
   if(old.mode==='dispatch'){
     expect(store.inputForTurn(old.turn.turn_id)?.status).toBe('unknown');
     const terminal=originalM14TurnTerminal(store,old.turn.task_id,old.turn.turn_id)!;expect(terminal.turn.status).toBe('unknown');
     expect(budget.settle(op,terminal.receiptId).state).toBe('unknown');details={terminal};
   }else{expect(old.mode).toBe('authorized');expect(store.inputForTurn(old.turn.turn_id)?.status).toBe('accepted');expect(budget.summary(old.scope.workId).operations[0].state).toBe('issued');}
   expect(queue.get(old.queueId)?.state).toBe('active');
   expect(admissions.listForWork(old.scope.workId)[0]).toMatchObject({id:original.id,sequence:original.sequence,state:'unknown',runId:old.nativeRun});
   expect(budget.summary(old.scope.workId).operations).toHaveLength(1);
   expect(control.recoverAtStartup()).toEqual({unknown:0,waiting:0});
   details={...details,issuedOrDispatchUnknownNoRetry:true,oldQueueRemainsHeld:true,oldRun:store.run(old.nativeRun)};
 }
 for(const table of ['bot_works','bot_plan_revisions','bot_work_actor_bindings','bot_execution_attempts','agent_tasks','agent_bindings','bot_member_queue_order'])expect(a060Rows(db)[table]).toEqual(old.rows[table]);
 expect(db.prepare("SELECT count(*) FROM bot_work_events WHERE kind='native-turn-issue-authorized' AND causation_id=?").pluck().get(original.id)).toBe(old.mode==='before'?0:1);
 a060Marker(process.env.WY_A060_SUCCESSOR!,{previousPid:old.pid,successorPid:process.pid,physical:old.physical,mode:old.mode,runId:old.runId,recovery,orphaned,originalReceiptPreserved:true,exactTurn:store.inputForTurn(old.turn.turn_id),finalAdmission:admissions.listForWork(old.scope.workId)[0],finalBudget:budget.summary(old.scope.workId).operations[0],sameBusinessIdentities:true,details,qual:'controlled protocol and exact host worker crash, neither real provider nor actual Native send/ACL'});
});
