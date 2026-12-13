it('A101 seed only: retain accepted OFF snapshot and active separate eligible members for real configuration UI',async()=>{
  const f=executionFixture({documentFlow:true,independentDocumentFlow:true});
  const team=f.teams.getTeam({projectId:f.scope.projectId,teamId:f.scope.teamId});
  const frozen=f.actors.snapshot(f.runId,f.work.id);
  expect(team.ruleRevision.rules.ordinaryBugReview).toEqual({kind:'default-skip'});
  expect(frozen.team.ruleRevision).toEqual(team.ruleRevision);
  expect(f.author.id).not.toBe(f.reviewer.id);
  expect(f.tester.id).not.toBe(f.reviewer.id);
  expect(f.reviewer.state).toBe('active');
  expect(f.reviewer.revision.config.name).toBe('reviewer');
  // Settle only the knowingly synthetic preparatory lead. The existing
  // accepted Work and all frozen contract rows remain as created by production.
  f.store.endTurn(f.actor.turnId,'completed');
  f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
  expect(f.db.prepare("SELECT count(*) FROM capability_runs WHERE ended_at IS NULL").pluck().get()).toBe(0);
  for(const table of ['bot_execution_attempts','agent_delegations','ai_providers','app_secrets']){
    expect(f.db.prepare('SELECT count(*) FROM '+table).pluck().get()).toBe(0);
  }
  const exportRoot=realpathSync(process.env.WILLYOU_A101_E_ROOT!);
  expect(exportRoot).toBe('/private/tmp/willyou-a101-ui.rNsnSvPu');
  const userData=realpathSync(join(exportRoot,'userData')),db=join(userData,'smartdd.db');
  expect(readdirSync(userData)).toEqual([]);
  cpSync(join(f.root,'work-content'),join(userData,'bot-work-content'),{recursive:true,errorOnExist:true,force:false});
  cpSync(join(f.root,'config-content'),join(userData,'bot-content'),{recursive:true,errorOnExist:true,force:false});
  await f.db.backup(db);
  const cold=new Database(db,{fileMustExist:true,readonly:true});
  try{
    expect(cold.pragma('integrity_check',{simple:true})).toBe('ok');
    expect(cold.pragma('foreign_key_check')).toEqual([]);
    expect(cold.prepare('SELECT count(*) FROM bot_work_runs').pluck().get()).toBe(1);
  }finally{cold.close();}
  writeFileSync(join(exportRoot,'evidence','seed.json'),JSON.stringify({caseId:'M17-A101',db,userData,dbSha256:createHash('sha256').update(readFileSync(db)).digest('hex'),
    team:{projectId:f.scope.projectId,teamId:f.scope.teamId,teamName:team.name,configRevision:team.configRevision,rules:team.ruleRevision},
    other:{projectId:f.other.projectId,teamId:f.other.id,teamName:f.other.name,rules:f.other.ruleRevision},
    oldWork:{id:f.work.id,title:f.work.requirement.title,runId:f.runId,planId:f.checked.id,rule:frozen.team.ruleRevision},
    actors:{author:f.author.id,qa:f.tester.id,reviewer:{id:f.reviewer.id,name:f.reviewer.revision.config.name}},
    scope:'newly prepared OFF work through production host under controlled prerequisite; no model and no GUI in this seed'
  },null,2)+'\n',{mode:0o600});
});
