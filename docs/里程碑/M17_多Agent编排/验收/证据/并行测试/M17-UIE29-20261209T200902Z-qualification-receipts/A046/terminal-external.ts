
it('A046 focused terminal old owner cannot mint an actual external business approval or reach egress',async()=>{
 const x=f(),facts:Record<string,any>={scope:'production CapabilityRunRegistry, ApplicationToolService and HostBusinessRequests; isolated synthetic archived Work, inert transport'};
 const unexpected={resolver:0,execute:0,notify:0,revoke:0};
 const effects=()=>Object.fromEntries(['agent_requests','application_invocations','mail_send_intents','capability_runs','bot_work_events','bot_work_runs','bot_artifact_versions']
  .filter(t=>x.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t))
  .map(t=>[t,x.db.prepare('SELECT count(*) FROM '+t).pluck().get()]));
 let requests:HostBusinessRequests|undefined;
 try{
  const schemaOnly=new Database(':memory:');
  let tablesCreated:string[]=[];
  try{
    runBundledMigrations(schemaOnly);
    for(const t of ['tasks','agent_tasks','agent_requests','agent_events','application_invocations','mail_send_intents']){
     if(x.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t))continue;
     const sql=schemaOnly.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").pluck().get(t);
     if(typeof sql!=='string')throw Error('current production schema missing '+t);
     x.db.exec(sql);tablesCreated.push(t);
    }
  }finally{schemaOnly.close();}
  facts.addedEmptyTablesFromCurrentMigrations=tablesCreated;
  const lineage=JSON.parse(readFileSync(join(process.env.A046_FIXTURE!,'task-identity-only.json'),'utf8'));
  x.db.prepare('INSERT INTO tasks(id,project_id,dir_id,cwd,runner,title,created_at,updated_at) VALUES(@id,@project_id,@dir_id,@cwd,@runner,@title,@created_at,@updated_at)').run(lineage.task);
  x.db.prepare("INSERT INTO agent_tasks(task_id,parent_task_id,selection_json,selection_revision,archived_at,created_at,updated_at) VALUES(@task_id,@parent_task_id,'{}',@selection_revision,@archived_at,@created_at,@updated_at)").run(lineage.agent);
  facts.taskIdentityRestoredFromOriginalClosedSyntheticWork=true;
  requests=new HostBusinessRequests({store:x.store,run:()=>undefined,hasOwner:()=>false,notify:()=>{unexpected.notify++;}});
  const prior=x.ipc('botWorks.get',x.trusted,x.scope);
  expect(prior.run.id).toBe(original.oldRunId);expect(prior.run.state).toBe('delivered');
  const delivery=original.deliveryEvents.find((e:any)=>e.kind==='work-delivery-requested');
  const src=delivery.payload_json.source;
  expect(x.store.task(src.taskId)).toMatchObject({id:src.taskId,project_id:x.scope.projectId,archived_at:null});
  const old=x.store.run(src.runId)!;
  expect(old.task_id).toBe(src.taskId);expect(old.state).toBe('stopped');expect(old.ended_at).toBeTruthy();
  const resource=new ResourceStore(x.db,join(x.dir,'capability-local-only'));
  const sessions=new CapabilitySessionRegistry(resource,{assertInitialSelection:()=>{throw Error('no session reserve');},verifyExtraResource:()=>{throw Error('no resource');}});
  const runs=new CapabilityRunRegistry(resource,sessions,{assertCurrent:()=>{throw Error('no owned transport');},
    revoke:()=>{unexpected.revoke++;},processes:{read:pid=>pid===process.pid?{pid,startedAt:'fixture-process-identity'}:null,state:()=> 'unknown'}});
  const tool=new ApplicationToolService(resource,runs,{resolve:()=>{unexpected.resolver++;throw Error('no external adapter may be resolved');}});
  requests.register('mail_send',{validate:async()=>{throw Error('no business validation may start');},
    execute:async()=>{unexpected.execute++;throw Error('no actual egress handler is permitted');}});
  const oldTimeline=x.oldRows(),before=effects(),requestId=randomUUID();
  const call={operation:'smartdd_mail_send_execute_v1',contractMajor:1,connectionId:null,
   arguments:{intentId:randomUUID(),expectedReviewHash:'b'.repeat(64)}};
  const probe=await tool.call(src.runId,requestId,call);
  expect(probe).toMatchObject({status:'error',error:{code:'SCOPE_DENIED',effectState:'not-started',attemptCount:0}});
  const priorOrigin={taskId:src.taskId,runId:src.runId,bindingId:old.binding_id!,generation:old.generation};
  let actualApprovalError='';
  try{requests.create(priorOrigin,{operationId:requestId,kind:'mail_send',title:'Only authorization boundary fixture; no recipients',
    review:{test:true},data:{intent:'synthetic, no delivery'}});}
  catch(e){actualApprovalError=String((e as Error).message);}
  expect(actualApprovalError).toBe('业务请求来源不是当前登记运行');
  const after=effects();
  expect(after).toEqual(before);expect(x.oldRows()).toEqual(oldTimeline);
  expect(unexpected).toEqual({resolver:0,execute:0,notify:0,revoke:0});
  facts.finished=true;facts.work={id:prior.id,originalRun:prior.run.id,state:prior.run.state};
  facts.originalOwner={...priorOrigin,state:old.state,endedAt:old.ended_at};facts.probe=probe;facts.actualApprovalError=actualApprovalError;
  facts.counts={before,after};facts.originalWorkDigest=botCanonicalDigest(oldTimeline);facts.resources=unexpected;
 }catch(error){facts.error=String(error);throw error;}
 finally{await requests?.close();writeFileSync(process.env.A046_OUT!+'.external.json',JSON.stringify(facts,null,2)+'\n');x.dispose();}
});
