from pathlib import Path
root=Path(__file__).resolve().parent
ref=Path('/private/tmp/willyou-a103-preflight.z3GNb2Rv/driver.first.mjs').read_text()
ref=ref[:ref.index("function observeLaunch()")]
a=ref.index('const fixture=JSON.parse(')
b=ref.index('const database=',a)
ref=ref[:a]+"""const seed=JSON.parse(readFileSync(join(evidence,'seed.json')));
const scope=seed.scenario,{W1,W2,W3,WB}=scope;
const initial=seed.attempts['original-author'],rework=seed.attempts['rework-author'],w2Attempt=seed.attempts['sibling-two-author'];
assert.equal(seed.caseId,'M17-A010');
assert(seed.allPhysicalCarriersClosed&&W1.id!==W2.id&&W1.runId!==W2.runId&&WB.projectId!==W1.projectId&&W1.projectId===W2.projectId);
assert.equal(initial.taskId,rework.taskId);assert.notEqual(initial.runId,rework.runId);assert.notEqual(initial.turnId,rework.turnId);
assert.notEqual(initial.taskId,w2Attempt.taskId);
"""+ref[b:]
a=ref.index('const git=')
b=ref.index('let app, owner',a)
ref=ref[:a]+"""const inspect=()=>JSON.parse(execFileSync('/usr/bin/python3',[join(root,'audit.py')],{encoding:'utf8',timeout:8000}));
const preflight=inspect();
assert.equal(database,seed.db);
assert.equal(seed.dbSha256,sha(database));
assert.equal(preflight.runs.filter(r=>[W1.runId,W2.runId].includes(r.id)&&r.state==='running').length,2);
assert.equal(preflight.protected.bot_group_messages.rows,5);
assert.equal(preflight.protected.bot_work_decisions.rows,2);
if(result.mode==='--preflight'){
 saveJSON('preflight',{root,build:result.build,database:identity(database),databaseSha256:sha(database),workScope:scope,closedReadonlyBaseline:preflight,startedApp:false});
 console.log(JSON.stringify({root,build:result.build,databaseSha256:sha(database),workIds:Object.fromEntries(Object.entries(scope).map(([k,v])=>[k,v.id])),startedApp:false}));process.exit(0);
}
assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result.json')),'One actual App execution per test copy');
assert.deepEqual(preflight,JSON.parse(readFileSync(join(evidence,'preflight.json'))).closedReadonlyBaseline);
"""+ref[b:]
a=ref.index('const readOnlyNames=')
b=ref.index('async function start(',a)
ref=ref[:a]+"""const readOnlyNames=new Set(['botWorks.get','botWorks.list','botPlans.current','botPlans.history','botExecution.attempts','botGroup.list','agentTasks.list']);
async function readOnly(name,...args){assert(readOnlyNames.has(name));await guard();return app.invoke(name,...args);}
const workScope=w=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:{kind:'group',groupId:w.groupId}});
const listScope=w=>({projectId:w.projectId,teamId:w.teamId,groupId:w.groupId});
const exactRow=w=>readOnly('botWorks.get',workScope(w));
"""+ref[b:]
ref=ref.replace('willyou-a103-preflight','willyou-a010-focus').replace('WY_A103_RUN','WY_A010_RUN').replace("case:'M17-A103'","case:'M17-A010'").replace('a103-','a010-')
ref=ref.replace("assert.deepEqual(session.exit,{code:0,signal:null});","assert.deepEqual(session.exit,{pid,code:0,signal:null});")
(root/'driver.mjs').write_text(ref+(root/'driver-tail.mjs').read_text())
