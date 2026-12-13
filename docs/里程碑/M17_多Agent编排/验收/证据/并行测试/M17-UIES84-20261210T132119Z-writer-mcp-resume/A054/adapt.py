from pathlib import Path
p=Path(__file__).resolve().parent
source=(p/'original-fixture.ts').read_text()
source=source.replace("import {execFileSync,spawn,type ChildProcessWithoutNullStreams} from 'node:child_process';",
    "import {execFileSync} from 'node:child_process';")
source=source.replace("  const root=mkdtempSync(join(tmpdir(),'wy-plan-'));roots.push(root);",
    "  const base=realpathSync(tmpdir());\n  expect(base).toMatch(/^\\/private\\/tmp\\/willyou-a054-unknown-fifo\\.[A-Za-z0-9]+\\/scratch$/);\n  const root=mkdtempSync(join(base,'wy-plan-'));roots.push(root);")
source=source.replace("A054 observes physical drain, same-A FIFO across three accepted Work, and independent failure before same-task rework",
    "A054 keeps an issued unknown Work in its original member and directory slot, then resumes exact FIFO before same-task rework")
start=source.index('  type Close={')
end=source.index('  type Pending=',start)
source=source[:start]+'''  // Only the transport/drain observation is controlled. No OS process is
  // launched. The host store, queue, admission, claims and settlement stay real.
  type Close={code:0;signal:null;when:string};
  type Carrier={label:string;pid:number;close:Close|null};
  const carriers:Carrier[]=[];
  async function createCarrier(label:string,cwd:string){
    const controlled:Carrier={label,pid:800000+carriers.length+1,close:null};
    carriers.push(controlled);
    observe(label+' controlled owner attached',{identity:controlled.pid,cwd});
    return controlled;
  }
  const close=async(c:Carrier)=>{
    if(!c.close){
      c.close={code:0,signal:null,when:new Date().toISOString()};
      observe(c.label+' controlled owner drained',{identity:c.pid,...c.close});
    }
    return c.close;
  };
''' + source[end:]
source=source.replace("    const a2=await issue(p2),p3=dispatch(three,'one',f.author);",
    "    const a2=await issue(p2,true),p3=dispatch(three,'one',f.author);")
start=source.index('    const siblingTerminal=await settle(a2);')
end=source.index('    const attemptedCut=claim(redo);',start)
source=source[:start]+'''    // A sibling's native turn began, but no actual result was returned. Its
    // old claim and queue cannot be released by a trusted-but-wrong receipt
    // or by a partial drain, even after B's independent FAIL made rework ready.
    admissions.markUnknown(a2.taskId,a2.turnId,'controlled original response lost');
    f.store.endTurn(a2.turnId,'unknown','RUN_ENDED');
    const siblingTerminal=originalM14TurnTerminal(f.store,a2.taskId,a2.turnId)!;
    expect(siblingTerminal.identity).toMatchObject({taskId:a2.taskId,turnId:a2.turnId,runId:a2.runId,status:'unknown'});
    expect(f.attempts.settleTerminal(a2.attemptId)).toMatchObject({state:'unknown'});
    expect(f.attempts.row(a2.attemptId)).toMatchObject({state:'unknown',settled_at:null});
    expect(life.terminal(f.attempts.row(a2.attemptId),{task_id:a2.taskId,run_id:a2.runId,turn_id:a2.turnId,status:'unknown'})).toBe(false);
    expect(budget.settle(a2.budgetOperationId,siblingTerminal.receiptId)).toMatchObject({state:'unknown',usage:{outcome:'unknown',tokens:null,chargedMicros:null}});
    const siblingBudgetBefore=budget.summary(two.w.id);
    expect(siblingBudgetBefore).toMatchObject({pending:false,unknownOperations:1,usedManagedTurns:1});
    expect(admissions.activeForMember(f.author.id)).toMatchObject({input:{taskId:a2.taskId,turnId:a2.turnId},state:'unknown'});
    const pendingThreeBefore=claim(p3),pendingReworkBefore=claim(redo);
    for(const item of [pendingThreeBefore,pendingReworkBefore]){
      expect(item).toMatchObject({granted:false,admission:{state:'queued',reason:'stable-member-busy-or-unknown',budgetOperationId:null}});
    }
    expect(queue.get(a2.queueId!)?.state).toBe('active');
    expect(()=>admissions.release(a2.taskId,a2.turnId,terminal.receiptId)).toThrow('exact observed original terminal');
    expect(()=>admissions.release(a2.taskId,a2.turnId,siblingTerminal.receiptId)).toThrow('仍未安全收口');
    await close(a2.main);f.store.finishRun(a2.runId,a2.taskId,'stopped',null);
    expect(()=>admissions.release(a2.taskId,a2.turnId,siblingTerminal.receiptId)).toThrow('仍未安全收口');
    expect(claim(p3).granted).toBe(false);expect(claim(redo).granted).toBe(false);
    expect(queue.forTask(p3.taskId)).toBeUndefined();expect(queue.forTask(redo.taskId)).toBeUndefined();
    expect(queue.get(a2.queueId!)?.state).toBe('active');
    await close(a2.business!);
    const siblingRelease=admissions.release(a2.taskId,a2.turnId,siblingTerminal.receiptId);
    expect(siblingRelease).toMatchObject({state:'released',drain:{originalReceiptId:siblingTerminal.receiptId,actualQueueReleased:true}});
    expect(queue.get(a2.queueId!)?.state).toBe('released');
    expect(claim(p2).granted).toBe(false);
    expect(()=>admissions.beforeNativeIssue(a2.taskId,a2.turnId,a2.runId)).toThrow('真实回合尚无完整成员准入');
    expect(budget.summary(two.w.id)).toEqual(siblingBudgetBefore);
    expect(f.attempts.row(a2.attemptId)).toMatchObject({state:'unknown',settled_at:null});
    expect(f.quality.deliveryReadiness(two.runId).ready).toBe(false);
    const onlyOnce=f.db.prepare("SELECT count(*) FROM bot_work_events WHERE work_id=? AND kind='native-turn-issue-authorized' AND causation_id=?")
      .pluck().get(two.w.id,a2.admissionId);
    expect(onlyOnce).toBe(1);
    const unknownSibling={taskId:a2.taskId,turnId:a2.turnId,runId:a2.runId,attemptId:a2.attemptId,
      workId:two.w.id,admissionId:a2.admissionId,budgetOperationId:a2.budgetOperationId,receiptId:siblingTerminal.receiptId,
      receiptDigest:siblingTerminal.digest,pendingThreeBefore:pendingThreeBefore.admission,pendingReworkBefore:pendingReworkBefore.admission,
      release:siblingRelease,originalIssueCount:onlyOnce,budgetUnknown:siblingBudgetBefore.unknownOperations,
      archiveTurnStatus:f.store.turn(a2.turnId)?.status,archiveAttemptStatus:f.attempts.row(a2.attemptId).state};
''' + source[end:]
source=source.replace("expect(siblingBudgetBefore).toMatchObject({pending:false,unknownOperations:1,usedManagedTurns:1});",
    "expect(siblingBudgetBefore).toMatchObject({unknownOperations:1,usedManagedTurns:1});")
source=source.replace("    writeFileSync(join(evidenceDir,'result.json'),JSON.stringify({",
    """    const stateFile=join(f.root,'state.sqlite');
    const checkoutView={projectIdentity:directoryIdentity(physicalRoot,[physicalRoot]).identity,queueEmpty:true};
    f.db.close();
    const readOnly=new Database(stateFile,{readonly:true,fileMustExist:true});
    let closedAudit:unknown;
    try{
      expect(readOnly.pragma('quick_check',{simple:true})).toBe('ok');
      expect(readOnly.pragma('foreign_key_check')).toEqual([]);
      const past=readOnly.prepare(`SELECT t.status turnStatus,a.state attemptState,a.settled_at attemptSettledAt,
          m.state admissionState,b.state budgetState,q.state directoryQueueState,json_extract(b.usage_json,'$.tokens') tokens,
          json_extract(b.usage_json,'$.originalReceiptId') originalReceiptId
        FROM agent_turns t JOIN bot_execution_attempts a ON a.agent_turn_id=t.turn_id
        JOIN bot_admissions m ON m.turn_id=t.turn_id JOIN bot_budget_operations b ON b.id=m.budget_operation_id
        JOIN agent_directory_queue q ON q.run_id=t.run_id WHERE t.turn_id=?`).get(a2.turnId);
      expect(past).toEqual({turnStatus:'unknown',attemptState:'unknown',attemptSettledAt:null,
        admissionState:'released',budgetState:'unknown',directoryQueueState:'released',tokens:null,originalReceiptId:siblingTerminal.receiptId});
      const sameAuthor=readOnly.prepare(`SELECT r.task_id,r.binding_id,r.generation,a.id,a.previous_attempt_id,a.delegation_id,o.sequence
        FROM bot_execution_attempts a JOIN capability_runs r ON r.run_id=a.agent_run_id
        JOIN bot_admissions m ON m.turn_id=a.agent_turn_id JOIN bot_member_queue_order o ON o.work_admission_id=m.id
        WHERE a.id IN (?,?) ORDER BY o.sequence`).all(a1.attemptId,aRework.attemptId);
      expect(sameAuthor).toMatchObject([{task_id:a1.taskId,binding_id:a1.bindingId,generation:1,delegation_id:a1.delegationId},
        {task_id:a1.taskId,binding_id:a1.bindingId,generation:2,previous_attempt_id:a1.attemptId,delegation_id:a1.delegationId,sequence:originalSequence.rework}]);
      const queueAfter=readOnly.prepare(`SELECT COUNT(*) FROM agent_directory_queue WHERE state IN ('accepted','active')`).pluck().get();
      expect(queueAfter).toBe(0);
      closedAudit={isolatedWriterDbClosed:!f.db.open,quickCheck:'ok',foreignKeyViolations:0,past,sameAuthor,queueAfter};
    } finally {readOnly.close();}
    writeFileSync(join(evidenceDir,'result.json'),JSON.stringify({""")
source=source.replace("processBoundary:'direct owned inert /bin/cat with actual echo and close; no model, native driver or OS descendant scan'",
    "processBoundary:'In-process inert carrier supplies controlled observations only; no spawned process, no model, native driver, or OS descendant scan'")
source=source.replace("      processAndReceiptTimeline:watched,actualDirectoryQueue:",
    "      runnerPid:process.pid,closedAudit,unknownSibling,checkoutView,processAndReceiptTimeline:watched,actualDirectoryQueue:")
source=source.replace("    for(const c of carriers){if(!c.process.stdin.destroyed)c.process.stdin.end();}\n    await Promise.all(carriers.map(c=>bounded(c.closed,c.label)));",
    "    for(const c of carriers)await close(c);")
assert 'spawn(' not in source
(p/'source/src/main/core/bots/a054-unknown-fifo.private.test.ts').write_text(source)
