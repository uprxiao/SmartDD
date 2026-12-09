  it('M17-A024 actual M14 managed delegation transaction and Bot original handoff receipt, lost postcommit response',async()=>{
    const f=executionFixture({withReview:false,sharedOutput:true});
    // The prior explicit synthetic preparation row is terminal. Open a new
    // *actual AgentRunService* session using a local scripted adapter; no OS PID
    // or native provider is opened. Child scheduler is intentionally unadmitted.
    f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
    const {AgentRunService}=await import('../agent/agent-run-service'),{AgentTaskService}=await import('../agent/agent-task-service'),{DelegationService}=await import('../agent/delegation-service'),{GitWorkspaces}=await import('../agent/git-workspaces'),{Emitter}=await import('../agent/driver');
    let adapterCreates=0,starts=0;
    const driver={id:'codex-app-server' as const,command:'fixture-only',create:()=>{
      adapterCreates++;const emitter=new Emitter();return {driverId:'codex-app-server' as const,on:emitter.on.bind(emitter),
        async open(){emitter.emit({type:'process',pid:32123});return {nativeId:'fixture-scripted-current-native',confirmed:true,defaultModel:'sample'};},
        async startTurn(input:{clientInputId:string}){starts++;emitter.emit({type:'turn.started',nativeTurnId:'fixture-scripted-turn-'+starts,clientInputId:input.clientInputId});return {nativeTurnId:'fixture-scripted-turn-'+starts};},
        async respond(){},async interrupt(){},async close(){emitter.emit({type:'exit',code:0,signal:null});}};
    }};
    const runs=new AgentRunService({store:f.store,drivers:new Map([['codex-app-server',driver]]),processes:{read:pid=>({pid,startedAt:'fixture-scripted-birth'}),state:()=> 'running'},host:{instanceId:'formal-fixture-host',pid:process.pid,startedAt:null}});
    const tasks=new AgentTaskService({store:f.store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async()=>{throw Error('no real native or child authorization in fixture');}});
    const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const,name:id,revision:'fixture-profile-revision',available:true,models:['sample']});
    const gitHome=join(f.root,'git-home');mkdirSync(gitHome);const git=new GitWorkspaces({store:f.store,home:gitHome});
    const co=new DelegationService({store:f.store,runs,tasks,git,profile,profiles:()=>[profile('profile')],roots:()=>[f.dir],project:()=>({id:'project',name:'Fixture'}),drained:async()=>true});
    const boundary={isManagedTask:(id:string)=>f.actors.isManagedTask(id),isWorkOwnedTask:(id:string)=>f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false};
    tasks.attachManagedWork(boundary);co.attachManagedWork(boundary);
    try{
      const live=await runs.open({taskId:f.actor.taskId,driverId:'codex-app-server',profileId:'profile',executable:{path:'/fixture-no-execution',version:'0.169.0'},cwd:f.dir,env:{},stateRoot:join(f.root,'scripted-state'),compatibility:{},tier:'ask',model:'sample'});
      const turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:'formal-lead-current',text:'confirm current handoff',sourceKind:'system'}).turn;
      await runs.dispatch(live.runId,turn.turn_id,{clientInputId:turn.client_input_id,text:'confirm current handoff',model:'sample',tier:'ask'});
      const source={taskId:f.actor.taskId,runId:live.runId,turnId:turn.turn_id},input=f.input('one'),p=f.attempts.reserve(source,input);
      expect(f.attempts.reserve(source,input)).toEqual(p);expect(()=>f.attempts.reserve(source,{...input,instruction:'changed original intent'})).toThrow('异意图');
      f.authority.dispatch=false;expect(()=>f.attempts.beginDispatch(source,p.id)).toThrow('准入');expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(0);
      f.authority.dispatch=true;expect(f.attempts.beginDispatch(source,p.id).mayIssueNative).toBe(true);
      const acceptOriginal=()=>{const original=f.attempts.reconcileDelegation(p.id);expect(original.state).toBe('dispatched');};
      const request={requestKey:p.requestKey,profileId:'profile',profileRevision:'fixture-profile-revision',title:'formal child',instructions:'读取当前宿主交接',model:'sample',access:'write' as const,workspaceMode:'shared' as const};
      let committed:Awaited<ReturnType<typeof co.delegateManaged>>|undefined;
      await expect((async()=>{committed=await co.delegateManaged(source.runId,request,{effort:'high',assertAuthorized:()=>{f.attempts.assertNativeIntent(source,p.id);},acceptOriginal});throw Error('postcommit response lost');})()).rejects.toThrow('postcommit response lost');
      expect(committed).toBeTruthy();const original=f.attempts.reconcileDelegation(p.id);
      expect(original.state).toBe('dispatched');expect(original.actual.taskId).toBe(committed?.childTaskId);expect(original.actual.delegationId).toBe(committed?.delegationId);expect(original.actual.attemptId).toBeTruthy();
      expect(f.attempts.reserve(source,input)).toEqual(original);expect(f.attempts.beginDispatch(source,p.id).mayIssueNative).toBe(false);
      expect(f.attempts.reconcileDelegation(p.id)).toEqual(original);expect(()=>f.attempts.reserve(source,{...input,instruction:'different after receipt'})).toThrow('异意图');
      expect(f.db.prepare('SELECT count(*) FROM agent_delegations').pluck().get()).toBe(1);expect(f.db.prepare('SELECT count(*) FROM agent_delegation_attempts').pluck().get()).toBe(1);
      expect(f.db.prepare('SELECT parent_task_id FROM agent_tasks WHERE task_id=?').pluck().get(original.actual.taskId)).toBe(source.taskId);
      expect(f.db.prepare('SELECT count(*) FROM bot_handoffs WHERE attempt_id=?').pluck().get(p.id)).toBe(1);
      expect(f.attempts.handoffForUser(f.runId,p.id).content.digest).toBe(p.handoff.content.digest);
      expect(adapterCreates).toBe(1);expect(starts).toBe(1); // only scripted lead, never child native
      console.info('M17-A024-data',JSON.stringify({source,requestKey:p.requestKey,handoff:p.handoff,actual:original.actual,relationRows:1,attemptRows:1,childNativeStarts:0}));
    }finally{await co.close();await runs.closeAll();}
  });
