// D22 research-only candidate: plan and structured result boundaries, on a fresh private DB.
// Actual M14 actor/process/session identity, Git facts and test evidence must be established by the host.
// The copied D21 ledger remains the version/queue/recovery substrate; all model-facing writes use D22 methods.
import {createHash} from 'node:crypto';
import {D21Ledger,D21Rejected} from './ledger.mjs';
export {D21Rejected as D22Rejected};
const own=(o,k)=>Object.hasOwn(o,k);
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):
  Array.isArray(v)?'['+v.map(canonical).join(',')+']':
    '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const digest=v=>createHash('sha256').update(canonical(v)).digest('hex');
const json=JSON.stringify,parse=JSON.parse,now=()=>new Date().toISOString();
function deny(code,detail,rule){
  const e=new D21Rejected(code,rule?rule+' '+PLAN_RULES[rule]+'；'+detail:detail);if(rule)e.rule=rule;throw e;
}
function object(v,label,code='E_FIELD'){
  if(!v||typeof v!=='object'||Array.isArray(v))deny(code,label+' 必须是对象');return v;
}
function text(v,label,code='E_FIELD',max=8192){
  if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(v))deny(code,label+' 必须为非空合法文本');return v.trim();
}
function fields(v,required,optional=[],special={}){
  for(const k of required)if(!own(v,k))deny(special[k]??'E_FIELD','缺少 '+k);
  for(const k of Object.keys(v))if(!required.includes(k)&&!optional.includes(k))deny(special[k]??'E_FIELD','不接受调用者字段 '+k);
}
function list(v,label,fn,{empty=false,max=100}={}){
  if(!Array.isArray(v)||(!empty&&!v.length)||v.length>max)deny('E_FIELD',label+' 必须是合法数组');
  const xs=v.map((x,i)=>fn(x,label+'['+i+']'));
  if(new Set(xs.map(canonical)).size!==xs.length)deny('E_DUPLICATE',label+' 有重复项');
  return xs;
}
function identifier(v,label='ticket'){
  const s=text(v,label,'E_TICKET',128);
  if(s!==v||!/^[-a-zA-Z0-9_]{1,128}$/.test(s))deny('E_TICKET',label+' 非法');return s;
}
function safePath(raw,label='path'){
  const s=text(raw,label,'E_SCOPE',512);
  if(s!==raw||s!==s.normalize('NFC')||s.startsWith('/')||s.startsWith('~')||/[\\:%?#*\n\r\t]/u.test(s)||
    s.split('/').some(p=>!p||p==='.'||p==='..'||p==='.git'||p!==p.trim()||/[. ]$/u.test(p)))deny('E_SCOPE',label+' 不是无穿越规范相对路径','PL4');
  return s;
}
const sha=v=>{if(typeof v!=='string'||!/^([a-f0-9]{40}|[a-f0-9]{64})$/.test(v))deny('E_INPUT_VERSION','不是 Git 完整 SHA');return v;};
const allowed=(p,scope)=>scope.some(s=>{const x=s.replace(/\/\*\*$/,'');return p===x||p.startsWith(x+'/');});
const overlap=(a,b)=>a.some(p=>b.some(q=>p===q||p.startsWith(q+'/')||q.startsWith(p+'/')));
export const PLAN_RULES={
  PL1:'冻结 AC 每项至少由一个 ticket 覆盖。',
  PL2:'两个无依赖顺序的 ticket 不得有相交的 outputs。',
  PL3:'所有 dependsOn 必须引用合法 ticket，且图无环。',
  PL4:'owner 必须是可用的冻结作者，独立复核者有效，outputs 在其授权范围。',
  PL5:'单票 AC 数和准确输出文件数不得超过冻结的 K/F。',
  PL6:'至少两名可用作者且计划最大并行宽度等于 1 时，须说明串行 rationale。'
};
const string={type:'string'};
const strArray={type:'array',items:string};
export const PLAN_SCHEMA={type:'object',additionalProperties:false,required:['tickets'],properties:{
  tickets:{type:'array',minItems:1,items:{type:'object',additionalProperties:false,required:['ticket','goal','owner','acceptance','outputs','dependsOn','kind'],properties:{
    ticket:{type:'string',description:'Stable unique ticket ID, ASCII letters/digits/_/-.'},goal:string,owner:{type:'string',description:'Frozen author member profileId.'},
    acceptance:{...strArray,description:'Frozen acceptance criterion identifiers, ACxx.'},
    outputs:{...strArray,description:'Exact project-relative files to produce/modify.'},dependsOn:{...strArray,description:'IDs of predecessor tickets in this same plan.'},
    kind:{type:'string',enum:['interface','implementation']}}}},
  interfaces:{type:'array',description:'Optional declarations; each entry must name an existing ticket whose kind is interface. Omit this array if no such ticket exists. This is a schema rule, not a requirement to choose interface tickets.',items:{type:'object',additionalProperties:false,required:['ticket','agreement'],properties:{ticket:{type:'string',description:'Existing ticket ID with kind=interface (not implementation).'},agreement:string}}},
  rationale:{type:'string',description:'Reason for this plan structure; serial plans require a reason when PL6 applies.'},
  revisionReason:{type:'string',description:'Reason for changing an already accepted plan.'}
}};
export const DELEGATE_SCHEMA={type:'object',additionalProperties:false,required:['ticket','instructions'],properties:{ticket:string,instructions:{type:'string',description:'Natural-language handoff; only the ticket reference and this explanation are supplied by the leader.'}}};
export const SUBMIT_WORK_SCHEMA={type:'object',additionalProperties:false,required:['commit','tests'],properties:{
  commit:{type:'string',description:'Actual full Git HEAD of this private worktree.'},
  tests:{type:'string',description:'Actual test commands executed and outcomes (honest summary). Host independently verifies tests.'}
}};
export const SUBMIT_REVIEW_SCHEMA={type:'object',additionalProperties:false,required:['sha','verdict','issues'],properties:{
  sha:{type:'string',description:'Exact current candidate Git SHA.'},verdict:{type:'string',enum:['PASS','FAIL','BLOCKED']},
  issues:{type:'array',items:{type:'object',additionalProperties:false,required:['description'],properties:{
    description:string,ac:{type:'string',description:'Frozen acceptance ID if applicable.'},evidence:{type:'string',description:'Concrete reproducible command/output, location or verification evidence.'}}}}
}};
export const HOST_FILLED_FIELDS=['requestKey','profileId','profileRevision','model','access','workspaceMode','reviewer','outputs','acceptance','dependencies','inputs'];
export const defaultPlanRules=({requiredAC,maxAcceptance=10,maxFiles=6,serialRationale=true})=>({requiredAC,maxAcceptance,maxFiles,serialRationale});
function rulesOf(config){
  const r=config.planRules;
  if(!r||!Array.isArray(r.requiredAC)||!r.requiredAC.length||new Set(r.requiredAC).size!==r.requiredAC.length||
    r.requiredAC.some(a=>typeof a!=='string'||!/^AC[0-9]{2,}$/.test(a))||!Number.isInteger(r.maxAcceptance)||r.maxAcceptance<1||
    !Number.isInteger(r.maxFiles)||r.maxFiles<1||typeof r.serialRationale!=='boolean')deny('E_CONFIG','planRules 必须明确冻结 requiredAC、规模及串行说明开关');
  return r;
}
// Maximum parallel width is the maximum antichain of the dependency partial order,
// computed via the DAG's transitive closure and bipartite matching (Dilworth).
function graph(tickets){
  const mapping=new Map(tickets.map(t=>[t.ticket,t]));
  if(mapping.size!==tickets.length)deny('E_PLAN_DEPENDENCY','ticket ID 重复','PL3');
  for(const t of tickets){
    if(t.dependsOn.some(d=>!mapping.has(d)||d===t.ticket))deny('E_PLAN_DEPENDENCY','依赖不存在或自依赖: '+t.ticket,'PL3');
  }
  const reach=new Map,visiting=new Set();
  function ancestors(id){
    if(reach.has(id))return reach.get(id);
    if(visiting.has(id))deny('E_PLAN_DEPENDENCY','依赖图存在环','PL3');
    visiting.add(id);
    const s=new Set();
    for(const d of mapping.get(id).dependsOn){
      s.add(d);for(const a of ancestors(d))s.add(a);
    }
    visiting.delete(id);reach.set(id,s);return s;
  }
  for(const id of mapping.keys())ancestors(id);
  const matching=new Map();
  function augment(id,seen){
    for(const d of reach.get(id)){
      if(seen.has(d))continue;seen.add(d);
      if(!matching.has(d)||augment(matching.get(d),seen)){matching.set(d,id);return true;}
    }
    return false;
  }
  let size=0;
  for(const id of mapping.keys())if(augment(id,new Set()))size++;
  return {reach,width:mapping.size-size};
}
export function summarizePlan(raw,requiredAC=[]){
  try{
    const tickets=raw?.tickets;
    if(!Array.isArray(tickets)||!tickets.length)return null;
    const ac=new Set(tickets.flatMap(t=>Array.isArray(t?.acceptance)?t.acceptance:[]));
    let width=null;try{if(tickets.every(t=>typeof t?.ticket==='string'&&Array.isArray(t.dependsOn)))width=graph(tickets).width;}catch{/* metrics for invalid plans: graph width unknown */}
    return {ticketCount:tickets.length,maxParallelWidth:width,interfaceCount:tickets.filter(t=>t?.kind==='interface').length,
      interfaceFirst:tickets.some(t=>t?.kind==='interface'),coverage:requiredAC.filter(x=>ac.has(x)).length,totalRequiredAC:requiredAC.length,
      missingAC:requiredAC.filter(x=>!ac.has(x)),maxAcceptance:Math.max(...tickets.map(t=>Array.isArray(t?.acceptance)?t.acceptance.length:0)),
      maxFiles:Math.max(...tickets.map(t=>Array.isArray(t?.outputs)?t.outputs.length:0))};
  }catch{return null;}
}
export function validatePlan(raw,config){
  const rules=rulesOf(config),members=config.members;
  object(raw,'plan');
  fields(raw,['tickets'],['interfaces','rationale','revisionReason']);
  const special={reviewer:'E_REVIEW_REQUIRED',profileId:'E_MEMBER',access:'E_SCOPE',workspaceMode:'E_SCOPE',inputs:'E_INPUT_VERSION'};
  const tickets=list(raw.tickets,'tickets',(v,label)=>{
    object(v,label);
    fields(v,['ticket','goal','owner','acceptance','outputs','dependsOn','kind'],[],special);
    const t=identifier(v.ticket,label+'.ticket'),owner=text(v.owner,label+'.owner','E_MEMBER',128);
    const m=members.find(m=>m.profileId===owner);
    if(m?.role==='lead')deny('E_SELF_REVIEW','负责人不能给自己分配写任务','PL4');
    if(!m||m.role!=='author'||m.access!=='write'||m.available===false)deny('E_MEMBER','owner 非可用冻结作者 '+owner,'PL4');
    const r=members.find(x=>x.profileId===m.reviewer);
    if(!r||r.role!=='reviewer'||r.access!=='read'||r.available===false)deny('E_REVIEW_REQUIRED','无可用独立审核者 '+owner,'PL4');
    if(!['interface','implementation'].includes(v.kind))deny('E_PLAN_KIND','kind 非法','PL4');
    const outputs=list(v.outputs,label+'.outputs',safePath);
    if(outputs.some(p=>!allowed(p,m.scope??[])||p===config.specRef))deny('E_SCOPE','输出超出冻结 scope: '+t,'PL4');
    if(outputs.some((p,i)=>overlap([p],outputs.slice(i+1))))deny('E_SCOPE','单票输出必须是准确且无包含关系的文件','PL4');
    const acceptance=list(v.acceptance,label+'.acceptance',(x,l)=>text(x,l,'E_ACCEPTANCE',128),{empty:true});
    if(acceptance.some(a=>!rules.requiredAC.includes(a)))deny('E_PLAN_COVERAGE','验收 ID 不属于冻结列表: '+t,'PL1');
    const dependsOn=list(v.dependsOn,label+'.dependsOn',identifier,{empty:true});
    return {ticket:t,goal:text(v.goal,label+'.goal'),owner,acceptance,outputs,dependsOn,kind:v.kind};
  });
  const g=graph(tickets);
  const metrics=summarizePlan({tickets},rules.requiredAC);
  if(metrics.missingAC.length)deny('E_PLAN_COVERAGE','缺少 '+metrics.missingAC.join(','),'PL1');
  for(const [i,a] of tickets.entries())for(const b of tickets.slice(i+1)){
    if(overlap(a.outputs,b.outputs)&&!g.reach.get(a.ticket).has(b.ticket)&&!g.reach.get(b.ticket).has(a.ticket))
      deny('E_PLAN_OUTPUT_CONFLICT','无依赖顺序的文件相交: '+a.ticket+','+b.ticket,'PL2');
  }
  const oversized=tickets.filter(t=>t.acceptance.length>rules.maxAcceptance||t.outputs.length>rules.maxFiles);
  if(oversized.length)deny('E_PLAN_SIZE','K='+rules.maxAcceptance+'，F='+rules.maxFiles+'，超限 '+oversized.map(t=>t.ticket).join(','),'PL5');
  const rationale=raw.rationale===undefined?'':text(raw.rationale,'rationale');
  if(rules.serialRationale&&members.filter(m=>m.role==='author'&&m.available!==false).length>=2&&g.width===1&&!rationale)
    deny('E_PLAN_SERIAL','缺少串行说明','PL6');
  const interfaces=raw.interfaces===undefined?[]:list(raw.interfaces,'interfaces',(v,l)=>{
    object(v,l);fields(v,['ticket','agreement']);const t=identifier(v.ticket,l+'.ticket');
    if(!tickets.some(x=>x.ticket===t&&x.kind==='interface'))deny('E_PLAN_INTERFACE','接口约定没有对应的 interface 票: '+t,'PL3');
    return {ticket:t,agreement:text(v.agreement,l+'.agreement')};
  },{empty:true});
  const revisionReason=raw.revisionReason===undefined?'':text(raw.revisionReason,'revisionReason');
  return {tickets,interfaces,rationale,revisionReason,metrics};
}
function stableActor(c,ledger,actor,requireLead=false){
  object(actor,'actor','E_CALLER');
  for(const k of ['projectId','teamId','workId'])if(actor[k]!==c[k])deny('E_CALLER',k+' 不属于冻结 Work');
  // The host derives actor Work identity; the planner itself never supplies a revision.
  if(actor.planRevision!==c.planRevision&&actor.planRevision!==ledger.currentPlan()?.revision)deny('E_CALLER','caller planRevision 不符');
  const m=ledger.member(actor.profileId);
  if(!m||m.role==='outsider'||m.available===false||(requireLead&&m.role!=='lead'))deny('E_CALLER','调用者不是当前授权角色');
  const runId=text(actor.runId,'runId','E_CALLER',128),taskId=text(actor.taskId??actor.parentTaskId,'taskId','E_CALLER',128);
  return {member:m,runId,taskId};
}

export class D22Ledger extends D21Ledger{
  constructor(db,config){
    if(config)rulesOf(config);
    super(db,config);
    rulesOf(this.config());
    db.exec(`
      CREATE TABLE IF NOT EXISTS d22_plans(ordinal INTEGER PRIMARY KEY AUTOINCREMENT,revision TEXT UNIQUE NOT NULL,digest TEXT NOT NULL,plan_json TEXT NOT NULL,owner_task TEXT NOT NULL,created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS d22_plan_calls(seq INTEGER PRIMARY KEY AUTOINCREMENT,raw_json TEXT NOT NULL,metrics_json TEXT,actor_json TEXT,accepted INTEGER NOT NULL,action TEXT,code TEXT,rule TEXT,detail TEXT,revision TEXT,at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS d22_work_submissions(ticket TEXT NOT NULL,sha TEXT NOT NULL,task_id TEXT NOT NULL,tests TEXT NOT NULL,receipt_json TEXT NOT NULL,at TEXT NOT NULL,PRIMARY KEY(ticket,sha));
      CREATE TABLE IF NOT EXISTS d22_review_submissions(receipt_id TEXT PRIMARY KEY,ticket TEXT NOT NULL,sha TEXT NOT NULL,version INTEGER NOT NULL,reviewer_id TEXT NOT NULL,task_id TEXT NOT NULL,verdict TEXT NOT NULL CHECK(verdict IN('PASS','FAIL','BLOCKED')),issues_json TEXT NOT NULL,receipt_json TEXT NOT NULL,state TEXT NOT NULL,at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS d22_delivery(id INTEGER PRIMARY KEY CHECK(id=1),integration_sha TEXT NOT NULL,summary TEXT NOT NULL,receipt_json TEXT NOT NULL,at TEXT NOT NULL);
    `);
  }
  currentPlan(){
    const r=this.db.prepare('SELECT * FROM d22_plans ORDER BY ordinal DESC LIMIT 1').get();
    return r?{...parse(r.plan_json),revision:r.revision,digest:r.digest,ownerTask:r.owner_task,ordinal:r.ordinal}:null;
  }
  listPlans(){return this.db.prepare('SELECT * FROM d22_plans ORDER BY ordinal').all().map(r=>({...parse(r.plan_json),revision:r.revision,digest:r.digest,ownerTask:r.owner_task,ordinal:r.ordinal}));}
  listPlanCalls(){return this.db.prepare('SELECT * FROM d22_plan_calls ORDER BY seq').all().map(r=>({...r,raw:parse(r.raw_json),metrics:r.metrics_json?parse(r.metrics_json):null,actor:r.actor_json?parse(r.actor_json):null}));}
  planCall(raw,actor,out){
    const m=summarizePlan(raw,this.config().planRules.requiredAC);
    const safeActor=actor&&typeof actor==='object'?Object.fromEntries(['projectId','teamId','workId','planRevision','profileId','runId','taskId'].filter(k=>own(actor,k)).map(k=>[k,actor[k]])):null;
    this.db.prepare('INSERT INTO d22_plan_calls(raw_json,metrics_json,actor_json,accepted,action,code,rule,detail,revision,at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(json(raw??null),m?json(m):null,safeActor?json(safeActor):null,out.accepted?1:0,out.action??null,out.code??null,out.rule??null,out.detail??null,out.revision??null,now());
  }
  submitPlan(raw,actor){
    try{
      return this.db.transaction(()=>{
        const c=this.config(),{taskId}=stableActor(c,this,actor,true),normalized=validatePlan(raw,c),prior=this.currentPlan();
        if(prior&&prior.ownerTask!==taskId)deny('E_CALLER','计划属于另一真实负责人 task');
        const intent={tickets:normalized.tickets,interfaces:normalized.interfaces,rationale:normalized.rationale};
        const hash=digest(intent);
        if(prior?.digest===hash){
          this.planCall(raw,actor,{accepted:true,action:'reuse-original',revision:prior.revision});return {action:'reuse-original',plan:prior};
        }
        if(this.db.prepare('SELECT 1 FROM d22_delivery WHERE id=1').get())deny('E_STATE','已交付 Work 禁止新修订');
        if(prior&&!normalized.revisionReason)deny('E_PLAN_REVISION','修改已接纳计划必须说明 revisionReason');
        // A new plan may refine only not-yet-registered tickets. Unknown original requests,
        // accepted work and their artifact contracts must never disappear or drift.
        if(prior){
          const old=prior.tickets;
          for(const row of this.db.prepare('SELECT ticket,state FROM d21_requests').all()){
            const before=old.find(t=>t.ticket===row.ticket),after=normalized.tickets.find(t=>t.ticket===row.ticket);
            if(!before||!after||digest(before)!==digest(after)||
              digest(prior.interfaces.filter(x=>x.ticket===row.ticket))!==digest(normalized.interfaces.filter(x=>x.ticket===row.ticket)))
              deny(row.state==='unknown'?'E_UNKNOWN_ORIGINAL':'E_PLAN_REVISION','原受理/待核票不得删除或更改: '+row.ticket);
          }
        }
        const revision=prior?'r'+(prior.ordinal+1):c.planRevision;
        this.db.prepare('INSERT INTO d22_plans(revision,digest,plan_json,owner_task,created_at) VALUES(?,?,?,?,?)').run(revision,hash,json(normalized),taskId,now());
        const plan=this.currentPlan();this.planCall(raw,actor,{accepted:true,action:'accepted',revision});
        this.event('plan-accepted',{revision,digest:hash,metrics:plan.metrics,ownerTask:taskId});return {action:'accepted',plan};
      })();
    }catch(e){
      this.planCall(raw,actor,{accepted:false,code:e.code??'E_PLAN',rule:e.rule??null,detail:String(e.message??e)});
      throw e;
    }
  }
  // No model-facing legacy field path exists in D22.
  prepare(raw,actor){return this.prepareDelegate(raw,actor);}
  prepareDelegate(raw,actor){
    return this.db.transaction(()=>{
      const c=this.config(),{member:lead,runId,taskId:owner}=stableActor(c,this,actor,true),plan=this.currentPlan();
      if(!plan||plan.ownerTask!==owner)deny('E_PLAN_REQUIRED','委派必须引用该真实负责人已受理计划');
      object(raw,'delegate');
      const special={requestKey:'E_UNKNOWN_ORIGINAL',reviewer:'E_REVIEW_REQUIRED',outputs:'E_SCOPE',profileId:'E_MEMBER',profileRevision:'E_PROFILE_REVISION',model:'E_MODEL',access:'E_SCOPE',workspaceMode:'E_SCOPE',inputs:'E_INPUT_VERSION',acceptance:'E_FIELD',dependencies:'E_DEPENDENCY'};
      fields(raw,['ticket','instructions'],[],special);
      const ticket=identifier(raw.ticket),instructions=text(raw.instructions,'instructions');
      const p=plan.tickets.find(t=>t.ticket===ticket);if(!p)deny('E_TICKET','ticket 不在当前计划');
      const registered=this.db.prepare('SELECT request_key FROM d21_requests WHERE ticket=?').get(ticket);
      if(registered){
        const known=this.readRequest(registered.request_key);
        if(known.contract.owner!==owner||known.contract.instructionsDigest!==digest(instructions))
          deny('E_REPLAY_CONFLICT','同票原键的新意图与原登记不一致，保留原收据');
        this.event('request-replay',{ticket,requestKey:registered.request_key,state:known.state});
        return {action:known.state==='unknown'?'query-original':'reuse-original',contract:known.contract,receipt:known.receipt,state:known.state};
      }
      const target=this.member(p.owner),reviewer=this.member(target.reviewer);
      if(target.role!=='author'||target.access!=='write'||target.available===false||reviewer?.role!=='reviewer'||reviewer.available===false)
        deny('E_MEMBER','冻结计划成员不可调用','PL4');
      if(this.db.prepare('SELECT 1 FROM d22_delivery WHERE id=1').get())deny('E_STATE','已交付 Work 禁止新委派');
      const inputs=[{ref:c.specRef,version:c.specDigest},...p.dependsOn.map(dep=>{
        const d=this.readTicket(dep);
        if(d?.state==='fault')deny('E_DEPENDENCY','前置已执行故障 '+dep);
        return {ref:'ticket:'+dep,version:d?.state==='integrated'&&d.current_sha?d.current_sha:'pending'};
      })];
      // A distinct, ordered dependent may be registered before its predecessor,
      // but cannot consume it until ready()/admit() observes its real current integrated SHA.
      for(const unknown of this.db.prepare("SELECT * FROM d21_requests WHERE state='unknown'").all()){
        const old=parse(unknown.contract_json);
        if(overlap(old.outputs,p.outputs))deny('E_UNKNOWN_ORIGINAL','相交成果已有未核原键 '+unknown.request_key);
      }
      const requestKey=digest({planRevision:plan.revision,ticket,attemptOrdinal:1});
      const core={schema:'d22-handoff-v1',projectId:c.projectId,teamId:c.teamId,workId:c.workId,planRevision:plan.revision,planDigest:plan.digest,owner,
        callerProfileId:lead.profileId,requestKey,attemptOrdinal:1,profileId:target.profileId,profileRevision:target.revision,model:target.model,
        title:p.ticket,access:target.access,workspaceMode:'worktree',ticket,goal:p.goal,inputs,outputs:p.outputs,acceptance:p.acceptance,
        reviewer:reviewer.profileId,dependencies:p.dependsOn,kind:p.kind,interfaces:plan.interfaces.filter(x=>x.ticket===p.ticket||p.dependsOn.includes(x.ticket)),
        instructions,instructionsDigest:digest(instructions)};
      const contract={...core,callerRunId:runId,contractDigest:digest(core)};
      this.db.prepare("INSERT INTO d21_requests VALUES(?,?,?,?,'unknown',NULL,?)").run(requestKey,ticket,json(contract),contract.contractDigest,now());
      this.event('request-prepared',{ticket,requestKey,contractDigest:contract.contractDigest,planRevision:plan.revision});
      return {action:'new',contract};
    })();
  }
  submitWork(ticket,raw,actor,proof){
    return this.db.transaction(()=>{
      const c=this.config(),{member,taskId}=stableActor(c,this,actor),t=this.readTicket(ticket);
      if(!t||member.role!=='author'||member.profileId!==t.member_id||taskId!==t.task_id)deny('E_CALLER','作者工具必须来自自己原任务');
      object(raw,'submission');fields(raw,['commit','tests']);
      const candidate=sha(raw.commit),tests=text(raw.tests,'tests','E_FIELD',32768);
      object(proof,'host Git proof','E_RECEIPT');
      if(proof.head!==candidate)deny('E_INPUT_VERSION','模型提交 SHA 不等于实际 worktree HEAD');
      if(!Array.isArray(proof.changedPaths))deny('E_RECEIPT','缺宿主真实 Git 改动文件列表');
      for(const f of proof.changedPaths){
        if(!t.contract.outputs.includes(safePath(f)))deny('E_SCOPE','实际文件超出计划的准确输出范围: '+f);
      }
      const known=this.db.prepare('SELECT * FROM d22_work_submissions WHERE ticket=? AND sha=?').get(ticket,candidate);
      if(known){
        if(known.task_id!==taskId||known.tests!==tests)deny('E_REPLAY_CONFLICT','原成果提交回执意图不同');
        if(t.current_sha!==candidate)deny('E_STALE_VERSION','原提交已过期');
        return {...parse(known.receipt_json),duplicate:true,currentState:t.state};
      }
      const q=this.queueRow(taskId);
      if(!q||q.state!=='active'||q.ticket!==ticket||!['author','rework'].includes(q.kind))deny('E_CALLER','作者工具必须来自当前活动的成员槽');
      if(!proof.changedPaths.length)deny('E_RECEIPT','新成果无实际 Git 文件变更');
      const r=this.submitCommit(ticket,candidate,{...proof,changedPaths:proof.changedPaths,tool:'wy_submit_work',tests,authorTaskId:taskId});
      const result={...r,accepted:true,tests};
      this.db.prepare('INSERT INTO d22_work_submissions VALUES(?,?,?,?,?,?)').run(ticket,candidate,taskId,tests,json(result),now());
      this.event('structured-work-submitted',{ticket,sha:candidate,taskId,tests});return result;
    })();
  }
  submitReview(ticket,raw,actor,proof){
    try{
      return this.db.transaction(()=>{
        const c=this.config(),{member,taskId}=stableActor(c,this,actor),t=this.readTicket(ticket);
        if(!t||member.role!=='reviewer'||member.profileId!==t.reviewer_id||member.profileId===t.member_id)
          deny('E_REVIEW_REQUIRED','复核工具必须由指定独立审核者调用');
        object(raw,'review');fields(raw,['sha','verdict','issues']);
        object(proof,'review receipt','E_RECEIPT');
        const candidate=sha(raw.sha),receiptId=text(proof.receiptId,'receiptId','E_RECEIPT',256);
        if(!['PASS','FAIL','BLOCKED'].includes(raw.verdict))deny('E_REVIEW_REQUIRED','未知或超时不能充当复核结论');
        const mode=raw.verdict;
        const issueCode=mode==='FAIL'?'E_INVALID_FAIL':'E_FIELD';
        if(!Array.isArray(raw.issues)||raw.issues.length>100||mode!=='PASS'&&!raw.issues.length)deny(issueCode,'FAIL/BLOCKED 必须给出明确问题');
        const issues=raw.issues.map((i,n)=>{
          object(i,'issue '+n,issueCode);
          for(const k of Object.keys(i))if(!['description','ac','evidence'].includes(k))deny(issueCode,'issue 字段不合法 '+k);
          const description=text(i.description,'issue description',issueCode);
          const ac=i.ac===undefined?'':text(i.ac,'issue AC',issueCode,128),evidence=i.evidence===undefined?'':text(i.evidence,'issue evidence',issueCode,32768);
          if(ac&&!c.planRules.requiredAC.includes(ac))deny(issueCode,'未知冻结验收编号 '+ac);
          if(mode==='FAIL'&&!ac&&!evidence)deny('E_INVALID_FAIL','每个 FAIL issue 须引用冻结 AC 或可复现证据');
          return {description,...ac?{ac}:{},...evidence?{evidence}:{}};
        });
        const known=this.db.prepare('SELECT * FROM d22_review_submissions WHERE receipt_id=?').get(receiptId);
        if(known){
          if(known.ticket!==ticket||known.sha!==candidate||known.reviewer_id!==member.profileId||known.task_id!==taskId||known.verdict!==mode||known.issues_json!==json(issues))
            deny('E_REPLAY_CONFLICT','原结构化复核回执意图不同');
          return {...parse(known.receipt_json),duplicate:true,currentState:t.state,receiptState:known.state};
        }
        const q=this.queueRow(taskId);
        if(!q||q.state!=='active'||q.ticket!==ticket||!['reviewer','review'].includes(q.kind))
          deny('E_CALLER','复核必须来自该票当前活动复核任务');
        if(t.current_sha!==candidate||t.state!=='review_pending')deny('E_STALE_VERSION','复核必须作用于当前待复核版本');
        let r;
        if(mode==='BLOCKED'){
          this.db.prepare("UPDATE d21_tickets SET state='review_blocked',integration_sha=NULL,updated_at=? WHERE ticket=?").run(now(),ticket);
          this.db.prepare("UPDATE d21_versions SET state='review_blocked' WHERE ticket=? AND version=?").run(ticket,t.version);
          this.invalidateOracle();r={accepted:true,state:'review_blocked',failCount:t.fail_count,invalidated:[]};
          this.event('review-blocked',{ticket,sha:candidate,receiptId,issues,failCount:t.fail_count});
        }else{
          r=this.review(ticket,{reviewer:member.profileId,sha:candidate,verdict:mode,receiptId,findings:issues});
        }
        this.db.prepare("INSERT INTO d22_review_submissions VALUES(?,?,?,?,?,?,?,?,?,'current',?)").run(receiptId,ticket,candidate,t.version,member.profileId,taskId,mode,json(issues),json(r),now());
        this.event('structured-review-submitted',{ticket,sha:candidate,receiptId,taskId,verdict:mode,issues});return r;
      })();
    }catch(e){
      if(e.code==='E_INVALID_FAIL')this.event('invalid-fail-no-count',{ticket,sha:raw?.sha??null,issues:raw?.issues??null,detail:e.message,receiptId:proof?.receiptId??null});
      throw e;
    }
  }
  retryBlockedReview(ticket,reason){
    return this.db.transaction(()=>{
      const t=this.readTicket(ticket);
      if(!t||t.state!=='review_blocked')deny('E_STATE','只有 BLOCKED 当前候选可重新复核');
      const why=text(reason,'environment repaired reason','E_STATE');
      if(this.db.prepare("SELECT 1 FROM d21_queue WHERE ticket=? AND kind IN ('review','reviewer') AND state IN ('active','unknown','queued')").get(ticket))
        deny('E_LEASE','先核实旧复核任务槽位排空');
      this.db.prepare("UPDATE d22_review_submissions SET state='resolved' WHERE ticket=? AND sha=? AND verdict='BLOCKED' AND state='current'").run(ticket,t.sha);
      this.db.prepare("UPDATE d21_tickets SET state='review_pending',updated_at=? WHERE ticket=?").run(now(),ticket);
      this.db.prepare("UPDATE d21_versions SET state='review_pending' WHERE ticket=? AND version=?").run(ticket,t.version);
      this.event('blocked-review-retry',{ticket,sha:t.sha,reason:why,failCount:t.fail_count});return this.readTicket(ticket);
    })();
  }
  // Tool-submission receipts are retained separately from the D21 lifecycle.
  // Keep their state coherent with versioned reviewer evidence, including
  // dependent expiry, instead of showing a former PASS/FAIL as current.
  syncReviewSubmissionStates(){
    this.db.exec(`UPDATE d22_review_submissions SET state='expired'
      WHERE state='current' AND (
        EXISTS(SELECT 1 FROM d21_reviews r WHERE r.receipt_id=d22_review_submissions.receipt_id AND r.state='expired')
        OR EXISTS(SELECT 1 FROM d21_versions v WHERE v.ticket=d22_review_submissions.ticket
          AND v.version=d22_review_submissions.version AND v.state='expired')
      )`);
  }
  invalidateDependents(ticket){
    const invalidated=super.invalidateDependents(ticket);
    this.syncReviewSubmissionStates();return invalidated;
  }
  canDeliver({integrationSha,requiredTickets,oracle=false}={}){
    const p=this.currentPlan(),planned=p?.tickets.map(t=>t.ticket)??[];
    const result=super.canDeliver({integrationSha,requiredTickets:planned,oracle});
    if(!p)result.blockers.push({state:'no accepted plan'});
    // A delivery request must not hide absent tickets by selecting a subset.
    if(requiredTickets&&canonical([...requiredTickets].sort())!==canonical([...planned].sort()))result.blockers.push({state:'delivery scope differs from current plan'});
    const live=this.db.prepare("SELECT * FROM d21_queue WHERE kind!='lead' AND state IN ('queued','active','unknown')").all();
    if(live.length)result.blockers.push({state:'member queue not terminal',tasks:live.map(q=>q.task_id)});
    result.ready=!result.blockers.length;return result;
  }
  closeDelivery({integrationSha,summary,caller,oracle=true,relations,originalProcessesDrained}){
    return this.db.transaction(()=>{
      const c=this.config(),{taskId}=stableActor(c,this,caller,true),plan=this.currentPlan();
      if(!plan||plan.ownerTask!==taskId)deny('E_CALLER','交付需同一计划负责人');
      sha(integrationSha);const description=text(summary,'summary');
      const known=this.db.prepare('SELECT * FROM d22_delivery WHERE id=1').get();
      if(known){
        if(known.integration_sha!==integrationSha||known.summary!==description)deny('E_REPLAY_CONFLICT','已确认的交付回执意图不同');
        return {...parse(known.receipt_json),duplicate:true};
      }
      const gate=this.canDeliver({integrationSha,oracle});if(!gate.ready)deny('E_REVIEW_REQUIRED','交付门未满足: '+json(gate.blockers));
      if(originalProcessesDrained!==true||!Array.isArray(relations))deny('E_LEASE','缺真实非负责人的进程排空及 M14 关系收口凭据');
      const expected=this.listTickets();
      if(relations.length!==expected.length||expected.some(t=>!relations.some(r=>r.requestKey===t.request_key&&r.childTaskId===t.task_id&&r.deliveryState==='delivered')))
        deny('E_RECEIPT','当前工作全部原 M14 委派关系尚未收口 delivered');
      const response={status:'DELIVERED',integrationCommit:integrationSha,artifacts:gate.tickets,summary:description,relations};
      this.db.prepare('INSERT INTO d22_delivery VALUES(1,?,?,?,?)').run(integrationSha,description,json(response),now());
      this.event('delivery-closed',{integrationSha,planRevision:plan.revision,relations});return response;
    })();
  }
  snapshot(){
    const s=super.snapshot();
    return {...s,plans:this.listPlans(),planCalls:this.listPlanCalls(),
      workSubmissions:this.db.prepare('SELECT * FROM d22_work_submissions ORDER BY rowid').all(),
      reviewSubmissions:this.db.prepare('SELECT * FROM d22_review_submissions ORDER BY rowid').all(),
      delivery:this.db.prepare('SELECT * FROM d22_delivery WHERE id=1').get()??null};
  }
}
