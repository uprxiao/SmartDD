import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,realpathSync,statSync,existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {assertAutomaticReview} from './automatic-review.mjs';
const p=dirname(fileURLToPath(import.meta.url)),sha=data=>createHash('sha256').update(data).digest('hex');
assert.equal(p,'/private/tmp/willyou-a028-review-policy.oqggyiv5');
const read=f=>JSON.parse(readFileSync(join(p,f)));
const root=read('live-review-observed.json'),runId=root.scope.workRunId;
assert.equal(runId,'af51ce5d-75fc-4d58-a344-ce722c255115');
const f=join(p,'owned-node-a028/userData/smartdd.db');
assert.equal(f,realpathSync(f));assert.equal(statSync(f).ino,122929457);
const mode=process.argv[2];assert(['--check','--closed','--observed'].includes(mode)&&process.argv.length===3);
const active=existsSync(f+'-wal');
if(mode==='--closed'){
 assert(!active);assert.deepEqual(read('retained-evidence/owned-app-result.json').cleanup.exit,{pid:48521,code:0,signal:null});
}
const q=s=>{
 assert(/^SELECT /i.test(s));const sql=s.replaceAll("RUN_ID",runId);
 return JSON.parse(execFileSync('/usr/bin/sqlite3',['-readonly','-json','-cmd','.timeout 1700',active?f:'file:'+f+'?mode=ro&immutable=1',sql],{timeout:5500,maxBuffer:9000000,encoding:'utf8'})||'[]');
};
   const nodes=q("SELECT node_key,state,contract_digest FROM bot_plan_nodes WHERE work_run_id='RUN_ID' ORDER BY node_key");
   const attempts=q(`SELECT a.id,a.node_key,a.state,a.member_id,a.member_revision_id,a.input_digest,a.inputs_json,a.created_at,a.ordinal,
      a.request_key,a.delegation_id,a.agent_attempt_id,a.source_task_id,a.source_run_id,a.source_turn_id,ad.id AS admission_id,h.id AS handoff_id,
      a.agent_task_id,a.agent_run_id,a.agent_turn_id,t.native_turn_id,t.started_at,t.ended_at,r.binding_id,b.native_id AS native_session,
      r.pid AS native_pid,r.process_started_at AS native_birth,ad.state AS admission_state,ad.claimed_at,ad.released_at,
      w.workspace_id,w.path,w.repo_root,w.branch,w.base_commit,w.state AS workspace_state
      FROM bot_execution_attempts a LEFT JOIN agent_turns t ON t.turn_id=a.agent_turn_id
      LEFT JOIN capability_runs r ON r.run_id=a.agent_run_id
      LEFT JOIN bot_admissions ad ON ad.attempt_id=a.id AND ad.task_id=a.agent_task_id AND ad.turn_id=a.agent_turn_id
      LEFT JOIN agent_bindings b ON b.binding_id=r.binding_id AND b.task_id=a.agent_task_id
      LEFT JOIN bot_handoffs h ON h.attempt_id=a.id
      LEFT JOIN agent_workspaces w ON w.child_task_id=a.agent_task_id AND w.kind='git_worktree'
      WHERE a.work_run_id='RUN_ID' ORDER BY a.created_at,a.id`);
   const reviews=q(`SELECT id,attempt_id,target_version_id,target_digest,reviewer_id,report_version_id,dimensions_json,verdict,created_at
      FROM bot_review_receipts WHERE work_run_id='RUN_ID' ORDER BY created_at,id`);
   const journal=q(`SELECT seq,id,kind,authority,causation_id,persisted_at,payload_json FROM bot_work_events WHERE work_run_id='RUN_ID'
      AND kind IN ('git-integration-intent','git-integration-applied','native-dispatch-intent','native-git-registration-done','artifact-version-submitted','work-delivery-verified','native-terminal-verified','member-admission-released','actual-result-consumed','handoff-prepared','host-review-registered','software-verification-started','software-verification-finished') ORDER BY seq`)
     .map(({payload_json:raw,...row})=>({...row,payload:JSON.parse(raw)}));
   // The version table is queried after the event ledger to avoid comparing a
   // newer dispatch receipt against a pre-publication version snapshot.
   const versions=q(`SELECT a.node_key,a.output_key,a.current_version_id,v.artifact_id,v.id,v.digest,v.ordinal,
      v.author_id,v.source_task_id,v.source_run_id,v.source_turn_id,v.attempt_id,v.created_at,v.git_proof_json
      FROM bot_artifacts a JOIN bot_artifact_versions v ON a.id=v.artifact_id WHERE a.work_run_id='RUN_ID' ORDER BY a.node_key,v.ordinal`)
     .map(({git_proof_json:raw,...row})=>({...row,git:raw?JSON.parse(raw):null}));
   const results=q(`SELECT id,attempt_id,task_id,state,consumer_receipt_id FROM bot_actual_results WHERE work_run_id='RUN_ID' ORDER BY rowid`);
   const delegations=q(`SELECT d.delegation_id,d.request_key,d.parent_task_id,d.parent_run_id,d.child_task_id,
     m.attempt_id AS agent_attempt_id,m.child_turn_id,d.access,json_extract(d.target_json,'$.managed') AS managed,
     json_extract(m.input_ref,'$.initiator') AS initiator,json_extract(m.input_ref,'$.parentTurnId') AS original_parent_turn
     FROM agent_delegations d JOIN agent_delegation_attempts m ON m.delegation_id=d.delegation_id
     WHERE d.parent_task_id IN (SELECT source_task_id FROM bot_execution_attempts WHERE work_run_id='RUN_ID') ORDER BY d.rowid,m.ordinal`);
   const s={nodes,attempts,reviews,journal,versions,results,delegations};

const artifact=versions.find(x=>x.node_key==='implement'),reviewReceipt=reviews.find(x=>x.target_version_id===artifact.id);
const reviewerId=root.role.reviewer;
assert.equal(artifact.id,root.reference.versionId);assert.equal(artifact.digest,root.reference.digest);
const reviewer=attempts.find(x=>x.node_key==='review');
assert.equal(reviewer.agent_task_id,root.reviewer.child_task_id);
const timelines=q("SELECT seq,kind,json_extract(payload_json,'$.status') AS status,json_extract(payload_json,'$.nodeKey') AS node FROM bot_work_events WHERE work_run_id='RUN_ID' AND kind IN ('node-gate-observed','work-delivery-verified','work-delivered','work-quality-blocked') ORDER BY seq");
const reviewMethods=q("SELECT substr(json_extract(i.payload_ref,'$.name'),instr(json_extract(i.payload_ref,'$.name'),'/')+1) AS method,i.terminal_state,count(*) AS n FROM agent_items i JOIN bot_execution_attempts a ON a.agent_task_id=i.task_id WHERE a.work_run_id='RUN_ID' AND a.node_key='review' AND i.type='tool_call' GROUP BY 1,2");
const report={time:new Date().toISOString(),active,reviewerId,work:root.scope,nodes,attempts:attempts.map(({inputs_json,native_session,...r})=>({...r,nativeSessionDigest:native_session?sha(native_session):null})),reviews,versions,results,delegations,timelines,reviewMethods,allInitialChecks:false,workState:q("SELECT state FROM bot_work_runs WHERE id='RUN_ID'")[0].state};
console.log(mode,report.workState,nodes.map(x=>[x.node_key,x.state]),reviews.map(x=>x.verdict),reviewer.admission_state,reviewMethods.map(x=>[x.method,x.n]));
if(mode==='--check')process.exit(0);
if(reviewReceipt&&reviewer.admission_state==='released'){
 const {published,drained,terminal,consumed,softwarePass,registered,handoff,dispatch,m14}=assertAutomaticReview(s,{authorNode:'implement',reviewNode:'review',artifact,reviewerId,reviewReceipt});
 assert.equal(m14.child_turn_id,root.reviewer.turn_id);
 assert.equal(sha(reviewer.native_session),root.reviewer.nativeSessionSHA256);assert.equal(reviewer.native_pid,root.actualProcess.pid);
 assert.equal(reviewer.native_birth,root.actualProcess.startedAt);
 assert.equal(reviewReceipt.reviewer_id,reviewerId);
 report.causalOrder={published:published.seq,softwarePass:softwarePass.map(x=>x.seq),drained:drained.seq,terminal:terminal.seq,consumed:consumed.seq,handoff:handoff.seq,registered:registered.seq,dispatch:dispatch.seq};
 report.allInitialChecks=true;
}
writeFileSync(join(p,'review-after-'+mode.slice(2)+'.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});