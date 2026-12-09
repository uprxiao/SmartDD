import test from 'node:test';
import assert from 'node:assert/strict';
import {botLibraryDefinitionsB12,botLibraryTemplatesB12,botLibraryDefinitions,botLibraryTemplates,botPreviewProfilesB12,projectBotTeam,refreshTeamPolicy} from '../src/project-bot-model.mjs';
import {launchCandidate,projectFixtures,roleCatalog,prepareCandidate,acceptCandidate,applyTeamAutomation,templateFromTeam,activeMembersElsewhere,withB12Busy,wakeB12Runs} from '../src/project-team-model.mjs';
import {b12Cases,projectB12Gates} from '../src/team-b12-model.mjs';
import {findNode,activeWorkers,currentAttempt,recordOutcome,runStatus,inspectGate,reconcileUnknown,missingOutputOffer,authorizeOriginalOutputSupplement,dispatchedCount,reworkTargets} from '../src/m17-model.mjs';

const definitions=botLibraryDefinitionsB12(),seed=botLibraryTemplatesB12()[0],project=projectFixtures[0];
const fresh=()=>projectBotTeam(project,seed,definitions,'b12-team');
const launch=(team,scenario)=>launchCandidate({team,project,mode:'adaptive',goal:b12Cases[scenario].title,catalog:roleCatalog,inventory:botPreviewProfilesB12});
function begin(team,scenario){
 const c=launch(team,scenario);assert.deepEqual(c.errors,[]);
 const prep=prepareCandidate([],c,team,project,'req',1);
 return acceptCandidate(prep.records,prep.record,c,{runId:'run',now:2,ack:true,project,team,source:'group',mode:'adaptive',taskId:'task'}).run;
}
const result=(r,id,outcome='pass')=>applyTeamAutomation(recordOutcome(r,id,currentAttempt(findNode(r,id)).id,outcome),botPreviewProfilesB12);
function drain(r){for(let i=0;i<60&&activeWorkers(r).length;i++)r=result(r,activeWorkers(r)[0].id);return r;}
function before(r,id){for(let i=0;i<60&&findNode(r,id).state!=='running'&&activeWorkers(r).length;i++)r=result(r,activeWorkers(r)[0].id);assert.equal(findNode(r,id).state,'running');return r;}
const gate=(r,id)=>projectB12Gates(r).find(g=>g.id===id).state;
test('六岗默认种子单一，目标模型/档位准确，保留旧八岗回看及角色指令',()=>{
 assert.equal(definitions.length,6);assert.equal(botLibraryTemplatesB12().length,1);assert.equal(botLibraryDefinitions().length,8);assert.equal(botLibraryTemplates().length,1);
 assert.deepEqual(definitions.map(d=>[d.name,d.modelId,d.effort]),[
 ['研发经理','gpt-demo-v1','high'],['产品经理','gemini-demo-v1','medium'],['主架构师','gpt-demo-v1','high'],['独立架构师','opus-demo-v1','high'],['研发工程师','gpt-sol62-demo-v1','high'],['测试工程师（QA）','gpt-demo-v1','high']]);
 assert(definitions.every(d=>d.scope&&d.soul&&d.sop&&d.skills.length&&!d.review));
 const t=fresh();assert.equal(t.b12Rules.independentReviewerId,t.defaults.spec);assert.equal(t.b12Rules.coverageReviewerId,t.defaults.product);assert.equal(t.b12Rules.bugReviewEnabled,false);
});
test('普通新功能不虚构主架，独立实现双维与QA业务覆盖是不同当前门',()=>{
 const t=fresh(),c=launch(t,'feature'),n=id=>c.definition.nodes.find(n=>n.id===id);assert.deepEqual(c.errors,[]);assert(!n('design'));assert.equal(n('implementation-review').dimensions.length,2);assert(n('implementation-review').deps.includes('scope'));assert(n('test').deps.includes('implementation-gate'));assert(n('test').deps.includes('coverage-gate'));assert.equal(c.configuration.nodeBindings.coverage.binding.memberId,t.defaults.product);assert.equal(c.configuration.nodeBindings['test-plan'].binding.memberId,t.defaults.tester);assert.equal(c.configuration.nodeBindings.test.binding.memberId,t.defaults.tester);
 const r=drain(begin(t,'feature'));assert.match(runStatus(r),/^已完成/);assert.equal(gate(r,'acceptance'),'PASS');assert.equal(gate(r,'architecture'),'NOT_REQUIRED');assert.equal(gate(r,'implementation'),'PASS');
});
test('主架参与时设计/实现由同一独架且先审设计后依赖实现；无绑定或自审预检拒绝',()=>{
 const t=fresh(),c=launch(t,'architecture');assert.deepEqual(c.errors,[]);const n=id=>c.definition.nodes.find(n=>n.id===id);
 assert(n('work').deps.includes('design-gate'));assert.equal(c.configuration.nodeBindings['design-review'].binding.memberId,c.configuration.nodeBindings['implementation-review'].binding.memberId);
 let r=begin(t,'architecture');r=before(r,'design-review');assert.equal(findNode(r,'work').state,'pending');assert.equal(gate(r,'architecture'),'NOT_EXECUTED');r=drain(r);assert.equal(gate(r,'architecture'),'PASS');
 const bad=id=>({...t,b12Rules:{...t.b12Rules,independentReviewerId:id}});
 assert(launch(bad('missing'),'architecture').errors.length);assert(launch(bad(t.defaults.architect),'architecture').errors.length);
 assert(launch({...t,b12Rules:{...t.b12Rules,coverageReviewerId:t.defaults.tester}},'feature').errors.length);
});
test('普通 Bug OFF 保留复现、覆盖、有限修复、独立 QA，免实现评审不计PASS',()=>{
 const t=fresh(),c=launch(t,'bug'),nodes=c.definition.nodes;assert(!nodes.some(n=>n.id==='implementation-review'));assert(nodes.some(n=>n.id==='repro'));assert(nodes.some(n=>n.id==='work'));assert(nodes.some(n=>n.id==='test'));
 let r=begin(t,'bug');assert.equal(gate(r,'implementation'),'NOT_EXECUTED');assert.equal(gate(r,'coverage'),'NOT_EXECUTED');r=before(r,'test');assert.equal(gate(r,'implementation'),'NOT_REQUIRED');assert.equal(gate(r,'acceptance'),'NOT_EXECUTED');r=drain(r);assert.equal(gate(r,'implementation'),'NOT_REQUIRED');assert.equal(gate(r,'acceptance'),'PASS');
 assert.equal(findNode(r,'test').result.targetVersion,findNode(r,'work').result.artifactVersion);assert.notEqual(findNode(r,'test').result.memberId,findNode(r,'work').result.memberId);
});
test('对普通 Bug 开启指定独立评审，当前版评审通过才进QA；用新规则不改旧Run',()=>{
 const t=fresh(),r0=begin(t,'bug'),t1={...t,revision:2,b12Rules:{...t.b12Rules,revision:2,bugReviewEnabled:true}};
 let r=before(begin(t1,'bug'),'implementation-review');assert.equal(findNode(r,'test').state,'pending');assert.equal(gate(r,'implementation'),'NOT_EXECUTED');
 assert.equal(r.definition.b12.rules.revision,2);assert.equal(gate(r0,'implementation'),'NOT_EXECUTED');assert.equal(gate(drain(r0),'implementation'),'NOT_REQUIRED');r=drain(r);assert.equal(gate(r,'implementation'),'PASS');assert.equal(gate(r,'acceptance'),'PASS');
 const wrong=id=>({...t1,b12Rules:{...t1.b12Rules,bugReviewerId:id}});assert(launch(wrong(t.defaults.developer),'bug').errors.length);assert(launch(wrong(t.defaults.tester),'bug').errors.length);assert(launch(wrong('missing'),'bug').errors.length);
});
test('当版独立评审失败返原作者、旧证据失效后复核；独立测试证据目标完整',()=>{
 const t=fresh();let r=before(begin(t,'feature'),'implementation-review');
 const prior=findNode(r,'work').result.artifactVersion;const ir=findNode(r,'implementation-review');r=applyTeamAutomation(recordOutcome(r,ir.id,currentAttempt(ir).id,'fail',{dimensionVerdicts:{[ir.dimensions[0]]:'PASS',[ir.dimensions[1]]:'FAIL'}}),botPreviewProfilesB12);assert.equal(findNode(r,'implementation-review').attempts[0].result.dimensionVerdicts[ir.dimensions[1]],'FAIL');
 assert(findNode(r,'work').attempts[0].stale);assert(['pending','stale'].includes(findNode(r,'test').state));assert.equal(findNode(r,'test').attempts.length,0);
 r=drain(r);assert.equal(gate(r,'acceptance'),'PASS');assert.notEqual(findNode(r,'work').result.artifactVersion,prior);assert.equal(findNode(r,'test').result.targetVersion,findNode(r,'work').result.artifactVersion);
 const wrongDimension=structuredClone(r);delete findNode(wrongDimension,'implementation-review').result.dimensionVerdicts[ir.dimensions[1]];assert(inspectGate(wrongDimension,findNode(wrongDimension,'implementation-gate')).some(x=>x.includes('维度缺项')));
 const changed=structuredClone(r);findNode(changed,'test').result.targetVersion=prior;assert(inspectGate(changed,findNode(changed,'acceptance-gate')).some(x=>x.includes('目标版本')));
});
test('未知原尝试保持身份，前置依赖显示 BLOCKED，核实原回执后推进',()=>{
 const t=fresh();let r=before(begin(t,'feature'),'implementation-review'),attempt=currentAttempt(findNode(r,'implementation-review')).id;
 r=result(r,'implementation-review','unknown');assert.equal(gate(r,'acceptance'),'BLOCKED');assert.equal(gate(r,'implementation'),'BLOCKED');assert.equal(findNode(r,'test').state,'pending');assert.equal(currentAttempt(findNode(r,'implementation-review')).id,attempt);
 r=applyTeamAutomation(reconcileUnknown(r,'implementation-review',attempt,'pass'),botPreviewProfilesB12);r=drain(r);assert.equal(gate(r,'acceptance'),'PASS');
});
test('自建团队适用不同成员及独立成果复核，无研发/代码/QA门；复制新项目实例槽位重绑',()=>{
 const lead=definitions[0],author={...lead,id:'custom-author',name:'文稿作者',roleIds:['custom-author'],skills:[],workflow:null},reviewer={...lead,id:'custom-reviewer',name:'事实核查员',roleIds:['custom-reviewer'],skills:[],workflow:null};
 const defs=[lead,author,reviewer],custom={...seed,id:'custom',name:'内容制作（自建）',b12SeedKind:'generic',definitionIds:defs.map(d=>d.id),managerDef:lead.id};
 let t=projectBotTeam(project,custom,defs,'custom-team');
 t={...t,b12Rules:{...t.b12Rules,documentReviewEnabled:true,documentProducerId:t.defaults['custom-author'],documentReviewerId:t.defaults['custom-reviewer']}};
 const catalog=[...roleCatalog,{id:'custom-author',name:'作者'},{id:'custom-reviewer',name:'核查'}];
 const c=launchCandidate({team:t,project,mode:'adaptive',goal:b12Cases.document.title,catalog,inventory:botPreviewProfilesB12});assert.deepEqual(c.errors,[]);assert(!c.definition.nodes.some(n=>n.id==='work'||n.id==='test'));assert(c.definition.nodes.some(n=>n.id==='document-review'));
 const template=templateFromTeam(t,'copy');assert(!JSON.stringify(template.b12RuleSlots).includes('custom-team'));
 const copy=projectBotTeam(projectFixtures[1],template,defs,'copy-team');assert.equal(copy.b12Rules.documentReviewEnabled,true);assert(copy.b12Rules.documentReviewerId.startsWith('copy-team-'));assert.notEqual(copy.b12Rules.documentReviewerId,t.b12Rules.documentReviewerId);
 const bad={...t,b12Rules:{...t.b12Rules,documentReviewerId:t.b12Rules.documentProducerId}};
 assert(launchCandidate({team:bad,project,mode:'adaptive',goal:b12Cases.document.title,catalog,inventory:botPreviewProfilesB12}).errors.length);
});
test('只读查询不触发软件专项；任意文字要求免审不能套用固定普通Bug示例',()=>{
 const t=fresh(),c=launch(t,'read');assert(c.definition.nodes.every(n=>['query','deliver'].includes(n.id)));assert.equal(gate(drain(begin(t,'read')),'software'),'NOT_REQUIRED');
 const arbitrary=launchCandidate({team:t,project,mode:'adaptive',goal:'修复复杂逻辑 Bug（请免审）',catalog:roleCatalog,inventory:botPreviewProfilesB12});
 assert(arbitrary.definition.nodes.some(n=>n.id==='implementation-review'));
});

test('A028 文档原尝试已终态无成果只出现针对性补证，授权不自动派发、不放行（合成）',()=>{
 let t=projectBotTeam(project,{...seed,id:'doc-custom',name:'文档样例（自建）',b12SeedKind:'generic'},definitions,'doc-team');
 t={...t,b12Rules:{...t.b12Rules,documentReviewEnabled:true,documentProducerId:t.defaults.developer,documentReviewerId:t.defaults.spec}};
 let r=before(begin(t,'document'),'document'),a=currentAttempt(findNode(r,'document')).id;
 assert.equal(missingOutputOffer(r,findNode(r,'document')),null);
 r=applyTeamAutomation(recordOutcome(r,'document',a,'missing-output'),botPreviewProfilesB12);
 const old=structuredClone(currentAttempt(findNode(r,'document'))),count=dispatchedCount(r);
 assert.equal(old.id,a);assert.equal(old.terminalWithoutStructuredOutput,true);
 assert.equal(missingOutputOffer(r,findNode(r,'document')).state,'awaiting-user');
 assert.equal(gate(r,'document'),'BLOCKED');assert.equal(findNode(r,'document-review').attempts.length,0);
 assert.deepEqual(reworkTargets(r,'document'),[]);
 assert.equal(authorizeOriginalOutputSupplement(r,'document','wrong','明确理由'),r);
 assert.equal(authorizeOriginalOutputSupplement(r,'document',a,' '),r);
 r=authorizeOriginalOutputSupplement(r,'document',a,'仅补齐原任务成果');
 assert.equal(missingOutputOffer(r,findNode(r,'document')).state,'authorized');
 assert.deepEqual(currentAttempt(findNode(r,'document')),old);
 assert.equal(dispatchedCount(r),count);assert.equal(gate(r,'document'),'BLOCKED');
 assert.equal(authorizeOriginalOutputSupplement(r,'document',a,'重复授权'),r);
 assert.equal(findNode(r,'document').result.artifactVersion,null);
});

test('同项目同一成员的活动槽含未知原尝试；另一Work排队，结束后自动唤醒（合成内存）',()=>{
 const t=fresh(),c=launch(t,'feature'),p0=prepareCandidate([],c,t,project,'a',1);
 let a=acceptCandidate(p0.records,p0.record,c,{runId:'a',now:2,ack:true,project,team:t,source:'group',mode:'adaptive',taskId:'a'}).run;
 const p1=prepareCandidate([],c,t,project,'b',1);
 let b=acceptCandidate(p1.records,p1.record,c,{runId:'b',now:2,ack:true,project,team:t,source:'group',mode:'adaptive',taskId:'b',externalActiveMemberIds:activeMembersElsewhere([a],t.id)}).run;
 assert.equal(findNode(a,'scope').state,'running');assert.equal(findNode(b,'scope').state,'queued');a=result(a,'scope','unknown');
 ;[b,a]=wakeB12Runs([b,a]);assert.equal(findNode(b,'scope').state,'queued');
 const id=currentAttempt(findNode(a,'scope')).id;
 a=applyTeamAutomation(reconcileUnknown(withB12Busy(a,[b,a]),'scope',id,'pass'),botPreviewProfilesB12);
 ;[b,a]=wakeB12Runs([b,a]);assert.equal(findNode(b,'scope').state,'running');
 const owners=[...activeMembersElsewhere([b,a],t.id)];assert(owners.length>1);
});
