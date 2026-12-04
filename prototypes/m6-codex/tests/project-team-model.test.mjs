import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFixtures,botDefinitions,teamTemplates,instantiateTeam,instantiateMember,templateFromTeam,adaptiveDefinition,launchCandidate,prepareCandidate,acceptCandidate,applyTeamAutomation,profiles,roleCatalog} from '../src/project-team-model.mjs';
import {templates} from '../src/m17-fixtures.mjs';
import {extensionExamples} from '../src/m17-extension-fixtures.mjs';
import {activeWorkers,recordOutcome,currentAttempt,runStatus,confirmDecision,groupNode,confirmPlan,planCheck,findNode,rework} from '../src/m17-model.mjs';
const project=projectFixtures[0], defs=botDefinitions(), tt=teamTemplates()[0];
const team=()=>instantiateTeam(project,tt,defs,'team-x');
function candidate(t,goal='优化普通功能',mode='adaptive',workflow=templates[0],complexity){return launchCandidate({team:t,project,goal,mode,workflow,complexity})}
function launch(t,goal='优化普通功能',mode='adaptive',workflow=templates[0]){const c=candidate(t,goal,mode,workflow);assert.deepEqual(c.errors,[]);const p=prepareCandidate([],c,t,project,'request-1',10);const a=acceptCandidate(p.records,p.record,c,{runId:'run-1',now:11,ack:true,project,team:t,source:'group',mode,taskId:'task-1'});assert.ok(a.run);return {...a,c}}
function pass(r,n=activeWorkers(r)[0]){return recordOutcome(r,n.id,currentAttempt(n).id,'pass')}
function drain(r,finish=()=>false){for(let i=0;i<100;i++){if(finish(r)||runStatus(r).startsWith('已完成'))return r;const d=r.nodes.find(n=>n.kind==='decision'&&n.state==='waiting');if(d){r=confirmDecision(r,d.id,true);continue}if(activeWorkers(r).length){r=applyTeamAutomation(pass(r));continue}if(groupNode(r)?.state==='waiting'){const c=planCheck(r,profiles);assert.deepEqual(c.errors,[]);r=confirmPlan(r,r.plan.revision,true,profiles);continue}throw Error(runStatus(r))}throw Error('not converged')}
test('project Bot instances and memory isolated; copy exact config, not memory or original instance ids',()=>{
 const a=team(),d=a.members.find(m=>m.roleIds.includes('developer'));d.name='特定研发';d.memory='私有';d.memoryHistory=[{text:'私有'}];d.soul='本组职责';a.memory='私有团队';
 const duplicate=instantiateMember(a.id,defs.find(x=>x.id===d.definitionId),{name:'另一位',roleIds:['developer']},'-second');a.members.push(duplicate);a.defaults.developer=duplicate.id;a.gates.push({memberId:duplicate.id,enabled:true,artifactType:'实现成果'});
 const b=instantiateTeam(projectFixtures[1],templateFromTeam(a,'copy'),defs,'team-y');
 assert.equal(b.members.length,a.members.length);assert.equal(b.memory,'');assert.ok(b.members.every(m=>m.memory===''&&!a.members.some(o=>o.id===m.id)));
 assert.equal(b.members.find(m=>m.name==='特定研发').soul,'本组职责');
 assert.equal(b.members.find(m=>m.id===b.defaults.developer).name,'另一位');
 assert.equal(b.members.find(m=>m.id===b.gates.at(-1).memberId).name,'另一位');
 assert.equal(b.home,'/workspace/AIS/.will/teams/team-y');
});
test('dynamic light path omits complex stages and retains independent review/test/gate',()=>{
 const c=candidate(team());assert.deepEqual(c.errors,[]);assert.equal(c.definition.adaptive.complexity,'simple');assert.ok(!c.definition.nodes.some(n=>n.id==='design'||n.kind==='group'));assert.ok(c.definition.nodes.some(n=>n.kind==='quality'));assert.ok(c.definition.nodes.some(n=>n.kind==='review'));assert.ok(c.definition.nodes.some(n=>n.evidenceKind==='test'));
 assert.ok(runStatus(drain(launch(team()).run)).startsWith('已完成'));
});
test('explicit non-modifying work may use only manager, ordinary modification cannot select solo',()=>{
 const t=team(),goal='总结项目文档，不修改',c=candidate(t,goal);assert.equal(c.definition.adaptive.complexity,'solo');assert.ok(c.definition.nodes.every(n=>n.roleId==='lead'));assert.equal(c.definition.nodes.length,2);
 assert.match(candidate(t,'修改功能','adaptive',null,'solo').errors.join(),/不允许|仅明确/);assert.ok(runStatus(drain(launch(t,goal).run)).startsWith('已完成'));
});
test('complex dynamic auto-confirm obeys frozen policy and only clean recheck',()=>{
 const t=team();t.policy.confirmPlan=false;const r=drain(launch(t,'跨模块重构').run,r=>r.plan?.state==='confirmed');
 assert.equal(r.plan.confirmedBy,'frozen-team-policy');assert.equal(r.tickets.length,3);assert.equal(r.tickets.filter(n=>n.state==='running').length,2);assert.equal(r.tickets.find(n=>n.ticketId==='T3').state,'pending');assert.ok(runStatus(drain(r)).startsWith('已完成'));
});
test('fixed workflow cannot be auto-confirmed by dynamic preferences; keeps whole fixed graph',()=>{
 const t=team();t.policy.confirmPlan=false;const r=drain(launch(t,'优化一个按钮','fixed').run,r=>groupNode(r)?.state==='waiting');assert.equal(r.nodes.length,templates[0].nodes.length);assert.equal(applyTeamAutomation(r).plan.state,'draft');assert.equal(confirmPlan(r,r.plan.revision,true,profiles,{automatic:true}).plan.state,'draft');
});
test('human artifact gate feedback reworks original producer and expires its receipt; disabled only future',()=>{
 const t=team();let r=pass(launch(t).run);const gate=findNode(r,'human-scope');assert.equal(gate.state,'waiting');assert.equal(findNode(r,'work').state,'pending');
 assert.equal(findNode(r,'scope').state,'passed');r=confirmDecision(r,gate.id,false);r=rework(r,gate.id,'scope');assert.equal(findNode(r,'scope').state,'running');assert.equal(findNode(r,'scope').attempts[0].stale,true);
 t.gates[0].enabled=false;assert.ok(!candidate(t).definition.nodes.some(n=>n.id==='human-scope'));assert.ok(r.definition.nodes.some(n=>n.id==='human-scope'));assert.ok(candidate(t).definition.nodes.some(n=>n.kind==='quality'));
});
test('explicit failed independent review triggers bounded rework; unknown never retries',()=>{
 const a=launch(team());let r=drain(a.run,r=>findNode(r,'review').state==='running');const review=findNode(r,'review');r=applyTeamAutomation(recordOutcome(r,review.id,currentAttempt(review).id,'fail'));assert.equal(findNode(r,'work').reworks,1);assert.ok(findNode(r,'review').attempts[0].stale);assert.ok(!runStatus(r).startsWith('已完成'));
 const w=activeWorkers(r)[0];r=applyTeamAutomation(recordOutcome(r,w.id,currentAttempt(w).id,'unknown'));assert.equal(findNode(r,w.id).state,'unknown');assert.equal(findNode(r,w.id).attempts.at(-1).status,'unknown');
});
test('idempotent acceptance and drift of selected team settings cause rejected receipt; no second run',()=>{
 const t=team(),c=candidate(t),p=prepareCandidate([],c,t,project,'req',1),options={runId:'r',now:2,ack:true,project,team:t,source:'task',mode:'adaptive',taskId:'t'};
 const ok=acceptCandidate(p.records,p.record,c,options);assert.equal(ok.run.taskId,'t');assert.equal(acceptCandidate(ok.records,ok.record,c,options).run,null);
 t.revision++;const drift=acceptCandidate(p.records,p.record,candidate(t),options);assert.equal(drift.record.status,'rejected');assert.equal(drift.run,null);
});
test('generic non-research team reuses same runtime; model/role requirements block instead of fallback',()=>{
 const t=instantiateTeam(project,teamTemplates()[1],defs,'docs');const c=candidate(t,'整理项目手册','adaptive');assert.ok(!c.errors.length);assert.ok(c.definition.nodes.some(n=>n.roleId==='doc-author'));assert.ok(runStatus(drain(launch(t,'整理项目手册').run)).startsWith('已完成'));
 const absent=launchCandidate({team:team(),project,mode:'fixed',goal:'整理文档',workflow:extensionExamples().workflows[1]});assert.match(absent.errors.join(),/文档/);
});
test('disabled team does not accept new work, existing run is frozen',()=>{
 const t=team();const r=launch(t).run;t.active=false;assert.match(candidate(t).errors.join(),/暂停/);assert.ok(runStatus(drain(r)).startsWith('已完成'));
});
test('opt-in explicit small presentation change can be done by one developer with current self-test evidence, no false independent review',()=>{
 const t=team(),goal='调整按钮文字为保存';assert.equal(candidate(t,goal).definition.adaptive.complexity,'simple');
 t.policy.allowSoloChange=true;const c=candidate(t,goal);assert.equal(c.definition.adaptive.complexity,'solo-change');assert.ok(c.definition.nodes.filter(n=>n.roleId).every(n=>n.roleId==='developer'));assert.ok(c.definition.nodes.some(n=>n.kind==='quality'&&n.gate.testIds.length&&!n.gate.reviewIds.length));assert.ok(!c.definition.nodes.some(n=>n.kind==='review'));
 assert.match(candidate(t,'修改登录权限的按钮文字','adaptive',null,'solo-change').errors.join(),/低风险/);
 assert.equal(candidate(t,'跨模块重构按钮标题').definition.adaptive.complexity,'complex');
 assert.ok(runStatus(drain(launch(t,goal).run)).startsWith('已完成'));
});
