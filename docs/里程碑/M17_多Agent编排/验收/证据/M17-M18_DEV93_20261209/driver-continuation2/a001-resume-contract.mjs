// Locked evidence for a completed ORIGINAL ordinary baseline. This module
// cannot issue a baseline or modify product/native history.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,realpathSync,statSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
export const ROOT='/private/tmp/willyou-a001-dev87.vhaQHq';
export const RESUME_PROOF_SHA256='070ce2f33a328b048db827454614a4a4624cb7ef87a7523d6c8394132299f967';
export const C1_CLOSED_PROOF_SHA256='cc912871e74ea3d31695ea1726b2819d23bd5f2b3656d3dbd45351ae6397529e';
export const ORIGINAL_ROWS_SHA256='1e7ed792c2eb485d2a915ee8d0797700afa891a1e31f69ace7f21dc4da0451e7';
export const sha=x=>createHash('sha256').update(x).digest('hex');
const checked=(path,hash)=>{assert.equal(realpathSync(path),path);const bytes=readFileSync(path);assert.equal(sha(bytes),hash);return JSON.parse(bytes);};
export function readLockedResumeProof(){
 const p=checked(join(ROOT,'evidence/independent-E3-completed-baseline.json'),RESUME_PROOF_SHA256);
 const x=checked(join(ROOT,'evidence/continuation-original-rows.json'),ORIGINAL_ROWS_SHA256);
 const c1=checked(join(ROOT,'evidence/independent-C1-closed-no-input.json'),C1_CLOSED_PROOF_SHA256);assert.equal(c1.root,ROOT);assert.equal(c1.oldE3ProofSHA256,RESUME_PROOF_SHA256);assert.equal(c1.oldRowsSHA256,ORIGINAL_ROWS_SHA256);assert(c1.originalNativeAndOldBusinessRawAllUnchanged&&c1.noUIOrNewNativeOrToolOrExternal&&c1.oldCompletedBaselineExact&&c1.eligibleForOneNewOrdinaryContinuationOnly&&c1.port3425Vacant&&c1.allPrivateFileHolders===0);
 const cr=checked(join(ROOT,'actual-continuation/root-result.json'),c1.rootResultSHA256);assert(cr.normalExit.code===0&&cr.normalExit.signal===null&&cr.steps.length===1&&cr.steps[0].state==='observed-fail');assert(!existsSync(join(ROOT,'actual-continuation/a001-ui-result.json'))&&!existsSync(join(ROOT,'actual-continuation/a001-fixed-transport.json')));
 assert.equal(p.root,ROOT);assert.equal(x.root,ROOT);assert.equal(x.priorClosedE3ProofSHA,RESUME_PROOF_SHA256);assert.equal(x.oldDBSHA256,p.actualClosedDB.sha256);
 assert(p.oldBaselineCompletedKnownNoRetry&&p.eligibleForNormalNewOrdinaryInputOnly&&p.noOriginalPendingUnknownOrExternal&&p.allPrivateFileHolders===0&&p.port3425Vacant);
 assert.equal(p.originalTurn.status,'completed');assert.equal(p.originalRun.state,'stopped');assert.equal(p.originalTurn.turn_id,'2b7abe5c-80fc-48c3-a65f-c063639625bb');assert.equal(p.originalRun.run_id,'6c914b65-635c-432c-8bb6-85de087ecc4f');assert.equal(p.originalBinding.binding_id,'c75abdb6-c722-4fd8-ae1c-198b6e8cf466');assert.equal(p.originalBinding.native_id,'01a2570a-0489-78a1-b558-30a93d091546');
 assert.equal(p.originalBinding.task_id,p.originalTurn.task_id);assert.equal(p.originalRun.binding_id,p.originalBinding.binding_id);
 const old=join(ROOT,'actual-e');
 const tr=checked(join(old,'a001-fixed-transport.json'),p.originalTraceSHA256),ui=checked(join(old,'a001-ui-result.json'),p.originalUIResultSHA256),root=checked(join(old,'root-result.json'),p.originalRootResultSHA256);checked(join(old,'startup-anchor.json'),p.originalStartupAnchorSHA256);
 assert(tr.closed&&!tr.protocol.poisoned&&tr.protocol.phase==='baseline-sent'&&tr.requests.length===1&&tr.requests[0].completed&&tr.requests[0].tool===null);
 assert.deepEqual(tr.requests[0],p.nativeBaselineTrace);
 assert(root.normalExit.code===0&&root.normalExit.signal===null&&ui.steps[0].passed&&!ui.steps[1].passed);assert(ui.inputs.at(-1).label==='send ordinary-baseline'&&ui.inputs.filter(i=>i.label==='send ordinary-baseline').length===1);
 for(const [name,h] of Object.entries(p.originalScreenshots)){assert.equal(sha(readFileSync(join(old,name))),h);}
 const h=p.exactNativeRollout.knownBusinessHistory;
 assert(p.exactNativeRollout.onlyUserAssistantExamined&&h.length===3&&h[0].kind==='validated-native-environment'&&h[1].kind==='exact-original-user'&&h[2].kind==='exact-original-assistant');
 for(const v of h)assert.equal(sha(v.text),v.sha256);
 assert.equal(h[1].text,JSON.parse(p.originalTurn.input_ref).text);assert.equal(h[2].text,JSON.parse(p.originalReplyItem.payload_ref).text);
 assert.equal(h[2].text,tr.requests[0].fixedPlainText);assert(tr.requests[0].metadataSHA256.includes(h[0].sha256));
 assert.deepEqual(x.rawOriginalScopeTables.agent_turns,[p.originalTurn]);assert.deepEqual(x.rawOriginalScopeTables.agent_bindings,[p.originalBinding]);assert.deepEqual(x.rawOriginalScopeTables.capability_runs,[p.originalRun]);
 return {proof:p,rows:x,c1,oldHistory:[{kind:'user',text:h[1].text},{kind:'assistant',text:h[2].text}],originalEnvironment:h[0].text,oldBaseline:tr.requests[0]};
}
export function verifyOldClosedBeforeReopen(){
 const q=readLockedResumeProof(),p=q.proof;
 assert(!existsSync(join(ROOT,'actual-continuation2')),'New continuation evidence directory already exists; no repeat');
 const db=q.c1.closedDatabase,dbp=db.path;assert.equal(realpathSync(dbp),dbp);const s=statSync(dbp,{bigint:true});
 assert.equal(String(s.dev),db.dev);assert.equal(String(s.ino),db.ino);assert.equal(sha(readFileSync(dbp)),db.sha256);
 const originalRollout=p.exactNativeRollout;assert.equal(realpathSync(originalRollout.path),originalRollout.path);const n=statSync(originalRollout.path,{bigint:true});assert.equal(String(n.dev),originalRollout.dev);assert.equal(String(n.ino),originalRollout.inode);assert.equal(sha(readFileSync(originalRollout.path)),originalRollout.sha256);
 const l=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:3425','-sTCP:LISTEN'],{encoding:'utf8',timeout:4000});assert(l.status===1&&!l.error&&!l.stderr.trim()&&!l.stdout.trim());
 const dbFiles=[dbp,join(ROOT,'userData/.database-access.sqlite'),join(ROOT,'userData/.business-host-owner.sqlite')];for(const f of dbFiles)for(const ext of ['-wal','-shm','-journal'])assert(!existsSync(f+ext));
 const holders=spawnSync('/usr/sbin/lsof',['-n','-Fn','--',...dbFiles],{encoding:'utf8',timeout:4000});assert(holders.status===1&&!holders.error&&!holders.stdout.trim()&&!holders.stderr.trim());
 return {root:ROOT,proofSHA:RESUME_PROOF_SHA256,rowsSHA:ORIGINAL_ROWS_SHA256,latestC1ClosedProofSHA:C1_CLOSED_PROOF_SHA256,dbSHA:db.sha256,dbInode:db.ino,rolloutSHA:originalRollout.sha256,originalTurnId:p.originalTurn.turn_id,originalRunId:p.originalRun.run_id,originalBindingId:p.originalBinding.binding_id,originalNativeId:p.originalBinding.native_id,oldActualResponses:1,maximumNewResponses:8,noOldKeyReissue:true};
}
