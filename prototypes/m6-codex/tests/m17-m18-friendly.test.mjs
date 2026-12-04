import test from 'node:test';
import assert from 'node:assert/strict';
import {templates,defaultTeam,baseRoles,inventories} from '../src/m17-fixtures.mjs';
import {prepareLaunch,resolveLaunch,launchKey,launchSignature,visibleLaunch,teamExecutionSnapshot} from '../src/m17-launch.mjs';
import {resolveConfig,validateWorkflow} from '../src/m17-config.mjs';
import {advance,newRun,activeWorkers,recordOutcome,currentAttempt,confirmDecision,dispatchedCount,runFacts,runStatus} from '../src/m17-model.mjs';
import {defaultBot,routeBotGoal,saveBot,templateDraft} from '../src/m18-model.mjs';
const profiles=inventories.full.profiles,team=defaultTeam(),definition=templates[0],input={definition,goal:'普通功能',project:'演示',origin:null,overrides:{}};
const make=(id='a')=>({key:launchKey('manual',id),requestId:id,prepareId:'prep-'+id,source:'manual',input,teamId:team.id,signature:launchSignature(input,team,profiles,baseRoles)});
const settle=(ledger,id,action,extra={})=>resolveLaunch(ledger,make(id).key,{action,now:10,...extra});
test('prepare has no Run, replay is idempotent, withdrawal terminal, original key never reusable',()=>{
  const a=prepareLaunch([],make(),0,100);assert.equal(a.record.runId,null);assert.equal(a.record.status,'prepared');
  const b=prepareLaunch(a.records,make(),1,100);assert.equal(b.records.length,1);assert.equal(b.record.prepareId,'prep-a');
  assert.equal(prepareLaunch(b.records,{...make(),signature:'modified'},2).conflict,true);
  const c=settle(b.records,'a','withdraw');assert.equal(c.record.status,'rejected');assert.equal(c.record.reason,'已撤回');
  const d=settle(c.records,'a','accept',{signature:make().signature,runId:'incorrect'});assert.equal(d.record.runId,null);
  assert.equal(prepareLaunch(d.records,make(),15).record.status,'rejected');
  assert.equal(prepareLaunch(d.records,make('b'),15).records.length,2);
});
test('accepted original returns same Run, withdraw cannot stop it, unknown projection preserves original',()=>{
  const a=prepareLaunch([],make(),0,100);
  const b=settle(a.records,'a','accept',{signature:make().signature,runId:'run1'});
  assert.equal(b.record.status,'accepted');assert.equal(visibleLaunch(b.record,[b.record.key]).status,'unknown');
  assert.equal(visibleLaunch(b.record,[b.record.key]).runId,null);
  const c=settle(b.records,'a','withdraw');assert.equal(c.record.runId,'run1');
  assert.equal(settle(c.records,'a','accept',{signature:make().signature,runId:'run2'}).record.runId,'run1');
  assert.equal(settle(c.records,'a','query').record.status,'accepted');
});
test('expiry applies before acceptance and query, rejects old key; changed selected Team member blocks even unused',()=>{
  const a=prepareLaunch([],make(),0,100);
  const expiry=settle(a.records,'a','accept',{now:101,signature:make().signature,runId:'run1'});
  assert.equal(expiry.record.reason,'已过期');assert.equal(expiry.record.runId,null);
  assert.equal(settle(a.records,'a','query',{now:101}).record.reason,'已过期');
  const changed=structuredClone(team);changed.members.find(m=>m.id==='member-developer-glm').skills='docs';
  const signature=launchSignature(input,changed,profiles,baseRoles);
  const drift=settle(a.records,'a','accept',{signature,runId:'run1'});assert.equal(drift.record.status,'rejected');
  const renamed=structuredClone(team);renamed.name='改名';renamed.members[0].name='改名成员';
  assert.equal(launchSignature(input,renamed,profiles,baseRoles),make().signature);
});
test('workflow dispatch count limit blocks later workers; limits freeze independently of edited workflow',()=>{
  const w={...structuredClone(definition),limits:{maxWorkers:2,maxDispatches:1,maxRetries:1,maxRework:1,maxTickets:4}};
  const c=resolveConfig(w,team,profiles,{},baseRoles);assert.deepEqual(c.errors,[]);
  let run=advance(newRun(w,'普通目标','demo',c.configuration,{id:'budget'}));
  assert.equal(dispatchedCount(run),1);assert.equal(runFacts(run).usage,'未知');
  const n=activeWorkers(run)[0];run=recordOutcome(run,n.id,currentAttempt(n).id,'pass');
  // next human decision may proceed, but the remaining workers cannot be dispatched.
  run=confirmDecision(run,'align',true);assert.equal(dispatchedCount(run),1);assert.equal(activeWorkers(run).length,0);assert.equal(runStatus(run),'派发上限 · 待处理');
  w.limits.maxDispatches=99;assert.equal(run.limits.maxDispatches,1);
  assert.ok(validateWorkflow({...w,limits:{maxWorkers:0}},baseRoles).some(e=>e.includes('最大并发')));
});
test('Bot synthetic routing supports user choice, clarification and does not establish a run; memory belongs to revision',()=>{
  const bot=defaultBot(),context={histories:{feature:[definition]},library:[definition],teams:[team],profiles};
  assert.equal(routeBotGoal(bot,'为什么需要规格？','auto','',context).mode,'ordinary');
  assert.equal(routeBotGoal(bot,'请按完整需求研发完成普通功能','auto','',context).workflowId,'feature');
  assert.equal(routeBotGoal(bot,'这个怎么办','auto','',context).clarify,true);assert.equal(routeBotGoal(bot,'帮我核对宽度','auto','',context).clarify,true);
  assert.equal(routeBotGoal(bot,'普通事情','dynamic','',context).mode,'dynamic');
  const memory={id:'m1',type:'preference',source:'用户录入',content:'报告分开事实和建议',updatedAt:'2026-12-03'};
  const saved=saveBot({...bot,memoryRecords:[memory]},bot,context).bot;assert.equal(saved.memoryRecords[0].id,'m1');
  assert.equal(bot.memoryRecords.length,0);assert.equal(templateDraft('new').memoryRecords.length,0);
});
