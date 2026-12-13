
it('A005 current upstream prepare catalog at the real HostTools entry and independent qualification stdio',async()=>{
 const f=fixture(),root=process.env.A005_SCHEMA_ROOT!;
 try{
  await f.qualify();
  const draft=f.draft({title:'A005 synthetic prepare Tool metadata only'});
  const lead=await f.start(draft),w=f.confirm(draft);
  const src=await f.actualStarted(lead),actor=f.actors.resolve(src);
  expect(actor.phase).toBe('preparation');
  expect(actor.taskId).toBe(lead);expect(actor.workId).toBe(w.id);
  expect(actor.workRunId).toBeNull();expect(actor.nodeKey).toBeNull();
  const signal=new AbortController().signal;
  const data=f.hostTools.list({run:{taskId:actor.taskId,runId:actor.runId},signal} as unknown as RunContext);
  expect(data.length).toBe(managedHostToolNames.length);
  expect(data.length).toBe(28);
  expect(data.map(tool=>tool.name)).toEqual(managedHostToolNames);
  expect(data.find(x=>x.name==='wy_work_submit_plan')?.inputSchema).toMatchObject({type:'object',required:expect.arrayContaining(['workId','clientRequestId','document'])});
  expect(data.find(x=>x.name==='wy_work_context')?.inputSchema).toMatchObject({type:'object',additionalProperties:false});
  const write=(target:string,value:unknown)=>writeFileSync(join(root,target),JSON.stringify(value,null,2)+'\n',{mode:0o600});
  write('prep-production-host-tools.json',{tools:data,rolePhase:actor.phase,workId:actor.workId,workRunId:actor.workRunId,
    taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId});
  // This is the public production bridge adapter shape for comparison until
  // an actual stdio capture is separately recorded.
  const toolShapes=data.map(({contractMajor:_unused,...tool})=>tool);
  write('prep-mcp-expected-tools-list.json',{tools:toolShapes,_meta:{'willyou/unavailable':[]}});
  write('prep-sdk-tool-parameters.json',toolShapes.map(t=>({localToolName:t.name,description:t.description,input_schema:t.inputSchema})));
  const probeWire=[
    {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'isolated schema observer',version:'1'}}},
    {jsonrpc:'2.0',method:'notifications/initialized'},
    {jsonrpc:'2.0',id:2,method:'tools/list',params:{}},
  ];
  const probe=spawnSync(process.execPath,['-e',nativeProbeMcpSource],{env:{HOME:root,ELECTRON_RUN_AS_NODE:'1',WY_NATIVE_PROBE_PORT:'1',WY_NATIVE_PROBE_TOKEN:'synthetic-list-only'},
   input:probeWire.map(p=>JSON.stringify(p)).join('\n')+'\n',encoding:'utf8',timeout:6000});
  expect(probe.status).toBe(0);
  const probeDiagnostics=probe.stderr.split(String.fromCharCode(10)).filter(Boolean);
  expect(probeDiagnostics.filter(line=>!line.includes('electron/shell/common/mac/codesign_util.cc:79')||!line.includes('task_name_for_pid'))).toEqual([]);
  const packets=probe.stdout.trim().split('\n').map(line=>JSON.parse(line));
  expect(packets).toHaveLength(2);expect(packets[0].result.serverInfo.name).toBe('willyou-native-qualification');
  expect(packets[1].result.tools.map((x:any)=>x.name)).toEqual(['wy_work_context','wy_work_input','wy_work_submit_fixture']);
  write('qualification-probe-mcp-wire.json',{requests:probeWire,replies:packets,entry:'nativeProbeMcpSource',electronCodesignDiagnosticLines:probeDiagnostics.length});
  await finishAndClose(f,w,lead,'Schema collection only; no plan or external provider.');
  expect(f.db.prepare('SELECT count(*) FROM bot_work_runs').pluck().get()).toBe(0);
  expect(f.db.prepare('SELECT count(*) FROM bot_plan_revisions').pluck().get()).toBe(0);
  write('host-observation.json',{officialPreparationActor:true,phase:actor.phase,tools:data.length,qualificationTools:packets[1].result.tools.length,
    runnerPid:process.pid,externalRequests:0,noPlansOrWorkRuns:true,
    listingScope:'actual managed preparation Task/Run only; no handoff actions called'});
 }catch(error){writeFileSync(join(root,'capture-failure.json'),JSON.stringify({error:String(error)},null,2));throw error;}
},30000);
