// Exercise the actual plan sealing + actor promotion in the same true SQLite
// admission transaction, with the declared synthetic preflight remainder.
it('M17 A2.0 supplemental M17-A013 actual plan seal, nodes and actor promotion roll back on precommit fault then original only accepts',()=>{
  const f=fixture(),plan=f.submit(f.doc()),d=f.launchInput(plan),prepared=f.replicaLaunch.prepareWork(d);
  expect(plan.state).toBe('validated');expect(prepared.state).toBe('prepared');
  const settle={...f.originScope,clientRequestId:prepared.clientRequestId,prepareId:prepared.prepareId,intentDigest:prepared.intentDigest};
  const originalEventCount=Number(f.db.prepare('SELECT count(*) FROM bot_work_events').pluck().get()),originalTasks=f.count('agent_tasks');
  f.db.exec("CREATE TRIGGER formal_accept_fail BEFORE UPDATE OF state ON bot_launch_preparations WHEN NEW.state='accepted' BEGIN SELECT RAISE(ABORT,'formal controlled commit-boundary rollback'); END");
  expect(()=>f.replicaLaunch.acceptWork(settle)).toThrow('formal controlled commit-boundary rollback');
  expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_plan_nodes')).toBe(0);expect(f.db.prepare('SELECT count(*) FROM bot_team_execution_snapshots').pluck().get()).toBe(0);
  expect(f.db.prepare('SELECT count(*) FROM bot_work_events').pluck().get()).toBe(originalEventCount);
  expect(f.plans.getCurrentPlan(f.scope)).toMatchObject({candidate:{id:plan.id,state:'validated'},sealed:null});expect(f.actors.hostBindingForTask(f.actor.taskId)?.binding.phase).toBe('preparation');
  expect(f.works.getWork(f.originScope).state).toBe('confirmed');expect(f.replicaLaunch.getLaunchReceipt({...f.originScope,clientRequestId:prepared.clientRequestId})).toEqual(prepared);
  f.db.exec('DROP TRIGGER formal_accept_fail');
  const accepted=f.replicaLaunch.acceptWork(settle);expect(accepted.state).toBe('accepted');expect(f.replicaLaunch.acceptWork(settle)).toEqual(accepted);
  expect(f.count('bot_work_runs')).toBe(1);expect(f.count('bot_plan_nodes')).toBe(1);expect(f.count('agent_tasks')).toBe(originalTasks);
  expect(f.plans.getCurrentPlan(f.scope).sealed).toMatchObject({id:plan.id,state:'sealed',workRunId:accepted.run?.id});
  expect(f.actors.hostBindingForTask(f.actor.taskId)?.binding.phase).toBe('accepted');expect(f.db.prepare('SELECT count(*) FROM bot_team_execution_snapshots').pluck().get()).toBe(1);
  console.info('M17-A013-plan-data',JSON.stringify({prepare:prepared.prepareId,plan:plan.id,run:accepted.run?.id,receipt:accepted.receipt?.id,childTasksAdded:0,nodes:1}));
});
