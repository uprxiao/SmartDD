
from pathlib import Path
root=Path(__file__).resolve().parent
t=(root/'previous-registration-drift.snapshot').read_text()
t=t.replace("['unchanged','replaced','removed-registration']", "['unchanged','rewound','fast-forward']")
t=t.replace("A027 queued prepare physical Git source drift after accepted receipt", "A038 accepted managed Git base before production worktree add")
t=t.replace("  const effects:string[][]=[];", """  const effects:string[][]=[];
  const preparation:Record<string,unknown>[]=[];""")
t=t.replace("    prepared();\n    await gate;", """    preparation.push({cwd:input.cwd,expectedBranch:input.expectedBranch,expectedRoot:input.expectedRoot,baseCommit:input.baseCommit,managedSource:input.managedSource});
    prepared();
    await gate;""")
t=t.replace(",parked=join(f.root,'original-registered')", "")
a=t.index("    await git(project,'init','-q'")
b=t.index("    await f.send",a)
t=t[:a]+"""    await git(project,'init','-q','-b','main');await git(project,'config','user.name','Fixture');
    await git(project,'config','user.email','fixture@example.invalid');
    writeFileSync(join(project,'a.txt'),'prior unstaged-independent source\\n');
    await git(project,'add','a.txt');await git(project,'commit','-qm','A: original baseline');
    const previousHead=await git(project,'rev-parse','HEAD');
    writeFileSync(join(project,'a.txt'),'approved integrated source\\n');
    await git(project,'add','a.txt');await git(project,'commit','-qm','B: approved integration');
    const head=await git(project,'rev-parse','HEAD'),stat=lstatSync(project,{bigint:true});
    expect(head).not.toBe(previousHead);
"""+t[b:]
a=t.index("    if(scenario==='replaced')")
b=t.index("    const duplicate=",a)
t=t[:a]+"""    if(scenario==='rewound')await git(project,'reset','--hard',previousHead);
    if(scenario==='fast-forward'){
      writeFileSync(join(project,'later.txt'),'unrelated later integration\\n');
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
"""+t[b:]
t=t.replace("oldRepoHead:await git(scenario==='replaced'?parked:project,'rev-parse','HEAD')","""parentAtGate:{head:parentAtGate,symbolicRef,identity:{device:String(parentIdentity.dev),inode:String(parentIdentity.ino)},status:parentStatus,
        approvedBaselineAncestor:reachability.code===0},parentAfterEffect:await git(project,'rev-parse','HEAD'),firstParent:previousHead,
      boundPrepare:preparation,worktreeEffects:effects,originalIntent,childObserved""")
t=t.replace("const evidence=process.env.WILLYOU_A027_DRIFT_EVIDENCE;", "const evidence=process.env.WILLYOU_A038_PRECREATE_EVIDENCE;")
a=t.index("    expect(result.oldRepoHead)")
b=t.index("  }finally",a)
t=t[:a]+"""    expect(result.parentAfterEffect).toBe(parentAtGate);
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
    expect(childObserved).toMatchObject({storedBase:head,actualHead:head,body:'approved integrated source\\n'});
"""+t[b:]
assert 'parked' not in t and 'removed-registration' not in t
(root/'head-fixture.ts').write_text(t)
f=Path('/private/tmp/willyou-a027-git-source.7wgseCP4/source')
rel=Path('src/main/core/agent/delegation-service.test.ts')
(root/'source'/rel).write_text((f/rel).read_text()+'\n'+t)
