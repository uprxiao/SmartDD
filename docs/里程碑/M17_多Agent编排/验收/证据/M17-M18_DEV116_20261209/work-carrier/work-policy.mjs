/** DEV116 read-only admission policy. This module has no HTTP, process,
 * credential, application, tool or database effect. A successful comparison
 * is NOT native qualification/ACL or user authorization. A real caller must
 * provide current independently read production authority and separately
 * authorized exact local/private scope before issuing anything.
 *
 * This is deliberately deny-first: unobserved native shape/schema/history,
 * failed/unknown receipt or extra effect permanently stops the candidate. */
import {createHash} from 'node:crypto';
import {nativeBaseSystemShape} from '../qualification-carrier/native-base-system.mjs';
export const sha=v=>createHash('sha256').update(v).digest('hex');
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const canonical=v=>Array.isArray(v)?v.map(canonical):object(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>cmp(a,b)).map(([k,x])=>[k,canonical(x)])):v;
const digest=v=>sha(JSON.stringify(canonical(v)));
const same=(a,b)=>digest(a)===digest(b);
const isHash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,192}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const keys=(x,required,optional=[])=>object(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const ephemeral=v=>same(v,{type:'ephemeral'})||same(v,{type:'ephemeral',ttl:'5m'})||same(v,{type:'ephemeral',ttl:'1h'});
const cache=v=>!Object.hasOwn(v,'cache_control')||ephemeral(v.cache_control);
const utf8=(v,max=32768)=>typeof v==='string'&&Buffer.byteLength(v,'utf8')<=max&&!v.includes('\0')&&Buffer.from(v,'utf8').toString('utf8')===v;
const deepBound=(value,maxDepth=32,maxNodes=25000)=>{const stack=[[value,0]];let n=0;while(stack.length){const [v,d]=stack.pop();if(++n>maxNodes||d>maxDepth)return false;if(v===null||typeof v==='boolean'||typeof v==='string'||typeof v==='number'&&Number.isFinite(v))continue;if(!Array.isArray(v)&&!object(v))return false;if(Object.keys(v).some(k=>['__proto__','constructor','prototype'].includes(k)))return false;for(const x of Object.values(v))stack.push([x,d+1]);}return true;};
const inside=(root,path)=>typeof root==='string'&&root.startsWith('/private/tmp/')&&typeof path==='string'&&path.startsWith(root+'/')&&!path.slice(root.length+1).split('/').some(s=>!s||s==='.'||s==='..');
const toShape=v=>v&&{schema:v.schema,shapeDigest:v.shapeDigest,blockDigests:v.blockDigests,roleBlockIndex:v.roleBlockIndex,blockCount:v.blockCount};
const validShape=v=>v?.schema===1&&isHash(v.shapeDigest)&&Array.isArray(v.blockDigests)&&v.blockDigests.length===v.blockCount&&v.blockDigests.every(isHash)&&Number.isInteger(v.roleBlockIndex)&&v.roleBlockIndex>=0&&v.roleBlockIndex<v.blockCount;
const keys25=['wy_work_memory_catalog','wy_work_memory_read','wy_work_memory_propose','wy_work_memory_pending','wy_work_memory_approve','wy_work_context','wy_work_input','wy_work_reuse_input','wy_work_submit_plan','wy_work_apply_plan','wy_work_prepare_attempt','wy_work_prepare_reattempt','wy_work_dispatch','wy_work_dispatch_receipt','wy_work_result_list','wy_work_result_manifest','wy_work_result_part','wy_work_submit_artifact','wy_work_propose_handoff','wy_work_operation_receipts','wy_work_verify_document','wy_work_document_receipt','wy_work_register_evidence','wy_work_submit_review','wy_work_request_delivery'];
const readNames=new Set(['wy_work_context','wy_work_input','wy_work_reuse_input']);
const workNames=new Set([...readNames,'wy_work_prepare_attempt','wy_work_dispatch','wy_work_dispatch_receipt','wy_work_submit_artifact','wy_work_verify_document','wy_work_document_receipt','wy_work_register_evidence','wy_work_request_delivery']);
const prepNames=new Set([...readNames,'wy_work_submit_plan']);
const effectNames=new Set(['wy_work_submit_plan','wy_work_prepare_attempt','wy_work_dispatch','wy_work_submit_artifact','wy_work_verify_document','wy_work_register_evidence','wy_work_request_delivery']);
const topKeys=['model','max_tokens','stream','system','messages','tools','metadata','thinking','output_config','context_management','tool_choice','temperature','top_p','top_k','stop_sequences','service_tier','cache_control'];
// The caller precommits exact observed provider option digests from an
// audited actual admitted shape. These are not inferred from a rejected
// Work request, and intentionally do not authorize alternate models/effort.
export function optionDigest(body){const x={};for(const k of Object.keys(body))if(!['system','messages','tools','metadata'].includes(k))x[k]=body[k];return digest(x);}
function boundedText(v){return utf8(v,16384)&&!/https?:\/\/|(?:^|[\s"'])\/(?:Users|private|tmp|var|etc|home|Applications)\b|(?:api[-_ ]?key|auth[-_ ]?token|authorization|bearer)\s*[:=]|-----BEGIN|sk-[A-Za-z0-9_-]{16,}/i.test(v);}
function resultText(content){
 if(typeof content==='string')return utf8(content,512*1024)?content:null;
 if(!Array.isArray(content)||content.length!==1||!keys(content[0],['type','text'])||content[0].type!=='text'||typeof content[0].text!=='string'||Buffer.byteLength(content[0].text)>512*1024)return null;
 return content[0].text;
}
function rolePayload(body,role){
 const blocks=typeof body.system==='string'?[{type:'text',text:body.system}]:body.system;if(!Array.isArray(blocks))return null;
 const prefix=Buffer.from(role.rolePrefix), matches=[];
 for(const b of blocks){
  if(!keys(b,['type','text'],['cache_control'])||b.type!=='text'||!utf8(b.text,768*1024)||!cache(b))return null;
  const bytes=Buffer.from(b.text);
  for(let at=bytes.indexOf(prefix);at!==-1;at=bytes.indexOf(prefix,at+prefix.length)){
   const piece=bytes.subarray(at,at+role.staticPayloadBytes);if(piece.length!==role.staticPayloadBytes)return null;
   const text=piece.toString('utf8');if(!Buffer.from(text).equals(piece)||sha(text)!==role.payloadDigest)return null;matches.push(text);
  }
 }
 return matches.length===1?matches[0]:null;
}
function catalog(body,projection,serverName){
 if(!Array.isArray(body.tools)||body.tools.length!==keys25.length||!/^wy_[a-f0-9]{16}$/.test(serverName))return false;
 const expected=new Map(projection.tools.map(t=>['mcp__'+serverName+'__'+t.name,t])),seen=new Set();
 for(const t of body.tools){
  // No normalization of unknown SDK schema edits, nor acceptance by name alone.
  if(!keys(t,['name','description','input_schema'],['cache_control'])||!cache(t)||!expected.has(t.name)||seen.has(t.name)||typeof t.description!=='string'||!object(t.input_schema))return false;
  const e=expected.get(t.name);if(sha(t.description)!==e.descriptionDigest||digest(t.input_schema)!==e.inputSchemaDigest)return false;seen.add(t.name);
 }
 return seen.size===expected.size;
}
function metadata(body,a){
 if(!keys(body.metadata,['user_id'])||!utf8(body.metadata.user_id,1024))return false;
 let m;try{m=JSON.parse(body.metadata.user_id);}catch{return false;}
 return keys(m,['device_id','account_uuid','session_id'])&&m.account_uuid===''&&m.device_id===a.metadata.deviceId&&m.session_id===a.current.nativeSessionId;
}
function exactRefAllowed(ref,a){
 if(ref==='role-defaults'||ref==='role-directory'||ref==='current-runtime-state')return true;
 if(ref==='requirement:'+a.anchor.requirementRevisionId||ref==='acceptance:'+a.anchor.requirementRevisionId)return true;
 if(a.plan?.id&&(ref==='plan:'+a.plan.id||ref==='sealed-plan:'+a.plan.id))return true;
 if(a.attempt?.handoffId&&ref==='handoff:'+a.attempt.handoffId)return true;
 if(a.artifact?.versionId&&ref==='artifact:'+a.artifact.versionId)return true;
 return false;
}
const planKey=v=>typeof v==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(v);
function planAllowed(raw,a,role,lit){
 if(!keys(raw,['workId','clientRequestId','document'])||raw.workId!==a.anchor.workId||!id(raw.clientRequestId)||a.plan)return false;
 const d=raw.document;
 if(!keys(d,['requirement','stages','entries','checks','delivery','purpose','revisionReason','baseRevisionId'])||!same(d.requirement,{revisionId:a.anchor.requirementRevisionId,digest:a.anchor.requirementDigest})||!lit(d.purpose)||d.revisionReason!==null||d.baseRevisionId!==null||!same(d.checks,[])||!Array.isArray(d.stages)||d.stages.length!==1||!Array.isArray(d.entries)||d.entries.length!==1||!Array.isArray(d.delivery)||d.delivery.length!==1)return false;
 const s=d.stages[0],n=d.entries[0];if(!keys(s,['id','title'])||!planKey(s.id)||!lit(s.title)||!keys(n,['kind','stageId','id','ownerInstanceId','roleKey','goal','dependsOn','acceptanceCriteriaIds','inputs','outputs','access','methods','validation','failurePolicy'],['selection'])||n.kind!=='task'||n.stageId!==s.id||!planKey(n.id)||n.ownerInstanceId!==a.anchor.leadId||n.roleKey!==role.roleKey||!lit(n.goal)||n.selection!==undefined&&!same(n.selection,{kind:'default'})||!same(n.dependsOn,[])||!same(n.acceptanceCriteriaIds,['AC1'])||!same(n.inputs,[{kind:'requirement',revisionId:a.anchor.requirementRevisionId,digest:a.anchor.requirementDigest}])||!same(n.methods,[])||
  !same(n.access,{mode:'write',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]})||
  !same(n.failurePolicy,{automaticTransientRetry:0,onBusinessFailure:'block'})||!Array.isArray(n.outputs)||n.outputs.length!==1||!Array.isArray(n.validation)||n.validation.length!==1)return false;
 const o=n.outputs[0],v=n.validation[0];
 return keys(o,['key','artifactType','template','purpose'])&&planKey(o.key)&&['document','text/markdown'].includes(o.artifactType)&&same(o.template,{kind:'generic',version:1})&&o.purpose==='deliverable'&&
  keys(v,['key','criterionIds','expected','documentCheck'])&&planKey(v.key)&&same(v.criterionIds,['AC1'])&&lit(v.expected)&&same(v.documentCheck,{kind:'section-text',outputKey:o.key,section:'result',match:'equals',text:role.revised})&&same(d.delivery,[{node:{itemId:n.id},outputKey:o.key}]);
}
function readsComplete(a){
 const c=a.context;if(!c||c.turnId!==a.current.turnId||!Array.isArray(c.required)||!Array.isArray(c.read)||!id(c.receiptId))return false;
 return c.required.every(i=>c.read.some(r=>r.ref===i.ref&&r.digest===i.digest&&r.contextReceiptId===c.receiptId&&r.complete===true));
}
function validArguments(name,args,a,role,lit,used){
 if(!object(args)||!deepBound(args)||Buffer.byteLength(JSON.stringify(args))>32768)return false;
 const refs=a.context?.inputs??[];
 if(name==='wy_work_context')return same(args,{});
 if(name==='wy_work_input')return keys(args,['ref'],['offset'])&&exactRefAllowed(args.ref,a)&&refs.some(r=>r.ref===args.ref&&['text/plain','text/markdown','application/json'].includes(r.mime)&&isHash(r.digest))&&(args.offset===undefined||args.offset===0);
 if(name==='wy_work_reuse_input')return keys(args,['ref','previousReceiptId','digest'])&&exactRefAllowed(args.ref,a)&&refs.some(r=>r.ref===args.ref&&r.digest===args.digest&&r.fullReadRequired!==true)&&a.priorInputReads?.some(r=>r.ref===args.ref&&r.digest===args.digest&&r.receiptId===args.previousReceiptId&&r.complete===true&&r.bindingId===a.current.bindingId&&r.runId===a.current.runId)===true;
 if(effectNames.has(name)&&!readsComplete(a))return false;
 if(name==='wy_work_submit_plan')return !used.has(name)&&planAllowed(args,a,role,lit);
 if(name==='wy_work_prepare_attempt')return used.has('wy_work_submit_plan')&&!used.has(name)&&!a.attempt&&a.node&&keys(args,['node','instruction'],['workRunId','contractDigest'])&&same(args.node,{itemId:a.node.itemId})&&lit(args.instruction)&&(args.workRunId===undefined||args.workRunId===a.current.workRunId)&&(args.contractDigest===undefined||args.contractDigest===a.node.contractDigest);
 const attempt=a.attempt;if(!attempt||attempt.workRunId!==a.current.workRunId||attempt.memberId!==a.anchor.leadId||attempt.taskId!==a.current.taskId||attempt.delegationId!==null)return false;
 if(name==='wy_work_dispatch')return used.has('wy_work_prepare_attempt')&&!used.has(name)&&attempt.state==='prepared'&&same(args,{attemptId:attempt.id});
 if(name==='wy_work_dispatch_receipt')return same(args,{attemptId:attempt.id});
 if(name==='wy_work_submit_artifact')return used.has('wy_work_dispatch')&&!used.has(name)&&attempt.state==='active'&&!a.artifact&&keys(args,['attemptId','clientRequestId','outputKey','sections','gitCandidate'])&&args.attemptId===attempt.id&&id(args.clientRequestId)&&args.outputKey===a.node.outputKey&&args.gitCandidate===null&&keys(args.sections,['goal','result','evidence','limits'])&&args.sections.result===role.revised&&['goal','evidence','limits'].every(k=>lit(args.sections[k]));
 if(name==='wy_work_verify_document')return used.has('wy_work_submit_artifact')&&!used.has(name)&&attempt.state==='active'&&!!a.artifact&&keys(args,['kind','attemptId','clientRequestId','validationKey'])&&args.kind==='validation'&&args.attemptId===attempt.id&&args.validationKey===a.node.validationKey&&id(args.clientRequestId);
 if(name==='wy_work_document_receipt')return keys(args,['attemptId','clientRequestId'])&&args.attemptId===attempt.id&&id(args.clientRequestId)&&a.documentRequestKeys?.includes(args.clientRequestId)===true;
 if(name==='wy_work_register_evidence')return used.has('wy_work_verify_document')&&!used.has(name)&&attempt.state==='active'&&keys(args,['attemptId','operationRef'])&&args.attemptId===attempt.id&&a.documentOperations?.includes(args.operationRef)===true;
 if(name==='wy_work_request_delivery')return used.has('wy_work_register_evidence')&&!used.has(name)&&attempt.state==='completed'&&a.current.sourceKind==='notification'&&a.current.clientInputId==='bot-direct-document-completed:'+attempt.id&&a.deliveryReady===true&&keys(args,['clientRequestId','summary'])&&id(args.clientRequestId)&&lit(args.summary);
 return false;
}
function resultSafe(text,tool,a){
 if(!utf8(text,512*1024)||/\/(?:Users|private|tmp|var|etc|home|Applications)\/|https?:\/\/|-----BEGIN|(?:api[-_ ]?key|auth[-_ ]?token|authorization|bearer)\s*[:=]|sk-[A-Za-z0-9_-]{16,}/i.test(text))return false;
 let v;try{v=JSON.parse(text);}catch{return false;}
 if(!deepBound(v)||!object(v))return false;
 if(tool.name==='wy_work_context'){
  if(!keys(v,['ref','digest','markdown','inputs','contextReceiptId'])||!isHash(v.digest)||sha(v.markdown)!==v.digest||!Array.isArray(v.inputs))return false;
  const c=a.allContexts?.find(c=>c.receiptId===v.contextReceiptId&&c.runId===tool.runId&&c.turnId===tool.turnId);
  if(!c||c.ref!==v.ref||c.digest!==v.digest||!same(c.inputs,v.inputs)||!v.inputs.every(i=>exactRefAllowed(i.ref,a)))return false;
  if(!v.markdown.startsWith('# 当前绑定业务资料（只读）\n\n'))return false;
  let body;try{body=JSON.parse(v.markdown.slice('# 当前绑定业务资料（只读）\n\n'.length));}catch{return false;}
  return body.schema==='willyou-managed-context/v1'&&body.ref===v.ref&&same(body.inputs,v.inputs)&&body.metadata?.memberId===a.anchor.leadId&&
   (!Object.hasOwn(body.metadata,'workId')||body.metadata.workId===a.anchor.workId)&&
   (!Object.hasOwn(body.metadata,'methods')||same(body.metadata.methods,[]));
 }
 if(tool.name==='wy_work_input'){
  if(!keys(v,['ref','digest','mime','totalBytes','offset','nextOffset','base64','receiptId','contextReceiptId','mode'],['text'])||v.offset!==0||v.nextOffset!==null||v.mode!=='full-read'||!exactRefAllowed(v.ref,a)||!isHash(v.digest)||!['text/plain','text/markdown','application/json'].includes(v.mime)||typeof v.base64!=='string')return false;
  let bytes;try{bytes=Buffer.from(v.base64,'base64');}catch{return false;}
  if(bytes.toString('base64')!==v.base64||bytes.length!==v.totalBytes||bytes.length>65536||sha(bytes)!==v.digest)return false;
  const decoded=bytes.toString('utf8');if(!Buffer.from(decoded).equals(bytes)||v.text!==undefined&&v.text!==decoded||/\/(?:Users|private|tmp|var|etc|home|Applications)\/|https?:\/\/|-----BEGIN|(?:api[-_ ]?key|auth[-_ ]?token|authorization|bearer)\s*[:=]|sk-[A-Za-z0-9_-]{16,}/i.test(decoded))return false;
  const r=a.allInputReads?.find(r=>r.receiptId===v.receiptId&&r.contextReceiptId===v.contextReceiptId&&r.runId===tool.runId&&r.turnId===tool.turnId);
  return !!r&&r.ref===v.ref&&r.digest===v.digest&&r.complete===true&&r.totalBytes===bytes.length&&r.mime===v.mime;
 }
 if(tool.name==='wy_work_reuse_input')return keys(v,['receiptId','mode','priorActualReadReceiptId','ref','digest','mime','totalBytes','deliveredBytes'])&&v.mode==='verified-same-binding-reuse'&&v.deliveredBytes===0&&exactRefAllowed(v.ref,a)&&a.allInputReads?.some(r=>r.receiptId===v.receiptId&&r.ref===v.ref&&r.digest===v.digest&&r.complete===true&&r.runId===tool.runId&&r.turnId===tool.turnId)===true;
 // Actual effect results require the original committed effect's native
 // terminal item plus an independent, source-specific safe result projection.
 // The caller cannot approve arbitrary model text as a host receipt. Unknown
 // schema/result (including an apparently successful error envelope) stops.
 const cert=a.resultCertificates?.find(r=>r.name===tool.name&&r.toolId===tool.id&&r.runId===tool.runId&&r.turnId===tool.turnId&&r.outputDigest===sha(text));
 return !!cert&&cert.safeSyntheticOnly===true&&cert.effect==='actual-original-product-result'&&isHash(cert.domainReceiptDigest)&&cert.workId===a.anchor.workId&&
  !Object.hasOwn(v,'error')&&!Object.hasOwn(v,'failure')&&v.state!=='unknown'&&v.state!=='failed'&&v.state!=='rejected'&&v.status!=='failed'&&v.status!=='unknown';
}
function blockFact(block){
 if(!object(block)||!cache(block))return null;
 if(keys(block,['type','text'],['cache_control'])&&block.type==='text'&&utf8(block.text,65536))return {type:'text',digest:sha(block.text)};
 if(keys(block,['type','id','name','input'],['cache_control'])&&block.type==='tool_use'&&id(block.id)&&typeof block.name==='string'&&object(block.input)&&deepBound(block.input))return {type:'tool_use',id:block.id,name:block.name,inputDigest:digest(block.input)};
 if(keys(block,['type','thinking','signature'],['cache_control'])&&block.type==='thinking'&&utf8(block.thinking,65536)&&utf8(block.signature,65536))return {type:'thinking',digest:digest({thinking:block.thinking,signature:block.signature})};
 if(keys(block,['type','data'],['cache_control'])&&block.type==='redacted_thinking'&&utf8(block.data,65536))return {type:'redacted_thinking',digest:sha(block.data)};
 return null;
}
function history(blocks,a,ledger,approved,roleText){
 if(!Array.isArray(blocks)||blocks.length===0||blocks.length>2048)return false;
 const actual=[],systemSeen=[];
 for(const msg of blocks){
  if(!object(msg))return false;
  if(msg.role==='system'){
   if(!keys(msg,['role','content'],['output_config'])||msg.output_config!==undefined&&!same(msg.output_config,{effort:'high'}))return false;
   const content=typeof msg.content==='string'?[{type:'text',text:msg.content}]:msg.content;
   // No guessed new environment/system instructions. Only whole exact
   // independently observed current Work/history shape is accepted.
   const shape=nativeBaseSystemShape(content,{rolePayload:roleText,cwd:a.current.cwd.path,stateRoot:a.current.stateRoot.path,nativeMemoryEmpty:a.current.nativeMemoryEmpty});
   if(!shape||!approved.some(x=>same(toShape(x),toShape(shape))))return false;
   systemSeen.push(shape.shapeDigest);continue;
  }
  if(!keys(msg,['role','content'])||!['user','assistant'].includes(msg.role))return false;
  const content=typeof msg.content==='string'?[{type:'text',text:msg.content}]:msg.content;
  if(!Array.isArray(content)||!content.length)return false;
  for(const b of content){
   if(msg.role==='assistant'){
    const f=blockFact(b);if(!f)return false;actual.push({kind:'assistant',fact:f});
   }else if(keys(b,['type','text'],['cache_control'])&&b.type==='text'&&cache(b)&&utf8(b.text,65536)){
    actual.push({kind:'input',digest:sha(b.text),bytes:Buffer.byteLength(b.text)});
   }else if(keys(b,['type','tool_use_id','content'],['is_error','cache_control'])&&b.type==='tool_result'&&cache(b)&&b.is_error!==true&&id(b.tool_use_id)){
    const t=resultText(b.content),call=ledger.tools.get(b.tool_use_id);
    if(t===null||!call||!utf8(t,512*1024))return false;
    const receipts=(a.toolReceipts??[]).filter(x=>x.id===b.tool_use_id&&x.taskId===a.current.taskId&&x.runId===call.runId&&x.turnId===call.turnId&&x.name===call.nativeName&&x.inputDigest===call.inputDigest&&x.outputDigest===sha(t)&&x.complete===true&&x.status==='completed'&&x.source==='claude-result');
    if(receipts.length!==1||!resultSafe(t,call,a))return false;
    actual.push({kind:'result',id:b.tool_use_id,digest:sha(t)});
   }else return false;
  }
 }
 if(systemSeen.length>(a.turns?.length??0))return false;
 const expected=[];
 if(!Array.isArray(a.turns)||a.turns.length<1||a.turns.length>3||a.turns[a.turns.length-1].id!==a.current.turnId)return false;
 for(const turn of a.turns){
  if(turn.bindingId!==a.current.bindingId||turn.taskId!==a.current.taskId||!isHash(turn.inputDigest)||!Number.isInteger(turn.inputBytes)||turn.inputBytes<1||!['completed','dispatching','started'].includes(turn.status))return false;
  if(turn.id!==a.current.turnId&&turn.status!=='completed')return false;
  expected.push({kind:'input',digest:turn.inputDigest,bytes:turn.inputBytes});
  for(const message of ledger.messages.filter(m=>m.turnId===turn.id)){
   if(message.runId!==turn.runId)return false;
   for(const fact of message.facts)expected.push({kind:'assistant',fact});
   for(const fact of message.facts.filter(x=>x.type==='tool_use')){
    const received=actual.filter(x=>x.kind==='result'&&x.id===fact.id);
    if(received.length!==1)return false;expected.push(received[0]);
   }
  }
 }
 const valid=same(actual,expected)&&ledger.messages.every(m=>a.turns.some(t=>t.id===m.turnId&&t.runId===m.runId));
 if(valid)for(const fact of actual)if(fact.kind==='result')ledger.verifiedResults.add(fact.id);
 return valid;
}
function phaseAnchor(a){return {fixture:a.fixture,runRoot:a.runRoot,userData:a.userData,database:a.database,hostIdentity:a.hostIdentity,projectId:a.projectId,teamId:a.teamId,leadId:a.leadId,leadRevisionId:a.leadRevisionId,workId:a.workId,requirementRevisionId:a.requirementRevisionId,requirementDigest:a.requirementDigest,target:a.target,originalProof:a.originalProof};}
function authorityValid(a,anchor,stage,role,projection,mode){
 if(!a||a.source!==(mode==='live'?'readonly-product-snapshot':'offline-contract-test')||a.ready!==true||!same(phaseAnchor(a.anchor),anchor)||!a.proof||a.proof.state!=='verified'||a.proof.invalidatedAt!==null||a.proof.id!==anchor.originalProof.id||a.proof.digest!==anchor.originalProof.digest||a.proof.profileId!==anchor.target.profileId||a.proof.model!==anchor.target.model||a.proof.effort!==anchor.target.effort||a.scopeOnly!==true||a.noOtherBusiness!==true)return false;
 const c=a.current;
 if(!c||c.workId!==anchor.workId||c.memberId!==anchor.leadId||c.memberRevisionId!==anchor.leadRevisionId||c.profileId!==anchor.target.profileId||c.driverId!=='claude-sdk'||!id(c.taskId)||!id(c.runId)||!id(c.bindingId)||!id(c.turnId)||!uuid(c.nativeSessionId)||!Number.isInteger(c.generation)||c.generation<1||c.nativeMemoryEmpty!==true||c.state!=='active'||!['dispatching','started'].includes(c.turnStatus)||!['system','notification'].includes(c.sourceKind)||!id(c.clientInputId)||!inside(anchor.userData+'/bot-private-leads',c.cwd?.path)||!inside(anchor.userData+'/agents/claude',c.stateRoot?.path))return false;
 if(!c.launch||c.launch.proofId!==anchor.originalProof.id||c.launch.proofDigest!==anchor.originalProof.digest||!isHash(c.launch.configurationDigest)||!isHash(c.launch.effectiveConfigurationDigest)||!Number.isInteger(c.launch.eventSeq)||!c.transport||c.transport.payloadDigest!==role.payloadDigest||c.transport.roleBundleDigest!==role.roleBundleDigest||c.transport.proofId!==anchor.originalProof.id||c.transport.proofDigest!==anchor.originalProof.digest||!Number.isInteger(c.transport.eventSeq)||c.transport.eventSeq<c.launch.eventSeq)return false;
 if(c.phaseBinding!==(stage==='preparation'?'preparation':'accepted')||stage==='preparation'&&c.workRunId!==null||stage==='work-execution'&&!id(c.workRunId))return false;
 if(!a.catalog||!['actual-host-list','frozen-production-managed-branch-description-only'].includes(a.catalog.source)||a.catalog.digest!==projection.catalogDigest||a.catalog.taskId!==c.taskId||a.catalog.runId!==c.runId||a.catalog.serverName!=='wy_'+sha(c.taskId).slice(0,16))return false;
 if(!a.metadata||!isHash(a.metadata.deviceId)||a.metadata.actualOwnPhysicalMetadata!==true)return false;
 if(stage==='work-execution'&&(!a.plan||a.plan.id!==a.current.planId||a.plan.digest!==a.current.planDigest||a.plan.state!=='sealed'||!a.node||a.node.ownerId!==anchor.leadId||!isHash(a.node.contractDigest)||a.node.privateDocumentOnly!==true))return false;
 if(a.context&&(!a.context.inputs.every(i=>exactRefAllowed(i.ref,a))||a.context.turnId!==c.turnId))return false;
 return true;
}
/** A synchronous comparison/state machine; "forwardAllowed" is deliberately
 * false for all offline checks. The root has to acquire actual independent
 * owner/scope proof and normally authorize the relay itself. */
export function createWorkPolicy({mode='offline-test',productionDescriptors,expectedRole,approvedBaseSystemShape,approvedEnvelopeDigests=[],approvedHistorySystemShapes=[],approvedLiteralDigests=[],assertOwnerScope}={}){
 if(!['offline-test','live'].includes(mode)||productionDescriptors?.actualRuntimeAuthority!==false||productionDescriptors.scope!=='frozen-production-managed-branch-description-only'||productionDescriptors.tools?.length!==25||!same(productionDescriptors.tools.map(t=>t.name),keys25)||productionDescriptors.catalogDigest!==digest(productionDescriptors.tools)||expectedRole?.actualTransport!==false||expectedRole.fixture!=='DEV115-A005-fresh-synthetic-desk-label'||!isHash(expectedRole.payloadDigest)||!isHash(expectedRole.roleBundleDigest)||!Number.isInteger(expectedRole.staticPayloadBytes)||!utf8(expectedRole.rolePrefix,16384)||expectedRole.revised!=='合成桌牌：米色；摆放在中央。'||!validShape(approvedBaseSystemShape)||!Array.isArray(approvedEnvelopeDigests)||!approvedEnvelopeDigests.length||!approvedEnvelopeDigests.every(isHash)||!Array.isArray(approvedHistorySystemShapes)||!approvedHistorySystemShapes.every(validShape)||!Array.isArray(approvedLiteralDigests)||!approvedLiteralDigests.every(isHash)||mode==='live'&&typeof assertOwnerScope!=='function')throw Error('unproven frozen Work policy prerequisite');
 const literalDigests=new Set([...approvedLiteralDigests,sha(expectedRole.original),sha(expectedRole.revised),sha(expectedRole.acceptance),sha('文档修订'),sha('桌牌修订'),sha('仅修订桌牌文字，不执行项目操作。')]);
 const lit=v=>boundedText(v)&&literalDigests.has(sha(v));
 const ledger={messages:[],tools:new Map(),effects:new Set(),requests:new Set(),verifiedResults:new Set(),lastStopReason:null};
 let stage=null,anchor=null,planAnchor=null,executionAnchor=null,pending=null,halted=false,closed=false,lastActualWorkRun=null;
 const deny=code=>{halted=true;return {ok:false,forwardAllowed:false,code};};
 const scopeOK=(a)=>mode==='offline-test'||assertOwnerScope(a)===true;
 function armStage(next,facts){
  if(halted||closed||pending||!['preparation','launch-preflight','work-execution','closed-observation'].includes(next))return deny('stage-state');
  const n=phaseAnchor(facts??{});
  if(!inside(n.runRoot,n.userData)||!inside(n.userData,n.database?.path)||!Number.isInteger(n.database?.device)||!Number.isInteger(n.database?.inode)||!n.hostIdentity||!Number.isInteger(n.hostIdentity.pid)||n.fixture!==expectedRole.fixture||!uuid(n.projectId)||!uuid(n.teamId)||!uuid(n.leadId)||!uuid(n.leadRevisionId)||!uuid(n.workId)||!uuid(n.requirementRevisionId)||!isHash(n.requirementDigest)||n.target?.kind!=='profile'||!uuid(n.target.profileId)||n.target.model!=='claude-opus-5-5'||n.target.effort!=='high'||!id(n.originalProof?.id)||!isHash(n.originalProof?.digest))return deny('stage-anchor');
  if(anchor&&!same(anchor,n))return deny('changed-original-anchor');
  if(!({null:'preparation',preparation:'launch-preflight','launch-preflight':'work-execution','work-execution':'closed-observation'}[String(stage)]===next))return deny('stage-order');
  if(next==='launch-preflight'){
   if(!ledger.effects.has('wy_work_submit_plan')||ledger.lastStopReason!=='end_turn'||![...ledger.tools.values()].some(t=>t.name==='wy_work_submit_plan'&&ledger.verifiedResults.has(t.id))||!uuid(facts.planId)||!isHash(facts.planDigest)||!uuid(facts.preparationTaskId))return deny('unproved-original-plan-preflight');
   planAnchor={planId:facts.planId,planDigest:facts.planDigest,preparationTaskId:facts.preparationTaskId};
  }
  if(next==='work-execution'){
   if(!planAnchor||!same(planAnchor,{planId:facts.planId,planDigest:facts.planDigest,preparationTaskId:facts.preparationTaskId})||!uuid(facts.prepareId)||!uuid(facts.clientRequestId))return deny('changed-original-launch-intent');
   executionAnchor={...planAnchor,prepareId:facts.prepareId,clientRequestId:facts.clientRequestId};
  }
  if(next==='closed-observation'){
   if(!executionAnchor||ledger.lastStopReason!=='end_turn'||[...ledger.tools.values()].some(t=>effectNames.has(t.name)&&!ledger.verifiedResults.has(t.id))||facts.originalTaskId!==executionAnchor.preparationTaskId||facts.workRunId!==lastActualWorkRun||!isHash(facts.artifactDigest)||!['wy_work_submit_plan','wy_work_prepare_attempt','wy_work_dispatch','wy_work_submit_artifact','wy_work_verify_document','wy_work_register_evidence','wy_work_request_delivery'].every(n=>ledger.effects.has(n)))return deny('missing-original-work-effect-chain');
   closed=true;
  }
  anchor=n;stage=next;return {ok:true,forwardAllowed:false,stage,anchorDigest:digest(anchor)};
 }
 function checkRequest(path,body,a){
  try{
   if(halted||closed||pending||!['preparation','work-execution'].includes(stage)||ledger.messages.length>=48)return deny('request-state-or-bound');
   if(path!=='/v1/messages'||!object(body)||!deepBound(body)||Buffer.byteLength(JSON.stringify(body))>4*1024*1024||Object.keys(body).some(k=>!topKeys.includes(k))||body.model!==anchor.target.model||body.stream!==true||body.output_config?.effort!==anchor.target.effort||!Number.isInteger(body.max_tokens)||body.max_tokens<1||body.max_tokens>128000||!approvedEnvelopeDigests.includes(optionDigest(body)))return deny('unapproved-envelope');
   if(!authorityValid(a,anchor,stage,expectedRole,productionDescriptors,mode)||!scopeOK(a))return deny('unproved-current-authority');
   if(stage==='work-execution'){
    if(!executionAnchor||a.current.taskId!==executionAnchor.preparationTaskId||a.current.planId!==executionAnchor.planId||a.current.planDigest!==executionAnchor.planDigest||!a.launchAcceptance||a.launchAcceptance.prepareId!==executionAnchor.prepareId||a.launchAcceptance.clientRequestId!==executionAnchor.clientRequestId||a.launchAcceptance.workRunId!==a.current.workRunId||a.launchAcceptance.state!=='accepted'||!id(a.launchAcceptance.receiptId)||lastActualWorkRun&&lastActualWorkRun!==a.current.workRunId)return deny('unproved-original-accepted-launch');
    lastActualWorkRun=a.current.workRunId;
   }
   const digestBody=digest(body);if(ledger.requests.has(digestBody))return deny('duplicate-request');
   const roleText=rolePayload(body,expectedRole);
   if(!roleText)return deny('frozen-role-mismatch');
   const shape=nativeBaseSystemShape(body.system,{rolePayload:roleText,cwd:a.current.cwd.path,stateRoot:a.current.stateRoot.path,nativeMemoryEmpty:a.current.nativeMemoryEmpty});
   if(!shape||!same(toShape(shape),toShape(approvedBaseSystemShape)))return deny('unproved-native-base');
   if(!catalog(body,productionDescriptors,a.catalog.serverName))return deny('full-host-descriptor-mismatch');
   if(!metadata(body,a))return deny('unproved-native-session-metadata');
   if(!history(body.messages,a,ledger,approvedHistorySystemShapes,roleText))return deny('unproved-exact-history-or-host-result');
   const requestId=digest({body:digestBody,task:a.current.taskId,run:a.current.runId,turn:a.current.turnId,ordinal:ledger.messages.length+1});
   ledger.requests.add(digestBody);pending={requestId,a,authorityDigest:digest(a),bodyDigest:digestBody};
   return {ok:true,forwardAllowed:mode==='live',requestId,authorityDigest:pending.authorityDigest,bodyDigest:digestBody,phase:stage,rolePayloadDigest:shape.rolePayloadDigest,baseShapeDigest:shape.shapeDigest,declaredTools:25};
  }catch{return deny('invalid-request-observation');}
 }
 /** Call only with a COMPLETE buffered authenticated provider response and
  * before releasing any of its tool effects to the SDK. A partial stream or
  * unverified response is never recorded as a native host result. */
 function recordResponse({requestId,status,complete,stopReason,content}={}){
  try{
   if(halted||closed||!pending||requestId!==pending.requestId||status!==200||complete!==true||!Array.isArray(content)||!content.length||content.length>16||!['tool_use','end_turn'].includes(stopReason)||!deepBound(content)||Buffer.byteLength(JSON.stringify(content))>512*1024)return deny('unproved-complete-response');
   const {a}=pending;if(!scopeOK(a))return deny('owner-scope-changed');
   const names=stage==='preparation'?prepNames:workNames,tools=[],facts=[];
   for(const block of content){
    const fact=blockFact(block);if(!fact)return deny('unknown-response-content');
    if(fact.type==='text'&&!boundedText(block.text))return deny('non-synthetic-response-text');
    facts.push(fact);
    if(fact.type==='tool_use'){
     const prefix='mcp__'+a.catalog.serverName+'__';
     if(!fact.name.startsWith(prefix))return deny('foreign-effect');
     const name=fact.name.slice(prefix.length);
     if(!names.has(name)||ledger.tools.has(fact.id)||tools.some(t=>t.id===fact.id)||!validArguments(name,block.input,a,expectedRole,lit,ledger.effects))return deny('unapproved-tool-or-current-contract');
     tools.push({id:fact.id,name,nativeName:fact.name,inputDigest:fact.inputDigest,runId:a.current.runId,turnId:a.current.turnId});
    }
   }
   if((stopReason==='tool_use')!==(tools.length>0)||tools.length>1&&tools.some(t=>effectNames.has(t.name)||!readNames.has(t.name)||t.name==='wy_work_context')||new Set(tools.map(t=>t.name+':'+t.inputDigest)).size!==tools.length)return deny('parallel-or-inconsistent-effect');
   for(const t of tools){ledger.tools.set(t.id,t);if(effectNames.has(t.name))ledger.effects.add(t.name);}
   ledger.messages.push({runId:a.current.runId,turnId:a.current.turnId,facts});ledger.lastStopReason=stopReason;pending=null;
   return {ok:true,releaseAllowed:mode==='live',forwardAllowed:false,requestId,tools:tools.map(t=>({name:t.name,idDigest:sha(t.id),inputDigest:t.inputDigest})),contentDigest:digest(facts)};
  }catch{return deny('invalid-response-observation');}
 }
 function rejectOriginal(code='original-unknown-or-failed'){return deny(code);}
 function summary(){return {mode,stage,closed,halted,pending:!!pending,requests:ledger.requests.size,completeMessages:ledger.messages.length,toolNames:[...ledger.tools.values()].map(t=>t.name),effects:[...ledger.effects],scopeOnly:true,actualToolResultsOnly:true};}
 return Object.freeze({armStage,checkRequest,recordResponse,rejectOriginal,summary});
}
