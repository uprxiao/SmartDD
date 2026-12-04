import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveConfig,validateWorkflow,updateMember,setDefault} from './frozen/m17-config.mjs';
import {templates,blankNode,fixtureSkills,inventories} from './frozen/m17-fixtures.mjs';
import {newRun,advance,activeWorkers,findNode,currentAttempt,recordOutcome,runStatus,confirmDecision,inspectGate,patchPlan,planCheck,confirmPlan,rework,reworkTargets,retry,reconcileUnknown,inputArtifactRefs,togglePause,stopRun} from './frozen/m17-model.mjs';
import {reviewWorkflow,reviewTeam,reviewCatalog,reviewOverrides,contentWorkflow,contentTeam,contentCatalog,contentOverrides,groupWorkflow,cardTickets,profiles} from './definitions.mjs';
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
  assert.deepEqual(originalDraft,['后端接口','前端页面','前后端联调']); // limit separately recorded in EXT-10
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
test('EXT-10','当前动态组草案仍固定研发样例，不能凭新定义生成业务草案','limitation-confirmed',()=>{
  let r=start(groupWorkflow,contentTeam,{},contentCatalog,'limit-draft');r=pass(r,'card-brief');
  assert.deepEqual(r.plan.tickets.map(x=>x.name),['后端接口','前端页面','前后端联调']);
  assert.equal(r.plan.tickets.some(x=>x.instructions.includes('筛选')||x.instructions.includes('导出')),true);
  assert.equal(r.plan.groupId,'cards');
  return {groupName:findNode(r,'cards').name,nonDomainDraft:r.plan.tickets.map(x=>({name:x.name,instructions:x.instructions})),expectedFix:'正式任务清单供应由配置的前置规划产物提供，宿主仅验证、封存；原型不得以固定研发内容假装通用候选草案。EXT-09 证明可替换合法清单后的调度，不证明生成能力。'}
});
test('EXT-11','动态组已选条件方法在分派 Ticket 中丢失（本轮发现）','limitation-confirmed',()=>{
  let r=start(groupWorkflow,contentTeam,{skillOptions:{cards:[{skill:'why',reason:'说明卡片依据'}]}},contentCatalog,'limit-skill-propagation');
  assert.equal(selected(r,'cards').selectedOptional[0].skill,'why');
  r=pass(r,'card-brief');r=patchPlan(r,cardTickets);
  const checked=planCheck(r);assert.deepEqual(checked.errors,[]);
  const selections=checked.resolved.map(t=>({id:t.id,optional:t.skills.selectedOptional,selected:t.skills.selected}));
  assert.equal(selections.every(t=>!t.selected.includes('why')),true);
  r=confirmPlan(r,r.plan.revision,true,profiles);
  assert.equal(activeWorkers(r).every(t=>!receipt(r,t.id).skillPlan.selected.includes('why')),true);
  return {groupChoice:selected(r,'cards').selectedOptional,ticketPlanSelections:selections,attemptSkillPlans:activeWorkers(r).map(t=>({id:t.id,selected:receipt(r,t.id).skillPlan.selected})),cause:'validatePlan 合并 group/ticket 后 proposed.id 被 Ticket ID 覆盖，而 skillsFor 以该 ID 查询配置条件选择；导致组已选条件未继承。不能把预检展示当实际加载。'}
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
test('EXT-13','未知种类被合成定义验证放行且无法派发（数据格式负例）','limitation-confirmed',()=>{
  const w={id:'unsupported-kind',name:'未知类型',rev:'v1',starts:['x'],ends:['x'],nodes:[blankNode('x',{name:'不支持的新类型',kind:'custom-kind',outputArtifact:'回执'})]};
  const pre=resolveConfig(w,contentTeam,profiles,{},contentCatalog);assert.deepEqual(pre.errors,[]);
  const r=advance(newRun(w,'无执行','隔离测试项目',pre.configuration,{id:'limit-kind'}));
  assert.equal(findNode(r,'x').state,'queued');assert.deepEqual(running(r),[]);assert.equal(runStatus(r),'等待资源');
  return {validatorErrors:pre.errors,state:findNode(r,'x').state,runStatus:runStatus(r),expectedFix:'明确节点种类枚举校验 + 拒绝不受支持类型；仅通过配置扩展已支持类型，不任意增加执行语义。UI固定枚举本负例只针对低级数据API。'}
});
test('EXT-14','低层 newRun 不能代替统一启动预检；未检查 errors 可构造错误合成任务','limitation-confirmed',()=>{
  const w=clone(contentWorkflow);w.nodes.find(n=>n.id==='brief').skills='missing-required-method';
  const pre=resolveConfig(w,contentTeam,profiles,{},contentCatalog);assert.ok(pre.errors.some(e=>e.includes('missing-required-method')));
  const r=advance(newRun(w,'禁止真实派发','隔离测试项目',pre.configuration,{id:'limit-bypass'}));
  assert.equal(findNode(r,'brief').state,'running');assert.ok(receipt(r,'brief').skillPlan.missing.includes('missing-required-method'));
  return {preflightErrors:pre.errors,unsafeLowLevelState:findNode(r,'brief').state,expectedFix:'上层 Bot 只调用统一启动入口；该入口必须原子执行配置验证和不可绕过的错误/确认/授权拦截。newRun 是低级合成状态构造器，不是生产 Launch API。'}
});
test('EXT-15','通用评审关卡对篡改目标版本未核验（仅合成状态注入负例）','limitation-confirmed',()=>{
  let r=reviewUntilReviews('limit-target');r=pass(r,'review-maintainability');r=pass(r,'review-behavior');
  const gate=findNode(r,'check');assert.equal(gate.state,'passed');
  const changed=clone(r);const review=findNode(changed,'review-maintainability');const previous=review.result.targetVersion;
  review.result.targetVersion='wrong-version';review.attempts.at(-1).result.targetVersion='wrong-version';
  assert.deepEqual(inspectGate(changed,findNode(changed,'check')),[]);
  return {expectedTarget:previous,alteredTarget:review.result.targetVersion,gateInspectionErrors:[],boundary:'直接篡改合成输入内存；普通 recordOutcome 会从当前 Attempt 生成 targetVersion，不能据此推断真实权限绕过。生产通用评审关卡应校验实际证据目标版本与声明的前置产物一致，不依赖集成版本专属分支。'}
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
const report={schema:1,scope:'P0.6 unchanged synthetic API, no real host/native model/permission or production test',assertionsMatched:cases.length-failures,unexpectedFailures:failures,capabilities:cases.filter(x=>x.assertions==='matched'&&x.classification.startsWith('capability')).length,negativeRejectionCases:cases.filter(x=>x.assertions==='matched'&&x.classification==='negative-rejection').length,confirmedLimitations:cases.filter(x=>x.assertions==='matched'&&x.classification==='limitation-confirmed').length,cases};
fs.writeFileSync(path.join(output,'result.json'),JSON.stringify(report,null,2)+'\n');
for(const [name,data] of Object.entries(traces))fs.writeFileSync(path.join(output,name+'-trace.json'),JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,assertionsMatched:report.assertionsMatched,capabilities:report.capabilities,negativeRejectionCases:report.negativeRejectionCases,confirmedLimitations:report.confirmedLimitations,unexpectedFailures:failures}));
if(failures)process.exit(1);
