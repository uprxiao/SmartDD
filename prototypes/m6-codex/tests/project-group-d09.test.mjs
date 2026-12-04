import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFixtures,botDefinitions,teamTemplates,instantiateTeam,instantiateMember,templateFromTeam,teamCapabilityDirectory,launchCandidate,prepareCandidate,acceptCandidate,applyTeamAutomation,profiles} from '../src/project-team-model.mjs';
import {groupIntent,linkedWorks,workProgress,groupEventMessages,syntheticWorkLog,addGroupNote} from '../src/project-group-model.mjs';
import {activeWorkers,recordOutcome,currentAttempt,findNode,confirmDecision,runStatus} from '../src/m17-model.mjs';
const project=projectFixtures[0],defs=botDefinitions();
const team=()=>instantiateTeam(project,teamTemplates()[0],defs,'d09-team');
function launch(t,goal,id='a'){
 const candidate=launchCandidate({team:t,project,mode:'adaptive',goal});assert.deepEqual(candidate.errors,[]);
 const p=prepareCandidate([],candidate,t,project,'request-'+id,10);
 const accepted=acceptCandidate(p.records,p.record,candidate,{runId:'run-'+id,now:11,ack:true,project,team:t,source:'团队群',mode:'adaptive',taskId:'task-'+id});
 return accepted.run;
}
const pass=(r,n)=>recordOutcome(r,n.id,currentAttempt(n).id,'pass');
test('explicit group intent only; normal chat, ambiguous and negative instructions never authorize new work',()=>{
 for(const text of ['123','帮我优化一下','先不要执行这个任务，我再确认一下','暂时不开始','仅讨论方案','刚才那个再改一下','等我确认后再启动'])assert.notEqual(groupIntent(text),'work',text);
 assert.equal(groupIntent('现在任务进展怎么样？'),'chat');assert.equal(groupIntent('跨模块重构任务看板与数据统计'),'work');assert.equal(groupIntent('总结项目文档，不修改'),'work');
});
test('work identities and notes isolated; scope selector uses stable IDs',()=>{
 let a=launch(team(),'优化任务列表','a'),b=launch(team(),'新增批量导出','b');
 const result=addGroupNote(a,'A 单独备注');assert.equal(result.id,a.id);assert.equal(result.events.at(-1).kind,'manager-note');assert.ok(!b.events.some(e=>e.text.includes('A 单独备注')));
 assert.deepEqual(result.definition,a.definition);assert.deepEqual(result.nodes,a.nodes);
 const rows=[{id:a.taskId,projectId:project.id,runId:a.id},{id:b.taskId,projectId:project.id,runId:b.id},{id:'else',projectId:'ais',runId:a.id}];assert.equal(linkedWorks(project.id,a.teamId,rows,[result,b]).length,2);
 assert.match(workProgress(b),/当前计划/);
});
test('dispatch and acknowledgement derived from the actual attempt; contract scoped to target and version',()=>{
 const r=launch(team(),'优化普通功能'),node=activeWorkers(r)[0],a=currentAttempt(node),e=r.events.find(e=>e.attemptId===a.id&&e.kind==='start');
 const m=groupEventMessages(r,e,1);assert.equal(m.length,2);assert.equal(m[0].type,'dispatch');assert.match(m[0].text,/@产品经理/);assert.equal(m[0].handoff.receiverId,a.memberId);assert.equal(m[0].handoff.attemptId,a.id);assert.equal(m[0].workId,r.taskId);assert.equal(m[1].attemptId,a.id);assert.match(m[1].text,/收到，开始处理/);
 assert.ok(syntheticWorkLog(node,a).entries.length);assert.ok(!syntheticWorkLog(node,a).entries.some(e=>e.kind==='command'));
 const after=pass(r,node),done=findNode(after,node.id);assert.ok(syntheticWorkLog(done,currentAttempt(done)).entries.some(e=>e.kind==='command'&&e.exit===0));
});
test('dynamic double review blocks downstream, reworks actual producer, invalidates old version, then allows current independent review',()=>{
 const t=team();let r=launch(t,'跨模块重构');
 r=pass(r,findNode(r,'scope'));r=confirmDecision(r,'human-scope',true);assert.equal(findNode(r,'design').state,'running');
 r=pass(r,findNode(r,'design'));let review=findNode(r,'dual-review-design');assert.equal(review.state,'running');assert.notEqual(currentAttempt(review).memberId,currentAttempt(findNode(r,'design')).memberId);
 assert.equal(findNode(r,'group').state,'pending');
 r=applyTeamAutomation(recordOutcome(r,review.id,currentAttempt(review).id,'fail'),profiles);assert.equal(findNode(r,'design').state,'running');assert.ok(findNode(r,'design').attempts[0].stale);
 r=pass(r,findNode(r,'design'));review=findNode(r,'dual-review-design');assert.equal(currentAttempt(review).ordinal,2);assert.equal(findNode(r,'group').state,'stale');
 r=pass(r,review);assert.equal(findNode(r,'dual-check-design').state,'passed');assert.equal(findNode(r,'group').state,'waiting');
});
test('strict dual review unsatisfied blocks candidate and does not silently select another member',()=>{
 const t=team();t.policy.reviewRules[0].roleId='standard';const c=launchCandidate({team:t,project,mode:'adaptive',goal:'跨模块重构'});assert.ok(c.errors.some(e=>/严格跨模型|同一模型/.test(e)));assert.ok(c.errors.length);
 const same=team();same.policy.reviewRules[0].roleId='architect';same.policy.reviewRules[0].policy='independent-sessions';const d=launchCandidate({team:same,project,mode:'adaptive',goal:'跨模块重构'});assert.ok(d.errors.some(e=>e.includes('不同 Bot 实例')));
});
test('directory refresh and SOP copy preserve identity/config separation and frozen Run',()=>{
 const t=team(),before=teamCapabilityDirectory(t);let r=launch(t,'优化任务列表');
 const added=instantiateMember(t.id,defs.find(x=>x.id==='def-doc'),{sop:'独立编写并提交文档'},'-new');t.members.push(added);t.revision++;const after=teamCapabilityDirectory(t);
 assert.equal(after.members.length,before.members.length+1);assert.equal(after.revision,before.revision+1);assert.match(after.members.at(-1).sopPath,/\.will\/teams\/.*\/SOP.md$/);assert.ok(!r.configuration.members.some(m=>m.id===added.id));
 const copied=instantiateTeam(projectFixtures[1],templateFromTeam(t,'copy'),defs,'new-team');assert.equal(copied.members.find(m=>m.definitionId==='def-doc').sop,'独立编写并提交文档');assert.ok(copied.members.every(m=>!m.memory));
});
test('human gate after optional dual scope quality gate, no dependency cycle',()=>{
 const t=team();t.policy.reviewRules.push({stageId:'scope',roleId:'spec',policy:'different-models',enabled:true});let r=launch(t,'优化任务列表');r=pass(r,findNode(r,'scope'));assert.equal(findNode(r,'human-scope').state,'pending');r=pass(r,findNode(r,'dual-review-scope'));assert.equal(findNode(r,'dual-check-scope').state,'passed');assert.equal(findNode(r,'human-scope').state,'waiting');
});
