// DEV07-A formal supplement. Actual Work services, file-backed SQLite and
// explicit synthetic preflight authority only (no model/native/provider).
describe('M17 A2.0 supplemental launch',()=>{
  it('M17-A012 original scoped key, forged prepare and separate Work',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),input=f.launchInput(w,'formal-key-one'),p=f.launches.prepareWork(input);
    expect(p.state).toBe('prepared');expect(f.launches.prepareWork(input)).toEqual(p);
    expect(f.db.prepare('SELECT id,work_id,client_request_id FROM bot_launch_preparations WHERE id=?').get(p.prepareId)).toEqual({id:p.prepareId,work_id:w.id,client_request_id:input.clientRequestId});
    expect(()=>f.launches.prepareWork({...input,plan:{...input.plan,digest:'0'.repeat(64)}})).toThrow('其他意图');
    expect(()=>f.launches.acceptWork({...f.settle(w,p),prepareId:randomUUID()})).toThrow('身份或意图');
    expect(()=>f.launches.acceptWork({...f.settle(w,p),intentDigest:'0'.repeat(64)})).toThrow('身份或意图');
    const other=f.confirm(f.newWork()); // same content, genuinely independent Work
    expect(()=>f.launches.getLaunchReceipt({...f.scope(other),clientRequestId:input.clientRequestId})).toThrow('其他 Work');
    expect(()=>f.launches.acceptWork({...f.settle(w,p),...f.scope(other)})).toThrow('其他 Work');
    expect(()=>f.launches.getLaunchReceipt({...f.scope(w),origin:f.task,clientRequestId:input.clientRequestId})).toThrow('原入口');
    const q=f.launches.prepareWork(f.launchInput(other,'formal-key-two'));
    expect(q.state).toBe('prepared');expect(q.prepareId).not.toBe(p.prepareId);
    expect(f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:input.clientRequestId})).toEqual(p);
    expect(f.count('bot_launch_preparations')).toBe(2);expect(f.count('bot_work_runs')).toBe(0);expect(f.count('capability_runs')).toBe(0);
    console.info('M17-A012-data',JSON.stringify({first:{work:w.id,key:p.clientRequestId,prepare:p.prepareId,intent:p.intentDigest},second:{work:other.id,key:q.clientRequestId,prepare:q.prepareId,intent:q.intentDigest},runs:0}));
  });
  it('M17-A013 overlapped two SQLite accept transactions, precommit rollback and original lost reply',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w,'formal-overlap'),p=f.launches.prepareWork(d),second=f.reopen();
    second.connection.pragma('busy_timeout=0');let attempted=false;
    // Actual separate connections: the second accept attempts BEGIN while the
    // first has already written the Run and is still in its transaction.
    f.proof.overlap=()=>{attempted=true;expect(()=>second.launches.acceptWork(f.settle(w,p))).toThrow(/locked|busy/i);};
    const accepted=f.launches.acceptWork(f.settle(w,p));f.proof.overlap=undefined;
    expect(attempted).toBe(true);expect(accepted.state).toBe('accepted');
    expect(second.launches.acceptWork(f.settle(w,p))).toEqual(accepted);
    expect(f.count('bot_work_runs')).toBe(1);expect(f.count('bot_team_execution_snapshots')).toBe(1);expect(f.count('fixture_admissions')).toBe(1);expect(f.count('capability_runs')).toBe(0);
    const g=fixture(),w2=g.confirm(g.newWork()),d2=g.launchInput(w2,'formal-rollback'),p2=g.launches.prepareWork(d2),eventsBefore=g.count('bot_work_events');
    g.proof.throwAccept=true;expect(()=>g.launches.acceptWork(g.settle(w2,p2))).toThrow('fixture rollback');
    for(const table of ['bot_work_runs','bot_team_execution_snapshots','fixture_admissions','capability_runs','agent_turns'] as const)expect(g.count(table)).toBe(0);
    expect(g.count('bot_work_events')).toBe(eventsBefore);expect(g.launches.getLaunchReceipt({...g.scope(w2),clientRequestId:d2.clientRequestId})).toEqual(p2);
    g.proof.throwAccept=false;
    // Simulate transport losing a committed service response, not lost native effect.
    expect(()=>{g.launches.acceptWork(g.settle(w2,p2));throw new Error('fixture committed response lost');}).toThrow('committed response lost');
    const reopened=g.reopen(),original=reopened.launches.getLaunchReceipt({...g.scope(w2),clientRequestId:d2.clientRequestId});
    expect(original?.state).toBe('accepted');expect(reopened.launches.acceptWork(g.settle(w2,p2))).toEqual(original);
    expect(()=>reopened.launches.prepareWork({...d2,clientRequestId:'not-an-alternate-key'})).toThrow('终结拒绝收据');
    expect(g.count('bot_work_runs')).toBe(1);expect(g.count('fixture_admissions')).toBe(1);
    const h=fixture(),w3=h.confirm(h.newWork()),live=new BotLaunchService(h.works,h.teams),rejected=live.prepareWork(h.launchInput(w3,'formal-blocked'));
    expect(rejected.state).toBe('rejected');expect(h.count('bot_work_runs')).toBe(0);
    console.info('M17-A013-data',JSON.stringify({overlap:{prepare:p.prepareId,receipt:accepted.receipt?.id,run:accepted.run?.id,otherConnectionBusy:attempted},rollbackThenLost:{prepare:p2.prepareId,receipt:original?.receipt?.id,run:original?.run?.id},rejected:rejected.prepareId}));
  });
});

// Actual default production authority (none), so this verifies original key and
// origin even when native preflight correctly blocks; not a fabricated legal
// native preparation.
it('M17 A2.0 supplemental M17-A012 default production fail-closed preflight still preserves the exact key and independent Work identities',()=>{
  const f=fixture(),live=new BotLaunchService(f.works,f.teams),w=f.confirm(f.newWork()),d=f.launchInput(w,'actual-default-one'),p=live.prepareWork(d);
  expect(p.state).toBe('rejected');expect(p.receipt?.reason).toBe('preflight-blocked');expect(p.prepareId).toBeTruthy();expect(live.prepareWork(d)).toEqual(p);
  expect(()=>live.prepareWork({...d,plan:{...d.plan,digest:'0'.repeat(64)}})).toThrow('其他意图');expect(()=>live.acceptWork({...f.settle(w,p),prepareId:randomUUID()})).toThrow('身份或意图');
  const independent=f.confirm(f.newWork());expect(()=>live.getLaunchReceipt({...f.scope(independent),clientRequestId:d.clientRequestId})).toThrow('其他 Work');
  expect(()=>live.acceptWork({...f.settle(w,p),...f.scope(independent)})).toThrow('其他 Work');
  const next=live.prepareWork(f.launchInput(independent,'actual-default-two'));expect(next.prepareId).not.toBe(p.prepareId);expect(next.state).toBe('rejected');
  expect(live.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId})).toEqual(p);expect(f.count('bot_launch_preparations')).toBe(2);expect(f.count('bot_work_runs')).toBe(0);expect(f.count('capability_runs')).toBe(0);
  console.info('M17-A012-default-data',JSON.stringify({first:p.prepareId,second:next.prepareId,terminal:p.receipt?.reason,runs:0,authority:'default production fail-closed'}));
});
