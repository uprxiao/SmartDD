/** Pure, local-only comparison for the B050 B reader phase.
 * Not a provider relay, not an authority oracle, not a qualification service.
 * No HTTP or process access. No external forwarding under any result.
 * Caller must separately implement and validate actual L prep/dispatch and
 * independently derive the real B current product/physical snapshot.
 * This policy is prepared only, not armed on any actual request.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {nativeBaseSystemShape} from './native-base-system.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const obj=v=>!!v&&Object.getPrototypeOf(v)===Object.prototype;
const canon=v=>Array.isArray(v)?v.map(canon):obj(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,canon(x)])):v;
const digest=v=>sha(JSON.stringify(canon(v)));
const same=(a,b)=>digest(a)===digest(b);
const exactKeys=(v,keys,optional=[])=>obj(v)&&keys.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>keys.includes(k)||optional.includes(k));
const hash=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,192}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const inside=(root,p)=>typeof root==='string'&&typeof p==='string'&&p.startsWith(root+'/')&&!p.slice(root.length+1).split('/').some(x=>!x||x==='..'||x==='.');
const cache=v=>!Object.hasOwn(v,'cache_control')||[{type:'ephemeral'},{type:'ephemeral',ttl:'5m'},{type:'ephemeral',ttl:'1h'}].some(x=>same(x,v.cache_control));
const toolNames=['wy_work_memory_catalog','wy_work_memory_read','wy_work_memory_propose','wy_work_memory_pending','wy_work_memory_approve','wy_work_context','wy_work_input','wy_work_reuse_input','wy_work_submit_plan','wy_work_apply_plan','wy_work_prepare_attempt','wy_work_prepare_reattempt','wy_work_dispatch','wy_work_dispatch_receipt','wy_work_result_list','wy_work_result_manifest','wy_work_result_part','wy_work_submit_artifact','wy_work_propose_handoff','wy_work_operation_receipts','wy_work_verify_document','wy_work_document_receipt','wy_work_register_evidence','wy_work_submit_review','wy_work_request_delivery'];
const allowedTop=['model','max_tokens','stream','system','messages','tools','metadata','thinking','output_config','context_management','tool_choice','temperature','top_p','top_k','stop_sequences','service_tier','cache_control'];
const options=v=>digest(Object.fromEntries(Object.entries(v).filter(([k])=>!['system','messages','tools','metadata'].includes(k))));
const literal='B050 本轮合成登记规则：纸盒编号须由本轮明确确认；此记忆不授予执行、文件或外部权限。';
export const policyFacts=Object.freeze({markdownSHA:sha(literal),markdownBytes:Buffer.byteLength(literal,'utf8'),title:'B050 独立合成登记规则'});
const shapeOnly=v=>({schema:v.schema,shapeDigest:v.shapeDigest,blockDigests:v.blockDigests,roleBlockIndex:v.roleBlockIndex,blockCount:v.blockCount});
const plainText=v=>typeof v==='string'?v:Array.isArray(v)&&v.length===1&&exactKeys(v[0],['type','text'])&&v[0].type==='text'&&typeof v[0].text==='string'?v[0].text:null;
function bounded(v){
 const pending=[[v,0]];let n=0;
 while(pending.length){const [x,d]=pending.pop();if(++n>25000||d>32)return false;
 if(x===null||typeof x==='boolean'||typeof x==='string'||typeof x==='number'&&Number.isFinite(x))continue;
 if(!obj(x)&&!Array.isArray(x)||Object.keys(x).some(k=>['__proto__','constructor','prototype'].includes(k)))return false;
 for(const a of Object.values(x))pending.push([a,d+1]);}
 return Buffer.byteLength(JSON.stringify(v))<=4*1024*1024;
}
/** An independent owner oracle MUST establish the actual B physical current
 * product claims and authorization; no snapshot field grants capability.
 * expectedEnvelope must reflect separately observed actual B Work native
 * shape, not a qualification-only, mock, or newly received unknown payload.
 * Offline unit comparison returns only nextCheck, never localResponseAllowed.
 */
export function checkB050ReaderRequest({body,path,anchor,current,expectedEnvelope,ledger,assertOwnerScope}={}){
 try{
  assert(path==='/v1/messages'&&obj(body)&&bounded(body)&&Object.keys(body).every(k=>allowedTop.includes(k)));
  assert(body.model==='claude-opus-5-5'&&body.output_config?.effort==='high'&&body.stream===true);
  assert(Number.isInteger(body.max_tokens)&&body.max_tokens>0&&body.max_tokens<=128000);
  assert(anchor?.fixture==='DEV117-B050-physical-controlled-native-read'&&anchor.scope==='local-only controlled native read; original actual provider qualification proof only, no real model reasoning or E');
  assert(anchor.target?.model===body.model&&anchor.target.effort===body.output_config.effort&&anchor.target.kind==='profile');
  assert(inside('/private/tmp/willyou-dev117-native-contract.WftDEX',anchor.runRoot)&&inside(anchor.runRoot,anchor.userData));
  assert([anchor.projectId,anchor.teamId,anchor.workId,anchor.leadId,anchor.authorId,anchor.readerId,anchor.readerRevisionId,anchor.target.profileId,anchor.approvedRead?.id,anchor.approvedRead?.revisionId,anchor.sourceRevisionId,anchor.proposalId].every(uuid));
  assert(new Set([anchor.leadId,anchor.authorId,anchor.readerId]).size===3&&anchor.privateSourceId!==anchor.approvedRead.id);
  assert(hash(anchor.approvedRead.digest)&&hash(anchor.approvedRevisionDigest)&&anchor.markdownSHA===policyFacts.markdownSHA&&anchor.markdownBytes===122&&anchor.approvedTitle===policyFacts.title);
  assert(current?.source==='independent-current-product-and-physical-snapshot'&&current.verified===true&&typeof assertOwnerScope==='function'&&assertOwnerScope(current,anchor)===true);
  assert(current.phase==='work-execution'&&current.phaseBinding==='accepted'&&current.ownerMemberId===anchor.readerId&&current.memberRevisionId===anchor.readerRevisionId&&current.nodeKey==='one');
  assert(current.workId===anchor.workId&&current.projectId===anchor.projectId&&current.teamId===anchor.teamId&&uuid(current.workRunId));
  assert(current.driverId==='claude-sdk'&&current.profileId===anchor.target.profileId&&current.proofState==='verified'&&current.proofId===anchor.originalProof.id&&current.proofDigest===anchor.originalProof.digest);
  assert(current.proofInvalidatedAt===null&&current.profileCurrent===true&&current.state==='active'&&['started','dispatching'].includes(current.turnStatus));
  assert([current.taskId,current.runId,current.turnId,current.nativeBindingId,current.nativeSessionId,current.nativeTurnId].every(safeId)&&current.generation>0);
  assert(current.physicalCurrent===true&&current.nativeMemoryEmpty===true&&Number.isInteger(current.pid)&&current.pid>0&&typeof current.processStartedAt==='string');
  assert(inside(anchor.userData+'/bot-private-attempts',current.cwd)&&inside(anchor.userData+'/agents/claude',current.stateRoot));
  assert(same(current.approvedRead,anchor.approvedRead)&&current.approvedSource==='user'&&current.activeRevision===true);
  assert(expectedEnvelope?.source==='observed-actual-private-B-work-envelope'&&expectedEnvelope.optionDigests?.includes(options(body))&&hash(expectedEnvelope.baseShape?.shapeDigest));
  const role=current.role;
  assert(role&&typeof role.prefix==='string'&&role.prefix.startsWith('## SOUL\nWY-DEV117-B050-B')&&hash(role.payloadDigest)&&Number.isInteger(role.staticPayloadBytes)&&role.staticPayloadBytes>0&&role.staticPayloadBytes<=256*1024);
  const sys=typeof body.system==='string'?[{type:'text',text:body.system}]:body.system;
  assert(Array.isArray(sys));const found=[];
  for(const b of sys){
   assert(exactKeys(b,['type','text'],['cache_control'])&&b.type==='text'&&typeof b.text==='string'&&cache(b));
   const bytes=Buffer.from(b.text),prefix=Buffer.from(role.prefix);
   for(let i=bytes.indexOf(prefix);i>=0;i=bytes.indexOf(prefix,i+prefix.length)){
    const raw=bytes.subarray(i,i+role.staticPayloadBytes),p=raw.toString('utf8');
    assert(raw.length===role.staticPayloadBytes&&Buffer.from(p).equals(raw)&&sha(p)===role.payloadDigest);found.push(p);
   }
  }
  assert(found.length===1);
  const base=nativeBaseSystemShape(sys,{rolePayload:found[0],cwd:current.cwd,stateRoot:current.stateRoot,nativeMemoryEmpty:true});
  assert(base&&same(shapeOnly(base),shapeOnly(expectedEnvelope.baseShape)));
  const desc=current.catalog?.tools;assert(current.catalog?.source==='actual-host-list'&&Array.isArray(desc)&&same(desc.map(t=>t.name),toolNames));
  const server='wy_'+sha(current.taskId).slice(0,16);assert(current.catalog.serverName===server);
  const mcp=name=>'mcp__'+server+'__'+name;
  assert(Array.isArray(body.tools)&&body.tools.length===25);
  const seen=new Set(),byName=new Map(desc.map(t=>[mcp(t.name),t]));
  for(const t of body.tools){
   assert(exactKeys(t,['name','description','input_schema'],['cache_control'])&&cache(t)&&!seen.has(t.name)&&byName.has(t.name));
   const d=byName.get(t.name);assert(typeof t.description==='string'&&sha(t.description)===d.descriptionDigest&&digest(t.input_schema)===d.inputSchemaDigest);seen.add(t.name);
  }
  assert(exactKeys(body.metadata,['user_id'])&&typeof body.metadata.user_id==='string'&&body.metadata.user_id.length<=1024);
  assert(hash(current.metadataDigest)&&sha(body.metadata.user_id)===current.metadataDigest&&current.actualOwnMetadataVerified===true);
  // Single fresh B turn, exact current system input. Do not guess a resumed
  // history, normalized unknown cache or system message. If actually observed
  // B history differs, preserve denial and require independent observation.
  const steps=ledger?.steps;assert(Array.isArray(steps)&&steps.length<=2);
  assert(Array.isArray(body.messages)&&body.messages.length===1+steps.length*2);
  const m=body.messages[0];assert(exactKeys(m,['role','content'])&&m.role==='user');
  if(Array.isArray(m.content)){
   assert(m.content.length===1&&exactKeys(m.content[0],['type','text'],['cache_control'])&&m.content[0].type==='text'&&cache(m.content[0]));
  }
  const initial=typeof m.content==='string'?m.content:m.content[0].text;
  assert(typeof initial==='string'&&sha(initial)===current.acceptedInputDigest&&Buffer.byteLength(initial,'utf8')===current.acceptedInputBytes);
  const ids=new Set();
  for(let i=0;i<steps.length;i++){
   const s=steps[i],name=i===0?'wy_work_memory_catalog':'wy_work_memory_read',arg=i===0?{}:anchor.approvedRead;
   assert(safeId(s.toolUseId)&&!ids.has(s.toolUseId)&&s.nativeToolName===mcp(name)&&same(s.args,arg));ids.add(s.toolUseId);
   assert(s.callActor?.taskId===current.taskId&&s.callActor.runId===current.runId&&s.callActor.turnId===current.turnId&&s.callActor.memberId===anchor.readerId&&s.callActor.nativeBindingId===current.nativeBindingId&&s.callActor.generation===current.generation);
   const a=body.messages[1+i*2],u=body.messages[2+i*2];
   assert(exactKeys(a,['role','content'])&&a.role==='assistant'&&Array.isArray(a.content)&&a.content.length===1);
   assert(same(a.content[0],{type:'tool_use',id:s.toolUseId,name:s.nativeToolName,input:arg}));
   assert(exactKeys(u,['role','content'])&&u.role==='user'&&Array.isArray(u.content)&&u.content.length===1);
   const res=u.content[0];assert(exactKeys(res,['type','tool_use_id','content'],['is_error','cache_control'])&&cache(res)&&res.type==='tool_result'&&res.tool_use_id===s.toolUseId&&res.is_error!==true);
   const t=plainText(res.content);assert(typeof t==='string'&&Buffer.byteLength(t)<=64*1024);
   assert(s.receipt?.source==='claude-result'&&s.receipt.status==='completed'&&s.receipt.complete===true&&s.receipt.key==='tool:'+s.toolUseId&&s.receipt.outputSHA===sha(t)&&s.hostResultDigest===digest(JSON.parse(t)));
   const value=JSON.parse(t);
   if(i===0)assert(same(value,{entries:[{...anchor.approvedRead,owner:{kind:'team'},title:policyFacts.title,category:'policy'}]}));
   else{
    assert(digest(value)===anchor.approvedRevisionDigest&&value.id===anchor.approvedRead.revisionId&&value.digest===anchor.approvedRead.digest);
    assert(same(value.source,{kind:'shared-proposal',proposalId:anchor.proposalId,memoryId:anchor.privateSourceId,revisionId:anchor.sourceRevisionId,approval:'user'}));
    assert(value.memory?.category==='policy'&&value.memory.title===policyFacts.title&&value.memory.markdown===literal);
   }
  }
  return {ok:true,forwardAllowed:false,localResponseAllowed:false,code:'comparison-only',consumed:steps.length,
    nextCheck:steps.length===0?{name:mcp('wy_work_memory_catalog'),args:{}}:steps.length===1?{name:mcp('wy_work_memory_read'),args:anchor.approvedRead}:null,
    originalCurrentReadConsumed:steps.length===2,bodyDigest:digest(body)};
 }catch{return {ok:false,forwardAllowed:false,localResponseAllowed:false,code:'unproved-current-B050-local-envelope-or-receipt'};}
}
