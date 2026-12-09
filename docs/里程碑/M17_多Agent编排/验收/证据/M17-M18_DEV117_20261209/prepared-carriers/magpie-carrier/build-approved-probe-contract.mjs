/** Build from the exact current actual *closed* independent local preflight.
 * No App/native startup, provider communication, proof writes or raw data.
 * Does not infer qualification from synthetic READY; outputs no credential. */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {sha,same,exactPage,model,effort} from './qualification-policy.mjs';
import {ordinaryNativeBetaTokens,observedFallbackHeader,observedFallbackToken} from './qual-policy.mjs';
import {ROOT,HOST,MANIFEST_SHA,EXPECTED_TOOLS,DESCRIPTOR_PROOF_SHA,PRIOR_CONTRACT_SHA,loadCurrentPins,validFreshRoot,verifyLocalHeader,verifyCurrentNativeMeta,approvedContractPath,verifyApprovedCurrentContract,baseShape} from './current-contract-pins.mjs';
const C=path.dirname(fileURLToPath(import.meta.url));
const root=process.argv[2];
assert(root===ROOT+'/preflight-magpie-app-qualification'&&fs.realpathSync(root)===root&&!(fs.lstatSync(root).mode&0o077));
const transport='packaged-app-magpie';
function privateJson(p,strict=true){
 const st=fs.lstatSync(p);assert(st.isFile()&&!st.isSymbolicLink()&&!(st.mode&(strict?0o077:0o022))&&st.uid===process.getuid()&&st.size<4*1024*1024&&fs.realpathSync(p)===p);
 return JSON.parse(fs.readFileSync(p,'utf8'));
}
const cfg=privateJson(path.join(root,'config.json')),s=privateJson(path.join(root,'relay-state.json'));
const dp=path.join(root,'evidence/result.json'),ap=path.join(root,'closed-magpie-app-audit-safe.json');
const driver=privateJson(dp),audit=privateJson(ap,false),pins=loadCurrentPins(),prior=pins.prior;
assert(validFreshRoot(root,cfg,transport)&&cfg.mode==='preflight'&&cfg.observeHistoricalNative===true&&s.root===root&&s.identity===cfg.identity&&s.mode==='preflight'&&s.closed===true&&!s.inFlight&&!s.scopeClosed&&!s.unknown&&s.upstreamCount===0&&s.localReplays===0&&s.toolLedgerEntries===0&&same(s.rejects,[]));
assert(fs.readFileSync(path.join(root,'relay.exit'),'utf8').trim()==='0'&&fs.readFileSync(path.join(root,'driver.exit'),'utf8').trim()==='0');
assert(driver.sourceManifestSha256===MANIFEST_SHA&&driver.hostContract===HOST&&driver.mode==='preflight'&&audit.sourceManifestSha256===MANIFEST_SHA&&audit.mode==='preflight'&&audit.rootIdentity===cfg.identity&&audit.quickCheck==='ok'&&audit.foreignKeys===0&&audit.noDbHolder===true&&audit.noSidecars===true&&audit.noOriginalRelayListener===true&&audit.unknownTransport===false&&same(audit.localPreForwardRejects,[]));
const counts=audit.ordinaryBusinessRows;
assert(counts?.bot_native_profile_probes===1&&['bot_works','bot_work_runs','bot_execution_attempts','tasks','agent_tasks','agent_turns','capability_runs'].every(t=>counts[t]===0));
assert(driver.runIdentity===cfg.identity&&driver.transport===transport&&driver.asarSha256==='c90986ace4eead1f6f32f9c3d6228cc5cb4399966e20d077b603eb11d64c7186'&&driver.actualQualifierStarted===true&&driver.actualQualifierVerified===false&&driver.originalTerminalObserved===true&&!driver.failure&&driver.originalReceipt?.state==='failed'&&driver.originalReceipt.proofDigest===null&&driver.originalRow?.state==='failed'&&driver.originalRow.evidence_digest===null&&driver.originalRequestId===driver.originalReceipt.requestId&&driver.originalRow.request_id===driver.originalRequestId&&driver.originalRow.host_contract===HOST&&driver.originalRow.profile_id===driver.profileId&&driver.actualStorage?.attempted===false&&driver.actualStorage.systemStorageVerified===false&&driver.actualStorage.actualMock===false&&driver.actualStorage.keysRead===false&&driver.actualPublicMagpie?.preset==='magpie'&&driver.actualPublicMagpie.endpoint==='http://127.0.0.1:3425/'&&driver.actualPublicMagpie.authType==='api-key'&&driver.actualPublicMagpie.noSecretRef===true&&driver.actualPublicMagpie.appSecrets===0&&driver.actualPublicMagpie.systemStorageClaimed===false&&driver.actualConnectivity?.oneKnown200===true&&!driver.actualConnectivity.realProvider&&driver.exit?.normal===true&&driver.exit.processAfter==='stopped'&&driver.exit.rendererErrors===0&&driver.closed?.noWalOrShm&&driver.closed.noStoredCredential&&driver.closed.secretRefAbsent&&driver.closed.emptySyntheticProject&&audit.transport===transport&&audit.actualAppRealSystemStorage===false&&audit.actualPublicMagpie===true&&audit.noStoredCredential===true&&audit.actualAppPhysicalScope===true&&audit.actualAppNormalExit===true&&same(audit.actualProviderRequests,[])&&audit.originalProofSafeProjection===null&&audit.dbOriginalSha256BeforeAfter===driver.closed.databaseSha256&&same(audit.originalReceipt,driver.originalReceipt),'actual App canonical public Magpie local preflight only; no OS storage claim');
assert(s.port===3425&&counts.app_secrets===0&&s.ownedScope?.actualOwnedSqliteFd===true&&s.ownedScope.transport===transport&&s.ownedScope.originalQualificationRequestId===driver.originalRequestId&&s.ownedScope.profileId===driver.profileId);
const all=s.requests;assert(Array.isArray(all)&&all.length>=4&&all.length<=7&&all.every((r,i)=>r.seq===i+1&&r.forwarded===false&&r.complete===true&&r.known===true&&!r.rejected&&r.headerAdmission?.kind==='local-observation-only'));
const ping=all[0];assert(ping.stage==='connectivity'&&ping.syntheticConnectivity&&ping.status===200&&ping.admission?.ok&&verifyLocalHeader(pins,'connectivity',ping.path,ping.protocolHeaders));
const rs=all.slice(1);assert(rs.every(r=>r.stage==='qualification'&&r.path==='/v1/messages'&&r.query==='?beta=true'&&r.admission&&verifyCurrentNativeMeta(pins,r.admission)&&verifyLocalHeader(pins,'qualification',r.path,r.protocolHeaders)));
const warm=rs.filter(r=>r.syntheticHistoricalWarmup===true),stops=rs.filter(r=>r.syntheticNativeStop===true);
assert(warm.length===2&&same(warm.map(r=>r.syntheticHistoricalWarmupPage),[1,2])&&warm.every(r=>r.status===200&&r.admission.historicalTools===0&&r.admission.historicalResults===0)&&stops.length>=1&&stops.length===rs.length-2&&rs[0]===warm[0]&&rs[1]===warm[1]&&stops.every(r=>r.status===400&&r.admission.maxPage===3&&r.admission.historicalTools===0&&r.admission.historicalResults===0));
const first=rs[0],m=first.admission;
assert(m.observedPages.includes(1)&&m.maxPage===1&&typeof first.scopeBinding==='string'&&/^[a-f0-9]{64}$/.test(first.scopeBinding));
assert(rs.every(r=>{const a=r.admission;return a.nativeSessionIdDigest===m.nativeSessionIdDigest&&a.roleCodeDigest===m.roleCodeDigest&&a.rolePayloadDigest===m.rolePayloadDigest&&a.baseSystemShape.rolePayloadDigest===a.rolePayloadDigest&&r.scopeBinding===first.scopeBinding&&!r.observedToolUses?.length&&same(baseShape(a.baseSystemShape),baseShape(m.baseSystemShape));}));
const ns=[...new Set(rs.flatMap(r=>r.admission.nativeSystems.map(n=>n.digest)))];
assert(same([...ns].sort(),[...prior.nativeSystemDigests].sort())&&rs.some(r=>r.admission.nativeSystems.some(n=>n.historicalScalar===true)));
const beta=[...new Set(rs.flatMap(r=>r.protocolHeaders['anthropic-beta'].split(',').filter(Boolean)))];assert(beta.every(t=>ordinaryNativeBetaTokens.includes(t)));
const contract={schema:2,transport,model,effort,hostContract:HOST,sourceManifestSha256:MANIFEST_SHA,priorContractSha256:PRIOR_CONTRACT_SHA,expectedDescriptorProofSha256:DESCRIPTOR_PROOF_SHA,strictPriorNativeContract:true,exactActualPreflight:true,preflightExternalCalls:0,
 preflightStateSha256:sha(fs.readFileSync(path.join(root,'relay-state.json'))),preflightDriverSha256:sha(fs.readFileSync(dp)),preflightClosedAuditSha256:sha(fs.readFileSync(ap)),
 multiTurnPreflight:true,localWarmupPages:[1,2],actualReviewEnvelopeStopped:3,qualificationNotIssued:true,
 systemDigest:m.systemDigest,toolsDigest:EXPECTED_TOOLS,nativeSystemDigests:ns,firstPageDigest:sha(exactPage(1,false)),approvedBaseSystemShape:m.baseSystemShape,
 pingProtocolHeaders:prior.pingProtocolHeaders,nativeHeaderBase:prior.nativeHeaderBase,approvedNativeBetaTokens:[...ordinaryNativeBetaTokens],observedCurrentPreflightBetaTokens:beta,
 approvedSpecialContinuation:'prior exact actual public SDK header; only same previously admitted current live session, complete actual three-tool chain and current same-scope exact body. Never approved as ordinary.',
 actualNativeObservations:rs.map(r=>({row:r.seq,bodySha256:r.bodySha256,systemDigest:r.admission.systemDigest,toolDigest:r.admission.toolsDigest,observedPages:r.admission.observedPages,nativeSystems:r.admission.nativeSystems,baseSystemShapeDigest:r.admission.baseSystemShape.shapeDigest,syntheticHistoricalWarmupPage:r.syntheticHistoricalWarmupPage??null,syntheticNativeStop:r.syntheticNativeStop===true})),
 limits:'Actual packaged App UI canonical public keyless Magpie, local synthetic shape observation only; no OS storage or E/S storage proof, no stored credential, no external/proof/Work.'};
assert(verifyApprovedCurrentContract(pins,contract,transport));
const out=approvedContractPath(transport);fs.writeFileSync(out,JSON.stringify(contract,null,2)+'\n',{mode:0o600,flag:'wx'});
console.log(JSON.stringify({transport,contractPath:out,sha256:sha(fs.readFileSync(out)),actualLocalNativeObservations:rs.length,currentToolsDigest:EXPECTED_TOOLS,qualification:false,externalRequests:0}));
