

// Independent regression red: real Work/plan/artifact/evidence/admission/M14 terminal SQLite,
// explicit synthetic native/runtime scope only. No driver, subprocess, model, project command or network.
describe('DEV42 independent direct-document closure red',()=>{
  it('A005 single actual lead must receive exactly one original terminal-linked delivery continuation',async()=>{
    const f=executionFixture({documentFlow:true,withReview:false,singleLead:true});
    expect(f.team.members).toHaveLength(1);expect(f.team.leadInstanceId).toBe(f.leader.id);
    expect(f.leader.revision.review.kind).toBe('none');expect(f.team.ruleRevision.rules.rules).toHaveLength(0);
    const hostRun=f.plans.hostRun(f.runId),node=f.plans.hostNode(f.runId,'one').node;
    expect(hostRun.nodes).toHaveLength(1);expect(node.row.instance_id).toBe(f.leader.id);
    expect(node.contract.task.access).toEqual({mode:'write',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]});expect(node.contract.task.methods).toEqual([]);expect(node.contract.task.validation[0].documentCheck?.match).toBe('equals');
    expect(hostRun.plan.document?.checks).toEqual([]);
    const taskId=f.actor.taskId,originalTask=f.store.task(taskId)!;
    const leadPin=new BotPrivateLeadWorkspace(join(realpathSync(f.root),'single-private-lead'),f.store,()=>timestamp);
    const leadOwner={workId:f.work.id,taskId,memberId:f.leader.id,revisionId:f.leader.revision.id};const claim=leadPin.current(leadOwner);
    expect(originalTask.cwd).toBe(claim.path);expect(originalTask.dir_id).toBeNull();expect(originalTask.cwd).not.toBe(f.dir);expect(readdirSync(f.dir)).toEqual([]);
    // Existing controlled preparation fixture has an accepted/sealed real Work. End its original preparation turn before formal execution;
    // continuation reuses the exact one original Task/native binding, never a new delegation or general project authority.
    f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,taskId,'stopped',null);
    const owner='fixture-only-direct-native-host',runs=new AgentRunService({store:f.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:owner,pid:process.pid,startedAt:null}});
    let nativeLaunchRequests=0,projectCommands=0;
    const tasks=new AgentTaskService({store:f.store,runs,resolveLaunch:async()=>{nativeLaunchRequests++;throw Error('Controlled fixture does not launch any native supplier');},profileDriver:()=> 'codex-app-server'});
    // Any future automatically queued follow-up must remain an original accepted system/notification turn in this test.
    // Its actual Native issue is not part of this U/I fixture and is denied by the managed boundary.
    tasks.attachManagedWork({isManagedTask:id=>f.actors.isManagedTask(id),isWorkOwnedTask:id=>f.actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
    const git=new GitWorkspaces({store:f.store,home:f.root,command:async()=>{projectCommands++;throw Error('No project commands in this fixture');}});
    const delegations=new DelegationService({store:f.store,runs,tasks,git,roots:()=>[],profile:()=>{throw Error('No external/native profile in this fixture');},profiles:()=>[],project:()=>({id:'project',name:'Synthetic only'})});
    const budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store));
    const resource=new M14BotResourceAuthority(f.store,delegations.queue,{
      inspect:(input,observed)=>{const actual=leadPin.current(leadOwner);return input.taskId===taskId&&input.memberId===f.leader.id&&input.workId===f.work.id&&input.workRunId===f.runId&&input.attemptId===null&&observed.cwd===actual.path?{ready:true,proof:{kind:'private-documents',id:'controlled-one-original-lead-private-docs',digest:botCanonicalDigest(actual),allowedIdentity:actual.identity,immutableInputs:true}}:{ready:false,reason:'Original direct private document scope mismatch'};},
      drain:(input,_proof,runId,receiptId)=>{const terminal=originalM14TurnTerminal(f.store,input.taskId,input.turnId);expect(input.taskId).toBe(taskId);expect(terminal?.receiptId).toBe(receiptId);expect(terminal?.turn.run_id).toBe(runId);expect(f.db.prepare('SELECT state FROM capability_runs WHERE run_id=?').pluck().get(runId)).toBe('stopped');expect(leadPin.current(leadOwner)).toEqual(claim);return {originalReceiptId:receiptId,originalDigest:terminal!.digest,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true,actualQueueReleased:true};},
    });
    const admissions=new BotAdmissionService(f.store,delegations.queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resource),lifecycle=new M14AttemptLifecycleAuthority(f.store,delegations.queue,admissions);f.authority.lifecycle=lifecycle;
    const memoryAuthority=new BotMemoryRuntimeAuthority({actors:f.actors,runtime:{authorize:()=>false},plans:f.plans,artifacts:f.repo,attempts:f.attempts,evidence:f.evidence,quality:f.quality}),memory=new BotMemoryService(f.db,join(f.root,'private-synthetic-memory'),memoryAuthority,()=>timestamp);
    const runtime=new BotHostWorkRuntime({store:f.store,runs,tasks,delegations,plans:f.plans,admissions,attempts:f.attempts,budget,quality:f.quality,results:f.results,memory,memoryAuthority});
    const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,runtime,()=>timestamp);runtime.attachControl(control);control.attachDecisionListener(r=>runtime.decision(r));
    try{
      const turn=f.store.acceptTurn({taskId,clientInputId:'original-formal-direct-document',text:'Read the exact sealed current document contract',sourceKind:'system'}).turn;
      const acquired=admissions.tryClaim(taskId,turn.turn_id);expect(acquired.granted).toBe(true);expect(acquired.admission?.input.attemptId).toBeNull();
      const nativeRunId=randomUUID(),generation=f.store.nextGeneration(f.actor.bindingId);
      f.store.insertRun({runId:nativeRunId,taskId,projectId:'project',driverId:'codex-app-server',bindingId:f.actor.bindingId,generation,owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest([f.runId,turn.turn_id])});
      // All PID/process fields are a controlled SQLite fixture only; no process or CLI is started. The original drain authority still verifies the real stored terminal identity.
      f.store.attachRunProcess(nativeRunId,taskId,1234,null);
      admissions.beforeNativeIssue(taskId,turn.turn_id,nativeRunId,{model:'sample',effort:'high',tier:'ask'});f.store.dispatchTurn(turn.turn_id,nativeRunId);f.store.startTurn(turn.turn_id,'fixture-original-direct-native-turn');
      const source={taskId,runId:nativeRunId,turnId:turn.turn_id},actor=f.actors.resolve(source),attempt=f.attempts.reserve(source,f.input('one','Exact authorized private document only'));
      expect(actor.memberId).toBe(f.leader.id);expect(actor.phase).toBe('accepted');expect(actor.nodeKey).toBeNull();
      expect(f.attempts.beginDispatch(source,attempt.id)).toMatchObject({direct:true,mayIssueNative:false,attempt:{state:'active',actual:{taskId,runId:nativeRunId,turnId:turn.turn_id,delegationId:null}}});
      expect(f.attempts.beginDispatch(source,attempt.id)).toMatchObject({direct:true,mayIssueNative:false});
      const doc=f.artifacts.submit(source,{attemptId:attempt.id,clientRequestId:'original-single-doc-output',outputKey:'out',sections:f.sections('generic'),gitCandidate:null});
      const verified=f.documentEvidence.verify(source,{attemptId:attempt.id,clientRequestId:'original-single-doc-self-validation',kind:'validation',validationKey:'check'});
      expect(verified.proof.observations).toMatchObject([{kind:'validation',key:'check',target:doc.ref,status:'pass'}]);
      const registered=f.evidence.register(source,{attemptId:attempt.id,operationRef:verified.operationRef});expect(f.evidence.currentEvidence(f.runId,registered.id).proof).toEqual(verified.proof);
      const opened=f.repo.exact(f.runId,doc.ref,true);expect(opened.markdown).toContain('Actual fixture text for result');expect(createHash('sha256').update(opened.markdown).digest('hex')).toBe(doc.ref.digest);
      expect(f.quality.deliveryReadiness(f.runId).ready).toBe(false);expect(f.quality.nodeGate(f.runId,'one').status).toBe('WAITING');
      expect(()=>runtime.requestDelivery(actor,'original-premature-delivery','Actual single document self validation')).toThrow('当前必要成果或复核/验收未完，不得交付');
      expect(f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested'").pluck().get(f.runId)).toBe(0);
      expect(f.store.queuedTurns(taskId)).toHaveLength(0);const beforeCount=Number(f.db.prepare('SELECT COUNT(*) FROM agent_turns WHERE task_id=?').pluck().get(taskId));expect(beforeCount).toBe(2);
      // NOT a direct test call to settleTerminal or refreshNode: actual runtime subscriptions must reconcile original M14 terminal, budget + released admission, then current gate.
      f.store.upsertItem({taskId,runId:nativeRunId,turnId:turn.turn_id,nativeKey:'controlled-original-direct-reply',type:'assistant_message',payload:{text:'Private document completed; current validation evidence retained'},terminalState:'completed'});
      f.store.endTurn(turn.turn_id,'completed');f.store.finishRun(nativeRunId,taskId,'stopped',null);const terminal=originalM14TurnTerminal(f.store,taskId,turn.turn_id)!;expect(terminal.turn.status).toBe('completed');
      for(let i=0;i<50&&!f.quality.deliveryReadiness(f.runId).ready;i++)await new Promise(r=>setTimeout(r,5));await new Promise(r=>setTimeout(r,20));
      const settled=f.attempts.row(attempt.id),gate=f.quality.nodeGate(f.runId,'one'),ready=f.quality.deliveryReadiness(f.runId),released=admissions.listForWork(f.work.id).find(a=>a.input.turnId===turn.turn_id)!;
      expect(settled.state).toBe('completed');expect(settled.settled_at).not.toBeNull();expect(lifecycle.terminal(settled,terminal.turn as any)).toBe(true);expect(released.state).toBe('released');expect(released.drain?.originalReceiptId).toBe(terminal.receiptId);expect(gate.status).toBe('PASS');expect(ready.ready).toBe(true);expect(ready.artifacts.some(x=>x.artifact?.digest===doc.ref.digest)).toBe(true);expect(gate.validation.some(x=>x.evidenceIds.includes(registered.id)&&x.status==='PASS')).toBe(true);
      expect(f.db.prepare('SELECT state FROM bot_budget_operations WHERE id=?').pluck().get(released.budgetOperationId)).toBe('settled');
      const current=f.works.getWork(f.originScope),workEvents=f.db.prepare('SELECT seq,id,kind,authority,causation_id,payload_json FROM bot_work_events WHERE work_id=? ORDER BY seq').all(f.work.id) as {seq:number;id:string;kind:string;authority:string;causation_id:string;payload_json:string}[],agentTurns=f.db.prepare('SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,input_ref FROM agent_turns WHERE task_id=? ORDER BY rowid').all(taskId) as {turn_id:string;task_id:string;run_id:string|null;client_input_id:string;source_kind:string;status:string;input_ref:string}[];
      const follow=agentTurns.filter(t=>![f.actor.turnId,turn.turn_id].includes(t.turn_id));
      expect(f.db.prepare('SELECT COUNT(*) FROM bot_work_runs WHERE work_id=?').pluck().get(f.work.id)).toBe(1);expect(f.db.prepare("SELECT COUNT(*) FROM tasks WHERE project_id='project'").pluck().get()).toBe(1);expect(f.db.prepare('SELECT COUNT(*) FROM agent_delegations').pluck().get()).toBe(0);expect(f.attempts.listInternal(f.runId)).toHaveLength(1);expect(f.db.prepare('SELECT COUNT(*) FROM bot_review_receipts').pluck().get()).toBe(0);expect(readdirSync(f.dir)).toEqual([]);expect(projectCommands).toBe(0);expect(nativeLaunchRequests).toBe(0);
      const actual={scope:'actual SQLite Work/plan/attempt/host document + original M14 terminal/admission authority; explicitly controlled synthetic native process/scope only',noNativeSupplier:true,noProjectCommand:true,teamMembers:f.team.members.map(x=>({id:x.id,review:x.revision.review})),workId:f.work.id,workRunId:f.runId,workState:current.run?.state,planId:hostRun.plan.id,memberId:f.leader.id,taskId,privateLead:claim,requestBeforeTerminalRejected:true,initialDirectAttempt:attempt.id,actualTerminal:terminal.identity,terminalReceiptId:terminal.receiptId,terminalDigest:terminal.digest,attemptFinal:{state:settled.state,settledAt:settled.settled_at,sourceTask:settled.source_task_id,sourceRun:settled.source_run_id,sourceTurn:settled.source_turn_id,targetTask:settled.agent_task_id,targetRun:settled.agent_run_id,targetTurn:settled.agent_turn_id,delegation:settled.delegation_id},physicalArtifact:{ref:doc.ref,sha256:createHash('sha256').update(opened.markdown).digest('hex'),resultText:'Actual fixture text for result'},hostDocumentEvidence:{operationRef:verified.operationRef,proof:verified.proof,registeredId:registered.id},quality:{nodeState:gate.status,validation:gate.validation,ready:ready.ready},admission:{id:released.id,state:released.state,budgetOperationId:released.budgetOperationId,drain:released.drain},taskTurns:agentTurns,actualNewTerminalLinkedFollowups:follow,events:workEvents.map(e=>({...e,payload:JSON.parse(e.payload_json),payload_json:undefined})),originalDeliveryRequests:workEvents.filter(e=>e.kind==='work-delivery-requested').length,originalDeliveryVerified:workEvents.filter(e=>e.kind==='work-delivery-verified').length,expected:'one original same-Task durable nonhuman closure notification after verified direct source terminal; without issuing any additional real native run in this controlled test'};
      const evidencePath=process.env.WY_DIRECT_CLOSURE_RED_EVIDENCE;if(evidencePath){expect(evidencePath.startsWith('/private/tmp/willyou-dev41-a005-b022-')).toBe(true);writeFileSync(evidencePath,JSON.stringify(actual,null,2)+'\n');}
      // This exact missing closure notification is the intended regression RED (never weaken the true terminal/Gate preconditions above).
      expect(follow).toHaveLength(1);
      expect(['system','notification']).toContain(follow[0].source_kind);expect(follow[0].task_id).toBe(taskId);expect(follow[0].status).toBe('accepted');expect(follow[0].run_id).toBeNull();
      const linkage=follow[0].client_input_id+' '+follow[0].input_ref+' '+JSON.stringify(workEvents.filter(e=>e.seq>Number(f.db.prepare("SELECT seq FROM bot_work_events WHERE work_run_id=? AND kind='native-terminal-verified' ORDER BY seq DESC LIMIT 1").pluck().get(f.runId))));
      expect(linkage.includes(turn.turn_id)||linkage.includes(terminal.receiptId)||linkage.includes(attempt.id)).toBe(true);
      expect(current.run?.state).not.toBe('delivered'); // actual new original follow-up has not issued/terminated in this fixture
    }finally{await runtime.close();await delegations.close();await runs.closeAll();}
  });
});
