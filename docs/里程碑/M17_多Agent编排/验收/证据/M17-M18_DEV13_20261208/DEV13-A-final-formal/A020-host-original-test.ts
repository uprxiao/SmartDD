it('DEV08 host I A020 A023 A025 actual route and current contract read gate, six illegal plan inputs, original scoped M14 acceptance',async()=>{
  const f=executionFixture({withReview:false,makeDocument:x=>x.doc([x.task('one',x.author,{access:{mode:'write',workspace:'shared-directory',policyRef:'local-fixture-only',paths:[{path:'authorized-document.md',operation:'write'}]}})])});
  f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
  const {AgentRunService}=await import('../agent/agent-run-service'),{AgentTaskService}=await import('../agent/agent-task-service'),{DelegationService}=await import('../agent/delegation-service'),{GitWorkspaces}=await import('../agent/git-workspaces'),{Emitter}=await import('../agent/driver');
  const {BotContextRuntime}=await import('./context-runtime'),{BotHostTools}=await import('./host-tools'),{BotMemoryService}=await import('./memory-service'),{describeManagedTransport}=await import('../agent/managed-context');
  type RunContext=import('../applications/run-registry').RunContext;
  let created=0,starts=0,authorization=true;const version='0.169.0',marker=join(f.root,'inert-scripted-driver');writeFileSync(marker,'fixture only, never executed');
  const driver={id:'codex-app-server' as const,command:'fixture-only',create:()=>{
    created++;const emitter=new Emitter();return {driverId:'codex-app-server' as const,on:emitter.on.bind(emitter),
      async open(opts:import('../agent/driver').DriverOpenOptions){emitter.emit({type:'process',pid:32123});return {nativeId:'synthetic-current-lead',confirmed:true,defaultModel:'sample',...(opts.managedContext?{managedContextTransport:describeManagedTransport(opts.managedContext,'developer-instructions','request-accepted')}: {})};},
      async startTurn(input:{clientInputId:string}){starts++;const nativeTurnId='synthetic-current-turn-'+starts;emitter.emit({type:'turn.started',nativeTurnId,clientInputId:input.clientInputId});return {nativeTurnId};},
      async respond(){},async interrupt(){},async close(){emitter.emit({type:'exit',code:0,signal:null});}};
  }};
  const owner='formal-managed-host-fixture',runs=new AgentRunService({store:f.store,drivers:new Map([['codex-app-server',driver]]),processes:{read:pid=>({pid,startedAt:'synthetic-process-identity'}),state:()=> 'running'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
  const tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('Never issue child/native in fixture');}});
  const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const,name:id,revision:'fixture-current-profile-revision',available:true,models:['sample']});
  const gitHome=join(f.root,'git-home');mkdirSync(gitHome);const git=new GitWorkspaces({store:f.store,home:gitHome});
  const co=new DelegationService({store:f.store,runs,tasks,git,profile,profiles:()=>[profile('profile')],roots:()=>[f.dir],project:()=>({id:'project',name:'Fixture'}),drained:async()=>true});
  const boundary={isManagedTask:(id:string)=>f.actors.isManagedTask(id),isWorkOwnedTask:(id:string)=>f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false};
  tasks.attachManagedWork(boundary);co.attachManagedWork(boundary);
  const content=new BotContentStore(f.db,join(f.root,'work-content'),()=>timestamp),repo=new BotArtifactRepository(f.db,content,f.plans),attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo);
  const artifacts=new BotArtifactService(attempts,repo),evidence=new BotEvidenceService(attempts,repo),quality=new BotQualityService(attempts,repo,evidence,f.actors,f.plans);
  const queue=new DirectoryQueue(f.store),budget=new BotBudgetService(f.works),resources=new M14BotResourceAuthority(f.store,queue,{
    inspect:(input,observed)=>input.taskId!==f.actor.taskId?{ready:false,reason:'No child native permission in fixture'}:{ready:true,proof:{id:'synthetic-current-lead-policy',digest:botCanonicalDigest(input.taskId),kind:'private-documents',allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:true}},
    drain:(_input,_proof,_run,id)=>({originalReceiptId:id,originalDigest:botCanonicalDigest(id),actualQueueReleased:true,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true}),
  });
  const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,attempts,quality,budget,owner,resources,()=>timestamp);
  const capability:import('../agent/managed-context').ManagedContextCapability={proofId:'local-synthetic-structural-proof',proofDigest:botCanonicalDigest('synthetic qualification only'),driverId:'codex-app-server',executableDigest:botCanonicalDigest('inert scripted fixture'),version,configurationDigest:botCanonicalDigest('fixed test configuration'),channel:'developer-instructions',continuity:'native-persistent',
     staticProof:botCanonicalDigest('synthetic static'),manualCompressionProof:botCanonicalDigest('synthetic manual'),automaticCompressionProof:botCanonicalDigest('synthetic auto'),currentReadProof:botCanonicalDigest('synthetic read'),effectBoundaryProof:botCanonicalDigest('synthetic effect'),frozenRestoreProof:botCanonicalDigest('synthetic restore'),notification:{kind:'none'}};
  const runtime=new BotContextRuntime({store:f.store,runs,actors:f.actors,teams:f.teams,works:f.works,plans:f.plans,attempts,artifacts:repo,admissions},{
    capabilityForLaunch:()=>capability,currentCapability:()=>capability,authorize:()=>authorization,dispatchAllowed:()=>authorization,terminal:()=>false,
  });attempts.attachAuthority(runtime);
  const memory=new BotMemoryService(f.db,join(f.root,'memory')),host=new BotHostTools({actors:f.actors,runs,runtime,plans:f.plans,attempts,artifacts,evidence,quality,delegations:co,memory});
  try{
    const executable={path:marker,version};
    const live=await runs.open({taskId:f.actor.taskId,driverId:'codex-app-server',profileId:'profile',executable,cwd:f.dir,env:{},stateRoot:join(f.root,'scripted-state'),compatibility:{},tier:'ask',model:'sample',managedContext:runtime.contextForLaunch(f.actor.taskId,executable)});
    const turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:'formal-lead-live',text:'Current governed work',sourceKind:'system'}).turn;
    expect(admissions.tryClaim(f.actor.taskId,turn.turn_id).granted).toBe(true);
    await runs.dispatch(live.runId,turn.turn_id,{clientInputId:turn.client_input_id,text:'Current governed work',model:'sample',effort:'high',tier:'ask'},async()=>admissions.beforeNativeIssue(f.actor.taskId,turn.turn_id,live.runId,{model:'sample',effort:'high',tier:'ask'}));
    const source={taskId:f.actor.taskId,runId:live.runId,turnId:turn.turn_id},signal=new AbortController().signal;
    const ctx={run:{runId:source.runId,taskId:source.taskId},signal} as RunContext;
    const call=(name:string,args:Record<string,unknown>={})=>host.call(ctx,name,args,signal);
    const readAll=async()=>{
      const d=await call('wy_work_context') as {inputs:{ref:string;digest:string}[]};
      for(const input of d.inputs){let offset=0;while(true){const page=await call('wy_work_input',{ref:input.ref,offset}) as {nextOffset:number|null};if(page.nextOffset===null)break;offset=page.nextOffset;}}
      return d;
    };
    const count=()=>Number(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get());
    expect(host.list(ctx).map(x=>x.name)).toContain('wy_work_prepare_attempt');expect(host.list(ctx).map(x=>x.name)).not.toContain('wy_delegate');
    await expect(call('wy_work_prepare_attempt',f.input('one'))).rejects.toThrow('重新读取');await call('wy_work_context');
    await expect(call('wy_work_prepare_attempt',f.input('one'))).rejects.toThrow('尚未实际读取');expect(count()).toBe(0);
    const original=f.plans.getCurrentPlan(f.scope).sealed!,base={baseRevisionId:original.id,revisionReason:'same sealed original contrast'};
    const one=f.task('one',f.author,{access:{mode:'write',workspace:'shared-directory',policyRef:'local-fixture-only',paths:[{path:'authorized-document.md',operation:'write'}]}});
    const cases:[unknown,string][]=[
      [f.doc([{...one,dependsOn:[{itemId:'one'}]}],base),'self-dependency'],
      [f.doc([{...one,dependsOn:[{itemId:'two'}]},f.task('two',f.tester,{dependsOn:[{itemId:'one'}]})],base),'dependency-cycle'],
      [f.doc([{...one,dependsOn:[{itemId:'missing'}]}],base),'missing-dependency'],
      [f.doc([one],{...base,delivery:[{node:{itemId:'missing'},outputKey:'out'}]}),'delivery-output'],
      [f.doc([one,f.task('unrelated-orphan',f.tester)],base),'unreachable-delivery'],
      [f.doc([one],{...base,delivery:[]}),'schema-invalid'],
      [f.doc([{...one,acceptanceCriteriaIds:[],validation:[{key:'check',criterionIds:[],expected:'no criteria'}]}],base),'criterion-uncovered'],
      [f.doc([{...one,validation:[]}],base),'schema-invalid'],
      [f.doc([{...one,ownerInstanceId:f.other.members[0].id}],base),'member-unavailable'],
      [f.doc([{...one,roleKey:'reviewer'}],base),'role-unavailable'],
      [f.doc([{...one,modelAssertedScore:100} as unknown as TaskInput],base),'schema-invalid'],
    ];
    const rejections=[];
    for(const [document,expected] of cases){
      await readAll();const receipt=await call('wy_work_submit_plan',{workId:f.work.id,clientRequestId:randomUUID(),document}) as ReturnType<BotPlanService['submitPlan']>;
      expect(receipt.state).toBe('rejected');expect(receipt.diagnostics.map(d=>d.code)).toContain(expected);expect(f.plans.getPlan({...f.scope,revisionId:receipt.id}).original).toEqual(document);expect(f.plans.getCurrentPlan(f.scope).sealed).toEqual(original);
      rejections.push({id:receipt.id,expected,codes:receipt.diagnostics.map(d=>d.code)});
    }
    await readAll();await expect(call('wy_work_prepare_attempt',{...f.input('one'),node:{itemId:'missing'}})).rejects.toThrow('不属于当前正式 Work 计划');expect(count()).toBe(0);expect(attempts.listInternal(f.runId)).toHaveLength(0);
    await readAll();const newValid=await call('wy_work_submit_plan',{workId:f.work.id,clientRequestId:randomUUID(),document:f.doc([one],base)}) as ReturnType<BotPlanService['submitPlan']>;
    expect(newValid.state).toBe('validated');expect(f.plans.applyRevision(source,{id:newValid.id,digest:newValid.digest}).state).toBe('sealed');
    await readAll();await expect(call('wy_work_prepare_attempt',{...f.input('one'),profileId:'not-specified-by-model'})).rejects.toThrow();expect(attempts.listInternal(f.runId)).toHaveLength(0);
    authorization=false;await expect(call('wy_work_context')).rejects.toThrow();authorization=true;
    await readAll();const p=await call('wy_work_prepare_attempt',f.input('one')) as ReturnType<BotAttemptService['reserve']>;
    expect(p.memberId).toBe(f.author.id);expect(p.source.taskId).toBe(source.taskId);expect(p.contractDigest).toBe(f.input('one').contractDigest);
    expect(count()).toBe(0);await readAll();
    const accepted=await call('wy_work_dispatch',{attemptId:p.id}) as {childTaskId:string;delegationId:string};
    const reconciled=attempts.reconcileDelegation(p.id);expect(reconciled.state).toBe('dispatched');expect(reconciled.actual.taskId).toBe(accepted.childTaskId);
    const target=JSON.parse(String(f.db.prepare('SELECT target_json FROM agent_delegations WHERE delegation_id=?').pluck().get(accepted.delegationId)));
    expect(target).toMatchObject({profile:{profileId:'profile',revision:'fixture-current-profile-revision'},model:'sample',effort:'high',actualAccess:'write',strategy:'serial'});
    expect(f.actors.hostBindingForTask(accepted.childTaskId)?.binding).toMatchObject({work_id:f.work.id,instance_id:f.author.id,instance_revision_id:p.memberRevisionId});
    expect(f.store.task(accepted.childTaskId)?.parent_task_id).toBe(source.taskId);
    const originalReceipt=await call('wy_work_dispatch_receipt',{attemptId:p.id});expect(originalReceipt).toEqual(reconciled);
    // A different work identity or an ordinary task cannot reuse this
    // regulated host call; this is normal scope checking, not OS testing.
    const other=f.live(f.tester);const foreignCtx={...ctx,run:{runId:source.runId,taskId:other.taskId}} as RunContext;
    await expect(host.call(foreignCtx,'wy_work_dispatch',{attemptId:p.id},signal)).rejects.toThrow();
    await readAll();const repeat=await call('wy_work_dispatch',{attemptId:p.id}) as {mayIssueNative:boolean};expect(repeat.mayIssueNative).toBe(false);
    expect(count()).toBe(1);expect(f.db.prepare('SELECT count(*) FROM agent_delegation_attempts').pluck().get()).toBe(1);expect(created).toBe(1);expect(starts).toBe(1);
    const receipts=f.db.prepare("SELECT count(*) FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt'").pluck().get(source.taskId);expect(Number(receipts)).toBeGreaterThan(10);
    console.info('DEV08-host-A020-023-025-data',JSON.stringify({source,originalPlan:original.id,currentPlan:newValid.id,rejections,child:accepted.childTaskId,actual:reconciled.actual,requestKey:reconciled.requestKey,hostHandoff:reconciled.handoff.content,target,relationRows:1,scriptedLeadStarts:1,childNativeStarts:0,managedReadReceiptCount:receipts,syntheticQualification:true}));
  }finally{await co.close();await runs.closeAll();}
},20000);

