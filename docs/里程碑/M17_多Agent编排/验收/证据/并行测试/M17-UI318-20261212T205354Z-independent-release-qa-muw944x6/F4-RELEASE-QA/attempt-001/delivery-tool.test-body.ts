
describe('A045 UI318 actual tool effect and original delivery idempotency',()=>{
  it('rejects early origination and permits one same-turn request after actual structured gates',async()=>{
    const f=executionFixture();
    const source={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
    const proposer=f.actors.resolve(source);
    const {BotContextRuntime}=await import('./context-runtime');
    const {BotHostTools}=await import('./host-tools');
    const signal=new AbortController().signal;
    const runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},
      host:{instanceId:'ui318-controlled-local-only',pid:process.pid,startedAt:null}});
    const tasks=new AgentTaskService({store:f.store,runs,
      resolveLaunch:async()=>{throw Error('UI318 fixture never starts a supplier');},profileDriver:()=> 'codex-app-server'});
    const git=new GitWorkspaces({store:f.store,home:f.root,command:async()=>{throw Error('Tool-routing fixture cannot run Git');}});
    const delegations=new DelegationService({store:f.store,runs,tasks,git,roots:()=>[],profile:()=>{throw Error('No external profile');},
      profiles:()=>[],project:()=>({id:'project',name:'UI318 isolated product tool control'})});
    const budget=new BotBudgetService(f.works),admissions=new BotAdmissionService(f.store,delegations.queue,f.actors,f.plans,f.attempts,f.quality,budget,'ui318-local-control');
    const context=new BotContextRuntime({store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,attempts:f.attempts,artifacts:f.repo,
      admissions,quality:f.quality});
    const memoryAuthority=new BotMemoryRuntimeAuthority({actors:f.actors,runtime:context,plans:f.plans,artifacts:f.repo,attempts:f.attempts,evidence:f.evidence,quality:f.quality});
    const memory=new BotMemoryService(f.db,join(f.root,'ui318-tool-private-memory'),memoryAuthority,()=>timestamp);
    const workRuntime=new BotHostWorkRuntime({store:f.store,runs,tasks,delegations,plans:f.plans,admissions,attempts:f.attempts,
      budget,quality:f.quality,results:f.results,memory,memoryAuthority});
    const tools=new BotHostTools({actors:f.actors,runs,runtime:context,plans:f.plans,attempts:f.attempts,artifacts:f.artifacts,
      evidence:f.evidence,quality:f.quality,delegations,memory,results:f.results,workRuntime});
    // AgentRunService carries the real, SQLite-backed actor/turn under a synthetic running native transport. No proof of provider, permissions or actual drainage is claimed here.
    vi.spyOn(runs,'active').mockImplementation(id=>id===source.runId?{...source,closing:false,managedContext:{managedMcpTools:[
      'wy_work_context','wy_work_input','wy_work_request_delivery']}} as unknown as NonNullable<ReturnType<typeof runs.active>>:undefined);
    const hash=botCanonicalDigest('UI318 only controlled local transport');
    const capability:ManagedContextCapability={proofId:'ui318-delivery-control',proofDigest:hash,driverId:'codex-app-server',executableDigest:hash,
      version:'controlled local',configurationDigest:hash,channel:'verified-native-channel',continuity:'controlled-reload',staticProof:hash,
      manualCompressionProof:hash,automaticCompressionProof:hash,currentReadProof:hash,effectBoundaryProof:hash,frozenRestoreProof:hash,
      notification:{kind:'none'}};
    vi.spyOn(context,'capability').mockReturnValue(capability);
    vi.spyOn(context,'authorize').mockReturnValue(true);
    vi.spyOn(context,'transport').mockImplementation(id=>describeManagedTransport(context.staticRole(id),'verified-native-channel','request-accepted'));
    const toolContext={signal,run:source} as unknown as Parameters<typeof tools.call>[0];
    const call=(name:string,input:Record<string,unknown>={})=>tools.call(toolContext,name,input,signal);
    const reads:Record<string,unknown>[]=[];
    const readRequired=async(label:string)=>{
      // Allow the already-issued SQLite lifecycle notification to reconcile before opening a new read cycle.
      await Promise.resolve();
      const active=await call('wy_work_context') as Awaited<ReturnType<typeof context.readCurrent>>;
      const parts=[];
      for(const input of active.inputs.filter(x=>x.required!==false)){
        let offset:number|null=0;
        const segments=[];
        do{
          const page=await call('wy_work_input',{ref:input.ref,offset}) as ReturnType<typeof context.context.readInput>;
          segments.push({offset,ref:input.ref,receiptId:page.receiptId,digest:page.digest});
          offset=page.nextOffset;
        }while(offset!==null);
        parts.push(segments);
      }
      expect(parts.length).toBeGreaterThan(0);
      reads.push({label,contextReceiptId:active.contextReceiptId,parts});
      return active;
    };
    const events=()=>f.db.prepare("SELECT id,causation_id,authority,payload_json FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested' ORDER BY seq").all(f.runId);
    const request={clientRequestId:'ui318-original-delivery-key',summary:'同一原 Work 当前完整审核与结果验收'};
    const deliver=(input=request)=>call('wy_work_request_delivery',input);
    const early='当前必要成果或复核/验收未完，不得交付';
    try{
      expect(tools.list(toolContext).map(tool=>tool.name)).toContain('wy_work_request_delivery');
      const author=f.reserve('one'),a=f.childFor(author.id,f.author),candidate=f.publish(author.id,a);
      f.validation(author.id,a,candidate.ref);f.finish(author.id,a);
      expect(f.store.inputForTurn(a.turnId)?.status).toBe('completed');
      expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);
      await readRequired('original author complete while independent B absent');
      await expect(deliver()).rejects.toThrow(early);
      expect(events()).toHaveLength(0);
      const audit=f.reserve('review'),b=f.childFor(audit.id,f.reviewer),report=f.publish(audit.id,b,'report','review');
      f.validation(audit.id,b,report.ref);f.reviewOutcome(audit.id,b,candidate.ref,report.ref,'PASS');
      await readRequired('B submitted but original review still active');
      await expect(deliver()).rejects.toThrow(early);
      expect(events()).toHaveLength(0);
      f.finish(audit.id,b);
      const check=f.reserve('after'),q=f.childFor(check.id,f.tester),release=f.publish(check.id,q);
      f.validation(check.id,q,release.ref);
      await readRequired('downstream role still active');
      await expect(deliver()).rejects.toThrow(early);
      expect(events()).toHaveLength(0);
      f.finish(check.id,q);
      expect(f.quality.deliveryReadiness(f.runId).ready).toBe(true);
      await readRequired('all actual local business gates complete');
      const original=await deliver();
      expect(original).toEqual({receiptId:expect.any(String),state:'awaiting-original-drain'});
      const only=events();
      expect(only).toHaveLength(1);
      await expect(deliver()).rejects.toThrow(/先读取|只读入口|当前合同|原读取|读取周期|最新/);
      await readRequired('same-key reacquire current and all required segments');
      expect(await deliver()).toEqual(original);
      expect(events()).toEqual(only);
      await readRequired('same key different intent');
      await expect(deliver({...request,summary:'另一个请求意义'})).rejects.toThrow('原交付键已用于其他意图');
      expect(events()).toEqual(only);
      expect(f.works.getWork(f.originScope).run?.state).not.toBe('delivered');
      const ledger=only[0] as {id:string;authority:string;causation_id:string;payload_json:string};
      expect(ledger).toMatchObject({id:(original as {receiptId:string}).receiptId,authority:'host',causation_id:request.clientRequestId});
      expect(JSON.parse(ledger.payload_json)).toMatchObject({summary:request.summary,source:{...source,actorBindingId:proposer.bindingId}});
      const destination=process.env.WILLYOU_UI318_EVIDENCE;
      if(destination)writeFileSync(join(destination,'delivery-tool-proof.json'),JSON.stringify({
        recorded:original,receipt:{id:ledger.id,authority:ledger.authority,requestKey:ledger.causation_id},readCycles:reads,
        earlyRejected:3,sameKeyRetainedOnce:true,missingReadRejected:true,changedIntentRejected:true,
        originalFinalDrainClaimed:false,scope:'actual BotHostTools, context, real ledgers and approved local fixture; controlled native identity, non-software tool control',
      },null,2)+'\n',{mode:0o600,flag:'wx'});
    }finally{
      context.forgetRun(source.runId);await workRuntime.close();await delegations.close();await runs.closeAll();
    }
  },15000);
});
