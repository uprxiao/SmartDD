/** DEV116 exact public protocol-header continuation. This is only one local
 * transport admission predicate. It neither adds a beta to any SDK request nor
 * grants provider/Work/ACL/qualification authority. Body and response safety,
 * actual scope witness and original settlement remain separate mandatory gates.
 */
import {same,digest,sha,model,effort,probeTools} from './qualification-policy.mjs';

export const ordinaryNativeBetaTokens=Object.freeze([
 'claude-code-20250219','interleaved-thinking-2025-05-14','context-management-2025-06-27',
 'per-turn-control-2026-07-01','mid-conversation-tool-changes-2026-07-01','thinking-token-count-2026-05-13',
 'effort-2025-11-24','thinking-display-updates-2026-08-18'
]);
export const observedFallbackToken='fallback-credit-2026-06-01';
export const observedFallbackHeader=[
 ...ordinaryNativeBetaTokens.slice(0,-1),observedFallbackToken,ordinaryNativeBetaTokens.at(-1)
].join(',');
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const deny=code=>({ok:false,kind:'denied',code});

function actualSameQualification(row,approved){
 const a=row?.admission,r=row?.response;
 return row?.stage==='qualification'&&row.path==='/v1/messages'&&row.forwarded===true&&row.status===200&&row.known===true&&row.complete===true&&
  !row.rejected&&r?.sse===true&&r.complete===true&&r.messageStop===true&&
  a?.ok===true&&a.kind==='exact-synthetic-native-generation'&&a.model===model&&a.effort===effort&&a.declaredTools===probeTools.length&&
  a.actualGeneratedDeviceChecked===true&&a.systemDigest===approved.systemDigest&&a.toolsDigest===approved.toolsDigest&&
  hash(a.nativeSessionIdDigest)&&hash(a.roleCodeDigest)&&hash(a.rolePayloadDigest)&&Number.isSafeInteger(a.maxPage)&&a.maxPage>=1&&a.maxPage<=7;
}
function exactPrecedingSession(priorRows,approved){
 if(!Array.isArray(priorRows)||priorRows.some(r=>r?.forwarded===true&&(r.known!==true||r.complete!==true)))return null;
 const previous=priorRows.filter(r=>actualSameQualification(r,approved)).at(-1);
 if(!previous)return null;
 const a=previous.admission;
 // This first narrowly observed continuation occurred only after the real
 // current/input/submit tool exchange. Require those actual guarded response
 // blocks in this same previously admitted native session; no tool calls are
 // fabricated or inferred from an SDK header.
 const observed=new Set(priorRows.filter(r=>actualSameQualification(r,approved)&&r.admission.nativeSessionIdDigest===a.nativeSessionIdDigest&&
    r.admission.roleCodeDigest===a.roleCodeDigest&&r.admission.rolePayloadDigest===a.rolePayloadDigest).flatMap(r=>
    (r.observedToolUses??[]).filter(t=>t.stage==='qualification'&&hash(t.idDigest)&&hash(t.inputDigest)).map(t=>t.name)));
 if(!probeTools.every(name=>observed.has(name)))return null;
 return previous;
}

/** Classify actual source header bytes before any provider call. The fallback
 * candidate STILL needs unchanged actual body admission and frozen scope.
 * Preflight observation can never be forwarded or treated as authorization.
 */
export function classifyQualificationHeaders({mode,stage,pathname,headers,approved,priorRows=[]}){
 if(mode==='preflight')return {ok:true,kind:'local-observation-only'};
 if(mode!=='live'||!object(headers)||!object(approved))return deny('wrong-live-protocol-mode');
 if(stage==='connectivity')return pathname==='/v1/messages'&&same(headers,approved.pingProtocolHeaders)?{ok:true,kind:'ordinary'}:deny('exact-connectivity-public-headers');
 if(stage!=='qualification'||!['/v1/messages','/v1/messages/count_tokens'].includes(pathname))return deny('qualification-header-stage-or-path');
 const base=Object.fromEntries(Object.entries(headers).filter(([k])=>k!=='anthropic-beta'));
 const approvedBase=approved.nativeHeaderBase;
 if(!object(approvedBase))return deny('missing-exact-native-header-base');
 if(pathname==='/v1/messages'&&!same(base,approvedBase))return deny('native-header-base-drift');
 if(pathname==='/v1/messages/count_tokens'&&(!Object.keys(base).every(k=>base[k]===approvedBase[k])||base['anthropic-version']!==approvedBase['anthropic-version']))return deny('native-count-header-base-drift');
 if(!Array.isArray(approved.approvedNativeBetaTokens)||approved.approvedNativeBetaTokens.some(b=>!ordinaryNativeBetaTokens.includes(b)))return deny('unapproved-ordinary-beta-contract');
 const raw=headers['anthropic-beta']??'';
 if(typeof raw!=='string')return deny('native-beta-shape');
 const tokens=raw.split(',').filter(Boolean);
 if(new Set(tokens).size!==tokens.length)return deny('duplicate-native-beta-token');
 if(!tokens.includes(observedFallbackToken)){
  return tokens.every(b=>approved.approvedNativeBetaTokens.includes(b))?{ok:true,kind:'ordinary'}:deny('unapproved-public-native-beta');
 }
 // Not a mutable token union. The one actually observed continuation header
 // is permitted only with the exact public base and exact full token sequence,
 // same old approved model/SDK/protocol and a preceding live admitted session.
 if(pathname!=='/v1/messages'||raw!==observedFallbackHeader||!ordinaryNativeBetaTokens.every(b=>approved.approvedNativeBetaTokens.includes(b)))return deny('unobserved-sdk-fallback-envelope');
 const previous=exactPrecedingSession(priorRows,approved);
 if(!previous)return deny('no-preceding-complete-native-same-session-tool-chain');
 return {ok:true,kind:'observed-sdk-fallback-continuation',previousSeq:previous.seq,previousSessionDigest:previous.admission.nativeSessionIdDigest};
}

/** Called only after the existing production-fixture role/body/corpus/tool
 * predicate and fresh actual physical scopeWitness accept.  The transport never
 * alters a public header or body to make this pass (including fallback token).
 */
export function verifyFallbackAdmission({classification,meta,priorRows,approved,scopeBinding}){
 if(classification?.kind==='ordinary'||classification?.kind==='local-observation-only')return classification?.ok===true;
 if(classification?.kind!=='observed-sdk-fallback-continuation'||classification.ok!==true||!hash(scopeBinding)||!object(meta))return false;
 const previous=exactPrecedingSession(priorRows,approved),a=previous?.admission;
 if(!previous||previous.seq!==classification.previousSeq||previous.scopeBinding!==scopeBinding||a.nativeSessionIdDigest!==classification.previousSessionDigest)return false;
 return meta.ok===true&&meta.kind==='exact-synthetic-native-generation'&&meta.model===model&&meta.effort===effort&&
  meta.declaredTools===probeTools.length&&meta.actualGeneratedDeviceChecked===true&&
  meta.nativeSessionIdDigest===a.nativeSessionIdDigest&&meta.roleCodeDigest===a.roleCodeDigest&&meta.rolePayloadDigest===a.rolePayloadDigest&&
  meta.systemDigest===approved.systemDigest&&meta.toolsDigest===approved.toolsDigest&&meta.systemDigest===a.systemDigest&&meta.toolsDigest===a.toolsDigest&&
  Number.isSafeInteger(meta.maxPage)&&meta.maxPage>=a.maxPage&&meta.maxPage<=a.maxPage+1&&meta.maxPage<=7;
}

/** The existing scopeWitness proves exact current private Profile/config
 * roots and private generated device identity. Keep a per-request digest so a
 * same-looking history cannot be made a continuation in another scope.
 */
export function originalQualificationScopeBinding(ownedScope,scope){
 if(!object(ownedScope)||!object(scope)||scope.nativeMemoryEmpty!==true||scope.cwd!==ownedScope.cwd||scope.stateRoot!==ownedScope.privateStateRoot||
  typeof scope.deviceId!=='string'||!/^[a-f0-9]{64}$/.test(scope.deviceId)||ownedScope.deviceGenerated!==true||ownedScope.nativeMemoryDirExistsAndEmpty!==true||
  typeof ownedScope.profileId!=='string'||typeof ownedScope.providerId!=='string'||!Number.isSafeInteger(ownedScope.providerRevision))return null;
 return digest({profileId:ownedScope.profileId,providerId:ownedScope.providerId,providerRevision:ownedScope.providerRevision,cwd:scope.cwd,
    privateStateRoot:scope.stateRoot,deviceDigest:sha(scope.deviceId),nativeMemoryEmpty:true});
}
