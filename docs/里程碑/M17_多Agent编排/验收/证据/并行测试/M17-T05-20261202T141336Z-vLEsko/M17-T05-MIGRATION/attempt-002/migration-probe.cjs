'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const root = path.resolve(process.argv[2] || '');
const repo = path.resolve(process.argv[3] || '');
assert.ok(root.startsWith('/private/tmp/m17-t05-r3.') || root.startsWith('/private/tmp/m17-r3-migration-replay.'));
const attempt = path.dirname(__filename);
assert.equal(path.dirname(attempt), root, 'script must be in a private attempt folder');
const freeze = path.join(root,'freeze');
const input = path.resolve(root,'..','input');
const requireProject = createRequire(path.join(repo,'package.json'));
const Database = requireProject('better-sqlite3');
const ts = requireProject('typescript');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const json = (x)=>JSON.stringify(x);
const digest = (x)=>sha(json(x));
const quote = (n)=>'"'+n.replaceAll('"','""')+'"';
const now='2026-12-02T01:00:00.000Z';
const t=1796173200000;
const checks=[];
let live=[];
const runtime=fs.mkdtempSync(path.join(root,'runtime-'));
const result={schema:'m17-r3-genuine-schema-candidate-migration-v1',scope:'pre-development research; actual frozen production migration runner and SQL, synthetic rows, additive candidate extension; not production M17 implementation or actual startup coordinator',startedAt:new Date().toISOString(),process:{pid:process.pid,node:process.version,electron:process.versions.electron,modules:process.versions.modules,typescript:ts.version,platform:process.platform,arch:process.arch},checks,limitations:[
 'Production migrations.ts runMigrations and planMigrations behavior preserved; only Vite raw-glob/journal imports replaced by literal bindings before TypeScript transpile. No bundled App startup or maintenance-gate acquisition.',
 'All 43 production migrations applied to a new private empty SQLite database, then synthetic M13/M14/M16 records seeded using actual tables. No user database read or rollback executed.',
 'Candidate workflow DDL is intentionally minimal. It checks migration mechanics, revision references and preservation of old schema/rows, not full workflow table design or M17 integration.',
 'Old SQL constraints are executed from the frozen production schema; application service/UI behavior and real queue scheduling are not tested here.',
 'Old-version startup plan rejects a newer migration ledger; an already-connected old writer could still write compatible old tables if maintenance ownership were absent. This design requires real exclusive migration/host gates.',
 'Pre-commit failure rolls back in the real runner. Post-commit downgrade/restoration is neither performed nor safe after new writes. Backup is checked only as separate read-only pre-upgrade evidence.'
]};
const handles=[];
function open(file,options={}){const d=new Database(file,options);handles.push(d);d.pragma('foreign_keys=ON');return d;}
function close(d){if(d.open)d.close();}
function check(id,description,fn){try{const evidence=fn();checks.push({id,status:'passed',description,evidence});console.log(id,'PASS',description);}catch(e){checks.push({id,status:'failed',description,error:String(e),stack:e.stack});console.error(id,'FAIL',e.stack);throw e;}}
function denied(fn,match){let e;try{fn()}catch(x){e=x}assert.ok(e,'expected rejection');assert.match(String(e.message),match);return {code:e.code||null,message:e.message};}
function all(d,q,...args){return d.prepare(q).all(...args)}
function get(d,q,...args){return d.prepare(q).get(...args)}
function row(d,table,values){const k=Object.keys(values);return d.prepare(`INSERT INTO ${quote(table)} (${k.map(quote).join(',')}) VALUES (${k.map(()=>'?').join(',')})`).run(...k.map(n=>values[n]));}
function snapshot(d){
 const schema=all(d,"SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY type,name");
 const data={};
 for(const {type,name} of schema) if(type==='table') data[name]=all(d,'SELECT * FROM '+quote(name)).map(x=>json(x)).sort();
 return {schema,data};
}
function verify(d){const fk=all(d,'PRAGMA foreign_key_check');const integ=all(d,'PRAGMA integrity_check');assert.deepEqual(fk,[]);assert.deepEqual(integ,[{integrity_check:'ok'}]);return {foreignKeyViolations:fk.length,integrity:integ[0].integrity_check,foreignKeys:d.pragma('foreign_keys',{simple:true})};}
function ledger(d){return all(d,'SELECT hash,created_at FROM __drizzle_migrations ORDER BY id')}
function seed(d){
 d.transaction(()=>{
 row(d,'projects',{id:'project-1',name:'fixture',created_at:t,updated_at:t});
 row(d,'project_dirs',{id:'dir-1',project_id:'project-1',path:runtime,label:'fixture',created_at:t,updated_at:t});
 row(d,'ai_profiles',{id:'p1',name:'fixture profile old',runner:'claude',created_at:t,updated_at:t});
 row(d,'ai_tools',{id:'tool1',kind:'claude',executable:'/fixture/not-executed',login:'none',created_at:t,updated_at:t});
 row(d,'ai_providers',{id:'provider1',name:'fixture provider',endpoints:'{}',identity_revision:7,created_at:t,updated_at:t});
 row(d,'ai_run_configs',{profile_id:'p1',tool_id:'tool1',source:'provider',provider_id:'provider1',models:'["fixture-model"]',default_model:'fixture-model',sort_order:1});
 for(const [i,parent] of [['parent',null],['child','parent']]){
  row(d,'tasks',{id:i,project_id:'project-1',dir_id:'dir-1',cwd:runtime,ai_profile_id:'p1',ai_profile_name:'fixture profile old',runner:'claude',title:i,created_at:t,updated_at:t});
  row(d,'ai_task_snapshots',{task_id:i,snapshot:json({tool:'tool1',model:'fixture-model',providerRevision:7})});
  row(d,'agent_tasks',{task_id:i,parent_task_id:parent,selection_json:'{}',created_at:now,updated_at:now});
  row(d,'agent_bindings',{binding_id:'binding-'+i,task_id:i,driver_id:'claude-sdk',profile_id:'p1',continuation_hash:'a'.repeat(64),state_root:runtime,cwd_identity:'dir-identity',created_at:now});
  row(d,'agent_capability_sessions',{capability_session_id:'cap-session-'+i,binding_id:'binding-'+i,revision:1,content_hash:'b'.repeat(64),snapshot_json:'{}',created_at:now});
  row(d,'capability_runs',{run_id:'run-'+i,task_id:i,project_id:'project-1',runner:'claude',state:i==='parent'?'running':'orphaned',started_at:now,binding_id:'binding-'+i,capability_session_id:'cap-session-'+i,generation:1,driver_id:'claude-sdk'});
  row(d,'agent_turns',{turn_id:'turn-'+i,task_id:i,run_id:'run-'+i,client_input_id:'input-'+i,input_ref:'{}',source_kind:i==='parent'?'user':'delegation',status:i==='parent'?'completed':'unknown',accepted_at:now});
 }
 row(d,'agent_directory_queue',{queue_id:'queue-parent',directory_identity:'root-q',task_id:'parent',run_id:'run-parent',kind:'write',state:'active',accepted_order:1,created_at:now});
 row(d,'agent_directory_queue',{queue_id:'queue-child',directory_identity:'root-q',task_id:'child',run_id:'run-child',kind:'write',state:'queued',accepted_order:2,created_at:now});
 row(d,'agent_delegations',{delegation_id:'delegation-1',parent_task_id:'parent',child_task_id:'child',parent_run_id:'run-parent',target_json:'{}',access:'write',request_key:'old-request-1',delivery_state:'running',created_at:now,updated_at:now});
 row(d,'agent_delegation_attempts',{attempt_id:'attempt-1',delegation_id:'delegation-1',ordinal:1,kind:'initial',input_ref:'{}',child_turn_id:'turn-child',created_at:now});
 row(d,'schedule_plans',{id:'plan-1',revision:1,schedule:'{}',config:'{}',grace:0,enabled:1,next_due:t,zone:'UTC',bound_task:'parent',created_at:t,updated_at:t});
 for(const [id,status,inputId,turnId] of [['occ-old','completed','sched-old','turn-parent'],['occ-unknown','unknown','sched-unknown','turn-child']]){
  row(d,'schedule_occurrences',{id,plan_id:'plan-1',revision:1,occurrence_key:id,trigger:'manual',due:t,claimed_at:t,status,attempts:1,task_id:'child',input_id:inputId,snapshot:'{}',turn_id:turnId});
 }
 row(d,'scheduled_turn_origins',{turn_id:'turn-child',occurrence_id:'occ-unknown',task_id:'child',input_id:'sched-unknown',root_turn_id:'turn-child'});
 row(d,'schedule_manual_requests',{plan_id:'plan-1',request_id:'request1',semantic:'fixture',receipt:'{"dispatch":"unknown"}',run_id:'occ-unknown',created_at:t});
 row(d,'schedule_workbench_drafts',{id:'draft-1',revision:1,base_plan_id:'plan-1',base_revision:1,content:'{}',created_at:t,updated_at:t});
 row(d,'schedule_workbench_runs',{run_id:'occ-old',draft_id:'draft-1',request_id:'workbench-request',kind:'trial',draft_revision:1,signature:'fixture',snapshot:'{}',semantic:'fixture',created_at:t});
 })();
}
async function main(){
 let db;
 const dbpath=path.join(runtime,'before-and-after.sqlite');
 try{
  // Independent frozen source and research input verification before constructing the DB.
  const verifyHashes=(base,manifest)=>fs.readFileSync(manifest,'utf8').trim().split('\n').map(line=>{const [expected,...rest]=line.trim().split(/\s+/);const name=rest.join(' ').replace(/^\*/,'');const actual=sha(fs.readFileSync(path.join(base,name)));assert.equal(actual,expected,name);return {name,sha:actual};});
  result.frozenProduction=verifyHashes(freeze,path.join(attempt,'production-source-sha256.txt'));
  result.frozenInputs=verifyHashes(input,path.join(input,'SHA256.txt'));
  const original=fs.readFileSync(path.join(freeze,'src/main/db/migrations.ts'),'utf8');
  const journal=JSON.parse(fs.readFileSync(path.join(freeze,'drizzle/meta/_journal.json'),'utf8'));
  const files=Object.fromEntries(journal.entries.map(e=>['@root/drizzle/'+e.tag+'.sql',fs.readFileSync(path.join(freeze,'drizzle',e.tag+'.sql'),'utf8')]));
  const fromJournal="import journal from '@root/drizzle/meta/_journal.json';";
  const fromGlob="const sqlFiles = import.meta.glob('@root/drizzle/*.sql', {\n  query: '?raw',\n  import: 'default',\n  eager: true,\n}) as Record<string, string>;";
  assert.equal(original.split(fromJournal).length,2);
  assert.equal(original.split(fromGlob).length,2);
  const replaced=original.replace(fromJournal,'const journal='+json(journal)+';').replace(fromGlob,'const sqlFiles='+json(files)+';');
  const suffix=original.slice(original.indexOf('export interface MigrationRecord'));
  assert.equal(replaced.slice(replaced.indexOf('export interface MigrationRecord')),suffix,'no production runner body changes');
  const built=ts.transpileModule(replaced,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
  assert.ok(!built.diagnostics.some(x=>x.category===ts.DiagnosticCategory.Error));
  const compiled=path.join(runtime,'production-runner.cjs');
  fs.writeFileSync(compiled,built.outputText);
  result.runnerSource={originalSha:sha(original),untouchedBodySha:sha(suffix),transpiledSha:sha(built.outputText),compileAdapter:'literal Vite journal and raw glob only; ts.transpileModule ES2022/CommonJS'};
  const {bundledMigrations,runMigrations,planMigrations,runBundledMigrations}=require(compiled);
  const records=bundledMigrations();
  const candidateSql=fs.readFileSync(path.join(attempt,'candidate-m17.sql'),'utf8');
  const candidate={idx:records.length,tag:'R3_CANDIDATE_ONLY_NOT_RELEASE',when:records.at(-1).when+1000,sql:candidateSql,hash:sha(candidateSql)};
  result.sqliteVersion=null;
  db=open(dbpath);
  result.sqliteVersion=get(db,'select sqlite_version() as v').v;
  check('M01','genuine production runner applies all frozen migrations, hashes/watermark/integrity valid',()=>{
   const applied=runBundledMigrations(db);
   assert.deepEqual(applied,records.map(x=>x.tag));
   assert.equal(records.length,43);
   assert.deepEqual(ledger(db),records.map(x=>({hash:x.hash,created_at:x.when})));
   assert.deepEqual(runBundledMigrations(db),[]);
   return {appliedCount:applied.length,first:applied[0],last:applied.at(-1),schemaCount:snapshot(db).schema.length,ledgerHash:digest(ledger(db)),...verify(db)};
  });
  let before,oldHash;
  check('M02','real production table layout holds representative M13/M14/M16 rows and nonterminal history',()=>{
   seed(db);before=snapshot(db);oldHash=digest(before);
   const pick=['ai_profiles','ai_providers','ai_run_configs','ai_task_snapshots','tasks','agent_tasks','agent_bindings','agent_capability_sessions','capability_runs','agent_turns','agent_delegations','agent_delegation_attempts','agent_directory_queue','schedule_plans','schedule_occurrences','schedule_manual_requests','scheduled_turn_origins','schedule_workbench_drafts','schedule_workbench_runs'];
   assert.ok(pick.every(k=>before.data[k].length>0));
   return {oldSnapshotHash:oldHash,rows:Object.fromEntries(pick.map(k=>[k,before.data[k].length])),pending:all(db,"SELECT id,status FROM schedule_occurrences ORDER BY id"),queue:all(db,"SELECT queue_id,state,accepted_order FROM agent_directory_queue ORDER BY accepted_order"),...verify(db)};
  });
  // Leave already-connected, pre-upgrade SQL peer alive; not the production database gate.
  const oldPeer=open(dbpath);
  assert.equal(planMigrations(oldPeer,records).pending.length,0);
  const legacyPreparedUpdate=oldPeer.prepare("UPDATE ai_profiles SET updated_at=? WHERE id='p1'");
  const oldPeerOpenedWatermark=ledger(oldPeer).length;
  // A separate before-upgrade backup via genuine SQLite online backup; no restoration of live db.
  const backpath=path.join(runtime,'before-upgrade.sqlite');
  await db.backup(backpath);
  check('M03','failed late SQL in real migration transaction leaves old logical schema/data/ledger unchanged',()=>{
   const badSql=candidateSql+'\n--> statement-breakpoint\nINSERT INTO missing_failure_injection_table VALUES (1);';
   const bad={...candidate,sql:badSql,hash:sha(badSql)};
   const failure=denied(()=>runMigrations(db,[...records,bad]),/no such table/);
   assert.equal(digest(snapshot(db)),oldHash);
   assert.equal(planMigrations(db,records).pending.length,0);
   assert.equal(get(db,"SELECT count(*) n FROM sqlite_master WHERE name LIKE 'r3_m17_%'").n,0);
   return {failure,oldSchemaDataHashBefore:oldHash,after:digest(snapshot(db)),watermark:ledger(db).length,...verify(db)};
  });
  check('M04','late operation receipt failure also rolls back DDL and migration ledger in actual runMigrations',()=>{
   let observed;
   const error=denied(()=>runMigrations(db,[...records,candidate],{recordCommit:applied=>{
    observed={applied,ledger:ledger(db).length,newTable:get(db,"SELECT 1 v FROM sqlite_master WHERE name='r3_m17_runs'").v};throw new Error('fixture receipt commit failure');
   }}),/fixture receipt commit failure/);
   assert.deepEqual(observed,{applied:[candidate.tag],ledger:44,newTable:1});
   assert.equal(digest(snapshot(db)),oldHash);
   assert.equal(get(db,"SELECT count(*) n FROM sqlite_master WHERE name LIKE 'r3_m17_%'").n,0);
   return {error,insideBeforeFailure:observed,afterRollbackHash:digest(snapshot(db)),watermark:ledger(db).length,...verify(db)};
  });
  check('M05','successful candidate extension applies once, retains byte-for-byte old logical SQL rows/schema and existing migration ledger prefix',()=>{
   const applied=runMigrations(db,[...records,candidate]);
   assert.deepEqual(applied,[candidate.tag]);
   const after=snapshot(db);
   for(const old of before.schema)assert.deepEqual(after.schema.find(x=>x.type===old.type&&x.name===old.name),old,'old schema '+old.name);
   for(const [name,oldRows] of Object.entries(before.data))if(name!=='__drizzle_migrations'&&name!=='sqlite_sequence')assert.deepEqual(after.data[name],oldRows,'old data '+name);
   assert.deepEqual(ledger(db).slice(0,43),records.map(x=>({hash:x.hash,created_at:x.when})));
   assert.deepEqual(runMigrations(db,[...records,candidate]),[]);
   assert.equal(ledger(db).length,44);
   return {applied,oldSchemaObjects:before.schema.length,oldTableRowsCompared:Object.keys(before.data).length-2,watermark:ledger(db).length,schemaHash:digest(after.schema),oldLedgerPrefixStillValid:true,...verify(db)};
  });
  check('M06','candidate immutable workflow revision/run snapshot, restrictive references and operation-key idempotence verified',()=>{
   const rev1={prompts:'version1',profile:'p1',providerRevision:7},rev2={prompts:'version2',profile:'p1',providerRevision:7};
   const profileBefore=get(db,"select snapshot from ai_task_snapshots where task_id='child'").snapshot;
   row(db,'r3_m17_definitions',{definition_id:'workflow',label:'fixture workflow'});
   for(const [id,ordinal,snap] of [['rev1',1,rev1],['rev2',2,rev2]])row(db,'r3_m17_revisions',{revision_id:id,definition_id:'workflow',ordinal,snapshot_json:json(snap),snapshot_hash:sha(json(snap))});
   row(db,'r3_m17_runs',{run_id:'wf-run-1',revision_id:'rev1',status:'unknown',execution_ref:'run-child',profile_snapshot_json:profileBefore,created_at:now});
   row(db,'r3_m17_receipts',{receipt_id:'receipt1',run_id:'wf-run-1',operation_key:'input-x',input_hash:'c'.repeat(64),status:'unknown'});
   const rejects={
    mutateRevision:denied(()=>db.prepare("UPDATE r3_m17_revisions SET snapshot_json='{}' WHERE revision_id='rev1'").run(),/immutable workflow revision/),
    deleteRevision:denied(()=>db.prepare("DELETE FROM r3_m17_revisions WHERE revision_id='rev1'").run(),/FOREIGN KEY constraint failed/),
    mutateSnapshot:denied(()=>db.prepare("UPDATE r3_m17_runs SET profile_snapshot_json='{}' WHERE run_id='wf-run-1'").run(),/immutable workflow run snapshot/),
    duplicateOperation:denied(()=>row(db,'r3_m17_receipts',{receipt_id:'receipt2',run_id:'wf-run-1',operation_key:'input-x',input_hash:'d'.repeat(64),status:'accepted'}),/UNIQUE constraint failed/),
    missingRevision:denied(()=>row(db,'r3_m17_runs',{run_id:'wf-run-bad',revision_id:'missing',status:'queued',profile_snapshot_json:'{}',created_at:now}),/FOREIGN KEY constraint failed/),
   };
   db.prepare("UPDATE ai_providers SET identity_revision=8 WHERE id='provider1'").run();
   const oldRun=get(db,"SELECT r.run_id,r.revision_id,r.profile_snapshot_json,v.snapshot_json FROM r3_m17_runs r JOIN r3_m17_revisions v USING(revision_id) WHERE run_id='wf-run-1'");
   assert.deepEqual(JSON.parse(oldRun.snapshot_json),rev1);
   assert.equal(oldRun.profile_snapshot_json,profileBefore);
   assert.equal(get(db,"SELECT identity_revision FROM ai_providers WHERE id='provider1'").identity_revision,8);
   return {rejects,frozenRun:oldRun,currentProviderRevision:8,newRevision:rev2,...verify(db)};
  });
  check('M07','legacy SQL constraints still reject duplicate/unsafe M14/M16 rows with candidate extension present',()=>{
   const rejects={
    duplicateQueueOrder:denied(()=>row(db,'agent_directory_queue',{queue_id:'duplicate-q',directory_identity:'root-q',task_id:'child',kind:'write',state:'queued',accepted_order:2,created_at:now}),/UNIQUE constraint failed/),
    duplicateDelegateRequest:denied(()=>row(db,'agent_delegations',{delegation_id:'duplicate-d',parent_task_id:'parent',child_task_id:'child',target_json:'{}',access:'write',request_key:'old-request-1',delivery_state:'queued',created_at:now,updated_at:now}),/UNIQUE constraint failed/),
    invalidRunOwner:denied(()=>db.prepare("UPDATE capability_runs SET task_id='child' WHERE run_id='run-parent'").run(),/运行归属不可修改/),
    duplicateScheduleUntilUnknownResolves:denied(()=>row(db,'schedule_occurrences',{id:'duplicate-occ',plan_id:'plan-1',revision:1,occurrence_key:'new-occ',trigger:'manual',due:t+100,claimed_at:t+100,status:'claimed',task_id:'child',input_id:'new-input',snapshot:'{}'}),/UNIQUE constraint failed/)
   };
   // Ordinary valid legacy update proves old schema behavior remains: candidate did not modify old SQL objects.
   const n=db.prepare("UPDATE ai_profiles SET updated_at=? WHERE id='p1'").run(t+1).changes;
   assert.equal(n,1);
   return {rejects,oldValidUpdateCount:n,queue:all(db,"SELECT queue_id,state FROM agent_directory_queue ORDER BY accepted_order"),schedule:all(db,"SELECT id,status FROM schedule_occurrences ORDER BY id"),...verify(db)};
  });
  close(db);db=open(dbpath);
  check('M08','reopen retains old histories, nonterminal states and new frozen revision/receipt; candidate watermark no pending changes',()=>{
   assert.equal(planMigrations(db,[...records,candidate]).pending.length,0);
   assert.deepEqual(all(db,"SELECT task_id,status FROM agent_turns ORDER BY task_id"),[{task_id:'child',status:'unknown'},{task_id:'parent',status:'completed'}]);
   assert.equal(get(db,"SELECT state FROM agent_directory_queue WHERE queue_id='queue-parent'").state,'active');
   assert.equal(get(db,"SELECT status FROM schedule_occurrences WHERE id='occ-unknown'").status,'unknown');
   for(const n of ['agent_delegation_attempts','schedule_manual_requests','schedule_workbench_runs']) assert.equal(get(db,'SELECT count(*) n FROM '+quote(n)).n,1);
   const run=get(db,"SELECT revision_id,status,profile_snapshot_json FROM r3_m17_runs WHERE run_id='wf-run-1'");
   const receipt=get(db,"SELECT status,input_hash FROM r3_m17_receipts WHERE receipt_id='receipt1'");
   assert.equal(run.revision_id,'rev1');assert.equal(run.status,'unknown');assert.equal(receipt.status,'unknown');
   return {retainedRun:run,receipt,delegationHistory:get(db,'select count(*) n from agent_delegation_attempts').n,oldScheduleHistory:get(db,'select count(*) n from schedule_occurrences').n,...verify(db)};
  });
  check('M09','old startup runner blocks newer ledger without mutating it; independent verified pre-upgrade backup still readable; no downgrade',()=>{
   const pre=digest(snapshot(db));
   const reject=denied(()=>planMigrations(db,records),/已执行 44 个迁移.*只包含 43/);
   const rejectRun=denied(()=>runBundledMigrations(db),/已执行 44 个迁移.*只包含 43/);
   assert.equal(digest(snapshot(db)),pre);
   const backup=open(backpath,{readonly:true,fileMustExist:true});
   try{assert.equal(planMigrations(backup,records).pending.length,0);assert.equal(digest(snapshot(backup)),oldHash);assert.equal(get(backup,"SELECT count(*) n FROM sqlite_master WHERE name='r3_m17_runs'").n,0);verify(backup);}finally{close(backup)}
   return {reject,rejectRun,liveLogicalHashUnchanged:pre,beforeBackupLogicalHash:oldHash,newDataRetained:true,oldWriterWarning:'Schema additive, old valid SQL can still execute if startup ownership gate is bypassed; do not infer live maintenance exclusion from startup ledger guard.'};
  });
  check('M10','already-connected old peer can write compatible old SQL without startup gate; watermark is not exclusive ownership',()=>{
   assert.equal(oldPeerOpenedWatermark,43);
   assert.equal(ledger(oldPeer).length,44);
   const liveBefore=get(db,"SELECT updated_at FROM ai_profiles WHERE id='p1'").updated_at;
   const changed=legacyPreparedUpdate.run(t+2).changes;
   assert.equal(changed,1);
   assert.equal(get(db,"SELECT updated_at FROM ai_profiles WHERE id='p1'").updated_at,t+2);
   assert.equal(get(db,"SELECT status FROM r3_m17_runs WHERE run_id='wf-run-1'").status,'unknown');
   const refusesOnReplan=denied(()=>planMigrations(oldPeer,records),/已执行 44 个迁移.*只包含 43/);
   return {oldPeerBeforeUpgrade:oldPeerOpenedWatermark,oldPeerAfterUpgrade:ledger(oldPeer).length,oldPreparedSqlChanges:changed,liveBefore,liveAfter:t+2,refusesOnReplan,conclusion:'Existing old connection is not physically fenced by additive DDL or ledger validation. Production startup maintenance/owner gate must precede schema upgrade; not tested here.'};
  });
  check('M11','mismatched migration hash is rejected on equal watermark without data mutation',()=>{
   const pre=digest(snapshot(db));
   const wrong={...candidate,hash:'0'.repeat(64)};
   const reject=denied(()=>planMigrations(db,[...records,wrong]),/迁移记录与当前程序不一致/);
   const rejectWrite=denied(()=>runMigrations(db,[...records,wrong]),/迁移记录与当前程序不一致/);
   assert.equal(digest(snapshot(db)),pre);
   return {reject,rejectWrite,oldLedgerPrefix:ledger(db).slice(0,43).length,watermark:ledger(db).length,liveLogicalHashUnchanged:pre,...verify(db)};
  });
  result.status='passed';
 }catch(e){result.status='failed';result.error={message:String(e),stack:e.stack};console.error(e.stack);process.exitCode=1;}
 finally{
  for(const d of handles)if(d.open)d.close();
  fs.rmSync(runtime,{recursive:true,force:true});
  const cleanup={runtime,removed:!fs.existsSync(runtime),allConnectionsClosed:handles.every(d=>!d.open),noExternalProcessesOrNetwork:true,candidatesOnly:true};
  result.finishedAt=new Date().toISOString();result.summary={total:checks.length,passed:checks.filter(c=>c.status==='passed').length,failed:checks.filter(c=>c.status==='failed').length};
  fs.writeFileSync(path.join(attempt,'cleanup.json'),JSON.stringify(cleanup,null,2)+'\n');
  fs.writeFileSync(path.join(attempt,'result.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({status:result.status,summary:result.summary,cleanup}));
 }
}
main().catch(e=>{ console.error(e); process.exitCode=1; });
