/** One normal local Git owner workflow in a new synthetic repository.
 * The first candidate is legitimate and sealed before any other operation;
 * no mismatching or unfinished candidate is submitted. The second ordinary
 * worktree is only read through the shared state and ordinary merge checker. */
describe('DEV108 independent normal linked operation and historical isolation',()=>{
  it('observes actual linked cherry-pick conflict, resolved pending state, and owner completion without changing a separate sealed candidate',async()=>{
    const f=executionFixture({withReview:false,gitFlow:true,documentOverride:singleContract(['local.txt'])}),g=openLocal(f);
    const first=await g.candidate('one',f.author,'ordinary-sealed-history');
    g.edit(first,{'local.txt':'SEALED OWN FIRST TEXT\n'});
    const original=g.inspectCandidate(first),artifact=g.submit(first,original);
    const physical=new M14GitArtifactAuthority(f.store,'/usr/bin/git');
    const history=()=>physical.historicalSource(f.repo.exact(f.runId,artifact.ref),f.scope.projectId,f.scope.teamId);
    const sealed=history();expect(sealed.before.commit).toBe(original.proof.baseCommit);expect(sealed.after.commit).toBe(original.proof.commitSha);
    const allowedRoot=realpathSync(f.root),home=join(allowedRoot,'independent-ordinary-owner');mkdirSync(home);
    const ordinary=f.store.createTask({projectId:f.scope.projectId,dirId:'dir',cwd:f.dir,title:'Independent ordinary local text',
      selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
    let registering=true;const observedCommands:string[]=[];
    const service=new GitWorkspaces({store:f.store,home,command:async(cwd,command,args,timeout,opts)=>{
      if(command!=='git'||!local(allowedRoot,realpathSync(cwd)))throw Error('only normal fixture local Git');
      const commands=registering?['rev-parse','show-ref','check-ref-format','worktree']:['rev-parse','cherry','log','merge-base','ls-files','diff','--literal-pathspecs'];
      if(!commands.includes(args[0]))throw Error('unexpected ordinary inspection command');
      observedCommands.push(args[0]);return runWorkspaceCommand(cwd,'/usr/bin/git',[...cleanupGitArgs,...args],timeout,{...opts,strictLocalGit:true});
    }});
    const made=await service.create({parentTaskId:f.actor.taskId,childTaskId:ordinary,projectId:f.scope.projectId,projectName:'Independent local text',title:'normal-independent-owner',cwd:f.dir,expectedRoot:realpathSync(f.dir),expectedBranch:'main',baseCommit:g.base});
    expect(made).toBeTruthy();registering=false;const b=realpathSync(made!.cwd),w=made!.workspace;
    expect(b).not.toBe(first.cwd);expect(w.workspace_id).not.toBe(first.workspace.workspace_id);expect(w.state).toBe('ready');expect(JSON.parse(w.deps_result!)).toMatchObject({state:'skipped'});
    f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(b,ordinary); // actual controlled registration, no native run
    const markers=(cwd:string)=>unfinishedGitOperations(cwd,name=>g.git(cwd,'rev-parse','--git-path',name));
    expect(markers(first.cwd)).toEqual([]);expect(markers(b)).toEqual([]);
    // Normal private owner commits on the source and independent checkout;
    // both modify the same ordinary TXT, intentionally requiring a choice
    // during ordinary cherry-pick. No artificial metadata or permission test.
    writeFileSync(join(f.dir,'local.txt'),'SOURCE ORDINARY TEXT\n');g.git(f.dir,'add','--','local.txt');g.git(f.dir,'commit','-m','ordinary source change');
    const sourceHead=g.git(f.dir,'rev-parse','HEAD');
    writeFileSync(join(b,'local.txt'),'OTHER OWN ORDINARY TEXT\n');g.git(b,'add','--','local.txt');g.git(b,'commit','-m','ordinary independent worktree change');
    const prePick=g.git(b,'rev-parse','HEAD');
    let conflictStatus:number|null=null;try{g.git(b,'cherry-pick','-x',sourceHead);}catch(error){conflictStatus=(error as {status?:number}).status??null;}
    expect(conflictStatus).toBe(1);
    const range={branch:'main',base:g.base,head:sourceHead,commits:[sourceHead],files:['local.txt']};
    const firstIndex=sha(readFileSync(join(g.git(first.cwd,'rev-parse','--absolute-git-dir'),'index')));
    function snapshot(){
      const facts=(cwd:string)=>({root:cwd,head:g.git(cwd,'rev-parse','HEAD'),branch:g.git(cwd,'symbolic-ref','--quiet','HEAD'),tree:g.git(cwd,'rev-parse','HEAD^{tree}'),
        porcelain:g.git(cwd,'--no-optional-locks','status','--porcelain=v1'),unmerged:!!g.git(cwd,'ls-files','-u'),markers:markers(cwd),
        indexSha:sha(readFileSync(join(g.git(cwd,'rev-parse','--absolute-git-dir'),'index'))),textSha:sha(readFileSync(join(cwd,'local.txt'))),remote:g.git(cwd,'remote')});
      const names=f.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[];
      const database=names.map(name=>{if(!/^[a-zA-Z0-9_]+$/.test(name))throw Error('unknown table');const rows=f.db.prepare('SELECT * FROM "'+name+'"').all();return {name,count:rows.length,digest:sha(rows.map(row=>JSON.stringify(row)).sort().join('\n'))};});
      return {first:facts(first.cwd),other:facts(b),main:facts(realpathSync(f.dir)),
        registered:sha(g.git(f.dir,'worktree','list','--porcelain')),refs:sha(g.git(f.dir,'show-ref')),database,tableCount:names.length,totalChanges:Number(f.db.prepare('SELECT total_changes()').pluck().get())};
    }
    const observed:unknown[]=[];
    async function inspect(label:string,active:boolean,unmerged:boolean){
      const before=snapshot();
      const merge=await service.checkMerge(b,range,w.branch!,b);
      const own=g.inspectCandidate(first);const retained=history();
      const after=snapshot();expect(after).toEqual(before);expect(before.tableCount).toBe(170);
      expect(before.first.markers).toEqual([]);expect(before.first.unmerged).toBe(false);expect(before.first.porcelain).toBe('');expect(before.first.indexSha).toBe(firstIndex);
      expect(before.first.head).toBe(original.proof.commitSha);expect(own.refused).toBe(false);expect(own.proof).toEqual(original.proof);expect(retained).toEqual(sealed);
      expect(before.other.unmerged).toBe(unmerged);expect(before.other.markers.includes('CHERRY_PICK_HEAD')).toBe(active);
      expect(!before.other.remote&&!before.main.remote&&!before.first.remote).toBe(true);
      if(active){expect(merge.pass).toBe(false);expect(merge.inProgress).toContain('CHERRY_PICK_HEAD');expect(merge.inProgress.includes('unmerged-index')).toBe(unmerged);expect(before.other.head).toBe(prePick);}
      else{expect(merge.pass).toBe(true);expect(merge.inProgress).toEqual([]);expect(before.other.markers).toEqual([]);expect(before.other.porcelain).toBe('');expect(before.other.head).not.toBe(prePick);}
      expect(f.repo.exact(f.runId,artifact.ref).ref).toEqual(artifact.ref);expect(f.db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get()).toBe(1);
      const value={label,actualOrdinaryMergeChecker:merge,originalSealed:{artifactRef:artifact.ref,proof:original.proof,history:retained},independentCurrentProof:own.proof,
        localBefore:before,localAfter:after,unchanged:true,actualOtherMarkers:before.other.markers,actualUnmerged:before.other.unmerged,externalCalls:0,nativeCalls:0};
      save(label,value);observed.push({label,marker:before.other.markers,unmerged:before.other.unmerged,mergePass:merge.pass,originalHistoryUnchanged:true,readonlyUnchanged:true});
    }
    await inspect('01-actual-normal-conflict',true,true);
    // Ordinary test owner chooses the combined text. Index conflicts are now
    // resolved, but Git has not yet ended the actual operation.
    writeFileSync(join(b,'local.txt'),'SOURCE ORDINARY TEXT\nOTHER OWN ORDINARY TEXT\n');g.git(b,'add','--','local.txt');
    await inspect('02-resolved-but-pending',true,false);
    // The owner explicitly completes the one ordinary local operation. No
    // product gate or model continues it; only inspect its genuine result.
    g.git(b,'-c','core.editor=true','cherry-pick','--continue');
    await inspect('03-explicit-owner-completion',false,false);
    expect(g.git(first.cwd,'rev-parse','HEAD')).toBe(original.proof.commitSha);expect(history()).toEqual(sealed);
    g.finish(first,artifact);g.closeLead();
    save('04-summary',{sourceManifestLockedByRunner:true,actualOwnedPrivateRepo:true,actualRegisteredWorktrees:[first.workspace.workspace_id,w.workspace_id],
      originalArtifact:artifact.ref,stages:observed,actualConflictExit:conflictStatus,firstSealedHead:original.proof.commitSha,otherPrePick:prePick,otherFinalHead:g.git(b,'rev-parse','HEAD'),
      readOnlyCommandKinds:[...new Set(observedCommands)],noWrongCandidateSubmitted:true,noOtherBotAttempt:true,externalCalls:0,nativeCalls:0});
  },60000);
});
