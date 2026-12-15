import {AgentStore} from './src/main/core/agent/agent-store'
import {BotBudgetService} from './src/main/core/bots/budget-service'
import {M14ManagedTurnBudget} from './src/main/core/bots/m14-budget-authority'
import assert from 'node:assert/strict'
const db=new (require('better-sqlite3'))('/private/tmp/willyou-a059-r496-review-gate-owner.Ze0FFL55/carrier/runtime/userData/smartdd.db',{readonly:true,fileMustExist:true})
db.pragma('query_only=ON')
try{
db.transaction(()=>{
const workId='7843f64d-b414-403f-af28-7707a07f798b'
const prior=db.prepare("select work_id workId,work_run_id workRunId,attempt_id attemptId,task_id taskId,turn_id turnId,run_id runId,budget_operation_id budgetOperationId from bot_admissions where work_id=? and state='unknown'").all(workId)
assert.equal(prior.length,1)
assert.equal(prior[0].workRunId,'3b158d80-59ca-4b4c-a4c9-8d074f2c1825')
const budget=new BotBudgetService({sqlite:db},new M14ManagedTurnBudget(new AgentStore(db)))
const before=budget.summary(workId)
const capacity=budget.interruptedTurnCapacity(prior[0])
assert.equal(capacity?.used,4)
assert.equal(capacity.reserved,0)
assert.equal(capacity.limit,null)
assert.equal(before.unknownOperations,1)
assert.equal(budget.interruptedTurnCapacity({...prior[0],runId:'other'}),null)
assert.deepEqual(before,budget.summary(workId))
const pairs=db.prepare(`SELECT count(*) n,count(distinct json_extract(e.payload_json,'$.operation')) uniq,
sum((select count(*) from bot_work_events r where r.work_id=e.work_id and r.work_run_id=e.work_run_id and r.causation_id=e.causation_id and r.kind='native-git-author-effect-observed' and r.authority='host' and r.seq>e.seq and json_extract(r.payload_json,'$.result')='native-terminal' and json_extract(r.payload_json,'$.operation')=json_extract(e.payload_json,'$.operation') and json_extract(r.payload_json,'$.method')=json_extract(e.payload_json,'$.method') and json_extract(r.payload_json,'$.turnId')=json_extract(e.payload_json,'$.turnId') and json_extract(r.payload_json,'$.runId')=json_extract(e.payload_json,'$.runId'))=1) matched
from bot_work_events e where e.work_id=? and e.causation_id=? and e.authority='host' and e.kind='native-git-author-effect-issued' and json_extract(e.payload_json,'$.turnId')=? and json_extract(e.payload_json,'$.runId')=?`).get(workId,prior[0].attemptId,prior[0].turnId,prior[0].runId)
assert.deepEqual(pairs,{n:7,uniq:7,matched:7})
console.log(JSON.stringify({capacity,unknown:before.unknownOperations,conflicts:before.conflictingOperations.length,pairs,wrongRunRejected:true,unchanged:true}))
})()
}finally{db.close()}
