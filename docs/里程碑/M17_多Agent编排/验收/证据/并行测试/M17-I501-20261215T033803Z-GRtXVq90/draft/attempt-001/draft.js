import {BotNativeGitRegistration} from './src/main/core/bots/native-git-registration'
import {AgentStore} from './src/main/core/agent/agent-store'
import assert from 'node:assert/strict'
const db=new (require('better-sqlite3'))('/private/tmp/willyou-a059-r496-review-gate-owner.Ze0FFL55/carrier/runtime/userData/smartdd.db',{readonly:true,fileMustExist:true})
db.pragma('query_only=ON')
try{
 db.transaction(()=>{
  const rows=db.prepare("SELECT x.* FROM bot_execution_attempts x JOIN bot_admissions a ON a.attempt_id=x.id WHERE a.work_run_id=? AND a.state='unknown'").all('3b158d80-59ca-4b4c-a4c9-8d074f2c1825')
  assert.equal(rows.length,1)
  const row=rows[0]
  assert.equal(row.id,'1650f9f2-62ca-4328-bab2-df0b69c7bb34')
  const git=new BotNativeGitRegistration(new AgentStore(db),'/private/tmp/willyou-a059-r496-review-gate-owner.Ze0FFL55/carrier/runtime/userData/bot-native-git',{row:id=>{assert.equal(id,row.id);return row}})
  const worker=db.prepare("SELECT json_extract(payload_json,'$.workerId') FROM bot_work_events WHERE causation_id=? AND kind='native-git-author-worker-attached' AND authority='host'").pluck().get(row.id)
  assert(worker)
  assert.equal(git.interruptedDraft(row.id,'not-original'),null)
  const draft=git.interruptedDraft(row.id,worker)
  assert.equal(draft?.candidate,'dbdbbd743961763feaeac8309330758a4d166039')
  assert.equal(draft.base,'0b6dab640b52c8dcbd31b879617ecee76374c4e1')
  assert.deepEqual(draft.paths,['f3-batch-totals.mjs','f3-batch-totals.test.mjs'])
  assert.equal(db.prepare('SELECT total_changes()').pluck().get(),0)
  const original=db.prepare('SELECT resource_proof_json FROM bot_admissions WHERE attempt_id=?').pluck().get(row.id)
  const {resourceIdentity,...facts}=draft
  assert.equal(resourceIdentity,JSON.parse(original).resourceIdentity)
  console.log(JSON.stringify({draft:facts,resourceMatched:true,wrongWorkerRejected:true,dbChanges:0}))
 })()
}finally{db.close()}
