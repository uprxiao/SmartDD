import test from 'node:test';
import assert from 'node:assert/strict';
import {inventories,defaultTeam,baseRoles,modelBinding,resolveConfig,bindAll,validateWorkflow,setDefault,updateMember,validatePlan,resourcePlan,compareReviewPair} from '../src/m17-config.mjs';
import {templates,blankNode} from '../src/m17-fixtures.mjs';
import {newRun,demoRuns,planCheck,patchPlan,confirmPlan} from '../src/m17-model.mjs';

const full=inventories.full.profiles,single=inventories.single.profiles,none=inventories.none.profiles,t=templates[0];
test('official definition is role based and freezes layered Skills and actual resources',()=>{
  const result=resolveConfig(t,defaultTeam(),full);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.reviewChecks[0].state,'proven_different');
  assert.equal(result.configuration.nodeBindings.research.resources.strategy,'serial');
  assert.equal(result.configuration.nodeBindings['design-review'].resources.strategy,'read-parallel');
  assert.equal(result.configuration.nodeBindings.build.resources.strategy,'worktree');
  assert.ok(result.warnings.some(x=>x.includes('技术调研')));
  assert.ok(result.configuration.nodeBindings.build.skills.selected.includes('project-rules'));
  assert.equal(result.configuration.nodeBindings.build.skills.primary,'implement');
  assert.deepEqual(result.configuration.nodeBindings.build.skills.companions,['tdd']);
  assert.ok(!result.configuration.nodeBindings.build.skills.selected.includes('implement-spec'));
  assert.deepEqual(result.configuration.nodeBindings.clarify.skills.companions,['domain-modeling']);
  assert.equal(t.nodes.some(n=>n.profileId||n.modelId),false);
});
test('one role has multiple candidates, unique default, and a member can serve many roles; priority is explicit node then role then default',()=>{
  let team=defaultTeam();
  assert.equal(team.members.filter(m=>m.roleIds.includes('developer')).length,3);
  let result=resolveConfig(t,team,full);
  assert.equal(result.configuration.nodeBindings.build.binding.memberId,'member-developer');
  team=setDefault(team,'developer','member-developer-glm');
  result=resolveConfig(t,team,full);
  assert.equal(result.configuration.nodeBindings.build.binding.memberId,'member-developer-glm');
  result=resolveConfig(t,team,full,{roles:{developer:'member-developer-codex'},nodes:{build:'member-developer'}});
  assert.equal(result.configuration.roleBindings.developer.memberId,'member-developer-codex');
  assert.equal(result.configuration.nodeBindings.build.binding.memberId,'member-developer');
  const multi={...team.members.find(m=>m.id==='member-developer-codex'),roleIds:['developer','architect']};
  team=updateMember(team,multi);
  assert.ok(team.members.find(m=>m.id===multi.id).roleIds.includes('architect'));
  const r=resolveConfig(t,team,full,{nodes:{build:'does-not-exist'}});
  assert.ok(r.errors.some(x=>x.includes('指定成员')));
});
test('missing default can be repaired by an explicit node selection, without implicit fallback',()=>{
  const team=setDefault(defaultTeam(),'developer','');
  assert.ok(resolveConfig(t,team,full).errors.some(x=>x.includes('未绑定角色')));
  const result=resolveConfig(t,team,full,{nodes:{build:'member-developer-glm'}});
  assert.deepEqual(result.errors,[]);
  assert.equal(result.configuration.nodeBindings.build.binding.memberId,'member-developer-glm');
});
test('default independent favors different identities; strict definition cannot be downgraded at startup',()=>{
  const team=bindAll(defaultTeam(),single[0]);
  const strict=structuredClone(t);
  strict.nodes.find(n=>n.kind==='quality').gate.policy='different-models';
  assert.ok(resolveConfig(strict,team,single).errors.some(x=>x.includes('严格跨模型')));
  assert.equal(t.nodes.find(n=>n.kind==='quality').gate.policy,'independent-sessions');
  const result=resolveConfig(t,team,single);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.reviewChecks[0].state,'proven_same');
  assert.ok(resolveConfig(strict,defaultTeam(),inventories.unknown.profiles).errors.some(x=>x.includes('无法确认')));
  assert.ok(resolveConfig(t,defaultTeam(),none).errors.length>0);
  assert.equal(modelBinding({...team.members[0],modelId:'missing'},full),null);
});
test('same-model independent reviews require ordered actual fixture levels; fixed known grade vs unknown distinct',()=>{
  const team=bindAll(defaultTeam(),single[0]);
  function edit(id,effort,from=team){return updateMember(from,{...from.members.find(m=>m.id===id),effort})}
  const high=edit('member-developer','max');
  assert.ok(resolveConfig(t,high,single).errors.some(x=>x.includes('推理等级低于研发')));
  let max=edit('member-spec','max',high);max=edit('member-standard','max',max);
  assert.deepEqual(resolveConfig(t,max,single).errors,[]);
  const one=inventories.singleTier.profiles;
  assert.deepEqual(resolveConfig(t,bindAll(defaultTeam(),one[0]),one).errors,[]);
  const unknown=inventories.unknownTier.profiles;
  assert.ok(resolveConfig(t,bindAll(defaultTeam(),unknown[0]),unknown).errors.some(x=>x.includes('推理等级无法核实')));
  const c={identity:'c',effort:'high',efforts:['low','high']};
  assert.equal(compareReviewPair({identity:'other',effort:'unrelated',efforts:['unrelated']},c).error,null);
  assert.equal(compareReviewPair({...c,effort:'low'},c).state,'effort-low');
  assert.equal(compareReviewPair({...c,efforts:['high','low']},c).state,'effort-unknown');
});
test('second preflight checks actual proposed Ticket members against reviewer levels, not only the group default',()=>{
  const team0=bindAll(defaultTeam(),single[0]);
  const team=updateMember(team0,{...team0.members.find(m=>m.id==='member-developer-glm'),effort:'max'});
  const demo=demoRuns().find(r=>r.id==='demo-01');
  const frozen=resolveConfig(t,team,single).configuration;
  const run={...demo,definition:structuredClone(t),configuration:frozen};
  const rewritten=patchPlan(run,run.plan.tickets.map(t=>({...t,memberId:t.id==='T2'?'member-developer-glm':'member-developer'})));
  assert.ok(planCheck(rewritten,single).errors.some(x=>x.includes('推理等级低于研发')));
  assert.equal(confirmPlan(rewritten,rewritten.plan.revision,true,single),rewritten);
});
test('two review slots resolving to same member are blocked even when same-model sessions allowed',()=>{
  let team=defaultTeam();
  const shared={...team.members.find(m=>m.id==='member-spec'),roleIds:['spec','standard']};
  team=setDefault(updateMember(team,shared),'standard',shared.id);
  const allowed=structuredClone(t);
  allowed.nodes.find(n=>n.kind==='quality').gate.policy='independent-sessions';
  assert.ok(resolveConfig(allowed,team,full).errors.some(x=>x.includes('评审槽位成员')));
  assert.deepEqual(resolveConfig(allowed,team,full,{nodes:{standards:'member-standard'}}).errors,[]);
});
test('strict read and missing Skills block; advisory read does not imply strong read or extra permission',()=>{
  const bad=structuredClone(t);
  bad.nodes.find(n=>n.id==='research').strictRead=true;
  assert.ok(resolveConfig(bad,defaultTeam(),full).errors.some(x=>x.includes('强制只读')));
  const skills=structuredClone(t);
  skills.nodes.find(n=>n.id==='build').skills='unavailable';
  assert.ok(resolveConfig(skills,defaultTeam(),full).errors.some(x=>x.includes('缺少合成 Skill')));
  const advisory=resourcePlan(t.nodes.find(n=>n.id==='research'),{trustedRead:false});
  assert.equal(advisory.strategy,'serial');assert.equal(advisory.warning,true);
});
test('declared roots and ends, invalid refs, cycle and explicit rewire; no implicit root after deletion',()=>{
  const a=blankNode('a',{name:'A'}),b=blankNode('b',{name:'B',deps:['a']});
  const good={name:'x',nodes:[a,b],starts:['a'],ends:['b']};
  assert.deepEqual(validateWorkflow(good,baseRoles),[]);
  for(const nodes of [
    [{...a,deps:['a']},b],
    [{...a,deps:['b']},b],
    [a,{...b,deps:['missing']}],
    [b],
    [a,{...b,deps:[]}],
  ])assert.ok(validateWorkflow({...good,nodes},baseRoles).length);
  const c=blankNode('c',{name:'C'});
  assert.deepEqual(validateWorkflow({...good,nodes:[a,c,{...b,deps:['a','c']}],starts:['a','c']},baseRoles),[]);
});
test('custom team, role, local workflow and immutable run configuration',()=>{
  const role={id:'docs',name:'文档编写',skills:'docs'},catalog=[...baseRoles,role];
  const workflow={id:'custom',name:'文档整理',rev:'v1',starts:['a'],ends:['b'],nodes:[
    blankNode('a',{name:'梳理',instructions:'整理目录',acceptance:'返回清单'}),
    blankNode('b',{name:'编写',roleId:'docs',deps:['a'],skills:'technical-writing'})]};
  let team=defaultTeam();
  assert.ok(resolveConfig(workflow,team,full,{},catalog).errors.some(x=>x.includes('文档编写')));
  team=updateMember(team,{id:'member-docs',name:'文档专家',roleIds:['docs'],profileId:'claude-demo',modelId:'opus-demo-v1',skills:'technical-writing'});
  const config=resolveConfig(workflow,team,full,{},catalog);
  assert.deepEqual(config.errors,[]);
  const run=newRun(workflow,'文档','项目',config.configuration);
  assert.equal(run.nodes[0].acceptance,'返回清单');
  team.members.find(m=>m.id==='member-docs').name='changed';
  assert.equal(run.configuration.nodeBindings.b.binding.name,'文档专家');
  workflow.nodes[0].name='new';
  assert.equal(run.definition.nodes[0].name,'梳理');
});
test('second preflight rejects absent members, incomplete/cyclic plan and excessive size; explicit ticket binding has priority',()=>{
  const r=demoRuns().find(r=>r.id==='demo-01');
  const invalid=patchPlan(r,r.plan.tickets.map(t=>t.id==='T1'?{...t,memberId:'missing',instructions:''}:t));
  assert.ok(planCheck(invalid).errors.some(x=>x.includes('指定成员')));
  assert.ok(planCheck(invalid).errors.some(x=>x.includes('交付要求')));
  assert.equal(confirmPlan(invalid,invalid.plan.revision,true),invalid);
  assert.ok(validatePlan({tickets:[]},r.nodes.find(n=>n.kind==='group'),r.configuration,r.limits.maxTickets).errors.length);
  const ok=planCheck(r);
  assert.deepEqual(ok.errors,[]);
  assert.notEqual(ok.resolved[0].binding.memberId,ok.resolved[1].binding.memberId);
  assert.ok(planCheck(r,inventories.single.profiles).errors.some(x=>x.includes('Profile / 模型能力已变化')));
  assert.equal(confirmPlan(r,r.plan.revision,true,inventories.single.profiles),r);
  assert.equal(r.tickets.length,0);
});

test('strict review can be a single independent reviewer versus an actual producer, not a fixed two-reviewer requirement',()=>{
  const strict=structuredClone(t);
  strict.nodes=strict.nodes.filter(n=>n.id!=='standards').map(n=>({...n,deps:n.deps.filter(id=>id!=='standards')}));
  const q=strict.nodes.find(n=>n.kind==='quality');
  q.deps=q.deps.filter(id=>id!=='standards');q.gate.reviewIds=['spec-review'];q.gate.policy='different-models';
  assert.deepEqual(resolveConfig(strict,defaultTeam(),full).errors,[]);
  const same=bindAll(defaultTeam(),single[0]);
  assert.ok(resolveConfig(strict,same,single).errors.some(x=>x.includes('严格跨模型')));
});

test('node optional Skill requires declared membership and explicit reason; no whole-package preload',()=>{
  let r=resolveConfig(t,defaultTeam(),full);
  assert.equal(r.configuration.nodeBindings.design.skills.selected.includes('prototype'),false);
  assert.deepEqual(r.configuration.nodeBindings.design.skills.node,['architect','principle-boundary-discipline']);
  r=resolveConfig(t,defaultTeam(),full,{skillOptions:{design:[{skill:'prototype',reason:'UI behavior needs evaluation'}]}});
  assert.deepEqual(r.errors,[]);
  assert.deepEqual(r.configuration.nodeBindings.design.skills.selectedOptional,[{skill:'prototype',reason:'UI behavior needs evaluation'}]);
  assert.equal(r.configuration.nodeBindings.research.skills.selected.includes('prototype'),false);
  for(const choice of [{skill:'prototype',reason:''},{skill:'tdd',reason:'wrong stage'}]){
    assert.ok(resolveConfig(t,defaultTeam(),full,{skillOptions:{design:[choice]}}).errors.some(e=>e.includes('条件 Skill')));
  }
  const broken=structuredClone(t);broken.nodes.find(n=>n.id==='build').skills='implement · unavailable-required';
  assert.ok(resolveConfig(broken,defaultTeam(),full).errors.some(e=>e.includes('unavailable-required')));
});

test('project verification lifecycle selects exactly the conditional preparation method and blocks absent authorization',()=>{
  for(const [state,skill] of [['missing','create-verification-skill'],['stale','maintain-verification-skill']]){
    const r=resolveConfig(t,defaultTeam(),full,{projectVerification:state});
    assert.deepEqual(r.errors,[]);
    assert.equal(r.configuration.nodeBindings['test-plan'].skills.selectedOptional[0].skill,skill);
    assert.equal(r.configuration.nodeBindings['test-plan'].skills.selectedOptional[0].automatic,true);
  }
  assert.ok(resolveConfig(t,defaultTeam(),full,{projectVerification:'unapproved'}).errors.some(e=>e.includes('没有准备授权')));
});
