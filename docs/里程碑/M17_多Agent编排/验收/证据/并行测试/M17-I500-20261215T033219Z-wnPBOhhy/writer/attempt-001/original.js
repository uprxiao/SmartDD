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
  const source=db.prepare("SELECT t.task_id taskId,t.turn_id turnId,t.run_id runId,t.native_turn_id nativeTurnId,r.binding_id bindingId,r.generation FROM agent_turns t JOIN capability_runs r ON t.run_id=r.run_id JOIN bot_admissions a ON a.turn_id=t.turn_id WHERE a.attempt_id=? AND t.status='unknown'").get(row.id)
  const git=new BotNativeGitRegistration(new AgentStore(db),'/private/tmp/willyou-a059-r496-review-gate-owner.Ze0FFL55/carrier/runtime/userData/bot-native-git',{row:()=>{throw Error('not used')}})
  git.requireKnownEffects(row)
  const writes=git.observedCheckoutWrites(row,source,'/private/tmp/willyou-codex-file-enrollment.dHHBjUuu/runtime/home/.willyou/worktrees/m17-a059-ccdce3/main_willyou_category-totals-rows-grand-total-rows-python-uni',Date.now())
  assert.deepEqual(writes.map(w=>w.digest),['f24179f9ee77b578a6b89a7514909d31a168d1e95d7300fa4870c9a3fde041b4','035f624a1710727f7c3ba94e86bdc5409d2fe2a6e46a4580f9b979d8dfa1a78c'])
  console.log(JSON.stringify({matched:true,attemptState:row.state,writes:writes.map(({path,issued,terminal})=>({path,issued,terminal}))}))
 })()
}finally{db.close()}
