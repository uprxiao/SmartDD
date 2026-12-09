
describe('A060 original accepted wake preserves common member queue after actual explicit user decision',()=>{
  function a060RunOriginal(){
    const f=admissionFixture(),budget=new BotBudgetService(f.works,new M14ManagedTurnBudget(f.store));
    const selection=f.store.task(f.actor.taskId)!;expect(f.store.updateSelection(f.actor.taskId,{model:'sample',effort:'high'},selection.selection_revision).ok).toBe(true);
    const turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:randomUUID(),text:'Original accepted, never crossed native issue',sourceKind:'system'}).turn;
    f.policies.set(f.actor.taskId,{kind:'private-documents',ready:true});
    const initial=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,budget,'fixture-old-host',f.resource,()=>timestamp);
    const original=initial.tryClaim(f.actor.taskId,turn.turn_id);expect(original.granted).toBe(true);
    const later=f.pending(f.makeWork(),f.leader);
    const pending=initial.tryClaim(later.taskId,later.turnId);expect(pending.granted).toBe(false);expect(pending.admission!.sequence).toBeGreaterThan(original.admission!.sequence);
    const newerOrder=Number(f.db.prepare('SELECT sequence FROM bot_member_queue_order WHERE work_admission_id=?').pluck().get(pending.admission!.id));
    const restored=new BotAdmissionService(f.store,f.queue,f.actors,f.plans,f.attempts,f.quality,budget,'fixture-successor',f.resource,()=>timestamp);
    const control=new BotWorkControl(f.works,f.plans,restored,f.quality,{canContinue:()=>({ready:true,proof:{receiptId:'controlled-explicit-continuation',digest:'c'.repeat(64)}}),verifyCancellation:()=>null,verifyDelivery:()=>null},()=>timestamp);
    expect(control.recoverAtStartup()).toEqual({unknown:1,waiting:1});
    const proof=originalM14NeverIssued(f.store,turn.task_id,turn.turn_id)!;expect(proof.turn.input_ref).toBe(turn.input_ref);
    const op=original.admission!.budgetOperationId!;expect(budget.settle(op,proof.receiptId).state).toBe('cancelled');
    expect(restored.release(turn.task_id,turn.turn_id,proof.receiptId).state).toBe('released');
    expect(restored.tryClaim(turn.task_id,turn.turn_id).granted).toBe(false);
    const current=f.plans.hostRun(f.runId).run;
    control.decide({projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId,clientRequestId:'fifo-original-continue',expectedVersion:current.version,action:'continue',reason:'Explicit continuation of original proven non-issued work'});
    return {f,budget,turn,original,later,pending,newerOrder,restored,proof,op};
  }
  it('an earlier ready rearm must be visible to the ordinary group queue before the old task is kicked',()=>{
    const {f,newerOrder,restored}=a060RunOriginal();
    expect(restored.hasEarlierReady(f.leader.id,newerOrder)).toBe(true);
  });
  it('another ready Work must not steal the slot before the proven original rearm is demanded',()=>{
    const {f,budget,turn,original,later,restored,op}=a060RunOriginal();
    const laterClaim=restored.tryClaim(later.taskId,later.turnId);expect(laterClaim.granted).toBe(false);
    const resumed=restored.tryClaim(turn.task_id,turn.turn_id);
    expect(resumed).toMatchObject({granted:true,admission:{id:original.admission!.id,sequence:original.admission!.sequence,budgetOperationId:op,state:'claimed'}});
    expect(budget.summary(f.work.id).operations).toHaveLength(1);
    expect(f.store.inputForTurn(turn.turn_id)?.input_ref).toBe(turn.input_ref);
  });
});
