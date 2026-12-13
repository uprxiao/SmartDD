import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';

export const root='/private/tmp/willyou-ordered-a75-cold.y6_621_1';
export const oldRoot='/private/tmp/willyou-verified-release-plan.yw7hdwh0';
export const bundle='/private/tmp/willyou-reviewed-integration-build.qb5t2j_q';
export const runtime=join(oldRoot,'runtime.DqORfk');
export const userData=join(runtime,'userData');
export const database=join(userData,'smartdd.db');
export const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const sqlId=id=>{assert.match(id,uuid);return "'"+id+"'";};
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pinned={
 manifest:'f6c1693cdd4ea29f40744b78e6c6a6deffe16964b7513ceddcfff47d9c0c88fc',
 closure:'5bc2681684d6df728af65e06efee261caa3c4b3e6ba28819c6108c2d2493d0db',
 plan:'6fcd8971c6de9aeb0023aadf1ffb0088b085a30de7b8fd8eca19480f91e166e7',
 database:'bea65bbbb8147a83d032619c1f47fb13a65928e7f791a06735825b057bf2a1f6',
};
function strictDescendant(path,base) {
  const rel=relative(base,path);
  assert(rel&&rel!=='..'&&!rel.startsWith('../')&&!isAbsolute(rel));
  assert.equal(join(base,rel),path);
  assert.equal(realpathSync(base),base);
  assert.equal(realpathSync(path),path);
  return path;
}
export const own=path=>strictDescendant(path,root);
export function exactClosedDatabase(path=database){
  assert.equal(path,database);
  return strictDescendant(path,userData);
}
const parsePinned=(path,hash)=>{const bytes=readFileSync(path);assert.equal(sha(bytes),hash);return JSON.parse(bytes);};
export const planColumns='id,ordinal,state,source_task_id,source_turn_id,plan_digest,diagnostics_json,source_actor_id,source_run_id,client_request_id,requirement_revision_id,requirement_digest,base_revision_id';
const workPred=id=>'work_id='+sqlId(id);
export const planRowsSql=id=>'SELECT '+planColumns+' FROM bot_plan_revisions WHERE '+workPred(id)+' ORDER BY ordinal';
export const workSql=id=>`SELECT w.id,w.project_id,w.team_id,w.entry_kind,w.origin_id,w.directory_id,w.state,w.current_revision_id,w.confirmation_id,c.requirement_digest
  FROM bot_works w JOIN bot_work_confirmations c ON c.id=w.confirmation_id AND c.work_id=w.id WHERE w.id=${sqlId(id)}`;
export const noChildrenSql=id=>`SELECT (SELECT count(*) FROM bot_work_runs WHERE ${workPred(id)}) AS formalRuns,
  (SELECT count(*) FROM bot_execution_attempts WHERE ${workPred(id)}) AS attempts,
  (SELECT count(*) FROM agent_delegations) AS delegatedChildren,
  (SELECT count(*) FROM bot_work_events WHERE ${workPred(id)} AND kind='host-review-registered') AS automaticReviews`;
export const launchRowsSql=id=>`SELECT id,client_request_id,receipt_id,state,reject_reason,work_run_id,settled_at,candidate_digest FROM bot_launch_preparations WHERE ${workPred(id)} ORDER BY prepared_at,id`;
export const noChildren={formalRuns:0,attempts:0,delegatedChildren:0,automaticReviews:0};
export const qualificationSql=id=>`SELECT profile_id,model,effort,host_contract,state,evidence_digest,invalidated_at FROM bot_native_profile_probes WHERE request_id=${sqlId(id)}`;
export const probeExpected=(x,host,target)=>({profile_id:target.profileId,model:target.model,effort:target.effort,host_contract:host,state:'verified',evidence_digest:x.proofDigest,invalidated_at:null});
export const publicProbe=(q,state)=>({state:state.state,requestId:state.requestId??null,proofDigest:state.proofDigest??null,
  sourceMatches:state.state==='verified'&&state.requestId===q.requestId&&state.proofDigest===q.proofDigest});
const evidenceRoot=join(oldRoot,'evidence');
const evidence=(name,sum)=>parsePinned(strictDescendant(join(evidenceRoot,name),evidenceRoot),sum);
export function samePreparedWork(read,retained){
 const {work,history,actor}=retained;
 assert.deepEqual(read(workSql(work.id)),[work]);
 assert.deepEqual(read(planRowsSql(work.id)),history);
 assert.deepEqual(read(noChildrenSql(work.id)),[noChildren]);
 assert.deepEqual(read(`SELECT id,task_id,phase,state,work_run_id,instance_id FROM bot_work_actor_bindings WHERE ${workPred(work.id)}`),[actor]);
 assert.deepEqual(read(launchRowsSql(work.id)),[]);
}
export function checkRetained({assertProcessStopped=false}={}){
 assert.equal(lstatSync(root).mode&0o777,0o700);
 const manifest=parsePinned(join(bundle,'package-verification.json'),pinned.manifest);
 assert(manifest.codeSignatureVerified);
 const prior=evidence('owned-app-result.json',pinned.closure);
 const approved=evidence('actual-ordered-plan-before-confirming.json',pinned.plan);
 assert.equal(prior.runtime,runtime);assert.equal(prior.formalComplete,false);
 assert.match(prior.error.message,/itemId: 'integrate-first'/);
 assert(!prior.steps.some(step=>step.name==='actual-software-preflight'));
 assert(!prior.inputs.some(input=>input.spec?.text==='运行启动预检'));
 assert.equal(prior.build.verificationSha256,pinned.manifest);
 assert.equal(prior.build.asarSha256,manifest.asarSha256);
 assert.deepEqual(prior.originalChildExit,{pid:70203,code:0,signal:null});
 assert.deepEqual(prior.appExit,prior.originalChildExit);
 assert.deepEqual(prior.cleanup.exit,prior.originalChildExit);
 assert.deepEqual(prior.cleanup.stopped,{schema:1,state:'stopped'});
 assert.deepEqual(prior.cleanup.ports,{'53920':'ECONNREFUSED','53925':'ECONNREFUSED'});
 assert.deepEqual(prior.owned.dataIdentity,{device:16777234,inode:123351865});
 assert(prior.cleanup.quitAcknowledged&&!prior.cleanup.wal&&!prior.cleanup.shm);
 assert.deepEqual(prior.cleanup.stoppedNative.map(row=>[row.pid,row.after.state]),[[77447,'stopped']]);
 if(assertProcessStopped){
  const helper=join(manifest.appPath,'Contents/Resources/native/willyou-process-identity');
  assert.equal(realpathSync(helper),helper);assert.equal(sha(readFileSync(helper)),manifest.nativeProcessIdentitySha256);
  for(const pid of [70203,77447])assert.equal(JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:3000})).state,'stopped');
 }
 for(const path of [database+'-wal',database+'-shm',database+'-journal',join(userData,'SingletonLock'),join(userData,'SingletonSocket')]) assert(!existsSync(path));
 const stat=lstatSync(exactClosedDatabase());
 assert(stat.isFile()&&stat.nlink===1);
 assert.deepEqual({device:stat.dev,inode:stat.ino},prior.owned.dataIdentity);
 assert.equal(sha(readFileSync(database)),pinned.database);
 const read=statement=>{
  assert(/^(SELECT |WITH |PRAGMA (quick_check|foreign_key_check))/.test(statement));
  return JSON.parse(execFileSync('/usr/bin/sqlite3',['-bail','-readonly','-json','-cmd','PRAGMA query_only=ON','file:'+database+'?mode=ro&immutable=1',statement],
   {encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin'}})||'[]');
 };
 assert.deepEqual(read('PRAGMA quick_check'),[{quick_check:'ok'}]);
 assert.deepEqual(read('PRAGMA foreign_key_check'),[]);
 const step=name=>{const selected=prior.steps.filter(s=>s.name===name);assert.equal(selected.length,1);return selected[0].data;};
 const entered=step('sample-1-confirmed'),config=step('UI316 fresh seven-role configuration');
 const originalQualification=step('same-app-normal-qualification');
 const qualification={model:originalQualification.model,
  reader:{...originalQualification.reader,host:manifest.mainSha256},
  writer:{...originalQualification.writer,host:sha(Buffer.from('native-author-files-v1:'+manifest.mainSha256))}};
 assert.deepEqual(qualification.model,prior.model);
 assert.deepEqual(qualification.reader.target,qualification.model);assert.deepEqual(qualification.writer.target,qualification.model);
 assert.equal(originalQualification.hostContract,manifest.mainSha256);
 assert.equal(originalQualification.actualAppPid,prior.owned.identity.pid);
 for(const role of [qualification.reader,qualification.writer])assert.equal(role.state,'verified');
 const workId=approved.workId;assert.equal(workId,entered.workId);
 const works=read(workSql(workId));assert.equal(works.length,1);const work=works[0];
 assert.deepEqual([work.state,work.current_revision_id,work.requirement_digest,work.project_id,work.team_id,work.origin_id],
  ['confirmed',entered.revision,entered.requirementDigest,config.projectId,config.teamId,config.groupId]);
 assert.deepEqual(entered.acceptanceIds,['AC1','AC2']);
 const bindings=read(`SELECT id,task_id,phase,state,work_run_id,instance_id FROM bot_work_actor_bindings WHERE work_id=${sqlId(workId)}`);
 assert.equal(bindings.length,1);const actor=bindings[0];
 assert.deepEqual([actor.phase,actor.state,actor.work_run_id,actor.instance_id],['preparation','active',null,config.members.lead.id]);
 const history=read(planRowsSql(workId));
 assert.deepEqual(history.map(row=>row.state),['rejected','rejected','validated']);
 assert(history.every(row=>row.source_actor_id===actor.id&&row.source_task_id===actor.task_id&&row.requirement_revision_id===work.current_revision_id&&row.requirement_digest===work.requirement_digest));
 const small=x=>Object.fromEntries(Object.keys(approved.validation.latest).map(key=>[key,x[key]]));
 assert.deepEqual(history.map(small),approved.validation.appended);
 const latest=history.at(-1);assert.deepEqual(small(latest),approved.validation.latest);
 assert.equal(latest.id,'ec172748-5fa8-4921-83f7-28f437f9caf8');assert.deepEqual(JSON.parse(latest.diagnostics_json),[]);
 assert.equal(latest.base_revision_id,history[1].id);
 assert(JSON.parse(history[0].diagnostics_json).every(d=>d.code==='schema-invalid'&&d.path.endsWith('.access.policyRef')));
 assert.deepEqual(JSON.parse(history[1].diagnostics_json).map(d=>d.code),['git-integration-contract']);
 const turns=read('SELECT turn_id,task_id,run_id,status,source_kind,native_turn_id FROM agent_turns WHERE turn_id='+sqlId(latest.source_turn_id));
 assert.equal(turns.length,1);const originalTurn=turns[0];
 assert.deepEqual([originalTurn.task_id,originalTurn.run_id,originalTurn.status,originalTurn.source_kind,originalTurn.native_turn_id],
  [actor.task_id,latest.source_run_id,'completed','system',approved.validation.signal.native_turn_id]);
 assert.deepEqual(read('SELECT state,member_id,task_id,turn_id FROM bot_admissions WHERE work_id='+sqlId(work.id)+' AND turn_id='+sqlId(originalTurn.turn_id)),
  [{state:'released',member_id:actor.instance_id,task_id:actor.task_id,turn_id:originalTurn.turn_id}]);
 const raw=read('SELECT document_json FROM bot_plan_revisions WHERE id='+sqlId(latest.id));assert.equal(raw.length,1);
 const plan=JSON.parse(raw[0].document_json);assert.deepEqual(plan,approved.plan);
 assert.equal(approved.confirmedRevision,work.current_revision_id);
 for(const role of [qualification.reader,qualification.writer])assert.deepEqual(read(qualificationSql(role.requestId)),[probeExpected(role,role.host,qualification.model)]);
 for(const statement of ['SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')", "SELECT count(*) n FROM bot_admissions WHERE state<>'released'"])
  assert.deepEqual(read(statement),[{n:0}]);
 const newRetained={dbSha256:pinned.database,oldClosureSha256:pinned.closure,previousPid:prior.owned.identity.pid,closedBorn:prior.owned.identity.startedAt,
  oldDataIdentity:prior.owned.dataIdentity,work,config,actor,qualification,history,priorPlan:latest,originalTurn,actualPlan:plan,
  observedRed:history.slice(0,-1).map(row=>row.id),capturedPhysicalFixture:prior.fixtureTree,planEvidenceSha256:pinned.plan};
 samePreparedWork(read,newRetained);
 assert.equal(sha(readFileSync(database)),pinned.database);
 return newRetained;
}
