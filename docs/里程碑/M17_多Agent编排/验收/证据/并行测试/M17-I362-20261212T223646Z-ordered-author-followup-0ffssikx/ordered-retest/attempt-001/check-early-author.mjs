import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {attemptObservationSql,exactAttemptRows} from './attempt-observation.mjs';
import {collectAuthorCheckpoints,makeAuthorRecorder} from './capture-author.mjs';
import {identifyTerminal} from './stages.mjs';
import {validateManifest,candidateRoot,bindA77} from './package-binding.mjs';

const prior='/private/tmp/willyou-received-base.lip34_rv';
function read(name,expected){
 const bytes=readFileSync(join(prior,name+'.json'));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),expected);
 return JSON.parse(bytes);
}
const cold=read('cold-second','2bbc7d7ef47bd4dd3c465dc0c146bd156d22405221a6791520b05d76dbb9fe16');
const claim=read('claim-and-timeline','40cd97e67079133ccca0f78b15b114a500f7ee921519cda5811bcbc184b9423b');
const early=read('m14-receipt-216','2f55d78890d549171a67d3bbfeb67fe85f51e43002355f55562005de82bf9a78');
assert(cold.noSecondArtifact&&cold.noSecondWrite&&cold.mainUnchanged);
assert.equal(cold.secondHead,claim.released);
assert.equal(cold.turn.status,'completed');
assert.equal(cold.tools.find(row=>row.seq===98)?.failure,'当前真实角色、通道或授权未验证');
assert.equal(cold.tools.find(row=>row.seq===131)?.failure,'原派发回执不属于本绑定');
assert(cold.tools.filter(row=>row.seq>98&&row.tool==='wy_work_input').every(row=>row.ref!==cold.tools.find(event=>event.seq===98).ref));
const fact=early.m14;
const row=claim.second;
assert.equal(fact.id,row.id);
assert.equal(fact.agent_turn_id,null);assert.equal(fact.agent_run_id,null);
assert.equal(fact.child_turn_id,row.agent_turn_id);assert.equal(fact.run_id,row.agent_run_id);
assert.equal(fact.native_turn_id,row.native_turn_id);

const db=new DatabaseSync(':memory:');
db.exec(`
 CREATE TABLE bot_execution_attempts(id,node_key,state,member_id,member_revision_id,input_digest,inputs_json,created_at,ordinal,request_key,settled_at,delegation_id,
   agent_attempt_id,source_task_id,source_run_id,source_turn_id,agent_task_id,agent_run_id,agent_turn_id,work_id,work_run_id);
 CREATE TABLE agent_delegations(delegation_id,child_task_id,parent_task_id,request_key,target_json);
 CREATE TABLE agent_delegation_attempts(delegation_id,attempt_id,child_turn_id);
 CREATE TABLE agent_turns(task_id,turn_id,run_id,native_turn_id,started_at,ended_at,status);
 CREATE TABLE capability_runs(task_id,run_id,binding_id,pid,process_started_at,ended_at);
 CREATE TABLE bot_admissions(attempt_id,work_run_id,work_id,member_id,task_id,turn_id,id,run_id,state,claimed_at,released_at);
 CREATE TABLE agent_bindings(binding_id,task_id,native_id);
 CREATE TABLE bot_handoffs(attempt_id,id);
 CREATE TABLE agent_workspaces(child_task_id,kind,workspace_id,path,repo_root,branch,base_commit,state);
`);
function insert(table, values){
 db.prepare('INSERT INTO '+table+' VALUES ('+values.map(()=>'?').join(',')+')').run(...values);
}
insert('bot_execution_attempts',[row.id,'second','dispatched',row.member_id,row.member_revision_id,row.input_digest,row.inputs_json,row.created_at,row.ordinal,
 row.request_key,null,row.delegation_id,row.agent_attempt_id,row.source_task_id,row.source_run_id,row.source_turn_id,row.agent_task_id,null,null,
 claim.work.work_id,claim.work.id]);
insert('agent_delegations',[row.delegation_id,fact.agent_task_id,row.source_task_id,row.request_key,'{"managed":true}']);
insert('agent_delegation_attempts',[row.delegation_id,row.agent_attempt_id,fact.child_turn_id]);
insert('agent_turns',[fact.task_id,fact.child_turn_id,fact.run_id,fact.native_turn_id,fact.started_at,null,fact.status]);
insert('capability_runs',[fact.run_task,fact.run_id,fact.binding_id,fact.pid,fact.process_started_at,null]);
insert('bot_admissions',[row.id,claim.work.id,claim.work.work_id,row.member_id,fact.task_id,fact.child_turn_id,fact.admission_id,fact.admission_run,
 fact.admission_state,fact.claimed_at,null]);
insert('agent_bindings',[fact.binding_id,fact.task_id,fact.native_id]);
insert('bot_handoffs',[row.id,row.handoff_id]);
insert('agent_workspaces',[fact.agent_task_id,'git_worktree',row.workspace_id,row.path,row.repo_root,row.branch,row.base_commit,'ready']);
const get=()=>exactAttemptRows(db.prepare(attemptObservationSql.replaceAll('RUN_ID',claim.work.id)).all())[0];
const accepted=get();
assert.deepEqual([accepted.agent_task_id,accepted.agent_turn_id,accepted.agent_run_id,accepted.native_turn_id,accepted.admission_id,accepted.base_commit],
 [fact.task_id,fact.child_turn_id,fact.run_id,fact.native_turn_id,fact.admission_id,claim.released]);
assert.equal(accepted.turnObservation,'original-m14-delegation-admission');
assert.equal(accepted.recorded_agent_turn_id,null);
assert.equal(accepted.recorded_agent_run_id,null);
for(const [table,column,value] of [
 ['agent_delegations','child_task_id',randomUUID()],['agent_delegations','parent_task_id',randomUUID()],['agent_delegations','request_key','wrong-key'],
 ['agent_delegations','target_json','{"managed":false}'],['agent_delegation_attempts','attempt_id',randomUUID()],
 ['agent_turns','task_id',randomUUID()],['capability_runs','task_id',randomUUID()],['bot_admissions','run_id',randomUUID()],
 ['bot_admissions','work_run_id',randomUUID()],['bot_admissions','member_id',randomUUID()]]){
 db.exec('SAVEPOINT mutation');
 db.prepare('UPDATE '+table+' SET '+column+'=?').run(value);
 const current=get();
 assert.equal(current.turnObservation,null,[table,column].join('.'));
 assert.equal(current.native_turn_id,null);
 db.exec('ROLLBACK TO mutation; RELEASE mutation');
}
db.exec('SAVEPOINT duplicate');
insert('agent_workspaces',[fact.agent_task_id,'git_worktree',randomUUID(),row.path,row.repo_root,row.branch,row.base_commit,'ready']);
assert.throws(get,/ambiguous/);
db.exec('ROLLBACK TO duplicate; RELEASE duplicate');
db.prepare('UPDATE bot_execution_attempts SET agent_run_id=?,agent_turn_id=?').run(fact.run_id,fact.child_turn_id);
assert.equal(get().turnObservation,'work-attempt');
db.close();

const journal=early.events.map(event=>({...event,id:'archived-'+event.seq,
 causation_id:!event.causation_id&&['native-git-author-effect-issued','native-git-author-effect-observed'].includes(event.kind)?row.id:event.causation_id}));
const active={nodes:[{node_key:'second',state:'dispatched'}],attempts:[accepted],journal,versions:[],reviews:[]};
assert.equal(identifyTerminal(active,'second'),null);
assert.equal(collectAuthorCheckpoints(active,'second').hostReceipts.filter(e=>e.kind==='native-git-author-effect-observed').length,1);
// Terminal control follows the real cold topology without manufacturing new
// evidence. Exact host attempt/release receipts here are synthetic controls.
const laterRow={...accepted,state:'completed',turn_status:'completed',admission_state:'released',ended_at:cold.turn.ended_at};
const terminal={id:'synthetic-only-exact-terminal',kind:'native-terminal-verified',authority:'host',causation_id:row.id,seq:990,
 payload:{actualTurn:{task_id:fact.task_id,run_id:fact.run_id,turn_id:fact.child_turn_id,status:'completed'}}};
const release={id:'synthetic-only-release',kind:'member-admission-released',authority:'host',causation_id:fact.admission_id,seq:991,payload:{}};
const closed={...active,attempts:[laterRow],journal:[...journal,terminal,release]};
assert.equal(identifyTerminal(closed,'second')?.classification,'original-attempt-terminal-without-required-output');
assert.equal(identifyTerminal({...closed,attempts:[{...laterRow,admission_state:'claimed'}]},'second'),null);
assert.equal(identifyTerminal({...closed,attempts:[{...laterRow,ended_at:null}]},'second'),null);
const captured=[];
const record=makeAuthorRecorder((filename,entry,flag)=>captured.push({filename,entry,flag}));
record(active);record(active);record(closed);record(closed);
assert.deepEqual(captured.map(x=>[x.filename,x.flag,x.entry.resourceReleased]),[
 ['author-second-step-001','wx',false],['author-second-step-002','wx',true],
]);

const appPath=join(candidateRoot,'package/mac-arm64/WillYou.app'),source=join(candidateRoot,'source');
const sha='a'.repeat(64);
const syntheticManifest={sourceRoot:source,appPath,branch:'feature/0.1.8',commit:'b'.repeat(40),codeSignatureVerified:true,nativeSmokeExitCode:0,
 checks:Object.fromEntries(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].map(key=>[key,'passed'])),
 asarSha256:sha,mainSha256:sha,appExecutableSha256:sha,nativeProcessIdentitySha256:sha,frozenInputManifests:{'inputs.json':sha}};
const bound=manifest=>validateManifest({manifest,basedir:candidateRoot,source,appPath});
bound(syntheticManifest);
for(const mutation of [
 x=>x.sourceRoot='/private/tmp/stale/source',x=>x.asarSha256='31b96e6b2457191c028323446209a5774dc1a194d0c39fc40318ac633510be9d',
 x=>x.frozenInputManifests['inputs.json']='ca23525e4f3153d4b0c6b109ad8a702edf34b3826c1dc77b220c997dec89b0a3',
 x=>x.codeSignatureVerified=false,x=>x.nativeSmokeExitCode=1,x=>x.checks.fileWatcher='failed',x=>x.branch='main',
]){
 const changed=structuredClone(syntheticManifest);mutation(changed);assert.throws(()=>bound(changed));
}
assert.equal(bindA77('--offline').build.packageVerified,false);
console.log(JSON.stringify({source:'frozen A76 and immutable historical metadata replayed in fresh SQLite memory',originalA76NoSecondWrite:true,
 originalA76SameM14TurnProven:true,earlyM14ProjectionPositive:2,earlyM14ProjectionNegative:11,authorCheckpointNoDuplicates:true,
 terminalWithoutOutputAndNoEarlyTermination:true,pinFormatControls:{positive:1,negative:7},realAppStarted:false,openedActiveOrOldDatabase:false}));
