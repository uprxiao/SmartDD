
import {openSync as markerOpen,fsyncSync as markerSync,closeSync as markerClose,lstatSync as markerStat} from 'node:fs';
import {createHash as markerHash} from 'node:crypto';
const a061Sha=(v:Buffer)=>markerHash('sha256').update(v).digest('hex');
const a061Tables=['bot_works','bot_work_runs','bot_plan_revisions','bot_execution_attempts','bot_artifact_versions','bot_operation_evidence','bot_review_receipts','agent_tasks','agent_turns','capability_runs','bot_admissions','bot_work_decisions'];
const a061Rows=(db:Database.Database)=>Object.fromEntries(a061Tables.map(t=>[t,db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()]));
const a061Counts=(db:Database.Database)=>Object.fromEntries(a061Tables.map(t=>[t,Number(db.prepare('SELECT COUNT(*) FROM '+t).pluck().get())]));
function a061Control(work:BotWorkService,store:AgentStore,actors:BotActorService,plans:BotPlanService,attempts:BotAttemptService,quality:BotQualityService,allowControlledDelivery=false){
 const admissions=new BotAdmissionService(store,new DirectoryQueue(store),actors,plans,attempts,quality,new BotBudgetService(work,new M14ManagedTurnBudget(store)), 'actual-owned-test-process:'+process.pid,undefined,()=>timestamp);
 return {admissions,control:new BotWorkControl(work,plans,admissions,quality,{canContinue:()=>({ready:false,reason:'actual native resumption unqualified in physical fixture'}),verifyCancellation:()=>null,verifyDelivery:()=>allowControlledDelivery?{receiptId:'controlled-delivery-observation',digest:botCanonicalDigest('controlled delivery, not actual native proof')}:null},()=>timestamp)};
}
function a061WriteMarker(path:string,body:unknown){writeFileSync(path,JSON.stringify(body,null,2),{flag:'wx'});const fd=markerOpen(path,'r');try{markerSync(fd);}finally{markerClose(fd);}}
function a061CutMarker(f:ReturnType<typeof executionFixture>,mode:string,details:unknown){
 const dbPath=join(f.root,'state.sqlite'),p=markerStat(dbPath,{bigint:true});
 const marker=process.env.WY_A061_MARKER;if(!marker)throw Error('missing isolated marker path');
 a061WriteMarker(marker,{mode,pid:process.pid,ppid:process.ppid,exe:process.execPath,root:f.root,dbPath,physical:{device:String(p.dev),inode:String(p.ino)},runId:f.runId,scope:f.originScope,counts:a061Counts(f.db),rows:a061Rows(f.db),proofs:[...f.proofs.entries()],details,qualification:'controlled original M14 rows & evidence only; actual private host worker after committed production service, no real Native execution/ACL/real professional semantic evidence'});
 // Parent verifies exact descendant identity and sends SIGKILL; a timeout is a failed driver, never a simulated crash.
 Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,30000);throw Error('parent did not terminate exact owned cut process');
}
it('A061 physical review commit barrier (private host termination expected)',()=>{
 const f=executionFixture(),a=f.reserve('one'),writer=f.childFor(a.id,f.author),v=f.publish(a.id,writer);f.validation(a.id,writer,v.ref);
 expect(f.finish(a.id,writer).status).toBe('WAITING');f.store.finishRun(writer.runId,writer.taskId,'stopped',null);
 const r=f.reserve('review'),reviewer=f.childFor(r.id,f.reviewer),report=f.publish(r.id,reviewer,'report','review');f.validation(r.id,reviewer,report.ref);
 const review=f.reviewOutcome(r.id,reviewer,v.ref,report.ref,'PASS');expect(review.receipt.verdict).toBe('PASS');
 expect(f.quality.recordedReviewsForArtifact(f.runId,v.ref)).toEqual([review.receipt]);
 expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
 expect(f.db.prepare("SELECT COUNT(*) FROM bot_review_receipts WHERE id=?").pluck().get(review.receipt.id)).toBe(1);
 expect(f.store.turn(reviewer.turnId)?.status).toBe('started');
 a061CutMarker(f,'review',{target:v.ref,targetMarkdown:v.markdown,report:report.ref,reportMarkdown:report.markdown,review:review.receipt,reviewerTurn:reviewer.turnId,source:f.source,attemptId:r.id});
},45000);
it('A061 physical delivery commit barrier (private host termination expected)',()=>{
 const f=executionFixture({withReview:false}),r=f.reserve('one'),child=f.childFor(r.id,f.author),v=f.publish(r.id,child);
 f.validation(r.id,child,v.ref);expect(f.finish(r.id,child).status).toBe('PASS');f.store.finishRun(child.runId,child.taskId,'stopped',null);
 f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
 const {admissions,control}=a061Control(f.works,f.store,f.actors,f.plans,f.attempts,f.quality,true);
 expect(admissions.activeForRun(f.runId)).toEqual([]);expect(f.quality.deliveryReadiness(f.runId).ready).toBe(true);
 const delivery=control.finalizeDelivery(f.runId);expect(delivery.state).toBe('delivered');
 expect(f.db.prepare("SELECT COUNT(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified'").pluck().get(f.runId)).toBe(1);
 a061CutMarker(f,'delivery',{target:v.ref,targetMarkdown:v.markdown,delivery});
},45000);
it('A061 actual successor private host recovers original durable receipt',()=>{
 const marker=process.env.WY_A061_MARKER!,out=process.env.WY_A061_SUCCESSOR!;
 const old=JSON.parse(readFileSync(marker,'utf8'));expect(old.pid).not.toBe(process.pid);
 const p=markerStat(old.dbPath,{bigint:true});expect({device:String(p.dev),inode:String(p.ino)}).toEqual(old.physical);
 const db=new Database(old.dbPath);dbs.push(db);db.pragma('foreign_keys=ON');
 const store=new AgentStore(db),time=()=>timestamp+1000,works=new BotWorkService(db,join(old.root,'work-content'),{now:time,monotonic:()=>1000001});
 const teams=new BotTeamService(new BotConfigurationService(db,join(old.root,'config-content'),{now:time}),time,undefined,works.clock);
 // Original evidence retained under known controlled fixture authority; previous live actor grants do not carry over.
 const actors=new BotActorService(works,teams,()=>false,time),plans=new BotPlanService(works,teams,actors,time),content=new BotContentStore(db,join(old.root,'work-content'),time),repo=new BotArtifactRepository(db,content,plans),attempts=new BotAttemptService(works,actors,plans,content,repo,{authorizeDispatch:()=>false,authorizeAction:()=>false,verifyTerminal:()=>false,authorizeReattempt:()=>false,verifyReattemptReceipt:()=>false},time,store);
 const proofs=new Map<string,BotEvidenceProof>(old.proofs),evidence=new BotEvidenceService(attempts,repo,{resolve:()=>{throw Error('no new evidence in successor');},verifyRetained:(_s,_a,v)=>[...proofs.values()].some(p=>botCanonicalDigest(p)===botCanonicalDigest(v))},time);
 const quality=new BotQualityService(attempts,repo,evidence,actors,plans,time),{control}=a061Control(works,store,actors,plans,attempts,quality,false);
 expect(a061Rows(db)).toEqual(old.rows);const actualBefore=plans.hostRun(old.runId).run;
 expect(repo.exact(old.runId,old.details.target).markdown).toBe(old.details.targetMarkdown);
 const recovery=control.recoverAtStartup(),current=plans.hostRun(old.runId).run;
 if(old.mode==='review'){
  expect(recovery).toEqual({unknown:0,waiting:1});expect(current.state).toBe('awaiting-continue');expect(current.version).toBe(actualBefore.version+1);
  expect(control.recoverAtStartup()).toEqual({unknown:0,waiting:0});expect(db.prepare("SELECT COUNT(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-waits-explicit-continue'").pluck().get(old.runId)).toBe(1);
  expect(repo.exact(old.runId,old.details.report).markdown).toBe(old.details.reportMarkdown);
  expect(quality.recordedReviewsForArtifact(old.runId,old.details.target)).toEqual([old.details.review]);
  expect(store.turn(old.details.reviewerTurn)?.status).toBe('started'); // No invented native termination in this file-level host trial.
  expect(()=>control.finalizeDelivery(old.runId)).toThrow();
  expect(()=>control.decide({projectId:old.scope.projectId,teamId:old.scope.teamId,workId:old.scope.workId,workRunId:old.runId,clientRequestId:'real-recovery-denial',expectedVersion:current.version,action:'continue',reason:'actual native proof absent'})).toThrow(/unqualified/);
 }else{
  expect(old.mode).toBe('delivery');expect(recovery).toEqual({unknown:0,waiting:0});expect(current).toEqual(actualBefore);
  expect(control.finalizeDelivery(old.runId)).toEqual(old.details.delivery);expect(control.finalizeDelivery(old.runId)).toEqual(old.details.delivery);
  expect(db.prepare("SELECT COUNT(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-verified'").pluck().get(old.runId)).toBe(1);
 }
 expect(a061Counts(db)).toEqual(old.counts);
 const rows=a061Rows(db);for(const table of a061Tables)if(table!=='bot_work_runs')expect(rows[table]).toEqual(old.rows[table]);
 a061WriteMarker(out,{previousPid:old.pid,successorPid:process.pid,oldMode:old.mode,physical:old.physical,runId:old.runId,actualBefore,current,recovery,counts:old.counts,sameAllBusinessRowsExceptExplicitWorkRunState:true,originalReceiptPreserved:true,targetSha:a061Sha(Buffer.from(old.details.targetMarkdown)),noNativeResumptionClaim:true,reviewPriorTurnRemainsUnsettled:old.mode==='review'});
});
