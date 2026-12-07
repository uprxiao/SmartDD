import test from 'node:test';
import assert from 'node:assert/strict';
import {botFirstDefinitions,botFirstTemplates,botFirstTeam,versionGap,versionLabel,upgradeBot,reviseBotInstance,refreshTeamPolicy,sameBot,draftPlan,newClarification,answerClarification,confirmedGoal} from '../src/project-bot-model.mjs';
import {launchCandidate,prepareCandidate,acceptCandidate,applyTeamAutomation,projectFixtures,profiles} from '../src/project-team-model.mjs';
import {activeWorkers,currentAttempt,recordOutcome,runStatus,findNode,groupNode} from '../src/m17-model.mjs';
import {workStatus,needsAttention,groupEventMessages} from '../src/project-group-model.mjs';
const defs=botFirstDefinitions(),p=projectFixtures[0],make=(id='d10')=>botFirstTeam(p,botFirstTemplates()[0],defs,id);
const candidate=(team,goal)=>launchCandidate({team,project:p,mode:'adaptive',goal});
function start(team,goal='跨模块重构任务看板',id='a'){
 const c=candidate(team,goal);
 assert.deepEqual(c.errors,[]);
 const r=prepareCandidate([],c,team,p,'request-'+id,1);
 return {...acceptCandidate(r.records,r.record,c,{runId:'run-'+id,now:2,ack:true,project:p,team,source:'团队群',mode:'adaptive',taskId:'task-'+id}).run,botFirst:true};
}
const pass=(r,n)=>applyTeamAutomation(recordOutcome(r,n.id,currentAttempt(n).id,'pass'),profiles);

test('Bot-first templates expose selected Bot records, not public workflow bindings; professional methods and duties are populated',()=>{
 const t=make();assert.equal(t.flowIds.length,0);assert.equal(t.gates.length,0);
 assert.equal(t.members.length,8);assert.equal(t.policy.confirmPlan,false);
 assert(t.members.every(m=>m.definitionAt&&m.sop.length>10&&m.skills.length));
 assert(t.members.find(m=>m.id===t.managerId).skills.includes('grilling'));
 assert.equal(t.policy.reviewRules.find(r=>r.stageId==='design').policy,'different-models');
 const docs=botFirstTeam(projectFixtures[2],botFirstTemplates()[1],defs,'doc-team');
 const c=launchCandidate({team:docs,project:projectFixtures[2],mode:'adaptive',goal:'整理项目文档'});
 assert.deepEqual(c.errors,[]);
});
test('clarification is an independent work, no Run; every reply updates its version and attachments',()=>{
 const a=newClarification('a','新增任务筛选',p.id,['prd.md']);
 assert.equal(a.runId,null);assert.equal(a.draft.stage,'clarifying');
 const b=answerClarification(a,'支持多选',['prototype.png']);
 assert.equal(b.draft.stage,'clarifying');
 const c=answerClarification(b,'重启保留选择');
 assert.equal(c.draft.stage,'awaiting-confirmation');assert.equal(c.draft.revision,3);
 assert.equal(c.runId,null);assert.match(confirmedGoal(c),/支持多选/);assert.match(confirmedGoal(c),/prototype.png/);
 assert.deepEqual(a.draft.notes,[]);assert.equal(a.draft.attachments.length,1);
});
test('manager choices derive plan without redundant routine confirmation, only necessary methods',()=>{
 let t=make();
 assert(!draftPlan(t,'优化任务列表').some(n=>n.id==='design'));
 const m=t.members.find(m=>m.id===t.managerId);
 t=refreshTeamPolicy({...t,revision:2,members:t.members.map(x=>x.id===m.id?{...x,workflow:{...x.workflow,research:'always',validation:false}}:x)});
 let c=candidate(t,'优化任务列表');assert(c.definition.nodes.some(n=>n.id==='design'));assert(!c.definition.nodes.some(n=>n.id==='test-plan'));
 assert.equal(c.definition.nodes.filter(n=>n.kind==='decision').length,0);
 const r=start(t,'优化任务列表');
 assert.equal(r.configuration.members.find(x=>x.id===m.id).workflow.research,'always');
});
test('template update preserves memory and identity and old accepted configuration, new launch takes new explicit revision',()=>{
 let t=make(),m=t.members.find(m=>m.id===t.managerId),d=defs.find(x=>x.id===m.definitionId);
 m={...m,memory:'项目私有经验',memoryHistory:[{text:'项目私有经验'}]};
 t={...t,members:t.members.map(x=>x.id===m.id?m:x)};
 const old=start(t);
 const latest={...d,revision:3,updatedAt:'2026-12-04T10:12:33+08:00',sop:d.sop+'\n新规范'};
 assert.equal(versionGap(m,latest),2);assert.match(versionLabel(3,latest.updatedAt),/v3 · 2026-12-04 10:12:33/);
 const n=upgradeBot(m,latest);assert.equal(n.id,m.id);assert.equal(n.memory,m.memory);assert.deepEqual(n.memoryHistory,m.memoryHistory);
 assert.equal(n.definitionRevision,3);assert.equal(n.instanceRevision,2);assert.equal(n.instanceHistory[0].sourceRevision,1);
 assert.equal(upgradeBot(n,latest),n);assert(sameBot(d,{...d,updatedAt:'ignored',revision:5}));
 const nextTeam=refreshTeamPolicy({...t,revision:2,members:t.members.map(x=>x.id===n.id?n:x)});
 const fresh=start(nextTeam,'跨模块重构任务看板','b');
 assert.equal(old.configuration.members.find(x=>x.id===m.id).definitionRevision,1);assert.equal(fresh.configuration.members.find(x=>x.id===m.id).definitionRevision,3);
 assert.equal(reviseBotInstance({...n,sop:'local'},n).definitionRevision,3);
});
test('strict distinct Bot review returns feedback to producer, rechecks current revision, and completes without final human gate',()=>{
 const t=make();let r=start(t);
 r=pass(r,findNode(r,'scope'));r=pass(r,findNode(r,'design'));
 const review=findNode(r,'dual-review-design'),producer=findNode(r,'design');
 assert.notEqual(currentAttempt(review).memberId,currentAttempt(producer).memberId);
 r=applyTeamAutomation(recordOutcome(r,review.id,currentAttempt(review).id,'fail'),profiles);
 assert.equal(findNode(r,'design').state,'running');assert.equal(findNode(r,'design').attempts[0].stale,true);
 r=pass(r,findNode(r,'design'));r=pass(r,findNode(r,'dual-review-design'));
 assert.equal(findNode(r,'dual-check-design').state,'passed');
 for(let i=0;i<32&&activeWorkers(r).length;i++)r=pass(r,activeWorkers(r)[0]);
 assert.match(runStatus(r),/^已完成/);assert.equal(workStatus(r),'已交付');assert.equal(needsAttention(r),false);
 assert.equal(groupNode(r).state,'passed');
});
test('manager clarification messages and actual work event projection preserve work identity',()=>{
 const r=start(make());
 const e={kind:'clarification',who:'user',text:'确认 R2',at:123};
 const m=groupEventMessages(r,e)[0];assert.equal(m.type,'user');assert.equal(m.workId,r.taskId);assert.equal(m.managerSession,false);
 const q=groupEventMessages(r,{...e,who:'manager',text:'澄清需求'})[0];assert(q.managerSession);
});
