
it('A027/A038 binds private Git command directory and digest to the original issued writer turn',async()=>{
  const f=executionFixture({withReview:false,gitFlow:true,gitPaths:['note.md']});
  const attempt=f.reserve('one'),child=f.childFor(attempt.id,f.author,undefined,true);
  const root=join(f.root,'private author objects'),queue=new DirectoryQueue(f.store),gitExecutable=nativeGitAuthorExecutable.path;
  const env={PATH:'/usr/bin:/bin',HOME:f.root,
    GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0',
    GIT_AUTHOR_NAME:'Controlled fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',
    GIT_COMMITTER_NAME:'Controlled fixture',GIT_COMMITTER_EMAIL:'fixture@example.invalid'};
  const git=(cwd:string,...args:string[])=>execFileSync(gitExecutable,['-C',cwd,...args],{env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  const sha=(input:Buffer|string)=>createHash('sha256').update(input).digest('hex');
  git(f.dir,'init','--initial-branch=main');
  writeFileSync(join(f.dir,'note.md'),'earlier authorized version\n');
  writeFileSync(join(f.dir,'restricted.md'),'unapproved private fixture marker\n');
  git(f.dir,'add','--','note.md','restricted.md');git(f.dir,'commit','-m','original private version');
  const old=git(f.dir,'rev-parse','HEAD');
  writeFileSync(join(f.dir,'note.md'),'current authorized version\n');
  git(f.dir,'add','--','note.md');git(f.dir,'commit','-m','current private version');
  const head=git(f.dir,'rev-parse','HEAD');

  const gitInputs=new M14GitInputAuthority({store:f.store,attempts:f.attempts,artifacts:f.repo,plans:f.plans});
  const resources=new M14BotResourceAuthority(f.store,queue,{
    inspect:(_input,observed)=>({ready:true,proof:{kind:'isolated-worktree',id:'synthetic-scoped-permission',
      digest:botCanonicalDigest('controlled role authorization'),allowedIdentity:directoryIdentity(observed.cwd,[observed.cwd]).identity,immutableInputs:false}}),
    drain:()=>{throw Error('No CLI or native resource launched in this fixture');},
  },()=>[],input=>gitInputs.admission(input));
  const registration=new BotNativeGitRegistration(f.store,root,f.attempts,gitExecutable);
  const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,new BotBudgetService(f.works),'fixture-only',resources);
  const runtime={driverId:'codex-app-server',version:'0.173.0',
    executableDigest:'c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2'} as const;
  const effectiveDigest=sha('exact controlled process launch identity');
  const choice={model:'sample',effort:'high',tier:'ask'};

  let offered:NativeGitAuthorPermit|undefined;
  let prepared:ReturnType<BotNativeGitRegistration['prepare']>|undefined;
  admissions.attachNativeGit({
    prepare:target=>{prepared=registration.prepare(target);return prepared;},
    issue:(target,run)=>{
      if(!offered)throw Error('Test did not supply an approved native permit');
      registration.issue(target,offered,{...run,turnId:target.turnId,effectiveDigest},runtime);
    },
  });

  // Use the production GitWorkspaces path, so the prepared objects, checkout,
  // shared .git and original M14 registration all have real filesystem identity.
  const worktree=await new GitWorkspaces({store:f.store,home:f.root}).create({
    parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:'project',
    projectName:'Private command binding',title:'Scoped writer',cwd:f.dir,
  });
  if(!worktree)throw Error('Original physical worktree missing');
  f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(worktree.cwd,child.taskId);
  const claim=admissions.tryClaim(child.taskId,child.turnId);
  expect(claim.granted,JSON.stringify(claim.admission)).toBe(true);
  const receipt=admissions.prepareNativeGit(child.taskId,child.turnId);
  const prep=prepared;
  if(!receipt||!prep)throw Error('Original fixed command preparation missing its physical identity');
  expect(receipt.receiptDigest).toBe(prep.receiptDigest);
  expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toEqual(prep);
  const writerGit=realpathSync(dirname(prep.objects.path));
  const checkout=realpathSync(prep.checkout.path);
  expect(checkout).toBe(realpathSync(worktree.cwd));
  expect(writerGit).toBe(join(realpathSync(root),attempt.id,'writer.git'));
  expect(prep.sourceHead).toBe(head);
  expect(git(writerGit,'rev-parse','HEAD')).toBe(head);
  expect(git(writerGit,'show','HEAD:note.md')).toBe('current authorized version');
  const restrictedBlob=git(f.dir,'rev-parse','HEAD:restricted.md');
  expect(()=>git(writerGit,'cat-file','-e',restrictedBlob)).toThrow();
  expect(()=>git(writerGit,'cat-file','-e',old+'^{commit}')).toThrow();
  expect(existsSync(join(writerGit,'objects','info','alternates'))).toBe(false);

  const recipe={
    platform:process.platform,arch:process.arch,version:runtime.version,codexExecutableDigest:runtime.executableDigest,
    gitExecutable,writerGit,checkout,sourceHead:head,
  };
  const fixed=fixedCandidateCommand({...recipe,privateWorkdir:true});
  expect(fixed.expected.commandDigest).toBe(sha(fixed.nativeCommand));
  expect(fixed.expected.cwdDigest).toBe(sha(writerGit));
  expect(fixed.toolInput.workdir).toBe(writerGit);
  expect(fixed.toolInput.workdir).not.toBe(checkout);
  const legacyRecipe=fixedCandidateCommand(recipe);
  expect(legacyRecipe.expected.cwdDigest).toBe(sha(checkout));
  expect(legacyRecipe.toolInput).not.toHaveProperty('workdir');
  expect(fixed.toolInput.cmd).toContain('--git-dir="'+writerGit+'"');
  expect(fixed.toolInput.cmd).not.toContain('--work-tree=');
  expect(legacyRecipe.toolInput.cmd).toContain('--work-tree='+checkout);
  expect(fixed.toolInput.cmd).toContain(head);
  const sharedGit=realpathSync(git(checkout,'rev-parse','--path-format=absolute','--git-common-dir'));
  expect(sharedGit).toBe(join(realpathSync(f.dir),'.git'));
  expect(sharedGit).not.toBe(writerGit);
  const policy=projectNativeGitAuthorPolicy({
    workspaceId:worktree.workspace.workspace_id,checkout,writerGit,sharedGit,
    readRoots:prep.readRoots,writeRoots:prep.writeRoots,receiptDigest:prep.receiptDigest,commandDigest:fixed.expected.commandDigest,
  });
  expect(policy.filesystem).toMatchObject({
    ':root':'deny',':minimal':'read',':tmpdir':'deny',':slash_tmp':'deny',[join(checkout,'note.md')]:'write',
  });
  expect(policy.filesystem[checkout]).not.toBe('write');
  expect(policy.filesystem).toMatchObject({[sharedGit]:'deny',[writerGit]:'write',[join(checkout,'.git')]:'deny',
    [join(writerGit,'config')]:'read',[join(writerGit,'objects','info','alternates')]:'deny'});
  expect(policy.filesystem[join(checkout,'restricted.md')]).not.toBe('write');
  const configRoot=join(f.root,'fixture-codex-home'),configPath=join(configRoot,'config.toml');
  mkdirSync(configRoot,{mode:0o700});
  writeFileSync(configPath,policy.toml,{mode:0o600});
  const codexPolicy={profile:policy.profile,configSha256:sha(readFileSync(configPath)),filesystem:policy.filesystem};
  const approved:NativeGitAuthorPermit={receiptDigest:prep.receiptDigest,commandDigest:fixed.expected.commandDigest,codex:codexPolicy};

  const count=(kind:string)=>f.db.prepare('SELECT count(*) FROM bot_work_events WHERE work_run_id=? AND kind=?').pluck().get(f.runId,kind);
  const effects=()=>({prepared:count('native-git-registration-prepared'),scope:count('native-git-registration-scope'),
    issuance:count('native-turn-issue-authorized'),ledger:f.db.prepare(
      'SELECT a.run_id AS runId,b.id AS budgetId,b.state AS budget FROM bot_admissions a JOIN bot_budget_operations b ON b.id=a.budget_operation_id WHERE a.turn_id=?',
    ).get(child.turnId)});
  const physical=()=>({
    parentHead:git(f.dir,'rev-parse','HEAD'),checkoutHead:git(checkout,'rev-parse','HEAD'),writerHead:git(writerGit,'rev-parse','HEAD'),
    projectIndex:sha(readFileSync(git(f.dir,'rev-parse','--path-format=absolute','--git-path','index'))),
    checkoutIndex:sha(readFileSync(git(checkout,'rev-parse','--path-format=absolute','--git-path','index'))),
    privateIndex:sha(readFileSync(join(writerGit,'index'))),
    originalApprovedBytes:sha(readFileSync(join(checkout,'note.md'))),
    originalRestrictedBytes:sha(readFileSync(join(checkout,'restricted.md'))),
  });
  const prepareOriginal=effects(),gitOriginal=physical(),turnOriginal=f.store.turn(child.turnId);
  expect(prepareOriginal).toMatchObject({prepared:1,scope:0,issuance:0,ledger:{runId:null,budget:'reserved'}});
  expect(turnOriginal?.status).toBe('accepted');
  const issue=(runId=child.runId)=>admissions.beforeNativeIssue(child.taskId,child.turnId,runId,choice);

  offered={...approved,commandDigest:sha('A different digest only. This string is never executed nor sent.')};
  expect(offered.commandDigest).not.toBe(approved.commandDigest);
  expect(()=>issue()).toThrow(/命令|command.*digest/i);
  const rejectedState=effects();
  expect(rejectedState).toEqual(prepareOriginal);
  expect(physical()).toEqual(gitOriginal);
  expect(f.store.turn(child.turnId)).toEqual(turnOriginal);
  expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toEqual(prep);

  // Every mutation preserves the exact receipt, command, profile and config
  // digest. Only the named filesystem entry differs from the formal projection.
  const originalPermit=JSON.stringify(approved),policyRejections=[];
  for(const [kind,key] of [['checkout-root-write',checkout],['temporary-root-write',':tmpdir']] as const){
    offered={...approved,codex:{...codexPolicy,filesystem:{...codexPolicy.filesystem,[key]:'write'}}};
    expect(offered.commandDigest).toBe(approved.commandDigest);
    expect(offered.receiptDigest).toBe(approved.receiptDigest);
    expect(offered.codex!.configSha256).toBe(codexPolicy.configSha256);
    expect(offered.codex!.profile).toBe(codexPolicy.profile);
    expect(Object.keys(offered.codex!.filesystem).filter(path=>offered!.codex!.filesystem[path]!==codexPolicy.filesystem[path])).toEqual([key]);
    expect(()=>issue()).toThrow('原生 Git 作者权限与实际工作副本和冻结授权不符');
    const after=effects();
    expect(after).toEqual(prepareOriginal);
    expect(f.store.turn(child.turnId)).toEqual(turnOriginal);
    expect(physical()).toEqual(gitOriginal);
    expect(admissions.prepareNativeGit(child.taskId,child.turnId)).toEqual(prep);
    policyRejections.push({kind,key,originalTurn:f.store.turn(child.turnId)?.status,state:after});
  }
  expect(JSON.stringify(approved)).toBe(originalPermit);
  expect(sha(readFileSync(configPath))).toBe(codexPolicy.configSha256);

  offered=approved;
  expect(()=>issue(f.actor.runId)).toThrow('实际原生 Run 归属不符');
  expect(effects()).toEqual(prepareOriginal);
  expect(issue()).toBe(true);
  const issuedState=effects();
  expect(issuedState).toMatchObject({prepared:1,scope:1,issuance:1,ledger:{runId:child.runId,budget:'issued'}});
  const event=JSON.parse(String(f.db.prepare("SELECT payload_json FROM bot_work_events WHERE kind='native-git-registration-scope' AND causation_id=?").pluck().get(attempt.id)));
  expect(event).toMatchObject({workspaceId:worktree.workspace.workspace_id,sourceHead:head,commandDigest:approved.commandDigest,
    issued:{runId:child.runId,turnId:child.turnId,bindingId:child.bindingId,generation:1,effectiveDigest},
    author:{preparedDigest:prep.receiptDigest,policy:{profile:policy.profile,filesystemDigest:botCanonicalDigest(policy.filesystem),
      configSha256:codexPolicy.configSha256,commandCwdDigest:fixed.expected.cwdDigest}}});
  expect(()=>issue()).toThrow('已有发行意图');
  expect(effects()).toEqual(issuedState);
  expect(physical()).toEqual(gitOriginal);
  // A durable host grant leaves the original turn still unsent. For the
  // next isolated assertion only, drive the normal AgentStore state updates
  // with a controlled native id; no actual Codex, transport or command runs.
  expect(f.store.turn(child.turnId)).toEqual(turnOriginal);
  f.store.dispatchTurn(child.turnId,child.runId);
  f.store.startTurn(child.turnId,'controlled-fixture-native-turn');
  const actor=f.actors.resolve(f.source(child)), row=f.attempts.row(attempt.id);
  expect(actor).toMatchObject({phase:'accepted',workRunId:f.runId,taskId:child.taskId,runId:child.runId,
    turnId:child.turnId,nativeBindingId:child.bindingId,memberId:f.author.id});
  const shown=registration.authorInput(actor,row);
  expect(shown).toEqual({workspaceId:worktree.workspace.workspace_id,checkout,privateGit:writerGit,baseCommit:head,
    readPaths:['note.md'],writePaths:['note.md'],candidateFile:join(writerGit,'willyou-candidate'),toolInput:fixed.toolInput,...fixed.expected});
  const differentTurn=randomUUID();
  expect(()=>registration.authorInput({...actor,turnId:differentTurn},row)).toThrow('原固定 Git 命令不属于当前已发行作者尝试');
  expect(registration.authorInput(actor,row)).toEqual(shown);
  const projector=new TimelineProjector('codex-app-server',Date.now,true,true);
  const evidence=new M14EvidenceAuthority(f.store);
  function observe(label:string,cwd:string,command:string){
    const [item]=projector.project({type:'item.completed',itemType:'commandExecution',nativeItemId:label,
      payload:{id:label,type:'commandExecution',cwd,command,status:'completed',exitCode:0,aggregatedOutput:head+'\n'}});
    const operationRef='m14-item:'+f.store.upsertItem({taskId:child.taskId,runId:child.runId,turnId:child.turnId,
      nativeKey:child.bindingId+':1:'+item.key,type:item.type,payload:item.payload,terminalState:item.terminal});
    return evidence.commandObservation(actor,row,operationRef);
  }
  const same=observe('fixture-original-fixed-command',writerGit,fixed.nativeCommand);
  const wrongCwd=observe('fixture-original-directory-mismatch',checkout,fixed.nativeCommand);
  const wrongCommand=observe('fixture-original-command-mismatch',writerGit,fixed.nativeCommand+' ');
  expect(same.source).toMatchObject({taskId:child.taskId,runId:child.runId,turnId:child.turnId,bindingId:child.bindingId,
    generation:1,driverId:'codex-app-server',nativeTurnId:actor.nativeTurnId});
  expect(same.reported).toMatchObject({cwdDigest:fixed.expected.cwdDigest,commandDigest:fixed.expected.commandDigest,
    fieldProvenance:'codex-native-fields-v1',exitCode:0});
  expect(wrongCwd.reported).toEqual({...same.reported,cwdDigest:sha(checkout)});
  expect(wrongCommand.reported).toEqual({...same.reported,commandDigest:sha(fixed.nativeCommand+' ')});
  const directoryMatches={
    exact:registration.matchesAuthorCommandDirectory(actor,row,same),
    wrongCwd:registration.matchesAuthorCommandDirectory(actor,row,wrongCwd),
    wrongCommand:registration.matchesAuthorCommandDirectory(actor,row,wrongCommand),
    wrongActorTurn:registration.matchesAuthorCommandDirectory({...actor,turnId:differentTurn},row,same),
    wrongCommandTurn:registration.matchesAuthorCommandDirectory(actor,row,{...same,source:{...same.source,turnId:differentTurn}}),
  };
  expect(directoryMatches).toEqual({exact:true,wrongCwd:false,wrongCommand:false,wrongActorTurn:false,wrongCommandTurn:false});

  expect(effects()).toEqual(issuedState);
  expect(physical()).toEqual(gitOriginal);
  console.info(JSON.stringify({case:'A027/A038-author-command-cwd',sourceHead:head,workRun:f.runId,taskId:child.taskId,
    runId:child.runId,turnId:child.turnId,receiptDigest:prep.receiptDigest,expectedCommandDigest:approved.commandDigest,
    rejectedState,policyRejections,issuedState,policyProfile:policy.profile,policyFilesystem:policy.filesystem,policyConfigDigest:codexPolicy.configSha256,persistedAuthorPolicy:event.author.policy,originalTurnStatus:turnOriginal?.status,unchangedPhysicalDigests:gitOriginal,nativeSends:0,directoryMatches,writerCwdDigest:fixed.expected.cwdDigest,legacyCheckoutCwdDigest:legacyRecipe.expected.cwdDigest,exactOriginalOperation:same.originalOperationId,controlledActorHandoff:{readOnlyLookup:true,commandDigest:shown?.commandDigest,wrongTurnDenied:true}}));
},30000);
