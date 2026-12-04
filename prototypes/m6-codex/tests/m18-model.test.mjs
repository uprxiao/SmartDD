import test from 'node:test';
import assert from 'node:assert/strict';
import {baseRoles,defaultTeam,inventories,templates,blankNode} from '../src/m17-fixtures.mjs';
import {extensionExamples} from '../src/m17-extension-fixtures.mjs';
import {resolveConfig,validateWorkflow,validatePlan} from '../src/m17-config.mjs';
import {advance,activeWorkers,confirmDecision,confirmPlan,currentAttempt,findNode,inspectGate,newRun,recordOutcome,runStatus} from '../src/m17-model.mjs';
import {blankBot,botErrors,changeBotState,defaultBot,proposalErrors,proposalFor,runsForBot,saveBot,templateDraft} from '../src/m18-model.mjs';
const e=extensionExamples(),flows=[...templates,...e.workflows],teams=[defaultTeam(),...e.teams],roles=[...baseRoles,...e.roles];
const context={library:flows,histories:Object.fromEntries(flows.map(w=>[w.id,[w]])),teams,catalog:roles,profiles:inventories.full.profiles};
const manager={...defaultBot(),bindings:[...defaultBot().bindings,{workflowId:'sample-review',revisionNumber:1,teamId:'team-development'}]};
const docBot=blankBot('bot-doc',{name:'文档协作',description:'整理文档',revision:1,profileId:'codex-demo',modelId:'gpt-demo-v1',effort:'high',projects:['WillYou 演示项目'],bindings:[
  {workflowId:'sample-review',revisionNumber:1,teamId:'team-development'},
  {workflowId:'sample-docs',revisionNumber:1,teamId:'team-docs-demo'}
]});
const launch=(p,ctx=context)=>{
  assert.deepEqual(proposalErrors(p,[manager,docBot],ctx),[]);
  const w=ctx.histories[p.templateId].find(w=>w.revisionNumber===p.revisionNumber);
  const c=resolveConfig(w,ctx.teams.find(t=>t.id===p.teamId),ctx.profiles,{},ctx.catalog);
  assert.deepEqual(c.errors,[]);
  return advance(newRun(w,p.goal,p.project,c.configuration,{id:'run-'+p.requestId,source:'M18 · '+p.botName,botOrigin:p}));
};
const propose=(bot,w,req='r1',ctx=context)=>proposalFor(bot,w,'WillYou 演示项目','合成目标',req,ctx);
const finish=input=>{
  let r=input;for(let i=0;i<40&&activeWorkers(r).length;i++){const n=activeWorkers(r)[0];r=recordOutcome(r,n.id,currentAttempt(n).id,'pass')}
  return r;
};
test('one Bot uses multiple workflows, two Bots share definition and exact revision, same M17 executor',()=>{
  const a=propose(manager,'sample-review','a'),b=propose(docBot,'sample-review','b'),c=propose(docBot,'sample-docs','c');
  for(const p of [a,b,c])assert.deepEqual(p.errors,[]);
  const runs=[a,b,c].map(p=>finish(launch(p.proposal)));
  assert.ok(runs.every(r=>runStatus(r)==='已完成（合成）'));
  assert.deepEqual(runs.map(r=>r.definition.id),['sample-review','sample-review','sample-docs']);
  assert.deepEqual(runsForBot(runs,manager.id).map(r=>r.id),['run-a']);
  assert.deepEqual(runsForBot(runs,docBot.id).map(r=>r.id),['run-b','run-c']);
  assert.notEqual(runs[0].botOrigin.botId,runs[1].botOrigin.botId);
});
test('draft/template copy needs local profile/project/team; no memory, credentials or prior runs',()=>{
  const d=templateDraft('new');
  assert.equal(d.profileId,'');assert.equal(d.memory,'');assert.deepEqual(d.projects,[]);assert.deepEqual(d.bindings,[]);
  assert.ok(botErrors(d,context).length>0);
  assert.notEqual(d.id,manager.id);
  assert.equal(saveBot({...docBot,name:'',id:'bad'},null,context).bot,null);
});
test('frozen source survives Bot name/state, workflow current revision and team update; old proposal rejected after Bot change',()=>{
  const p=propose(manager,'sample-review').proposal,r=launch(p);
  const edited=saveBot({...manager,name:'新研发经理'},manager,context).bot;
  assert.equal(edited.revision,2);
  assert.ok(proposalErrors(p,[edited,docBot],context).length);
  assert.equal(r.botOrigin.botName,manager.name);assert.equal(r.botOrigin.botRevision,1);
  const w=structuredClone(context.histories['sample-review'][0]);w.revisionNumber=2;w.rev='v2';w.nodes[0].instructions='new';
  const ctx={...context,histories:{...context.histories,'sample-review':[w,...context.histories['sample-review']]}};
  assert.equal(propose(manager,'sample-review','new',ctx).proposal.revisionNumber,1);
  const disabled=changeBotState(manager,'disabled');
  assert.ok(propose(disabled,'sample-review').errors.some(e=>e.includes('不接收')));
  assert.equal(r.botOrigin.botRevision,1);assert.equal(runStatus(finish(r)),'已完成（合成）');
});
test('unbound workflow, project, tampered binding, missing model, stale target and memory permission are rejected',()=>{
  assert.ok(propose(manager,'sample-docs').errors.some(e=>e.includes('未绑定')));
  assert.ok(proposalFor({...docBot,memory:'AIS 已授权'},'sample-review','AIS 测试项目','goal','wrong',context).errors.some(e=>e.includes('项目范围')));
  const p=propose(manager,'sample-review').proposal;
  assert.ok(proposalErrors({...p,teamId:'team-docs-demo'},[manager,docBot],context).length);
  assert.ok(proposalErrors({...p,revisionNumber:99},[manager,docBot],context).length);
  assert.ok(propose(manager,'sample-review','x',{...context,profiles:[]}).errors.some(e=>e.includes('模型')));
  assert.ok(propose(manager,'sample-review','x',{...context,histories:{}}).errors.some(e=>e.includes('修订')));
  assert.ok(botErrors({...docBot,skills:['not-managed']},context).length);
  assert.ok(botErrors({...docBot,bindings:[...docBot.bindings,docBot.bindings[0]]},context).some(e=>e.includes('一个现行绑定')));
});
test('generic task group uses node data not ordered-app defaults, inherits chosen companion skill and rejects unknown kind',()=>{
  const w={id:'custom-group',name:'文档分工',rev:'v1',revisionNumber:1,starts:['g'],ends:['g'],nodes:[blankNode('g',{kind:'group',name:'手册目录',roleId:'doc-author',instructions:'编写手册章节',acceptance:'章节文件',optionalSkills:'why',skills:'technical-writing',outputArtifact:'文档组',ticketArtifact:'章节'})]};
  const c=resolveConfig(w,teams[1],context.profiles,{skillOptions:{g:[{skill:'why',reason:'需要核对历史依据'}]}},roles);
  assert.deepEqual(c.errors,[]);
  let r=advance(newRun(w,'手册','演示',c.configuration,{id:'group-test'}));
  assert.equal(r.plan.tickets.length,1);assert.match(r.plan.tickets[0].name,/手册目录/);
  r=confirmPlan(r,r.plan.revision,true);assert.equal(r.tickets[0].execution.skills.selectedOptional[0].skill,'why');
  assert.ok(validateWorkflow({...w,nodes:[{...w.nodes[0],kind:'unknown'}]},roles).some(e=>e.includes('未知节点类型')));
  assert.throws(()=>newRun({...w,nodes:[{...w.nodes[0],kind:'unknown'}]},'x','y'));
});
test('generic non-integration gate rejects wrong review target version',()=>{
  let r=finish(launch(propose(manager,'sample-review','check').proposal));
  const review=findNode(r,'review');review.result.targetVersion='old';
  assert.ok(inspectGate(r,findNode(r,'check')).some(e=>e.includes('当前输入版本')));
});
