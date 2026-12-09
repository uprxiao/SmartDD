
it('A088 managed ownership cannot reuse an existing ordinary native binding after transition',async()=>{
  const f=setup({launchModel:'fixture-model'});
  const task=f.svc.create({projectId:null,dirId:null,cwd:'/w',title:'original task',profileId:'cd',tier:'ask'}).taskId;
  const first=await f.svc.submit(task,{clientInputId:id(97101),text:'ordinary before managed ownership',expectedSelectionRevision:1});
  await until(()=>f.store.turn(first.turnId)?.status==='started');f.insts[0].finish();
  await until(()=>f.store.turn(first.turnId)?.status==='completed'&&!f.svc.isDispatching(task));
  expect(f.runs.runForTask(task)?.managedContext).toBeUndefined();
  const gate=vi.fn(()=>true);
  f.svc.attachCoordination({beforeDispatch:async()=>true,opened(){},settleClosedRun:async()=>{},assertTargetCurrent(){},blocked:()=>false,waitingChildren:()=>false,userContinued(){},userStopped:async()=>{},hasUnfinishedChildren:()=>false});
  f.svc.attachManagedWork({isManagedTask:id=>id===task,isWorkOwnedTask:id=>id===task,claim:()=>true,hasCurrentClaim:()=>true,conflictsWithIdentity:()=>false,beforeNativeIssue:gate});
  const q=f.svc.enqueueHost(task,id(97102),'must use managed role, not old ordinary history','system');
  await until(()=>!f.svc.isDispatching(task)&&f.store.turn(q.turn.turn_id)?.status!=='accepted');
  try{expect(gate).not.toHaveBeenCalled();expect(f.insts[0].turns).toHaveLength(1);expect(f.store.turn(q.turn.turn_id)?.status).not.toBe('started');}
  finally{await f.runs.closeAll();}
});
