from pathlib import Path
p=Path("/private/tmp/willyou-m17-a085-e-mXMq0ppW/driver.mjs")
s=p.read_text()
begin=s[:s.index("function inspectSelection(")]
begin=begin.replace("/private/tmp/willyou-m17-a085-e-mXMq0ppW","/private/tmp/willyou-a054-e.oEiSaBgn").replace("app-seed-before.json","seed.json")
start=begin.index("assert.equal(seed.userData,userData);")
end=begin.index("const packageRoot",start)
begin=begin[:start]+"""assert.equal(seed.caseId,'M17-A054');
assert.equal(seed.db,db);
assert.equal(seed.dbSha256,shaFile(db));
assert(seed.allPhysicalCarriersClosed);
const [w1,w2,w3]=seed.works;
const initialAuthor=seed.attempts['original-author'],newAuthor=seed.attempts['rework-author'];
assert.equal(initialAuthor.taskId,newAuthor.taskId);
assert.equal(initialAuthor.bindingId,newAuthor.bindingId);
assert.equal(initialAuthor.delegationId,newAuthor.delegationId);
assert.notEqual(initialAuthor.turnId,newAuthor.turnId);
assert.notEqual(initialAuthor.runId,newAuthor.runId);
const approvedRoot='/private/tmp/willyou-a040-fix.VxY3mvUs';
const verification=JSON.parse(readFileSync(join(evidence,'package-verification.json'),'utf8'));
assert.equal(shaFile(join(approvedRoot,'package-source-final.sha256')),verification.frozenInputsSha256);
assert.equal(shaFile(join(approvedRoot,'final-source.sha256')),verification.currentSourceSha256);
"""+begin[end:]
begin=begin.replace("caseId:'M17-A085'","caseId:'M17-A054'").replace("seed.dbSHA256","seed.dbSha256")
begin=begin.replace("controlled-content fixture with actual packaged App, background CDP renderer chrome","controlled local FIFO receipt fixture with real packaged App, background CDP renderer")
start=begin.index("const tables=")
end=begin.index("let app,owner",start)
begin=begin[:start]+"""const tables=[
 'bot_execution_attempts','bot_admissions','bot_member_queue_order','agent_directory_queue',
 'agent_delegations','agent_delegation_attempts','agent_turns','capability_runs','bot_review_receipts',
 'bot_artifacts','bot_artifact_versions','bot_budget_operations'
];
function dbObservation(){
 const rows=Object.fromEntries(tables.map(table=>{
   const values=readSql('SELECT * FROM '+table+' ORDER BY rowid');
   assert(values.length>0,table+' projection is empty');
   return [table,{rows:values.length,sha256:shaText(JSON.stringify(values))}];
 }));
 const affected=readSql('SELECT id,work_id,work_run_id,state,agent_task_id,agent_run_id,agent_turn_id,delegation_id FROM bot_execution_attempts ORDER BY created_at,ordinal');
 for(const attempt of Object.values(seed.attempts)){
   const row=affected.find(x=>x.id===attempt.attemptId);
   assert(row);
   assert.equal(row.work_id,attempt.workId);
   assert.equal(row.work_run_id,attempt.workRunId);
   assert.equal(row.state,'completed');
   assert.equal(row.agent_task_id,attempt.taskId);
   assert.equal(row.delegation_id,attempt.delegationId);
 }
 const external={providers:readSql('SELECT count(*) AS n FROM ai_providers')[0].n,secrets:readSql('SELECT count(*) AS n FROM app_secrets')[0].n};
 assert.deepEqual(external,{providers:0,secrets:0});
 return {rows,affected,external};
}
const initial=dbObservation();
step('before-app-readonly-database',initial);
"""+begin[end:]
end=s[s.index("}catch(error){\n bodyError=error;"):]
end=end.replace("a085-normal-private-quit","a054-normal-private-quit").replace("same-readonly-artifact-contents-and-business-rows","same-original-attempts-admissions-fifo-and-receipts")
body=Path("driver-body.mjs").read_text()
begin=begin.replace("const exe=realpathSync","assert.equal(packageRoot,verification.appPath);\nconst exe=realpathSync")
Path("driver.mjs").write_text(begin+body+end)
