
it('A073 actual final projected launch rejects absent and earlier generation tickets before fork',async()=>{
 const facts:Record<string,any>={stage:'real production preparation carrier',
   scope:'Production ManagedTaskCapabilities, real private Unix broker and on-disk driver projection, NativeProfileQualificationService and AgentRunService; controlled native carrier and profile probe. No incoming native bridge handshake or provider.'};
 let f:F|undefined;
 try{
  f=await fixture();
  await f.qualify();
  const work=f.draft({title:'A073 original preparation task and per-generation launch gate'});
  const lead=await f.start(work),src=f.source(lead),id=f.runtime.identity(src);
  const original=f.projections.find(p=>p.runId===id.runId)!;
  expect(original.verify).toBe(true);expect(original.planHash).toMatch(/^[0-9a-f]{64}$/);
  expect(existsSync(original.bootstrap!)).toBe(true);
  f.useOriginalProjection(id.runId);
  await finishAndClose(f,work,lead,'Controlled original native terminal with genuine prepared host-only resources');
  expect(original.removed).toBe(true);
  expect(f.store.binding(id.bindingId)).toMatchObject({task_id:lead,native_id:id.nativeSessionId});
  facts.original={identity:id,projection:original};
  const noEffects=noNewEffects(f,lead),controls:any[]=[];
  facts.controls=controls;
  for(const mode of ['absent','old'] as const){
   facts.stage='true final launch failed before fork: '+mode;
   const carrierIndex=f.carriers.length;
   const result=await f.controlledReopen(lead,mode).then(value=>({runId:value?.runId}),e=>({error:String(e.message)}));
   const checked=f.projections.find(p=>p.taskId===lead&&p.mode===mode)!;
   const durable=f.db.prepare('SELECT state,pid,generation,binding_id,ended_at FROM capability_runs WHERE run_id=?').get(checked?.runId);
   controls.push({checked,result,durable,oldCounts:noEffects,newCounts:noNewEffects(f,lead)});
   expect(result).toMatchObject({error:expect.stringContaining('受管原生最终启动参数及真实权限尚未核证')});
   expect(checked).toMatchObject({bindingId:id.bindingId,expectedResume:id.nativeSessionId,verify:false,removed:true});
   expect(checked.planHash).toMatch(/^[0-9a-f]{64}$/);expect(checked.generation).toBeGreaterThan(id.generation);
   expect(durable).toMatchObject({state:'failed',pid:null,binding_id:id.bindingId});
   expect(f.carriers.slice(carrierIndex).every(c=>!c.options&&c.turns.length===0)).toBe(true);
   expect(noNewEffects(f,lead)).toEqual(noEffects);
  }
  facts.stage='restored fresh projection on same binding without issuing a new turn';
  const next=await f.controlledReopen(lead,'real');
  const newMark=f.projections.find(p=>p.runId===next?.runId)!;
  expect(next).toMatchObject({taskId:lead,bindingId:id.bindingId});
  expect(f.runs.active(next!.runId)?.turnId).toBeNull();
  expect(newMark).toMatchObject({verify:true,bindingId:id.bindingId,expectedResume:id.nativeSessionId});
  expect(newMark.generation).toBeGreaterThan(controls[1].checked.generation);
  expect(newMark.planHash).toMatch(/^[0-9a-f]{64}$/);
  expect(newMark.bootstrap).not.toBe(original.bootstrap);expect(existsSync(newMark.bootstrap!)).toBe(true);
  expect(f.store.binding(id.bindingId)?.native_id).toBe(id.nativeSessionId);
  expect(noNewEffects(f,lead)).toEqual(noEffects);
  const actualRun=f.db.prepare('SELECT state,pid,generation FROM capability_runs WHERE run_id=?').get(newMark.runId);
  await f.runs.close(newMark.runId);
  expect(newMark.removed).toBe(true);
  const closed=f.db.prepare('SELECT state,revocation_state,ended_at FROM capability_runs WHERE run_id=?').get(newMark.runId);
  expect(closed).toMatchObject({state:'stopped',revocation_state:'revoked'});
  facts.restored={projection:newMark,actualRun,closed,counts:noNewEffects(f,lead)};
  facts.stage='finished actual guard';
 }catch(e){facts.error=e instanceof Error?e.stack:String(e);throw e;}
 finally{facts.projections=f?.projections??[];writeFileSync(a073Evidence,JSON.stringify(facts,null,2)+'\n',{mode:0o600});}
},60000);
