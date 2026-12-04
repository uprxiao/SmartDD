// R8 test-local evolution of R7 MetaLane. Dependencies: F fixture, common(cwd), gitState(cwd),
// commandLog, until; no production import or change. Candidate D04 not selected.
type MetaMode={effectMode?:'git'|'general';identity?:string;waitMs?:number;readState?:()=>unknown;noEffectProof?:(ctx:{error:unknown,before:unknown,after:unknown})=>string|null};
class MetaLane {
 private readonly before;
 constructor(private f:F){
  f.db.exec(`CREATE TABLE IF NOT EXISTS r7_meta (id TEXT PRIMARY KEY,identity TEXT NOT NULL,source TEXT NOT NULL,operation TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('queued','held','done','no_effect','unknown')),receipt TEXT);
  CREATE TABLE IF NOT EXISTS r7_workflow_meta_wait(task_id TEXT PRIMARY KEY,identity TEXT NOT NULL);`);
  if(!(f.db.pragma('table_info(r7_workflow_meta_wait)') as {name:string}[]).some(c=>c.name==='meta_id'))f.db.exec('ALTER TABLE r7_workflow_meta_wait ADD COLUMN meta_id TEXT');
  // R7 previous wait table had no FIFO ordering. Migration cannot invent order or release;
  // preserve each unbound old claim as UNKNOWN; actual legacy recovery design remains open.
  f.store.tx(()=>{
   const legacy=f.db.prepare('SELECT task_id,identity FROM r7_workflow_meta_wait WHERE meta_id IS NULL').all() as {task_id:string,identity:string}[];
   for(const row of legacy){const id='legacy-m17:'+row.task_id;const source=f.store.task(row.task_id)?.cwd??'legacy-cwd-unverified';f.db.prepare("INSERT OR IGNORE INTO r7_meta(id,identity,source,operation,state,receipt) VALUES(?,?,?,'m17-exclusive','unknown',?)").run(id,row.identity,source,JSON.stringify({legacyOrderUnknown:true,taskId:row.task_id}));f.db.prepare('UPDATE r7_workflow_meta_wait SET meta_id=? WHERE task_id=?').run(id,row.task_id);}
  });
  this.before=f.co.beforeDispatch.bind(f.co);
  f.co.beforeDispatch=async(taskId:string)=>{
   const wait=this.workflow(taskId);
   if(wait){
    if(wait.state==='unknown'||wait.state==='done'||!this.mayAcquire(wait.id,wait.identity))return false;
    if(wait.state==='queued'&&!this.acquire(wait.id,wait.identity))return false;
   }
   return this.before(taskId);
  };
 }
 ledger(id:string){return this.f.db.prepare('SELECT rowid AS ordinal,* FROM r7_meta WHERE id=?').get(id) as any;}
 workflow(taskId:string){return this.f.db.prepare('SELECT m.rowid AS ordinal,m.* FROM r7_workflow_meta_wait w JOIN r7_meta m ON m.id=w.meta_id WHERE w.task_id=?').get(taskId) as any;}
 blockers(identity:string){return this.f.db.prepare("SELECT rowid AS ordinal,* FROM r7_meta WHERE identity=? AND state IN ('queued','held','unknown') ORDER BY rowid").all(identity) as any[];}
 mayAcquire(id:string,identity:string){const b=this.blockers(identity);return b[0]?.id===id&&!b.some(x=>x.state==='unknown')&&!b.some(x=>x.state==='held'&&x.id!==id);}
 private acquire(id:string,identity:string){return this.f.store.tx(()=>{if(!this.mayAcquire(id,identity))return false;const row=this.ledger(id);if(row?.state==='held')return true;if(row?.state!=='queued')return false;return this.f.db.prepare("UPDATE r7_meta SET state='held' WHERE id=? AND state='queued'").run(id).changes===1;});}
 claim(taskId:string,cwd:string,key:string,text:string,identity=common(cwd).identity){
  return this.f.store.tx(()=>{
   const old=this.workflow(taskId);
   if(old){if(old.identity!==identity||old.source!==cwd)throw Error('workflow resource identity mismatch');return this.f.co.acceptCandidateWorkflow(taskId,key,text);}
   const id='m17:'+taskId;
   this.f.db.prepare("INSERT INTO r7_meta(id,identity,source,operation,state) VALUES(?,?,?,'m17-exclusive','queued')").run(id,identity,cwd);
   this.f.db.prepare('INSERT INTO r7_workflow_meta_wait(task_id,identity,meta_id) VALUES(?,?,?)').run(taskId,identity,id);
   return this.f.co.acceptCandidateWorkflow(taskId,key,text);
  });
 }
 /** Requires existing actual released physical queue and its exact terminal turn/run (stopped OR failed; resource release not business success).
  * Extra drain callback allows the integrated candidate to supply actual lifecycle evidence.
  * Default is the R7 offline fixture proof; not OS/process attestation. */
 releaseWorkflow(taskId:string,drainProof?:(runId:string)=>boolean){
  const meta=this.workflow(taskId);if(!meta||meta.state!=='held')throw Error('workflow not held');
  const q=this.f.db.prepare("SELECT * FROM agent_directory_queue WHERE task_id=? ORDER BY accepted_order DESC LIMIT 1").get(taskId) as any;
  const t=this.f.store.turns(taskId).at(-1);const r=q?.run_id?this.f.store.run(q.run_id):undefined;
  const drained=!!(r&&q.run_id&&(drainProof?drainProof(q.run_id):this.f.drainChecks.includes(q.run_id)&&this.f.drain.get(q.run_id)!==false));
  if(q?.state!=='released'||!r||r.task_id!==taskId||!['stopped','failed'].includes(r.state)||!t||t.run_id!==q.run_id||t.status!=='completed'||!drained)throw Error('actual workflow queue/turn/run/drain receipt not proven');
  const receipt={taskId,queueId:q.queue_id,turnId:t.turn_id,runId:q.run_id,queueState:q.state,turnStatus:t.status,runState:r.state,runErrorCode:r.error_code??null,drained};
  this.f.db.prepare("UPDATE r7_meta SET state='done',receipt=? WHERE id=? AND state='held'").run(JSON.stringify(receipt),meta.id);
  this.wake();return receipt;
 }
 markWorkflowUnknown(taskId:string,reason:string){
  const x=this.workflow(taskId);if(!x||!['queued','held'].includes(x.state))throw Error('not unfinished workflow');
  this.f.db.prepare("UPDATE r7_meta SET state='unknown',receipt=? WHERE id=?").run(JSON.stringify({taskId,reason,actualQueue:this.f.active(taskId),actualTurns:this.f.store.turns(taskId)}),x.id);
  this.wake();
 }
 async run<T>(id:string,cwd:string,operation:string,fn:()=>Promise<T>,verify:(r:T)=>any,options:MetaMode={}){
  const i=options.identity??common(cwd).identity,old=this.ledger(id);
  if(old){if(old.identity!==i||old.source!==cwd||old.operation!==operation)throw Error('metadata operation conflict');throw Error('metadata operation already recorded; no implicit replay');}
  this.f.db.prepare("INSERT INTO r7_meta(id,identity,source,operation,state) VALUES(?,?,?,?,'queued')").run(id,i,cwd,operation);
  await until(()=>this.mayAcquire(id,i),options.waitMs??7000);
  if(!this.acquire(id,i))throw Error('metadata admission changed');
  const gitMode=options.effectMode!=='general';
  const readState=options.readState??(gitMode?()=>gitState(cwd):()=>null);
  const before=readState(),commandStart=commandLog.length;
  try{
    const r=await fn(),receipt=verify(r);
    this.f.db.prepare("UPDATE r7_meta SET state='done',receipt=? WHERE id=?").run(JSON.stringify(receipt),id);
    this.wake();return r;
  }catch(e:any){
    const after=readState(),recent=commandLog.slice(commandStart),effects=recent.filter(x=>x.kind==='production-command'&&x.mutation),lost=recent.some(x=>x.kind==='injected-loss-after-real-effect');
    // Only R7 known Git paths can use observed command proof. General Registry/launch/
    // terminal writes must supply explicit trustworthy no-effect evidence, otherwise unknown.
    const noEffectProof=gitMode?(effects.length===0?'no_mutating_command_observed':effects.length===1&&effects[0].args[1]==='remove'&&effects[0].result.code===128&&effects[0].result.stderr.includes('contains modified or untracked files')?'exact_git_dirty_refusal':null):(options.noEffectProof?.({error:e,before,after})??null);
    const noEffect=!lost&&!!noEffectProof&&JSON.stringify(before)===JSON.stringify(after);
    this.f.db.prepare("UPDATE r7_meta SET state=?,receipt=? WHERE id=?").run(noEffect?'no_effect':'unknown',JSON.stringify({error:e.message,before,after,noEffectProof,lost,observedEffects:effects.map(x=>({args:x.args,result:x.result}))}),id);
    this.wake();throw e;
  }
 }
 wake(){for(const x of this.f.db.prepare('SELECT task_id FROM r7_workflow_meta_wait').all() as {task_id:string}[])this.f.tasks.kick(x.task_id);}
}
