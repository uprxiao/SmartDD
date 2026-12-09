
/** Independent DEV21 business fixtures: normal local Git sources and exact read-only
 * release receipts; the member/current-native parts remain the pre-existing synthetic fixture. */
function dev21PrivateHistorical(extraFiles=0){
  const f=executionFixture({gitFlow:true}),first=f.reserve('one'),child=f.childFor(first.id,f.author),tree=join(f.root,'private-historical-candidate');
  const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:''}}).trim();
  git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local regression fixture');git(f.dir,'config','user.email','local-fixture@example.invalid');
  writeFileSync(join(f.dir,'local.txt'),'previous sealed plain text\n');git(f.dir,'add','local.txt');git(f.dir,'commit','-m','local base');const base=git(f.dir,'rev-parse','HEAD');
  git(f.dir,'worktree','add','-b','private-historical-candidate',tree);const workspaceId=randomUUID();
  f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
  f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
      .run(workspaceId,f.actor.taskId,child.taskId,f.dir,tree,'private-historical-candidate',base,'2026-12-08','2026-12-08');
  writeFileSync(join(tree,'local.txt'),'new sealed plain text\n');
  for(let i=0;i<extraFiles;i++)writeFileSync(join(tree,'文件-'+String(i).padStart(3,'0')+'.txt'),'普通本地文件 '+i+'\n');
  git(tree,'add','-A');git(tree,'commit','-m','sealed candidate');const sealed=git(tree,'rev-parse','HEAD');
  const authority=new M14GitArtifactAuthority(f.store),submission=new BotArtifactService(f.attempts,f.repo,authority);
  const artifact=submission.submit(f.source(child),{attemptId:first.id,clientRequestId:'private-exact-v1',outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId,commitSha:sealed}});
  expect(artifact.gitProof).toMatchObject({baseCommit:base,commitSha:sealed});
  const diffs=new TurnDiffs({store:f.store,storage:join(f.root,'unused-historical-source-storage'),changed:()=>{throw Error('sealed read must not write an ordinary turn record');},execute:job=>runDiffJob(job)});
  const service=new BotArtifactDiffService(f.plans,f.repo,authority,diffs),scope={projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId};
  const input={scope,ref:artifact.ref};
  return {f,tree,base,sealed,artifact,authority,diffs,service,input,git};
}

it('DEV21-A-private: exact selected Git diff remains stable after a normal later file-type attributes update',async()=>{
  const t=dev21PrivateHistorical();
  try {
    const request={...t.input,path:'local.txt'},firstFiles=await t.service.files({...t.input,offset:0}),firstPatch=await t.service.patch(request);
    expect(firstFiles.files).toEqual([{path:'local.txt',added:1,removed:1,binary:false}]);
    expect(firstPatch).toMatchObject({path:'local.txt',binary:false,beforeText:'previous sealed plain text\n',afterText:'new sealed plain text\n'});
    // A routine subsequent repository version changes the preferred display
    // type for this file. The immutable historical commit has not changed.
    writeFileSync(join(t.tree,'.gitattributes'),'local.txt -diff\n');t.git(t.tree,'add','.gitattributes');t.git(t.tree,'commit','-m','later file presentation preference');
    const later=t.git(t.tree,'rev-parse','HEAD'),laterFiles=await t.service.files({...t.input,offset:0}),laterPatch=await t.service.patch(request);
    console.log('DEV21A ordinary attribute history '+JSON.stringify({base:t.base,sealed:t.sealed,later,firstFiles,firstPatch,laterFiles,laterPatch}));
    expect({files:laterFiles,patch:laterPatch}).toEqual({files:firstFiles,patch:firstPatch});
  }finally{await t.diffs.close();}
},30000);

it('DEV21-A-private: exact UTF-8 historical file pages remain read-only and a physically missing original root after a worker result yields no data',async()=>{
  const t=dev21PrivateHistorical(125),{renameSync}=await import('node:fs'),moved=join(t.f.root,'ordinary-relocation');
  try {
    const first=await t.service.files({...t.input,offset:0}),second=await t.service.files({...t.input,offset:first.next});
    const names=[...first.files,...second.files].map(f=>f.path);
    expect(first).toMatchObject({total:126,next:100,hasMore:true});expect(second).toMatchObject({total:126,next:126,hasMore:false});expect(new Set(names).size).toBe(126);
    expect(names).toContain('文件-124.txt');expect(await t.service.patch({...t.input,path:'文件-124.txt'})).toMatchObject({path:'文件-124.txt',beforeText:'',afterText:'普通本地文件 124\n'});
    const count=()=>['agent_turn_changes','bot_execution_attempts','bot_work_events','capability_runs'].map(name=>Number(t.f.db.prepare('SELECT count(*) FROM '+name).pluck().get()));
    const prior=count(),indexPath=t.git(t.tree,'rev-parse','--absolute-git-dir')+'/index',index=readFileSync(indexPath),head=t.git(t.tree,'rev-parse','HEAD');
    let workerReturned=false,returned:unknown;
    const relocated=new BotArtifactDiffService(t.f.plans,t.f.repo,t.authority,{
      historicalChanges:async source=>{const data=await t.diffs.historicalChanges(source);workerReturned=true;renameSync(t.tree,moved);return data;},
      historicalPatch:(source,p)=>t.diffs.historicalPatch(source,p),
    });
    try {
      await expect(relocated.files({...t.input,offset:0}).then(value=>{returned=value;return value;})).rejects.toThrow();
      expect(workerReturned).toBe(true);expect(returned).toBeUndefined();expect(existsSync(t.tree)).toBe(false);expect(existsSync(moved)).toBe(true);
      console.log('DEV21A physical root missing '+JSON.stringify({workerReturned,rootExists:existsSync(t.tree),relocatedPrivateRootExists:existsSync(moved),rows:count(),pages:[first.files.length,second.files.length],head}));
    }finally{if(existsSync(moved))renameSync(moved,t.tree);}
    expect(await t.service.files({...t.input,offset:0})).toEqual(first);
    expect(count()).toEqual(prior);expect(readFileSync(indexPath)).toEqual(index);expect(t.git(t.tree,'rev-parse','HEAD')).toBe(head);expect(t.git(t.f.dir,'rev-parse','HEAD')).toBe(t.base);
  }finally{await t.diffs.close();}
},40000);
