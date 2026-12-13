import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyze} from './verify.mjs';
const folders=['last-actual-work-checkpoint','same-work-accepted','first-original-before-v2'];
const inputs=folders.map(name=>JSON.parse(readFileSync(new URL('./captured/'+name+'.json',import.meta.url))));
const safe=analyze(...inputs);
assert.equal(safe.a026.exactCurrentProposals.length,2);
assert(safe.a026.exactCurrentProposals.every(p=>p.nativeProposalReceipt&&p.linked===null));
assert(safe.a026.dispatches.some(r=>r.issuer==='host-automatic-independent-review'&&!r.effectReceiptId));
assert(safe.a026.dispatches.some(r=>r.issuer==='original-lead-native-turn'&&r.effectReceiptId));
assert(safe.a026.results.some(r=>r.hostConsumption&&r.originalLeadFullParts.length));
assert(safe.a026.results.every(r=>!r.confirmedByThisReceipt));
assert(safe.a085.staleEntries.length===1&&safe.a085.v2.priorVersionFullReads.length>0);
assert(safe.a085.actualReviewerPermissionDenialInSnapshot===false);
const bad=[
 a=>a[1].bound.runId='wrong',
 a=>a[1].lead.id='different actor',
 a=>a[0].snapshot.events.find(e=>e.kind==='member-handoff-proposed').payload.intent.target.memberId='wrong role',
 a=>a[0].snapshot.events.push(a[0].snapshot.events.find(e=>e.kind==='member-handoff-proposed')),
 a=>{const segment=a[0].snapshot.events.find(e=>e.kind==='actual-result-consumed');segment.payload.key.resultRevision++;},
 a=>a[0].snapshot.receipts=a[0].snapshot.receipts.filter(r=>r.action!=='propose-handoff'),
 a=>{const files=new Map(a[2]);files.get('A1').digest='stale';},
];
for(const change of bad){const x=structuredClone(inputs);change(x);assert.throws(()=>analyze(...x));}
console.log(JSON.stringify({originalSnapshotReplay:1,identityAndEvidenceNegativeControls:bad.length,readACLProofInvented:false,
 liveFilesOrRuntimeOpened:false,formalCasesAdded:0}));
