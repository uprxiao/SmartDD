import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {sha,digest,same,exactPage,model} from './qualification-policy.mjs';
const root=fs.realpathSync(process.argv[2]),cfg=JSON.parse(fs.readFileSync(path.join(root,'config.json'),'utf8')),s=JSON.parse(fs.readFileSync(path.join(root,'relay-state.json'),'utf8'));
assert(cfg.mode==='preflight'&&s.closed&&s.upstreamCount===0&&s.identity===cfg.identity);
const ping=s.requests.find(r=>r.stage==='connectivity');assert(ping?.syntheticConnectivity&&ping.admission?.ok&&ping.status===200);
const rs=s.requests.filter(r=>r.stage==='qualification');assert(rs.length>0&&rs.every(r=>!r.forwarded&&r.complete));
const accepted=rs.filter(r=>r.admission?.ok);assert(accepted.length>0,'the actual current preflight did not establish the complete exact synthetic safety contract');
const first=accepted[0];assert(first.admission.actualGeneratedDeviceChecked&&first.admission.observedPages.includes(1)&&first.admission.declaredTools===3);
const sd=first.admission.systemDigest,td=first.admission.toolsDigest;
assert(accepted.every(r=>r.admission.systemDigest===sd&&r.admission.toolsDigest===td&&r.admission.maxPage===1&&r.admission.nativeSessionIdDigest===first.admission.nativeSessionIdDigest));
const ns=[...new Set(accepted.flatMap(r=>r.admission.nativeSystems.map(n=>n.digest)))];assert(ns.length>=1);
const nativeHeaderBase=Object.fromEntries(Object.entries(first.protocolHeaders).filter(([k])=>k!=='anthropic-beta'));
assert(accepted.every(r=>same(Object.fromEntries(Object.entries(r.protocolHeaders).filter(([k])=>k!=='anthropic-beta')),nativeHeaderBase)));
assert(nativeHeaderBase['anthropic-version']==='2023-06-01'&&nativeHeaderBase['user-agent']?.includes('claude-cli/2.1.334'));
const approvedNativeBetaTokens=[...new Set(accepted.flatMap(r=>(r.protocolHeaders['anthropic-beta']??'').split(',').filter(Boolean)))];
const contract={schema:1,model,sourceManifestSha256:cfg.sourceManifestSha256,exactActualPreflight:true,preflightExternalCalls:0,
 preflightStateSha256:sha(fs.readFileSync(path.join(root,'relay-state.json'))),systemDigest:sd,toolsDigest:td,nativeSystemDigests:ns,firstPageDigest:sha(exactPage(1,false)),
 pingProtocolHeaders:ping.protocolHeaders,nativeHeaderBase,approvedNativeBetaTokens,actualNativeObservations:accepted.map(r=>({row:r.seq,bodySha256:r.bodySha256,systemDigest:r.admission.systemDigest,toolDigest:r.admission.toolsDigest,observedPages:r.admission.observedPages,nativeSystems:r.admission.nativeSystems})),
 limits:'Exact current real native first-turn synthetic mode/role/owned physical path and three tool definitions, not provider use, no qualification or user data. Known distinct native fallback protocols must preserve the current approved model/effort/role/tools.'};
const out=path.join(path.dirname(root),'approved-probe-contract.json');fs.writeFileSync(out,JSON.stringify(contract,null,2)+'\n');console.log('contract SHA',sha(fs.readFileSync(out)),'actual admitted local observations',accepted.length,'native system shapes',ns.length,'beta count',approvedNativeBetaTokens.length);
