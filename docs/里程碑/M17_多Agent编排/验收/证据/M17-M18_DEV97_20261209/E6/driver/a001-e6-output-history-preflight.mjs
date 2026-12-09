import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual as same} from 'node:util';
import {parseExactNativeOutputWrapper,verifyExactCompletedOrdinaryHostReceipt} from './a001-native-output-contract.mjs';
const D=dirname(fileURLToPath(import.meta.url)),P=dirname(D),E=join(P,'evidence');
const sha=x=>createHash('sha256').update(x).digest('hex');
const pr=JSON.parse(readFileSync(join(E,'archived-E4-own-output-proof.json')));
assert.equal(pr.archiveSourceSHA256,'ca74464bbcf5f66bd232c7eaa1601919c8f2c35ccb374e016f9ee65fdb420ff6');
const oldPath='/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV95_20261209/E4/driver/a001-protocol.mjs';
const old=readFileSync(oldPath,'utf8');assert.equal(sha(old),'0cfa788e2738d3bc216ebeced1e99560059a23c36d27f0f162a7ba2988b8880a');
const start=old.indexOf('function readToolValue('),end=old.indexOf('const snapshotRequests=',start);assert(start>=0&&end>start);
const actualPriorFunction=old.slice(start,end);const req=(c,m)=>{if(!c)throw Error(m);};const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);const keys=(a,e)=>a&&same(Object.keys(a).sort(),[...e].sort());const uuid=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
const oldRead=new Function('req','plain','same','keys','uuid',actualPriorFunction+'\nreturn readToolValue;')(req,plain,same,keys,uuid);
const got=pr.oldReceipt,raw=got.persistedOwnFunctionCallOutput,checks=[];
const ok=(n,f)=>{f();checks.push({name:n,passed:true});};
ok('archived actual E4 whole retained native output red on exact prior parser',()=>{assert.equal(sha(raw),'1f56110ccf865a872af676ba22d20e6bc30d27b116873a41fd334a5fa71e684f');assert.throws(()=>oldRead(raw),/unverified-tool-output-json/);});
const parsed=parseExactNativeOutputWrapper(raw);
ok('same actual E4 whole retained raw output green on new exact wrapper',()=>{assert.deepEqual(parsed.value,got.nativeValue);assert.equal(parsed.bodySHA256,'670c4c4214fdd7004baaec4a83bd4f4af373a1038ab117effb188f5c070ca884');});
const ready={...pr.oldReady,historicalRuns:[]},issued={callId:got.callId,name:'wy_targets',args:{},originalToolTurnId:pr.oldActualTurn.turn_id,originalToolRunId:pr.oldReady.runId,originalToolBindingId:pr.oldReady.bindingId,originalToolNativeId:pr.oldReady.nativeId,originalToolGeneration:1},ns=got.name.split('/')[0];
const receipt={callId:got.callId,taskId:ready.taskId,runId:ready.runId,bindingId:ready.bindingId,generation:1,originalToolTurnId:pr.oldActualTurn.turn_id,itemId:got.itemId,nativeKey:ready.bindingId+':1:'+got.callId,name:got.name,input:{},status:'completed',terminalState:got.terminalState,nativeMCPMetaEmpty:got.nativeMCPMetaEmpty,contentText:parsed.jsonText,contentTextSHA256:got.nativeContentTextSHA256,structuredContent:got.nativeValue};
const proof=()=>({issued,readiness:ready,receipt,value:parsed.value,wrapper:parsed,namespace:ns});
ok('same actual E4 original completed host item anchors exact wrapper semantics',()=>assert(verifyExactCompletedOrdinaryHostReceipt(proof())));
for(const [n,w] of [['prefix', 'extra '+raw],['suffix',raw+'\nextra'],['trailing newline',raw+'\n'],['multi JSON',raw+'{}'],['duplicate key',raw.replace('{"targets":','{"targets":[],"targets":')],['nonfinite',raw.replace('0.0616','Infinity')],['negative',raw.replace('0.0616','-1')],['NaN',raw.replace('0.0616','NaN')],['exponent',raw.replace('0.0616','6e-2')],['wrong marker',raw.replace('Output:','Result:')],['free body','Wall time: 0.1 seconds\nOutput:\nhello'],['array body','Wall time: 0.1 seconds\nOutput:\n[]'],['whitespace within JSON',raw.replace('{"targets":','{ "targets":')],['too long fractional decimal',raw.replace('0.0616','0.0616000000000000000000')]])ok('reject '+n,()=>assert.throws(()=>parseExactNativeOutputWrapper(w)));
for(const [n,patch] of [['wrong call id',{callId:'call_'+randomUUID()}],['wrong task',{taskId:randomUUID()}],['wrong run',{runId:randomUUID()}],['wrong native key',{nativeKey:'other'}],['wrong original tool turn',{originalToolTurnId:randomUUID()}],['wrong tool name',{name:ns+'/other'}],['failed item',{terminalState:'failed'}],['uncompleted receipt',{status:'in_progress'}],['wrong original args',{input:{other:true}}],['wrong structured target',{structuredContent:{targets:[]}}],['wrong content digest',{contentTextSHA256:'0'.repeat(64)}],['unknown MCP metadata',{nativeMCPMetaEmpty:false}]])ok('reject '+n,()=>assert.throws(()=>verifyExactCompletedOrdinaryHostReceipt({...proof(),receipt:{...receipt,...patch}})));
ok('reject old other task readiness even with same receipt',()=>assert.throws(()=>verifyExactCompletedOrdinaryHostReceipt({...proof(),readiness:{...ready,taskId:randomUUID()}})));
const changed=raw.replace(got.nativeValue.targets[0].profileId,randomUUID());const wrong=parseExactNativeOutputWrapper(changed);ok('strict JSON with wrong target is still rejected by actual receipt',()=>assert.throws(()=>verifyExactCompletedOrdinaryHostReceipt({...proof(),value:wrong.value,wrapper:wrong})));
// E5 actually completed user gen1 / two children; next white notification
// really resumed same native gen2. Use archived durable receipts, not new
// physical I/O. Projection is only a pure as-of replay before E5 rejection.
const E5=JSON.parse(readFileSync(join(E,'archived-E5-generation-proof.json')));assert.equal(E5.archiveSHA256,'e44d563987a93e3d785d0c01c5884435f23f866f7a23daacebf0fa53e7349628');
const pp=E5.oldParentUser,ww=E5.oldWhite.notificationTurn,rr=E5.oldRuns.find(x=>x.task_id===pp.task_id&&x.generation===1),rr2=E5.oldRuns.find(x=>x.task_id===pp.task_id&&x.generation===2),bp=E5.oldBindings.find(x=>x.task_id===pp.task_id);
const observed=E5.actualOldReadyProofs.find(x=>x.runId===rr2.run_id);assert(observed.resumed&&observed.bindingId===bp.binding_id&&observed.nativeId===bp.native_id&&rr.ended_at<rr2.started_at&&pp.status==='completed'&&ww.status==='failed');
const hist={runId:rr.run_id,taskId:pp.task_id,generation:1,bindingId:bp.binding_id,nativeId:bp.native_id,state:'stopped',knownReleased:true,completedTurnIds:[pp.turn_id]};
const newReady={state:'ready',sessionReady:true,taskId:pp.task_id,runId:rr2.run_id,generation:2,bindingId:bp.binding_id,nativeId:bp.native_id,turnId:ww.turn_id,clientInputId:ww.client_input_id,historicalRuns:[hist]};
const previousE5=readFileSync('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV96_20261209/E5/driver/a001-native-output-contract.mjs','utf8');assert.equal(sha(previousE5),'f3239426682ab56ec36c327c01e6443719ed9e672cee7241033403f021ddabcd');
const prevFn=previousE5.slice(previousE5.indexOf('export function verifyExactCompletedOrdinaryHostReceipt')).replace('export function','function');
const oldVerify=new Function('req','same','object','uuid','hash',prevFn+'\nreturn verifyExactCompletedOrdinaryHostReceipt;')(req,same,plain,uuid,sha);
for(const rec of E5.oldToolReceipts){
 const issued={callId:rec.callId,name:rec.name.split('/')[1],args:rec.input,originalToolTurnId:pp.turn_id,originalToolRunId:rr.run_id,originalToolBindingId:bp.binding_id,originalToolNativeId:bp.native_id,originalToolGeneration:1};
 const proof={issued,readiness:newReady,receipt:rec,value:rec.structuredContent,namespace:rec.name.split('/')[0]};
 ok('actual E5 '+issued.name+' original receipt old guard red on real resumed gen2 prefix',()=>assert.throws(()=>oldVerify(proof),/actual-original-parent-session-not-ready/));
 ok('actual E5 '+issued.name+' same exact original gen1 durable ancestor allowed by new current gen2 proof',()=>assert(verifyExactCompletedOrdinaryHostReceipt(proof)));
 ok('missing real gen1 ancestor rejected',()=>assert.throws(()=>verifyExactCompletedOrdinaryHostReceipt({...proof,readiness:{...newReady,historicalRuns:[]}})));
 ok('wrong original current binding or prior native rejected',()=>assert.throws(()=>verifyExactCompletedOrdinaryHostReceipt({...proof,readiness:{...newReady,nativeId:'other'}})));
 ok('wrong original completed ancestor turn rejected',()=>assert.throws(()=>verifyExactCompletedOrdinaryHostReceipt({...proof,readiness:{...newReady,historicalRuns:[{...hist,completedTurnIds:['other']}]}})));
 ok('unreleased historical original ancestor rejected',()=>assert.throws(()=>verifyExactCompletedOrdinaryHostReceipt({...proof,readiness:{...newReady,historicalRuns:[{...hist,knownReleased:false}]}})));
 ok('closed failed old E5 does not qualify as current ready',()=>assert.throws(()=>verifyExactCompletedOrdinaryHostReceipt({...proof,readiness:{...newReady,state:'closed',sessionReady:false}})));
}
const out=join(E,'a001-e6-output-history-red-green.json');assert(!existsSync(out));writeFileSync(out,JSON.stringify({passed:true,checks,actualArchivedOldWholeOutputSHA256:sha(raw),priorExactParserSHA256:sha(actualPriorFunction),newParserSHA256:sha(readFileSync(join(D,'a001-native-output-contract.mjs'))),exactArchivedReceiptSHA256:pr.archiveSourceSHA256,actualArchivedE5GenerationSHA256:E5.archiveSHA256,archivedE5Gen2AsOfReplayOnlyNoNewNative:true,pureOnlyNoAppNoListenerNoOldBusinessAccess:true},null,2)+'\n',{mode:0o600});
console.log('actual E4 red→green pure only',checks.length,sha(readFileSync(out)));
