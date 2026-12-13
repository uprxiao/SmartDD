
it('A073 step3 second actual persistent binding denies first original method proof before fresh full reads', async()=>{
 const f=fixture(),facts:Record<string,any>={stage:'actual official methods in two authorized same-Work nodes',
   scope:'Production Work acceptance, SQLite, AgentRunService, methods, context and HostTools. Controlled native qualification, process/transport and physical projection. No supplier or App.'};
 try{
  await f.qualify();
  const draft=f.draft({title:'A073 two genuine stored bindings and the same exact approved methods'});
  const lead=await f.start(draft),w=f.confirm(draft);
  const plan=await f.submit(w,lead,f.doc(w,[
   f.task(w,f.author,{goal:'First independent count with both official methods'}),
   f.task(w,f.author,{id:'two',goal:'Second independent count with the same two methods'}),
  ],{delivery:[{node:{itemId:'one'},outputKey:'out'},{node:{itemId:'two'},outputKey:'out'}]}));
  expect(plan.state,JSON.stringify(plan.diagnostics)).toBe('validated');
  const launch=await f.accepted(w,lead,plan),runId=launch.runId;
  await f.actualStarted(lead);
  const first=await childFor(f,lead,runId,'one'),firstTask=first.childId;
  const oldIdentity=f.runtime.identity(first.source);
  const firstProjection=f.projections.find(p=>p.runId===first.source.runId)!;
  expect(existsSync(firstProjection.bootstrap!)).toBe(true);
  const originalContext=await f.call(firstTask,'wy_work_context');
  const required=(context:any):{ref:string;digest:string}[]=>context.inputs.filter((v:any)=>v.required!==false&&v.ref.startsWith('method:'))
    .map((v:any)=>({ref:v.ref,digest:v.digest})).sort((a:any,b:any)=>a.ref.localeCompare(b.ref));
  const originalFiles=required(originalContext);
  expect(originalFiles).toHaveLength(4);
  const firstFull=(await collectOriginalInputs(f,firstTask,originalContext)).filter(v=>v.ref.startsWith('method:'));
  expect(firstFull).toHaveLength(4);
  const firstOutput=await submittedDocument(f,firstTask,first.a.id,'Count: 17');
  const firstReference=firstOutput.artifact?.ref??firstOutput.ref;
  expect(firstReference).toMatchObject({ordinal:1});
  const firstCheck=await checkedDocument(f,firstTask,first.a.id,'first-binding-verified-check');
  await f.readAll(firstTask);
  const firstEvidence=await f.call(firstTask,'wy_work_register_evidence',{attemptId:first.a.id,operationRef:firstCheck.receipt.operationRef});
  expect(firstEvidence.proof.observations[0].status).toBe('pass');

  await finishAndClose(f,w,firstTask,'First member invocation completed and released its original private bridge');
  await waitSettled(f,w,first.a.id,'completed');
  expect(existsSync(firstProjection.bootstrap!)).toBe(false);
  expect(f.store.binding(oldIdentity.bindingId)?.native_id).toBe(oldIdentity.nativeSessionId);
  let oldContextError='';
  try{f.runtime.context.readCurrent(oldIdentity);}catch(e){oldContextError=String((e as Error).message);}
  expect(oldContextError).not.toBe('');

  facts.stage='real second task has new production persistent binding';
  const second=await childFor(f,lead,runId,'two'),secondTask=second.childId;
  const currentIdentity=f.runtime.identity(second.source);
  expect(secondTask).not.toBe(firstTask);
  expect(currentIdentity.bindingId).not.toBe(oldIdentity.bindingId);
  expect(currentIdentity.nativeSessionId).not.toBe(oldIdentity.nativeSessionId);
  const oldBinding=f.store.binding(oldIdentity.bindingId)!,newBinding=f.store.binding(currentIdentity.bindingId)!;
  expect(oldBinding).toMatchObject({task_id:firstTask,native_id:oldIdentity.nativeSessionId});
  expect(newBinding).toMatchObject({task_id:secondTask,native_id:currentIdentity.nativeSessionId});
  const secondProjection=f.projections.find(p=>p.runId===second.source.runId)!;
  expect(secondProjection.bootstrap).not.toBe(firstProjection.bootstrap);
  expect(existsSync(secondProjection.bootstrap!)).toBe(true);
  const preContext=await f.call(secondTask,'wy_work_input',{ref:originalFiles[0].ref,offset:0}).then(()=>'',(e:any)=>String(e.message));
  expect(preContext).toContain('缺少本轮真实读取');
  const currentContext=await f.call(secondTask,'wy_work_context');
  expect(currentContext.contextReceiptId).not.toBe(originalContext.contextReceiptId);
  expect(required(currentContext)).toEqual(originalFiles);
  expect(metadata(currentContext).methods).toEqual(metadata(originalContext).methods);
  const counts=noNewEffects(f,secondTask);
  const priorErrors=[];
  for(const read of firstFull){
   const message=await f.call(secondTask,'wy_work_reuse_input',{ref:read.ref,digest:read.digest,previousReceiptId:read.receiptId}).then(()=>'',(e:any)=>String(e.message));
   expect(message).toContain('缺同一实际绑定的有效原全文读取回执');priorErrors.push({ref:read.ref,previousReceiptId:read.receiptId,message});
  }
  const secondInput={attemptId:second.a.id,clientRequestId:'same-key-after-proved-current-method-inputs',outputKey:'out',
   sections:{goal:'Consume the same original methods on the newly authorized binding.',result:'Count: 17',evidence:'Current exact private original bytes',limits:'Controlled process and projection'},gitCandidate:null};
  await expect(f.call(secondTask,'wy_work_submit_artifact',secondInput)).rejects.toThrow('尚未实际读取本次必要的输入版本');
  const afterDeny=noNewEffects(f,secondTask);
  expect(afterDeny).toEqual(counts);
  facts.old={identity:oldIdentity,projection:firstProjection,contextId:originalContext.contextReceiptId,version:firstReference,required:originalFiles,read:firstFull,oldContextError};
  facts.denied={preContext,priorErrors,before:counts,after:afterDeny};

  facts.stage='fresh exact read and legitimate business effect';
  const currentFull=(await collectOriginalInputs(f,secondTask,currentContext)).filter(v=>v.ref.startsWith('method:'));
  expect(currentFull).toHaveLength(4);
  for(const observation of currentFull){
   const prior=firstFull.find(v=>v.ref===observation.ref);
   expect(prior).toBeDefined();
   expect(observation).toMatchObject({digest:prior!.digest,bytes:prior!.bytes});
   expect(observation.receiptId).not.toBe(prior!.receiptId);
  }
  const output=await f.call(secondTask,'wy_work_submit_artifact',secondInput),version=output.artifact?.ref??output.ref;
  expect(version).toMatchObject({ordinal:1});expect(version.versionId).not.toBe(firstReference.versionId);
  const saved=noNewEffects(f,secondTask);
  expect(saved).toEqual({...counts,versions:counts.versions+1,beforeEffect:counts.beforeEffect+1});
  expect(f.count('bot_work_runs')).toBe(1);expect(f.count('bot_execution_attempts')).toBe(2);
  expect(f.count('agent_delegations')).toBe(2);
  const newBindingCheck=await checkedDocument(f,secondTask,second.a.id,'second-binding-verified-check');
  await f.readAll(secondTask);
  const registered=await f.call(secondTask,'wy_work_register_evidence',{attemptId:second.a.id,operationRef:newBindingCheck.receipt.operationRef});
  expect(registered.proof.observations[0].status).toBe('pass');
  await finishAndClose(f,w,secondTask,'New persistent binding consumed the original method bytes successfully');
  await waitSettled(f,w,second.a.id,'completed');
  expect(existsSync(secondProjection.bootstrap!)).toBe(false);
  expect(f.quality.nodeGate(runId,'one').status).toBe('PASS');
  expect(f.quality.nodeGate(runId,'two').status).toBe('PASS');
  facts.current={identity:currentIdentity,projection:secondProjection,contextId:currentContext.contextReceiptId,version,
   read:currentFull,saved,sourceProof:f.store.binding(currentIdentity.bindingId)?.native_confirmed_at,check:registered.proof.observations};
  facts.work={id:w.id,runId,planId:plan.id,attempts:[first.a.id,second.a.id],packages:metadata(currentContext).methods};
  facts.stage='finished';
 }catch(error){facts.error=error instanceof Error?error.stack:String(error);throw error;}
 finally{facts.projections=f.projections;writeFileSync(a073Evidence,JSON.stringify(facts,null,2)+'\n',{mode:0o600});}
},60000);
