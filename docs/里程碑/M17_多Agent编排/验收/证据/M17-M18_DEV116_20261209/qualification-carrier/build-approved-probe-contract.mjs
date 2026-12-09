import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {sha,digest,same,exactPage,model,effort} from './qualification-policy.mjs';
import {ordinaryNativeBetaTokens,observedFallbackHeader,observedFallbackToken} from './qual-policy.mjs';
const carrier=path.dirname(fileURLToPath(import.meta.url));
const root=fs.realpathSync(process.argv[2]);
assert(/^\/private\/tmp\/willyou-dev116-native-batch\.iBtfBR\/preflight(?:-[A-Za-z0-9-]+)?$/.test(root));
function privateJson(p){
 const st=fs.lstatSync(p);
 assert(st.isFile()&&!st.isSymbolicLink()&&!(st.mode&0o077)&&st.uid===process.getuid()&&st.size<32*1024*1024&&fs.realpathSync(p)===p);
 return JSON.parse(fs.readFileSync(p,'utf8'));
}
const cfg=privateJson(path.join(root,'config.json')),s=privateJson(path.join(root,'relay-state.json')),driver=privateJson(path.join(root,'driver-safe-result.json'));
const originalFile=path.join(carrier,'original','approved-probe-contract.json');
assert(sha(fs.readFileSync(originalFile))==='9b6dfd2a6ac1289967d4af7b77068cccb9bbce0895bcb4649b29584b1ad1d8ab');
const previous=JSON.parse(fs.readFileSync(originalFile,'utf8'));
assert(cfg.mode==='preflight'&&cfg.model===model&&cfg.effort===effort&&cfg.observeHistoricalNative===true&&s.closed&&s.upstreamCount===0&&
 s.unknown===false&&s.inFlight===false&&s.identity===cfg.identity&&cfg.sourceManifestSha256===previous.sourceManifestSha256);
assert(driver.mode==='preflight'&&driver.identity===cfg.identity&&driver.sourceManifestSha256===cfg.sourceManifestSha256&&driver.hostContract===cfg.hostContract&&
 driver.profileStartCount===1&&driver.initialStatus?.state==='unverified'&&driver.receipt?.state==='failed'&&driver.originalRow?.state==='failed'&&
 driver.originalRow.evidencePresent===false&&driver.profileProof===null&&driver.nativeQualificationVerified===false&&driver.failureStage===null&&
 driver.closed?.qualification===true&&driver.closed.workspace===true&&driver.closed.database===true&&driver.closed.quickCheck==='ok'&&
 driver.closed.foreignKeyViolationCount===0&&driver.closed.activeCapabilityRuns===0&&driver.closed.counts?.workRuns===0&&driver.closed.counts?.nativeProbeRows===1,
 'local preflight may never produce or import a native proof or a formal Work');
const ping=s.requests.find(r=>r.stage==='connectivity');
assert(s.requests.filter(r=>r.stage==='connectivity').length===1&&ping?.syntheticConnectivity&&ping.admission?.ok&&ping.status===200&&ping.complete&&ping.known&&
 same(ping.protocolHeaders,previous.pingProtocolHeaders));
const rs=s.requests.filter(r=>r.stage==='qualification');
assert(rs.length>0&&rs.length<=6&&rs.every(r=>!r.forwarded&&r.complete&&r.headerAdmission?.kind==='local-observation-only'));
const accepted=rs.filter(r=>r.admission?.ok);
assert(accepted.length>=3,'actual SDK did not establish three real bounded local history observations');
const warm=accepted.filter(r=>r.syntheticHistoricalWarmup===true);
assert(warm.length===2&&same(warm.map(r=>r.syntheticHistoricalWarmupPage),[1,2])&&warm.every(r=>r.status===200&&r.known&&r.complete&&r.admission.historicalTools===0&&r.admission.historicalResults===0));
assert(accepted.some(r=>r.syntheticNativeStop===true&&r.status===400&&r.known&&r.admission.maxPage===3),'third actual review envelope not observed then stopped');
const first=accepted[0],meta=first.admission;
assert(meta.actualGeneratedDeviceChecked&&meta.observedPages.includes(1)&&meta.declaredTools===3&&meta.baseSystemShape&&first.scopeBinding);
const sd=meta.systemDigest,td=meta.toolsDigest,base=meta.baseSystemShape;
assert(sd===previous.systemDigest&&td===previous.toolsDigest,'source-stable exact actual system/tool contract drift; stop for review');
assert(accepted.every(r=>{
 const a=r.admission;
 return a.systemDigest===sd&&a.toolsDigest===td&&[1,2,3].includes(a.maxPage)&&a.nativeSessionIdDigest===meta.nativeSessionIdDigest&&
 a.roleCodeDigest===meta.roleCodeDigest&&a.rolePayloadDigest===meta.rolePayloadDigest&&a.actualGeneratedDeviceChecked===true&&
 a.declaredTools===3&&r.scopeBinding===first.scopeBinding&&same(a.baseSystemShape,base)&&!r.observedToolUses?.length;
}));
const ns=[...new Set(accepted.flatMap(r=>r.admission.nativeSystems.map(n=>n.digest)))];
assert(ns.length>=1&&accepted.some(r=>r.admission.nativeSystems.some(n=>n.historicalScalar===true)));
const nativeHeaderBase=Object.fromEntries(Object.entries(first.protocolHeaders).filter(([k])=>k!=='anthropic-beta'));
assert(same(nativeHeaderBase,previous.nativeHeaderBase));
assert(accepted.every(r=>same(Object.fromEntries(Object.entries(r.protocolHeaders).filter(([k])=>k!=='anthropic-beta')),nativeHeaderBase)));
assert(nativeHeaderBase['anthropic-version']==='2023-06-01'&&nativeHeaderBase['user-agent']?.includes('claude-cli/2.1.334'));
assert(same(previous.approvedNativeBetaTokens,ordinaryNativeBetaTokens));
const observedCurrentPreflightBetaTokens=[...new Set(accepted.flatMap(r=>(r.protocolHeaders['anthropic-beta']??'').split(',').filter(Boolean)))];
assert(observedCurrentPreflightBetaTokens.length>0&&observedCurrentPreflightBetaTokens.every(t=>ordinaryNativeBetaTokens.includes(t)||t===observedFallbackToken));
assert(accepted.every(r=>!(r.protocolHeaders['anthropic-beta']??'').split(',').includes(observedFallbackToken)||r.protocolHeaders['anthropic-beta']===observedFallbackHeader));
// Ordinary tokens pin the actual DEV115 unchanged SDK observation. The special
// continuation is NEVER promoted to the ordinary initial-request allowlist.
const contract={schema:2,model,effort,sourceManifestSha256:cfg.sourceManifestSha256,exactActualPreflight:true,preflightExternalCalls:0,
 preflightStateSha256:sha(fs.readFileSync(path.join(root,'relay-state.json'))),preflightDriverSha256:sha(fs.readFileSync(path.join(root,'driver-safe-result.json'))),
 multiTurnPreflight:true,localWarmupPages:[1,2],actualReviewEnvelopeStopped:3,qualificationNotIssued:true,
 systemDigest:sd,toolsDigest:td,nativeSystemDigests:ns,firstPageDigest:sha(exactPage(1,false)),approvedBaseSystemShape:base,
 pingProtocolHeaders:ping.protocolHeaders,nativeHeaderBase,approvedNativeBetaTokens:[...ordinaryNativeBetaTokens],observedCurrentPreflightBetaTokens,
 approvedSpecialContinuation:'exact actual original DEV115 live-v3 SDK header, mandatory same qualified scope/body/prior live session chain',
 actualNativeObservations:accepted.map(r=>({row:r.seq,bodySha256:r.bodySha256,systemDigest:r.admission.systemDigest,toolDigest:r.admission.toolsDigest,
  observedPages:r.admission.observedPages,nativeSystems:r.admission.nativeSystems,baseSystemShapeDigest:r.admission.baseSystemShape.shapeDigest,
  syntheticHistoricalWarmupPage:r.syntheticHistoricalWarmupPage??null,syntheticNativeStop:r.syntheticNativeStop===true})),
 limits:'Source-stable actual SDK multi-turn local envelope; only exact current synthetic role, own physical private memory/cwd, original 3 tools and corpus. No provider calls, no native qualification, no Work. Later approved extra public header requires same real admitted session and unchanged full body/scope.'};
const out=path.join(carrier,'approved-probe-contract.json');
fs.writeFileSync(out,JSON.stringify(contract,null,2)+'\n',{mode:0o600,flag:'wx'});
console.log('contract SHA',sha(fs.readFileSync(out)),'actual admitted local observations',accepted.length,'native system shapes',ns.length,'base shape',base.shapeDigest);
