  // Fault only the exact private sealed V2 bytes after the current B PASS and all
  // accepted inputs were read by Y. Keep identity and length to hit SHA-256.
  const locatedV2=repo.content.artifactLocation(owner,x2.content);
  const v2Path=join(locatedV2.root,locatedV2.relativePath);
  expect(realpathSync(v2Path)).toBe(v2Path);
  expect(v2Path.startsWith(realpathSync(f.root)+'/')).toBe(true);
  const originalFileIdentity=lstatSync(v2Path,{bigint:true});
  expect(originalFileIdentity.isFile()).toBe(true);
  expect(originalFileIdentity.isSymbolicLink()).toBe(false);
  const wrongBytes=Buffer.from(fileV2);
  expect(wrongBytes.length).toBeGreaterThan(0);
  wrongBytes[wrongBytes.length-1]^=1;
  const wrongDigest=hash(wrongBytes);
  expect(wrongDigest).not.toBe(x2.ref.digest);
  const verifiedHandoff=attempts.readHandoff(f.source(yWriter),y2.id);
  expect(verifiedHandoff.markdown).toContain(x2.ref.digest);
  expect(attempts.row(y2.id)).toMatchObject({state:'active',agent_task_id:yWriter.taskId,agent_turn_id:yWriter.turnId});
  const priorV2Receipt=v2Read;
  const faultBoundary=attemptProjection(f);
  const faultReceipts=receipts();
  const verifyNoActivity=()=>{
    expect(attemptProjection(f)).toEqual(faultBoundary);
    expect(receipts()).toEqual(faultReceipts);
    expect(attempts.row(y2.id)).toMatchObject({state:'active',agent_task_id:yWriter.taskId,agent_turn_id:yWriter.turnId});
  };
  try{
    writeFileSync(v2Path,wrongBytes,{flag:'r+'});
    const actual=lstatSync(v2Path,{bigint:true});
    expect([actual.dev,actual.ino,actual.size]).toEqual([originalFileIdentity.dev,originalFileIdentity.ino,originalFileIdentity.size]);
    expect(hash(readFileSync(v2Path))).toBe(wrongDigest);
    expect(()=>repo.exact(f.runId,x2.ref,true)).toThrow('Bot 内容对象摘要不符');
    expect(bytes(x.artifact)).toEqual(originalX);
    expect(bytes(z.artifact)).toEqual(originalZBytes);
    await rejected('same V2 original now has incorrect disk digest: cannot submit after all reads',()=>artifact(v2Ctx,y2.id),/内容对象摘要不符/);
    verifyNoActivity();
    await rejected('same V2 original now has incorrect disk digest: fixed entry rejects',()=>readCurrent(v2Ctx),/内容对象摘要不符/);
    verifyNoActivity();
  }finally{
    writeFileSync(v2Path,fileV2,{flag:'r+'});
  }
  const restoredFile=lstatSync(v2Path,{bigint:true});
  expect([restoredFile.dev,restoredFile.ino,restoredFile.size,restoredFile.mode]).toEqual([originalFileIdentity.dev,originalFileIdentity.ino,originalFileIdentity.size,originalFileIdentity.mode]);
  expect(hash(readFileSync(v2Path))).toBe(x2.ref.digest);
  expect(repo.exact(f.runId,x2.ref,true)).toEqual(x2);
  const resumedV2Entry=await readCurrent(v2Ctx);
  expect(resumedV2Entry.contextReceiptId).not.toBe(v2Entry.contextReceiptId);
  expect(resumedV2Entry.digest).toBe(v2Entry.digest);
  const resumedReads=await readRequired(v2Ctx,resumedV2Entry);
  const currentExactRead=resumedReads.find(r=>r.ref===v2Ref)!;
  expect(currentExactRead).toMatchObject({digest:x2.ref.digest});
  expect(currentExactRead.receiptId).not.toBe(priorV2Receipt.receiptId);
  const currentY=await artifact(v2Ctx,y2.id);
  expect(attempts.row(y2.id).agent_task_id).toBe(yWriter.taskId);
  expect(attempts.row(y2.id).agent_turn_id).toBe(yWriter.turnId);
  const actualY=repo.exact(f.runId,currentY.ref,true);
  expect(actualY.inputs).toMatchObject([{kind:'artifact',source:ref('one'),artifact:x2.ref}]);
  save('physical-current-v2-content-fault.json',{
    caseId:'M17-A085',workId:f.work.id,runId:f.runId,
    originalCheckedX:{target:x.artifact.ref,actualReviewId:confirmedX.id,verdict:confirmedX.verdict},
    revisedCheckedX:{target:x2.ref,actualReviewId:verifiedV2.id,verdict:verifiedV2.verdict},
    oneOriginalPhysicalFile:{device:String(originalFileIdentity.dev),inode:String(originalFileIdentity.ino),bytes:String(originalFileIdentity.size),
      approvedSha256:x2.ref.digest,faultSha256:wrongDigest,restoredSha256:hash(readFileSync(v2Path))},
    actualDownstream:{taskId:yWriter.taskId,runId:yWriter.runId,turnId:yWriter.turnId,bindingId:yWriter.bindingId,attemptId:y2.id},
    originalFullRead:priorV2Receipt.receiptId,restoredFullRead:currentExactRead.receiptId,
    refusals:{effect:transportErrors['same V2 original now has incorrect disk digest: cannot submit after all reads'],
      fixedContext:transportErrors['same V2 original now has incorrect disk digest: fixed entry rejects']},
    duringFault:{durableWorkProjectionUnchanged:true,hostReadAndEffectReceiptsUnchanged:true,oldXandIndependentZExact:true},
    finalCanonicalArtifact:currentY.ref,originalRequestKey:'original-output',
  });
