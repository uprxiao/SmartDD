// B0.12 design-only fixtures; no users, tools, provider execution or permissions.
// A proposed sample planner emits scope, dependencies, target versions and role assignments.
// The existing prototype host validates and simulates these; production must use actual LLM plans.
import {blankNode} from './m17-fixtures.mjs';
const clone=x=>structuredClone(x);
export const B12='B0.12';
export const defaultB12Rules=(team,software)=>({
 revision:1,kind:software?'software':'generic',
 independentReviewerId:software?(team.defaults.spec??''):'',
 coverageReviewerId:software?(team.defaults.product??''):'',
 bugReviewEnabled:false,bugReviewerId:software?(team.defaults.spec??''):'',
 // Generic team can bind a role-independent producer and reviewer per delivered artifact.
 documentReviewEnabled:false,documentProducerId:'',documentReviewerId:'',
});
export const b12RuleLabel=(team,id)=>team.members.find(m=>m.id===id)?.name??'未配置有效成员';
export const b12Cases={
 feature:{title:'新增待办事项状态筛选',label:'普通新功能',description:'需求、QA 用例、产品覆盖复核、实现与双维评审，再独立测试'},
 architecture:{title:'设计并实现本地草稿保存架构',label:'架构参与',description:'主架实际验证方案，独立架构师评审设计及实现'},
 bug:{title:'普通 Bug：修复待办事项计数偏差（已确认规则、范围不变）',label:'已确认普通 Bug',description:'真实复现 → 有界修复与自测 → 按配置是否独立代码评审 → QA 复测（合成流程示例）'},
 document:{title:'整理项目说明文档',label:'自建团队成果',description:'按当前团队角色及成果复核规则'},
 read:{title:'查看项目进度（仅查看，不修改）',label:'只读查询',description:'不触发软件质量门'}
};
// Synthetic scenario recognition only. Never infer actual bug exemption from a free-text claim in product.
export function b12Scenario(team,goal){
 if(/^查看项目进度（仅查看，不修改）$/.test(goal.trim()))return 'read';
 if(team.b12Rules?.kind!=='software')return 'document';
 if(goal.trim()===b12Cases.bug.title)return 'bug';
 if(team.members.find(m=>m.id===team.managerId)?.workflow?.research==='always'||/架构|跨模块|重构|多模块/.test(goal))return 'architecture';
 return 'feature';
}
export function buildB12Plan(team,goal,overrides={}){
 const rules=clone(team.b12Rules),scenario=b12Scenario(team,goal),nodes=[],errors=[],selections=clone(overrides);
 selections.nodes={...(selections.nodes??{})};selections.roles={...(selections.roles??{})};
 const role=(id)=>team.members.find(m=>m.id===id)?.roleIds[0];
 function requiredRole(roleKey,label){
  const member=team.members.find(m=>m.id===team.defaults?.[roleKey]&&m.roleIds.includes(roleKey));
  if(!member)errors.push(label+'：缺少有效项目成员或配置角色，不自动替代');
  return member?.id??'';
 }
 const lead=team.managerId;
 const add=(id,name,memberId,deps,extra={})=>{
  const member=team.members.find(m=>m.id===memberId);
  if(!member&&extra.kind!=='quality')errors.push(name+'：未绑定有效成员');
  const node=blankNode(id,{name,roleId:member?role(memberId):extra.kind==='quality'?null:'lead',deps,
    outputArtifact:extra.outputArtifact??name+'记录',instructions:extra.instructions??name+'；按已确认范围，提交当前版本及证据。',
    acceptance:extra.acceptance??'当前可核对版本及符合本次合同的证据',...extra});
  if(member)selections.nodes[id]=member.id;
  nodes.push(node);return node;
 };
 const review=(id,name,reviewerId,producer,extraDeps=[],dimensions=[])=>{
  const authorId=selections.nodes[producer];
  if(!reviewerId||reviewerId===authorId||!team.members.some(m=>m.id===reviewerId))
   errors.push(name+'：须指定另一位有效独立 Bot，禁止作者自审');
  return add(id,name,reviewerId,[...new Set([...extraDeps,producer])],{
   kind:'review',targetProducerId:producer,dualProducerId:producer,projectReview:true,configuredReviewerId:reviewerId,
   access:'read',strictRead:false,workspace:'shared',skills:id==='coverage'?'principle-test-behavior-not-implementation':'code-review',dimensions,b12TargetOnly:true,
   instructions:'独立读取当前授权资料、规格和目标版本，不改原件；'+(dimensions.length?'分别给出 '+dimensions.join('、')+' 判决；':'核对当前成果；')+'反馈原作者并核新版。权限能力仅合成示意，正式宿主须验证。',
   acceptance:dimensions.length?dimensions.join('、')+'均通过同一当版，并有独立判决':'当前目标版本独立复核通过'});
 };
 const gate=(id,name,deps,reviewIds=[],testIds=[])=>add(id,name,null,deps,{
  kind:'quality',roleId:null,b12Gate:true,access:'read',workspace:'shared',gate:{policy:'independent-sessions',reviewIds,testIds},
  instructions:'宿主核对当前版、角色、尝试与必要真实证据；不以人工或模型文本自行通过。'});
 const gates=[];
 const addView=(id,label,nodeId,details,applicabilityDeps=[])=>gates.push({id,label,nodeId,details,applicabilityDeps});
 const finish=deps=>add('deliver','负责人核对并交付',lead,deps,{kind:'delivery',access:'read',workspace:'shared',instructions:'核对当前适用质量门、实际测试和未证项，独立专业结果与作者自测分别汇报。'});
 if(scenario==='read'){
  add('query','核对项目进度',lead,[],{access:'read',workspace:'shared'});finish(['query']);
  addView('software','软件专项质量门',null,'只读事项，无代码或受管软件成果；按本工作合同核对结果。');
 }else if(scenario==='document'){
  const author=rules.documentProducerId||team.members.find(m=>m.id!==lead&&m.id!==rules.documentReviewerId)?.id||lead;
  add('scope','确认交付目标与验收标准',lead,[],{access:'read',workspace:'shared'});
  add('document','整理当前文档成果',author,['scope']);
  const owner=team.members.find(m=>m.id===author);
  if(rules.documentReviewEnabled||owner?.review?.enabled){
   const reviewer=rules.documentReviewEnabled?rules.documentReviewerId:owner.review.reviewerId;
   if(rules.documentReviewEnabled&&owner?.review?.enabled&&owner.review.reviewerId!==reviewer)errors.push('同一成果存在冲突复核配置；需明确本次独立成员');
   review('document-review','独立成果复核',reviewer,'document',['scope'],['事实与内容符合性']);
   gate('document-gate','当前成果门',['document','document-review'],['document-review']);
   addView('document','独立成果复核','document-gate','通用条件门：当前文档成果。');finish(['document-gate']);
  }else{addView('document','额外文档复核',null,'本团队未启用额外文档复核规则。');finish(['document']);}
  addView('software','软件专项质量门',null,'自建团队不默认套用研发岗位或代码、QA 门。');
 }else{
  const dev=requiredRole('developer','研发工程师'),qa=requiredRole('tester','测试工程师');
  if(dev&&dev===qa)errors.push('作者与独立 QA 必须是不同成员');
  const product=rules.coverageReviewerId;
  if(!team.members.some(m=>m.id===product&&m.roleIds.includes('product'))||product===qa)errors.push('QA 用例覆盖：缺少另一位有效产品经理');
  if(scenario!=='bug'){
   add('scope','确认业务规格与验收项',product,[],{skills:'grilling · domain-modeling'});
   add('test-plan','QA 独立设计用例',qa,['scope'],{skills:'principle-test-behavior-not-implementation',access:'read',workspace:'shared'});
   review('coverage','产品复核 QA 业务覆盖',product,'test-plan',['scope'],['业务覆盖及可判定预期']);
   gate('coverage-gate','当前用例覆盖门',['test-plan','coverage'],['coverage']);
   addView('coverage','QA 独立用例 / 产品覆盖复核','coverage-gate','产品复核业务覆盖，不能代替 QA 执行。');
   let designDeps=['scope'];
   if(scenario==='architecture'){
    const architect=requiredRole('architect','主架构师');
    if(!team.members.some(m=>m.id===rules.independentReviewerId&&m.roleIds.includes('spec'))||architect===rules.independentReviewerId)errors.push('主架构参与强制绑定：缺少另一位有效独立架构师');
    add('design','主架构技术验证与方案',architect,['scope'],{skills:'research · architect',outputArtifact:'技术方案与实际验证记录（示例）'});
    review('design-review','独立架构师 · 设计评审',rules.independentReviewerId,'design',['scope'],['技术方案、验证与业务约束']);
    gate('design-gate','当前方案质量门',['design','design-review'],['design-review']);
    addView('architecture','主架 / 独架绑定门','design-gate','同一指定独立架构师，设计先审；当前版通过方可打开依赖实现。');designDeps.push('design-gate');
   }else addView('architecture','主架 / 独架设计门',null,'本次无需主架架构设计，不虚构架构任务；实现独立评审仍必需。');
   add('work','研发实现与作者自测',dev,designDeps,{skills:'implement · tdd',outputArtifact:'当前代码及作者自测（非独立 QA）'});
   if(!team.members.some(m=>m.id===rules.independentReviewerId&&m.roleIds.includes('spec')))errors.push('新功能实现：缺少有效独立架构师');
   review('implementation-review','独立架构师 · 代码实现双维评审',rules.independentReviewerId,'work',[...designDeps,'scope'],['架构 / 工程质量','业务实现符合性']);
   gate('implementation-gate','当前实现评审门',['work','implementation-review'],['implementation-review']);
   addView('implementation','当版实现 · 工程及业务双维','implementation-gate','两维同一独立架构师、同一当前代码；评审通过不是软件验收。');
   add('test','QA 独立实际验收（合成视图）',qa,['work','implementation-gate','coverage-gate'],{skills:'principle-prove-it-works',evidenceKind:'test',targetProducerId:'work',access:'read',workspace:'shared',outputArtifact:'独立测试证据'});
   gate('acceptance-gate','当前实际验收门',['test','implementation-gate','coverage-gate'],[],['test']);addView('acceptance','QA 独立执行','acceptance-gate','通过独立评审与覆盖门后执行；不等同作者自测。');
   finish(['acceptance-gate']);
  }else{
   add('repro','QA 复现与记录原始失败',qa,[],{skills:'diagnosing-bugs',outputArtifact:'旧版 red 证据与复测用例',instructions:'仅此合成样本已确认规则、范围不变；记录真实复现与冻结原件，不由文案自动决定豁免。'});
   review('coverage','产品复核复测业务覆盖',product,'repro',[],['旧失败与影响回归覆盖']);
   gate('coverage-gate','当前复测覆盖门',['repro','coverage'],['coverage']);
   addView('coverage','复现 / 复测用例覆盖','coverage-gate','保留原始失败；产品复核受影响业务用例。');
   add('work','研发有界修复及作者自测',dev,['repro','coverage-gate'],{skills:'implement · principle-fix-root-causes',outputArtifact:'独立修复版及作者自测记录'});
   const testDeps=['work','coverage-gate'];
   if(rules.bugReviewEnabled){
    const reviewer=team.members.find(m=>m.id===rules.bugReviewerId);
    if(!reviewer||reviewer.id===qa||!(reviewer.roleIds.includes('spec')||String(reviewer.skills).split(' · ').includes('code-review')))errors.push('普通 Bug：缺少有实现评审能力的另一位 Bot（QA 不代替实现评审）');
    review('implementation-review','指定 Bot · 普通 Bug 修复评审',rules.bugReviewerId,'work',['repro','coverage-gate'],['修复范围与实现符合性']);
    gate('implementation-gate','当前 Bug 实现评审门',['work','implementation-review'],['implementation-review']);
    testDeps.push('implementation-gate');addView('implementation','普通 Bug 可配置独立评审','implementation-gate','开启规则，当前修复版须通过另一位指定 Bot 评审。');
   }else addView('implementation','普通 Bug 可配置独立评审',null,'配置默认免额外实现评审；仅原复现、当版有界修复、自测与覆盖门均有当前证据后，才登记 NOT_REQUIRED。非 PASS，QA 复测仍必需。',['repro','coverage-gate','work']);
   addView('architecture','主架 / 独架设计门',null,'本次已确认普通 Bug 不触发架构设计。范围不明需重新确认。');
   add('test','QA 原失败复验及回归（合成视图）',qa,testDeps,{skills:'principle-prove-it-works',evidenceKind:'test',targetProducerId:'work',access:'read',workspace:'shared',outputArtifact:'新版 Green 与影响回归证据'});
   gate('acceptance-gate','当前修复独立复测门',['test',...testDeps],[],['test']);addView('acceptance','独立 QA 复测','acceptance-gate','旧 red 与新 green 分开保留，不以免审代验收。');finish(['acceptance-gate']);
  }
 }
 // Apply separately configured generic producer bindings to custom Work, not the software seed.
 const starts=nodes.filter(n=>!n.deps.length).map(n=>n.id),ends=nodes.filter(n=>!nodes.some(m=>m.deps.includes(n.id))).map(n=>n.id);
 const definition={id:'b12-plan-'+scenario,rev:'规则 R'+rules.revision+' · 计划 R1',revisionNumber:rules.revision,
  name:'本次动态协作计划（合成）',goal,desc:'由预先标明的合成规划样本产生，不是生产固定 DAG。',
  starts,ends,nodes,limits:clone(team.policy.limits),botFirstV11:true,botFirstV12:true,
  b12:{rules,scenario,gates,planRevision:1},
  adaptive:{complexity:scenario,confirmPlan:false,autoRework:true,included:nodes.map(n=>n.id),skipped:[]}};
 return {definition,overrides:selections,errors:[...new Set(errors)]};
}

// View-only projection of the existing synthetic run. Does not advance or authorize work.
export function projectB12Gates(run){
 const nodes=run.nodes;
 const byId=id=>nodes.find(n=>n.id===id);
 const dependency=(id,seen=new Set())=>{
  if(seen.has(id))return null;
  seen.add(id);const n=byId(id);if(!n)return null;
  if(['failed','unknown','stopped'].includes(n.state))return n;
  return n.deps.map(d=>dependency(d,seen)).find(Boolean)??null;
 };
 return (run.definition.b12?.gates??[]).map(g=>{
  if(!g.nodeId){
   const deps=g.applicabilityDeps??[],block=deps.map(d=>dependency(d)).find(Boolean);
   if(deps.some(d=>byId(d)?.state!=='passed'))return {...g,state:block?'BLOCKED':'NOT_EXECUTED',tone:block?'failed':'pending',reason:block?'未能核定免审：'+block.name:'配置默认免审；当版复现、修复、自测及覆盖事实待核。'};
   return {...g,state:'NOT_REQUIRED',tone:'pending',reason:deps.length?'当前冻结规则及合成复现、修复、自测及覆盖事实核定不适用；不计 PASS。':'当前冻结规则不适用；不计 PASS。'};
  }
  const n=byId(g.nodeId),block=n?.deps.map(d=>dependency(d)).find(Boolean);
  const state=n?.state==='passed'?'PASS':n?.state==='failed'?'FAIL':block?'BLOCKED':'NOT_EXECUTED';
  return {...g,state,tone:state==='PASS'?'passed':state==='FAIL'||state==='BLOCKED'?'failed':'pending',
    reason:state==='PASS'?'当前合成凭据齐备，不是真实产品验收。':state==='FAIL'?'当前关卡检查失败。':block?'前置 '+block.name+' · '+({failed:'未通过',unknown:'原结果待核实',stopped:'已停止'}[block.state]):'尚无当版关卡结论。',
    evidence:n?.result?.artifactVersion??null,attempts:n?.attempts.length??0,
    deps:n?.deps.map(id=>({id,name:byId(id)?.name,state:byId(id)?.state}))??[]};
 });
}
