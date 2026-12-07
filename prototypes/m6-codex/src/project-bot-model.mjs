// D10 Bot-first synthetic configuration. No actual model, permission or file changes.
import {botDefinitions,teamTemplates,instantiateTeam,adaptiveDefinition,materializeProjectBotPlan,profiles as historicalProfiles} from './project-team-model.mjs';
const cp=x=>structuredClone(x);
const date1='2026-12-03T09:30:00+08:00',date2='2026-12-04T09:15:28+08:00';
export const versionLabel=(revision,at)=>'v'+(revision??1)+(at?' · '+new Date(at).toLocaleString('sv-SE',{hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Singapore'})+' (UTC+8)':'');
export const versionGap=(member,definition)=>Math.max(0,(definition?.revision??member.definitionRevision)-member.definitionRevision);
export const sameBot=(a,b)=>botFields.every(k=>JSON.stringify(k==='skills'?(typeof a[k]==='string'?a[k].split(' · ').filter(Boolean):a[k]??[]):a[k]??null)===JSON.stringify(k==='skills'?(typeof b[k]==='string'?b[k].split(' · ').filter(Boolean):b[k]??[]):b[k]??null));
export const botFields=['name','description','avatar','roleIds','profileId','modelId','effort','skills','soul','sop','workflow','review'];
const methods={
 lead:['grilling','to-spec','to-tickets','principle-sequence-verifiable-units','retro'],
 product:['grilling','domain-modeling','prototype','technical-writing'],
 architect:['research','architect','principle-boundary-discipline','blast-radius'],
 developer:['implement','tdd','principle-fix-root-causes'],
 tester:['principle-test-behavior-not-implementation','principle-prove-it-works','test-evidence'],
 spec:['code-review','interrogate','principle-boundary-discipline'],
 standard:['code-review','review-checklist'], 'doc-author':['technical-writing'],deployment:['project-verification']
};
const duties={
 lead:['理解业务目标、主动澄清与用户对齐需求，组织专业成员协作、统筹计划、异常和最终交付。','1. 阅读用户目标、附件和项目规则，使用 grilling 澄清真正未决的问题。\n2. 按需委派产品经理整理需求、业务逻辑及原型；提交用户确认。\n3. 根据已确认基线、能力目录和复杂程度拟定计划、分工和验收标准。\n4. 确认后按依赖推进，成员直接交接、独立评审及有界返工。\n5. 汇总当前成果、验收证据、限制；未授权的范围变更或发布须另行请求。'],
 product:['理解和梳理业务需求、设计交互与原型，识别歧义，负责需求成果交接。','1. 阅读用户目标与现有产品资料，主动澄清歧义。\n2. 分析场景、边界、交互状态及验收标准。\n3. 形成需求文档和必要的可交互原型。\n4. 向负责人交付版本化成果；根据意见迭代，用户确认后交给下游。'],
 architect:['技术可行性、架构设计、接口与数据契约及验证路径。','1. 阅读确认的需求和项目约束。\n2. 按影响调研与验证可行性，形成方案和取舍。\n3. 提交版本化方案、边界、风险与证据，由独立 Bot 复审。\n4. 处理评审反馈后交接研发及测试。'],
 developer:['按已确认规格完成授权范围内的实现、自测和缺陷修复。','1. 核对任务交接、冻结规格、依赖与项目规范。\n2. 实现并完成相关单元测试和回归。\n3. 提交变更、测试证据与风险说明。\n4. 响应独立评审和测试反馈，修改后重新交接。'],
 tester:['独立设计测试用例、验证功能及集成版本、报告问题。','1. 根据需求与规格设计可判定用例。\n2. 对当前产物及版本执行适用测试。\n3. 收集证据，定位异常并交回原执行者。\n4. 复验当前版本，记录实际通过、失败和未执行项。'],
 spec:['对方案或实现进行独立规格与架构评审，不代替生产者修订。','1. 独立阅读当前规格、产物与证据。\n2. 按验收合同定位问题，说明严重程度和可验证依据。\n3. 反馈生产者，复审修订版本；不把旧证据当作通过。'],
 standard:['独立核对工程规范和实现质量。','1. 核对当前变更与工程约定。\n2. 给出可定位的质量问题和修改建议。\n3. 独立复审当前版本并登记证据。'],
 'doc-author':['整理、撰写和修订项目文档。','核对目标和来源，撰写清晰且版本化的文档，交付审校并根据反馈修订。'],
 deployment:['在明确授权范围内准备部署说明与环境验证，不自动发布。','核对环境与发布授权，准备检查清单及结果证据；实际外部操作另行授权。']
};
export const defaultWorkflow={research:'complex',prototype:true,validation:true,allowSoloChange:true,reviewMode:'different-models',maxWorkers:4,maxRework:2};
// D18: confirmed host limits and recommended offerings, represented by synthetic IDs only.
// Keep legacy m17 inventories and pre-D11 replay untouched; this list is not live profile discovery.
export const currentBotLimits=Object.freeze({maxRetries:1,maxRework:3,maxMemberActive:1});
const verifiedDemoProfiles={
 'gemini-demo':{name:'Antigravity·MH · 推荐示例',model:'gemini-demo-v1',label:'gemini-4-hydrogen（示例）'},
 'claude-demo':{name:'CC·MH · 推荐示例',model:'opus-demo-v1',label:'claude-opus-5-5（示例）'},
 'coding-demo':{name:'Claude Code · DeepSeek · 推荐示例',model:'deepseek-demo-v1',label:'DeepSeek-V4.1-Flash（示例）'},
 'codex-demo':{name:'Codex·MH · 推荐示例',model:'gpt-demo-v1',label:'gpt-6.1-sol（示例）'}
};
export const botPreviewProfiles=historicalProfiles.map(p=>{
 const v=verifiedDemoProfiles[p.id];
 return v?{...p,name:v.name,models:p.models.filter(m=>m.id===v.model).map(m=>({...m,label:v.label}))}:p;
});
export function botFirstDefinitions(){
 const base=botDefinitions().map(d=>{const role=d.roleIds[0];return {...d,updatedAt:date1,description:duties[role]?.[0]??d.description,sop:duties[role]?.[1]??d.sop,soul:'我是'+d.name+'。以可核对事实、清晰交接和项目授权为边界，主动协作，不冒充已验证结果。',skills:methods[role]??d.skills,...(role==='lead'?{workflow:cp(defaultWorkflow)}:{}),...(role==='architect'?{review:{enabled:true,roleId:'spec',policy:'different-models'}}:role==='developer'?{review:{enabled:true,roleId:'spec',policy:'independent-sessions'}}:{})}});
 const lead=base.find(d=>d.roleIds.includes('lead'));
 const docs={...lead,id:'def-docs-lead',name:'文档负责人',description:'澄清文档需求，协调撰写与独立审校，汇总交付。',sop:'澄清文档目标与读者 → 确认内容边界 → 委派撰写 → 独立审校 → 返工复审 → 汇报。',workflow:{...defaultWorkflow,prototype:false,research:'optional',kind:'docs'}};
 return [...base,docs];
}
export function botFirstTemplates(){
 return teamTemplates().map(t=>({...t,flowIds:[],gates:[],definitionIds:t.id==='tt-docs'?t.definitionIds.map(id=>id==='def-member-lead'?'def-docs-lead':id):t.definitionIds,managerDef:t.id==='tt-docs'?'def-docs-lead':t.managerDef}));
}
export function attachVersion(member,definition){
 return {...member,definitionAt:definition.updatedAt,instanceRevision:1,instanceAt:definition.updatedAt,workflow:cp(member.workflow??definition.workflow??null),review:cp(member.review??definition.review??null),instanceHistory:[]};
}
export function upgradeBot(member,definition){
 if(!definition||definition.id!==member.definitionId||versionGap(member,definition)<1)return member;
 const next={...member};
 for(const k of botFields)next[k]=cp(definition[k]);
 // An explicit update replaces template-derived settings, but private identity/history and memory remain.
 next.skills=(definition.skills??[]).join(' · ');
 return {...next,id:member.id,definitionId:member.definitionId,definitionRevision:definition.revision,definitionAt:definition.updatedAt,instanceRevision:(member.instanceRevision??1)+1,instanceAt:new Date().toISOString(),instanceHistory:[{revision:member.instanceRevision??1,at:member.instanceAt,sourceRevision:member.definitionRevision,sourceAt:member.definitionAt,reason:'模板升级'},...(member.instanceHistory??[])]};
}
export function reviseBotInstance(member,before=member){return {...member,instanceRevision:(before.instanceRevision??1)+1,instanceAt:new Date().toISOString(),instanceHistory:[{revision:before.instanceRevision??1,at:before.instanceAt,sourceRevision:before.definitionRevision,sourceAt:before.definitionAt,reason:'实例编辑'},...(before.instanceHistory??[])]}}
export function botFirstTeam(project,template,definitions,id){
 const team=instantiateTeam(project,template,definitions,id);
 return refreshTeamPolicy({...team,botFirst:true,flowIds:[],gates:[],members:team.members.map((m,i)=>attachVersion({...m,workflow:template.memberConfigs?.[i]?.workflow,review:template.memberConfigs?.[i]?.review},definitions.find(d=>d.id===m.definitionId)))});
}
export function refreshTeamPolicy(team){
 if(!team.botFirst)return team;
 const manager=team.members.find(m=>m.id===team.managerId);
 const settings=manager?.workflow??defaultWorkflow;
 const basePolicy=teamTemplates().find(t=>t.id===(settings.kind==='docs'?'tt-docs':'tt-dev')).policy;
 let stages=cp(basePolicy.stages);
 if(stages.some(s=>s.id==='design')){
  stages=stages.map(s=>s.id==='design'?{...s,when:settings.research}:s.id==='scope'?{...s,node:{...s.node,name:'确认需求交接',instructions:'按照用户已确认的需求、原型与业务范围完成交接，不重复请求用户确认。'}}:s);
 }
 if(stages.some(s=>s.id==='design')){
  stages=stages.filter(s=>s.id!=='test-plan').map(s=>({...s,node:{...s.node,deps:s.node.deps.filter(d=>d!=='test-plan')}}));
  if(settings.validation!==false){
   const scope=stages.find(s=>s.id==='scope').node;
   const testPlan={id:'test-plan',when:'normal',locked:false,node:{...scope,id:'test-plan',name:'测试用例设计',roleId:'tester',deps:['scope','design'],skills:'principle-test-behavior-not-implementation',instructions:'基于已确认需求和必要方案，准备可判定用例与验收路径。',outputArtifact:'测试用例',acceptance:'用例和预期可核对，关联需求。'}};
   stages.splice(stages.findIndex(s=>s.id==='work'),0,testPlan);
   stages=stages.map(s=>['work','group'].includes(s.id)?{...s,node:{...s.node,deps:[...s.node.deps,'test-plan']}}:s);
  }
 }
 // User-facing configuration lives on the responsible Bot and producer review settings.
 const rules=team.botFirstV11?[]:stages.filter(s=>s.node.kind==='work'&&!['solo','solo-change'].includes(s.when)).flatMap(s=>{
  const m=team.members.find(x=>x.id===team.defaults[s.node.roleId]),r=m?.review;
  if(s.id==='work'||s.id==='group')return []; // final independent reviews already required by the recipe
  return r?.enabled?[{stageId:s.id,roleId:r.roleId,policy:r.policy,enabled:true}]:[];
 });
 stages=stages.map(s=>['review','review-complex'].includes(s.id)?{...s,node:{...s.node,roleId:(!team.botFirstV11?team.members.find(m=>m.id===team.defaults.developer)?.review?.roleId:null)??s.node.roleId}}:s);
 const strict=!team.botFirstV11&&team.members.find(m=>m.id===team.defaults.developer)?.review?.policy==='different-models';
 if(strict)stages=stages.map(s=>s.id==='gate-simple'||s.id==='gate-complex'?{...s,node:{...s.node,gate:{...s.node.gate,policy:'different-models'}}}:s);
 // Restore default final-review policy when updating reviewer settings.
 if(!strict)stages=stages.map(s=>s.id==='gate-simple'||s.id==='gate-complex'?{...s,node:{...s.node,gate:{...s.node.gate,policy:'independent-sessions'}}}:s);
 return {...team,gates:[],flowIds:[],policy:{...basePolicy,stages,reviewRules:rules,allowSoloChange:!!settings.allowSoloChange,confirmPlan:false,autoRework:true,revision:team.revision,limits:{...basePolicy.limits,maxWorkers:settings.maxWorkers??4,maxRework:team.botFirstV11?currentBotLimits.maxRework:settings.maxRework??2,...(team.botFirstV11?{maxRetries:currentBotLimits.maxRetries}:{})}}};
}
export function draftPlan(team,goal){
 const base=adaptiveDefinition(team.policy,goal),x=team.botFirstV11?materializeProjectBotPlan(base,team):{definition:base,overrides:{nodes:{}}};
 return x.definition.nodes.map(n=>({id:n.id,name:n.name,kind:n.kind,roleId:n.roleId,phaseId:n.phaseId,member:team.members.find(m=>m.id===(x.overrides.nodes[n.id]??team.defaults[n.roleId]))?.name??'系统检查',deps:n.deps}));
}
export const clarificationQuestions=[
 '先确认一下：这次工作的目标、预期交付物是什么？有哪些必须保留的现有行为或不包含的范围？',
 '明白。还有哪些具体业务规则、交互要求或验收标准？可以补充 PRD、原型或文字说明。'
];
export function newClarification(id,goal,projectId,attachments=[]){
 return {id,projectId,title:goal,origin:'group',runId:null,draft:{goal,stage:'clarifying',round:0,notes:[],attachments:[...attachments],revision:1,updatedAt:Date.now()}};
}
export function answerClarification(task,text,attachments=[]){
 const draft=task.draft;if(!draft||task.runId)return task;
 return {...task,draft:{...draft,round:draft.round+1,notes:[...draft.notes,text].filter(Boolean),attachments:[...draft.attachments,...attachments],revision:draft.revision+1,stage:draft.round>=1?'awaiting-confirmation':'clarifying',updatedAt:Date.now()}};
}
export function confirmedGoal(task){
 return [task.draft.goal,...task.draft.notes.map(t=>'补充：'+t),task.draft.attachments.length?'参考附件（仅合成名称）：'+task.draft.attachments.join('、'):null].filter(Boolean).join('\n');
}

// D11: the reusable template has no project review relationship.
// A project instance binds the specific other Bot; this configuration does not follow template upgrades.
// Current product seed: exactly the software development team. The D10/older
// botFirst* fixtures above are retained for history and extension regression, not
// exposed as official templates by the current Bot library.
export function botLibraryTemplates(){
 return botFirstTemplates().filter(t=>t.id==='tt-dev').map(t=>({...t,description:t.description+' 当前阵容与默认复核映射待评审。'}));
}
export function botLibraryDefinitions(){
 const memberIds=new Set(botLibraryTemplates().flatMap(t=>t.definitionIds));
 return botFirstDefinitions().filter(d=>memberIds.has(d.id)).map(({review,...d})=>{
  // Retain the confirmed historical offering example for the standards reviewer.
  // The final lineup, model/effort and review presets are still under review.
  if(d.id==='def-member-standard')d={...d,profileId:'coding-demo',modelId:'deepseek-demo-v1'};
  // These three former fixture names are host/project contracts, not independently installed Skills.
  const placeholder=['test-evidence','review-checklist','project-verification'];
  d={...d,skills:(d.skills??[]).filter(n=>!placeholder.includes(n))};
  if(d.roleIds.includes('lead'))d={...d,workflow:{...d.workflow,maxRework:currentBotLimits.maxRework}};
  return d;
 });
}
export function projectBotTeam(project,template,definitions,id,{demo=false}={}){
 let t=botFirstTeam(project,template,definitions,id);
 const candidate=t.members.find(m=>m.roleIds.includes('spec'));
 if(demo&&candidate)t={...t,members:t.members.map(m=>m.id!==candidate.id&&m.roleIds.some(r=>['developer','architect'].includes(r))?{...m,review:{enabled:true,reviewerId:candidate.id}}:m)};
 // Only the old demo illustrates the D19 A→B relation. The approved principle
 // of official-team reviewer defaults awaits the specific slot map, so this
 // preview does not silently freeze a new mapping. Copies never import IDs.
 if(!demo)t={...t,members:t.members.map(m=>({...m,review:null}))};
 return refreshTeamPolicy({...t,botFirstV11:true});
}
export function projectBotUpgrade(member,definition){
 const next=upgradeBot(member,definition);
 return next===member?member:{...next,review:cp(member.review??null)};
}
export const projectReviewTarget=(team,producer)=>producer?.review?.enabled?team.members.find(m=>m.id===producer.review.reviewerId&&m.id!==producer.id):null;
