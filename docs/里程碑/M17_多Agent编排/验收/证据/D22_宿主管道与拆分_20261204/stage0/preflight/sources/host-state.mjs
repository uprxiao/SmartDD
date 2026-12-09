// D22 persistent operation and receipt journal used by the same host-loop in every stage.
import {createHash} from 'node:crypto';
const json=x=>JSON.stringify(x);
const hash=x=>createHash('sha256').update(json(x)).digest('hex');
const now=()=>new Date().toISOString();
export class HostState {
 constructor(db,config){
  this.db=db;
  db.exec(`CREATE TABLE IF NOT EXISTS d22_runtime(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS d22_events(seq INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,at TEXT NOT NULL,data_json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS d22_native(input_key TEXT PRIMARY KEY,task_id TEXT NOT NULL,run_id TEXT,native_id TEXT,phase TEXT NOT NULL,at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS d22_tool_receipts(turn_id TEXT NOT NULL,name TEXT NOT NULL,request_digest TEXT NOT NULL,receipt_json TEXT NOT NULL,PRIMARY KEY(turn_id,name));
    CREATE TABLE IF NOT EXISTS d22_methods(task_id TEXT NOT NULL,turn_id TEXT NOT NULL,input_digest TEXT NOT NULL,receipt_json TEXT NOT NULL,PRIMARY KEY(task_id,turn_id));
    CREATE TABLE IF NOT EXISTS d22_review_jobs(task_id TEXT PRIMARY KEY,ticket TEXT NOT NULL,sha TEXT NOT NULL,turn_id TEXT NOT NULL,state TEXT NOT NULL,tests_json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS d22_processed(turn_id TEXT PRIMARY KEY,kind TEXT NOT NULL);
  `);
  if(config){if(this.get('config'))throw Error('cannot initialize existing work');this.set('config',config);this.set('operation','paused');}
  if(!this.get('config'))throw Error('missing frozen host state');
 }
 get(k){const r=this.db.prepare('SELECT value FROM d22_runtime WHERE key=?').get(k);return r?JSON.parse(r.value):null;}
 set(k,v){this.db.prepare('INSERT INTO d22_runtime VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,json(v));}
 event(kind,data={}){this.db.prepare('INSERT INTO d22_events(kind,at,data_json) VALUES(?,?,?)').run(kind,now(),json(data));}
 operation(op,reason){
  if(op==='status')return this.snapshot();
  if(!['start','pause','continue'].includes(op))throw Error('unknown operation');
  if(['start','continue'].includes(op)&&this.get('operation')==='delivered')return this.snapshot();
  if(typeof reason!=='string'||!reason.trim())throw Error('explicit event required');
  this.db.transaction(()=>{this.set('operation',op==='pause'?'paused':'running');this.event('operation',{op,reason});})();
  return this.snapshot();
 }
 runnable(){return this.get('operation')==='running';}
 reserve(inputKey,taskId,cap){
  if(!this.runnable())return false;
  return this.db.transaction(()=>{
   const prior=this.db.prepare('SELECT * FROM d22_native WHERE input_key=?').get(inputKey);
   if(prior)return prior.phase==='reserved'&&prior.task_id===taskId;
   if(this.db.prepare('SELECT count(*) n FROM d22_native').get().n>=cap)return false;
   this.db.prepare("INSERT INTO d22_native VALUES(?,?,NULL,NULL,'reserved',?)").run(inputKey,taskId,now());return true;
  })();
 }
 started(inputKey,runId,nativeId){
  const r=this.db.prepare('SELECT * FROM d22_native WHERE input_key=?').get(inputKey);
  if(!r||r.phase!=='reserved')throw Error('nonreserved native input');
  this.db.prepare("UPDATE d22_native SET run_id=?,native_id=?,phase='started' WHERE input_key=?").run(runId,nativeId,inputKey);
 }
 terminal(inputKey,phase){
  if(!['completed','known-failed','unknown'].includes(phase))throw Error('invalid close');
  this.db.prepare('UPDATE d22_native SET phase=? WHERE input_key=?').run(phase,inputKey);
 }
 receipt(turnId,name,request,make){
  const digest=hash(request),r=this.db.prepare('SELECT * FROM d22_tool_receipts WHERE turn_id=? AND name=?').get(turnId,name);
  if(r){if(r.request_digest!==digest)throw Error('E_RECEIPT_CONFLICT');return JSON.parse(r.receipt_json);}
  return this.db.transaction(()=>{const receipt=make();this.db.prepare('INSERT INTO d22_tool_receipts VALUES(?,?,?,?)').run(turnId,name,digest,json(receipt));return receipt;})();
 }
 recordMethod(taskId,turnId,input,methodReceipt){
  const digest=hash(input),prior=this.db.prepare('SELECT * FROM d22_methods WHERE task_id=? AND turn_id=?').get(taskId,turnId);
  if(prior){if(prior.input_digest!==digest)throw Error('method input drift');return;}
  this.db.prepare('INSERT INTO d22_methods VALUES(?,?,?,?)').run(taskId,turnId,digest,json(methodReceipt));
 }
 snapshot(){
  return {config:this.get('config'),operation:this.get('operation'),native:this.db.prepare('SELECT * FROM d22_native ORDER BY rowid').all(),events:this.db.prepare('SELECT * FROM d22_events ORDER BY seq').all(),receipts:this.db.prepare('SELECT * FROM d22_tool_receipts ORDER BY rowid').all(),methods:this.db.prepare('SELECT * FROM d22_methods ORDER BY rowid').all(),reviews:this.db.prepare('SELECT * FROM d22_review_jobs ORDER BY rowid').all(),processed:this.db.prepare('SELECT * FROM d22_processed ORDER BY rowid').all()};
 }
}
export function reconcileRelations(db,current) {
 // A candidate PASS only authorizes reconciliation after checking exact M14 attempts + independent integration.
 const rows=db.prepare('SELECT delegation_id,child_task_id,delivery_state FROM agent_delegations ORDER BY delegation_id').all();
 const checks=rows.map(r=>{
  const item=current.find(x=>x.taskId===r.child_task_id);
  if(r.delivery_state==='failed'||r.delivery_state==='canceled'||!item?.integrated||!item?.verified)throw Error('E_RELATION_NOT_CURRENT '+r.delegation_id);
  if(!['delivered','queued_for_parent'].includes(r.delivery_state))throw Error('E_RELATION_PENDING '+r.delegation_id);
  return {delegationId:r.delegation_id,prior:r.delivery_state,current:'delivered',candidate:item.sha};
 });
 db.transaction(()=>{for(const c of checks)db.prepare("UPDATE agent_delegations SET delivery_state='delivered' WHERE delegation_id=? AND delivery_state='queued_for_parent'").run(c.delegationId);})();
 return checks;
}
