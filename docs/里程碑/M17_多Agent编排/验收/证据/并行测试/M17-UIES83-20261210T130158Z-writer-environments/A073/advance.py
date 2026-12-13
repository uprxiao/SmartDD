from pathlib import Path
p=Path(__file__).parent
path=p/'derive.py'
script=path.read_text().replace(
    "b'\\nIndependent local version regression marker.\\n'",
    "('\\nSynthetic A073 replacement attachment.\\n'+('分段资料 🚩 · keep same bytes and require every page.\\n'*1191)).encode()"
)
path.write_text(script)
path=p/'version-case.ts'
body=path.read_text().replace(
    "A073 retained approved version remains usable; the replacement package requires its own approved refs and read receipts",
    "A073 real host blocks delivery-only and partial required attachment until complete in the newly approved method version and binding"
)
where=body.index('  const partial=await collectOriginalInputs')
to=body.index('  const freshContext=await f.call(newChild',where)
body=body[:where]+'''  const offeredOnly=await rejections(newChild,'wy_work_submit_artifact',artifactRequest);
  expect(offeredOnly).toContain(newRefs[0]);expect(offeredOnly).toContain(newRefs[1]);
  expect(noNewEffects(f,newChild)).toEqual(noEffectsBefore);
  await collectOriginalInputs(f,newChild,newContext,newRefs[1]);
  const full=await f.call(newChild,'wy_work_input',{ref:newRefs[0],offset:0});
  expect(full).toMatchObject({nextOffset:null,digest:oldRead.digest,mode:'full-read'});
  expect(full.receiptId).not.toBe(oldRead.receiptId);
  expect(Buffer.from(full.base64,'base64')).toEqual(newPkg.files.find(r=>r.name==='SKILL.md')!.bytes);
  const approvedAttachment=newPkg.files.find(r=>r.name==='CHECKS.md')!;
  const originalAttachment=oldReads.find(r=>r.ref===oldRefs[1])!;
  const first=await f.call(newChild,'wy_work_input',{ref:newRefs[1],offset:0});
  expect(first).toMatchObject({mode:'partial-read',digest:approvedAttachment.sha256,totalBytes:approvedAttachment.bytes.length});
  expect(first.nextOffset).toBeGreaterThan(0);
  expect(first.nextOffset).toBeLessThan(first.totalBytes);
  expect(first.digest).not.toBe(originalAttachment.digest);
  const skip=await rejections(newChild,'wy_work_input',{ref:newRefs[1],offset:first.nextOffset+1});
  expect(skip).toBe('输入读取不能跳过未读取的内容');
  const partialReuse=await rejections(newChild,'wy_work_reuse_input',
    {ref:newRefs[1],digest:first.digest,previousReceiptId:first.receiptId});
  expect(partialReuse).toBe('缺同一实际绑定的有效原全文读取回执');
  const staleAttachmentReuse=await rejections(newChild,'wy_work_reuse_input',
    {ref:newRefs[1],digest:first.digest,previousReceiptId:originalAttachment.receiptId});
  expect(staleAttachmentReuse).toBe('缺同一实际绑定的有效原全文读取回执');
  const deliveryOnly=await rejections(newChild,'wy_work_submit_artifact',artifactRequest);
  expect(deliveryOnly).toContain(newRefs[1]);expect(deliveryOnly).not.toContain(newRefs[0]);
  expect(noNewEffects(f,newChild)).toEqual(noEffectsBefore);
  const pages=[first];
  let nextOffset:number|null=first.nextOffset;
  while(nextOffset!==null){
    const page=await f.call(newChild,'wy_work_input',{ref:newRefs[1],offset:nextOffset});
    expect(page).toMatchObject({offset:nextOffset,contextReceiptId:first.contextReceiptId,digest:first.digest});
    pages.push(page);nextOffset=page.nextOffset;
  }
  expect(pages.length).toBeGreaterThan(2);
  expect(pages.at(-1)).toMatchObject({mode:'full-read',nextOffset:null});
  const content=Buffer.concat(pages.map(x=>Buffer.from(x.base64,'base64')));
  expect(content).toEqual(approvedAttachment.bytes);
  expect(sha(content)).toBe(approvedAttachment.sha256);
  for(const page of pages){
    expect(Buffer.from(page.text,'utf8')).toEqual(Buffer.from(page.base64,'base64'));
    const raw=f.db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' AND json_extract(payload,'$.receiptId')=?")
      .pluck().get(newChild,page.receiptId);
    expect(JSON.parse(raw)).toMatchObject({contextReceiptId:first.contextReceiptId,bindingId:newId.bindingId,
      turnId:newId.turnId,inputRef:newRefs[1],inputDigest:approvedAttachment.sha256,offset:page.offset,mode:page.mode,complete:page.mode==='full-read'});
  }
''' + body[to:]
body=body.replace(
    "  await collectOriginalInputs(f,newChild,freshContext,newRefs[0]);",
    '''  const currentAttachment=pages.at(-1)!;
  const rightAttachmentAfterFresh=await f.call(newChild,'wy_work_reuse_input',
    {ref:newRefs[1],previousReceiptId:currentAttachment.receiptId,digest:currentAttachment.digest});
  expect(rightAttachmentAfterFresh).toMatchObject({priorActualReadReceiptId:currentAttachment.receiptId,
    ref:newRefs[1],mode:'verified-same-binding-reuse',deliveredBytes:0});
  await collectOriginalInputs(f,newChild,freshContext,newRefs[0]);'''
)
body=body.replace(
    'version:newPkg.version,files:newFiles,approvedRefs:newRefs,registry,newRejects,rejectedPendingOnlyDelivery:deliveryOnly,zeroEffectsBeforeFullRead:noEffectsBefore,',
    '''version:newPkg.version,files:newFiles,approvedRefs:newRefs,registry,newRejects,
   rejectedOfferedOnly:offeredOnly,rejectedAfterOnlyPartialAttachment:deliveryOnly,zeroEffectsBeforeFullRead:noEffectsBefore,
   actualAttachment:{ref:newRefs[1],bytes:content.length,digest:sha(content),skip,partialReuse,staleAttachmentReuse,
    pages:pages.map(({offset,nextOffset,mode,receiptId,contextReceiptId})=>({offset,nextOffset,mode,receiptId,contextReceiptId})),rightAttachmentAfterFresh},'''
)
path.write_text(body)
