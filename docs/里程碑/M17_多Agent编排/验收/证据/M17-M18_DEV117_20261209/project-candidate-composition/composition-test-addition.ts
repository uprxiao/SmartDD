
  actual('DEV117 composed host text candidate keeps private execution ownership separate [expected red until production authority exists]',()=>{
    const x=candidateFixture(),observations:{taskId:string;cwd:string;worktree:null|{workspaceId:string;path:string;repoRoot:string}}[]=[];
    const resource=new M14BotResourceAuthority(x.f.store,new DirectoryQueue(x.f.store),{
      inspect:(input,o)=>{observations.push({taskId:input.taskId,cwd:o.cwd,worktree:o.worktree});
        // A controlled policy records raw M14 actual observation only. It is
        // not native/OS authority, and cannot make an unknown worktree safe.
        if(o.worktree)return {ready:false,reason:'controlled-private-carrier-has-distinct-host-candidate'};
        return {ready:true,proof:{id:'controlled-candidate-composition-observer',digest:botCanonicalDigest({task:input.taskId,cwd:o.cwd}),kind:'private-documents',allowedIdentity:directoryIdentity(o.cwd,[o.cwd]).identity,immutableInputs:true}};},
      drain:()=>{throw new Error('not testing resource drain');}
    });
    const row=x.f.attempts.row(x.attempt.id),input=botAdmissionRequestSchema.parse({workId:row.work_id,workRunId:row.work_run_id,attemptId:row.id,memberId:row.member_id,
      taskId:x.source.taskId,turnId:x.source.turnId,profileId:'profile',model:'sample',effort:'high'});
    const before=resource.inspect(input);expect(before.ready).toBe(true);if(!before.ready)throw Error('original private carrier policy did not observe initial root');
    const r=x.ledger().execute(x.source,x.req);expect(r.state).toBe('completed');if(r.state!=='completed')throw Error('original host candidate still unknown');
    expect(readFileSync(join(r.candidate.worktree.path,'local.txt'),'utf8')).toBe(x.next);
    expect(readFileSync(join(x.repo,'local.txt'),'utf8')).toBe(x.prior);
    expect(x.f.db.prepare('SELECT cwd FROM tasks WHERE id=?').pluck().get(x.source.taskId)).toBe(x.carrier.path);
    const after=resource.inspect(input);expect(observations).toHaveLength(2);
    const observedChange={before:{samePrivateCwd:observations[0].cwd===x.carrier.path,worktree:observations[0].worktree},
      after:{samePrivateCwd:observations[1].cwd===x.carrier.path,observedHostCandidateAsExecutionWorktree:observations[1].worktree?.workspaceId===r.candidate.intentId,distinctCandidatePath:observations[1].worktree?.path!==x.carrier.path},
      physicalCandidateCreated:true,originalProjectUnchanged:true,actualHostCandidateReceipt:r.state,actualM14PrivateResourceAfterReady:after.ready,
      controlledObserverOnly:true,notNativeOrProductWriteGrant:true};
    const evidence=process.env.WY_DEV117_COMPOSITION_EVIDENCE;
    if(evidence)writeFileSync(evidence,JSON.stringify(observedChange,null,2)+'\n',{mode:0o600,flag:'wx'});
    // Desired composable boundary after an exact host candidate authority is
    // wired, not a claim that this missing authority currently exists.
    expect(after.ready,'original private host-only execution remains distinct from verified completed host candidate; needs dedicated authority').toBe(true);
  },60000);
