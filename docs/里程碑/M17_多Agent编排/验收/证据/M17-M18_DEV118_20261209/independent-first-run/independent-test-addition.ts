  type Dev118Fixture=ReturnType<typeof candidateFixture>;
  type Dev118WorkspaceObservation={workspaceId:string;path:string;repoRoot:string};

  function dev118IndependentFixture(){
    const x=candidateFixture(),evidence=process.env.WY_DEV118_INDEPENDENT_FIXTURE_ROOTS;
    if(evidence){
      expect(realpathSync(x.f.root).startsWith(realpathSync(tmpdir())+'/')).toBe(true);
      writeFileSync(evidence,JSON.stringify({schema:1,pid:process.pid,fixtureRoot:x.f.root,db:join(x.f.root,'state.sqlite'),controlledOnly:true})+'\n',{mode:0o600,flag:'a'});
    }
    return x;
  }

  function dev118ObservationInputs(x:Dev118Fixture){
    const {parent,child}=candidateResourceInputs(x);
    const parentCwd=String(x.f.db.prepare('SELECT cwd FROM tasks WHERE id=?').pluck().get(parent.taskId));
    expect(parentCwd).not.toBe(x.repo);
    expect(parentCwd).not.toBe(x.carrier.path);
    return {parent,child,parentsCwd:parentCwd,childCwd:x.carrier.path};
  }

  function dev118ScopedResource(x:Dev118Fixture,allowed:()=>boolean=()=>true,proofKind:'private-documents'|'isolated-worktree'='private-documents'){
    const scope=dev118ObservationInputs(x),gitInputs=new M14GitInputAuthority({store:x.f.store,attempts:x.f.attempts,artifacts:x.f.repo,plans:x.f.plans});
    const observed: {taskId:string;cwd:string;worktree:Dev118WorkspaceObservation|null}[]=[];
    const authority=new M14BotResourceAuthority(x.f.store,new DirectoryQueue(x.f.store),{
      inspect:(input,o)=>{
        observed.push({taskId:input.taskId,cwd:o.cwd,worktree:o.worktree});
        const parent=input.taskId===scope.parent.taskId,child=input.taskId===scope.child.taskId;
        if(!allowed()||!parent&&!child||o.cwd!==(parent?scope.parentsCwd:scope.childCwd)||
          botCanonicalDigest(input)!==botCanonicalDigest(parent?scope.parent:scope.child))return {ready:false,reason:'controlled-original-native-policy-not-verified'};
        if(proofKind==='private-documents'&&o.worktree)return {ready:false,reason:'controlled-private-execution-has-an-unverified-worktree'};
        return {ready:true,proof:{id:'dev118-controlled-resource-policy',digest:botCanonicalDigest({task:input.taskId,cwd:o.cwd}),
          kind:proofKind,allowedIdentity:directoryIdentity(o.cwd,[o.cwd]).identity,immutableInputs:true}};
      },
      drain:()=>{throw new Error('no resource drain required by the original observation');}
    },()=>[],input=>gitInputs.admission(input),x.proofs);
    return {authority,scope,observed};
  }

  function dev118RegisteredWorkspace(x:Dev118Fixture,id:string):Dev118WorkspaceObservation{
    const row=x.f.db.prepare("SELECT workspace_id workspaceId,path,repo_root repoRoot FROM agent_workspaces WHERE workspace_id=?").get(id);
    expect(row).toBeTruthy();
    return row as Dev118WorkspaceObservation;
  }

  function dev118EffectProjection(x:Dev118Fixture){
    const tables=['tasks','agent_tasks','agent_bindings','agent_turns','capability_runs','agent_workspaces','agent_intents','agent_commit_provenance',
      'agent_delegations','agent_delegation_attempts','agent_directory_queue','bot_work_runs','bot_execution_attempts','bot_admissions','bot_budget_operations','bot_work_actor_bindings','bot_native_profile_probes','capability_run_preparations','capability_run_restrictions','capability_run_processes','capability_resource_leases','capability_lease_resources','capability_resource_operations','bot_work_events'];
    return {db:tables.map(table=>[table,botCanonicalDigest(x.f.db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all())]),
      branchRefs:x.git('for-each-ref','--format=%(refname) %(objectname)','refs/heads'),
      worktrees:x.git('worktree','list','--porcelain'),originalHead:x.git('rev-parse','HEAD'),
      originalIndex:x.git('ls-files','-s'),text:readFileSync(join(x.repo,'local.txt'),'utf8'),untouched:readFileSync(join(x.repo,'untouched.txt'),'utf8')};
  }

  function dev118Completed(x:Dev118Fixture){
    const receipt=x.ledger().execute(x.source,x.req);
    if(receipt.state!=='completed')throw Error('controlled original local Git candidate did not complete');
    expect(x.normal.verify(x.grant,receipt.candidate)).toEqual(receipt.candidate);
    expect(readFileSync(join(x.repo,'local.txt'),'utf8')).toBe(x.prior);
    expect(readFileSync(join(receipt.candidate.worktree.path,'local.txt'),'utf8')).toBe(x.next);
    return receipt;
  }

  actual('DEV118 independent candidate classification cannot authorize a denied native policy or an isolated execution cwd',()=>{
    const x=dev118IndependentFixture();
    const good=dev118ScopedResource(x),before=good.authority.inspect(good.scope.child);
    if(!before.ready)throw Error('controlled original private policy did not prove its actual cwd');
    const completed=dev118Completed(x),registered=dev118RegisteredWorkspace(x,completed.intentId);
    expect(x.proofs.classify(good.scope.child,registered,good.scope.childCwd).kind).toBe('artifact');
    const after=good.authority.inspect(good.scope.child);
    expect(after).toEqual(before);
    const effects=dev118EffectProjection(x);
    const denied=dev118ScopedResource(x,()=>false);
    expect(denied.authority.inspect(denied.scope.child)).toEqual({ready:false,reason:'controlled-original-native-policy-not-verified'});
    expect(denied.authority.verifyCurrent(denied.scope.child,before.proof)).toBe(false);
    const isolated=dev118ScopedResource(x,()=>true,'isolated-worktree');
    expect(isolated.authority.inspect(isolated.scope.child).ready).toBe(false);
    expect(dev118EffectProjection(x)).toEqual(effects);
    const actor=x.f.attempts.verifyActor(x.source,x.attempt.id,'submit-artifact');
    expect(()=>new M14GitArtifactAuthority(x.f.store).verifyGit(actor.actor,actor.row,{workspaceId:completed.intentId,commitSha:completed.candidate.commit})).toThrow();
    expect(dev118EffectProjection(x)).toEqual(effects);
  },60000);

  actual('DEV118 independent known ordinary registered worktree remains visible if a newer host artifact exists',()=>{
    const x=dev118IndependentFixture();
    const resource=dev118ScopedResource(x),ordinaryPath=join(realpathSync(x.f.root),'ordinary-local-worktree'),ordinaryBranch='ordinary-local-fixture';
    const base=x.git('rev-parse','HEAD');x.git('worktree','add','-b',ordinaryBranch,ordinaryPath,base);
    const ordinaryTask=x.f.store.createTask({projectId:'project',dirId:null,cwd:ordinaryPath,parentTaskId:x.f.actor.taskId,title:'Own ordinary local text worktree',
      selection:{driverId:'codex-app-server',profileId:'profile',model:'sample',effort:'high',tier:'ask'}});
    const ordinaryId=randomUUID();
    x.f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?,'ready',?,?)")
      .run(ordinaryId,x.f.actor.taskId,ordinaryTask,x.repo,ordinaryPath,ordinaryBranch,base,'2026-12-08','2026-12-08');
    expect(resource.authority.inspect(resource.scope.parent).ready).toBe(false);
    const receipt=dev118Completed(x);
    const artifact=dev118RegisteredWorkspace(x,receipt.intentId),ordinary=dev118RegisteredWorkspace(x,ordinaryId);
    expect(x.proofs.classify(resource.scope.parent,ordinary,resource.scope.parentsCwd).kind).toBe('ordinary');
    expect(x.proofs.classify(resource.scope.parent,artifact,resource.scope.parentsCwd).kind).toBe('artifact');
    const ordinaryTurn=x.f.store.acceptTurn({taskId:ordinaryTask,clientInputId:'ordinary-local-test',text:'Own synthetic ordinary local workspace observation',sourceKind:'user'}).turn;
    const ordinaryRequest=botAdmissionRequestSchema.parse({...resource.scope.parent,taskId:ordinaryTask,turnId:ordinaryTurn.turn_id});
    const ordinaryResource=new M14BotResourceAuthority(x.f.store,new DirectoryQueue(x.f.store),{
      inspect:(input,o)=>{
        if(input.taskId!==ordinaryTask||o.cwd!==ordinaryPath||o.worktree?.workspaceId!==ordinaryId)return {ready:false,reason:'controlled ordinary identity not verified'};
        return {ready:true,proof:{id:'controlled-ordinary-root-observer',digest:botCanonicalDigest({task:input.taskId,cwd:o.cwd}),kind:'isolated-worktree',
          allowedIdentity:directoryIdentity(o.cwd,[ordinaryPath]).identity,immutableInputs:true}};
      },
      drain:()=>{throw Error('ordinary controlled observation does not issue native work');},
    },()=>[],undefined,x.proofs);
    const stable=dev118EffectProjection(x),ordinaryInspected=ordinaryResource.inspect(ordinaryRequest);
    expect(ordinaryInspected.ready).toBe(true);
    if(!ordinaryInspected.ready)throw Error('existing ordinary resource proof did not retain its original actual root');
    expect(ordinaryInspected.proof.kind).toBe('isolated-worktree');
    expect(ordinaryInspected.proof.resourceIdentity).toBe(directoryIdentity(ordinaryPath,[ordinaryPath]).identity);
    expect(ordinaryResource.verifyCurrent(ordinaryRequest,ordinaryInspected.proof)).toBe(true);
    expect(resource.authority.inspect(resource.scope.parent).ready).toBe(false);
    expect(resource.observed.at(-1)?.worktree?.workspaceId).toBe(ordinaryId);
    expect(resource.authority.inspect(resource.scope.child).ready).toBe(true);
    expect(resource.observed.at(-1)?.worktree).toBeNull();
    expect(dev118EffectProjection(x)).toEqual(stable);
    expect(readFileSync(join(ordinaryPath,'local.txt'),'utf8')).toBe(x.prior);
  },60000);

  for(const unavailable of ['missing-accepted-approval','missing-physical-receipt','missing-completed-receipt','incomplete-completed-payload','unconfirmed-M14-intent','mismatched-recorded-repository','normal-candidate-file-edit'] as const){
    actual('DEV118 independent unverified original '+unavailable+' never disappears from the native execution observation',()=>{
      const x=dev118IndependentFixture();
      const resource=dev118ScopedResource(x),completed=dev118Completed(x),registered=dev118RegisteredWorkspace(x,completed.intentId);
      expect(x.proofs.classify(resource.scope.child,registered,resource.scope.childCwd).kind).toBe('artifact');
      if(unavailable==='missing-accepted-approval'){
        expect(x.f.db.prepare("DELETE FROM bot_work_events WHERE work_run_id=? AND kind='project-text-write-approved'").run(x.f.runId).changes).toBe(1);
      }else if(unavailable==='missing-physical-receipt'){
        expect(x.f.db.prepare("DELETE FROM bot_work_events WHERE kind='project-text-candidate-physical' AND causation_id=?").run(completed.intentId).changes).toBe(1);
      }else if(unavailable==='missing-completed-receipt'){
        expect(x.f.db.prepare("DELETE FROM bot_work_events WHERE kind='project-text-candidate-completed' AND causation_id=?").run(completed.intentId).changes).toBe(1);
      }else if(unavailable==='incomplete-completed-payload'){
        expect(x.f.db.prepare("UPDATE bot_work_events SET payload_json='{}' WHERE kind='project-text-candidate-completed' AND causation_id=?").run(completed.intentId).changes).toBe(1);
      }else if(unavailable==='unconfirmed-M14-intent'){
        expect(x.f.db.prepare("UPDATE agent_intents SET state='needs_review' WHERE intent_id=? AND state='done'").run(completed.intentId).changes).toBe(1);
      }else if(unavailable==='mismatched-recorded-repository'){
        expect(x.f.db.prepare("UPDATE agent_workspaces SET repo_root=? WHERE workspace_id=?").run(x.f.root,completed.intentId).changes).toBe(1);
      }else{
        writeFileSync(join(completed.candidate.worktree.path,'local.txt'),'ordinary new local text after the frozen candidate\n');
      }
      const stable=dev118EffectProjection(x),actualRegistration=dev118RegisteredWorkspace(x,completed.intentId);
      expect(x.proofs.classify(resource.scope.child,actualRegistration,resource.scope.childCwd).kind).toBe('unverified');
      expect(x.proofs.classify(resource.scope.parent,actualRegistration,resource.scope.parentsCwd).kind).toBe('unverified');
      expect(resource.authority.inspect(resource.scope.child).ready).toBe(false);
      expect(resource.authority.inspect(resource.scope.parent).ready).toBe(false);
      expect(dev118EffectProjection(x)).toEqual(stable);
      expect(readFileSync(join(x.repo,'local.txt'),'utf8')).toBe(x.prior);
      expect(x.f.db.prepare('SELECT workspace_id FROM agent_workspaces WHERE workspace_id=?').pluck().get(completed.intentId)).toBe(completed.intentId);
    },60000);
  }
