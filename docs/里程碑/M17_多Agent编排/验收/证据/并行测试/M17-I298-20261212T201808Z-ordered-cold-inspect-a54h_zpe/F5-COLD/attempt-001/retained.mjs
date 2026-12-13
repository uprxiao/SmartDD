import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';

export const root='/private/tmp/willyou-ordered-cold-inspect.a54h_zpe';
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
 closure:'cc2541ec2dc0bc12dd60e4828755ae78917225407bc5108332e11517a30c8b76',
 ordered:'526e1407b39ed0a6093fdf6a012c9894911d2b685f97a327fda8433d122aa0bd',
 unordered:'577b7121458d5af9a373d2184893eb422567417ae25f8e1cd9101d4b8257024d',
 outside:'fc881c7f3137a8d5f6330545df9ff09ed3bdcdd6551aeacddf156b30f3c9f046',
 database:'efbf6d436673cce24e2da41beab4542378a250d7c44d9f67ac3a70577c6dd4c7',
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
const evidenceRoot='/private/tmp/willyou-ordered-plan-resume.cpu262he/evidence';
const evidence=(name,sum)=>parsePinned(strictDescendant(join(evidenceRoot,name),evidenceRoot),sum);
export function samePreparedWork(read,retained){
 const {work,history,actor}=retained;
 assert.deepEqual(read(workSql(work.id)),[work]);
 assert.deepEqual(read(planRowsSql(work.id)),history);
 assert.deepEqual(read(noChildrenSql(work.id)),[noChildren]);
 assert.deepEqual(read(`SELECT id,task_id,phase,state,work_run_id,instance_id FROM bot_work_actor_bindings WHERE ${workPred(work.id)}`),[actor]);
 assert.deepEqual(read('SELECT count(*) n FROM bot_launch_preparations WHERE '+workPred(work.id)),[{n:0}]);
}
export function checkRetained({assertProcessStopped=false}={}){
 assert.equal(lstatSync(root).mode&0o777,0o700);
 const manifest=parsePinned(join(bundle,'package-verification.json'),pinned.manifest);
 assert(manifest.codeSignatureVerified);
 const prior=evidence('owned-app-result.json',pinned.closure);
 assert.equal(prior.runtime,runtime);
 assert.equal(prior.error.message,'Real validated plan omitted a required prerequisite');
 assert.equal(prior.build.verificationSha256,pinned.manifest);
 assert.equal(prior.build.asarSha256,manifest.asarSha256);
 assert.deepEqual(prior.originalChildExit,{pid:46540,code:0,signal:null});
 assert.deepEqual(prior.appExit,prior.originalChildExit);
 assert.deepEqual(prior.cleanup.exit,prior.originalChildExit);
 assert.deepEqual(prior.cleanup.stopped,{schema:1,state:'stopped'});
 assert.deepEqual(prior.cleanup.ports,{'60904':'ECONNREFUSED','60909':'ECONNREFUSED'});
 assert.deepEqual(prior.owned.dataIdentity,{device:16777234,inode:123125802});
 assert(prior.cleanup.quitAcknowledged&&!prior.cleanup.wal&&!prior.cleanup.shm);
 assert.deepEqual(prior.cleanup.stoppedNative.map(r=>[r.pid,r.after.state]),[[46718,'stopped']]);
 if(assertProcessStopped){
  const helper=join(manifest.appPath,'Contents/Resources/native/willyou-process-identity');
  assert.equal(realpathSync(helper),helper);assert.equal(sha(readFileSync(helper)),manifest.nativeProcessIdentitySha256);
  for(const pid of [46540,46718])assert.equal(JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:3000})).state,'stopped');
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
 const original=prior.originalClosedWitness;
 const {work,config,actor,qualification}=original;
 const retained=evidence('actual-ordered-plan-before-confirming.json',pinned.ordered);
 const unordered=evidence('unordered-confirmed-original-negative-proof.json',pinned.unordered);
 const outside=evidence('outside-confirmed-original-negative-proof.json',pinned.outside);
 const history=read(planRowsSql(work.id));
 assert.deepEqual(history,retained.validation.rows);
 assert.deepEqual(history.map(row=>row.state),['rejected','rejected','rejected','rejected','validated']);
 assert.deepEqual(history[0],original.priorPlan);
 assert.deepEqual(history[1],unordered.latest);assert.deepEqual(history[2],outside.latest);
 assert.deepEqual(history.at(-1),retained.validation.latest);
 assert(JSON.parse(unordered.latest.diagnostics_json).some(x=>x.code==='write-overlap'));
 assert(JSON.parse(outside.latest.diagnostics_json).some(x=>x.code==='schema-invalid'&&x.path.endsWith('.access.paths.0.path')));
 for(const previous of [unordered,outside])assert.deepEqual(previous.noChild,noChildren);
 const latest=history.at(-1), originalTurn=retained.validation.terminal;
 assert.equal(latest.source_task_id,actor.task_id);assert.equal(latest.source_turn_id,originalTurn.turn_id);assert.equal(latest.source_run_id,originalTurn.run_id);
 assert.deepEqual(read('SELECT turn_id,task_id,run_id,status,source_kind,native_turn_id FROM agent_turns WHERE turn_id='+sqlId(originalTurn.turn_id)),[originalTurn]);
 assert.deepEqual(read('SELECT state,member_id,task_id,turn_id FROM bot_admissions WHERE work_id='+sqlId(work.id)+' AND turn_id='+sqlId(originalTurn.turn_id)),
  [{state:'released',member_id:actor.instance_id,task_id:actor.task_id,turn_id:originalTurn.turn_id}]);
 const plan=JSON.parse(read('SELECT document_json FROM bot_plan_revisions WHERE id='+sqlId(latest.id))[0].document_json);
 assert.deepEqual(plan,retained.plan);
 for(const role of [qualification.reader,qualification.writer])assert.deepEqual(read(qualificationSql(role.requestId)),[probeExpected(role,role.host,qualification.model)]);
 for(const statement of ['SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')", "SELECT count(*) n FROM bot_admissions WHERE state<>'released'"])
  assert.deepEqual(read(statement),[{n:0}]);
 const newRetained={dbSha256:pinned.database,oldClosureSha256:pinned.closure,previousPid:prior.owned.identity.pid,closedBorn:prior.owned.identity.startedAt,
  oldDataIdentity:prior.owned.dataIdentity,work,config,actor,qualification,history,priorPlan:latest,originalTurn,actualPlan:plan,
  observedRed:[unordered.latest.id,outside.latest.id],repairedCandidateRequired:true};
 samePreparedWork(read,newRetained);
 assert.equal(sha(readFileSync(database)),pinned.database);
 return newRetained;
}
