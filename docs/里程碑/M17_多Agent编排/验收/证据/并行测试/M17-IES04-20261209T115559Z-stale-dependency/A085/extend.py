from pathlib import Path
s=Path("evidence/source-rollover.test.ts").read_text()
s=s.replace("import { AgentStore } from '../agent/agent-store';","""import { AgentStore } from '../agent/agent-store';
import type { RunContext } from '../applications/run-registry';
import { currentContextEntry,describeManagedTransport,type ManagedContextCapability,type ManagedContextController } from '../agent/managed-context';
import { BotContextRuntime,type VerifiedNativeManagedAuthority } from './context-runtime';
import { BotHostTools } from './host-tools';""")
s=s.replace("it('A040/A085 actual V2 publication invalidates the original settled and running dependents and allows a current same-author redo after fresh review',()=>{",
"""it('A085 fixed same-binding host material entry rejects V1 replay and only admits the exact V2 after a new complete read',async()=>{""")
point="  const ref=(nodeKey:string)=>({node:{itemId:nodeKey},outputKey:'out'});"
extension=Path("probe-block.ts").read_text()
assert s.count(point)==1
s=s.replace(point,point+"\n"+extension)
old="  const y=publishComplete('after',f.tester),z=publishComplete('independent',f.tester);"
s=s.replace(old,"""  const y1=f.reserve('after'),yChild=f.childFor(y1.id,f.tester);
  const yCtx=bind(yChild);
  const oldRef=artifactRef(x.artifact.ref);
  const originalEntry=await readCurrent(yCtx);
  expect(originalEntry.inputs).toContainEqual(expect.objectContaining({ref:oldRef,digest:x.artifact.ref.digest}));
  const v1Read=await input(yCtx,oldRef);
  expect(v1Read.mode).toBe('full-read');expect(hash(Buffer.from(v1Read.base64,'base64'))).toBe(x.artifact.ref.digest);
  const repeated=await readCurrent(yCtx);
  const reusedV1=await call(yCtx,'wy_work_reuse_input',{ref:oldRef,digest:x.artifact.ref.digest,previousReceiptId:v1Read.receiptId});
  expect(reusedV1).toMatchObject({mode:'verified-same-binding-reuse',ref:oldRef,deliveredBytes:0,priorActualReadReceiptId:v1Read.receiptId});
  const v1OtherReads=await readRequired(yCtx,repeated,new Set([oldRef]));
  const yArtifact=await artifact(yCtx,y1.id);
  const yEvidence=validate(y1.id,yChild,'pass'),yGate=f.finish(y1.id,yChild);
  const y={attempt:y1,artifact:yArtifact,evidence:yEvidence,gate:yGate,child:yChild};
  const z=publishComplete('independent',f.tester);""")
s=s.replace("  const originalLateInput=attempts.readHandoff(f.source(lateWorker),late.id);","""  const originalLateInput=attempts.readHandoff(f.source(lateWorker),late.id);
  const lateCtx=bind(lateWorker),lateEntry=await readCurrent(lateCtx),lateReads=await readRequired(lateCtx,lateEntry);
  expect(lateReads.map(r=>r.ref)).toContain(artifactRef(y.artifact.ref));""")
s=s.replace("  const oldResultProbe=attemptProjection(f);","""  const oldResultProbe=attemptProjection(f);
  await rejected('prior live stale handoff cannot read current from old actor',()=>readCurrent(lateCtx),/当前|过期|输入/);
  await rejected('fully-read stale old input cannot enter artifact action',()=>artifact(lateCtx,late.id),/当前|过期|输入/);
  expect(attemptProjection(f)).toEqual(oldResultProbe);""")
old="  const currentY=f.publish(y2.id,yWriter);"
new="""  expect(yWriter.bindingId).toBe(y.child.bindingId);
  expect(yWriter.runId).toBe(y.child.runId);
  expect(yWriter.turnId).not.toBe(y.child.turnId);
  const newIdentity=runtime.identity(f.source(yWriter));
  expect(newIdentity.nativeSessionId).toBe(yCtx.identity.nativeSessionId);
  expect(newIdentity.generation).toBe(yCtx.identity.generation);
  const v2Ctx=bind(yWriter);
  const v2Ref=artifactRef(x2.ref),v2Entry=await readCurrent(v2Ctx);
  expect(v2Entry.digest).not.toBe(originalEntry.digest);
  expect(v2Entry.ref).not.toBe(originalEntry.ref);
  expect(v2Entry.inputs).toContainEqual(expect.objectContaining({ref:v2Ref,digest:x2.ref.digest}));
  expect(v2Entry.inputs.map(i=>i.ref)).not.toContain(oldRef);
  const newRole=runtime.staticRole(v2Ctx.identity);
  expect(newRole.entry).toBe(yCtx.role.entry);
  expect(newRole.roleBundleDigest).toBe(yCtx.role.roleBundleDigest);
  const boundary=attemptProjection(f);
  await rejected('fixed entry cannot be redirected through caller arguments',()=>call(v2Ctx,currentContextEntry,{ref:oldRef}),/unrecognized|Unrecognized/i);
  await rejected('old version not readable as current input',()=>input(v2Ctx,oldRef),/不属于当前合同/);
  await rejected('old valid receipt cannot be reused for old ref',()=>call(v2Ctx,'wy_work_reuse_input',{ref:oldRef,digest:x.artifact.ref.digest,previousReceiptId:v1Read.receiptId}),/不允许同绑定复用/);
  await rejected('old receipt cannot be relabeled with exact new version and digest',()=>call(v2Ctx,'wy_work_reuse_input',{ref:v2Ref,digest:x2.ref.digest,previousReceiptId:v1Read.receiptId}),/缺同一实际绑定/);
  await rejected('read endpoint refuses a write-shaped request',()=>call(v2Ctx,'wy_work_input',{ref:v2Ref,offset:0,markdown:'fixture only'}),/unrecognized|Unrecognized/i);
  await rejected('no current full inputs cannot create artifact',()=>artifact(v2Ctx,y2.id),/尚未实际读取/);
  const v2OtherReads=await readRequired(v2Ctx,v2Entry,new Set([v2Ref]));
  await rejected('all other required inputs without exact V2 cannot enter action gate',()=>artifact(v2Ctx,y2.id),/尚未实际读取/);
  expect(attemptProjection(f)).toEqual(boundary);
  const v2Read=await input(v2Ctx,v2Ref);
  expect(v2Read.mode).toBe('full-read');
  const fileV2=bytes(x2);
  expect(Buffer.from(v2Read.base64,'base64')).toEqual(fileV2);
  expect(hash(fileV2)).toBe(x2.ref.digest);
  const currentY=await artifact(v2Ctx,y2.id);
  const oldHistorical=repo.exact(f.runId,x.artifact.ref,false);
  expect(bytes(oldHistorical)).toEqual(originalX);
  expect(hash(originalX)).toBe(x.artifact.ref.digest);
  const confirmedReceipts=receipts();
  const v1Effects=confirmedReceipts.filter(r=>r.source==='before-effect'&&r.taskId===y.child.taskId&&r.turnId===y.child.turnId);
  const v2Effects=confirmedReceipts.filter(r=>r.source==='before-effect'&&r.taskId===yWriter.taskId&&r.turnId===yWriter.turnId);
  expect(v1Effects).toMatchObject([{action:'submit-artifact',contextReceiptId:repeated.contextReceiptId,reusedCount:1}]);
  expect(v2Effects).toMatchObject([{action:'submit-artifact',contextReceiptId:v2Entry.contextReceiptId,reusedCount:0,
    fullReadCount:v2Entry.inputs.filter(i=>i.required!==false).length}]);
  expect(confirmedReceipts.some(r=>r.source==='before-effect'&&r.turnId===lateCtx.identity.turnId)).toBe(false);
  save('fixed-entry-receipts.json',{caseId:'M17-A085',related:'M17-A040',entry:currentContextEntry,
    scope:'actual host tools, artifact, action gate and SQLite receipts. Provider/native active handle, current admission and transport qualifications controlled.',
    workId:f.work.id,workRunId:f.runId,oldIdentity:yCtx.identity,currentIdentity:v2Ctx.identity,lateIdentity:lateCtx.identity,
    oldArtifact:x.artifact.ref,currentArtifact:x2.ref,historicalV1StillExact:true,staticRoleDigest:newRole.roleBundleDigest,
    independentlyConfirmedV1:confirmedX.id,independentlyConfirmedV2:verifiedV2.id,
    oldEntry:{ref:originalEntry.ref,digest:originalEntry.digest,receiptId:originalEntry.contextReceiptId,readId:v1Read.receiptId,reuse:reusedV1,nextCycle:repeated.contextReceiptId,otherReads:v1OtherReads},
    currentEntry:{ref:v2Entry.ref,digest:v2Entry.digest,receiptId:v2Entry.contextReceiptId,readId:v2Read.receiptId,otherReads:v2OtherReads},
    oldLateEntry:{ref:lateEntry.ref,digest:lateEntry.digest,receiptId:lateEntry.contextReceiptId,reads:lateReads},
    refusals:transportErrors,actualHostEffects:[...v1Effects,...v2Effects],originalSQLiteReceipts:confirmedReceipts,
    actualNewDownstreamRef:currentY.ref,physicalArtifactHashes:{historicalV1:hash(originalX),currentV2:hash(fileV2)},historicalAuthorityChanged:false});
"""
assert s.count(old)==1
s=s.replace(old,new)
Path("source/src/main/core/bots/a085-host-fixed-entry.private.test.ts").write_text(s)
