from pathlib import Path
s=Path("/private/tmp/willyou-a054-e.oEiSaBgn/driver.mjs").read_text()
head=s[:s.index("const tabs=")]
head=head.replace("/private/tmp/willyou-a054-e.oEiSaBgn","/private/tmp/willyou-a101-ui.rNsnSvPu")
start=head.index("const evidence=join(root,'evidence')")
end=head.index("const exe",start)
head=head[:start]+"""const stage=process.argv[2];
assert(['save','restart'].includes(stage));
const evidence=join(root,'evidence'),source=join(root,'source');
const seed=JSON.parse(readFileSync(join(evidence,'seed.json'),'utf8'));
const userData=realpathSync(join(root,'userData')),home=realpathSync(join(root,'home')),cliHome=realpathSync(join(root,'cli-home'));
const db=realpathSync(join(userData,'smartdd.db')),stat=lstatSync(db,{bigint:true});
const shaFile=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const shaText=value=>createHash('sha256').update(value).digest('hex');
assert.equal(seed.caseId,'M17-A101');
assert.equal(seed.db,db);
assert.equal(seed.userData,userData);
if(stage==='save')assert.equal(seed.dbSha256,shaFile(db));
assert.notEqual(seed.actors.author,seed.actors.reviewer.id);
assert.notEqual(seed.actors.qa,seed.actors.reviewer.id);
const approvedRoot='/private/tmp/willyou-a041-run.NuTGnpmv';
const verification=JSON.parse(readFileSync(join(evidence,'package-verification.json'),'utf8'));
assert.equal(verification.asarSha256,'325a4ca535e98a36e15cdf5449403f7fcda38886111afe1c3dbf1ce5c7fa975a');
assert.equal(shaFile(join(approvedRoot,'evidence','package-final-inputs.sha256')),verification.frozenInputsSha256);
assert.equal(shaFile(join(approvedRoot,'evidence','final-package-source-delta.sha256')),verification.currentSourceSha256);
const packageRoot=realpathSync(join(approvedRoot,'package-final/mac-arm64/WillYou.app'));
assert.equal(packageRoot,verification.appPath);
"""+head[end:]
head=head.replace("'actual-app.json'","'actual-'+stage+'.json'").replace("caseId:'M17-A054'","caseId:'M17-A101',stage").replace("controlled local FIFO receipt fixture with real packaged App, background CDP renderer","actual packaged configuration with isolated OFF Work seed and background CDP renderer")
start=head.index("const tables=[")
end=head.index("let app,owner",start)
head=head[:start]+"""const stableTables=['bot_team_execution_snapshots','bot_plan_heads','bot_plan_revisions','bot_work_confirmations',
 'bot_launch_preparations','bot_instances','bot_instance_revisions','bot_execution_attempts','agent_delegations',
 'bot_admissions','bot_budget_operations','agent_tasks','agent_turns','capability_runs','ai_providers','app_secrets'];
function dbObservation(){
 const stable=Object.fromEntries(stableTables.map(table=>{
   const rows=readSql('SELECT * FROM '+table+' ORDER BY rowid');
   return [table,{count:rows.length,sha256:shaText(JSON.stringify(rows))}];
 }));
 const runs=readSql('SELECT id,work_id,team_id,project_id,current_plan_revision_id,current_plan_digest,launch_receipt_id FROM bot_work_runs ORDER BY rowid');
 assert.equal(runs.length,1);
 assert.equal(runs[0].id,seed.oldWork.runId);
 assert.equal(runs[0].current_plan_revision_id,seed.oldWork.planId);
 assert.equal(runs[0].work_id,seed.oldWork.id);
 for(const table of ['bot_execution_attempts','agent_delegations','bot_admissions','bot_budget_operations','ai_providers','app_secrets'])assert.equal(stable[table].count,0);
 const [oldSnapshot]=readSql('SELECT * FROM bot_team_execution_snapshots');
 assert.equal(oldSnapshot.work_run_id,seed.oldWork.runId);
 const frozenRules=JSON.parse(oldSnapshot.snapshot_json).team.ruleRevision;
 assert.equal(frozenRules.id,seed.oldWork.rule.id);
 assert.deepEqual(frozenRules.rules,seed.oldWork.rule.rules);
 const teamRows=readSql('SELECT * FROM bot_teams ORDER BY rowid').filter(team=>[seed.team.teamId,seed.other.teamId].includes(team.id));
 assert.equal(teamRows.length,2);
 const ruleRows=readSql('SELECT * FROM bot_rule_revisions ORDER BY revision_no,id').filter(r=>[seed.team.teamId,seed.other.teamId].includes(r.team_id));
 return {stable,runs,teamRows,ruleRows,frozenRules};
}
const initial=dbObservation();
if(stage==='save'){
 const main=initial.teamRows.find(t=>t.id===seed.team.teamId);
 assert.equal(main.config_revision,seed.team.configRevision);
 assert.equal(main.rule_revision_id,seed.team.rules.id);
 assert.equal(initial.ruleRows.filter(r=>r.team_id===main.id).length,1);
}else{
 const saved=JSON.parse(readFileSync(join(evidence,'actual-save.json'),'utf8'));
 assert.equal(saved.status,'observed-pass');
 assert.equal(saved.finalPhysicalExit.state,'stopped');
 assert.deepEqual(initial,saved.steps.find(s=>s.name==='closed-sqlite-after-verified-operation').details);
}
step('before-app-closed-authority',initial);
"""+head[end:]
tail=s[s.index("}catch(error){\n bodyError=error;"):]
tail=tail.replace("a054-normal-private-quit","a101-normal-private-quit")
tail=tail.replace("""  assert.deepEqual(after,initial);
  step('same-original-attempts-admissions-fifo-and-receipts',after);""","""  const main=after.teamRows.find(t=>t.id===seed.team.teamId),old=initial.teamRows.find(t=>t.id===seed.team.teamId);
  if(stage==='save'&&!bodyError){
   assert.deepEqual(after.stable,initial.stable);assert.deepEqual(after.runs,initial.runs);
   assert.deepEqual(after.frozenRules,initial.frozenRules);
   assert.equal(after.ruleRows.length,initial.ruleRows.length+1);
   const newRevision=after.ruleRows.find(r=>r.id===main.rule_revision_id);
   assert(newRevision);
   assert.equal(newRevision.team_id,seed.team.teamId);
   assert.equal(newRevision.revision_no,seed.team.rules.number+1);
   assert.deepEqual(JSON.parse(newRevision.rules_json),{...seed.team.rules.rules,
     ordinaryBugReview:{kind:'required',reviewerInstanceId:seed.actors.reviewer.id}});
   assert.deepEqual(after.ruleRows.filter(r=>r.id!==newRevision.id),initial.ruleRows);
   assert.deepEqual(main,{...old,config_revision:old.config_revision+1,rule_revision_id:newRevision.id});
   assert.deepEqual(after.teamRows.filter(r=>r.id!==main.id),initial.teamRows.filter(r=>r.id!==main.id));
 }else if(stage==='restart')assert.deepEqual(after,initial);
 step('closed-sqlite-after-verified-operation',after);""")
body=Path("driver-body.mjs").read_text()
Path("driver.mjs").write_text(head+body+tail)
