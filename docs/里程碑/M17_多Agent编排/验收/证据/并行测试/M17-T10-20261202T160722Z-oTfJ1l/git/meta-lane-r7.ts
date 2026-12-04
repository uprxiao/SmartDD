class MetaLane {
 private readonly waiting=new Map<string,string>();
 private readonly before;
 constructor(private f:F){
  f.db.exec(`CREATE TABLE r7_meta (id TEXT PRIMARY KEY,identity TEXT NOT NULL,source TEXT NOT NULL,operation TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('queued','held','done','no_effect','unknown')),receipt TEXT);
  CREATE TABLE r7_workflow_meta_wait(task_id TEXT PRIMARY KEY,identity TEXT NOT NULL);`);
  this.before=f.co.beforeDispatch.bind(f.co);
  f.co.beforeDispatch=async(taskId:string)=>{
   const wait=f.db.prepare('SELECT identity FROM r7_workflow_meta_wait WHERE task_id=?').get(taskId) as {identity:string}|undefined;
   if(wait&&this.blockers(wait.identity).length)return false;
   return this.before(taskId);
  };
 }
 ledger(id:string){return this.f.db.prepare('SELECT * FROM r7_meta WHERE id=?').get(id) as any;}
 blockers(identity:string){return this.f.db.prepare("SELECT * FROM r7_meta WHERE identity=? AND state IN ('queued','held','unknown') ORDER BY rowid").all(identity) as any[];}
 claim(taskId:string,cwd:string,key:string,text:string){
  const identity=common(cwd).identity;
  return this.f.store.tx(()=>{this.f.db.prepare('INSERT INTO r7_workflow_meta_wait(task_id,identity) VALUES(?,?)').run(taskId,identity);return this.f.co.acceptCandidateWorkflow(taskId,key,text);});
 }
 async run<T>(id:string,cwd:string,operation:string,fn:()=>Promise<T>,verify:(r:T)=>any){
  const i=common(cwd).identity;this.f.db.prepare("INSERT INTO r7_meta(id,identity,source,operation,state) VALUES(?,?,?,?,'queued')").run(id,i,cwd,operation);
  await until(()=>this.blockers(i)[0]?.id===id,7000);
  expect(this.f.db.prepare("SELECT COUNT(*) n FROM r7_meta WHERE identity=? AND state IN ('held','unknown')").get(i)).toEqual({n:0});
  this.f.db.prepare("UPDATE r7_meta SET state='held' WHERE id=?").run(id);
  const before=gitState(cwd),commandStart=commandLog.length;
  try{
    const r=await fn(),receipt=verify(r); // verify actual durable API rows while holding metadata ownership
    this.f.db.prepare("UPDATE r7_meta SET state='done',receipt=? WHERE id=?").run(JSON.stringify(receipt),id);
    this.wake();return r;
  }catch(e:any){
    const after=gitState(cwd);
    // Only exact read-back of unchanged durable metadata + absence/declined effect in captured command trace
    // permits a no-effect result in this isolated fixture. Known real effect + missing receipt remains unknown.
    const recent=commandLog.slice(commandStart),effects=recent.filter(x=>x.kind==='production-command'&&x.mutation);
    const lost=recent.some(x=>x.kind==='injected-loss-after-real-effect');
    const noEffectProof=effects.length===0?'no_mutating_command_observed':effects.length===1&&effects[0].args[1]==='remove'&&effects[0].result.code===128&&effects[0].result.stderr.includes('contains modified or untracked files')?'exact_git_dirty_refusal':'none';
    const noEffect=!lost&&noEffectProof!=='none'&&JSON.stringify(before)===JSON.stringify(after);
    this.f.db.prepare("UPDATE r7_meta SET state=?,receipt=? WHERE id=?").run(noEffect?'no_effect':'unknown',JSON.stringify({error:e.message,before,after,noEffectProof,lost,observedEffects:effects.map(x=>({args:x.args,result:x.result}))}),id);
    this.wake();throw e;
  }
 }
 wake(){for(const x of this.f.db.prepare('SELECT task_id FROM r7_workflow_meta_wait').all() as {task_id:string}[])this.f.tasks.kick(x.task_id);}
}
