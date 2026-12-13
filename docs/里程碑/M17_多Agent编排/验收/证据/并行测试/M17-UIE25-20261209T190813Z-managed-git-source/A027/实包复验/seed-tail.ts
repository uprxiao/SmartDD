it('A103 exact registered candidate, exact validated write input and conflicting read-only input; prepare only for the App',{timeout:35000},async()=>{
  const f=fixture(),repo=project(f);
  const access={mode:'write' as const,policyRef:projectTextWorktreePolicyId,workspace:'isolated-worktree' as const,
    paths:[{path:'source.txt',operation:'write' as const}]};
  await f.qualify();

  async function prove(title:string,stepAccess:TaskInput['access'],mustValidate:boolean){
    const work=f.draft({confirmed:true,title}), scope=f.scope(work);
    const document=f.doc(work,[f.task(work,f.author,{access:stepAccess})]);
    const lead=await f.start(work);
    const plan=await f.submit(work,lead,document);
    expect(plan.state,JSON.stringify(plan.diagnostics)).toBe(mustValidate?'validated':'rejected');
    if(!mustValidate)expect(plan.diagnostics).toEqual(expect.arrayContaining([expect.objectContaining({code:'read-only-write'})]));
    const originalTurn=await f.finish(lead);
    await wait(()=>expect(f.admission(work,lead,originalTurn.turnId)?.state).toBe('released'));
    return {scope,title,workId:work.id,groupId:f.team.groupId,requirement:work.requirement.id,
      confirmationId:work.confirmation?.id,planId:plan.id,digest:plan.digest,document:plan.document,diagnostics:plan.diagnostics,
      source:originalTurn,lead};
  }

  const exact=await prove('A103 exact project writer qualification',access,true);
  const conflict=await prove('A103 conflicting operation work order',{...access,mode:'enforced-read-only'},false);
  const normal=await prove('A103 ordinary local document',f.task(f.works.getWork(exact.scope)).access,true);
  const counts=persisted(f);
  expect(counts).toMatchObject({agent_tasks:3,agent_delegations:0,agent_delegation_attempts:0,bot_work_runs:0,bot_execution_attempts:0,bot_artifacts:0,bot_team_execution_snapshots:0});
  expect(f.count('bot_launch_preparations')).toBe(0);
  for(const table of ['app_secrets','ai_providers','agent_native_qualifications']){
    if(f.db.prepare("SELECT 1 FROM sqlite_master WHERE name=?").get(table))expect(f.count(table)).toBe(0);
  }
  const tableNames=f.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE '%qualif%' OR name LIKE '%probe%' OR name LIKE '%secret%') ORDER BY name").all() as Array<{name:string}>;
  const qualificationTables=Object.fromEntries(tableNames.map(({name})=>[name,f.count(name)]));
  expect(Object.values(qualificationTables).every(count=>count===0)).toBe(true);
  const dbChecks={quickCheck:f.db.pragma('quick_check',{simple:true}),foreignKeyViolations:f.db.pragma('foreign_key_check')};
  expect(dbChecks).toEqual({quickCheck:'ok',foreignKeyViolations:[]});
  expect(repo.snapshot()).toEqual(repo.original);
  const rows=f.db.prepare('SELECT id,work_id,state FROM bot_admissions ORDER BY work_id').all();
  expect(rows).toEqual(expect.arrayContaining([expect.objectContaining({work_id:exact.workId,state:'released'})]));
  save('seed.fixture.json',{scope:'Controlled preparation in original fresh isolated physical paths; no launch receipt or authenticated native proof is seeded',
    layout:{root:rootBase,userData:f.root,project:repo.path,teamName:f.team.name,projectId:f.team.projectId,teamId:f.team.id,groupId:f.team.groupId},
    exact,conflict,normal,counts,qualificationTables,dbChecks,projectSnapshot:repo.original,admissions:rows});
});
