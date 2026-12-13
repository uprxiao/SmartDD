  type ChildProbe=ReturnType<typeof f.childFor>;
  type LiveRun=NonNullable<ReturnType<AgentRunService['active']>>;
  const transportErrors:Record<string,string>={};
  const admissions=new BotAdmissionService(f.store,new DirectoryQueue(f.store),f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'fixture-host');
  const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'controlled-a085-host',pid:process.pid,startedAt:null}});
  const actualCarrier=new Map<string,{taskId:string;turnId:string}>();
  const observed=new Map<string,LiveRun>();
  const lookup=(taskId:string,turnId:string,runId:string)=>{
    const carrier=actualCarrier.get(runId);
    return !!carrier&&carrier.taskId===taskId&&carrier.turnId===turnId&&f.store.turn(turnId)?.status==='started';
  };
  vi.spyOn(runs,'active').mockImplementation(id=>{
    const live=observed.get(id);
    return live?.turnId&&lookup(live.taskId,live.turnId,id)?live:undefined;
  });
  vi.spyOn(admissions,'currentEffect').mockImplementation(lookup);
  const requiredActions=new Set(['read-current','read-input','submit-artifact']);
  const capability:ManagedContextCapability={proofId:'controlled-local-a085-transport',proofDigest:hash('controlled-local-only'),
    driverId:'codex-app-server',executableDigest:hash('local fixture no executable'),version:'controlled-test',
    configurationDigest:hash('local fixture configuration'),channel:'verified-native-channel',continuity:'controlled-reload',
    staticProof:hash('controlled static'),manualCompressionProof:hash('controlled manual'),automaticCompressionProof:hash('controlled automatic'),
    currentReadProof:hash('controlled permission'),effectBoundaryProof:hash('controlled boundary'),
    frozenRestoreProof:hash('controlled restore'),notification:{kind:'none'}};
  const native:VerifiedNativeManagedAuthority={
    capabilityForLaunch:()=>null,currentCapability:()=>capability,
    authorize:(actor,action)=>requiredActions.has(action)&&lookup(actor.taskId,actor.turnId,actor.runId),
    dispatchAllowed:()=>false,terminal:()=>false,
  };
  const runtime=new BotContextRuntime({store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,
    attempts:f.attempts,artifacts:f.repo,admissions,quality:f.quality},native);
  const host=new BotHostTools({actors:f.actors,runs,runtime,plans:f.plans,attempts:f.attempts,
    artifacts:f.artifacts,evidence:f.evidence,quality:f.quality,
    delegations:new Proxy({} as DelegationService,{get(){throw Error('ordinary delegation not allowed in this probe');}}),
    memory:new Proxy({} as ConstructorParameters<typeof BotHostTools>[0]['memory'],{get(){throw Error('no memory access in this probe');}})});
  const abort=new AbortController();
  function bind(child:ChildProbe){
    const identity=runtime.identity(f.source(child)),role=runtime.staticRole(identity);
    expect(role.entry).toBe(currentContextEntry);
    expect(f.store.run(child.runId)?.binding_id).toBe(child.bindingId);
    expect(f.store.turn(child.turnId)).toMatchObject({task_id:child.taskId,run_id:child.runId,status:'started'});
    actualCarrier.set(child.runId,{taskId:child.taskId,turnId:child.turnId});
    observed.set(child.runId,{taskId:child.taskId,runId:child.runId,turnId:child.turnId,closing:false,
      managedContext:{capability,transport:describeManagedTransport(role,'verified-native-channel','request-accepted')}} as LiveRun);
    const ctx={run:{taskId:child.taskId,runId:child.runId},signal:abort.signal} as RunContext;
    expect(host.list(ctx).some(tool=>tool.name===currentContextEntry)).toBe(true);
    return {ctx,identity,role};
  }
  type UserHost=ReturnType<typeof bind>;
  const call=(target:UserHost,name:string,args:Record<string,unknown>={})=>host.call(target.ctx,name,args,abort.signal);
  const readCurrent=(target:UserHost)=>call(target,currentContextEntry) as Promise<ReturnType<ManagedContextController['readCurrent']>>;
  const input=(target:UserHost,ref:string,offset=0)=>call(target,'wy_work_input',{ref,offset}) as Promise<ReturnType<ManagedContextController['readInput']>>;
  const artifact=(target:UserHost,attemptId:string)=>call(target,'wy_work_submit_artifact',{attemptId,clientRequestId:'original-output',
    outputKey:'out',sections:f.sections('generic'),gitCandidate:null}) as Promise<ReturnType<typeof f.publish>>;
  const artifactRef=(artifact:BotArtifactRef)=>'artifact:'+artifact.versionId;
  const receipts=()=>f.db.prepare("SELECT payload FROM agent_events WHERE event_type='managed_context.receipt' ORDER BY seq").pluck().all().map(p=>JSON.parse(String(p)) as Record<string,unknown>);
  const rejected=async(label:string,fn:()=>Promise<unknown>,pattern:RegExp)=>{
    const before=receipts();
    let message='';
    try{await fn();}catch(reason){message=(reason as Error).message;}
    expect(message,label).toMatch(pattern);expect(receipts()).toEqual(before);
    transportErrors[label]=message;
  };
  const readRequired=async(target:UserHost,doc:Awaited<ReturnType<typeof readCurrent>>,skip=new Set<string>())=>{
    const records:{ref:string;digest:string;receiptId:string}[]=[];
    for(const item of doc.inputs.filter(i=>i.required!==false&&!skip.has(i.ref))){
      const pages:Buffer[]=[];
      let offset=0;
      while(true){
        const part=await input(target,item.ref,offset);
        expect(part.contextReceiptId).toBe(doc.contextReceiptId);expect(part.digest).toBe(item.digest);
        pages.push(Buffer.from(part.base64,'base64'));
        if(part.nextOffset===null){
          expect(part.mode).toBe('full-read');expect(hash(Buffer.concat(pages))).toBe(item.digest);
          records.push({ref:item.ref,digest:item.digest,receiptId:part.receiptId});break;
        }
        expect(part.nextOffset).toBeGreaterThan(offset);offset=part.nextOffset;
      }
    }
    return records;
  };
