from pathlib import Path
s=Path("/private/tmp/willyou-a054-e.oEiSaBgn/driver.mjs").read_text()
head=s[:s.index("const tabs=")]
head=head.replace("/private/tmp/willyou-a054-e.oEiSaBgn","/private/tmp/willyou-a097-plan-e.BAsTCthI")
start=head.index("const evidence=join(root,'evidence')")
end=head.index("const packageRoot",start)
head=head[:start]+"""const scenario=process.argv[2];
assert(['rejected','repaired'].includes(scenario));
const workspace=realpathSync(join(root,scenario));
const evidence=join(root,'evidence',scenario),source=join(root,'source');
const seed=JSON.parse(readFileSync(join(evidence,'seed.json'),'utf8'));
const userData=realpathSync(join(workspace,'userData')),home=realpathSync(join(workspace,'home')),cliHome=realpathSync(join(workspace,'cli-home'));
const db=realpathSync(join(userData,'smartdd.db')),stat=lstatSync(db,{bigint:true});
const shaFile=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const shaText=value=>createHash('sha256').update(value).digest('hex');
assert.equal(seed.caseId,'M17-A097');
assert.equal(seed.scenario,scenario);
assert.equal(seed.db,db);
assert.equal(seed.dbSha256,shaFile(db));
const approvedRoot='/private/tmp/willyou-a040-stale.3zuYesfa';
const verification=JSON.parse(readFileSync(join(root,'evidence','package-verification.json'),'utf8'));
assert.equal(verification.asarSha256,'bbcd66540e0ecb13c98ddbbc2d984e5725e5f27abbb2d3fa85f22c567dba3693');
assert.equal(shaFile(join(approvedRoot,'evidence','package-inputs.sha256')),verification.frozenInputsSha256);
assert.equal(shaFile(join(approvedRoot,'evidence','package-source-delta.sha256')),verification.currentSourceSha256);
"""+head[end:]
head=head.replace("caseId:'M17-A054'","caseId:'M17-A097',scenario").replace("controlled local FIFO receipt fixture with real packaged App, background CDP renderer","two isolated plan checkpoints with real packaged App, background CDP renderer")
start=head.index("const tables=[")
end=head.index("let app,owner",start)
head=head[:start]+"""const tables=['bot_plan_revisions','bot_plan_heads','bot_launch_preparations','bot_execution_attempts','agent_delegations',
 'agent_tasks','agent_turns','capability_runs','bot_team_execution_snapshots','bot_artifact_versions'];
function dbObservation(){
 const scopes=Object.fromEntries(tables.map(table=>{
   const rows=readSql('SELECT * FROM '+table+' ORDER BY rowid');
   return [table,{count:rows.length,sha256:shaText(JSON.stringify(rows))}];
 }));
 const runs=readSql('SELECT id,work_id,team_id,project_id,current_plan_revision_id,current_plan_digest,launch_receipt_id FROM bot_work_runs ORDER BY rowid');
 const nodes=readSql('SELECT work_run_id,plan_revision_id,node_key,contract_digest,dependencies_json,instance_id FROM bot_plan_nodes ORDER BY rowid');
 const launch=readSql('SELECT id,work_id,client_request_id,state,receipt_id,reject_reason,work_run_id FROM bot_launch_preparations ORDER BY rowid');
 const actual=Object.fromEntries(Object.keys(seed.counts).map(table=>[table,readSql('SELECT count(*) n FROM '+table)[0].n]));
 assert.deepEqual(actual,seed.counts);
 assert.equal(scopes.bot_execution_attempts.count,0);
 assert.equal(scopes.agent_delegations.count,0);
 assert.equal(readSql('SELECT count(*) n FROM ai_providers')[0].n,0);
 assert.equal(readSql('SELECT count(*) n FROM app_secrets')[0].n,0);
 const refusal=launch.find(r=>r.receipt_id===seed.preflight.receipt.id);
 assert(refusal);
 assert.deepEqual([refusal.work_id,refusal.client_request_id,refusal.state,refusal.reject_reason,refusal.work_run_id],
   [seed.main.workId,seed.preflight.clientRequestId,'rejected','preflight-blocked',null]);
 if(scenario==='repaired'){
   assert(runs.some(r=>r.id===seed.runId&&r.current_plan_revision_id===seed.current.id&&r.work_id===seed.main.workId));
   assert(runs.some(r=>r.id===seed.side.runId&&r.current_plan_revision_id===seed.side.plan.id&&r.work_id===seed.side.workId));
 }
 return {scopes,runs,nodes,launch};
}
const initial=dbObservation();
if(seed.cloneOfClosedPriorReadOnlyBusinessProjectionVerified){
 const prior=JSON.parse(readFileSync(join(root,'evidence','repaired-driver-order-red','actual-app.json'),'utf8'));
 assert.deepEqual(initial,prior.steps.find(s=>s.name==='closed-backup-authority-before-ui').details);
}
step('closed-backup-authority-before-ui',initial);
"""+head[end:]
tail=s[s.index("}catch(error){\n bodyError=error;"):]
tail=tail.replace("a054-normal-private-quit","a097-normal-private-quit").replace("same-original-attempts-admissions-fifo-and-receipts","same-plan-diagnostics-original-receipts-and-no-dispatch")
body=Path("driver-body.mjs").read_text()
Path("driver.mjs").write_text(head+body+tail)
