import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';

export const root='/private/tmp/willyou-ordered-plan-resume.cpu262he';
export const oldRoot='/private/tmp/willyou-a73-shared-path.l6ymtr50';
export const bundle='/private/tmp/willyou-review-runtime-bundle.g46zw5o3';
export const runtime=join(oldRoot,'runtime.LnbU63');
export const userData=join(runtime,'userData');
export const database=join(userData,'smartdd.db');
export const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const sqlId=id=>{assert.match(id,uuid);return "'"+id+"'";};
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pinned={
  manifest:'6fda9af724cfb6143978ce9516816419de337ffa135a63d5d0602db3f75405e0',
  closure:'1eb53fb3c9eebfb99e3acafb9758f649af601f4a1f52ef501a6cc31fa25b9249',
  prior:'86911f1efb89cf1a75965900a8611baad3be0426489a0afdcc4a42efb90f2c78',
  database:'e3c84385bc27c098a5b0050bc6e33dce942c2b8b69a008702c6b785ca1395d54',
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
export const noChildren={formalRuns:0,attempts:0,delegatedChildren:0,automaticReviews:0};
export const qualificationSql=id=>`SELECT profile_id,model,effort,host_contract,state,evidence_digest,invalidated_at FROM bot_native_profile_probes WHERE request_id=${sqlId(id)}`;
export const probeExpected=(x,host,target)=>({profile_id:target.profileId,model:target.model,effort:target.effort,host_contract:host,state:'verified',evidence_digest:x.proofDigest,invalidated_at:null});
export const publicProbe=(q,state)=>({state:state.state,requestId:state.requestId??null,proofDigest:state.proofDigest??null,
  sourceMatches:state.state==='verified'&&state.requestId===q.requestId&&state.proofDigest===q.proofDigest});
export function samePreparedWork(read,retained) {
  const {work,priorPlan,actor}=retained;
  assert.deepEqual(read(workSql(work.id)),[work]);
  assert.deepEqual(read(planRowsSql(work.id)),[priorPlan]);
  assert.deepEqual(read(noChildrenSql(work.id)),[noChildren]);
  assert.deepEqual(read(`SELECT id,task_id,phase,state,work_run_id,instance_id FROM bot_work_actor_bindings WHERE ${workPred(work.id)}`),[actor]);
  assert.deepEqual(read(`SELECT turn_id,status,source_kind,native_turn_id,run_id FROM agent_turns WHERE task_id=${sqlId(actor.task_id)} ORDER BY rowid`),[retained.originalTurn]);
}
export function checkRetained({includeOriginal=false}={}) {
  assert.equal(lstatSync(root).mode&0o777,0o700);
  assert.equal(realpathSync(root),root);
  const manifest=parsePinned(join(bundle,'package-verification.json'),pinned.manifest);
  assert(manifest.codeSignatureVerified);
  const oldEvidence=join(oldRoot,'evidence');
  const before=parsePinned(strictDescendant(join(oldEvidence,'owned-app-result.json'),oldEvidence),pinned.closure);
  const failed=parsePinned(strictDescendant(join(oldEvidence,'actual-unordered-plan.json'),oldEvidence),pinned.prior);
  const pid=40802,nativePid=43794;
  assert.deepEqual(before.originalChildExit,{pid,code:0,signal:null});
  assert.deepEqual(before.cleanup.exit,before.originalChildExit);
  assert.equal(before.owned.identity.pid,pid);
  assert.equal(before.owned.identity.startedAt,'darwin-proc-v1:1797105872:828985');
  assert.equal(before.runtime,runtime);
  assert.deepEqual(before.owned.dataIdentity,{device:16777234,inode:123125802});
  assert.equal(before.build.verificationSha256,pinned.manifest);
  assert.equal(before.build.asarSha256,manifest.asarSha256);
  assert.equal(before.cleanup.quitAcknowledged,true);
  assert.equal(before.cleanup.wal,false);
  assert.equal(before.cleanup.shm,false);
  assert.deepEqual(before.cleanup.ports,{'59271':'ECONNREFUSED','59276':'ECONNREFUSED'});
  assert.deepEqual(before.cleanup.stoppedNative.map(r=>[r.pid,r.after.state]),[[nativePid,'stopped']]);
  const identityCommand=join(manifest.appPath,'Contents/Resources/native/willyou-process-identity');
  assert.equal(realpathSync(identityCommand),identityCommand);
  assert.equal(sha(readFileSync(identityCommand)),manifest.nativeProcessIdentitySha256);
  for(const candidate of [pid,nativePid]) {
    const observed=JSON.parse(execFileSync(identityCommand,[String(candidate)],{encoding:'utf8',timeout:3000}));
    assert.equal(observed.state,'stopped','Original physical owner and unique native child must remain stopped');
  }
  for(const path of [database+'-wal',database+'-shm',database+'-journal',join(userData,'SingletonLock'),join(userData,'SingletonSocket')])
    assert(!existsSync(path),'Physical data is no longer known closed');
  const stat=lstatSync(exactClosedDatabase());
  assert(stat.isFile());
  assert.deepEqual({device:stat.dev,inode:stat.ino},before.owned.dataIdentity);
  assert.equal(lstatSync(userData).mode&0o777,0o700);
  assert.equal(sha(readFileSync(database)),pinned.database);
  const read=statement=>{
    assert(/^(SELECT |WITH |PRAGMA (quick_check|foreign_key_check))/.test(statement));
    return JSON.parse(execFileSync('/usr/bin/sqlite3',['-bail','-readonly','-json','-cmd','PRAGMA query_only=ON','file:'+database+'?mode=ro&immutable=1',statement],
      {encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin'}})||'[]');
  };
  assert.deepEqual(read('PRAGMA quick_check'),[{quick_check:'ok'}]);
  assert.deepEqual(read('PRAGMA foreign_key_check'),[]);
  const step=name=>{const rows=before.steps.filter(s=>s.name===name);assert.equal(rows.length,1);return rows[0].data;};
  const config=step('UIES218 fresh separate-role configuration'),confirmed=step('sample-1-confirmed'),q=step('same-app-normal-qualification');
  const [work]=read(workSql(confirmed.workId));
  assert.deepEqual([work.project_id,work.team_id,work.origin_id,work.current_revision_id,work.requirement_digest,work.state,work.entry_kind],
    [config.projectId,config.teamId,config.groupId,confirmed.revision,confirmed.requirementDigest,'confirmed','group']);
  assert.match(work.directory_id,uuid);
  assert.match(work.confirmation_id,uuid);
  const prior=read(planRowsSql(work.id));assert.equal(prior.length,1);const [priorPlan]=prior;
  for(const [key,value] of Object.entries(failed.latest))assert.deepEqual(priorPlan[key],value);
  const [actor]=read(`SELECT id,task_id,phase,state,work_run_id,instance_id FROM bot_work_actor_bindings WHERE ${workPred(work.id)}`);
  assert.deepEqual([actor.id,actor.task_id,actor.phase,actor.state,actor.work_run_id,actor.instance_id],
    [priorPlan.source_actor_id,priorPlan.source_task_id,'preparation','active',null,config.members.lead.id]);
  const [originalTurn]=read(`SELECT turn_id,status,source_kind,native_turn_id,run_id FROM agent_turns WHERE turn_id=${sqlId(priorPlan.source_turn_id)}`);
  assert.deepEqual(originalTurn,{turn_id:priorPlan.source_turn_id,status:failed.signal.status,source_kind:failed.signal.source_kind,
    native_turn_id:failed.signal.native_turn_id,run_id:priorPlan.source_run_id});
  assert.deepEqual(read('SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL'),[{n:0}]);
  assert.deepEqual(read("SELECT count(*) n FROM bot_admissions WHERE state!='released'"),[{n:0}]);
  assert.deepEqual(read("SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')"),[{n:0}]);
  assert.deepEqual(read('SELECT count(*) n FROM bot_works'),[{n:1}]);
  const authorContract=sha('native-author-files-v1:'+manifest.mainSha256);
  for(const [record,host] of [[q.reader,manifest.mainSha256],[q.writer,authorContract]])assert.deepEqual(read(qualificationSql(record.requestId)),[probeExpected(record,host,q.model)]);
  const retained={dbSha256:pinned.database,oldClosureSha256:pinned.closure,oldRejectedSha256:pinned.prior,previousPid:pid,oldDataIdentity:before.owned.dataIdentity,work,config,priorPlan,actor,originalTurn,
    qualification:{model:q.model,reader:{requestId:q.reader.requestId,proofDigest:q.reader.proofDigest,host:manifest.mainSha256},writer:{requestId:q.writer.requestId,proofDigest:q.writer.proofDigest,host:authorContract}}};
  samePreparedWork(read,retained);
  if(includeOriginal) {
    const query=read('SELECT original_json FROM bot_plan_revisions WHERE id='+sqlId(priorPlan.id));
    assert.equal(query.length,1);
    retained.original=JSON.parse(query[0].original_json);
  }
  assert.equal(sha(readFileSync(database)),pinned.database);
  return retained;
}
