  const fixtureExport=realpathSync(process.env.WILLYOU_A097_E_ROOT!);
  async function exportSnapshot(scenario:'rejected'|'repaired',extra:Record<string,unknown>){
    const userData=realpathSync(join(fixtureExport,scenario,'userData')),dbFile=join(userData,'smartdd.db');
    expect(readdirSync(userData)).toEqual([]);
    const before=counts();
    expect(before.bot_execution_attempts).toBe(0);expect(before.agent_delegations).toBe(0);
    cpSync(join(initial.root,'work-content'),join(userData,'bot-work-content'),{recursive:true,errorOnExist:true,force:false});
    cpSync(join(initial.root,'config-content'),join(userData,'bot-content'),{recursive:true,errorOnExist:true,force:false});
    await initial.db.backup(dbFile);
    const backup=new Database(dbFile,{fileMustExist:true});
    let closedSyntheticLeadRuns=0;
    try{
      backup.pragma('foreign_keys = ON');
      const store=new AgentStore(backup);
      // Only test-created preparatory carriers in this cold, independent copy
      // are closed. Their plan provenance remains intact without simulating a
      // live provider connection or perturbing the original I scenario.
      const active=backup.prepare('SELECT run_id,task_id FROM capability_runs WHERE ended_at IS NULL').all() as {run_id:string;task_id:string}[];
      const inFlight=backup.prepare("SELECT turn_id,task_id,run_id FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')").all() as {turn_id:string;task_id:string;run_id:string|null}[];
      expect(active.length).toBe(scenario==='rejected'?1:2);
      expect(inFlight.length).toBe(active.length);
      for(const t of inFlight){
        expect(active.some(r=>r.task_id===t.task_id&&r.run_id===t.run_id)).toBe(true);
        store.endTurn(t.turn_id,'completed');
      }
      for(const r of active)store.finishRun(r.run_id,r.task_id,'stopped',null);
      closedSyntheticLeadRuns=active.length;
      expect(backup.prepare('SELECT count(*) FROM ai_providers').pluck().get()).toBe(0);
      expect(backup.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
      expect(backup.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get()).toBe(0);
      expect(backup.pragma('integrity_check',{simple:true})).toBe('ok');
      expect(backup.pragma('foreign_key_check')).toEqual([]);
    }finally{backup.close();}
    const checksum=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
    const plan={id:rejected.id,state:rejected.state,ordinal:rejected.ordinal,diagnostics:rejected.diagnostics,
      original:rejected.original,source:rejected.source,requirementRevisionId:rejected.requirementRevisionId,requirementDigest:rejected.requirementDigest};
    writeFileSync(join(fixtureExport,'evidence',scenario,'seed.json'),JSON.stringify({caseId:'M17-A097',scenario,db:dbFile,
      dbSha256:checksum(readFileSync(dbFile)),userData,fixtureOnlyClosure:{closedSyntheticLeadRuns},counts:before,
      main:{projectId:initial.scope.projectId,teamId:initial.scope.teamId,teamName:initial.team.name,workId:initial.work.id,title:initial.work.requirement.title},
      rejected:plan,preflight:badPrepare,...extra},null,2)+'\n',{mode:0o600});
  }
  await exportSnapshot('rejected',{current:null,runId:null,side:null});
