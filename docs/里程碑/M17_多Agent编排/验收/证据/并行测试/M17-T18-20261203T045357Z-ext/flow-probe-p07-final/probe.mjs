import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveConfig,validateWorkflow,updateMember,setDefault} from './frozen/m17-config.mjs';
import {templates,blankNode,fixtureSkills,inventories,baseRoles,defaultTeam} from './frozen/m17-fixtures.mjs';
import {newRun,advance,activeWorkers,findNode,currentAttempt,recordOutcome,runStatus,confirmDecision,inspectGate,patchPlan,planCheck,confirmPlan,rework,reworkTargets,retry,reconcileUnknown,inputArtifactRefs,togglePause,stopRun,demoRuns,choosePlanShape} from './frozen/m17-model.mjs';
import {reviewWorkflow,reviewTeam,reviewCatalog,reviewOverrides,contentWorkflow,contentTeam,contentCatalog,contentOverrides,groupWorkflow,cardTickets,profiles} from './definitions.mjs';
import {extensionExamples} from './frozen/m17-extension-fixtures.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const output=process.argv[2]??path.join(root,'results');
fs.mkdirSync(output,{recursive:true});
const clone=structuredClone;
const cases=[],traces={}; let failures=0;
function test(id,title,scope,fn){try {const observed=fn();cases.push({id,title,classification:scope,assertions:'matched',observed});console.log('PASS',id,title,scope)}catch(e){failures++;cases.push({id,title,classification:scope,assertions:'unexpected-failure',error:e.stack});console.log('FAIL',id,e.stack)}}
const selected=(r,id)=>r.configuration.nodeBindings[id]?.skills;
const states=(r)=>Object.fromEntries(r.nodes.map(n=>[n.id,n.state]));
const current=(r,id)=>findNode(r,id)?.result;
const running=(r)=>activeWorkers(r).map(n=>n.id);
const receipt=(r,id)=>currentAttempt(findNode(r,id));
const pass=(r,id,outcome='pass')=>{
  assert.equal(findNode(r,id)?.state,'running',id+' must be running');
  return recordOutcome(r,id,receipt(r,id).id,outcome);
};
const start=(w,t,o,c,id)=>{
  const pre=resolveConfig(w,t,profiles,o,c);
  assert.deepEqual(pre.errors,[]);
  assert.deepEqual(pre.warnings,[]);
  return advance(newRun(w,'合成目标','隔离演示项目',pre.configuration,{id,source:'用户手工',approvedWarnings:pre.warnings}));
};
const snap=r=>({id:r.id,template:r.template,revision:r.revision,source:r.source,status:runStatus(r),team:r.teamName,states:states(r),integrationVersion:r.integrationVersion,plan:r.plan,events:r.events,artifacts:r.nodes.map(n=>({id:n.id,type:n.result?.artifactType??null,version:n.result?.artifactVersion??null,inputArtifactRefs:n.result?.inputArtifactRefs??[],target:n.result?.targetVersion??null,attempts:n.attempts.map(a=>({id:a.id,session:a.sessionId??null,status:a.status,stale:!!a.stale,member:a.memberId??null,skillPlan:a.skillPlan??null}))})),tickets:r.tickets.map(t=>({id:t.id,name:t.name,state:t.state,version:t.result?.artifactVersion??null,type:t.result?.artifactType,inputArtifactRefs:t.result?.inputArtifactRefs??[],planReceipt:t.result?.planReceipt,skillPlan:receipt(r,t.id)?.skillPlan}))});
function reviewUntilReviews(id='review-01') {return pass(start(reviewWorkflow,reviewTeam,reviewOverrides,reviewCatalog,id),'snapshot')}
function contentUntilWrite(id='content-01'){
  let r=start(contentWorkflow,contentTeam,contentOverrides,contentCatalog,id);
  assert.deepEqual(running(r),['brief','sources']);
  r=pass(r,'sources');assert.equal(findNode(r,'outline').state,'pending');
  r=pass(r,'brief');assert.deepEqual(running(r),['outline']);assert.equal(receipt(r,'outline').inputArtifactRefs.length,2);
  r=pass(r,'outline');assert.equal(findNode(r,'approve').state,'waiting');assert.equal(findNode(r,'write').state,'pending');
  r=confirmDecision(r,'approve',true);assert.deepEqual(running(r),['write']);return r
}
test('EXT-01','无动态组、无集成的只读普通代码质量评审闭环','capability',()=>{
  let r=reviewUntilReviews();
  assert.deepEqual(running(r),['review-maintainability','review-behavior']);
  const version=current(r,'snapshot').artifactVersion;
  for(const id of running(r)){const a=receipt(r,id);assert.equal(a.targetVersion,version);assert.equal(a.inputArtifactRefs[0].version,version);assert.equal(a.inputArtifactRefs[0].artifactType,'普通业务评审基线')}
  const a=receipt(r,'review-maintainability'),b=receipt(r,'review-behavior');assert.notEqual(a.sessionId,b.sessionId);assert.notEqual(a.memberId,b.memberId);assert.equal(a.modelId,b.modelId);assert.equal(a.effort,'max');assert.equal(b.effort,'high');
  assert.deepEqual(a.skillPlan.companions,['principle-boundary-discipline']);assert.equal(b.skillPlan.selectedOptional[0].skill,'interrogate');
  r=pass(r,'review-maintainability');assert.equal(findNode(r,'check').state,'pending');r=pass(r,'review-behavior');
  assert.equal(findNode(r,'check').state,'passed');assert.equal(findNode(r,'report').state,'running');
  assert.deepEqual(inspectGate(r,findNode(r,'check')),[]);
  r=pass(r,'report');assert.equal(runStatus(r),'已完成（合成）');
  assert.equal(r.integrationVersion,null);assert.equal(r.plan,null);assert.deepEqual(r.tickets,[]);
  traces.review=snap(r);
  return {status:runStatus(r),parallelReviewSessions:[a.sessionId,b.sessionId],reviewedVersion:version,output:current(r,'report').artifactType,noIntegration:true,noDynamicGroup:true,qualityDecision:current(r,'check').status}
});
test('EXT-02','评审独立性、硬只读、缺配置和条件方法负向预检','negative-rejection',()=>{
  const fail=[];
  function block(name,w,t,o,p,match){const r=resolveConfig(w,t,p,o,reviewCatalog);assert.ok(r.errors.some(e=>e.includes(match)),name+' '+r.errors);fail.push({name,errors:r.errors})}
  block('相同成员绑定两槽',reviewWorkflow,reviewTeam,{},profiles,'评审槽位成员');
  const strict=clone(reviewWorkflow);strict.nodes.find(n=>n.kind==='quality').gate.policy='different-models';
  block('同模型不可降低严格跨模型',strict,reviewTeam,reviewOverrides,profiles,'严格跨模型');
  const low=updateMember(reviewTeam,{...reviewTeam.members.find(m=>m.id==='quality-review-b'),effort:'low'});
  block('同模型低档',reviewWorkflow,low,reviewOverrides,profiles,'推理等级低于');
  const invalid=updateMember(reviewTeam,{...reviewTeam.members[1],profileId:'claude-demo',modelId:'opus-demo-v1',effort:'high'});
  block('指定配置无硬只读能力',reviewWorkflow,invalid,reviewOverrides,profiles,'强制只读');
  block('已选模型缺失',reviewWorkflow,reviewTeam,reviewOverrides,[],'指定成员或本机模型不可用');
  block('越出节点条件选项',reviewWorkflow,reviewTeam,{...reviewOverrides,skillOptions:{'review-behavior':[{skill:'tdd',reason:'错配'}]}},profiles,'条件 Skill');
  block('条件方法无选择依据',reviewWorkflow,reviewTeam,{...reviewOverrides,skillOptions:{'review-behavior':[{skill:'interrogate',reason:''}]}},profiles,'条件 Skill');
  const absent=setDefault(reviewTeam,'report-owner','');
  block('团队无默认且无显式覆盖',reviewWorkflow,absent,reviewOverrides,profiles,'未绑定角色');
  return fail;
});
test('EXT-03','非研发文档流程：两个起点、合并确认、并行双复核及类型化交付','capability',()=>{
  let r=contentUntilWrite();
  assert.equal(selected(r,'outline').selectedOptional[0].skill,'why');
  assert.equal(receipt(r,'write').inputArtifactRefs.find(x=>x.producerId==='approve').artifactType,'编辑确认');
  r=pass(r,'write');assert.deepEqual(running(r),['fact-check','style-check']);
  const v=current(r,'write').artifactVersion;
  assert.equal(receipt(r,'fact-check').targetVersion,v);assert.equal(receipt(r,'style-check').targetVersion,v);
  r=pass(r,'style-check');assert.equal(findNode(r,'check').state,'pending');r=pass(r,'fact-check');
  assert.equal(findNode(r,'check').state,'passed');r=pass(r,'deliver');
  assert.equal(runStatus(r),'已完成（合成）');assert.equal(current(r,'deliver').artifactType,'已复核简报');
  assert.equal(r.integrationVersion,null);assert.equal(r.plan,null);traces.content=snap(r);
  return {status:runStatus(r),startNodes:contentWorkflow.starts,writeVersion:v,reviewVersions:['fact-check','style-check'].map(id=>current(r,id).targetVersion),output:current(r,'deliver').artifactType,noCodeIntegration:true};
});
test('EXT-04','非研发评审失败后的局部返工、旧证据过期和同次旧回执拒绝','capability',()=>{
  let r=pass(contentUntilWrite('rework-01'),'write');
  const oldWriter=receipt(r,'write').id,oldV=current(r,'write').artifactVersion,oldFact=receipt(r,'fact-check').id;
  const kept=Object.fromEntries(['brief','sources','outline','approve'].map(id=>[id,current(r,id).artifactVersion]));
  r=pass(r,'fact-check');r=pass(r,'style-check','fail');assert.equal(runStatus(r),'待返工 / 处理');assert.equal(findNode(r,'deliver').state,'pending');
  assert.ok(reworkTargets(r,'style-check').some(n=>n.id==='write'));
  r=rework(r,'style-check','write');
  for(const [id,v] of Object.entries(kept)){assert.equal(current(r,id).artifactVersion,v);assert.equal(receipt(r,id).stale??false,false)}
  assert.equal(findNode(r,'write').attempts[0].stale,true);
  assert.equal(findNode(r,'fact-check').attempts[0].stale,true);
  assert.notEqual(receipt(r,'write').id,oldWriter);assert.equal(recordOutcome(r,'write',oldWriter,'pass'),r);
  r=pass(r,'write');assert.notEqual(current(r,'write').artifactVersion,oldV);
  assert.equal(recordOutcome(r,'fact-check',oldFact,'pass'),r);
  r=pass(r,'fact-check');r=pass(r,'style-check');assert.equal(findNode(r,'check').state,'passed');r=pass(r,'deliver');
  assert.equal(runStatus(r),'已完成（合成）');traces.rework=snap(r);
  return {kept,oldVersion:oldV,newVersion:current(r,'write').artifactVersion,writerAttempts:findNode(r,'write').attempts.length,reviewAttempts:findNode(r,'fact-check').attempts.length,oldReceiptsRejected:true,delivery:runStatus(r)};
});
test('EXT-05','非研发未知回执、暂停和恢复沿原 attempt 不重复派发','capability',()=>{
  let r=start(contentWorkflow,contentTeam,contentOverrides,contentCatalog,'unknown-01');
  const aid=receipt(r,'brief').id;r=pass(r,'brief','unknown');
  assert.ok(runStatus(r).includes('未知'));assert.equal(retry(r,'brief'),r);assert.equal(receipt(r,'brief').id,aid);
  r=togglePause(r);r=pass(r,'sources');assert.equal(findNode(r,'outline').state,'pending');
  assert.equal(r.paused,true);
  r=reconcileUnknown(r,'brief',aid,'pass');assert.equal(receipt(r,'brief').id,aid);assert.equal(findNode(r,'brief').attempts.length,1);
  assert.equal(findNode(r,'outline').state,'pending');r=togglePause(r);assert.equal(findNode(r,'outline').state,'running');
  const other=start(contentWorkflow,contentTeam,contentOverrides,contentCatalog,'unknown-other');
  r=stopRun(r);assert.equal(r.stopped,true);assert.equal(other.stopped,false);assert.notEqual(receipt(other,'brief').id,aid);
  return {originalAttempt:aid,resumedOutline:receipt(r,'outline').id,otherAttempt:receipt(other,'brief').id,otherUnaffected:true};
});
test('EXT-06','配置与定义修订冻结，两个不同 Run 不共享可变团队、产物或会话','capability',()=>{
  const w=clone(contentWorkflow),t=clone(contentTeam),o=clone(contentOverrides);
  const r1=start(w,t,o,contentCatalog,'freeze-01');
  w.rev='v2';w.revisionNumber=2;w.nodes.find(n=>n.id==='brief').name='另一个读者范围';
  t.members.find(m=>m.id==='content-brief').name='新的编辑成员名称';o.skillOptions.outline[0].reason='新的取舍';
  const r2=start(w,t,o,contentCatalog,'freeze-02');
  assert.equal(r1.revision,'v1');assert.equal(r1.definition.nodes[0].name,'梳理读者问题');assert.equal(r1.configuration.nodeBindings.brief.binding.name,'content-brief');assert.equal(r1.configuration.skillOptions.outline[0].reason,'说明取舍依据');
  assert.equal(r2.revision,'v2');assert.equal(r2.definition.nodes[0].name,'另一个读者范围');assert.equal(r2.configuration.nodeBindings.brief.binding.name,'新的编辑成员名称');
  assert.notEqual(receipt(r1,'brief').sessionId,receipt(r2,'brief').sessionId);
  const done=pass(r1,'brief');assert.equal(findNode(r2,'brief').state,'running');
  return {oldRevision:r1.revision,newRevision:r2.revision,oldBinding:r1.configuration.nodeBindings.brief.binding.name,newBinding:r2.configuration.nodeBindings.brief.binding.name,distinctSessions:[receipt(r1,'brief').sessionId,receipt(r2,'brief').sessionId],oldRunArtifact:current(done,'brief').artifactVersion,newRunStillRunning:true};
});
test('EXT-07','类型/版本污染不能推动后继：过期输入结果拒绝','negative-rejection',()=>{
  let r=start(contentWorkflow,contentTeam,contentOverrides,contentCatalog,'typed-01');r=pass(r,'brief');
  const wrong=clone(r);findNode(wrong,'brief').result.artifactType='错误产物';
  let after=pass(wrong,'sources');assert.equal(findNode(after,'outline').state,'pending');assert.equal(inputArtifactRefs(after,findNode(after,'outline'))[0].ready,false);
  const old=clone(r);findNode(old,'brief').result.artifactVersion='past-version';
  after=pass(old,'sources');assert.equal(findNode(after,'outline').state,'pending');
  r=pass(r,'sources');assert.equal(findNode(r,'outline').state,'running');
  const drift=clone(r);findNode(drift,'brief').result.artifactVersion='post-dispatch-drift';
  const result=pass(drift,'outline');assert.equal(findNode(result,'outline').failureKind,'missing');assert.equal(findNode(result,'approve').state,'pending');
  return {wrongTypeBlocked:true,wrongVersionBlocked:true,afterDispatchDriftRejected:true};
});
test('EXT-08','非法图拒绝：环、自依赖、悬空、重复、未声明起止、丢角色、两个动态组','negative-rejection',()=>{
  const cases=[];
  const check=(name,mutator,match)=>{const x=clone(contentWorkflow);mutator(x);const es=validateWorkflow(x,contentCatalog);assert.ok(es.some(v=>v.includes(match)),name+' '+es);cases.push({name,errors:es})};
  check('环',x=>{x.nodes[0].deps=['deliver'];x.starts=['sources']},'循环依赖');
  check('自依赖',x=>{x.nodes[0].deps=['brief'];x.starts=['sources']},'依赖无效');
  check('悬空',x=>{x.nodes[0].deps=['absent'];x.starts=['sources']},'依赖无效');
  check('重复节点',x=>{x.nodes.push(clone(x.nodes[0]))},'标识重复');
  check('未明确起点',x=>{x.starts=['brief']},'显式声明为起点');
  check('未明确结束',x=>{x.ends=['outline']},'完成边界');
  check('缺失角色',x=>{x.nodes[0].roleId='missing-role'},'缺少角色');
  check('错评审槽位',x=>{x.nodes.find(n=>n.kind==='quality').gate.reviewIds=['write']},'明确前置评审节点');
  check('证据目标非明确前置',x=>{x.nodes.find(n=>n.id==='fact-check').targetProducerId='brief'},'证据目标生产节点');
  check('不含集成但要求集成证据',x=>{x.nodes.find(n=>n.id==='fact-check').target='integration'},'缺少前置集成版本');
  check('两个任务组超出首期',x=>{x.nodes.find(n=>n.id==='outline').kind='group';x.nodes.find(n=>n.id==='write').kind='group'},'最多一个动态任务组');
  return cases;
});
test('EXT-09','新非研发分工通过 patchPlan 数据定义；二次预检、确认、多分支依赖及组汇合','capability-with-manual-plan-replacement',()=>{
  const overrides={skillOptions:{cards:[{skill:'why',reason:'说明卡片依据'}]}};
  let r=start(groupWorkflow,contentTeam,overrides,contentCatalog,'cards-01');r=pass(r,'card-brief');assert.equal(findNode(r,'cards').state,'waiting');assert.equal(r.plan.state,'draft');assert.equal(r.tickets.length,0);
  const originalDraft=r.plan.tickets.map(t=>t.name);
  assert.deepEqual(originalDraft,['卡片制作组 · 任务 1']); // generic fallback belongs to definition, not order-domain sample
  const rev=r.plan.revision;
  const invalid=clone(cardTickets);invalid[2].deps=['does-not-exist'];
  r=patchPlan(r,invalid);assert.ok(planCheck(r).errors.some(e=>e.includes('依赖无效')));assert.equal(confirmPlan(r,r.plan.revision,true,profiles),r);
  r=patchPlan(r,cardTickets);assert.deepEqual(planCheck(r,profiles).errors,[]);
  assert.equal(confirmPlan(r,rev,true,profiles),r);
  const changed=clone(profiles);changed.find(p=>p.id==='codex-demo').revision='changed';
  assert.ok(planCheck(r,changed).errors.some(e=>e.includes('Profile / 模型能力已变化')));
  assert.equal(confirmPlan(r,r.plan.revision,true,changed),r);
  r=confirmPlan(r,r.plan.revision,true,profiles);assert.equal(r.plan.state,'confirmed');assert.equal(r.planHistory.length,1);
  assert.equal(confirmPlan(r,r.plan.revision,true,profiles),r);
  const getTid=(t)=>r.tickets.find(x=>x.ticketId===t).id;
  const ta=getTid('a'),tb=getTid('b'),tc=getTid('c');assert.deepEqual(running(r),[ta,tb]);assert.equal(findNode(r,tc).state,'pending');
  r=pass(r,tb);assert.equal(findNode(r,tc).state,'pending');assert.equal(findNode(r,'card-deliver').state,'pending');r=pass(r,ta);assert.equal(findNode(r,tc).state,'running');assert.equal(receipt(r,tc).inputArtifactRefs.length,3);
  const refs=receipt(r,tc).inputArtifactRefs;assert.ok(refs.some(x=>x.producerId===ta&&x.artifactType==='卡片成果'&&x.version===current(r,ta).artifactVersion));assert.ok(refs.some(x=>x.producerId===tb&&x.artifactType==='卡片成果'&&x.version===current(r,tb).artifactVersion));assert.equal(receipt(r,tc).planReceipt,r.plan.receipt);
  r=pass(r,tc);assert.equal(findNode(r,'cards').state,'passed');assert.equal(current(r,'cards').artifactType,'卡片制作组成果');assert.equal(findNode(r,'card-deliver').state,'running');r=pass(r,'card-deliver');
  assert.equal(runStatus(r),'已完成（合成）');assert.equal(r.integrationVersion,null);assert.equal(current(r,'card-deliver').artifactType,'成套问答卡片');traces.group=snap(r);
  return {originalDraftReplaced:originalDraft,approvedTickets:r.plan.tickets.map(t=>t.name),confirmedPlan:r.plan.receipt,ticketDependencyReferences:refs,final:runStatus(r)};
});
test('EXT-10','回归修正：普通组使用节点通用后备或显式自定义领域示例','repair-recheck',()=>{
  let r=start(groupWorkflow,contentTeam,{},contentCatalog,'repair-draft');r=pass(r,'card-brief');
  assert.deepEqual(r.plan.tickets.map(x=>x.name),['卡片制作组 · 任务 1']);
  assert.equal(r.plan.tickets[0].instructions,findNode(r,'cards').instructions);
  assert.equal(r.plan.tickets[0].acceptance,findNode(r,'cards').acceptance);
  const x=clone(groupWorkflow),group=x.nodes.find(n=>n.kind==='group');
  group.examplePlans={multi:clone(cardTickets),single:[clone(cardTickets[0])]};
  r=start(x,contentTeam,{},contentCatalog,'repair-custom-draft');r=pass(r,'card-brief');
  assert.deepEqual(r.plan.tickets.map(x=>x.name),cardTickets.map(x=>x.name));assert.deepEqual(planCheck(r,profiles).errors,[]);
  r=choosePlanShape(r,'single');assert.deepEqual(r.plan.tickets.map(x=>x.name),['开放时间卡片']);
  r=choosePlanShape(r,'multi');assert.deepEqual(r.plan.tickets.map(x=>x.name),cardTickets.map(x=>x.name));
  const official=demoRuns().find(run=>run.id==='demo-01');
  assert.deepEqual(official.plan.tickets.map(x=>x.name),['后端接口','前端页面','前后端联调']);
  return {genericFallback:['卡片制作组 · 任务 1'],definitionMulti:r.plan.tickets.map(x=>x.name),officialMulti:official.plan.tickets.map(x=>x.name),boundary:'仅数据示例/后备，不是真实动态规划模型或领域自动生成；前置真实规划回执仍待正式验收。'}
});
test('EXT-11','回归修正：组级已选条件方法传入每个 Ticket 和 Attempt','repair-recheck',()=>{
  const choice={skill:'why',reason:'说明卡片依据'};
  let r=start(groupWorkflow,contentTeam,{skillOptions:{cards:[choice]}},contentCatalog,'repair-skill-propagation');
  assert.deepEqual(selected(r,'cards').selectedOptional,[choice]);
  r=pass(r,'card-brief');r=patchPlan(r,cardTickets);
  const checked=planCheck(r);assert.deepEqual(checked.errors,[]);
  const selections=checked.resolved.map(t=>({id:t.id,optional:t.skills.selectedOptional,selected:t.skills.selected}));
  assert.equal(selections.every(t=>t.selected.includes('why')),true);for(const t of selections)assert.deepEqual(t.optional,[choice]);
  r=confirmPlan(r,r.plan.revision,true,profiles);
  assert.equal(activeWorkers(r).length,2);
  const a=activeWorkers(r).map(t=>t.id);for(const id of a){assert.deepEqual(receipt(r,id).skillPlan.selectedOptional,[choice]);assert.ok(receipt(r,id).skillPlan.selected.includes('why'))}
  r=pass(r,a[0]);r=pass(r,a[1]);
  const c=activeWorkers(r)[0];assert.equal(c.ticketId,'c');assert.deepEqual(receipt(r,c.id).skillPlan.selectedOptional,[choice]);
  return {groupChoice:selected(r,'cards').selectedOptional,ticketPlanSelections:selections,attemptSkillPlans:r.tickets.map(t=>({id:t.id,selected:receipt(r,t.id).skillPlan.selected})),boundary:'SkillPlan 合成引用继承，不是真实 native loader 证据。'}
});
test('EXT-12','全新 Skill 不能由真实 Registry 动态注入当前合成 API；必要缺失明确拒绝','limitation-confirmed',()=>{
  const w=clone(contentWorkflow);w.nodes.find(n=>n.id==='write').skills='newsletter-draft-local';
  const first=resolveConfig(w,contentTeam,profiles,contentOverrides,contentCatalog);
  assert.ok(first.errors.some(e=>e.includes('newsletter-draft-local')));
  const attemptCatalog=contentCatalog.map(x=>x.id==='content-writer'?{...x,skills:'newsletter-draft-local'}:x);
  const second=resolveConfig(w,contentTeam,profiles,contentOverrides,attemptCatalog);
  assert.ok(second.errors.some(e=>e.includes('newsletter-draft-local')));
  // Private, synthetic in-memory mutation: proves preflight checks name membership, not a real Skill package/loader.
  assert.equal(fixtureSkills.has('newsletter-draft-local'),false);fixtureSkills.add('newsletter-draft-local');
  try {const third=resolveConfig(w,contentTeam,profiles,contentOverrides,contentCatalog);assert.deepEqual(third.errors,[]);assert.equal(third.configuration.nodeBindings.write.skills.primary,'newsletter-draft-local')}
  finally{fixtureSkills.delete('newsletter-draft-local')}
  assert.equal(fixtureSkills.has('newsletter-draft-local'),false);
  return {requiredMissingRejected:first.errors,declaringRoleDoesNotInstall:second.errors,syntheticMemoryMembershipOnly:true,realRegistryOrNativeSkillTest:false};
});
test('EXT-13','回归修正：未知节点种类预检明确拒绝','repair-recheck',()=>{
  const w={id:'unsupported-kind',name:'未知类型',rev:'v1',starts:['x'],ends:['x'],nodes:[blankNode('x',{name:'不支持的新类型',kind:'custom-kind',outputArtifact:'回执'})]};
  const pre=resolveConfig(w,contentTeam,profiles,{},contentCatalog);
  assert.ok(pre.errors.some(e=>e.includes('未知节点类型')));assert.deepEqual(pre.configuration.preflightErrors,pre.errors);
  assert.throws(()=>newRun(w,'无执行','隔离测试项目',pre.configuration,{id:'repair-kind'}),/未知节点类型/);
  return {validatorErrors:pre.errors,runConstructorRejected:true};
});
test('EXT-14','回归修正：低层 newRun 拒绝已标记预检错误的合成配置','repair-recheck',()=>{
  const w=clone(contentWorkflow);w.nodes.find(n=>n.id==='brief').skills='missing-required-method';
  const pre=resolveConfig(w,contentTeam,profiles,{},contentCatalog);
  assert.ok(pre.errors.some(e=>e.includes('missing-required-method')));
  assert.deepEqual(pre.configuration.preflightErrors,pre.errors);
  assert.throws(()=>newRun(w,'禁止真实派发','隔离测试项目',pre.configuration,{id:'repair-preflight'}),/合成启动预检未通过.*missing-required-method/);
  assert.throws(()=>newRun(w,'禁止真实派发','隔离测试项目',undefined,{id:'repair-preflight-direct'}),/合成启动预检未通过/);
  return {preflightErrors:pre.errors,runConstructorRejected:true,defaultResolutionRejected:true,boundary:'上层仍须走统一可信宿主启动/授权/预检事务；这是合成构造器对合法 resolveConfig 输出的防错，不是生产权限边界。'}
});
test('EXT-15','回归修正：非集成关卡识别错目标版本','repair-recheck',()=>{
  let r=reviewUntilReviews('repair-target');r=pass(r,'review-maintainability');r=pass(r,'review-behavior');
  const gate=findNode(r,'check');assert.equal(gate.state,'passed');assert.deepEqual(inspectGate(r,gate),[]);
  const changed=clone(r);const review=findNode(changed,'review-maintainability');const previous=review.result.targetVersion;
  review.result.targetVersion='wrong-version';review.attempts.at(-1).result.targetVersion='wrong-version';
  const errors=inspectGate(changed,findNode(changed,'check'));assert.ok(errors.some(e=>e.includes('评审不属于当前输入版本')));
  return {expectedTarget:previous,alteredTarget:review.result.targetVersion,gateInspectionErrors:errors,boundary:'直接篡改合成状态输入负例；生产审计、外部证据权限和真实认证仍待。'}
});
test('EXT-16','已冻结配置 API 不会真实定位任意项目 Skill/实际产物，类型标签可缺省（契约界限）','limitation-confirmed',()=>{
  const w=clone(contentWorkflow);w.nodes.find(n=>n.id==='write').outputArtifact='';
  const config=resolveConfig(w,contentTeam,profiles,contentOverrides,contentCatalog);assert.deepEqual(config.errors,[]);
  let r=pass(contentUntilWrite('type-default'), 'write');
  assert.equal(current(r,'write').artifactType,'简报稿件');
  // Direct default public config allows missing business type. Existing UI marks optional.
  let loose=start(w,contentTeam,contentOverrides,contentCatalog,'type-loose');
  for(const id of ['brief','sources','outline'])loose=pass(loose,id);
  loose=confirmDecision(loose,'approve',true);loose=pass(loose,'write');
  assert.equal(current(loose,'write').artifactType,'');assert.equal(findNode(loose,'fact-check').state,'running');
  assert.equal(receipt(loose,'fact-check').inputArtifactRefs.find(x=>x.producerId==='write').artifactType,'');
  return {typedArtifactEnforcedWhenDeclared:true,omittedTypeAllowedByValidator:true,omittedTypeAtHandoff:'',boundary:'合成原型允许通用/无声明类型；正式可复用的业务交接需要显式输入输出类型和数据 schema，尤其跨团队/医护等场景不由任意字符串等同。'}
});
test('EXT-17','P0.7 实际新增示例定义：普通代码质量评审','new-example-capability',()=>{
  const {workflows}=extensionExamples();
  const w=workflows.find(x=>x.id==='sample-review');assert.ok(w);
  const pre=resolveConfig(w,defaultTeam(),profiles,{},baseRoles);assert.deepEqual(pre.errors,[]);assert.ok(pre.warnings.length);
  let r=advance(newRun(w,w.goal,'隔离演示项目',pre.configuration,{id:'p07-fixture-review',approvedWarnings:pre.warnings}));
  assert.deepEqual(running(r),['scope']);r=pass(r,'scope');assert.deepEqual(running(r),['review']);assert.equal(receipt(r,'review').targetVersion,current(r,'scope').artifactVersion);
  r=pass(r,'review');assert.equal(findNode(r,'check').state,'passed');assert.deepEqual(inspectGate(r,findNode(r,'check')),[]);r=pass(r,'report');
  assert.equal(runStatus(r),'已完成（合成）');assert.equal(r.integrationVersion,null);assert.equal(r.plan,null);assert.equal(current(r,'report').artifactType,'质量报告');
  traces.p07Review=snap(r);return {warnings:pre.warnings,final:runStatus(r),output:current(r,'report').artifactType};
});
test('EXT-18','P0.7 实际新增示例定义：非研发项目文档交付、新团队和角色','new-example-capability',()=>{
  const {workflows,roles,teams}=extensionExamples();
  const w=workflows.find(x=>x.id==='sample-docs'),team=teams[0];assert.ok(w&&team);
  const catalog=[...baseRoles,...roles];
  const pre=resolveConfig(w,team,profiles,{},catalog);assert.deepEqual(pre.errors,[]);assert.ok(pre.warnings.length);
  let r=advance(newRun(w,w.goal,'隔离演示项目',pre.configuration,{id:'p07-fixture-docs',approvedWarnings:pre.warnings}));
  assert.deepEqual(running(r),['outline','terms']);r=pass(r,'terms');assert.equal(findNode(r,'write').state,'pending');r=pass(r,'outline');assert.equal(findNode(r,'write').state,'running');
  assert.equal(receipt(r,'write').inputArtifactRefs.length,2);r=pass(r,'write');assert.equal(receipt(r,'review').targetVersion,current(r,'write').artifactVersion);r=pass(r,'review');
  assert.equal(findNode(r,'gate').state,'passed');r=pass(r,'deliver');assert.equal(runStatus(r),'已完成（合成）');
  assert.equal(r.integrationVersion,null);assert.equal(r.plan,null);assert.equal(current(r,'deliver').artifactType,'文档交付');
  traces.p07Docs=snap(r);return {team:r.teamName,roles:roles.map(x=>x.id),warnings:pre.warnings,final:runStatus(r),output:current(r,'deliver').artifactType};
});
const report={schema:1,scope:'P0.7 frozen synthetic API rechecks of P0.6 limitations and new data-only examples; no real host/native model/permission or production test',assertionsMatched:cases.length-failures,unexpectedFailures:failures,capabilities:cases.filter(x=>x.assertions==='matched'&&x.classification.startsWith('capability')).length,negativeRejectionCases:cases.filter(x=>x.assertions==='matched'&&x.classification==='negative-rejection').length,confirmedLimitations:cases.filter(x=>x.assertions==='matched'&&x.classification==='limitation-confirmed').length,repairedCases:cases.filter(x=>x.assertions==='matched'&&x.classification==='repair-recheck').length,newExampleCases:cases.filter(x=>x.assertions==='matched'&&x.classification==='new-example-capability').length,cases};
fs.writeFileSync(path.join(output,'result.json'),JSON.stringify(report,null,2)+'\n');
for(const [name,data] of Object.entries(traces))fs.writeFileSync(path.join(output,name+'-trace.json'),JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,assertionsMatched:report.assertionsMatched,capabilities:report.capabilities,negativeRejectionCases:report.negativeRejectionCases,confirmedLimitations:report.confirmedLimitations,repairedCases:report.repairedCases,newExampleCases:report.newExampleCases,unexpectedFailures:failures}));
if(failures)process.exit(1);
