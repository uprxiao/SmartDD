// Pure ordinary own synthetic business receipt parser. The only newly allowed
// serialization is the exact observed native presentation wrapper. No transport,
// tools, authorization, data mutation, provider, or external request here.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
const req=(c,m)=>{if(!c)throw Error(m);};
const hash=x=>createHash('sha256').update(x).digest('hex');
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
export function parseExactNativeOutputWrapper(raw){
 req(typeof raw==='string'&&Buffer.byteLength(raw)<=32768,'unverified-native-output-wrapper');
 // Exact single-line native result JSON. Finite nonnegative plain decimal only;
 // no exponent, sign, leading/trailing text, multiple records, or broad stripping.
 const m=/^Wall time: ((?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,9})?) seconds\nOutput:\n(\{[^\r\n]*\})$/.exec(raw);
 req(m?.[0]===raw&&Number.isFinite(Number(m[1]))&&Number(m[1])>=0,'unverified-native-output-wrapper');
 let value;try{value=JSON.parse(m[2]);}catch{throw Error('unverified-tool-output-json');}
 // Production bridge uses JSON.stringify(value). Reject duplicate keys,
 // noncanonical whitespace, trailing free text and alternate encodings.
 req(object(value)&&JSON.stringify(value)===m[2],'unverified-native-output-json-canonical');
 return {value,jsonText:m[2],bodySHA256:hash(m[2]),wrapper:true};
}
export function verifyExactCompletedOrdinaryHostReceipt({issued,readiness,receipt,value,wrapper=null,namespace}){
 req(issued&&['wy_targets','wy_delegate'].includes(issued.name)&&typeof issued.callId==='string','unknown-original-ordinary-tool-call');
 req(readiness?.state==='ready'&&readiness.sessionReady===true&&[1,2,3].includes(readiness.generation)&&uuid(readiness.taskId)&&uuid(readiness.runId)&&uuid(readiness.bindingId)&&typeof readiness.nativeId==='string'&&readiness.nativeId.length>0&&Array.isArray(readiness.historicalRuns),'actual-original-parent-session-not-ready');
 req(issued.originalToolGeneration===1&&uuid(issued.originalToolRunId)&&uuid(issued.originalToolBindingId)&&issued.originalToolBindingId===readiness.bindingId&&issued.originalToolNativeId===readiness.nativeId&&uuid(issued.originalToolTurnId),'original-tool-ancestor-identity-not-proven');
 if(readiness.runId!==issued.originalToolRunId){
  const h=readiness.historicalRuns.filter(x=>x.runId===issued.originalToolRunId);
  req(h.length===1&&h[0].taskId===readiness.taskId&&h[0].generation===1&&h[0].bindingId===readiness.bindingId&&h[0].nativeId===readiness.nativeId&&h[0].state==='stopped'&&h[0].knownReleased===true&&Array.isArray(h[0].completedTurnIds)&&h[0].completedTurnIds.includes(issued.originalToolTurnId),'original-tool-ancestor-not-completed');
 }else req(readiness.generation===1,'original-tool-ancestor-generation-mismatch');
 req(receipt&&receipt.callId===issued.callId&&receipt.taskId===readiness.taskId&&receipt.runId===issued.originalToolRunId&&receipt.bindingId===issued.originalToolBindingId&&receipt.generation===1&&receipt.originalToolTurnId===issued.originalToolTurnId&&uuid(receipt.itemId)&&receipt.nativeKey===issued.originalToolBindingId+':1:'+issued.callId,'original-tool-receipt-identity-mismatch');
 req(typeof namespace==='string'&&receipt.name===namespace+'/'+issued.name&&receipt.terminalState==='completed'&&receipt.status==='completed'&&same(receipt.input,issued.args),'original-tool-receipt-contract-mismatch');
 req(receipt.nativeMCPMetaEmpty===true&&typeof receipt.contentText==='string'&&Buffer.byteLength(receipt.contentText)<=32768&&receipt.contentTextSHA256===hash(receipt.contentText),'original-tool-receipt-content-mismatch');
 let actual;try{actual=JSON.parse(receipt.contentText);}catch{throw Error('original-tool-receipt-content-mismatch');}
 req(object(actual)&&JSON.stringify(actual)===receipt.contentText&&same(actual,receipt.structuredContent)&&same(value,actual),'original-tool-receipt-content-mismatch');
 if(wrapper)req(wrapper.jsonText===receipt.contentText&&wrapper.bodySHA256===receipt.contentTextSHA256,'native-output-wrapper-not-exact-own-receipt');
 return true;
}
