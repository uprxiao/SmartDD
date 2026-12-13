import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';

export const root='/private/tmp/willyou-ordered-original-preflight-v8.z659uhwa';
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
 closure:'a34ba030b03f5a685762df262900631cce1f83cc607b98421c589bd0735784e7',
 v8:'f62fe98070ffbaa7fc815ece7f0e39255035c8d4668e2b94125bb14b5856eda3',
 settled:'c42802802110ce3cdf0a1ba6d60803d310211a36a8a8a92545f4367d973f9ed0',
 screenshot:'dfd3617bdce793c41a3274dfaae434fe7a85184f33d408aa43045c4fec98ef54',
 database:'45ef9c980608ddbc4b47723655d6a9f40644347b0439d3ed4bdd8d2e60c40648',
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
const evidenceRoot='/private/tmp/willyou-ordered-policy-correction.fnq4fr0g/evidence';
const evidence=(name,sum)=>parsePinned(strictDescendant(join(evidenceRoot,name),evidenceRoot),sum);
export function samePreparedWork(read,retained){
 const {work,history,actor}=retained;
 assert.deepEqual(read(workSql(work.id)),[work]);
 assert.deepEqual(read(planRowsSql(work.id)),history);
 assert.deepEqual(read(noChildrenSql(work.id)),[noChildren]);
 assert.deepEqual(read(`SELECT id,task_id,phase,state,work_run_id,instance_id FROM bot_work_actor_bindings WHERE ${workPred(work.id)}`),[actor]);
 assert.deepEqual(read(launchRowsSql(work.id)),[retained.oldLaunch]);
}
export function checkRetained({assertProcessStopped=false}={}){
 assert.equal(lstatSync(root).mode&0o777,0o700);
 const manifest=parsePinned(join(bundle,'package-verification.json'),pinned.manifest);
 assert(manifest.codeSignatureVerified);
 const prior=evidence('owned-app-result.json',pinned.closure);
 assert.equal(prior.runtime,runtime);
 assert.match(prior.error.message,/visible exact control.*运行启动预检.*timed out/);
 const priorScreenshot=strictDescendant(join(evidenceRoot,'actual-recovery-stop-state.png'),evidenceRoot);
 assert.equal(sha(readFileSync(priorScreenshot)),pinned.screenshot);
 assert(prior.screens.some(entry=>entry.path===priorScreenshot&&entry.sha256===pinned.screenshot));
 assert(!prior.steps.some(step=>step.name==='actual-software-preflight'));
 assert(!prior.inputs.some(input=>input.spec?.text==='运行启动预检')); 
 assert.equal(prior.formalComplete,false);
 assert.equal(prior.build.verificationSha256,pinned.manifest);
 assert.equal(prior.build.asarSha256,manifest.asarSha256);
 assert.deepEqual(prior.originalChildExit,{pid:83518,code:0,signal:null});
 assert.deepEqual(prior.appExit,prior.originalChildExit);
 assert.deepEqual(prior.cleanup.exit,prior.originalChildExit);
 assert.deepEqual(prior.cleanup.stopped,{schema:1,state:'stopped'});
 assert.deepEqual(prior.cleanup.ports,{'49592':'ECONNREFUSED','49597':'ECONNREFUSED'});
 assert.deepEqual(prior.owned.dataIdentity,{device:16777234,inode:123125802});
 assert(prior.cleanup.quitAcknowledged&&!prior.cleanup.wal&&!prior.cleanup.shm);
 assert.deepEqual(prior.cleanup.stoppedNative.map(row=>[row.pid,row.after.state]),[[83678,'stopped']]);
 if(assertProcessStopped){
  const helper=join(manifest.appPath,'Contents/Resources/native/willyou-process-identity');
  assert.equal(realpathSync(helper),helper);assert.equal(sha(readFileSync(helper)),manifest.nativeProcessIdentitySha256);
  for(const pid of [83518,83678])assert.equal(JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:3000})).state,'stopped');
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
 const approved=evidence('actual-v8-before-preflight.json',pinned.v8);
 const settled=evidence('exact-policy-original-turn-settled.json',pinned.settled);
 const history=read(planRowsSql(work.id));
 assert.deepEqual(history.slice(0,6),original.history.slice(0,6));
 assert.deepEqual(history[6],{...original.history[6],state:'superseded'});
 assert.deepEqual(history[7],approved.candidate);
 assert.deepEqual(history.map(row=>[row.ordinal,row.id,row.state]),approved.preservedOrdinals);
 assert.deepEqual(history.map(row=>row.ordinal),[1,2,3,4,5,6,7,8]);
 assert.deepEqual(history.map(row=>row.state),['rejected','rejected','rejected','rejected','superseded','rejected','superseded','validated']);
 assert(JSON.parse(history[1].diagnostics_json).some(x=>x.code==='write-overlap'));
 assert(JSON.parse(history[2].diagnostics_json).some(x=>x.code==='schema-invalid'&&x.path.endsWith('.access.paths.0.path')));
 const latest=history[7], originalTurn=settled.turn;
 assert.equal(latest.id,'364ed858-0455-44e8-9393-7fec6bab7088');
 assert.deepEqual(JSON.parse(latest.diagnostics_json),[]);
 assert.deepEqual([latest.source_actor_id,latest.source_task_id,latest.source_turn_id,latest.source_run_id,latest.base_revision_id],
  [actor.id,actor.task_id,originalTurn.turn_id,originalTurn.run_id,original.priorPlan.id]);
 assert.deepEqual([latest.requirement_revision_id,latest.requirement_digest],[work.current_revision_id,work.requirement_digest]);
 assert.deepEqual(read('SELECT turn_id,task_id,run_id,status,source_kind,native_turn_id FROM agent_turns WHERE turn_id='+sqlId(originalTurn.turn_id)),[originalTurn]);
 assert.deepEqual([originalTurn.task_id,originalTurn.status,originalTurn.source_kind],[actor.task_id,'completed','user']);
 assert.match(originalTurn.native_turn_id,uuid);
 assert.deepEqual(read('SELECT state,member_id,task_id,turn_id FROM bot_admissions WHERE work_id='+sqlId(work.id)+' AND turn_id='+sqlId(originalTurn.turn_id)),[settled.admission]);
 assert.deepEqual(settled.admission,{state:'released',member_id:actor.instance_id,task_id:actor.task_id,turn_id:originalTurn.turn_id});
 const raw=read('SELECT document_json FROM bot_plan_revisions WHERE id='+sqlId(latest.id));assert.equal(raw.length,1);
 const plan=JSON.parse(raw[0].document_json);
 assert.equal(approved.workId,work.id);assert.equal(approved.confirmedRevision,work.current_revision_id);
 assert.deepEqual(plan,approved.plan);assert.deepEqual(approved.actualContract.missing,[]);
 const launch=read(launchRowsSql(work.id));assert.deepEqual(launch,[original.oldLaunch]);
 const oldLaunch=launch[0];assert.deepEqual(oldLaunch,approved.rejectedOriginalPrepare);
 const rawLaunch=read('SELECT candidate_json,checks_json FROM bot_launch_preparations WHERE id='+sqlId(oldLaunch.id))[0];
 assert.deepEqual(JSON.parse(rawLaunch.candidate_json).plan,{id:original.priorPlan.id,digest:original.priorPlan.plan_digest});
 assert.deepEqual(JSON.parse(rawLaunch.checks_json),original.oldLaunchChecks);
 for(const role of [qualification.reader,qualification.writer])assert.deepEqual(read(qualificationSql(role.requestId)),[probeExpected(role,role.host,qualification.model)]);
 for(const statement of ['SELECT count(*) n FROM capability_runs WHERE ended_at IS NULL',"SELECT count(*) n FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')", "SELECT count(*) n FROM bot_admissions WHERE state<>'released'"])
  assert.deepEqual(read(statement),[{n:0}]);
 const newRetained={dbSha256:pinned.database,oldClosureSha256:pinned.closure,previousPid:prior.owned.identity.pid,closedBorn:prior.owned.identity.startedAt,
  oldDataIdentity:prior.owned.dataIdentity,work,config,actor,qualification,history,priorPlan:latest,originalTurn,actualPlan:plan,
  observedRed:[history[1].id,history[2].id,history[5].id],previousPlan:original.actualPlan,oldPlan:original.priorPlan,oldLaunch,oldLaunchChecks:original.oldLaunchChecks,oldLaunchRecipeDigest:original.oldLaunchRecipeDigest,priorScreenshotSha256:pinned.screenshot};
 samePreparedWork(read,newRetained);
 assert.equal(sha(readFileSync(database)),pinned.database);
 return newRetained;
}
