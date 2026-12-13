import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,lstatSync,readFileSync,readdirSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {root,pins,within,sha,fileSha,uuid,hex,approvedCli} from './guards.mjs';
import {roleKeys,knownControlPlan,checkActualPlan,spec,specName,specDigest,workTitle} from './scenario.mjs';
import {knownControlPlan as legacyPlan} from './legacy-scenario.mjs';

export const oldRoot='/private/tmp/willyou-revision-verification.405m9wj2';
export const retainedRuntime=join(oldRoot,'runtime-actual-handoff-01.QdzolC');
export const retainedUserData=join(retainedRuntime,'userData');
export const database=join(retainedUserData,'smartdd.db');
export const originalTag='actual-handoff-01';
export const databaseSha='bad7375e328383c9011d58053189c590f4031f32170c981a1a485ecd6fd81a12';
export const databaseIdentity={device:16777234,inode:123691438};
const originalPlanIds=['bf3055c7-8cc9-4e72-8b4e-23055aefe179','84a657a6-0327-4e2e-b865-e70bc2ff06b8','2bc28a81-2b9f-4ee3-9dea-cd3b0e7edb46'];
const originalV3Digest='1030cce93d9b355a5d097fc2d96691739adb17e408a9ac6071d26fb33d458324';
const proofs={
  'actual-original-normal-closure':'f7369f4ced0b209729fd689b1cb75ac6c4bba8a798d4db162e7790a2afae3005',
  'owned-app-result':'17c960e7a46b183f536519bc7dee557b82335d2c817e5fdbcfdbbc267b0a6cbd',
  'real-planning-original-all-revisions':'5acb920c97d2ebe74258fd4782895b31d5d12d8dca0b166db69ea234af8a6958',
  'actual-reader-qualification':'40789dd0df2b321acba773eb2653b78b6670745c68721ffbf5a8346ef7c4a962',
};
const exactBuild={branch:'feature/0.1.8',commit:pins.commit,asarSha256:pins.asar,mainSha256:pins.main,executableSha256:pins.executable,verificationSha256:pins.manifest};
const absentSidecars=()=>['-wal','-shm','-journal'].every(x=>!existsSync(database+x));
const one=(all,label)=>{assert.equal(all.length,1,label);return all[0];};
const q=s=>{assert(uuid.test(s),'unexpected business identity');return "'"+s+"'";};
const canonical=value=>{
  if(value===null||typeof value!=='object')return value;
  if(Array.isArray(value))return value.map(canonical);
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
};
const digest=value=>sha(JSON.stringify(canonical(value)));

export function retainedOwnerPath(path, expected, file){
  assert.equal(path,expected,'path must equal the explicitly retained location');
  assert(expected===retainedRuntime||expected.startsWith(retainedRuntime+'/'),'only the exact retained isolated runtime');
  within(path,oldRoot,file);
  const s=lstatSync(path);
  assert(s.uid===process.getuid()&&(s.mode&0o077)===0,'retained path owner or mode changed');
  return path;
}
export function retainedDatabase(path=database){
  retainedOwnerPath(path,database,true);
  const stat=lstatSync(path);
  assert.deepEqual({device:stat.dev,inode:stat.ino},databaseIdentity);
  return path;
}
function read(sql){
  assert(absentSidecars(),'closed database has an SQLite sidecar');
  const path=retainedDatabase();
  const result=execFileSync('/usr/bin/sqlite3',['-readonly','-json',pathToFileURL(path).href+'?mode=ro&immutable=1',
     'PRAGMA query_only=ON; '+sql],{encoding:'utf8',timeout:5000,maxBuffer:2*1024*1024,env:{PATH:'/usr/bin:/bin',HOME:root,LC_ALL:'C'}});
  return result.trim()?JSON.parse(result):[];
}
function artifactRef(work,kind,ref){
  assert(['requirement','attachment'].includes(kind)&&uuid.test(ref.id)&&hex.test(ref.digest));
  const claim=one(read('SELECT owner_kind,owner_id,project_id,content_kind,digest,bytes FROM bot_content_objects WHERE id='+q(ref.id)),kind);
  assert.deepEqual(claim,{owner_kind:'work',owner_id:work.id,project_id:work.project_id,content_kind:kind,digest:ref.digest,bytes:ref.bytes});
  const owner=digest({kind:'work',id:work.id,projectId:work.project_id});
  const path=join(retainedUserData,'bot-work-content/objects',owner,ref.id);
  const bytes=readFileSync(retainedOwnerPath(path,path,true));
  assert(bytes.length===ref.bytes&&sha(bytes)===ref.digest,'the persisted content bytes do not match');
  return bytes;
}
export function retainedFixture(){
  const path=join(oldRoot,'project-'+originalTag);
  const file=within(join(path,specName),oldRoot,true);
  assert.deepEqual(readdirSync(within(path,oldRoot,false)),[specName]);
  const bytes=readFileSync(file);
  assert(bytes.equals(Buffer.from(spec)));
  const s=lstatSync(path);
  return {path,file,sha256:sha(bytes),bytes:bytes.length,identity:[s.dev,s.ino]};
}
export function verifyRetained(){
  const initial=retainedDatabase();
  assert(absentSidecars());
  assert.equal(fileSha(initial),databaseSha);
  assert.deepEqual(read('PRAGMA quick_check'),[{quick_check:'ok'}]);
  const load=name=>{
    const path=join(retainedRuntime,'evidence',name+'.json');
    retainedOwnerPath(path,path,true);assert.equal(fileSha(path),proofs[name]);
    return JSON.parse(readFileSync(path,'utf8'));
  };
  const closure=load('actual-original-normal-closure'),result=load('owned-app-result'),log=load('real-planning-original-all-revisions');
  const qualification=load('actual-reader-qualification');
  assert.deepEqual(closure.build,exactBuild);assert.deepEqual(result.build,exactBuild);
  assert.equal(closure.dbFile,database);assert.equal(closure.userData,retainedUserData);assert.equal(closure.runtime,retainedRuntime);
  assert.equal(result.normalClosureSha256,proofs['actual-original-normal-closure']);
  assert.equal(closure.databaseSha256,databaseSha);assert.deepEqual(closure.dataIdentity,databaseIdentity);
  assert.equal(result.runtime,retainedRuntime);assert.equal(result.owned.exact.userData,retainedUserData);
  assert.equal(result.owned.exact.cli,approvedCli);assert.equal(result.owned.exact.home,approvedCli);
  const previousOwner=result.owned.identity;
  assert.equal(previousOwner.pid,24838);assert.match(previousOwner.startedAt,/^darwin-proc-v1:/);
  assert.deepEqual(closure.cleanup.exit,{pid:previousOwner.pid,code:0,signal:null});
  assert(closure.cleanup.quitAcknowledged&&closure.cleanup.stopped.state==='stopped'&&
    Object.keys(closure.cleanup.ports).length===2&&Object.values(closure.cleanup.ports).every(value=>value==='ECONNREFUSED')&&
    false===(closure.cleanup.wal||closure.cleanup.shm||closure.cleanup.journal));
  assert(Object.values(closure.activity).every(n=>n===0));
  assert.match(result.error,/attachment\.id/);
  assert.deepEqual(closure.fixtureUnchanged,retainedFixture());
  const v3Id=q(originalPlanIds[2]);
  const work=one(read(`SELECT w.id,w.project_id,w.team_id,w.directory_id,w.entry_kind,w.origin_id,w.state,
   w.confirmation_id,r.id requirement_id,r.digest requirement_digest,r.content_json,r.revision_no,c.actor_ref,
   t.group_id,t.name team_name,t.lead_instance_id,d.path directory_path
   FROM bot_plan_revisions p JOIN bot_works w ON w.id=p.work_id
   JOIN bot_requirement_revisions r ON r.id=w.current_revision_id AND r.work_id=w.id
   JOIN bot_work_confirmations c ON c.id=w.confirmation_id AND c.work_id=w.id AND c.requirement_revision_id=r.id AND c.requirement_digest=r.digest
   JOIN bot_teams t ON t.id=w.team_id AND t.project_id=w.project_id
   JOIN project_dirs d ON d.id=w.directory_id AND d.project_id=w.project_id WHERE p.id=${v3Id}`),'exact original confirmed Work');
  const id=q(work.id);
  assert.equal(work.state,'confirmed');assert.equal(work.entry_kind,'group');assert.equal(work.actor_ref,'local-user');
  assert.equal(work.group_id,work.origin_id);assert.equal(work.directory_path,closure.fixtureUnchanged.path);
  const {content,attachments,title}=JSON.parse(work.content_json);
  assert.equal(title,workTitle);assert.equal(work.revision_no,1);
  const requirement={id:work.requirement_id,digest:work.requirement_digest,markdown:artifactRef(work,'requirement',content).toString('utf8'),attachments};
  const attachment=one(attachments,'same valid confirmed attachment');
  assert.deepEqual(Object.keys(attachment).sort(),['content','mime','name']);
  const bytes=artifactRef(work,'attachment',attachment.content);
  assert(bytes.equals(Buffer.from(spec))&&sha(bytes)===specDigest);
  const rows=read(`SELECT id,ordinal,state,source_actor_id,source_task_id,source_run_id,source_turn_id,
    client_request_id,plan_digest,diagnostics_json,document_json,requirement_revision_id,requirement_digest,config_digest
    FROM bot_plan_revisions WHERE work_id=${id} ORDER BY ordinal`);
  assert.deepEqual(rows.map(v=>v.id),originalPlanIds);
  assert.deepEqual(rows.map(v=>v.state),['rejected','rejected','validated']);
  for(let i=0;i<rows.length;i++)for(const [key,value] of Object.entries(log[i]))assert.deepEqual(rows[i][key],value);
  assert(rows.every(v=>v.source_actor_id===rows[2].source_actor_id&&v.source_task_id===rows[2].source_task_id&&v.source_run_id===rows[2].source_run_id&&v.source_turn_id===rows[2].source_turn_id));
  const actual=rows[2],plan=JSON.parse(actual.document_json),prior=JSON.parse(rows[1].document_json);
  assert.equal(actual.plan_digest,originalV3Digest);assert.equal(digest({document:plan,requirementRevisionId:actual.requirement_revision_id,requirementDigest:actual.requirement_digest,configDigest:actual.config_digest}),actual.plan_digest);
  assert.deepEqual(JSON.parse(actual.diagnostics_json),[]);
  assert.equal(actual.requirement_revision_id,requirement.id);assert.equal(actual.requirement_digest,requirement.digest);
  const members=Object.fromEntries(read(`SELECT i.id,r.id revision_id,j.value role_key FROM bot_instances i
    JOIN bot_instance_revisions r ON r.id=i.current_revision_id AND r.instance_id=i.id
    JOIN json_each(r.config_json,'$.roleKeys') j WHERE i.team_id=${q(work.team_id)} AND i.state='active'`)
    .map(m=>[Object.entries(roleKeys).find(([,v])=>v===m.role_key)?.[0],m.id]));
  assert.deepEqual(Object.keys(members).sort(),Object.keys(roleKeys).sort());assert.equal(new Set(Object.values(members)).size,5);
  assert.equal(members.L,work.lead_instance_id);
  const closedLead=one(read(`SELECT b.id,b.task_id,b.instance_id,b.phase,b.state,t.status,t.native_turn_id,r.state run_state,r.ended_at,
     a.state admission_state,json_extract(a.drain_proof_json,'$.nativeSafe') native_safe,
     json_extract(a.drain_proof_json,'$.actualQueueReleased') actual_queue_released
     FROM bot_work_actor_bindings b JOIN agent_turns t ON t.task_id=b.task_id AND t.turn_id=${q(actual.source_turn_id)}
     JOIN capability_runs r ON r.run_id=t.run_id AND r.task_id=b.task_id AND r.run_id=${q(actual.source_run_id)}
     JOIN bot_admissions a ON a.task_id=b.task_id AND a.turn_id=t.turn_id AND a.work_id=b.work_id
     WHERE b.work_id=${id} AND b.id=${q(actual.source_actor_id)}`),'same settled original planning task');
  assert.equal(closedLead.id,actual.source_actor_id);assert.equal(closedLead.task_id,actual.source_task_id);
  assert.equal(closedLead.instance_id,members.L);assert.equal(closedLead.phase,'preparation');
  assert.equal(closedLead.state,'active');assert.equal(closedLead.status,'completed');assert.equal(closedLead.run_state,'stopped');
  assert(closedLead.ended_at&&closedLead.native_turn_id);assert.equal(closedLead.admission_state,'released');
  assert.equal(closedLead.native_safe,1);assert.equal(closedLead.actual_queue_released,1);
  for(const t of ['bot_work_runs','bot_launch_preparations','bot_execution_attempts']){
    assert.deepEqual(read('SELECT count(*) AS n FROM '+t+' WHERE work_id='+id),[{n:0}]);
  }
  assert.deepEqual(read('SELECT count(*) n FROM bot_works'),[{n:1}]);
  assert.deepEqual(read('SELECT profile_id,host_contract,state,evidence_digest FROM bot_native_profile_probes WHERE request_id='+q(qualification.id)+' AND invalidated_at IS NULL'),
    [{profile_id:qualification.model.profileId,host_contract:pins.main,state:'verified',evidence_digest:qualification.digest}]);
  const scope={projectId:work.project_id,teamId:work.team_id,workId:work.id,origin:{kind:'group',groupId:work.origin_id}};
  assert.throws(()=>legacyPlan(members,requirement,attachment),/attachment\.id/);
  assert.equal(checkActualPlan(plan,knownControlPlan(members,requirement,attachment)),true);
  assert.throws(()=>checkActualPlan(prior,knownControlPlan(members,requirement,attachment)),/exact required input/);
  assert.equal(fileSha(initial),databaseSha);assert(absentSidecars());
  return {scope,teamName:work.team_name,previousOwner,confirmationId:work.confirmation_id,requirement,attachment,qualification,members,closedLead,
    plan:{id:actual.id,digest:actual.plan_digest,document:plan,source:{actorBindingId:actual.source_actor_id,taskId:actual.source_task_id,
      runId:actual.source_run_id,turnId:actual.source_turn_id,clientRequestId:actual.client_request_id}},
    historicalPlans:rows.map(({id:planId,ordinal,state,plan_digest,diagnostics_json})=>({id:planId,ordinal,state,digest:plan_digest,diagnostics:JSON.parse(diagnostics_json)}))};
}
