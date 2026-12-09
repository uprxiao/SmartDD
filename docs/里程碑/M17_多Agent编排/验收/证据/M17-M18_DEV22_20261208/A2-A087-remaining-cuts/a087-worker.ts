import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {BotContentStore,botCanonicalDigest} from './source/src/main/core/bots/content-store';
import {BotConfigurationService} from './source/src/main/core/bots/configuration-service';
import {BotTeamService} from './source/src/main/core/bots/team-service';
import {BotWorkService} from './source/src/main/core/bots/work-service';
import {BotActorService} from './source/src/main/core/bots/actor-service';
import {BotPlanService} from './source/src/main/core/bots/plan-service';
import {BotAttemptService} from './source/src/main/core/bots/attempt-service';
import {BotArtifactRepository} from './source/src/main/core/bots/artifact-repository';
import {BotArtifactService} from './source/src/main/core/bots/artifact-service';
import {AgentStore} from './source/src/main/core/agent/agent-store';
const [mode,arg]=process.argv.slice(2),q=JSON.parse(readFileSync(arg,'utf8'));
const db=new (require(q.databaseModule))(q.db);
db.pragma('foreign_keys=ON');db.pragma('busy_timeout=5000');
const time=()=>1796652000000,root=join(q.root,'work-content'),works=new BotWorkService(db,root,{now:time,monotonic:()=>1000000});
const configs=new BotConfigurationService(db,join(q.root,'config-content'),{now:time});
const teams=new BotTeamService(configs,time,undefined,works.clock);
const actors=new BotActorService(works,teams,()=>true,time),plans=new BotPlanService(works,teams,actors,time);
const content=new BotContentStore(db,root,time),repo=new BotArtifactRepository(db,content,plans),store=new AgentStore(db);
const attempts=new BotAttemptService(works,actors,plans,content,repo,{
  authorizeDispatch:()=>true,authorizeAction:()=>true,verifyTerminal:()=>false,authorizeReattempt:()=>false,verifyReattemptReceipt:()=>false
},time,store);
const service=new BotArtifactService(attempts,repo,undefined,time);
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const physical=(ref:{id:string})=>join(root,'objects',botCanonicalDigest(q.owner),ref.id);
const n=(table:string)=>Number(db.prepare('SELECT count(*) FROM '+table).pluck().get());
const snapshot=()=>({work:works.hostWork(q.scope).row,run:plans.hostRun(q.runId).run,artifacts:n('bot_artifact_versions'),attempts:n('bot_execution_attempts'),agentTasks:n('agent_tasks'),runs:n('capability_runs'),
 originalRequirement:sha(content.read(q.owner,'requirement',q.requirement.content))});
const write=(value:unknown)=>writeFileSync(q.marker,JSON.stringify(value,null,2),{flag:'wx'});
const pause=()=>{Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,20000);throw Error('exact owned process interruption timed out');};
try{
 if(mode==='materialized-unregistered'){
  const original=content.prepare.bind(content);
  content.prepare=(...args)=>{
   const p=original(...args),ref=p.objects[0].ref;
   assert.equal(p.objects[0].kind,'artifact');assert.equal(p.owner.id,q.owner.id);
   const name=physical(ref),bytes=readFileSync(name);assert.equal(sha(bytes),ref.digest);
   assert.equal(db.prepare('SELECT state FROM bot_content_operations WHERE id=?').pluck().get(p.operationId),'prepared');
   assert.equal(db.prepare('SELECT count(*) FROM bot_content_objects WHERE operation_id=?').pluck().get(p.operationId),0);
   write({pid:process.pid,stage:'actual final linked and fsynced before real register transaction',prepared:p,name,physicalSha:sha(bytes),snapshot:snapshot()});
   return pause() as never;
  };
  service.submit(q.source,q.input);throw Error('unregistered barrier was not reached');
 }
 if(mode==='inspect-unregistered'){
  const p=q.prepared,ref=p.objects[0].ref;
  assert.equal(db.prepare('SELECT state FROM bot_content_operations WHERE id=?').pluck().get(p.operationId),'prepared');
  assert.equal(sha(readFileSync(physical(ref))),ref.digest);
  assert.throws(()=>content.read(q.owner,'artifact',ref),/提交/);
  assert.deepEqual(content.recoverAborted(['work']),[]);
  assert.equal(repo.listCurrent(q.runId).length,0);
  write({pid:process.pid,mode,unknownRetained:true,readRejected:true,otherSnapshot:snapshot(),physicalSha:sha(readFileSync(physical(ref)))});
 }else if(mode==='committed-reply-lost'){
  const artifact=service.submit(q.source,q.input);
  const name=physical(artifact.content),raw=readFileSync(name);assert.equal(sha(raw),artifact.ref.digest);
  assert.equal(n('bot_artifact_versions'),1);
  write({pid:process.pid,stage:'actual artifact submit committed; receipt not delivered to caller',ref:artifact.ref,content:artifact.content,name,actualSha:sha(raw),snapshot:snapshot()});
  pause();
 }else if(mode==='replay'){
  const artifact=service.submit(q.source,q.input),row=repo.exact(q.runId,q.exactRef);
  assert.deepEqual(artifact.ref,q.exactRef);assert.deepEqual(row.ref,q.exactRef);
  assert.throws(()=>service.submit(q.source,{...q.input,sections:{...q.input.sections,result:'different intent'}}),/异意图/);
  assert.equal(n('bot_artifact_versions'),1);assert.equal(sha(readFileSync(physical(row.content))),q.exactRef.digest);
  write({pid:process.pid,mode,ref:artifact.ref,sameIntentOriginal:true,differentIntentRejected:true,snapshot:snapshot()});
 }else if(mode==='missing-registered'){
  assert.ok(!existsSync(q.originalPath));
  assert.throws(()=>repo.exact(q.runId,q.exactRef));
  assert.throws(()=>service.submit(q.source,q.input));
  assert.equal(n('bot_artifact_versions'),1);
  write({pid:process.pid,mode,missingRefRejected:true,replayDidNotSubstitute:true,snapshot:snapshot()});
 }else if(mode!=='materialized-unregistered')throw Error('unexpected '+mode);
}finally{db.close();}
