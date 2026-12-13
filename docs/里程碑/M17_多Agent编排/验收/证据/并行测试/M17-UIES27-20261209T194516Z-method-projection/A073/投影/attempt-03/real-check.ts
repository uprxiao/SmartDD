
it('A073 real private projection forbids missing and prior generation before fork, then opens same task with current sealed methods',async()=>{
 const facts:Record<string,any>={stage:'production broker startup',scope:'actual agent service, real local application broker, final verified projection, SQLite, and official method files; synthetic Claude binding/profile response only'};
 let f:F|undefined;
 try{
  f=await fixture();
  const fixtureHost=f;
  await f.qualify();
  const draft=f.draft({title:'A073 same authorized task with real per-generation projection'});
  const lead=await f.start(draft),w=f.confirm(draft);
  const t=f.task(w,f.author,{failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'}});
  const planned=await f.submit(w,lead,f.doc(w,[t]));
  expect(planned.state,JSON.stringify(planned.diagnostics)).toBe('validated');
  const work=await f.accepted(w,lead,planned);
  await f.actualStarted(lead);
  const first=await childFor(f,lead,work.runId),child=first.childId;
  const identity=f.runtime.identity(first.source),projection=f.projections.find(p=>p.runId===first.source.runId)!;
  expect(projection.verify).toBe(true);expect(projection.planHash).toMatch(/^[0-9a-f]{64}$/);
  const c=await f.call(child,'wy_work_context');
  const oldReads=(await collectOriginalInputs(f,child,c)).filter(k=>k.ref.startsWith('method:'));
  expect(oldReads).toHaveLength(4);
  const bad=await submittedDocument(f,child,first.a.id,'Count: 12'),badRef=bad.artifact?.ref??bad.ref;
  expect(badRef).toMatchObject({ordinal:1});
  const firstCheck=await checkedDocument(f,child,first.a.id,'old-exact-failure');
  await f.readAll(child);
  const fail=await f.call(child,'wy_work_register_evidence',{attemptId:first.a.id,operationRef:firstCheck.receipt.operationRef});
  expect(fail.proof.observations[0].status).toBe('fail');
  f.useOriginalProjection(first.source.runId);
  await finishAndClose(f,w,child,'This controlled carrier produced an exact business FAIL');
  const previous=await waitSettled(f,w,first.a.id,'completed');
  expect(f.quality.nodeGate(work.runId,'one').status).toBe('FAIL');
  expect(projection.removed).toBe(true);

  facts.original={identity,projection,artifact:badRef,originalMethodReads:oldReads,workId:w.id,runId:work.runId,attempt:previous.id};
  facts.stage='real final launch gate rejects absent and earlier ticket';
  const noEffects=noNewEffects(f,child),controls=[];
  facts.controls=controls;
  for(const mode of ['absent','old'] as const){
   const carrierIndex=f.carriers.length;
   const result=await f.controlledReopen(child,mode).then(value=>({value}),e=>({error:String(e.message)}));
   const checked=f.projections.find(p=>p.taskId===child&&p.mode===mode)!;
   controls.push({checked,result,zeroNewBusinessEffects:noNewEffects(f,child)});
   expect(result).toMatchObject({error:expect.stringContaining('受管原生最终启动参数及真实权限尚未核证')});
   expect(checked).toMatchObject({bindingId:identity.bindingId,expectedResume:identity.nativeSessionId,verify:false,removed:true});
   expect(checked.planHash).toMatch(/^[0-9a-f]{64}$/);expect(checked.generation).toBeGreaterThan(identity.generation);
   expect(f.carriers.slice(carrierIndex).every(carrier=>!carrier.options&&carrier.turns.length===0)).toBe(true);
   expect(noNewEffects(f,child)).toEqual(noEffects);
  }

  facts.stage='same authorized task resumes with fresh genuine projection';
  const node=f.plans.hostNode(work.runId,'one').node;
  await f.readAll(lead);
  const reserved=await f.call(lead,'wy_work_prepare_reattempt',{workRunId:work.runId,node:node.contract.ref,contractDigest:node.row.contract_digest,
   previousId:previous.id,reason:'business-rework',instruction:'Use the same approved methods and correct the count.'});
  await f.readAll(lead);const dispatched=await f.call(lead,'wy_work_dispatch',{attemptId:reserved.id});expect(dispatched.childTaskId).toBe(child);
  const src=await f.actualStarted(child),resumed=f.runtime.identity(src),fresh=f.projections.find(p=>p.runId===src.runId)!;
  expect(resumed).toMatchObject({taskId:identity.taskId,bindingId:identity.bindingId,nativeSessionId:identity.nativeSessionId});
  expect(resumed.generation).toBeGreaterThan(identity.generation);
  expect(fresh).toMatchObject({mode:'real',verify:true,expectedResume:identity.nativeSessionId});
  expect(fresh.planHash).toMatch(/^[0-9a-f]{64}$/);
  const current=await f.call(child,'wy_work_context');
  const freshReads=(await collectOriginalInputs(f,child,current)).filter(k=>k.ref.startsWith('method:'));
  expect(freshReads).toHaveLength(4);
  for(const read of freshReads){
    const old=oldReads.find(x=>x.ref===read.ref)!;expect(old.digest).toBe(read.digest);expect(old.receiptId).not.toBe(read.receiptId);
  }
  const v2=await submittedDocument(f,child,reserved.id,'Count: 17'),v2Ref=v2.artifact?.ref??v2.ref;
  expect(v2Ref).toMatchObject({ordinal:2});
  const positive=await checkedDocument(f,child,reserved.id,'new-exact-pass');
  await f.readAll(child);const verified=await f.call(child,'wy_work_register_evidence',{attemptId:reserved.id,operationRef:positive.receipt.operationRef});
  expect(verified.proof.observations[0].status).toBe('pass');
  await finishAndClose(f,w,child,'Exact original method readers restored and verified the corrected document');
  await waitSettled(f,w,reserved.id,'completed');expect(fresh.removed).toBe(true);
  expect(fixtureHost.quality.nodeGate(work.runId,'one').status).toBe('PASS');
  facts.restored={identity:resumed,projection:fresh,freshReads,artifact:v2Ref,verified:verified.proof.observations};
  facts.stage='finished';
 }catch(e){facts.error=e instanceof Error?e.stack:String(e);throw e;}
 finally{facts.projections=f?.projections??[];writeFileSync(a073Evidence,JSON.stringify(facts,null,2)+'\n',{mode:0o600});}
},60000);
