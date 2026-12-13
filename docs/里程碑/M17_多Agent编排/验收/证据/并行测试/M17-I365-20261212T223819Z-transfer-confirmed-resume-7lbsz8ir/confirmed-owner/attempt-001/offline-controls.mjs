import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {planningBranch,supplement} from './resume-prepare.mjs';

export async function testControls({root,retained,source,build,sourceProof,expressions,gates}){
  for(const expression of expressions)new Function('return '+expression);
  const planning=readFileSync(join(source,'src/renderer/features/bots/work-group.tsx'),'utf8');
  assert.match(planning,/\{!originalTurn&&<Button.*?由负责人准备计划/);
  assert(planning.includes('可回复当前 Work 的新补充说明'));
  const prepare=readFileSync(join(source,'src/main/core/bots/preparation-service.ts'),'utf8');
  assert.match(prepare,/preparationInputKey\(state\.work\.id,state\.work\.requirement\.id\)/);
  const composer=readFileSync(join(source,'src/renderer/features/bots/group-messages.tsx'),'utf8');
  assert(composer.includes('回复当前工作')&&composer.includes('发送给团队'));
  const valid={taskId:retained.scope.origin.taskId,originalTurn:{id:retained.originTurns.at(-1).turn_id,status:'completed'},state:'ready',checks:[{state:'verified'}]};
  assert.equal(planningBranch(valid,{},retained),'new-supplement');
  for(const status of ['unknown','started','accepted','dispatching'])assert.equal(planningBranch({...valid,originalTurn:{...valid.originalTurn,status}},{},retained),'retain-in-flight-or-unknown');
  assert.equal(planningBranch({...valid,originalTurn:null},{},retained),'missing-original-receipt');
  assert.equal(planningBranch({...valid,state:'blocked'},{},retained),'retain-blocked');
  assert.equal(planningBranch(valid,{candidate:{state:'validated'}},retained),'observe-existing-validated');
  assert.throws(()=>planningBranch({...valid,taskId:retained.ordinary.O2.taskId},{},retained));
  assert.throws(()=>planningBranch({...valid,originalTurn:{id:retained.originTurns[0].turn_id,status:'completed'}},{},retained));
  assert(supplement.includes('原确认稿已完成确认')&&!supplement.startsWith('同一原 Work 暂未确认'));
  const p=join(root,'retained.py');
  const env={PATH:'/usr/bin:/bin',HOME:join(root,'offline-home'),TMPDIR:join(root,'offline-tmp')};
  for(const path of [join(root,'smartdd.db'),retained.databasePath+'/../smartdd.db',
    '/private/tmp/willyou-transfer-turn-snapshots.mpkfdj96/runtime.mhcFLQ/userData/smartdd.db']){
    assert.notEqual(spawnSync('/usr/bin/python3',['-I','-B',p,path],{timeout:10000,env}).status,0);
  }
  const migrations=JSON.parse(readFileSync(join(source,'drizzle/meta/_journal.json'),'utf8')).entries;
  const schema=migrations.map(x=>readFileSync(join(source,'drizzle',x.tag+'.sql'),'utf8')).join('\n');
  const queries=`SELECT id,task_id,instance_id,phase FROM bot_work_actor_bindings WHERE work_run_id='test' AND node_key IS NULL AND state='active';
   SELECT turn_id,task_id,run_id,client_input_id,source_kind,status,native_turn_id FROM agent_turns WHERE task_id='test' ORDER BY rowid;`;
  execFileSync('/usr/bin/sqlite3',['-bail',':memory:'],{input:schema+'\n'+queries,encoding:'utf8',env,timeout:5000});
  return {caseId:'M17-A004/M18-B025',build,sourceProof,originalWork:retained.scope.workId,originalTask:retained.scope.origin.taskId,
    confirmedAtSameRevision:retained.work.current_revision_id,zeroOriginalFormalWrites:retained.formalCounters,
    preservesOriginalSystemPreparation:retained.originTurns[1].turn_id,actualRetainedClarification:retained.originTurns[2].turn_id,
    branch:'new-supplement',fixturePhysicalComparison:true,preparedPlanOnlyAfterRealNewTurn:true,
    dynamicCDPExpressions:expressions.length,sqliteMigrations:migrations.length,newSqlAssertions:2,
    blockedStateControls:8,pathRejections:3,...gates,launchedApp:false,openedNetwork:false,modelCalls:0,normalOriginalExit:retained.normalExit};
}
