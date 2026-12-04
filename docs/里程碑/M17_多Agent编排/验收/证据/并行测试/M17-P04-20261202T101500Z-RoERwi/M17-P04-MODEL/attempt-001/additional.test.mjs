import test from 'node:test';
import assert from 'node:assert/strict';
import {templates,blankNode} from './src/m17-fixtures.mjs';
import {defaultTeam,inventories,resolveConfig} from './src/m17-config.mjs';
import {newRun,advance,findNode,currentAttempt,recordOutcome,reconcileUnknown,demoRuns,confirmPlan,planCheck,patchPlan,activeWorkers,retry,runStatus,inspectGate} from './src/m17-model.mjs';
const full=inventories.full.profiles;
const pass=(run,id,outcome='pass')=>recordOutcome(run,id,currentAttempt(findNode(run,id))?.id,outcome);
const template=(workspace='shared')=>({id:'ordinary',name:'普通功能需求',rev:'test',starts:['a','b'],ends:['a','b'],nodes:[blankNode('a',{name:'整理列表配置',workspace}),blankNode('b',{name:'补充报表说明',workspace})]});
test('supplement: unknown shared writer remains responsible for resource until same receipt verified',()=>{
  const t=template('shared'),cfg=resolveConfig(t,defaultTeam(),full);
  assert.deepEqual(cfg.errors,[]);
  let run=advance(newRun(t,'goal','demo',cfg.configuration));
  assert.equal(findNode(run,'a').state,'running');
  assert.equal(findNode(run,'b').state,'queued');
  run=pass(run,'a','unknown');
  assert.equal(findNode(run,'a').state,'unknown');
  assert.equal(findNode(run,'b').state,'queued','unknown A must not release same shared serial write slot');
  const id=currentAttempt(findNode(run,'a')).id;
  run=reconcileUnknown(run,'a',id,'pass');
  assert.equal(findNode(run,'a').attempts.length,1);
  assert.equal(findNode(run,'b').state,'running');
});
test('supplement: unknown outcome does not prematurely release full worker budget',()=>{
  const t=template('worktree'),cfg=resolveConfig(t,defaultTeam(),full);
  let run=advance(newRun(t,'goal','demo',cfg.configuration,{limits:{maxWorkers:1}}));
  assert.equal(findNode(run,'b').state,'queued');
  run=pass(run,'a','unknown');
  assert.equal(findNode(run,'b').state,'queued','unknown A must not silently release its worker slot');
});
test('supplement: old attempt result is rejected even when new attempt for same node is active',()=>{
  let run=demoRuns().find(r=>r.id==='demo-02');
  const id=run.tickets.find(n=>n.ticketId==='T1').id;
  const old=currentAttempt(findNode(run,id)).id;
  run=pass(run,id,'temporary');run=retry(run,id);
  assert.notEqual(currentAttempt(findNode(run,id)).id,old);
  assert.equal(findNode(run,id).state,'running');
  assert.equal(recordOutcome(run,id,old,'pass'),run);
});
test('supplement: adjusting pending plan with stale revision and explicit bad member both block expansion',()=>{
  const run=demoRuns().find(r=>r.id==='demo-01');
  const before=run.plan.revision;
  const draft=patchPlan(run,run.plan.tickets.map(t=>t.id==='T2'?{...t,memberId:'absent-member'}:t));
  assert.ok(planCheck(draft).errors.length);
  assert.equal(confirmPlan(draft,before,true),draft);
  assert.equal(confirmPlan(draft,draft.plan.revision,true),draft);
  assert.equal(draft.tickets.length,0);
});
test('supplement: explicit node binding is honored before any missing or removed role default when all role slots are bound',()=>{
  const team=defaultTeam();delete team.defaults.developer;
  const assigned=resolveConfig(templates[0],team,full,{nodes:{build:'member-developer-glm'}});
  assert.equal(assigned.configuration.nodeBindings.build.binding.memberId,'member-developer-glm');
  assert.deepEqual(assigned.errors,[],'explicit group binding should satisfy missing default and not silently replace');
});
test('supplement: strict gate rejects same reviewer session even with different declared models',()=>{
  let r=demoRuns().find(r=>r.id==='demo-02');
  for(let i=0;i<50;i++){
    if(findNode(r,'spec-review').state==='passed')break;
    const w=activeWorkers(r)[0];
    if(!w)break;
    r=pass(r,w.id);
  }
  assert.equal(findNode(r,'quality').state,'passed');
  const forged=structuredClone(r);
  findNode(forged,'spec-review').result.sessionId=findNode(forged,'standards').result.sessionId;
  assert.ok(inspectGate(forged,findNode(forged,'quality')).some(x=>x.includes('独立评审会话')));
});
