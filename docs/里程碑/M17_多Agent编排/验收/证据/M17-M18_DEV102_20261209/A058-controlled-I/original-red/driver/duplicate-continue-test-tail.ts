// Focused ordinary operation red: the same trusted local-user intent remains
// idempotent with its original key; an already-running Work must not get an
// extra lead system turn when a normal UI repeats Continue with a new key and
// its now-current version. Only a local inert controlled carrier may issue.
it('A058 repeat ordinary Continue on running Work via current trusted controller must not advance twice',async()=>{
 const f=fixture({retain:true});await f.qualify();expect(f.count('bot_native_profile_probes')).toBe(0);
 // Actual production accepted Work, exact child accepted but never issued.
 // Reuse only the previously audited local carrier pre-issue holding seam.
 const originalKick=f.tasks.kick.bind(f.tasks);
 const hold=vi.spyOn(f.tasks,'kick').mockImplementation(id=>{if(f.actors.hostBindingForTask(id)?.binding.node_key==='one')return;return originalKick(id);});
 const W=await holdNewWork(f,'W1');expect(safeNever(f,W.childTaskId,W.turnId)).toBeTruthy();
 const controller=getWorkDecision(f),state=()=>f.plans.hostRun(W.runId).run,w=f.works.getWork(W.scope);
 const fixedReason='Explicitly continue the same one controlled private document Work; no additional task or side effect.';
 const decisionArgs=(action:'pause'|'continue',reason=fixedReason)=>({projectId:W.scope.projectId,teamId:W.scope.teamId,workId:W.workId,workRunId:W.runId,clientRequestId:randomUUID(),expectedVersion:state().version,action,reason});
 // This focused regression uses a genuine ordinary pause/continue, not a
 // fabricated restart row. Original physical restart was separately verified
 // in DEV67/99. Do not call recovery inside an already-running host.
 const pauseInput=decisionArgs('pause','Pause only the original known unsent synthetic child');const paused=controller(pauseInput);expect(paused.state).toBe('paused');expect(state().state).toBe('paused');
 expect(compareKey(safeNever(f,W.childTaskId,W.turnId))).toEqual(W.originalKey);hold.mockRestore();
 const first=decisionArgs('continue');const receipt=controller(first);expect(receipt.state).toBe('running');expect(state().state).toBe('running');
 const child=await f.actualStarted(W.childTaskId),lead=await f.actualStarted(W.leadTaskId);expect(child.turnId).toBe(W.turnId);expect(compareKey(fullTurn(f,child.turnId))).toEqual(W.originalKey);
 expect(f.store.turn(lead.turnId)).toMatchObject({status:'started',source_kind:'system',client_input_id:'bot-continue:'+receipt.id});
 const leadContinuations=()=>plainRows(f,"SELECT turn_id,task_id,client_input_id,source_kind,status,run_id,native_turn_id,started_at,ended_at FROM agent_turns WHERE task_id=? AND client_input_id LIKE 'bot-continue:%' ORDER BY rowid",W.leadTaskId) as any[];
 const summary=()=>({state:state().state,version:state().version,decisions:decisions(f,W.runId),leadContinuations:leadContinuations(),originalChild:compareKey(fullTurn(f,W.turnId)),childStatus:f.store.turn(W.turnId)?.status,attempt:f.attempts.row(W.attemptId),childRuns:runRows(f,W.childTaskId),leadRuns:runRows(f,W.leadTaskId),admission:f.admission(w,W.childTaskId,W.turnId),budget:f.budget.summary(W.workId),controlledIssuedTurns:f.instances.reduce((total,i)=>total+i.turns.length,0),safety:{persistedNativeProbe:f.count('bot_native_profile_probes'),providers:f.count('ai_providers'),secrets:f.count('app_secrets'),actualApp:0,actualProvider:0,actualNativeSpawn:0}});
 const once=summary();expect(once.leadContinuations).toHaveLength(1);expect(once.decisions).toHaveLength(2);expect(once.admission).toMatchObject({id:W.admission.id,sequence:W.admission.sequence,budgetOperationId:W.budget!.id,state:'claimed'});expect(once.budget.operations.find((x:any)=>x.id===W.budget!.id)?.state).toBe('issued');
 // Exact original input key replay is a legitimate repeated operation and
 // must return the original receipt; don't invent another business input.
 const replay=controller(first);expect(replay).toEqual(receipt);await new Promise(r=>setTimeout(r,100));const sameKey=summary();expect(sameKey.leadContinuations).toEqual(once.leadContinuations);expect(sameKey.decisions).toEqual(once.decisions);expect(sameKey.controlledIssuedTurns).toBe(once.controlledIssuedTurns);expect(sameKey.originalChild).toEqual(once.originalChild);expect(sameKey.budget.operations).toEqual(once.budget.operations);
 record(f,'A058-01-first-and-same-key-repeat',{scope:'Local controlled I, no restart/actual provider',originalWork:W,pauseInput,paused,firstInput:first,firstReceipt:receipt,sameKeyReplayReceipt:replay,first:once,sameKeyRepeat:sameKey});
 // Same UI action after the renderer receives the latest running version:
 // its actual onClick creates a fresh newId() and exact current version.
 // Test only one such ordinary trusted operation on this synthetic Work.
 expect(state().state).toBe('running');const second=decisionArgs('continue');expect(second.reason).toBe(first.reason);expect(second.clientRequestId).not.toBe(first.clientRequestId);expect(second.expectedVersion).toBe(receipt.version);
 let secondReceipt:ReturnType<typeof f.control.decide>|null=null,secondError:string|null=null;try{secondReceipt=controller(second);}catch(e){secondError=e instanceof Error?e.message:String(e);}
 await new Promise(r=>setTimeout(r,100));const fresh=summary();expect(fresh.originalChild).toEqual(once.originalChild);expect(fresh.childRuns).toEqual(once.childRuns);expect(fresh.childStatus).toBe('started');expect(fresh.attempt.id).toBe(W.attemptId);expect(f.count('bot_native_profile_probes')).toBe(0);
 const redundant=secondReceipt?fresh.leadContinuations.find(x=>x.client_input_id==='bot-continue:'+secondReceipt!.id&&x.turn_id!==lead.turnId):undefined;
 const red=!!redundant;const observed={caseId:'M17-A058',scope:'Actual trusted controller / WorkControl / WorkRuntime / AgentTaskService / SQLite with in-memory single-use test qualification and inert controlled carrier, not native or provider',firstInput:first,firstReceipt:receipt,secondUIEquivalentInput:second,secondReceipt,secondError,firstAndReplayStable:true,firstControlledLead:lead,firstControlledChild:child,afterNewKey:fresh,redundantLeadTurn:redundant??null,observedExtraDurableTurn:red,actualOriginalChildUnchanged:true,additionalActualProviderCalls:0};
 record(f,'A058-02-fresh-key-observation',observed);
 let redundantIssue:any=null;
 // Close original controlled lead normally. If the product persisted a
 // redundant ordinary continuation, merely observe the worker's natural
 // next inherited queue turn (no extra tool or business dispatch by test).
 await f.finish(W.leadTaskId,'Own controlled first continue carrier complete.');
 await wait(()=>expect(f.admission(w,W.leadTaskId,lead.turnId)?.state).toBe('released'));
 if(redundant){
  expect(redundant.status).toBe('accepted');expect(redundant.run_id).toBeNull();expect(redundant.native_turn_id).toBeNull();expect(redundant.started_at).toBeNull();
  await wait(()=>{expect(f.runs.runForTask(W.leadTaskId)?.turnId).toBe(redundant.turn_id);expect(f.store.turn(redundant.turn_id)?.status).toBe('started');});
  const actualExtra=f.source(W.leadTaskId);const extraAdmission=f.admission(w,W.leadTaskId,actualExtra.turnId);expect(extraAdmission?.state).toBe('claimed');const extraBudget=budgetOp(f,w,W.leadTaskId,actualExtra.turnId);expect(extraBudget?.state).toBe('issued');const afterIssue=summary();expect(afterIssue.controlledIssuedTurns).toBe(once.controlledIssuedTurns+1);expect(afterIssue.originalChild).toEqual(once.originalChild);expect(afterIssue.childRuns).toEqual(once.childRuns);
  redundantIssue={actualExtra,extraAdmission,extraBudget,afterIssue,controlNoAdditionalChildDispatch:true,actualProviderCalls:0,actualOSNativeSpawns:0,actualControlledDriverStartObserved:true};record(f,'A058-03-extra-controlled-issue',redundantIssue);
  // No host tools are called in the redundant continuation. Finish its own
  // inert carrier only and retain both original receipts for audit.
  await f.finish(W.leadTaskId,'Redundant controlled text notice observed; no new business effect or tool call.');await wait(()=>expect(f.admission(w,W.leadTaskId,actualExtra.turnId)?.state).toBe('released'));
 }
 // Close the intended original child through its exact already-authorized
 // benign document, verification, original notification and delivery. This
 // is isolated test resource closure, not extra acceptance credit.
 const v=await afterVersion(f,child.taskId,W.attemptId,'Count: 17');await f.finish(child.taskId,'Own original exact synthetic child document finished.');const a=await waitSettled(f,w,W.attemptId,'completed');expect(a.agent_turn_id).toBe(W.turnId);expect(f.quality.deliveryReadiness(W.runId).ready).toBe(true);
 const notice=await observeNotice(f,W.leadTaskId,'result-'+W.agentAttemptId);await f.readAll(W.leadTaskId);const delivery=await f.call(W.leadTaskId,'wy_work_request_delivery',{clientRequestId:'a058-only-original-local-close-'+randomUUID(),summary:'Only the original approved private synthetic document has completed.'});expect(delivery.state).toBe('awaiting-original-drain');await f.finish(W.leadTaskId,'Own original controlled Work complete.');await wait(()=>expect(state().state).toBe('delivered'));
 for(const id of [W.leadTaskId,W.childTaskId]){const active=f.runs.runForTask(id);if(active){expect(active.turnId).toBeNull();await f.runs.close(active.runId);}}
 await wait(()=>expect(safeReadAllCounts(f)).toEqual({nativeActive:0,openUnknownTurns:0,queuedUnknownAdmissions:0,nonterminalWorkRuns:0,pendingPrepared:0,queuedDelegations:0,nativeProbe:0,providers:0,secrets:0,directoryQueue:0}));expect(compareKey(fullTurn(f,W.turnId))).toEqual(W.originalKey);expect(f.attempts.listInternal(W.runId)).toHaveLength(1);expect(f.count('agent_delegations')).toBe(1);
 record(f,'A058-04-controlled-closure-and-verdict',{caseId:'M17-A058',scope:'Focused local I ordinary repeated Continue defect only; App E/S and F3 genuine Native qualification remain absent',firstAndSameKeyPassed:true,secondOrdinaryNewKey:second,secondReceipt,secondError,extraDurableLeadTurn:redundant??null,extraControlledIssue:redundantIssue,actualOriginalChildKey:compareKey(fullTurn(f,W.turnId)),oneOriginalChildAttempt:a,oneOriginalChildDocument:v.artifact.ref,resultNotice:notice,finalState:state().state,finalSafety:safeReadAllCounts(f),actualNativeOrProviderCalls:0,actualAppStarts:0,expectedNoExtraLeadTurnOrIssue:true,actualPassed:!red});
 // Keep this as the red original behavior assertion, after the exact own
 // fixture has safely finished. No production change or retry is made.
 expect(red,'Repeated ordinary Continue on already-running Work must not create/issue a second leader system turn').toBe(false);
},110000);
