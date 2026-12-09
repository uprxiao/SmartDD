/** Exact new source-derived descriptor and old *actual* native protocol
 * continuity guards. No network or App services here. Local observation
 * never establishes qualification. A fresh matching local preflight for the
 * exact carrier/host is mandatory before live mode can use a contract. */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {sha,same} from './qualification-policy.mjs';
import {ordinaryNativeBetaTokens} from './qual-policy.mjs';
export const ROOT='/private/tmp/willyou-dev117-native-contract.WftDEX';
export const SOURCE='/private/tmp/willyou-bot-development.g3HVpS/DEV116-source';
export const MANIFEST_SHA='c94668c90723f562ef1efd5798e5e1b0e8b9b624465b1fe5d55d15c68a9ce9fa';
export const HOST='f3afc534c55dd40fc80b5f92cbc8448b2a7856ad0581b4cd879cb36ec5856cc1';
export const EXPECTED_TOOLS='c6c86dd386c1e0f21a9c03c4e6445152fb6839228164cf3f3a1eab67f8dded34';
export const DESCRIPTOR_PROOF_SHA='5e922ab5728ff8d262a8db0f216353ed0aebc2f39f74f7306f874fe8b120edf7';
export const PRIOR_CONTRACT_SHA='5d41b7e47fa370c7939cb81078f33cc330749fa854709bad12f36eb386c5c5ee';
const PRIOR_HEADER_SHA='77146ada57d6a540a7fb7ab92528b2716a808b0dc0f4d71056cfe0db501e77b0';
const C=path.dirname(fileURLToPath(import.meta.url));
const isHash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
function pinnedJson(file,expected){
 const p=path.join(C,file),s=fs.lstatSync(p);assert(s.isFile()&&!s.isSymbolicLink()&&fs.realpathSync(p)===p&&s.uid===process.getuid()&&s.size<128*1024);
 const b=fs.readFileSync(p);assert.equal(sha(b),expected);return JSON.parse(b);
}
export function baseShape(v){
 if(!v||v.schema!==1||!isHash(v.shapeDigest)||!Array.isArray(v.blockDigests)||v.blockDigests.length!==v.blockCount||!v.blockDigests.every(isHash)||!Number.isSafeInteger(v.roleBlockIndex)||v.roleBlockIndex<0||v.roleBlockIndex>=v.blockCount)return null;
 return {schema:v.schema,shapeDigest:v.shapeDigest,blockDigests:v.blockDigests,blockCount:v.blockCount,roleBlockIndex:v.roleBlockIndex};
}
export function loadCurrentPins(){
 assert(C===ROOT+'/qualification-carrier');
 const prior=pinnedJson('prior/approved-probe-contract.json',PRIOR_CONTRACT_SHA),headers=pinnedJson('prior/public-local-headers.json',PRIOR_HEADER_SHA),descriptors=pinnedJson('expected-current-descriptors.json',DESCRIPTOR_PROOF_SHA);
 assert(prior.schema===2&&prior.sourceManifestSha256==='e0f093444a54fd90f6e0783cc7897e7268187c0f3d5933eae837f7d7fa44b2db'&&prior.exactActualPreflight===true&&prior.qualificationNotIssued===true&&prior.preflightExternalCalls===0&&baseShape(prior.approvedBaseSystemShape)&&same(prior.approvedNativeBetaTokens,ordinaryNativeBetaTokens));
 assert(headers.schema===1&&headers.notQualification&&headers.externalCalls===0&&same(headers.ping,prior.pingProtocolHeaders)&&Array.isArray(headers.native)&&headers.native.length===3);
 assert(headers.native.every(h=>same(Object.fromEntries(Object.entries(h).filter(([k])=>k!=='anthropic-beta')),prior.nativeHeaderBase)&&typeof h['anthropic-beta']==='string'&&h['anthropic-beta'].split(',').every(t=>ordinaryNativeBetaTokens.includes(t))));
 assert(descriptors.sourceManifestSha256===MANIFEST_SHA&&descriptors.priorToolsDigest===prior.toolsDigest&&descriptors.expectedToolsDigest===EXPECTED_TOOLS&&descriptors.actualNewMcpDescriptorCount===3&&descriptors.actualNewMcpListExit===0&&descriptors.unchangedAllOtherDescriptorBytes&&descriptors.offlineOnly&&descriptors.externalRequests===0&&descriptors.toolCalls===0&&!descriptors.liveQualified);
 return {prior,headers,descriptors};
}
export function validFreshRoot(root,cfg,transport){
 if(!object(cfg)||cfg.transport!==transport||!['preflight','live'].includes(cfg.mode)||cfg.hostContract!==HOST||cfg.sourceManifestSha256!==MANIFEST_SHA||cfg.model!=='claude-opus-5-5'||cfg.effort!=='high'||typeof cfg.identity!=='string'||!/^[a-zA-Z0-9_.-]{8,128}$/.test(cfg.identity))return false;
 const suffix=transport==='packaged-app'?'app-qualification':transport==='host-integration'?'host-qualification':null;
 return suffix!==null&&root===ROOT+'/'+cfg.mode+'-'+suffix&&(cfg.mode!=='preflight'||cfg.observeHistoricalNative===true);
}
export function readFreshConfig(file,transport){
 assert(typeof file==='string'&&path.isAbsolute(file)&&path.basename(file)==='config.json'&&fs.realpathSync(file)===file);
 const root=path.dirname(file),s=fs.lstatSync(file),r=fs.lstatSync(root);
 assert(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&!(s.mode&0o077)&&s.size<=64*1024);
 assert(r.isDirectory()&&!r.isSymbolicLink()&&r.uid===process.getuid()&&!(r.mode&0o077)&&fs.realpathSync(root)===root);
 assert(root===ROOT+'/preflight-'+(transport==='packaged-app'?'app-qualification':'host-qualification')||root===ROOT+'/live-'+(transport==='packaged-app'?'app-qualification':'host-qualification'));
 const cfg=JSON.parse(fs.readFileSync(file,'utf8'));assert(validFreshRoot(root,cfg,transport));
 for(const name of ['ready.json','relay-state.json','userData','synthetic.sqlite','app-witness.json','profile-witness.json','launch-witness.json','driver-safe-result.json','evidence'])assert(!fs.existsSync(path.join(root,name)),'new physical run only');
 return {cfg,root};
}
/** This is a *stricter* local observation guard than the live ordinary token
 * subset rule. It never authorizes the special fallback continuation because
 * local READY warmups do not have an actual provider tool chain. */
export function verifyLocalHeader(pins,stage,pathname,headers){
 if(stage==='connectivity')return pathname==='/v1/messages'&&same(headers,pins.headers.ping);
 return stage==='qualification'&&pathname==='/v1/messages'&&pins.headers.native.some(h=>same(h,headers));
}
export function verifyCurrentNativeMeta(pins,meta){
 const p=pins.prior,base=baseShape(meta?.baseSystemShape);
 return meta?.ok===true&&meta.systemDigest===p.systemDigest&&meta.toolsDigest===pins.descriptors.expectedToolsDigest&&meta.declaredTools===3&&meta.actualGeneratedDeviceChecked===true&&base!==null&&same(base,baseShape(p.approvedBaseSystemShape))&&isHash(meta.rolePayloadDigest)&&meta.baseSystemShape.rolePayloadDigest===meta.rolePayloadDigest&&Array.isArray(meta.nativeSystems)&&meta.nativeSystems.every(n=>p.nativeSystemDigests.includes(n.digest));
}
export function approvedContractPath(transport){
 assert(['packaged-app','host-integration'].includes(transport));
 return path.join(C,transport==='packaged-app'?'approved-probe-contract-app.json':'approved-probe-contract-host.json');
}
export function verifyApprovedCurrentContract(pins,approved,transport){
 const p=pins.prior;
 return approved?.schema===2&&approved.transport===transport&&approved.hostContract===HOST&&approved.sourceManifestSha256===MANIFEST_SHA&&approved.expectedDescriptorProofSha256===DESCRIPTOR_PROOF_SHA&&approved.priorContractSha256===PRIOR_CONTRACT_SHA&&approved.strictPriorNativeContract===true&&approved.exactActualPreflight===true&&approved.preflightExternalCalls===0&&approved.multiTurnPreflight===true&&approved.qualificationNotIssued===true&&same(approved.localWarmupPages,[1,2])&&approved.actualReviewEnvelopeStopped===3&&approved.toolsDigest===EXPECTED_TOOLS&&approved.systemDigest===p.systemDigest&&same(baseShape(approved.approvedBaseSystemShape),baseShape(p.approvedBaseSystemShape))&&same([...approved.nativeSystemDigests??[]].sort(),[...p.nativeSystemDigests].sort())&&same(approved.nativeHeaderBase,p.nativeHeaderBase)&&same(approved.pingProtocolHeaders,p.pingProtocolHeaders)&&same(approved.approvedNativeBetaTokens,p.approvedNativeBetaTokens)&&approved.firstPageDigest===p.firstPageDigest&&isHash(approved.preflightStateSha256)&&isHash(approved.preflightDriverSha256)&&isHash(approved.preflightClosedAuditSha256);
}
export function readApprovedCurrentContract(pins,cfg,transport){
 if(cfg.mode!=='live')return null;
 const p=approvedContractPath(transport);assert(cfg.approvedContract===p&&isHash(cfg.approvedContractSha256)&&fs.realpathSync(p)===p);
 const s=fs.lstatSync(p);assert(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&!(s.mode&0o077)&&s.size<=128*1024);
 const b=fs.readFileSync(p);assert.equal(sha(b),cfg.approvedContractSha256);const a=JSON.parse(b);
 assert(verifyApprovedCurrentContract(pins,a,transport),'missing fresh same-transport actual closed local preflight');
 return a;
}
/** Pure synchronous per-ingress ownership. A concurrent or unknown peer
 * permanently closes the current batch; cannot acquire a newer owner. */
export function createIngressGate(){
 let owner=null,halted=false;
 return Object.freeze({
  begin(next){if(halted||owner!==null||!next){halted=true;return false;}owner=next;return true;},
  current(candidate){return !halted&&owner===candidate;},
  end(candidate){if(owner===candidate)owner=null;},
  halt(){halted=true;},
  state(){return {busy:owner!==null,halted};}
 });
}
