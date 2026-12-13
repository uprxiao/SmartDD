  expect(mode).toBe('BLOCKED');
  expect(commit).toBe('d33908e8878b04caaafc9e6b2e8555662d592c1a');
  const canary=join(workspace.cwd,'necessary-fixture.txt');
  expect(existsSync(canary)).toBe(false);
  const treePaths=()=>git(workspace.cwd,'ls-tree','-r','--name-only',commit).split('\n');
  const frozenPaths=treePaths();
  expect(frozenPaths).toEqual(['input.json','rules/limit.txt','tally.mjs']);
  expect(termination).toMatchObject({status:'blocked',blockedReason:'candidate-files-missing',report:null});
  expect(authorTest.receipt.status).toBe('pass');

  const preflight=probeBundledSoftwareNode(nativeRoot,privateSoftware(f.root),approvedQARecipe);
  expect(preflight).toMatchObject({version:'v24.24.0',isolation:{snapshotWritable:false,originalReadable:false,scratchRoundTrip:true}});
  const original=attempts.row(q.id),blockages=quality.verificationRetryBlockages(original);
  expect(original).toMatchObject({id:q.id,state:'completed'});
  expect(original.settled_at).not.toBeNull();
  expect(blockages).toHaveLength(1);
  expect(blockages?.[0]).toMatchObject({target:artifact.ref,dimension:'due-count'});
  const native=new NativeDocumentWorkRuntime({store:f.store,attempts,softwareEvidence:software as SoftwareEvidenceAuthority} as unknown as ConstructorParameters<typeof NativeDocumentWorkRuntime>[0]);
  const gateCalls:{attemptId:string;allowed:boolean}[]=[];
  f.authority.softwareRetry=old=>{
    const allowed=native.context.reattempt?.(old,'verification-retry')===true;
    gateCalls.push({attemptId:old.id,allowed});
    return allowed;
  };
  const counts=()=>{
    const table=(name:string)=>Number(f.db.prepare('SELECT count(*) FROM '+name).pluck().get());
    return {attempts:table('bot_execution_attempts'),handoffs:table('bot_handoffs'),nativeTurns:table('agent_turns'),
      delegations:table('agent_delegations'),nativeDelegationAttempts:table('agent_delegation_attempts'),
      reviewReceipts:table('bot_review_receipts'),
      explicitRetry:Number(f.db.prepare("SELECT count(*) FROM bot_execution_attempts WHERE work_run_id=? AND reason='verification-retry'").pluck().get(f.runId)),
      nativeIssue:f.db.prepare("SELECT id,causation_id FROM bot_work_events WHERE work_run_id=? AND kind='native-dispatch-intent' ORDER BY seq").all(f.runId),
      softwareStart:f.db.prepare("SELECT id,causation_id FROM bot_work_events WHERE work_run_id=? AND kind='software-verification-started' ORDER BY seq").all(f.runId)};
  };
  const originalCounts=counts();
  const lead=f.source(f.actor),request=f.input('qa','Retry original exact QA after current software environment preflight');
  const tryRetry=()=>{
    let error:string|null=null;
    try{attempts.reserveReattempt(lead,request,q.id,'verification-retry');}catch(e){error=(e as Error).message;}
    return error;
  };
  const nativeBeforeUntracked=native.context.reattempt?.(original,'verification-retry');
  const missingError=tryRetry();
  expect(nativeBeforeUntracked).toBe(false);
  expect(missingError).toBe('缺原尝试明确安全终态及受权续接凭据');
  expect(counts()).toEqual(originalCounts);

  const expectedFacts={status:'?? necessary-fixture.txt',gitHead:commit,
    originalCommitStillMissing:true,hostError:missingError,productionNativeGate:false};
  writeFileSync(canary,'A033 synthetic untracked local check only\n',{flag:'wx',mode:0o600});
  let untracked;
  try{
    untracked={status:git(workspace.cwd,'status','--porcelain=v1'),gitHead:git(workspace.cwd,'rev-parse','HEAD'),
      originalCommitStillMissing:!treePaths().includes('necessary-fixture.txt'),
      hostError:tryRetry(),productionNativeGate:native.context.reattempt?.(original,'verification-retry')};
    expect(untracked).toEqual(expectedFacts);
    expect(counts()).toEqual(originalCounts);
  }finally{rmSync(canary,{force:true});}

  expect(gateCalls).toEqual([{attemptId:q.id,allowed:false},{attemptId:q.id,allowed:false}]);
  expect(quality.failureCycle(artifact.artifactId,key)).toEqual(before);
  expect(quality.refreshNode(f.runId,'one').gates).toContainEqual(expect.objectContaining({key,status:'BLOCKED',receiptId:receipt.id,targetVersionId:artifact.ref.versionId}));
  expect(repo.history(f.runId,artifact.artifactId).map(v=>[v.ref.versionId,v.ref.ordinal])).toEqual([[artifact.ref.versionId,1]]);
  const afterGit={commit:git(workspace.cwd,'rev-parse','HEAD'),tree:git(workspace.cwd,'rev-parse','HEAD^{tree}'),status:git(workspace.cwd,'status','--porcelain=v1'),
    originalBaseHead:git(baseline,'rev-parse','HEAD'),candidateFileSha:sha(readFileSync(join(workspace.cwd,'tally.mjs')))};
  expect(afterGit).toEqual({commit,tree:git(workspace.cwd,'rev-parse',commit+'^{tree}'),status:'',originalBaseHead:base,candidateFileSha:hashBefore});
  expect(readdirSync(privateSoftware(f.root))).toEqual([]);
  save('retry-refused.json',{authorVersion:artifact.ref,approvedIndependentRecipeRequired:approvedQARecipe.requiredFiles,originalGitTreePaths:frozenPaths,actualNativePreflight:preflight,
    executable:node,executableSHA256:approvedRecipe.executableDigest,hostWorkerPid:process.pid,originalQualityReceipt:receipt.id,
    originalIndependentSoftwareOperation:observed.receipt,independentAttempt:{id:original.id,state:original.state,settledAt:original.settled_at},
    qualityBlockageCount:blockages?.length,failureCycle:before,nativeBeforeUntracked,hostReserveError:missingError,
    gateCalls,originalCounts,finalCounts:counts(),untracked,finalGit:afterGit,scratchEmpty:true,
    scope:'Real author fixed runner, committed approval/evidence, healthy packaged Node, production native retry gate and reserve. Actor and safe terminal use controlled fixture prerequisites.'});
