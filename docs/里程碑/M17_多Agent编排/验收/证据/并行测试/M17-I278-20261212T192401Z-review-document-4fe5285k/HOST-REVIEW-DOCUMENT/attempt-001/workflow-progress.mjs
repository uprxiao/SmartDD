import assert from 'node:assert/strict';
import { setTimeout as pause } from 'node:timers/promises';
import { id } from './review-proof.mjs';

const key=value=>{assert.match(value,id);return "'"+value+"'";};
export const terminalPlanning=new Set(['completed','failed','unknown','interrupted','canceled']);
export const workBudgetMs=25*60*1000;
export function signalSql(workId,taskId) {
  const work=key(workId);
  const task=taskId?key(taskId):'NULL';
  const taskScope='SELECT task_id FROM bot_work_actor_bindings WHERE work_id='+work+
    ' UNION SELECT agent_task_id FROM bot_execution_attempts WHERE work_id='+work+
    ' UNION SELECT '+task;
  return `WITH scoped AS (${taskScope})
    SELECT (SELECT max(seq) FROM bot_work_events WHERE work_id=${work}) workSeq,
           (SELECT max(rowid) FROM bot_plan_revisions WHERE work_id=${work}) planRow,
           (SELECT max(rowid) FROM agent_items WHERE task_id IN (SELECT task_id FROM scoped)) itemRow,
           (SELECT count(*) FROM capability_runs WHERE task_id IN (SELECT task_id FROM scoped) AND ended_at IS NULL) nativeOpen,
           (SELECT count(*) FROM agent_turns WHERE task_id IN (SELECT task_id FROM scoped) AND status='started') started,
           (SELECT count(*) FROM agent_turns WHERE task_id IN (SELECT task_id FROM scoped) AND ended_at IS NOT NULL) terminalCount`;
}
export async function waitForProgress(options) {
  const {read,done,readSignal,label,deadline,idleMs=150000,now=Date.now,sleep=pause,record=()=>{}}=options;
  assert(Number.isFinite(deadline)&&idleMs>0);
  let idleUntil=Math.min(deadline,now()+idleMs),signalKey,nextSignal=0;
  while(now()<idleUntil) {
    const latest=await read();
    const time=now();
    if(time>=deadline)break;
    if(done(latest))return latest;
    if(time>=nextSignal) {
      nextSignal=time+1800;
      const signal=await readSignal(latest);
      assert(Array.isArray(signal)&&signal.length===1);
      const updated=JSON.stringify(signal);
      if(signalKey!==updated) {
        signalKey=updated;
        idleUntil=Math.min(deadline,time+idleMs);
        record({label,at:time,signal:signal[0]});
      }
    }
    await sleep(Math.min(450,Math.max(1,idleUntil-now())));
  }
  throw Error(label+(now()>=deadline?' exhausted the shared 25-minute workflow bound':' had no new exact workflow activity')+'; original input and receipts preserved.');
}
export async function waitForOriginalPlanning({wait,planRead,planning,recordRejected}) {
  let originalTaskId,originalTurnId;
  const seen=new Set();
  const sampled=await wait(async()=>{
    const status=await planning();
    if(status.taskId) {
      originalTaskId??=status.taskId;
      assert.equal(status.taskId,originalTaskId,'original planning Task cannot be replaced');
    }
    if(status.originalTurn?.id) {
      originalTurnId??=status.originalTurn.id;
      assert.equal(status.originalTurn.id,originalTurnId,'one original planning turn');
    }
    const proposal=await planRead();
    const latest=proposal.latest;
    if(originalTurnId&&latest?.state==='rejected'&&!seen.has(latest.id)) {
      assert.equal(latest.source?.turnId,originalTurnId);
      assert.match(latest.id,id);
      seen.add(latest.id);
      recordRejected(latest);
    }
    return {status,proposal};
  },x=>terminalPlanning.has(x.status.originalTurn?.status),'same original planning turn reached a real terminal state');
  return {...sampled,originalTaskId,originalTurnId,retainedRejectedIds:[...seen]};
}
