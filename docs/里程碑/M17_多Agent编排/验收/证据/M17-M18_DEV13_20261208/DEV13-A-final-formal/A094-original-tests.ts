it.each([['native-persistent',true],['native-persistent',false],['controlled-reload',true],['controlled-reload',false]] as const)('M17-A094 independent fourth registered runtime + current MD %s notice=%s',async(continuity,verified)=>{
  const f=setup(),{DRIVERS}=await import('./registry'),{ManagedContextController}=await import('./managed-context'),{readFileSync,writeFileSync}=await import('node:fs');
  type Identity=import('./managed-context').ManagedContextIdentity;
  type Capabilities=Record<import('./capabilities').CapabilityName,import('./capabilities').CapabilityResult>;
  const id='formal-independent-fourth' as unknown as DriverId;
  const root=mkdtempSync(join(tmpdir(),'wy-fourth-formal-'));
  const executablePath=join(root,'inert-fixture-adapter-marker');writeFileSync(executablePath,'independent scripted adapter; not executed');
  const executable={path:executablePath,version:'1.0.0'},exeDigest=sha256(readFileSync(executablePath));
  const spec=compileManagedContext({soul:'frozen fixture role',scope:'current work only',sop:'use fixed entry',common:'actual authority only'});
  const cap:ManagedContextCapability={proofId:'fourth-declaration-fixture',proofDigest:sha256('synthetic independent proof'),driverId:id,executableDigest:exeDigest,version:executable.version,
    configurationDigest:sha256('fixed configuration'),channel:'verified-native-channel',continuity,staticProof:sha256('static'),manualCompressionProof:sha256('fixture manual'),automaticCompressionProof:sha256('fixture auto'),currentReadProof:sha256('current'),effectBoundaryProof:sha256('gate'),frozenRestoreProof:sha256('fixture restore'),notification:verified?{kind:'verified',evidence:sha256('fixture notice')}:{kind:'none'}};
  const independent=(available:boolean):Capabilities=>({basic:available?{state:'enabled'}:{state:'disabled',reason:'probe-unavailable'},resume:available?{state:'enabled'}:{state:'disabled',reason:'probe-unavailable'},mcp:{state:'enabled'},skills:{state:'disabled',reason:'not-declared'},nativeSubagents:{state:'disabled',reason:'not-declared'},steer:{state:'disabled',reason:'not-declared'},approvalsReviewer:{state:'disabled',reason:'not-declared'},goal:{state:'disabled',reason:'not-declared'},plan:{state:'disabled',reason:'not-declared'}});
  class ScriptedFourth extends ScriptedInstance{
    commandCalls:string[]=[];spontaneousCompactions=0;
    constructor(){super(id);}
    override async open(o:DriverOpenOptions){const opened=await super.open(o);return {...opened,...(o.managedContext?{managedContextTransport:describeManagedTransport(o.managedContext,'verified-native-channel','request-accepted')}: {})};}
    async command(name:'compact'|'review'){this.commandCalls.push(name);}
    compactFromFixture(){this.spontaneousCompactions++;if(verified)this.emit({type:'native',name:'fixture.independent-compact',payload:{receipt:'notice-'+this.spontaneousCompactions}});}
  }
  const instances:ScriptedFourth[]=[];let probes=0;
  const adapter:AgentDriver={id,command:'fixture-only',permissions:{supportedTiers:['ask']},capabilities:actual=>{probes++;return independent(actual.path===executablePath&&actual.version===executable.version&&sha256(readFileSync(actual.path))===exeDigest);},create(){const inst=new ScriptedFourth();instances.push(inst);return inst;}};
  const registry=new Map(DRIVERS);registry.set(id,adapter);expect(registry.get(id)).toBe(adapter);
  const host={instanceId:'independent-fixture-host',pid:process.pid,startedAt:null},processes:ProcessIdentityReader={read:pid=>({pid,startedAt:'synthetic-fixture-birth'}),state:()=> 'running'};
  const service=new AgentRunService({store:f.store,drivers:registry,processes,host});
  const taskId=f.store.createTask({projectId:'p1',dirId:null,cwd:root,title:'Fourth registered structural Work',selection:{driverId:id,profileId:'fixture-profile',tier:'ask'}});
  const input={...f.base,taskId,driverId:id,profileId:'fixture-profile',executable,cwd:root,stateRoot:join(root,'fixture-state'),model:'fixed-fixture-model',compatibility:{frozen:true},managedContext:{spec,capability:cap}};
  const undeclaredRegistry=new Map(DRIVERS);undeclaredRegistry.set(id,{id,command:'undeclared-fixture',create:adapter.create});
  const undeclared=new AgentRunService({store:f.store,drivers:undeclaredRegistry,processes,host});
  let unsubscribe:undefined|(()=>void);
  try{
    await expect(undeclared.open(input)).rejects.toThrow('权限档位');expect(instances).toHaveLength(0);
    await expect(service.open({...input,tier:'full'})).rejects.toThrow('权限档位');expect(instances).toHaveLength(0);
    const noCoreRegistry=new Map(registry);noCoreRegistry.set(id,{...adapter,capabilities:()=>independent(false)});
    const noCore=new AgentRunService({store:f.store,drivers:noCoreRegistry,processes,host});await expect(noCore.open(input)).rejects.toThrow('核心协议');expect(instances).toHaveLength(0);
    const r=await service.open(input);expect(r.driverId).toBe(id);expect(instances).toHaveLength(1);expect(probes).toBe(1);
    expect(service.active(r.runId)?.managedContext?.transport).toMatchObject({roleBundleDigest:spec.roleBundleDigest,channel:'verified-native-channel',payloadDigest:spec.payloadDigest});
    expect(instances[0].opened?.managedContext).toEqual(spec);
    const nativeId=f.store.binding(r.bindingId)?.native_id;expect(nativeId).toBeTruthy();
    const first=f.store.acceptTurn({taskId,clientInputId:'managed-one',text:'use fixed current contract fixture',sourceKind:'system'}).turn;
    await expect(service.dispatch(r.runId,first.turn_id,{clientInputId:first.client_input_id,text:'current'})).rejects.toThrow('原宿主准入');
    expect(instances[0].turns).toHaveLength(0);await service.dispatch(r.runId,first.turn_id,{clientInputId:first.client_input_id,text:'current'},async()=>true);
    const identity=(run:typeof r,turnId:string):Identity=>({taskId:run.taskId,runId:run.runId,bindingId:run.bindingId,generation:run.generation,nativeSessionId:f.store.binding(run.bindingId)!.native_id!,turnId,nativeTurnId:f.store.turn(turnId)!.native_turn_id!});
    const activeIdentity=identity(r,first.turn_id),docFile=join(root,'current.md'),inputFile=join(root,'input.md');
    writeFileSync(docFile,'# current contract h1');writeFileSync(inputFile,'x'.repeat(40000));let allowed=true,currentIdentity=activeIdentity;
    const matches=(raw:Identity)=>{const live=service.active(raw.runId);return !!live&&live.runId===currentIdentity.runId&&live.bindingId===raw.bindingId&&live.generation===raw.generation&&live.turnId===raw.turnId&&f.store.turn(raw.turnId)?.native_turn_id===raw.nativeTurnId&&f.store.binding(raw.bindingId)?.native_id===raw.nativeSessionId;};
    const controller=new ManagedContextController(f.store,{staticRole:()=>spec,capability(raw){return matches(raw)?cap:null;},transport(raw){return matches(raw)?service.active(raw.runId)?.managedContext?.transport:undefined;},
      current(){const markdown=readFileSync(docFile,'utf8'),bytes=readFileSync(inputFile);return {ref:'fixed-current-fixture',digest:sha256(markdown),markdown,inputs:[{ref:'fixture-input',digest:sha256(bytes),mime:'text/plain'}]};},
      readInput(_raw,ref){const bytes=readFileSync(inputFile);return {ref,digest:sha256(bytes),mime:'text/plain',bytes};},authorize:raw=>matches(raw)&&allowed});
    let noticeCount=0;
    unsubscribe=service.onLive(e=>{if(e.runId===currentIdentity.runId&&e.event.type==='native'&&e.event.name==='fixture.independent-compact'){
      noticeCount++;expect(controller.invalidate(currentIdentity,'known-native-event','fixture-fourth-verified-event-'+noticeCount)).toBe(true);
    }});
    const readAll=(raw:Identity)=>{const d=controller.readCurrent(raw),head=controller.readInput(raw,'fixture-input');expect(head.nextOffset).toBeTruthy();const tail=controller.readInput(raw,'fixture-input',head.nextOffset!);expect(tail.nextOffset).toBeNull();expect(Buffer.concat([Buffer.from(head.base64,'base64'),Buffer.from(tail.base64,'base64')]).equals(readFileSync(inputFile))).toBe(true);return d;};
    const d1=readAll(activeIdentity);instances[0].compactFromFixture();expect(instances[0].spontaneousCompactions).toBe(1);expect(noticeCount).toBe(verified?1:0);
    if(verified)expect(()=>controller.beforeEffect(activeIdentity,'submit')).toThrow('重新读取');
    else expect(controller.invalidate(activeIdentity,'known-native-event','no-verified-notice')).toBe(false);
    controller.readCurrent(activeIdentity);expect(()=>controller.beforeEffect(activeIdentity,'submit')).toThrow('尚未实际读取');
    readAll(activeIdentity);allowed=false;expect(()=>controller.beforeEffect(activeIdentity,'submit')).toThrow('授权');allowed=true;
    const effectTask=f.store.createTask({projectId:'p1',dirId:null,cwd:root,title:'Local original receipt ledger',selection:{driverId:id,profileId:'fixture-profile',tier:'ask'}}),op={taskId:effectTask,clientInputId:'original-safe-business-key',text:'exact harmless fixture operation',sourceKind:'system' as const};
    readAll(activeIdentity);const original=await controller.withEffect(activeIdentity,'submit',async()=>f.store.acceptTurn(op));expect(original.duplicate).toBe(false);
    readAll(activeIdentity);writeFileSync(docFile,'# current contract h2');
    expect(()=>controller.beforeEffect(activeIdentity,'submit')).toThrow('重新读取');const d2=readAll(activeIdentity);expect(d2.digest).not.toBe(d1.digest);
    const replay=await controller.withEffect(activeIdentity,'submit',async()=>f.store.acceptTurn(op));expect(replay.duplicate).toBe(true);expect(replay.turn.turn_id).toBe(original.turn.turn_id);
    instances[0].emit({type:'turn.completed',nativeTurnId:activeIdentity.nativeTurnId,status:'completed'});await service.close(r.runId);
    expect(service.active(r.runId)).toBeUndefined();expect(()=>controller.readCurrent(activeIdentity)).toThrow();
    const resumed=await service.open(input);expect(resumed.bindingId).toBe(r.bindingId);expect(resumed.generation).toBe(r.generation+1);expect(probes).toBe(2);
    expect(instances[1].opened?.resumeNativeId).toBe(nativeId);expect(instances[1].opened?.managedContext).toEqual(spec);expect(instances[1].opened?.model).toBe('fixed-fixture-model');
    expect(f.store.binding(resumed.bindingId)?.native_id).toBe(nativeId);expect(service.active(resumed.runId)?.managedContext?.transport?.roleBundleDigest).toBe(spec.roleBundleDigest);
    const newTurn=f.store.acceptTurn({taskId,clientInputId:'managed-two',text:'continue fixture current contract',sourceKind:'system'}).turn;await service.dispatch(resumed.runId,newTurn.turn_id,{clientInputId:newTurn.client_input_id,text:'current'},async()=>true);
    currentIdentity=identity(resumed,newTurn.turn_id);expect(()=>controller.beforeEffect(currentIdentity,'submit')).toThrow('重新读取');expect(readAll(currentIdentity).digest).toBe(d2.digest);
    const again=await controller.withEffect(currentIdentity,'submit',async()=>f.store.acceptTurn(op));expect(again.duplicate).toBe(true);
    expect(f.db.prepare('SELECT count(*) FROM agent_turns WHERE task_id=? AND client_input_id=?').pluck().get(effectTask,op.clientInputId)).toBe(1);
    expect(instances.flatMap(i=>i.commandCalls)).toEqual([]);expect(instances.every(i=>!i.opened?.managedContext?.instructions.includes('current contract h1')&&!i.opened?.managedContext?.instructions.includes('current contract h2'))).toBe(true);
    const transportRows=(f.db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.transport' ORDER BY seq").pluck().all(taskId) as string[]).map(v=>JSON.parse(v));
    expect(transportRows).toHaveLength(2);expect(transportRows.map(v=>[v.runId,v.generation,v.transport.roleBundleDigest])).toEqual([[r.runId,r.generation,spec.roleBundleDigest],[resumed.runId,resumed.generation,spec.roleBundleDigest]]);
    const receiptRows=(f.db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq").pluck().all(taskId) as string[]).map(v=>JSON.parse(v));
    expect(receiptRows.every(v=>v.contextEpoch===undefined)).toBe(true);expect(receiptRows.filter(v=>v.source==='invalidated')).toHaveLength(verified?1:0);
    instances[1].emit({type:'turn.completed',nativeTurnId:currentIdentity.nativeTurnId,status:'completed'});await service.close(resumed.runId);
    // Ordinary fourth path is still a normal registered task and has no
    // managed payload nor the managed beforeNative callback requirement.
    const normalTask=f.store.createTask({projectId:'p1',dirId:null,cwd:root,title:'Ordinary independent fixture',selection:{driverId:id,profileId:'fixture-profile',tier:'ask'}});
    const ordinary=await service.open({...input,taskId:normalTask,managedContext:undefined});expect(service.active(ordinary.runId)?.managedContext).toBeUndefined();expect(instances[2].opened?.managedContext).toBeUndefined();
    const ordinaryTurn=f.store.acceptTurn({taskId:normalTask,clientInputId:'ordinary-original',text:'ordinary',sourceKind:'user'}).turn;
    await service.dispatch(ordinary.runId,ordinaryTurn.turn_id,{clientInputId:ordinaryTurn.client_input_id,text:'ordinary'});expect(instances[2].turns).toHaveLength(1);
    console.info('M17-A094-replay-data',JSON.stringify({driver:id,declaredTiers:adapter.permissions?.supportedTiers,continuity,verified,probes,run:r.runId,restoredRun:resumed.runId,binding:r.bindingId,generation:[r.generation,resumed.generation],transportRows,receiptSources:receiptRows.map(v=>v.source),originalBusinessEffectRows:1,hostCompactCalls:0,frontier:'actual SQLite and AgentRunService with scripted fourth adapter/explicit synthetic event/effect authority; never external native'}));
  }finally{unsubscribe?.();await service.closeAll();await undeclared.closeAll();rmSync(root,{recursive:true,force:true});}
});

// Fourth fixture absent proof and ambiguous native reply exercise the same
// common Host path, without inventing or replaying a real native operation.
it('M17-A094 independent registered fourth preserves unknown original receipt and missing proof refuses launch',async()=>{
  const f=setup(),{DRIVERS}=await import('./registry'),id='fourth-unknown-receipt-fixture' as unknown as DriverId;
  const digest=sha256('synthetic fourth local fixture'),spec=compileManagedContext({soul:'fixed',scope:'allow one local fixture',sop:'read current entrance',common:'no duplicate'});
  const capability:ManagedContextCapability={proofId:'fixture-only',proofDigest:digest,driverId:id,executableDigest:digest,version:'1.0.0',configurationDigest:digest,channel:'developer-instructions',continuity:'native-persistent',staticProof:digest,manualCompressionProof:digest,automaticCompressionProof:digest,currentReadProof:digest,effectBoundaryProof:digest,frozenRestoreProof:digest,notification:{kind:'none'}};
  let issueCount=0,creates=0;
  class UnknownFourth extends ScriptedInstance{constructor(){super(id);}override async startTurn(_input:TurnInput){issueCount++;throw new DriverError('TIMEOUT','controlled fixture original delivery unknown');return {nativeTurnId:'unreachable'};}}
  const adapter:AgentDriver={id,command:'fixture-only',permissions:{supportedTiers:['ask']},capabilities:()=>({basic:{state:'enabled'},resume:{state:'enabled'},mcp:{state:'enabled'},skills:{state:'disabled',reason:'not-declared'},nativeSubagents:{state:'disabled',reason:'not-declared'},steer:{state:'disabled',reason:'not-declared'},approvalsReviewer:{state:'disabled',reason:'not-declared'},goal:{state:'disabled',reason:'not-declared'},plan:{state:'disabled',reason:'not-declared'}}),create(){creates++;return new UnknownFourth();}};
  const registry=new Map(DRIVERS);registry.set(id,adapter);
  const service=new AgentRunService({store:f.store,drivers:registry,processes:{read:pid=>({pid,startedAt:'fixture-birth'}),state:()=> 'running'},host:{instanceId:'unknown-fourth-fixture',pid:process.pid,startedAt:null}});
  const taskId=f.store.createTask({projectId:'p1',dirId:null,cwd:'/fixture',title:'Fourth original unknown',selection:{driverId:id,profileId:'fixture',tier:'ask'}}),input={...f.base,taskId,driverId:id,profileId:'fixture',executable:{path:'/inert-fixture-marker',version:'1.0.0'},managedContext:{spec,capability}};
  try{
    for(const field of ['staticProof','automaticCompressionProof','currentReadProof','effectBoundaryProof','frozenRestoreProof'] as const){
      await expect(service.open({...input,managedContext:{spec,capability:{...capability,[field]:''}}})).rejects.toThrow();
    }
    expect(creates).toBe(0);const run=await service.open(input),original={taskId,clientInputId:'original-unknown-fourth',text:'one controlled fixture intent',sourceKind:'system' as const},accepted=f.store.acceptTurn(original);
    await expect(service.dispatch(run.runId,accepted.turn.turn_id,{clientInputId:original.clientInputId,text:original.text},async()=>true)).rejects.toThrow('original delivery unknown');
    const duplicate=f.store.acceptTurn(original);expect(duplicate.duplicate).toBe(true);expect(duplicate.turn.turn_id).toBe(accepted.turn.turn_id);expect(duplicate.turn.status).toBe('unknown');
    await expect(service.dispatch(run.runId,accepted.turn.turn_id,{clientInputId:original.clientInputId,text:original.text},async()=>true)).rejects.toThrow('状态已变化');
    expect(issueCount).toBe(1);expect(f.db.prepare('SELECT count(*) FROM agent_turns WHERE task_id=? AND client_input_id=?').pluck().get(taskId,original.clientInputId)).toBe(1);
    console.info('M17-A094-unknown-data',JSON.stringify({id,original:accepted.turn.turn_id,status:duplicate.turn.status,issueCount,proofNegatives:5}));
  }finally{await service.closeAll();}
});
