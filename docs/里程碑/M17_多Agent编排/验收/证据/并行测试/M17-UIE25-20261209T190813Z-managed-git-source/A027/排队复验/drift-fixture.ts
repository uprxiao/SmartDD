
it.each(['unchanged','replaced','removed-registration'] as const)('A027 queued prepare physical Git source drift after accepted receipt (%s)',async scenario=>{
  const effects:string[][]=[];
  let prepared!:()=>void,allowWorker!:()=>void;
  const workerAtPrepare=new Promise<void>(resolve=>{prepared=resolve;});
  const gate=new Promise<void>(resolve=>{allowWorker=resolve;});
  const f=fixture((cwd,command,args,timeout,opts)=>{
    if((args.some((token,i)=>token==='worktree'&&args[i+1]==='add'))||command!=='git')effects.push([command,...args]);
    if(command!=='git')throw Error('Unexpected dependency command');
    return runWorkspaceCommand(cwd,command,args,timeout,opts);
  });
  const originalCreate=f.git.create.bind(f.git);
  const worker=vi.spyOn(f.git,'create').mockImplementation(async input=>{
    prepared();
    await gate;
    return originalCreate(input);
  });
  const project=join(f.root,'registered'),parked=join(f.root,'original-registered'),parentDir=join(f.root,'private-lead');
  const git=async(cwd:string,...args:string[])=>{
    const out=await runWorkspaceCommand(cwd,'git',args);expect(out.code,out.stderr).toBe(0);return out.stdout.trim();
  };
  try{
    mkdirSync(project);mkdirSync(parentDir);
    f.db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('fixture-project','Fixture',1,1)");
    f.db.prepare("INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES('registered-dir','fixture-project',?,1,1)").run(project);
    f.db.prepare("UPDATE tasks SET cwd=?,project_id='fixture-project' WHERE id=?").run(parentDir,f.taskId);
    await git(project,'init','-q','-b','main');await git(project,'config','user.name','Fixture');
    await git(project,'config','user.email','fixture@example.invalid');writeFileSync(join(project,'a.txt'),'original local source\n');
    await git(project,'add','a.txt');await git(project,'commit','-qm','approved original');
    const head=await git(project,'rev-parse','HEAD'),stat=lstatSync(project,{bigint:true});
    await f.send('private lead only');
    const parentRun=f.runs.runForTask(f.taskId)!;
    const managed=new Set([f.taskId]);
    f.co.attachManagedWork({isManagedTask:id=>managed.has(id),isWorkOwnedTask:id=>managed.has(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
    const input={requestKey:'accepted-before-git-checkout',profileId:'child',profileRevision:'r1',title:'Exact prepare',instructions:'approved work only',model:'test',access:'write' as const,workspaceMode:'worktree' as const};
    const origin={directoryId:'registered-dir',path:project,device:String(stat.dev),inode:String(stat.ino)};
    let accepts=0;
    const options={assertAuthorized:()=>{},acceptOriginal:()=>{
      accepts++;
      managed.add(String(f.db.prepare('SELECT child_task_id FROM agent_delegations WHERE request_key=?').pluck().get(input.requestKey)));
    },gitBase:{repoRoot:project,commitSha:head,source:origin}};
    const receipt=await f.co.delegateManaged(parentRun.runId,input,options);
    await workerAtPrepare;
    const original=f.db.prepare('SELECT delegation_id,child_task_id,request_key,delivery_state,target_json FROM agent_delegations WHERE delegation_id=?').get(receipt.delegationId) as Record<string,string>;
    const originalAttempt=f.db.prepare('SELECT attempt_id,child_turn_id FROM agent_delegation_attempts WHERE delegation_id=?').get(receipt.delegationId) as {attempt_id:string;child_turn_id:string};
    const turn=originalAttempt.child_turn_id;
    expect(original).toMatchObject({request_key:input.requestKey,delivery_state:'queued'});
    expect(JSON.parse(original.target_json)).toMatchObject({gitSource:origin,baseCommit:head});
    expect(f.store.turn(turn)?.status).toBe('accepted');expect(effects).toHaveLength(0);
    if(scenario==='replaced'){
      renameSync(project,parked);
      cpSync(parked,project,{recursive:true});
      expect(lstatSync(project,{bigint:true}).ino).not.toBe(stat.ino);
      expect(await git(project,'rev-parse','HEAD')).toBe(head);
    }
    if(scenario==='removed-registration')
      expect(f.db.prepare("DELETE FROM project_dirs WHERE id='registered-dir'").run().changes).toBe(1);
    allowWorker();
    if(scenario==='unchanged')await until(()=>f.git.workspace(receipt.childTaskId)?.state==='ready',8000);
    else await until(()=>f.store.turn(turn)?.status==='canceled',8000);
    const duplicate=await f.co.delegateManaged(parentRun.runId,input,options);
    const count=(sql:string,...parameters:string[])=>Number(f.db.prepare(sql).pluck().get(...parameters));
    const result={case:scenario,acceptedKey:original.request_key,delegationId:receipt.delegationId,attemptId:originalAttempt.attempt_id,childTaskId:receipt.childTaskId,
      originalTurnId:turn,originalHead:head,matchedDuplicate:duplicate.delegationId===receipt.delegationId&&f.co.observe(f.taskId,duplicate.childTaskId)[0]?.attemptId===originalAttempt.attempt_id,
      outcomes:{delegations:count('SELECT count(*) FROM agent_delegations WHERE request_key=?',input.requestKey),
        attempts:count('SELECT count(*) FROM agent_delegation_attempts WHERE delegation_id=?',receipt.delegationId),
        childRuns:count('SELECT count(*) FROM capability_runs WHERE task_id=?',receipt.childTaskId),
        worktrees:count('SELECT count(*) FROM agent_workspaces WHERE child_task_id=?',receipt.childTaskId),
        createIntents:count("SELECT count(*) FROM agent_intents WHERE action='worktree_add' AND json_extract(result_json,'$.childTaskId')=?",receipt.childTaskId),
        gitEffects:effects.length,acceptedCalls:accepts,childTurn:f.store.turn(turn)?.status,
        delivery:f.db.prepare('SELECT delivery_state FROM agent_delegations WHERE delegation_id=?').pluck().get(receipt.delegationId)},
      oldRepoHead:await git(scenario==='replaced'?parked:project,'rev-parse','HEAD')};
    const evidence=process.env.WILLYOU_A027_DRIFT_EVIDENCE;
    if(evidence)writeFileSync(join(evidence,scenario+'.json'),JSON.stringify(result,null,2)+'\n');
    expect(result.matchedDuplicate).toBe(true);
    expect(result.oldRepoHead).toBe(head);
    expect(result.outcomes).toMatchObject({delegations:1,attempts:1,childRuns:0,acceptedCalls:1});
    expect(worker).toHaveBeenCalledTimes(1);
    if(scenario==='unchanged')expect(result.outcomes).toMatchObject({worktrees:1,createIntents:1,gitEffects:1});
    else expect(result.outcomes).toMatchObject({worktrees:0,createIntents:0,gitEffects:0,childTurn:'canceled',delivery:'failed'});
  }finally{allowWorker();worker.mockRestore();}
},20000);
