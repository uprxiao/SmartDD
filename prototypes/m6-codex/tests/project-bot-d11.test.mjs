import test from 'node:test';
import assert from 'node:assert/strict';
import {botLibraryDefinitions,botLibraryTemplates,botFirstDefinitions,botFirstTemplates,botPreviewProfiles,currentBotLimits,projectBotTeam,projectBotUpgrade,refreshTeamPolicy} from '../src/project-bot-model.mjs';
import {projectFixtures,launchCandidate,prepareCandidate,acceptCandidate,applyTeamAutomation,profiles} from '../src/project-team-model.mjs';
import {recordOutcome,activeWorkers,currentAttempt,findNode,runStatus,runNeedsAttention,consecutiveReviewFailures} from '../src/m17-model.mjs';
import {groupEventMessages,workPlanPhases,planPhaseState} from '../src/project-group-model.mjs';
const defs=botLibraryDefinitions(),seed=botLibraryTemplates()[0],p=projectFixtures[0],make=()=>projectBotTeam(p,seed,defs,'team',{demo:true});
const launch=(t,goal='跨模块重构任务看板')=>launchCandidate({team:t,project:p,goal,mode:'adaptive'});
const pass=(r,id)=>applyTeamAutomation(recordOutcome(r,id,currentAttempt(findNode(r,id)).id,'pass'),profiles);
function start(t,goal){const c=launch(t,goal);assert.deepEqual(c.errors,[]);const prep=prepareCandidate([],c,t,p,'req',1);return acceptCandidate(prep.records,prep.record,c,{runId:'run',now:2,ack:true,project:p,team:t,source:'group',mode:'adaptive',taskId:'job'}).run}
test('global Bot templates never store project reviewer ID; instance chooses exact other Bot and upgrade keeps binding',()=>{
 assert(defs.every(d=>!d.review));
 const t=make(),m=t.members.find(m=>m.roleIds.includes('architect')),spec=t.members.find(m=>m.roleIds.includes('spec'));
 assert.equal(m.review.reviewerId,spec.id);
 const d={...defs.find(d=>d.id===m.definitionId),revision:2,updatedAt:'2026-12-04T10:30:00+08:00'};
 const updated=projectBotUpgrade(m,d);assert.equal(updated.review.reviewerId,spec.id);assert.equal(updated.id,m.id);
 // The current preview preserves the old demonstration only. Official
 // project-slot defaults are a confirmed direction, with specific mapping pending.
 const other=projectBotTeam(projectFixtures[1],seed,defs,'other');assert(other.members.every(m=>!m.review));
});
test('specified same model different member accepted; self and missing reviewer blocked; no silent replacement',()=>{
 let t=make(),a=t.members.find(m=>m.roleIds.includes('architect')),b=t.members.find(m=>m.roleIds.includes('spec'));
 // Same-model independence is permitted; the reviewer still needs the existing host access capability.
 t={...t,members:t.members.map(m=>m.id===a.id?{...m,modelId:b.modelId,profileId:b.profileId,effort:b.effort}:m)};
 assert.equal(t.members.find(m=>m.id===a.id).modelId,b.modelId);
 const bind=id=>refreshTeamPolicy({...t,members:t.members.map(m=>m.id===a.id?{...m,review:{enabled:true,reviewerId:id}}:m)});
 let c=launch(bind(b.id));assert.deepEqual(c.errors,[]);assert.equal(c.configuration.nodeBindings['dual-review-design'].binding.memberId,b.id);
 assert(launch(bind(a.id)).errors.some(e=>e.includes('另一位')));
 assert(launch(bind('missing')).errors.some(e=>e.includes('另一位')));
});
test('A/B closed loop: failure returns original producer, stale evidence, B passes current version before A final handoff; no recursive review',()=>{
 const t=make();let r=start(t);
 r=pass(r,'scope');r=pass(r,'design');const rev=findNode(r,'dual-review-design');
 assert.equal(findNode(r,'dual-check-design').state,'pending');assert.equal(findNode(r,'test-plan').state,'pending');
 assert(!findNode(r,'dual-review-dual-review-design'));
 r=applyTeamAutomation(recordOutcome(r,rev.id,currentAttempt(rev).id,'fail'),profiles);
 assert.equal(findNode(r,'design').attempts[0].stale,true);assert.equal(findNode(r,'design').state,'running');
 r=pass(r,'design');r=pass(r,'dual-review-design');
 assert.equal(findNode(r,'dual-check-design').state,'passed');
 assert(r.events.flatMap((e,i)=>groupEventMessages(r,e,i)).some(m=>m.text.includes('正式交付')&&m.memberId===t.defaults.architect));
 for(let i=0;i<60&&activeWorkers(r).length;i++)r=pass(r,activeWorkers(r)[0].id);
 assert.match(runStatus(r),/^已完成/);
});
test('overall phases are fewer than concrete tasks; each named development task has its own assigned review',()=>{
 const t=make(),c=launch(t);const phases=workPlanPhases(c.definition.nodes);
 assert(phases.length<c.definition.nodes.length);
 const dev=phases.find(p=>p.id==='development');assert(dev.nodes.some(n=>n.id==='slice-b'));
 assert.equal(c.configuration.nodeBindings['dual-review-slice-b'].binding.memberId,t.members.find(m=>m.id===t.defaults.spec).id);
 assert.equal(planPhaseState({...dev,nodes:dev.nodes.map(n=>({...n,state:'passed'}))}),'已完成');
});


test('current library exposes only the one official development team and its provisional members; historical fixtures remain separate',()=>{
 const templates=botLibraryTemplates();
 assert.deepEqual(templates.map(t=>t.id),['tt-dev']);
 assert.deepEqual(new Set(defs.map(d=>d.id)),new Set(templates[0].definitionIds));
 assert.equal(defs.length,8);
 for(const id of ['def-member-developer-glm','def-docs-lead','def-doc','def-deploy'])assert(!defs.some(d=>d.id===id));
 assert(botFirstTemplates().some(t=>t.id==='tt-docs'));
 assert(botFirstDefinitions().some(d=>d.id==='def-doc'));
 const activeFlash=defs.find(d=>d.id==='def-member-developer');
 assert.equal(activeFlash.modelId,'deepseek-demo-v1');
 assert(!defs.some(d=>d.modelId.includes('glm')||d.name.includes('GLM')));
 assert(!botPreviewProfiles.flatMap(p=>p.models).some(m=>m.id.includes('glm')));
 assert.equal(botPreviewProfiles.find(p=>p.id==='coding-demo').models[0].label,'DeepSeek-V4.1-Flash（示例）');
 const product=defs.find(d=>d.id==='def-product');
 assert.equal(product.modelId,'opus-demo-v1');
 assert.equal(botPreviewProfiles.find(p=>p.id==='claude-demo').models[0].label,'claude-opus-5-5（示例）');
 assert(!defs.some(d=>d.skills.some(s=>['test-evidence','review-checklist','project-verification'].includes(s))));
 assert.equal(currentBotLimits.maxMemberActive,1);
});

test('a user can still create a separate custom team and Bot without adding official seeds',()=>{
 const lead=defs.find(d=>d.id===seed.managerDef);
 const custom={...lead,id:'local-doc-author',name:'自建审稿员',roleIds:['local-doc-author'],skills:[],workflow:null};
 const customTeam={...seed,id:'local-doc-team',name:'我的自建团队',definitionIds:[lead.id,custom.id],managerDef:lead.id};
 const t=projectBotTeam(projectFixtures[2],customTeam,[...defs,custom],'custom');
 assert.equal(t.members.length,2);
 assert.equal(t.members.find(m=>m.definitionId===custom.id).name,custom.name);
 assert.equal(t.members.find(m=>m.id===t.managerId).definitionId,lead.id);
 assert.deepEqual(botLibraryTemplates().map(x=>x.id),['tt-dev']);
 assert(!botLibraryDefinitions().some(d=>d.id===custom.id));
});

test('D18 active Bot policy fixes three reworks and escalates exactly once after four actual FAIL decisions',()=>{
 const t=make(),lead=t.members.find(m=>m.id===t.managerId);
 // A stale edited workflow cannot alter host-confirmed rework limit.
 const changed=refreshTeamPolicy({...t,members:t.members.map(m=>m.id===lead.id?{...m,workflow:{...m.workflow,maxRework:9}}:m)});
 assert.equal(changed.policy.limits.maxRework,3);
 assert.equal(changed.policy.limits.maxRetries,1);
 let r=start(changed);r=pass(r,'scope');r=pass(r,'design');
 const rid='dual-review-design';
 for(let i=1;i<=4;i++){
  const review=findNode(r,rid);
  assert.equal(review.state,'running');
  r=applyTeamAutomation(recordOutcome(r,rid,currentAttempt(review).id,'fail'),profiles);
  assert.equal(consecutiveReviewFailures(findNode(r,rid)),i);
  if(i<=3){
   assert.equal(findNode(r,'design').reworks,i);
   assert.equal(findNode(r,'design').state,'running');
   assert(!r.events.some(e=>e.kind==='review-exhausted'));
   r=pass(r,'design');
  }
 }
 assert.equal(findNode(r,'design').reworks,3);
 assert.equal(findNode(r,rid).state,'failed');
 // Prior review versions invalidated this gate; stale is the exact correct non-passing state.
 assert.equal(findNode(r,'dual-check-design').state,'stale');
 assert.equal(findNode(r,'dual-check-design').result,null);
 assert.match(runStatus(r),/执行故障.*四轮/);
 assert(runNeedsAttention(r));
 const messages=r.events.flatMap((e,i)=>groupEventMessages(r,e,i));
 assert(messages.some(m=>m.memberId===changed.managerId&&m.text.includes('反馈给你')));
 const other=applyTeamAutomation(r,profiles);
 assert.equal(other.events.filter(e=>e.kind==='review-exhausted').length,1);
 assert.equal(findNode(other,'design').reworks,3);
});


test('D18 the fourth review may still pass and deliver; retain the three failed version receipts',()=>{
 const t=make(),rid='dual-review-design';let r=start(t);
 r=pass(r,'scope');r=pass(r,'design');
 for(let i=1;i<=3;i++){
  const review=findNode(r,rid);
  r=applyTeamAutomation(recordOutcome(r,rid,currentAttempt(review).id,'fail'),profiles);
  assert.equal(consecutiveReviewFailures(findNode(r,rid)),i);
  assert.equal(findNode(r,'design').reworks,i);
  r=pass(r,'design');
 }
 const reviewer=findNode(r,rid),oldReceipts=reviewer.attempts.slice(0,3);
 assert.equal(reviewer.state,'running');assert.equal(reviewer.attempts.length,4);
 assert(oldReceipts.every(a=>a.reviewDecision==='FAIL'&&a.stale));
 assert.equal(new Set(reviewer.attempts.map(a=>a.targetVersion)).size,4);
 r=pass(r,rid);
 assert.equal(consecutiveReviewFailures(findNode(r,rid)),0);
 assert.equal(findNode(r,'dual-check-design').state,'passed');
 assert.equal(findNode(r,rid).attempts.length,4);
 assert(!r.events.some(e=>e.kind==='review-exhausted'));
 for(let i=0;i<60&&activeWorkers(r).length;i++)r=pass(r,activeWorkers(r)[0].id);
 assert.match(runStatus(r),/^已完成/);
});

test('D18 temporary and unknown review attempts are not counted as a failed business review',()=>{
 const t=make(),rid='dual-review-design';
 let r=start(t);r=pass(r,'scope');r=pass(r,'design');
 let n=findNode(r,rid);r=applyTeamAutomation(recordOutcome(r,rid,currentAttempt(n).id,'temporary'),profiles);
 n=findNode(r,rid);assert.equal(n.retries,1);assert.equal(n.state,'running');
 assert.equal(consecutiveReviewFailures(n),0);
 r=applyTeamAutomation(recordOutcome(r,rid,currentAttempt(n).id,'fail'),profiles);
 assert.equal(consecutiveReviewFailures(findNode(r,rid)),1);assert.equal(findNode(r,'design').reworks,1);
 let e=start(t);e=pass(e,'scope');e=pass(e,'design');
 n=findNode(e,rid);e=applyTeamAutomation(recordOutcome(e,rid,currentAttempt(n).id,'temporary'),profiles);
 n=findNode(e,rid);e=applyTeamAutomation(recordOutcome(e,rid,currentAttempt(n).id,'temporary'),profiles);
 assert.equal(findNode(e,rid).state,'failed');assert.equal(findNode(e,rid).attempts.length,2);
 assert.equal(consecutiveReviewFailures(findNode(e,rid)),0);assert.equal(findNode(e,'design').reworks,0);
 assert(runNeedsAttention(e));assert(!e.events.some(x=>x.kind==='review-exhausted'));
 let u=start(t);u=pass(u,'scope');u=pass(u,'design');n=findNode(u,rid);
 u=applyTeamAutomation(recordOutcome(u,rid,currentAttempt(n).id,'unknown'),profiles);
 assert.equal(findNode(u,rid).state,'unknown');assert.equal(consecutiveReviewFailures(findNode(u,rid)),0);
 assert.equal(findNode(u,'design').reworks,0);assert(!u.events.some(e=>e.kind==='review-exhausted'));
});
