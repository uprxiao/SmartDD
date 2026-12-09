/** DEV106, T2.0 §5.5: normal owned local text candidates and the actual
 * product's read-only output-contract verification. This is a controlled
 * Host/SQLite/M14 row carrier, not native permission qualification. No wrong
 * candidate is sent to submit; all Git data is test-owner-created and private. */
type ScopeFixture=ReturnType<typeof executionFixture>;
type LocalChild=ReturnType<ScopeFixture['childFor']>;
const writeAccess=(...paths:string[]):TaskInput['access']=>({mode:'write',policyRef:'fixture-git-scope',workspace:'isolated-worktree',paths:paths.map(path=>({path,operation:'write'}))});
const implementation=()=>[output('out','document',{kind:'implementation',version:1})];
const outputRef=(id:string)=>({node:{itemId:id},outputKey:'out'});
const artifactInput=(id:string)=>({kind:'output' as const,source:outputRef(id),artifactType:'document',versionPolicy:'current' as const});
function singleContract(paths:string[],readPaths:string[]=[]){return (f:ReturnType<typeof fixture>)=>{
  const access=writeAccess(...paths);access.paths.push(...readPaths.map(path=>({path,operation:'read' as const})));
  return f.doc([f.task('one',f.author,{access,outputs:implementation()})]);
};}
function dependentContract(f:ReturnType<typeof fixture>){
  const first=f.task('one',f.author,{access:writeAccess('local.txt'),outputs:implementation()});
  const second=f.task('next',f.reviewer,{access:writeAccess('service.txt'),outputs:implementation(),dependsOn:[{itemId:'one'}],inputs:[artifactInput('one')]});
  const integrated=f.task('integrate',f.tester,{access:writeAccess('local.txt','service.txt','integration.txt'),outputs:implementation(),
    dependsOn:[{itemId:'one'},{itemId:'next'}],inputs:[artifactInput('one'),artifactInput('next')],
    integration:{outputKey:'out',sources:[outputRef('one'),outputRef('next')]}});
  return f.doc([first,second,integrated],{delivery:[outputRef('integrate')]});
}
function openLocal(f:ScopeFixture){
  const root=realpathSync(f.root),dir=realpathSync(f.dir),runTmp=realpathSync(tmpdir());
  expect(local(runTmp,root)).toBe(true);expect(local(root,dir)).toBe(true);
  // Only fixed local ordinary Git operations in this test's own root. No
  // remote, external data, model/CLI execution or system permission probe.
  const git=(cwd:string,...args:string[])=>{
    const actual=realpathSync(cwd);expect(local(root,actual)).toBe(true);
    return execFileSync('/usr/bin/git',[...cleanupGitArgs,'-C',actual,...args],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024,
      env:cleanupGitEnv(process.env),stdio:['ignore','pipe','pipe']}).trim();
  };
  git(dir,'init','--initial-branch=main');git(dir,'config','user.name','Private document fixture owner');git(dir,'config','user.email','fixture@example.invalid');
  mkdirSync(join(dir,'docs'));
  for(const [path,body] of Object.entries({'local.txt':'local base\n','docs/report.txt':'report base\n','summary.txt':'summary base\n'}))writeFileSync(join(dir,path),body);
  git(dir,'add','--','local.txt','docs/report.txt','summary.txt');git(dir,'commit','-m','private ordinary text base');
  const base=git(dir,'rev-parse','HEAD');expect(git(dir,'remote')).toBe('');
  const home=join(root,'local-git-registration');mkdirSync(home);
  const commands:string[]=[];
  // Real production GitWorkspaces creates the durable registration/intent.
  // Its ordinary local effects are permitted; dependency installation cannot
  // run here (there are only TXT files) and the adapter rejects non-Git.
  const workspaces=new GitWorkspaces({store:f.store,home,command:async(cwd,command,args,timeout,opts)=>{
    if(command!=='git'||!local(root,realpathSync(cwd)))throw Error('fixture only permits ordinary local Git registration');
    if(!['rev-parse','show-ref','check-ref-format','worktree'].includes(args[0]))throw Error('non-fixture registration command');
    commands.push(args[0]);return runWorkspaceCommand(cwd,'/usr/bin/git',[...cleanupGitArgs,...args],timeout,{...opts,strictLocalGit:true});
  }});
  const inputs=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
  f.attempts.attachGitInputs(inputs);
  const physical=new M14GitArtifactAuthority(f.store,'/usr/bin/git');
  const service=new BotArtifactService(f.attempts,f.repo,physical,()=>timestamp);
  const verified:{attemptId:string;head:string}[]=[];
  service.attachGitInputs((row,proof)=>{inputs.verifyCandidate(row,proof);verified.push({attemptId:row.id,head:proof.commitSha});});
  async function candidate(nodeKey:string,member:Member,title:string){
    const a=f.reserve(nodeKey),child=f.childFor(a.id,member);
    const sourceBase=git(dir,'rev-parse','HEAD');
    const dispatch=f.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent' AND causation_id=?").pluck().get(f.runId,a.id);
    const event=JSON.parse(String(dispatch));
    if(event.gitBase)expect(event.gitBase).toEqual({repoRoot:dir,commitSha:sourceBase});
    const registered=await workspaces.create({parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:f.scope.projectId,projectName:'Ordinary synthetic documents',title,cwd:dir,expectedRoot:dir,expectedBranch:'main',baseCommit:sourceBase});
    expect(registered).toBeTruthy();const w=registered!.workspace;
    expect(w).toMatchObject({state:'ready',repo_root:dir,base_commit:sourceBase,child_task_id:child.taskId,kind:'git_worktree'});
    const cwd=realpathSync(registered!.cwd);expect(cwd).toBe(w.path);expect(local(home,cwd)).toBe(true);
    expect(JSON.parse(w.deps_result!)).toMatchObject({state:'skipped'});
    // As in the original A021/A043 local controlled M14 carrier, association
    // data follows the actual locally registered directory and real Git base.
    // DelegationService normally supplies this before actual native launch;
    // this fixture never starts one or asserts actual native access.
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(cwd,child.taskId);
    f.db.prepare('UPDATE agent_delegations SET target_json=? WHERE delegation_id=?').run(JSON.stringify({strategy:'git',baseCommit:w.base_commit,repoRoot:dir}),child.delegationId);
    const scope=f.plans.hostNode(f.runId,nodeKey).node.contract.task.access;
    expect(git(cwd,'remote')).toBe('');expect(git(cwd,'status','--porcelain=v1')).toBe('');
    return {attempt:a,child,workspace:w,cwd,base:sourceBase,scope,nodeKey,event};
  }
  function edit(c:Awaited<ReturnType<typeof candidate>>,values:Record<string,string>){
    // Values are the fixture owner's ordinary text drafts, all inside its new
    // private repo. No actor tool or product write authorization is tested.
    for(const [path,body] of Object.entries(values)){const full=join(c.cwd,path);expect(local(c.cwd,full)).toBe(true);writeFileSync(full,body);}
    git(c.cwd,'add','--',...Object.keys(values));git(c.cwd,'commit','-m','private document draft');
    return git(c.cwd,'rev-parse','HEAD');
  }
  function persistence(c:Awaited<ReturnType<typeof candidate>>){
    const tables=f.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[];
    const dbFacts=tables.map(table=>{if(!/^[a-zA-Z0-9_]+$/.test(table))throw Error('unexpected table');const rows=f.db.prepare('SELECT * FROM "'+table+'"').all();return {table,count:rows.length,digest:sha(rows.map(row=>JSON.stringify(row)).sort().join('\n'))};});
    const gitDir=git(c.cwd,'rev-parse','--absolute-git-dir');
    const head=git(c.cwd,'rev-parse','HEAD');
    return {dbTables:dbFacts,dbSchemaTables:tables.length,totalDbChanges:Number(f.db.prepare('SELECT total_changes()').pluck().get()),
      repoHead:git(dir,'rev-parse','HEAD'),repoStatus:git(dir,'--no-optional-locks','status','--porcelain=v1'),head,
      branch:git(c.cwd,'symbolic-ref','HEAD'),status:git(c.cwd,'--no-optional-locks','status','--porcelain=v1'),tree:git(c.cwd,'rev-parse','HEAD^{tree}'),
      refs:sha(git(dir,'show-ref')),worktreeRegistration:sha(git(dir,'worktree','list','--porcelain')),index:sha(readFileSync(join(gitDir,'index'))),
      changedFiles:git(c.cwd,'diff','--no-renames','--name-only',c.base,head,'--').split('\n').filter(Boolean).sort(),remote:git(dir,'remote')};
  }
  function inspectCandidate(c:Awaited<ReturnType<typeof candidate>>){
    const {actor,row}=f.attempts.verifyActor(f.source(c.child),c.attempt.id,'submit-artifact');
    const before=persistence(c);expect(before.status).toBe('');expect(before.repoStatus).toBe('');expect(before.remote).toBe('');
    const proof=physical.verifyGit(actor,row,{workspaceId:c.workspace.workspace_id,commitSha:before.head});
    let refused=false,error:string|null=null;
    try{inputs.verifyCandidate(row,proof);}catch(e){refused=true;error=(e as Error).message;}
    const after=persistence(c);expect(after).toEqual(before);
    return {proof,before,after,refused,error,unchanged:true,frozenContractDigest:row.contract_digest,originalRequestKey:row.request_key,
      scope:c.scope,workId:row.work_id,workRunId:row.work_run_id,attemptId:row.id,childTaskId:c.child.taskId,originalTurnId:c.child.turnId,originalDelegationId:c.child.delegationId};
  }
  function submit(c:Awaited<ReturnType<typeof candidate>>,observation:ReturnType<typeof inspectCandidate>){
    expect(observation.refused).toBe(false);expect(observation.error).toBeNull();const prior=verified.length;
    const output=service.submit(f.source(c.child),{attemptId:c.attempt.id,clientRequestId:randomUUID(),outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId:c.workspace.workspace_id,commitSha:observation.proof.commitSha}});
    expect(verified.slice(prior)).toEqual([{attemptId:c.attempt.id,head:observation.proof.commitSha},{attemptId:c.attempt.id,head:observation.proof.commitSha}]);
    expect(output.gitProof).toEqual(observation.proof);expect(f.repo.current(f.runId,outputRef(c.nodeKey))?.ref).toEqual(output.ref);
    return output;
  }
  function finish(c:Awaited<ReturnType<typeof candidate>>,output:ReturnType<typeof submit>){
    // Controlled author evidence is only to enable the normal dependency's
    // local receipt flow. Its original facts are actual Git reads above; it
    // makes no native ACL or software-test claim.
    f.record(c.attempt.id,c.child,[{kind:'author-self-test',key:'check',target:output.ref,status:'pass',changeFact:null,detail:'actual own local document candidate and scope observation'},
      {kind:'change-fact',key:'update',target:output.ref,status:'pass',changeFact:'update',detail:'actual ordinary private Git document difference'}]);
    expect(f.finish(c.attempt.id,c.child).status).toBe('PASS');f.store.finishRun(c.child.runId,c.child.taskId,'stopped',null);
  }
  function cancelInspection(c:Awaited<ReturnType<typeof candidate>>){
    // No publication was attempted. Only close this controlled input carrier
    // after its read-only negative assertion, without touching any real run.
    f.store.endTurn(c.child.turnId,'canceled');expect(f.attempts.settleTerminal(c.attempt.id).state).toBe('cancelled');
    f.store.finishRun(c.child.runId,c.child.taskId,'stopped',null);
  }
  function closeLead(){f.store.endTurn(f.actor.turnId,'canceled');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);}
  return {git,base,candidate,inspectCandidate,submit,finish,cancelInspection,closeLead,edit,verified,commands};
}
const safeFacts=(o:ReturnType<ReturnType<typeof openLocal>['inspectCandidate']>)=>({...o,
  // Exact aggregate + each table's unchanged digest retained; never archive
  // SQLite database bytes or unrelated body/native/credential data.
  before:o.before,after:o.after});

describe('DEV106 actual local Git candidate contract scope',()=>{
  it('normal initial exact-file text candidate passes the real attached authority',async()=>{
    const f=executionFixture({withReview:false,gitFlow:true,documentOverride:singleContract(['local.txt'])}),g=openLocal(f);
    const c=await g.candidate('one',f.author,'exact-file');g.edit(c,{'local.txt':'approved local fixture result\n'});
    const o=g.inspectCandidate(c);expect(o.before.changedFiles).toEqual(['local.txt']);expect(c.scope.paths).toEqual([{path:'local.txt',operation:'write'}]);
    const art=g.submit(c,o);g.finish(c,art);g.closeLead();
    save('01-exact-file',{label:'valid exact-file ordinary draft',actual:safeFacts(o),artifactRef:art.ref,attachedVerification:g.verified,localRegistrationCommands:g.commands,externalCalls:0,nativeCalls:0});
  },30000);
  it('normal initial directory scope includes the actual nested ordinary report',async()=>{
    const f=executionFixture({withReview:false,gitFlow:true,documentOverride:singleContract(['docs'])}),g=openLocal(f);
    const c=await g.candidate('one',f.author,'normal-directory');g.edit(c,{'docs/report.txt':'approved nested fixture result\n'});
    const o=g.inspectCandidate(c);expect(o.before.changedFiles).toEqual(['docs/report.txt']);expect(c.scope.paths).toEqual([{path:'docs',operation:'write'}]);
    const art=g.submit(c,o);g.finish(c,art);g.closeLead();
    save('02-directory',{label:'valid directory output scope',actual:safeFacts(o),artifactRef:art.ref,attachedVerification:g.verified,localRegistrationCommands:g.commands,externalCalls:0,nativeCalls:0});
  },30000);
  it('read-only candidate inspection requires every ordinary changed output file to match frozen write scope',async()=>{
    const f=executionFixture({withReview:false,gitFlow:true,documentOverride:singleContract(['local.txt'],['summary.txt'])}),g=openLocal(f);
    const c=await g.candidate('one',f.author,'document-contract-observation');
    // Independent fixture-owner draft includes an ordinary supplemental text
    // not requested as an output. Never submit/publish this draft.
    g.edit(c,{'local.txt':'ordinary draft result\n','summary.txt':'ordinary alternate summary draft\n'});
    const o=g.inspectCandidate(c);expect(o.before.changedFiles).toEqual(['local.txt','summary.txt']);
    expect(c.scope.paths).toEqual([{path:'local.txt',operation:'write'},{path:'summary.txt',operation:'read'}]);
    expect(f.repo.current(f.runId,outputRef('one'))).toBeNull();expect(g.verified).toHaveLength(0);
    expect(o.before.dbTables.find(t=>t.table==='bot_artifact_versions')?.count).toBe(0);
    g.cancelInspection(c);g.closeLead();
    save('03-scope-observation',{label:'ordinary candidate vs output contract (read-only, no submission)',actual:safeFacts(o),artifacts:0,attachedVerification:[],expectedRefused:true,externalCalls:0,nativeCalls:0});
    expect(o.refused,'read-only business candidate contract validation must refuse a draft with a non-output document').toBe(true);
    expect(o.error).toMatch(/范围|写入|paths?|scope|合同/i);
  },30000);
  it('normal dependent writer and explicit integration keep actual predecessor scope and real source ancestry',async()=>{
    const f=executionFixture({withReview:false,gitFlow:true,documentOverride:dependentContract}),g=openLocal(f);
    const first=await g.candidate('one',f.author,'first-document');g.edit(first,{'local.txt':'FIRST DOCUMENT\n'});
    const firstObs=g.inspectCandidate(first),art1=g.submit(first,firstObs);g.finish(first,art1);
    g.git(f.dir,'merge','--ff-only',firstObs.proof.commitSha);
    const second=await g.candidate('next',f.reviewer,'second-document');g.edit(second,{'service.txt':'SECOND DOCUMENT\n'});
    const secondObs=g.inspectCandidate(second);expect(secondObs.proof.baseCommit).toBe(firstObs.proof.commitSha);expect(secondObs.before.changedFiles).toEqual(['service.txt']);
    expect(g.git(second.cwd,'merge-base','--is-ancestor',firstObs.proof.commitSha,secondObs.proof.commitSha)).toBe('');
    const art2=g.submit(second,secondObs);g.finish(second,art2);
    // The explicit integration ticket is allowed to consume both real
    // current source commits. Merge is performed only by the fixture owner
    // in its private worktree, never by the read-only production verifier.
    const final=await g.candidate('integrate',f.tester,'actual-integration');g.edit(final,{'integration.txt':'INTEGRATED DOCUMENT\n'});
    g.git(final.cwd,'merge','--no-edit',secondObs.proof.commitSha);
    const integrated=g.inspectCandidate(final);expect(integrated.before.changedFiles).toEqual(['integration.txt','service.txt']);
    expect(final.scope.paths).toEqual(['local.txt','service.txt','integration.txt'].map(path=>({path,operation:'write'})));
    for(const source of [firstObs.proof.commitSha,secondObs.proof.commitSha])expect(g.git(final.cwd,'merge-base','--is-ancestor',source,integrated.proof.commitSha)).toBe('');
    const art3=g.submit(final,integrated);g.finish(final,art3);g.closeLead();
    expect(g.git(f.dir,'rev-parse','HEAD')).toBe(firstObs.proof.commitSha);
    save('04-dependent-integration',{label:'valid ordinary dependent and explicit integration',first:safeFacts(firstObs),dependent:safeFacts(secondObs),integrated:safeFacts(integrated),
      artifacts:[art1.ref,art2.ref,art3.ref],exactAncestry:true,sourceNotAutoMerged:true,attachedVerification:g.verified,localRegistrationCommands:g.commands,externalCalls:0,nativeCalls:0});
  },60000);
});
