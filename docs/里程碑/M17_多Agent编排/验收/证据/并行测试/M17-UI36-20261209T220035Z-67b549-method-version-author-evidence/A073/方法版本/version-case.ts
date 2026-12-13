it('A073 retained approved version remains usable; the replacement package requires its own approved refs and read receipts',async()=>{
 const f=fixture(),out=process.env.WILLYOU_A073_VERSION_OUT!;
 const facts:Record<string,unknown>={hostPid:process.pid,scope:'Production install, accepted plans, SQLite, M14 and HostTools; alternate distribution inert fixture; no live provider'};
 const names=['SKILL.md','CHECKS.md'];
 const rejections=async(taskId:string,tool:string,args:Record<string,unknown>)=>{
  try{await f.call(taskId,tool,args);return null;}catch(e){return (e as Error).message;}
 };
 const preAuthorize=async(title:string,selected:typeof f.selection)=>{
  const d=f.draft({title}),lead=await f.start(d),w=f.confirm(d);
  const plan=await f.submit(w,lead,f.doc(w,[f.task(w,f.author,{methods:selected})]));
  expect(plan.state,JSON.stringify(plan.diagnostics)).toBe('validated');
  expect(plan.document?.entries[0]).toMatchObject({methods:selected});
  const accepted=await f.accepted(w,lead,plan);
  expect(accepted.prepared.checks.find(check=>check.key==='required-methods')?.state).toBe('verified');
  await f.actualStarted(lead);
  const child=await childFor(f,lead,accepted.runId);
  return {w,lead,plan,accepted,child};
 };
 const ref=(id:string,pkg:string,file:string)=>`method:${id}:${pkg}:${file}`;
 const nonce=()=>randomUUID();
 const artifact=(attemptId:string,key:string)=>({attemptId,clientRequestId:key,outputKey:'out',
   sections:{goal:'Freeze method evidence explicitly.',result:'Count: 17',evidence:'Benign private document',limits:'Controlled local execution fixture'},gitCandidate:null});
 const stop=async(group:Awaited<ReturnType<typeof preAuthorize>>)=>{
   const {w,lead, child}=group;
   await f.finish(child.childId,'Controlled test completed current approved document.');
   await waitSettled(f,w,child.a.id,'completed');
   const active=f.runs.runForTask(child.childId);
   if(active)await f.runs.close(active.runId);
   await wait(()=>expect(f.runs.runForTask(child.childId)).toBeUndefined());
   const notice=f.db.prepare("SELECT turn_id FROM agent_turns WHERE task_id=? AND source_kind='notification' ORDER BY rowid DESC LIMIT 1").pluck().get(lead);
   expect(notice).toBeTruthy();
   if(f.runs.runForTask(lead)?.turnId&&f.source(lead).turnId!==notice){
     const principal=await f.finish(lead,'Controlled lead completed its principal turn.');
     await wait(()=>expect(f.admission(w,lead,principal.turnId)?.state).toBe('released'));
   }
   f.tasks.kick(lead);
   await wait(()=>expect(f.runs.runForTask(lead)?.turnId).toBe(notice));
   await finishAndClose(f,w,lead,'Controlled lead received and completed the actual original notification.');
   expect(f.admission(w,lead,notice as string)?.state).toBe('released');
 };
 try{
  await f.qualify();
  const original=f.knownMethods[0];
  expect(original.key).toBe('code-review');
  const oldPkg=f.methods.read(original.id,original.packageDigest,false);
  const oldFiles=oldPkg.files.map(file=>({name:file.name,bytes:file.bytes.length,sha256:file.sha256}));
  const oldGroup=await preAuthorize('A073 frozen current source before fixture update',[f.selection[0]]);
  const oldChild=oldGroup.child.childId;
  const oldId=f.runtime.identity(f.source(oldChild));
  const oldContext=await f.call(oldChild,'wy_work_context');
  const oldReads=await collectOriginalInputs(f,oldChild,oldContext);
  const oldRefs=names.map(file=>ref(original.id,oldPkg.packageDigest,file));
  const oldRead=oldReads.find(r=>r.ref===oldRefs[0])!;
  expect(oldReads.filter(r=>oldRefs.includes(r.ref))).toHaveLength(2);
  expect(oldContext.inputs.filter((r:{ref:string})=>r.ref.startsWith('method:')&&r.required!==false)).toHaveLength(2);

  const update=f.publishControlledCatalogUpgrade();
  expect(update).toHaveLength(27);
  expect(update.every(entry=>entry.available)).toBe(true);
  const next=f.methods.status(original.id)!;
  expect(next.available).toBe(true);expect(next.version).toBe('1.1.0');expect(next.packageDigest).not.toBe(oldPkg.packageDigest);
  const newPkg=f.methods.read(original.id,next.packageDigest,false);
  const newFiles=newPkg.files.map(file=>({name:file.name,bytes:file.bytes.length,sha256:file.sha256}));
  expect(newPkg.id).toBe(oldPkg.id);
  expect(newFiles.find(n=>n.name==='SKILL.md')).toEqual(oldFiles.find(n=>n.name==='SKILL.md'));
  expect(newFiles.find(n=>n.name==='CHECKS.md')?.sha256).not.toBe(oldFiles.find(n=>n.name==='CHECKS.md')?.sha256);
  expect(f.methods.read(original.id,oldPkg.packageDigest,true).files.map(file=>({name:file.name,bytes:file.bytes.length,sha256:file.sha256}))).toEqual(oldFiles);
  expect(()=>f.methods.read(original.id,oldPkg.packageDigest,false)).toThrow('当前 Registry 完整包版本不符');
  const registry=f.db.prepare('SELECT source_scope,version,source_path FROM capability_registry WHERE id=?').get(original.id);
  expect(registry).toMatchObject({source_scope:'bot-method',version:next.version,source_path:join(newPkg.root,'SKILL.md')});
  const newRefs=names.map(file=>ref(original.id,newPkg.packageDigest,file));

  const retained=await f.call(oldChild,'wy_work_context');
  expect(f.runtime.identity(f.source(oldChild))).toEqual(oldId);
  expect(retained.inputs.filter((r:{ref:string;required?:boolean})=>r.required!==false&&r.ref.startsWith('method:')).map((r:{ref:string})=>r.ref).sort()).toEqual([...oldRefs].sort());
  const versionMismatchOldTask=await rejections(oldChild,'wy_work_input',{ref:newRefs[0],offset:0});
  expect(versionMismatchOldTask).toBe('该资料不属于当前合同获准输入');
  const sameBindingOldReuse=await f.call(oldChild,'wy_work_reuse_input',{ref:oldRefs[0],previousReceiptId:oldRead.receiptId,digest:oldRead.digest});
  expect(sameBindingOldReuse).toMatchObject({ref:oldRefs[0],digest:oldRead.digest,priorActualReadReceiptId:oldRead.receiptId,mode:'verified-same-binding-reuse',deliveredBytes:0});
  const oldAfter=await collectOriginalInputs(f,oldChild,retained,oldRefs[0]);
  expect(oldAfter.find(r=>r.ref===oldRefs[1])?.digest).toBe(oldFiles.find(x=>x.name==='CHECKS.md')?.sha256);
  const oldOut=await f.call(oldChild,'wy_work_submit_artifact',artifact(oldGroup.child.a.id,nonce()));
  const oldVersion=oldOut.artifact?.ref??oldOut.ref;
  expect(oldVersion).toMatchObject({ordinal:1});
  facts.old={workId:oldGroup.w.id,planId:oldGroup.plan.id,planDigest:oldGroup.plan.digest,identity:oldId,packageDigest:oldPkg.packageDigest,
    version:oldPkg.version,originalFiles:oldFiles,originalFullReads:oldReads.filter(r=>oldRefs.includes(r.ref)),retainedRefs:oldRefs,
    afterPublicationOldReuse:sameBindingOldReuse,versionMismatchOldTask,originalArtifact:oldVersion};
  await stop(oldGroup);

  const newGroup=await preAuthorize('A073 separately approved alternate digest',[{...f.selection[0],packageDigest:newPkg.packageDigest}]);
  const newChild=newGroup.child.childId,newId=f.runtime.identity(f.source(newChild));
  const newContext=await f.call(newChild,'wy_work_context');
  expect(newId.bindingId).not.toBe(oldId.bindingId);
  expect(newContext.inputs.filter((r:{ref:string;required?:boolean})=>r.required!==false&&r.ref.startsWith('method:')).map((r:{ref:string})=>r.ref).sort()).toEqual([...newRefs].sort());
  expect(newContext.inputs.find((r:{ref:string})=>r.ref===newRefs[0])?.digest).toBe(oldRead.digest);
  const artifactRequest=artifact(newGroup.child.a.id,nonce());
  const noEffectsBefore=noNewEffects(f,newChild);
  const newRejects={
   readOldRef:await rejections(newChild,'wy_work_input',{ref:oldRefs[0],offset:0}),
   reuseOldRef:await rejections(newChild,'wy_work_reuse_input',{ref:oldRefs[0],previousReceiptId:oldRead.receiptId,digest:oldRead.digest}),
   reuseOldReceiptForSameByteNewRef:await rejections(newChild,'wy_work_reuse_input',{ref:newRefs[0],previousReceiptId:oldRead.receiptId,digest:oldRead.digest}),
  };
  expect(newRejects).toEqual({readOldRef:'该资料不属于当前合同获准输入',reuseOldRef:'当前资料不允许同绑定复用，须读取准确全文',
    reuseOldReceiptForSameByteNewRef:'缺同一实际绑定的有效原全文读取回执'});
  const partial=await collectOriginalInputs(f,newChild,newContext,newRefs[0]);
  expect(partial.some(r=>r.ref===newRefs[1]&&r.digest===newFiles.find(v=>v.name==='CHECKS.md')?.sha256)).toBe(true);
  const deliveryOnly=await rejections(newChild,'wy_work_submit_artifact',artifactRequest);
  expect(deliveryOnly).toContain(newRefs[0]);
  expect(noNewEffects(f,newChild)).toEqual(noEffectsBefore);
  const full=await f.call(newChild,'wy_work_input',{ref:newRefs[0],offset:0});
  expect(full).toMatchObject({nextOffset:null,digest:oldRead.digest,mode:'full-read'});
  expect(full.receiptId).not.toBe(oldRead.receiptId);
  expect(Buffer.from(full.base64,'base64')).toEqual(newPkg.files.find(r=>r.name==='SKILL.md')!.bytes);
  const freshContext=await f.call(newChild,'wy_work_context');
  const wrongAfterFresh=await rejections(newChild,'wy_work_reuse_input',{ref:newRefs[0],previousReceiptId:oldRead.receiptId,digest:oldRead.digest});
  expect(wrongAfterFresh).toBe('缺同一实际绑定的有效原全文读取回执');
  const rightAfterFresh=await f.call(newChild,'wy_work_reuse_input',{ref:newRefs[0],previousReceiptId:full.receiptId,digest:full.digest});
  expect(rightAfterFresh).toMatchObject({priorActualReadReceiptId:full.receiptId,ref:newRefs[0],mode:'verified-same-binding-reuse',deliveredBytes:0});
  await collectOriginalInputs(f,newChild,freshContext,newRefs[0]);
  const artifactResult=await f.call(newChild,'wy_work_submit_artifact',artifactRequest);
  const newVersion=artifactResult.artifact?.ref??artifactResult.ref;
  expect(newVersion).toMatchObject({ordinal:1});
  const after=noNewEffects(f,newChild);
  expect(after.versions).toBe(noEffectsBefore.versions+1);
  expect(after.beforeEffect).toBe(noEffectsBefore.beforeEffect+1);
  expect(f.repo.exact(oldGroup.accepted.runId,oldVersion,true).ref).toEqual(oldVersion);
  facts.next={workId:newGroup.w.id,planId:newGroup.plan.id,planDigest:newGroup.plan.digest,identity:newId,packageDigest:newPkg.packageDigest,
   version:newPkg.version,files:newFiles,approvedRefs:newRefs,registry,newRejects,rejectedPendingOnlyDelivery:deliveryOnly,zeroEffectsBeforeFullRead:noEffectsBefore,
   newFullRead:{ref:newRefs[0],receiptId:full.receiptId,digest:full.digest,bytes:full.totalBytes},wrongAfterFresh,rightAfterFresh,after,artifact:newVersion};
  await stop(newGroup);
  expect(f.db.pragma('quick_check',{simple:true})).toBe('ok');
  expect(f.db.pragma('foreign_key_check')).toEqual([]);
  facts.closed=safeReadAllCounts(f);
  facts.stage='finished';
 }catch(error){facts.error=String(error);throw error;}
 finally{writeFileSync(out,JSON.stringify(facts,null,2)+'\n',{mode:0o600});}
},50000);
