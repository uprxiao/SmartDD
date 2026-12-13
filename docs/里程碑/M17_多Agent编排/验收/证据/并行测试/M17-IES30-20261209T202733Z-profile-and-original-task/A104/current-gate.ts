
it('A104 step4 current Work gate and exact read counts supersede a retained stale native task summary',async()=>{
 const f=fixture(),facts:Record<string,any>={stage:'same real Work and stale prior native planning summary',
  scope:'Actual host, SQLite, Work quality, M14 agent timeline and durable reads. Controlled native transport/Profile. No model, App or OS effects.'};
 try{
  await f.qualify();
  const draft=f.draft({title:'A104 stale todo and read count conflict with current accepted Work gate'}),
   lead=await f.start(draft),w=f.confirm(draft);
  const plan=await f.submit(w,lead,f.doc(w,[f.task(w)]));
  expect(plan.state,JSON.stringify(plan.diagnostics)).toBe('validated');
  const work=await f.accepted(w,lead,plan);
  const leadSource=await f.actualStarted(lead),leadIdentity=f.runtime.identity(leadSource);
  const child=await childFor(f,lead,work.runId);
  const pending=f.quality.deliveryReadiness(work.runId);
  expect(pending.ready).toBe(false);

  const carrier=f.runs.active(leadSource.runId)!.instance as ControlledClaude;
  const stale='Previous planning summary only: the acceptance gate is still NOT_EXECUTED; reuse count 99.';
  const nativeTurnId=carrier.nativeTurn(),oldId='a104-synthetic-old-todo';
  carrier.events.emit({type:'item.completed',nativeItemId:oldId,nativeTurnId,itemType:'assistant',payload:{content:[
   {type:'text',text:stale},
   {type:'tool_use',id:oldId,name:'TodoWrite',input:{todos:[{content:'Acceptance Gate is still pending (old summary)',activeForm:'Waiting for old unresolved Gate',status:'pending'}]}},
  ]}});
  carrier.events.emit({type:'native',name:'user',payload:{type:'user',message:{content:[{type:'tool_result',tool_use_id:oldId,content:'Retained synthetic planning item'}]}}});
  const stored=()=>f.db.prepare("SELECT item_id,type,revision,payload_ref FROM agent_items WHERE task_id=? AND run_id=? AND turn_id=? AND type IN ('todo_list','assistant_message') ORDER BY ordinal")
   .all(lead,leadSource.runId,leadSource.turnId) as {item_id:string;type:string;revision:number;payload_ref:string}[];
  const prior=stored(),todo=prior.find(x=>x.type==='todo_list'),text=prior.find(x=>x.type==='assistant_message'&&x.payload_ref.includes('reuse count 99'));
  expect(todo).toBeTruthy();expect(text).toBeTruthy();
  expect(JSON.parse(todo!.payload_ref)).toEqual({entries:[{id:'0',subject:'Acceptance Gate is still pending (old summary)',status:'pending'}]});
  expect(JSON.parse(text!.payload_ref).text).toEqual(stale);
  facts.prior={todo,text,qualityStatusBefore:pending.nodes.map(n=>n.status),readyBefore:pending.ready,leadSource,leadIdentity};

  facts.stage='real author actual check turns current Work gate green';
  const childOutput=await submittedDocument(f,child.childId,child.a.id,'Count: 17');
  const childRef=childOutput.artifact?.ref??childOutput.ref;
  expect(childRef).toMatchObject({ordinal:1});
  const check=await checkedDocument(f,child.childId,child.a.id,'real-a104-current-file-check');
  await f.readAll(child.childId);
  const verification=await f.call(child.childId,'wy_work_register_evidence',{attemptId:child.a.id,operationRef:check.receipt.operationRef});
  expect(verification.proof.observations[0].status).toBe('pass');
  await finishAndClose(f,w,child.childId,'The actual exact Count 17 gate result is accepted.');
  await waitSettled(f,w,child.a.id,'completed');
  const readiness=f.quality.deliveryReadiness(work.runId);
  expect(readiness.ready).toBe(true);
  expect(readiness.nodes).toEqual(expect.arrayContaining([expect.objectContaining({nodeKey:'one',status:'PASS'})]));
  expect(f.runtime.identity(f.source(lead))).toEqual(leadIdentity);

  facts.stage='same exact binding and honest physical read counts';
  const baseContext=await f.call(lead,'wy_work_context'),baseReads=await collectOriginalInputs(f,lead,baseContext);
  const next=await f.call(lead,'wy_work_context');
  expect(next.contextReceiptId).not.toBe(baseContext.contextReceiptId);
  const reuseTarget=next.inputs.find((x:any)=>x.required!==false&&!x.fullReadRequired&&x.ref.startsWith('acceptance:'));
  expect(reuseTarget).toBeTruthy();
  const oldRead=baseReads.find(t=>t.ref===reuseTarget.ref)!;
  expect(oldRead).toBeTruthy();
  const reuse=await f.call(lead,'wy_work_reuse_input',{ref:oldRead.ref,digest:oldRead.digest,previousReceiptId:oldRead.receiptId});
  expect(reuse).toMatchObject({mode:'verified-same-binding-reuse',priorActualReadReceiptId:oldRead.receiptId,deliveredBytes:0});
  const writeIntent={clientRequestId:'a104-delivery-counts-conflict',summary:'Actual Count 17, exact host validation and current Gate. The prior planning todo was historical.'};
  const gatesBefore=f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested'").pluck().get(work.runId);
  await expect(f.call(lead,'wy_work_request_delivery',writeIntent)).rejects.toThrow('尚未实际读取本次必要的输入版本');
  expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested'").pluck().get(work.runId)).toBe(gatesBefore);

  const runtimeRef=next.inputs.find((i:any)=>i.ref==='current-runtime-state');
  expect(runtimeRef).toMatchObject({fullReadRequired:true});
  const nowReads=await collectOriginalInputs(f,lead,next,reuseTarget.ref);
  const stateRead=nowReads.find(x=>x.ref===runtimeRef.ref);
  expect(stateRead).toBeTruthy();
  const currentGate=f.quality.nodeGate(work.runId,'one');
  expect(currentGate.status).toBe('PASS');
  const answer=await f.call(lead,'wy_work_request_delivery',writeIntent);
  expect(answer).toMatchObject({state:'awaiting-original-drain'});
  expect(stored().filter(x=>x.item_id===todo!.item_id||x.item_id===text!.item_id)).toEqual([text,todo].sort((a,b)=>prior.indexOf(a!)-prior.indexOf(b!)));
  const lastEffect=f.db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' AND json_extract(payload,'$.source')='before-effect' AND json_extract(payload,'$.action')='request-delivery' ORDER BY seq DESC LIMIT 1").pluck().get(lead) as string;
  const effect=JSON.parse(lastEffect);
  expect(effect).toMatchObject({source:'before-effect',action:'request-delivery',contextReceiptId:next.contextReceiptId,fullReadCount:nowReads.length,reusedCount:1});
  expect(effect.fullReadCount+effect.reusedCount).toBe(next.inputs.filter((x:any)=>x.required!==false).length);
  expect(effect.reusedCount).not.toBe(99);
  const event=f.db.prepare("SELECT id,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested' AND causation_id=?").get(work.runId,writeIntent.clientRequestId) as {id:string,payload_json:string};
  expect(event.id).toBe(answer.receiptId);
  expect(JSON.parse(event.payload_json)).toMatchObject({summary:writeIntent.summary,factsDigest:expect.stringMatching(/^[0-9a-f]{64}$/)});
  facts.current={readiness:{ready:readiness.ready,states:readiness.nodes.map(n=>({node:n.nodeKey,status:n.status,validation:n.validation}))},
   artifact:childRef,verification:verification.proof.observations,originalFullReads:baseReads,currentReads:nowReads,currentRuntimeStateReceipt:stateRead,
   reusedReceipt:reuse,newEffect:effect,deliveryReceipt:answer,deliveryEvent:JSON.parse(event.payload_json),oldTodoUnchanged:true,missingReadBlockNoDelivery:true};
  const origLead=await f.finish(lead,'The original current production gate, not the stale todo, governs delivery.');
  await wait(()=>expect(f.admission(w,lead,origLead.turnId)?.state).toBe('released'));
  await wait(()=>expect(f.plans.hostRun(work.runId).run.state).toBe('delivered'));
  facts.final={runState:f.plans.hostRun(work.runId).run.state,workId:w.id,workRunId:work.runId};
  facts.stage='finished';
 }catch(error){facts.error=error instanceof Error?error.stack:String(error);throw error;}
 finally{writeFileSync(a073Evidence,JSON.stringify(facts,null,2)+'\n',{mode:0o600});}
},60000);
