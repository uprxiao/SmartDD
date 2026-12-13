
const out='/private/tmp/willyou-a033-lifecycle.boWX9JfH/evidence';
const unused=<T extends object>(label:string)=>new Proxy({},{get(_obj,key){throw Error('External '+label+': '+String(key));}}) as T;

it('A033/B040: pre-fix host rejects same-V1 BLOCKED independent reviewer even with exact released M14 terminal and notification',()=>{
  const f=executionFixture(),authorAttempt=f.reserve('one'),author=f.childFor(authorAttempt.id,f.author);
  const candidate=f.publish(authorAttempt.id,author);
  f.validation(authorAttempt.id,author,candidate.ref);f.finish(authorAttempt.id,author);
  const review=f.reserve('review'),id=review.id,owner='a033-local-authorized-admission';
  const lead={taskId:f.actor.taskId,runId:f.actor.runId,turnId:f.actor.turnId};
  expect(f.attempts.beginDispatch(lead,id).mayIssueNative).toBe(true);
  const old=f.attempts.row(id);
  const privateWorkspaces=new BotPrivateWorkspaceService(join(realpathSync(f.root),'review-private-attempts'),f.db,f.attempts,f.plans);
  const workspace=privateWorkspaces.prepare(old);
  const taskId=f.store.createTask({projectId:'project',dirId:null,cwd:workspace.path,parentTaskId:f.actor.taskId,title:'Exact independent reviewer',
    selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
  const delegationId=randomUUID(),agentAttemptId=randomUUID(),now='2026-12-07T05:12:00.000Z';
  const turn=f.store.acceptTurn({taskId,clientInputId:'delegate-'+agentAttemptId,text:'Review the exact frozen author V1',sourceKind:'delegation'}).turn;
  f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,'write',?,'queued',?,?)")
    .run(delegationId,f.actor.taskId,taskId,f.actor.runId,JSON.stringify({managed:true,strategy:'private',privateWorkspace:workspace}),old.request_key,now,now);
  f.db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,1,'initial',?,?,?)")
    .run(agentAttemptId,delegationId,JSON.stringify({sourceKind:'delegation'}),turn.turn_id,now);
  expect(f.attempts.reconcileDelegation(id).actual.taskId).toBe(taskId);
  const queue=new DirectoryQueue(f.store),budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store));
  const resource=new M14BotResourceAuthority(f.store,queue,{
    inspect:(input,observed)=>{
      const p=privateWorkspaces.current(f.attempts.row(input.attemptId!));
      return observed.cwd===p.path?{ready:true,proof:{id:'controlled-local-boundary',digest:botCanonicalDigest(p),
        kind:'private-documents',allowedIdentity:p.identity,immutableInputs:true}}:{ready:false,reason:'Exact private QA root drift'};
    },
    drain:(_input,_proof,_run,receipt)=>({originalReceiptId:receipt,originalDigest:botCanonicalDigest(receipt),nativeSafe:true,
      descendantsSafe:true,businessSafe:true,admissionFrozen:true,actualQueueReleased:true}),
  });
  const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resource);
  const life=new M14AttemptLifecycleAuthority(f.store,queue,admissions);
  const claim=admissions.tryClaim(taskId,turn.turn_id);expect(claim.granted,JSON.stringify(claim)).toBe(true);
  const bindingId=f.store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(taskId),
    state_root:join(f.root,'review-controlled-local-state'),cwd_identity:workspace.path});
  f.store.confirmNative(bindingId,'controlled-local-reviewer');
  const runId=randomUUID();
  f.store.insertRun({runId,taskId,projectId:'project',driverId:'codex-app-server',bindingId,generation:1,
    owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(runId)});
  f.store.attachRunProcess(runId,taskId,1234,null);
  admissions.beforeNativeIssue(taskId,turn.turn_id,runId,{model:'sample',effort:'high',tier:'ask'});
  f.store.dispatchTurn(turn.turn_id,runId);
  f.store.startTurn(turn.turn_id,'controlled-reviewer-turn');
  const child={taskId,runId,turnId:turn.turn_id,bindingId,delegationId,agentAttemptId,ordinal:1};
  const report=f.publish(id,child,'report','review');f.validation(id,child,report.ref);
  const block=f.reviewOutcome(id,child,candidate.ref,report.ref,'BLOCKED');
  expect(block.receipt).toMatchObject({reviewerId:f.reviewer.id,targetVersionId:candidate.ref.versionId,verdict:'BLOCKED'});
  expect(f.quality.failureCycle(candidate.artifactId,'member:'+f.author.id).count).toBe(0);
  const answer=f.store.upsertItem({taskId,runId,turnId:turn.turn_id,nativeKey:'a033-local-reviewer-completion',type:'assistant_message',
    payload:{text:'同一作者 V1 的独立复核受阻；原结果待受权复验。'},terminalState:'completed'});
  f.store.endTurn(turn.turn_id,'completed');f.store.finishRun(runId,taskId,'stopped',null);
  const terminal={task_id:taskId,run_id:runId,turn_id:turn.turn_id,status:'completed'};
  expect(life.terminal(f.attempts.row(id),terminal)).toBe(false);
  const original=originalM14TurnTerminal(f.store,taskId,turn.turn_id)!;expect(original).toBeTruthy();
  // This is the format used by the existing lifecycle fixture. The actual
  // provider and notification producer are outside the controlled adapter.
  f.db.prepare('UPDATE agent_delegations SET result_revision=1 WHERE delegation_id=?').run(delegationId);
  f.db.prepare('UPDATE agent_delegation_attempts SET notified_at=? WHERE attempt_id=?').run(now,agentAttemptId);
  f.store.addHostItem(f.actor.taskId,null,'notification',{sourceKind:'child_result',delegationId,childTaskId:taskId,attemptId:agentAttemptId,
    status:'completed',sourceItemIds:[answer],summary:'Original controlled review callback'});
  admissions.release(taskId,turn.turn_id,original.receiptId);
  expect(life.terminal(f.attempts.row(id),terminal)).toBe(true);
  f.authority.lifecycle=life;
  f.attempts.settleTerminal(id);
  const previous=f.attempts.row(id),eligible=Reflect.get(f.quality,'reattemptAllowed').bind(f.quality);
  expect(life.completed(previous)).toBe(true);
  expect(eligible(previous,'verification-retry')).toBe(true);
  expect(f.attempts.inputs(previous)).toEqual(expect.arrayContaining([expect.objectContaining({kind:'artifact',artifact:candidate.ref})]));
  const proof=admissions.listForWork(f.work.id).find(v=>v.input.taskId===taskId);
  expect(proof).toMatchObject({state:'released',input:{attemptId:id,memberId:f.reviewer.id},runId,
    drain:{originalReceiptId:original.receiptId,nativeSafe:true,descendantsSafe:true,businessSafe:true,admissionFrozen:true,actualQueueReleased:true}});
  const notified=f.db.prepare('SELECT notified_at FROM agent_delegation_attempts WHERE attempt_id=?').pluck().get(agentAttemptId);
  expect(notified).toBe(now);
  const nativeDocument=new NativeDocumentWorkRuntime({store:f.store,attempts:f.attempts,actors:f.actors,works:f.works,teams:f.teams,
    plans:f.plans,runs:unused('native runs'),methods:unused('methods'),budget,profiles:unused('native Profile'),privateLeads:f.privateLeads,
    privateWorkspaces,documentEvidence:f.documentEvidence,businessBusy:()=>false});
  const native=new BotNativeQualification(unused('qualification options'),nativeDocument);
  const host=new BotContextRuntime({store:f.store,works:f.works,teams:f.teams,actors:f.actors,plans:f.plans,attempts:f.attempts,artifacts:f.repo,
    lifecycle:life,admissions,quality:f.quality,runs:unused('native activity')},native.context);
  f.authority.host=host;
  const scope=f.input('review','Verification of the same approved version by the original independent reviewer');
  const action=()=>f.attempts.reserveReattempt(lead,scope,id,'verification-retry');
  const count=()=>Object.fromEntries(['bot_execution_attempts','bot_admissions','agent_delegations','agent_turns','bot_review_receipts'].map(table=>
    [table,f.db.prepare('SELECT count(*) FROM '+table).pluck().get()]));
  const before=count();
  expect(host.authorizeReattempt(previous,'verification-retry')).toBe(false);
  expect(action).toThrow('缺原尝试明确安全终态及受权续接凭据');
  expect(count()).toEqual(before);

  const rollback=(step:()=>void)=>{
    const tag={stop:true};
    try{f.db.transaction(()=>{step();throw tag;}).immediate();}
    catch(error){if(error!==tag)throw error;}
  };
  rollback(()=>{
    expect(f.db.prepare("DELETE FROM agent_events WHERE task_id=? AND event_type='bot.admission.released'").run(taskId).changes).toBe(1);
    expect(life.completed(previous)).toBe(false);
    expect(action).toThrow('缺原尝试明确安全终态及受权续接凭据');
  });
  expect(life.completed(previous)).toBe(true);
  rollback(()=>{
    const changed=randomUUID();
    f.db.pragma('defer_foreign_keys=ON');
    expect(f.db.prepare('UPDATE bot_artifacts SET current_version_id=? WHERE id=?').run(changed,candidate.artifactId).changes).toBe(1);
    expect(eligible(previous,'verification-retry')).toBe(false);
    expect(action).toThrow('缺原尝试明确安全终态及受权续接凭据');
  });
  expect(eligible(previous,'verification-retry')).toBe(true);
  expect(count()).toEqual(before);
  expect(f.db.pragma('foreign_key_check')).toEqual([]);
  expect(f.db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
  expect(f.db.prepare('SELECT count(*) FROM bot_native_profile_probes').pluck().get()).toBe(0);
  const identity={sameWork:f.runId,work:f.work.id,contract:previous.contract_digest,plan:previous.plan_revision_id,attempt:previous.id,
    prior:{taskId,runId,turnId:turn.turn_id,delegationId,agentAttemptId,reviewerId:previous.member_id,
      reviewerRevision:previous.member_revision_id,notified,originalTerminal:original.receiptId,release:proof,
      boundInputs:f.attempts.inputs(previous),author:candidate.authorId,authorV1:candidate.ref,reviewReceipt:block.receipt.id},
    decisions:{currentVersionQuality:true,actualLifecycle:true,malformedDrainLifecycle:false,staleVersionQuality:false,nativeHostReattempt:false},
    failedReservation:'缺原尝试明确安全终态及受权续接凭据',before,after:count()};
  writeFileSync(join(out,'pre-fix-reservation.json'),JSON.stringify(identity,null,2)+'\n',{mode:0o600});
});
