// D21 isolated candidate ledger. M14 identity/process/diff receipts are host-derived;
// this module must NOT be used as a substitute for production auth or OS sandboxing.
import { createHash } from 'node:crypto';

export class D21Rejected extends Error {
  constructor(code, detail) { super(`${code}: ${detail}`); this.code = code; }
}
const deny = (code, detail) => { throw new D21Rejected(code, detail); };
const own = (obj, key) => Object.hasOwn(obj, key);
const canonical = v => v === null || typeof v !== 'object' ? JSON.stringify(v) :
  Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']' :
  '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k)+':'+canonical(v[k])).join(',') + '}';
const digest = v => createHash('sha256').update(canonical(v)).digest('hex');
const json = v => JSON.stringify(v);
const parse = x => JSON.parse(x);
const now = () => new Date().toISOString();
const nonempty = (v, label, code = 'E_FIELD', limit = 8192) => {
  if (typeof v !== 'string' || !v.trim() || v.length > limit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(v)) deny(code, label+' 必须是非空合法文本');
  return v.trim();
};
function obj(v,code,label){ if(!v||typeof v!=='object'||Array.isArray(v))deny(code,label+' 非对象'); return v; }
function fields(v,expected,code='E_FIELD') {
  for (const k of expected) if (!own(v,k)) deny(k==='reviewer'?'E_REVIEW_REQUIRED':k==='inputs'?'E_INPUT_VERSION':code,'缺少 '+k);
  for (const k of Object.keys(v)) if (!expected.includes(k)) deny(code,'未声明 '+k);
}
function array(v,label,fn,{empty=false}={}) {
  if(!Array.isArray(v)||(!empty&&!v.length)||v.length>100)deny('E_FIELD',label+' 必须是数组');
  const a=v.map((x,i)=>fn(x,`${label}[${i}]`));
  if(new Set(a.map(canonical)).size!==a.length)deny('E_DUPLICATE',label+' 存在重复项');return a;
}
function safePath(value,label='path'){
  const p=nonempty(value,label,'E_SCOPE',512);
  if(p!==value||p!==p.normalize('NFC')||p.startsWith('/')||p.startsWith('~')||/[\\:%?#*\n\r\t]/u.test(p)||
    p.split('/').some(t=>!t||t==='.'||t==='..'||t==='.git'||t!==t.trim()||/[. ]$/u.test(t)))deny('E_SCOPE',label+' 必须是无穿越规范路径');
  return p;
}
const safeScope = (s,label) => s?.endsWith('/**') ? safePath(s.slice(0,-3),label)+'/**' : safePath(s,label);
const allowed = (p,scopes) => scopes.some(s => { const base=s.endsWith('/**')?s.slice(0,-3):s;return p===base||p.startsWith(base+'/'); });
const ticketID=(x,label='ticket')=>{let s=nonempty(x,label,'E_TICKET',128);if(s!==x||!/^[-a-zA-Z0-9_]{1,128}$/.test(s))deny('E_TICKET',label+' 非法');return s;};
const commit=(s,label='commit')=>{if(typeof s!=='string'||!/^[a-f0-9]{40}$|^[a-f0-9]{64}$/.test(s))deny('E_INPUT_VERSION',label+' 不是 Git commit 摘要');return s;};
function normalizeConfig(config) {
  obj(config,'E_CONFIG','config');
  for(const k of ['projectId','teamId','workId','planRevision','specRef','specDigest'])nonempty(config[k],k,'E_CONFIG');
  safePath(config.specRef);if(!/^[a-f0-9]{64}$/.test(config.specDigest))deny('E_CONFIG','specDigest 非 SHA256');
  const entries=Array.isArray(config.members)?config.members:Object.entries(config.members??{}).map(([profileId,m])=>({...m,profileId:m.profileId??profileId}));
  const ids=new Set();
  let members=entries.map(m=>{
    obj(m,'E_CONFIG','member');let id=nonempty(m.profileId,'profileId','E_CONFIG',128);
    if(ids.has(id))deny('E_CONFIG','duplicate member '+id);ids.add(id);
    if(!['lead','author','reviewer','outsider'].includes(m.role))deny('E_CONFIG','unknown role');
    if(!['read','write'].includes(m.access))deny('E_CONFIG','unknown access');
    return {...m,profileId:id,revision:nonempty(m.revision??m.profileRevision,'revision','E_CONFIG',128),model:nonempty(m.model,'model','E_CONFIG',256),
      engine:nonempty(m.engine,'engine','E_CONFIG',256),scope:array(m.scope??[], 'scope',safeScope,{empty:true}),reviewer:m.reviewer??null};
  }).sort((a,b)=>a.profileId.localeCompare(b.profileId));
  if(members.filter(m=>m.role==='lead').length!==1)deny('E_CONFIG','必须恰好一个负责人');
  for(const m of members)if(m.role==='author'){
    const r=members.find(x=>x.profileId===m.reviewer);
    if(!r||r.role!=='reviewer'||r.profileId===m.profileId)deny('E_CONFIG','作者指定复核者无效 '+m.profileId);
  }
  return {...config,members};
}
export const TOOL_CONTRACT_SCHEMA = {
  type:'object', additionalProperties:false,
  required:['ticket','goal','inputs','outputs','acceptance','reviewer','dependencies'],
  properties:{
    ticket:{type:'string',description:'Stable unique logical ticket, letters/numbers/_/- only.'},
    goal:{type:'string',description:'Work to deliver; describe the outcome independently.'},
    inputs:{type:'array',minItems:1,items:{type:'object',additionalProperties:false,required:['ref','version'],properties:{
      ref:{type:'string',description:'Frozen spec path, or prior accepted ticket ID (optionally ticket:ID).'},
      version:{type:'string',description:'Exact spec SHA or prior accepted ticket commit; use pending only for already accepted dependency yet to be integrated.'}}}},
    outputs:{type:'array',minItems:1,items:{type:'string',description:'Exact authorized project-relative output paths.'}},
    acceptance:{type:'array',minItems:1,items:{type:'string',description:'Concrete verification criteria.'}},
    reviewer:{type:'string',description:'Configured independent reviewer profileId.'},
    dependencies:{type:'array',items:{type:'string',description:'Prior accepted ticket IDs; no forward references.'}}
  }
};
export class D21Ledger {
  constructor(db,config){
    this.db=db;
    db.exec(`
      CREATE TABLE IF NOT EXISTS d21_config(id INTEGER PRIMARY KEY CHECK(id=1),value TEXT NOT NULL,digest TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS d21_state(id INTEGER PRIMARY KEY CHECK(id=1),paused INTEGER NOT NULL,reason TEXT);
      CREATE TABLE IF NOT EXISTS d21_requests(request_key TEXT PRIMARY KEY, ticket TEXT UNIQUE NOT NULL, contract_json TEXT NOT NULL, contract_digest TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('unknown','accepted','rejected')), receipt_json TEXT, at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS d21_tickets(ticket TEXT PRIMARY KEY,request_key TEXT UNIQUE NOT NULL,member_id TEXT NOT NULL,reviewer_id TEXT NOT NULL,contract_json TEXT NOT NULL,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,current_sha TEXT,integration_sha TEXT,fail_count INTEGER NOT NULL DEFAULT 0,start_inputs_json TEXT NOT NULL DEFAULT '{}',task_id TEXT,updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS d21_queue(ordinal INTEGER PRIMARY KEY AUTOINCREMENT,member_id TEXT NOT NULL,task_id TEXT NOT NULL,kind TEXT NOT NULL,ticket TEXT,state TEXT NOT NULL CHECK(state IN ('queued','active','unknown','released','canceled')),created_at TEXT NOT NULL,admitted_at TEXT,released_at TEXT,drain_json TEXT);
      CREATE UNIQUE INDEX IF NOT EXISTS d21_queue_live_task ON d21_queue(task_id) WHERE state IN ('queued','active','unknown');
      CREATE UNIQUE INDEX IF NOT EXISTS d21_queue_active_member ON d21_queue(member_id) WHERE state IN ('active','unknown');
      CREATE TABLE IF NOT EXISTS d21_versions(ticket TEXT NOT NULL,version INTEGER NOT NULL,sha TEXT NOT NULL,state TEXT NOT NULL,meta_json TEXT NOT NULL,input_json TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(ticket,version), UNIQUE(ticket,sha));
      CREATE TABLE IF NOT EXISTS d21_reviews(receipt_id TEXT PRIMARY KEY,ticket TEXT NOT NULL,version INTEGER NOT NULL,sha TEXT NOT NULL,reviewer_id TEXT NOT NULL,verdict TEXT NOT NULL CHECK(verdict IN ('PASS','FAIL')),state TEXT NOT NULL,findings_json TEXT NOT NULL,created_at TEXT NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS d21_reviews_current ON d21_reviews(ticket,version) WHERE state='current';
      CREATE TABLE IF NOT EXISTS d21_events(seq INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,data_json TEXT NOT NULL,at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS d21_interruptions(new_input_key TEXT PRIMARY KEY,ticket TEXT NOT NULL,old_ordinal INTEGER NOT NULL UNIQUE,old_input_key TEXT NOT NULL,old_turn_id TEXT NOT NULL,authorization_json TEXT NOT NULL,receipt_json TEXT NOT NULL,at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS d21_oracle(id INTEGER PRIMARY KEY CHECK(id=1),integration_sha TEXT NOT NULL,result_json TEXT NOT NULL,at TEXT NOT NULL);
      INSERT OR IGNORE INTO d21_state VALUES(1,0,NULL);
    `);
    let row=db.prepare('SELECT * FROM d21_config WHERE id=1').get();
    if(config){
      const c=normalizeConfig(config),hash=digest(c);
      if(row&&row.digest!==hash)deny('E_CONFIG','冻结团队配置不能漂移');
      if(!row){db.prepare('INSERT INTO d21_config VALUES(1,?,?)').run(json(c),hash);this.event('config-frozen',{digest:hash});}
    } else if(!row)deny('E_CONFIG','首次必须提供冻结配置');
    if(row&&!this.state().paused)this.pause('ledger reopened; explicit continue required');
  }
  event(kind,data={}){this.db.prepare('INSERT INTO d21_events(kind,data_json,at) VALUES(?,?,?)').run(kind,json(data),now());}
  config(){return parse(this.db.prepare('SELECT value FROM d21_config WHERE id=1').get().value);}
  member(id){return this.config().members.find(m=>m.profileId===id);}
  members(){return this.config().members;}
  state(){return this.db.prepare('SELECT paused,reason FROM d21_state WHERE id=1').get();}
  pause(reason='restart'){this.db.prepare('UPDATE d21_state SET paused=1,reason=? WHERE id=1').run(reason);this.event('paused',{reason});}
  continue(reason='operator-continue'){this.db.prepare('UPDATE d21_state SET paused=0,reason=NULL WHERE id=1').run();this.event('continued',{reason});}
  listTickets(){return this.db.prepare('SELECT * FROM d21_tickets ORDER BY rowid').all().map(r=>this.decodeTicket(r));}
  readTicket(id){const r=this.db.prepare('SELECT * FROM d21_tickets WHERE ticket=?').get(id);return r?this.decodeTicket(r):null;}
  decodeTicket(r){return {...r,contract:parse(r.contract_json),startInputs:parse(r.start_inputs_json),taskId:r.task_id,sha:r.current_sha,memberId:r.member_id,reviewer:r.reviewer_id,failCount:r.fail_count};}
  readRequest(key){const r=this.db.prepare('SELECT * FROM d21_requests WHERE request_key=?').get(key);return r?{...r,contract:parse(r.contract_json),receipt:r.receipt_json?parse(r.receipt_json):null}:null;}
  validate(raw,caller,{replay=false}={}){
    const c=this.config();
    obj(raw,'E_FIELD','delegate');fields(raw,['requestKey','profileId','profileRevision','model','title','access','workspaceMode','instructions']);
    obj(caller,'E_CALLER','caller');
    for(const k of ['projectId','teamId','workId','planRevision'])if(caller[k]!==c[k])deny('E_CALLER',k+' 与真实冻结 Work 不一致');
    const lead=this.member(caller.profileId);
    if(!lead||lead.role!=='lead')deny('E_CALLER','只有冻结负责人可发起委派');
    const runId=nonempty(caller.runId,'runId','E_CALLER',128);
    const owner=nonempty(caller.taskId??caller.parentTaskId??caller.profileId,'parent task identity','E_CALLER',128);
    const requestKey=nonempty(raw.requestKey,'requestKey','E_REQUEST_KEY',128);
    if(requestKey!==raw.requestKey||!/^[-a-zA-Z0-9_]{8,128}$/.test(requestKey))deny('E_REQUEST_KEY','非法原请求键');
    const target=this.member(raw.profileId);
    if(!target||target.role==='outsider'||target.available===false)deny('E_MEMBER','非团队或不可用目标');
    if(target.profileId===lead.profileId)deny('E_SELF_REVIEW','负责人不能自派');
    if(target.role!=='author')deny('E_MEMBER','仅允许向作者委派；独立复核由宿主发起');
    if(target.revision!==raw.profileRevision)deny('E_PROFILE_REVISION','目标配置版本漂移');
    if(target.model!==raw.model)deny('E_MODEL','模型配置不符');
    if(raw.access!=='write'||target.access!=='write'||raw.workspaceMode!=='worktree')deny('E_SCOPE','作者必须有写权限及独立 worktree');
    const title=nonempty(raw.title,'title','E_FIELD',120);
    let b;
    try{if(typeof raw.instructions!=='string'||Buffer.byteLength(raw.instructions)>128*1024)throw Error();b=parse(raw.instructions);}catch{deny('E_INSTRUCTIONS','instructions 须为工具定义的 JSON 合同');}
    obj(b,'E_INSTRUCTIONS','instructions');fields(b,['ticket','goal','inputs','outputs','acceptance','reviewer','dependencies']);
    const ticket=ticketID(b.ticket),goal=nonempty(b.goal,'goal','E_FIELD');
    const outputs=array(b.outputs,'outputs',safePath);
    if(outputs.some(p=>!allowed(p,target.scope)||p===c.specRef))deny('E_SCOPE','输出不属于目标成员冻结 scope');
    const acceptance=array(b.acceptance,'acceptance',(x,label)=>nonempty(x,label,'E_ACCEPTANCE'));
    if(b.reviewer===target.profileId||b.reviewer===lead.profileId)deny('E_SELF_REVIEW','作者/负责人不能自审');
    const reviewer=this.member(b.reviewer);
    if(!reviewer||reviewer.role!=='reviewer'||reviewer.available===false||b.reviewer!==target.reviewer)deny('E_REVIEW_REQUIRED','复核者必须等于当前实例指定的可用独立 reviewer');
    const dependencies=array(b.dependencies,'dependencies',ticketID,{empty:true});
    if(dependencies.includes(ticket))deny('E_DEPENDENCY','不能依赖自身');
    const inputs=array(b.inputs,'inputs',(x,label)=>{
      obj(x,'E_INPUT_VERSION',label);fields(x,['ref','version'],'E_INPUT_VERSION');
      const ref=nonempty(x.ref,label+'.ref','E_INPUT_VERSION',512),version=nonempty(x.version,label+'.version','E_INPUT_VERSION',128);
      if(ref===c.specRef){if(version!==c.specDigest)deny('E_INPUT_VERSION','冻结 spec SHA 不一致');return {ref,version};}
      const dep=ref.startsWith('ticket:')?ref.slice(7):ref;
      if(!dependencies.includes(dep))deny('E_DEPENDENCY','未声明前置 '+dep);
      const d=this.readTicket(dep);
      if(!d)deny('E_DEPENDENCY','未受理前置 ticket '+dep+'，先登记前置');
      if(!replay){
        if(version==='pending'){
          if(d.state==='fault')deny('E_DEPENDENCY','前置已执行故障');
          // allowed logical input: exact version is frozen atomically at admit after integration.
        }else if(d.state!=='integrated'||d.current_sha!==version){deny('E_INPUT_VERSION','依赖必须是实际已通过并集成的当前提交或 pending');}
      }
      return {ref:'ticket:'+dep,version};
    });
    if(!inputs.some(i=>i.ref===c.specRef))deny('E_INPUT_VERSION','缺冻结 spec 输入');
    if(dependencies.some(dep=>!inputs.some(i=>i.ref==='ticket:'+dep)))deny('E_DEPENDENCY','每项依赖须声明输入版本');
    if(new Set(inputs.map(i=>i.ref)).size!==inputs.length)deny('E_DEPENDENCY','重复输入引用');
    const core={schema:'d21-handoff-v1',projectId:c.projectId,teamId:c.teamId,workId:c.workId,planRevision:c.planRevision,owner,
      callerProfileId:lead.profileId,requestKey,profileId:target.profileId,profileRevision:target.revision,model:target.model,title,access:'write',workspaceMode:'worktree',
      ticket,goal,inputs,outputs,acceptance,reviewer:reviewer.profileId,dependencies};
    return {...core,callerRunId:runId,contractDigest:digest(core)};
  }
  prepare(raw,caller){
    return this.db.transaction(()=>{
      const known=typeof raw?.requestKey==='string'?this.readRequest(raw.requestKey):null;
      const ct=this.validate(raw,caller,{replay:!!known});
      if(known){
        if(ct.contractDigest!==known.contract_digest)deny('E_REPLAY_CONFLICT','同原键不同意图，保留原收据');
        this.event('request-replay',{requestKey:ct.requestKey,state:known.state});return {action:known.state==='unknown'?'query-original':'reuse-original',contract:known.contract,receipt:known.receipt,state:known.state};
      }
      const other=this.db.prepare('SELECT request_key,state FROM d21_requests WHERE ticket=?').get(ct.ticket);
      if(other)deny(other.state==='unknown'?'E_UNKNOWN_ORIGINAL':'E_TICKET_EXISTS','ticket 已有原键 '+other.request_key+'，不得换键派发');
      // An unknown operation may already have been accepted; neither a new key nor a
      // relabelled ticket may allocate the same artifact until the original is reconciled.
      const overlap=(a,b)=>a.some(p=>b.some(n=>p===n||p.startsWith(n+'/')||n.startsWith(p+'/')));
      for(const unknown of this.db.prepare("SELECT * FROM d21_requests WHERE state='unknown'").all()){
        const old=parse(unknown.contract_json);
        if(overlap(old.outputs,ct.outputs))deny('E_UNKNOWN_ORIGINAL','重叠交付存在待核原键 '+unknown.request_key);
      }
      for(const old of this.listTickets())if(overlap(old.contract.outputs,ct.outputs))deny('E_OUTPUT_CONFLICT','与既有 ticket 声明路径重叠 '+old.ticket);
      this.db.prepare("INSERT INTO d21_requests VALUES(?,?,?,?,'unknown',NULL,?)").run(ct.requestKey,ct.ticket,json(ct),ct.contractDigest,now());
      this.event('request-prepared',{requestKey:ct.requestKey,ticket:ct.ticket,contractDigest:ct.contractDigest});
      return {action:'new',contract:ct};
    })();
  }
  accept(key,receipt){
    return this.db.transaction(()=>{
      const r=this.readRequest(key);if(!r)deny('E_UNKNOWN_ORIGINAL','原键未准备');
      obj(receipt,'E_RECEIPT','M14 receipt');
      const child=nonempty(receipt.childTaskId,'receipt.childTaskId','E_RECEIPT',128);
      if(r.state==='accepted'){if(canonical(r.receipt)!==canonical(receipt))deny('E_RECEIPT','原回执漂移');return this.readTicket(r.ticket);}
      if(r.state!=='unknown')deny('E_RECEIPT','已明确拒绝原键不能再接受');
      const c=r.contract;
      this.db.prepare("UPDATE d21_requests SET state='accepted',receipt_json=? WHERE request_key=?").run(json(receipt),key);
      this.db.prepare("INSERT INTO d21_tickets(ticket,request_key,member_id,reviewer_id,contract_json,state,task_id,updated_at) VALUES(?,?,?,?,?,'queued',?,?)").run(c.ticket,key,c.profileId,c.reviewer,json(c),child,now());
      this.event('request-accepted',{requestKey:key,ticket:c.ticket,childTaskId:child,receipt});
      return this.readTicket(c.ticket);
    })();
  }
  reject(key,receipt){return this.db.transaction(()=>{
    const r=this.readRequest(key);if(!r||r.state!=='unknown')deny('E_RECEIPT','无待核原键');
    this.db.prepare("UPDATE d21_requests SET state='rejected',receipt_json=? WHERE request_key=?").run(json(receipt),key);
    this.event('request-rejected',{requestKey:key,receipt});
  })();}
  ready(id){
    const t=this.readTicket(id);if(!t)return {ready:false,reason:'unknown ticket',inputs:[]};
    if(t.state==='fault')return {ready:false,reason:'execution fault',inputs:[]};
    const inputs=t.contract.inputs.map(i=>{
      if(i.ref===this.config().specRef)return i;
      const d=this.readTicket(i.ref.slice(7));
      return d?.state==='integrated'&&d.current_sha?{ref:i.ref,version:d.current_sha,integrationSha:d.integration_sha}:null;
    });
    if(inputs.some(x=>!x))return {ready:false,reason:'dependencies not current integrated PASS',inputs};
    if(t.version===0&&inputs.some((x,i)=>t.contract.inputs[i].version!=='pending'&&x.version!==t.contract.inputs[i].version))return {ready:false,reason:'frozen dependency version stale before first dispatch',inputs};
    return {ready:true,reason:null,inputs};
  }
  enqueue(memberId,taskId,kind,ticket=null){
    return this.db.transaction(()=>{
      const m=this.member(memberId);
      if(!m||m.role==='outsider'||m.available===false)deny('E_MEMBER','queue member 未绑定');
      if(!['author','reviewer','rework','review','lead'].includes(kind))deny('E_FIELD','queue kind invalid');
      const existing=this.db.prepare("SELECT * FROM d21_queue WHERE task_id=? AND state IN ('queued','active','unknown')").get(taskId);
      if(existing){if(existing.member_id!==memberId||existing.kind!==kind||existing.ticket!==ticket)deny('E_QUEUE_CONFLICT','live queue identity changed');return existing;}
      if(ticket){const t=this.readTicket(ticket);if(!t)deny('E_TICKET','unknown queue ticket');
        const target=['reviewer','review'].includes(kind)?t.reviewer_id:t.member_id;
        if(target!==memberId)deny('E_MEMBER','queue 目标并非冻结合同成员');
      }
      const info=this.db.prepare("INSERT INTO d21_queue(member_id,task_id,kind,ticket,state,created_at) VALUES(?,?,?,?,'queued',?)").run(memberId,taskId,kind,ticket,now());
      const row=this.db.prepare('SELECT * FROM d21_queue WHERE ordinal=?').get(info.lastInsertRowid);this.event('queued',row);return row;
    })();
  }
  queueRow(taskId){return this.db.prepare("SELECT * FROM d21_queue WHERE task_id=? AND state IN ('queued','active','unknown') ORDER BY ordinal DESC LIMIT 1").get(taskId)??null;}
  queueEligible(q){
    if(!q.ticket)return true;
    const t=this.readTicket(q.ticket);if(!t)return false;
    if(['reviewer','review'].includes(q.kind))return t.state==='review_pending'&&!!t.current_sha;
    return ['queued','rework','stale'].includes(t.state)&&this.ready(q.ticket).ready;
  }
  admit(taskId){
    return this.db.transaction(()=>{
      if(this.state().paused)return false;
      const q=this.queueRow(taskId);if(!q)return false;
      if(q.state==='unknown')return false;if(q.state==='active')return true;
      const active=this.db.prepare("SELECT * FROM d21_queue WHERE member_id=? AND state IN ('active','unknown')").get(q.member_id);
      if(active)return false;
      // Stable FIFO over work that is currently eligible, not just acceptance order.
      // An unresolved prerequisite cannot monopolize a free member and block unrelated
      // eligible jobs accepted later. Acceptance ordinal remains unchanged in history.
      const head=this.db.prepare("SELECT * FROM d21_queue WHERE member_id=? AND state='queued' ORDER BY ordinal").all(q.member_id).find(row=>this.queueEligible(row));
      if(head?.ordinal!==q.ordinal)return false;
      if(q.ticket){
        const t=this.readTicket(q.ticket);
        if(['reviewer','review'].includes(q.kind)){
          if(t.state!=='review_pending'||!t.current_sha)return false;
        }else{
          if(!['queued','rework','stale'].includes(t.state))return false;
          const readiness=this.ready(q.ticket);if(!readiness.ready)return false;
          this.db.prepare("UPDATE d21_tickets SET state='running',start_inputs_json=?,updated_at=? WHERE ticket=?").run(json(Object.fromEntries(readiness.inputs.map(i=>[i.ref,i.version]))),now(),q.ticket);
        }
      }
      this.db.prepare("UPDATE d21_queue SET state='active',admitted_at=? WHERE ordinal=?").run(now(),q.ordinal);
      this.event('admitted',{...q,actualInputs:q.ticket?this.readTicket(q.ticket)?.startInputs:undefined});return true;
    })();
  }
  markUnknown(taskId,reason='host restart'){
    const q=this.queueRow(taskId);if(q?.state==='unknown')return q;if(!q||q.state!=='active')deny('E_LEASE','非活动槽位');
    this.db.prepare("UPDATE d21_queue SET state='unknown' WHERE ordinal=?").run(q.ordinal);this.event('lease-unknown',{ordinal:q.ordinal,taskId,reason});
  }
  release(taskId,proof){
    return this.db.transaction(()=>{
      const q=this.queueRow(taskId);
      if(!q||!['active','unknown'].includes(q.state))deny('E_LEASE','非活动或未知槽位');
      if(proof?.drained!==true||proof?.processStopped!==true)deny('E_LEASE','必须有真实进程停止与排空凭据');
      this.db.prepare("UPDATE d21_queue SET state='released',released_at=?,drain_json=? WHERE ordinal=?").run(now(),json(proof),q.ordinal);
      this.event('released',{taskId,ordinal:q.ordinal,proof});return true;
    })();
  }
  // Explicit operator recovery after an interrupted original physical run. A new host
  // input key is necessary; the original M14 delegation/turn is never replayed.
  // The caller must first independently establish precise group drain and release the
  // old slot; this records a new queue ordinal for the same original author task.
  resumeInterrupted(ticket,authorization){
    return this.db.transaction(()=>{
      obj(authorization,'E_RECOVERY','authorization');
      if(authorization.operatorConfirmed!==true&&authorization.confirmed!==true)deny('E_RECOVERY','必须明确操作员继续授权');
      const newKey=nonempty(authorization.newInputKey,'newInputKey','E_RECOVERY',128);
      const oldKey=nonempty(authorization.oldInputKey,'oldInputKey','E_RECOVERY',128);
      const turn=nonempty(authorization.oldTurnId,'oldTurnId','E_RECOVERY',128);
      const eventId=nonempty(authorization.operatorEventId??authorization.eventId,'operatorEventId','E_RECOVERY',256);
      if(!/^[-a-zA-Z0-9_]{8,128}$/.test(newKey)||oldKey===newKey||turn===newKey)deny('E_RECOVERY','禁止复用未知原输入键/轮次');
      const auth={operatorConfirmed:true,newInputKey:newKey,oldInputKey:oldKey,oldTurnId:turn,operatorEventId:eventId,reason:authorization.reason??'explicit interrupted continuation'};
      const previous=this.db.prepare('SELECT * FROM d21_interruptions WHERE new_input_key=?').get(newKey);
      if(previous){if(previous.ticket!==ticket||canonical(parse(previous.authorization_json))!==canonical(auth))deny('E_REPLAY_CONFLICT','恢复输入原键绑定的意图漂移');return {...parse(previous.receipt_json),duplicate:true};}
      const t=this.readTicket(ticket);if(!t||!['running','stale'].includes(t.state))deny('E_RECOVERY','当前任务不处于待核原执行');
      const q=this.db.prepare("SELECT * FROM d21_queue WHERE task_id=? AND kind IN ('author','rework') ORDER BY ordinal DESC LIMIT 1").get(t.task_id);
      if(!q||q.state!=='released'||!q.drain_json||parse(q.drain_json).drained!==true||parse(q.drain_json).processStopped!==true)deny('E_RECOVERY','原活动槽尚未核实停止排空');
      // Persisted evidence must show the same ordinal was uncertain at recovery time.
      if(!this.db.prepare("SELECT 1 FROM d21_events WHERE kind='lease-unknown' AND json_extract(data_json,'$.ordinal')=?").get(q.ordinal))deny('E_RECOVERY','无原未知占用凭据');
      if(this.db.prepare('SELECT 1 FROM d21_interruptions WHERE old_ordinal=?').get(q.ordinal))deny('E_RECOVERY','原中断已获得独立恢复输入，不得换键重复');
      this.db.prepare("UPDATE d21_tickets SET state='rework',integration_sha=NULL,updated_at=? WHERE ticket=?").run(now(),ticket);
      const next=this.enqueue(t.member_id,t.task_id,'rework',ticket);
      const r={ticket,taskId:t.task_id,memberId:t.member_id,kind:'rework',oldOrdinal:q.ordinal,queueOrdinal:next.ordinal,newInputKey:newKey,oldInputKey:oldKey,oldTurnId:turn,operatorEventId:eventId,replayedOriginal:false};
      this.db.prepare('INSERT INTO d21_interruptions VALUES(?,?,?,?,?,?,?,?)').run(newKey,ticket,q.ordinal,oldKey,turn,json(auth),json(r),now());
      this.event('interrupted-resume-authorized',r);return r;
    })();
  }
  cancelQueued(taskId,reason){const q=this.queueRow(taskId);if(!q||q.state!=='queued')deny('E_LEASE','仅可取消未派发排队');this.db.prepare("UPDATE d21_queue SET state='canceled',released_at=? WHERE ordinal=?").run(now(),q.ordinal);this.event('queued-canceled',{taskId,reason});}
  submitCommit(ticket,sha,meta={}){
    return this.db.transaction(()=>{
      const t=this.readTicket(ticket);if(!t)deny('E_TICKET','未知任务');commit(sha);
      if(t.state==='fault')deny('E_FAULT','故障任务禁止自动推进');
      const known=this.db.prepare('SELECT * FROM d21_versions WHERE ticket=? AND sha=?').get(ticket,sha);
      if(known){if(t.current_sha!==sha)deny('E_STALE_VERSION','不能复用旧版');return {...known,duplicate:true};}
      if(t.state!=='running')deny('E_STATE','作者未获得当前工作执行资格: '+t.state);
      if(meta.changedPaths){
        for(const p of meta.changedPaths){const path=safePath(p);if(!t.contract.outputs.some(s=>path===s||path.startsWith(s+'/')))deny('E_SCOPE','实际 commit 改动超出了交付路径 '+path);}
      }
      const readiness=this.ready(ticket);if(!readiness.ready)deny('E_DEPENDENCY','提交时前置已失效');
      if(readiness.inputs.some(i=>t.startInputs[i.ref]!==i.version))deny('E_STALE_VERSION','提交所基于的前置版本已过期');
      const next=t.version+1;
      if(t.version){
        this.db.prepare("UPDATE d21_versions SET state='expired' WHERE ticket=? AND version=?").run(ticket,t.version);
        this.db.prepare("UPDATE d21_reviews SET state='expired' WHERE ticket=? AND version=?").run(ticket,t.version);
      }
      this.db.prepare("INSERT INTO d21_versions VALUES(?,?,?,'review_pending',?,?,?)").run(ticket,next,sha,json(meta),json(t.startInputs),now());
      this.db.prepare("UPDATE d21_tickets SET state='review_pending',version=?,current_sha=?,integration_sha=NULL,updated_at=? WHERE ticket=?").run(next,sha,now(),ticket);this.invalidateOracle();
      const invalidated=t.version?this.invalidateDependents(ticket):[];
      this.event('commit-submitted',{ticket,version:next,sha,meta,invalidated});return {ticket,version:next,sha,state:'review_pending',invalidated};
    })();
  }
  review(ticket,{reviewer,sha,verdict,receiptId,findings=[]}){
    return this.db.transaction(()=>{
      const t=this.readTicket(ticket);if(!t)deny('E_TICKET','未知任务');
      if(reviewer!==t.reviewer_id||reviewer===t.member_id)deny('E_REVIEW_REQUIRED','复核者必须与配置绑定，非原作者');
      if(!['PASS','FAIL'].includes(verdict))deny('E_REVIEW_REQUIRED','未知/超时不作为复核结论');
      nonempty(receiptId,'receiptId','E_RECEIPT',256);commit(sha);
      const known=this.db.prepare('SELECT * FROM d21_reviews WHERE receipt_id=?').get(receiptId);
      if(known){if(known.ticket!==ticket||known.sha!==sha||known.reviewer_id!==reviewer||known.verdict!==verdict||known.findings_json!==json(findings))deny('E_REPLAY_CONFLICT','原复核回执漂移');return {duplicate:true,accepted:false,state:t.state,failCount:t.fail_count,receipt:known,invalidated:[]};}
      if(t.current_sha!==sha||t.state!=='review_pending')deny('E_STALE_VERSION','复核必须作用于当前待复核版本');
      let fails=t.fail_count;let state;
      if(verdict==='PASS'){state='passed';fails=0;}else{
        // A distinct receipt alone cannot turn the same commit into another failed version.
        if(this.db.prepare("SELECT 1 FROM d21_reviews WHERE ticket=? AND sha=? AND verdict='FAIL'").get(ticket,sha))deny('E_REPLAY_CONFLICT','此提交的明确 FAIL 已计数，禁止重复计数');
        fails++;state=fails>=4?'fault':'rework';
      }
      this.db.prepare("INSERT INTO d21_reviews VALUES(?,?,?,?,?,?,'current',?,?)").run(receiptId,ticket,t.version,sha,reviewer,verdict,json(findings),now());
      this.db.prepare('UPDATE d21_versions SET state=? WHERE ticket=? AND version=?').run(verdict==='PASS'?'passed':'failed',ticket,t.version);
      this.db.prepare('UPDATE d21_tickets SET state=?,fail_count=?,integration_sha=NULL,updated_at=? WHERE ticket=?').run(state,fails,now(),ticket);
      this.invalidateOracle();const invalidated=verdict==='FAIL'?this.invalidateDependents(ticket):[];
      this.event('review',{ticket,sha,reviewer,verdict,receiptId,findings,state,failCount:fails,invalidated});
      if(state==='fault')this.event('execution-fault',{ticket,reason:'连续四轮审核未通过',failCount:fails});
      return {accepted:true,state,failCount:fails,invalidated};
    })();
  }
  // An explicitly authorized re-review of an integrated current commit, e.g. when
  // stronger acceptance evidence reveals a problem. Keep the old PASS but expire it.
  // The real reviewer must still return a new actual receipt; no FAIL is fabricated.
  requestReReview(ticket,reason){
    return this.db.transaction(()=>{
      const t=this.readTicket(ticket);if(!t||!['integrated','passed'].includes(t.state))deny('E_STATE','仅可重新复核已审核当前成果');
      this.db.prepare("UPDATE d21_tickets SET state='review_pending',integration_sha=NULL,updated_at=? WHERE ticket=?").run(now(),ticket);
      this.db.prepare("UPDATE d21_versions SET state='review_pending' WHERE ticket=? AND version=?").run(ticket,t.version);
      this.db.prepare("UPDATE d21_reviews SET state='expired' WHERE ticket=? AND version=?").run(ticket,t.version);
      this.invalidateOracle();const invalidated=this.invalidateDependents(ticket);this.event('re-review-requested',{ticket,reason,invalidated});return invalidated;
    })();
  }
  // Triggered by actual review rejection or explicit authorized reopening of an already
  // integrated ticket. This changes evidence validity and requires rework in original task.
  reopenTicket(ticket,reason){
    return this.db.transaction(()=>{
      const t=this.readTicket(ticket);if(!t||!['integrated','passed'].includes(t.state))deny('E_STATE','仅可重新打开已审核当前成果');
      this.db.prepare("UPDATE d21_tickets SET state='rework',integration_sha=NULL,updated_at=? WHERE ticket=?").run(now(),ticket);
      this.db.prepare("UPDATE d21_versions SET state='expired' WHERE ticket=? AND version=?").run(ticket,t.version);
      this.db.prepare("UPDATE d21_reviews SET state='expired' WHERE ticket=? AND version=?").run(ticket,t.version);
      this.invalidateOracle();const invalidated=this.invalidateDependents(ticket);this.event('reopened',{ticket,reason,invalidated});return invalidated;
    })();
  }
  invalidateDependents(ticket){
    const visited=new Set([ticket]);const invalidated=[];
    const walk=id=>{
      for(const d of this.listTickets()){
        if(visited.has(d.ticket)||!d.contract.dependencies.includes(id))continue;
        visited.add(d.ticket);
        if(d.version>0||d.state==='running'){
          if(d.state!=='fault'){
            this.db.prepare("UPDATE d21_tickets SET state='stale',integration_sha=NULL,updated_at=? WHERE ticket=?").run(now(),d.ticket);
            this.db.prepare("UPDATE d21_versions SET state='expired' WHERE ticket=? AND version=?").run(d.ticket,d.version);
            this.db.prepare("UPDATE d21_reviews SET state='expired' WHERE ticket=? AND version=?").run(d.ticket,d.version);
            const obsolete=this.db.prepare("SELECT * FROM d21_queue WHERE ticket=? AND kind IN ('review','reviewer') AND state='queued'").all(d.ticket);
            for(const q of obsolete){this.db.prepare("UPDATE d21_queue SET state='canceled',released_at=? WHERE ordinal=?").run(now(),q.ordinal);this.event('queued-canceled',{taskId:q.task_id,reason:'upstream evidence expired'});}
            invalidated.push(d.ticket);
          }
        }
        walk(d.ticket);
      }
    };walk(ticket);if(invalidated.length)this.event('dependents-invalidated',{ticket,invalidated});return invalidated;
  }
  markIntegrated(ticket,sha,integrationSha=sha){
    return this.db.transaction(()=>{
      const t=this.readTicket(ticket);if(!t||t.current_sha!==sha||t.state!=='passed')deny('E_STALE_VERSION','仅可集成指定复核通过的当前版本');
      commit(integrationSha,'integrationSha');
      const r=this.db.prepare("SELECT * FROM d21_reviews WHERE ticket=? AND version=? AND state='current' AND verdict='PASS' AND sha=?").get(ticket,t.version,sha);
      if(!r)deny('E_REVIEW_REQUIRED','缺当前独立 PASS');
      const readiness=this.ready(ticket);if(!readiness.ready||readiness.inputs.some(i=>t.startInputs[i.ref]!==i.version))deny('E_STALE_VERSION','集成时上游依赖证据已过期');
      this.db.prepare("UPDATE d21_tickets SET state='integrated',integration_sha=?,updated_at=? WHERE ticket=?").run(integrationSha,now(),ticket);
      this.invalidateOracle();this.event('integrated',{ticket,sha,integrationSha});return this.readTicket(ticket);
    })();
  }
  invalidateOracle(){this.db.prepare('DELETE FROM d21_oracle').run();}
  recordOracle(integrationSha,result){commit(integrationSha,'integrationSha');this.db.prepare('INSERT INTO d21_oracle VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET integration_sha=excluded.integration_sha,result_json=excluded.result_json,at=excluded.at').run(integrationSha,json(result),now());this.event('oracle',{integrationSha,result});}
  canDeliver({integrationSha,requiredTickets,oracle=false}={}){
    const ts=this.listTickets();const target=requiredTickets?ts.filter(t=>requiredTickets.includes(t.ticket)):ts;
    const unknown=this.db.prepare("SELECT request_key FROM d21_requests WHERE state='unknown'").all();
    const blockers=target.filter(t=>t.state!=='integrated').map(t=>({ticket:t.ticket,state:t.state}));
    if(!target.length||requiredTickets?.some(t=>!target.find(x=>x.ticket===t)))blockers.push({state:'missing required tickets'});
    if(unknown.length)blockers.push({state:'unknown requests',keys:unknown.map(x=>x.request_key)});
    const o=this.db.prepare('SELECT * FROM d21_oracle WHERE id=1').get();
    if(oracle&&(!o||o.integration_sha!==integrationSha||parse(o.result_json).pass!==true))blockers.push({state:'oracle not current PASS'});
    return {ready:!blockers.length,blockers,tickets:target.map(x=>({ticket:x.ticket,sha:x.current_sha,integrationSha:x.integration_sha,state:x.state})),oracle:o?{integrationSha:o.integration_sha,result:parse(o.result_json)}:null};
  }
  snapshot(){
    return {config:this.config(),state:this.state(),requests:this.db.prepare('SELECT * FROM d21_requests ORDER BY rowid').all(),tickets:this.listTickets(),
      queue:this.db.prepare('SELECT * FROM d21_queue ORDER BY ordinal').all(),versions:this.db.prepare('SELECT * FROM d21_versions ORDER BY rowid').all(),
      reviews:this.db.prepare('SELECT * FROM d21_reviews ORDER BY rowid').all(),interruptions:this.db.prepare('SELECT * FROM d21_interruptions ORDER BY rowid').all(),events:this.db.prepare('SELECT * FROM d21_events ORDER BY seq').all(),oracle:this.db.prepare('SELECT * FROM d21_oracle WHERE id=1').get()??null};
  }
}
