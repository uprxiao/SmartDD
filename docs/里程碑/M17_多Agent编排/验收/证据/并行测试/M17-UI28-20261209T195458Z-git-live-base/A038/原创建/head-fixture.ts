
it.each(['unchanged','rewound','fast-forward'] as const)('A038 accepted managed Git base before production worktree add (%s)',async scenario=>{
  const effects:string[][]=[];
  const preparation:Record<string,unknown>[]=[];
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
    preparation.push({cwd:input.cwd,expectedBranch:input.expectedBranch,expectedRoot:input.expectedRoot,baseCommit:input.baseCommit,managedSource:input.managedSource});
    prepared();
    await gate;
    return originalCreate(input);
  });
  const project=join(f.root,'registered'),parentDir=join(f.root,'private-lead');
  const git=async(cwd:string,...args:string[])=>{
    const out=await runWorkspaceCommand(cwd,'git',args);expect(out.code,out.stderr).toBe(0);return out.stdout.trim();
  };
  try{
    mkdirSync(project);mkdirSync(parentDir);
    f.db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('fixture-project','Fixture',1,1)");
    f.db.prepare("INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES('registered-dir','fixture-project',?,1,1)").run(project);
    f.db.prepare("UPDATE tasks SET cwd=?,project_id='fixture-project' WHERE id=?").run(parentDir,f.taskId);
    await git(project,'init','-q','-b','main');await git(project,'config','user.name','Fixture');
    await git(project,'config','user.email','fixture@example.invalid');
    writeFileSync(join(project,'a.txt'),'prior unstaged-independent source\n');
    await git(project,'add','a.txt');await git(project,'commit','-qm','A: original baseline');
    const previousHead=await git(project,'rev-parse','HEAD');
    writeFileSync(join(project,'a.txt'),'approved integrated source\n');
    await git(project,'add','a.txt');await git(project,'commit','-qm','B: approved integration');
    const head=await git(project,'rev-parse','HEAD'),stat=lstatSync(project,{bigint:true});
    expect(head).not.toBe(previousHead);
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
    if(scenario==='rewound')await git(project,'reset','--hard',previousHead);
    if(scenario==='fast-forward'){
      writeFileSync(join(project,'later.txt'),'unrelated later integration\n');
      await git(project,'add','later.txt');await git(project,'commit','-qm','C: later integration');
    }
    const parentAtGate=await git(project,'rev-parse','HEAD');
    const symbolicRef=await git(project,'symbolic-ref','HEAD');
    const parentIdentity=lstatSync(project,{bigint:true});
    const parentStatus=await git(project,'status','--porcelain=v1');
    const reachability=await runWorkspaceCommand(project,'git',['merge-base','--is-ancestor',head,parentAtGate]);
    expect(symbolicRef).toBe('refs/heads/main');
    expect(parentIdentity.ino).toBe(stat.ino);expect(parentIdentity.dev).toBe(stat.dev);
    expect(parentStatus).toBe('');
    expect(reachability.code).toBe(scenario==='rewound'?1:0);
    if(scenario==='unchanged')expect(parentAtGate).toBe(head);
    if(scenario==='rewound')expect(parentAtGate).toBe(previousHead);
    if(scenario==='fast-forward')expect(parentAtGate).not.toBe(head);
    allowWorker();
    await until(()=>f.git.workspace(receipt.childTaskId)?.state==='ready'||f.store.turn(turn)?.status==='canceled',8000);
    const worktree=f.git.workspace(receipt.childTaskId);
    const childObserved=worktree?.state==='ready'?{workspaceId:worktree.workspace_id,path:worktree.path,storedBase:worktree.base_commit,
      actualHead:await git(worktree.path,'rev-parse','HEAD'),branch:await git(worktree.path,'symbolic-ref','HEAD'),
      body:readFileSync(join(worktree.path,'a.txt'),'utf8')}:null;
    const originalIntent=f.db.prepare("SELECT intent_id,state,head_before FROM agent_intents WHERE action='worktree_add' AND json_extract(result_json,'$.childTaskId')=?").get(receipt.childTaskId);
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
      parentAtGate:{head:parentAtGate,symbolicRef,identity:{device:String(parentIdentity.dev),inode:String(parentIdentity.ino)},status:parentStatus,
        approvedBaselineAncestor:reachability.code===0},parentAfterEffect:await git(project,'rev-parse','HEAD'),firstParent:previousHead,
      boundPrepare:preparation,worktreeEffects:effects,originalIntent,childObserved};
    const evidence=process.env.WILLYOU_A038_PRECREATE_EVIDENCE;
    if(evidence)writeFileSync(join(evidence,scenario+'.json'),JSON.stringify(result,null,2)+'\n');
    expect(result.matchedDuplicate).toBe(true);
    expect(result.parentAfterEffect).toBe(parentAtGate);
    expect(result.outcomes).toMatchObject({delegations:1,attempts:1,childRuns:0,acceptedCalls:1});
    expect(preparation).toHaveLength(1);
    expect(preparation[0]).toMatchObject({baseCommit:head,expectedBranch:'main',expectedRoot:project,managedSource:origin});
    expect(worker).toHaveBeenCalledTimes(1);
    if(scenario==='rewound'&&process.env.WILLYOU_A038_REQUIRE_GATE==='1'){
      expect(result.outcomes).toMatchObject({worktrees:0,createIntents:0,gitEffects:0,childTurn:'canceled',delivery:'failed'});
      expect(childObserved).toBeNull();
      return;
    }
    expect(result.outcomes).toMatchObject({worktrees:1,createIntents:1,gitEffects:1,childTurn:'accepted',delivery:'queued'});
    expect(originalIntent).toMatchObject({state:'done',head_before:head});
    expect(childObserved).toMatchObject({storedBase:head,actualHead:head,body:'approved integrated source\n'});
  }finally{allowWorker();worker.mockRestore();}
},20000);
