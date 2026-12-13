
const box=WILLYOU_PRIVATE_A033_ROOT;
let scenario:'BLOCKED'|'FAIL';
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const save=(name:string,data:unknown)=>writeFileSync(join(box,'evidence',name),JSON.stringify(data,null,2)+'\n',{mode:0o600});
const nativeRoot='/private/tmp/willyou-a095-qualification.RLiipfQc/package/mac-arm64/WillYou.app/Contents/Resources/native';
const node=realpathSync(join(nativeRoot,'software-node','arm64','node'));
const approvedRecipe={node,executableDigest:sha(readFileSync(node)),libraries:[] as {path:string;digest:string}[],
  entry:'tally.mjs',requiredFiles:['input.json','rules/limit.txt'],cases:[{id:'due-count',stdin:'',args:[],
  expectedStdout:'{"due_count":3}\n',expectedStderr:'',expectedExitCode:0}]};
type CaseMode='v1';
const originalCases=JSON.parse(readFileSync(join(box,'data','qa-frozen-cases.json'),'utf8')) as typeof approvedRecipe.cases;
function frozenCases(){
  const cases=originalCases.map(c=>scenario==='BLOCKED'&&c.id==='due-from-stdin'?{...c,expectedStdout:'{"due_count":3}\n'}:c);
  const json=JSON.stringify({schema:'willyou-software-cases/v1',cases},null,2);
  return {cases,markdown:'独立冻结用例与实际的验收预期。\n\n```willyou-software-cases\n'+json+'\n```'};
}
const caseSection=(_mode:CaseMode)=>frozenCases().markdown;
const approvedQARecipe={...approvedRecipe,
  get requiredFiles(){return scenario==='BLOCKED'?[...approvedRecipe.requiredFiles,'necessary-fixture.txt']:approvedRecipe.requiredFiles;},
  get cases(){return frozenCases().cases;}};
type Check={kind:'author-self-test';key:string}|{kind:'actual-test';binding:{kind:'team-rule';ruleId:string;checkKey:string};dimension:string};
type ApprovalInput={workId:string;projectId:string;teamId:string;confirmationId:string;planId:string;planDigest:string;nodeKey:string;memberId:string;memberRevisionId:string;target:{node:{itemId:string};outputKey:string};check:Check;recipe:typeof approvedRecipe};
type AcceptedApprovals={registerAccepted(runId:string,snapshotId:string,input:ApprovalInput):unknown};
type SoftwareAuthorityContract=EvidenceAuthority&{
  verify(source:BotPlanActor,input:{attemptId:string;clientRequestId:string;target:BotArtifactRef;check:Check},signal:AbortSignal):Promise<{operationRef:string;status:string;settled:boolean;duplicate:boolean;blockedReason?:string}>;
  receipt(source:BotPlanActor,attemptId:string,clientRequestId:string):unknown;
};
type SoftwareFixtureBridge={
  approvals(f:ReturnType<typeof fixture>):AcceptedApprovals;
  approvalEvidence(input:ApprovalInput):{id:string;digest:string};
  connect(f:ReturnType<typeof fixture>&{attempts:BotAttemptService;repo:BotArtifactRepository;quality:BotQualityService;gitAuthority:M14GitArtifactAuthority;approvals:AcceptedApprovals}):SoftwareAuthorityContract;
};
const privateSoftware=(r:string)=>join(r,'userData','bot-software-verification');
type EvidenceAuthority=import('./evidence-service').EvidenceAuthority;
const bridge:SoftwareFixtureBridge={
  approvals: f=>new SoftwareVerificationApprovals({db:f.db,actors:f.actors,plans:f.plans,
    validateRuntime:recipe=>assertBundledSoftwareNode(nativeRoot,recipe),
    probeEnvironment:recipe=>probeBundledSoftwareNode(nativeRoot,privateSoftware(f.root),recipe)}),
  approvalEvidence: softwareVerificationApprovalEvidence,
  connect: f=>new SoftwareEvidenceAuthority({attempts:f.attempts,artifacts:f.repo,
    approvals:f.approvals as SoftwareVerificationApprovals,quality:f.quality,git:f.gitAuthority,root:privateSoftware(f.root)}),
};

const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',cwd,'-c','core.hooksPath=/dev/null','-c','protocol.allow=never',...args], {
  encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin',HOME:box,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',
    GIT_AUTHOR_DATE:'2026-12-09T13:00:00Z',GIT_COMMITTER_DATE:'2026-12-09T13:00:00Z'},stdio:['ignore','pipe','pipe'],
}).trim();

async function seed(mode:typeof scenario){
  scenario=mode;
  const f=executionFixture({softwareBridge:bridge}),{quality,repo,attempts}=f;
  const baseline=realpathSync(f.dir);
  git(baseline,'init','--initial-branch=main');git(baseline,'config','user.name','A033 local controlled author');git(baseline,'config','user.email','fixture@example.invalid');
  mkdirSync(join(baseline,'rules'));
  writeFileSync(join(baseline,'rules','limit.txt'),'18\n');
  writeFileSync(join(baseline,'input.json'),'{"amounts":[-2,7,18,30,42]}\n');
  const tally=readFileSync(join(box,'data','tally.mjs'),'utf8');
  writeFileSync(join(baseline,'tally.mjs'),tally);
  git(baseline,'add','--','rules/limit.txt','input.json','tally.mjs');git(baseline,'commit','-m','Original exact baseline');
  const base=git(baseline,'rev-parse','HEAD');
  const a=f.reserve('one'),author=f.childFor(a.id,f.author);
  const workspaces=new GitWorkspaces({store:f.store,home:f.root,command:async(cwd,command,args,timeout,options)=>{
    if(command!=='git')throw Error('Only local Git setup is allowed');
    return runWorkspaceCommand(cwd,'/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','protocol.allow=never',...args],timeout,{...options,strictLocalGit:true});
  }});
  const workspace=await workspaces.create({parentTaskId:f.actor.taskId,childTaskId:author.taskId,projectId:'project',projectName:'A033 private',
    title:'Original A033 implementation V1',cwd:baseline,expectedBranch:'main',expectedRoot:baseline,baseCommit:base});
  if(!workspace)throw Error('Original Git worktree not allocated');
  f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(workspace.cwd,author.taskId);
  writeFileSync(join(workspace.cwd,'tally.mjs'),tally+'\n// Exact approved candidate V1 shared by the two scopes.\n');
  git(workspace.cwd,'add','--','tally.mjs');git(workspace.cwd,'commit','-m','Exact approved candidate V1');
  const commit=git(workspace.cwd,'rev-parse','HEAD'),hashBefore=sha(readFileSync(join(workspace.cwd,'tally.mjs')));
  const storeArtifacts=new BotArtifactService(attempts,repo,f.gitAuthority),gitInputs=new M14GitInputAuthority({store:f.store,attempts,artifacts:repo,plans:f.plans});
  storeArtifacts.attachGitInputs((row,proof)=>gitInputs.verifyCandidate(row,proof));
  const artifact=storeArtifacts.submit(f.source(author),{attemptId:a.id,clientRequestId:'candidate-v1',outputKey:'out',sections:f.sections('implementation'),
    gitCandidate:{workspaceId:workspace.workspace.workspace_id,commitSha:commit}});
  expect(artifact.gitProof).toMatchObject({baseCommit:base,commitSha:commit});
  const physicalSource=f.gitAuthority.historicalSource(repo.exact(f.runId,artifact.ref,true),f.scope.projectId,f.scope.teamId).after;
  expect(physicalSource).toMatchObject({cwd:workspace.cwd,ref:commit,commit});
  const software=f.software!;
  async function verify(attemptId:string,child:ReturnType<typeof f.childFor>,check:Check,requestId:string,expected:string){
    const input={attemptId,clientRequestId:requestId,target:artifact.ref,check};
    const receipt=await software.verify(f.source(child),input,new AbortController().signal);
    expect(receipt).toMatchObject({status:expected,duplicate:false,settled:true});
    const indexed=software.receipt(f.source(child),attemptId,requestId);
    expect(indexed).toMatchObject({operationRef:receipt.operationRef,status:expected,settled:true});
    expect(await software.verify(f.source(child),input,new AbortController().signal)).toMatchObject({operationRef:receipt.operationRef,duplicate:true,status:expected});
    const evidence=f.evidence.register(f.source(child),{attemptId,operationRef:receipt.operationRef});
    expect(evidence.proof.observations).toMatchObject([{key:check.kind==='author-self-test'?check.key:check.dimension,status:expected,target:artifact.ref}]);
    return {receipt,evidence,requestId};
  }
  function validate(attemptId:string,child:ReturnType<typeof f.childFor>){
    const observed=f.documentEvidence.verify(f.source(child),{attemptId,clientRequestId:'exact-report-validation',kind:'validation',validationKey:'check'});
    expect(observed.proof.observations[0].status).toBe('pass');
    f.evidence.register(f.source(child),{attemptId,operationRef:observed.operationRef});
  }
  function dimension(attemptId:string,child:ReturnType<typeof f.childFor>,target:BotArtifactRef,binding:ReturnType<typeof f.binding>,name:string){
    const observed=f.documentEvidence.verify(f.source(child),{attemptId,clientRequestId:'verified-criterion-'+name,kind:'review',target,binding,dimension:name});
    expect(observed.proof.observations[0].status).toBe('pass');
    const {id}=f.evidence.register(f.source(child),{attemptId,operationRef:observed.operationRef});
    return {name,verdict:'PASS' as const,evidenceIds:[id],findings:[]};
  }
  const authorTest=await verify(a.id,author,{kind:'author-self-test',key:'check'},'author-exact-v1','pass');
  f.finish(a.id,author);
  const c=f.reserve('cases'),writer=f.childFor(c.id,f.tester),cases=f.artifacts.submit(f.source(writer),{attemptId:c.id,clientRequestId:'same-frozen-cases',outputKey:'out',
    sections:{...f.sections('test-cases'),cases:frozenCases().markdown},gitCandidate:null});
  validate(c.id,writer);f.finish(c.id,writer);
  const k=f.reserve('coverage'),coverer=f.childFor(k.id,f.reviewer),coverReport=f.publish(k.id,coverer,'report','review');
  validate(k.id,coverer);
  const coverBinding=f.binding('coverage');
  const cover=quality.submitReview(f.source(coverer),{attemptId:k.id,clientRequestId:'exact-cases-coverage',target:cases.ref,binding:coverBinding,report:coverReport.ref,
    dimensions:[dimension(k.id,coverer,cases.ref,coverBinding,'coverage-current')]});
  expect(cover.verdict).toBe('PASS');f.finish(k.id,coverer);
  const q=f.reserve('qa'),qa=f.childFor(q.id,f.tester);
  expect(qa.taskId).not.toBe(author.taskId);
  const binding=f.binding('qa'),key='rule:'+binding.ruleId+':'+binding.checkKey;
  const qaCheck:Check={kind:'actual-test',binding,dimension:'due-count'};
  const observed=await verify(q.id,qa,qaCheck,'original-independent-v1',mode.toLowerCase());
  const detail=observed.evidence.proof.observations[0].detail;
  if(mode==='BLOCKED')expect(observed.receipt.blockedReason).toBe('candidate-files-missing');
  else expect(observed.evidence.proof.fullOutput?.complete).toBe(true);
  const report=f.artifacts.submit(f.source(qa),{attemptId:q.id,clientRequestId:'qa-original-report',outputKey:'report',
    sections:{...f.sections('test-report'),environment:detail},gitCandidate:null});
  validate(q.id,qa);
  const findings=mode==='FAIL'?[{id:'A033-EDGE',location:'tally.mjs / due-from-stdin',description:'实际独立边缘输入的输出与已批准预期不符'}]:[];
  const submit={attemptId:q.id,clientRequestId:'review-decision-original',target:artifact.ref,binding,report:report.ref,
    dimensions:[{name:'due-count',verdict:mode,evidenceIds:[observed.evidence.id],findings}]};
  const receipt=quality.submitReview(f.source(qa),submit);
  expect(receipt).toMatchObject({verdict:mode,targetVersionId:artifact.ref.versionId,reportVersionId:report.ref.versionId,reviewerId:f.tester.id});
  const before=quality.failureCycle(artifact.artifactId,key);
  let attemptedReclassificationError:string|null=null;
  if(mode==='FAIL'){
    try{quality.submitReview(f.source(qa),{...submit,clientRequestId:'attempt-reclassify-known-fail',dimensions:submit.dimensions.map(row=>({...row,verdict:'BLOCKED',findings:[]}))});}
    catch(e){attemptedReclassificationError=(e as Error).message;}
    expect(attemptedReclassificationError).toMatch(/已有明确判决|已知明确失败/);
    expect(quality.failureCycle(artifact.artifactId,key)).toEqual(before);
  }
  expect(before).toMatchObject({count:mode==='BLOCKED'?0:1,executionFault:false});
  f.finish(q.id,qa);
  const gate=quality.refreshNode(f.runId,'one');
  expect(gate.status).toBe(mode);
  expect(gate.gates).toContainEqual(expect.objectContaining({key,status:mode,receiptId:receipt.id,targetVersionId:artifact.ref.versionId}));
  expect(quality.deliveryReadiness(f.runId).ready).toBe(false);
  expect(repo.history(f.runId,artifact.artifactId).map(v=>[v.ref.versionId,v.ref.ordinal])).toEqual([[artifact.ref.versionId,1]]);
  expect(git(workspace.cwd,'rev-parse','HEAD')).toBe(commit);
  expect(git(workspace.cwd,'status','--porcelain=v1')).toBe('');
  expect(sha(readFileSync(join(workspace.cwd,'tally.mjs')))).toBe(hashBefore);
  expect(git(baseline,'rev-parse','HEAD')).toBe(base);
  const end=f.db.prepare("SELECT payload_json FROM bot_work_events WHERE work_run_id=? AND kind='software-verification-finished' AND causation_id=?").pluck().get(f.runId,observed.receipt.operationRef.slice('software-check:'.length)) as string;
  const termination=JSON.parse(end),actualRawReport=termination.report?JSON.parse(repo.content.read(repo.owner(f.work.id),'evidence',termination.report).toString('utf8')):null;
  if(mode==='FAIL'){
    expect(actualRawReport.snapshot.commit).toBe(commit);
    expect(actualRawReport.cases.find((v:{id:string})=>v.id==='due-from-stdin')).toMatchObject({status:'fail',exitCode:0});
    expect(actualRawReport.isolation).toEqual({snapshotWritable:false,originalReadable:false,scratchRoundTrip:true});
  }
  f.store.endTurn(f.actor.turnId,'completed');
  const active=f.db.prepare('SELECT run_id,task_id FROM capability_runs WHERE ended_at IS NULL').all() as {run_id:string;task_id:string}[];
  for(const item of active)f.store.finishRun(item.run_id,item.task_id,'stopped',null);
  expect(f.db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()).toBe(0);
  expect(f.db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
  expect(f.db.pragma('quick_check',{simple:true})).toBe('ok');expect(f.db.pragma('foreign_key_check')).toEqual([]);
  f.db.pragma('wal_checkpoint(TRUNCATE)');f.db.close();
  const evidence={kind:mode,dbSha256:sha(readFileSync(join(f.root,'userData','smartdd.db'))),root:f.root,data:join(f.root,'userData'),project:baseline,
    projectId:f.scope.projectId,teamId:f.team.id,teamName:f.team.name,groupId:f.team.groupId,workId:f.work.id,workRunId:f.runId,title:f.work.requirement.title,
    candidate:{commit,base,tallySha256:hashBefore,path:join(workspace.cwd,'tally.mjs'),workspaceId:workspace.workspace.workspace_id,ref:artifact.ref,author,attemptId:a.id},storedAuthorTest:authorTest,
    review:{caseCoverage:cover,qa:{...observed,actor:qa,attemptId:q.id,report:report.ref,receipt,count:before.count,key,attemptedReclassificationError,detail,findings,termination,actualRawReport}},
    projectedGate:gate.gates.find(entry=>entry.key===key)};
  save('seed-'+mode+'.json',evidence);
  return evidence;
}

it('A033 on original package services: independent BLOCKED versus actual FAIL on the same exact approved Git SHA',async()=>{
  const blocked=await seed('BLOCKED'),failed=await seed('FAIL');
  expect(blocked.candidate.commit).toBe(failed.candidate.commit);
  expect(blocked.candidate.base).toBe(failed.candidate.base);
  expect(blocked.candidate.tallySha256).toBe(failed.candidate.tallySha256);
  expect(blocked.candidate.ref.versionId).not.toBe(failed.candidate.ref.versionId);
  save('paired-seed.json',{controlled:'Synthetic launch and bindings only; real Git, sealed approvals, local bundled runner, production quality receipts. No model or credential.',
    seeds:{BLOCKED:blocked,FAIL:failed}});
},50000);
