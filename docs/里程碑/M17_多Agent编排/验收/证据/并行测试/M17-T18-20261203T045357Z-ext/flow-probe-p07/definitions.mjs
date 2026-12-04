// Data-only examples; imports unchanged P0.6 synthetic fixture API.
import {baseRoles,blankNode,inventories,defaultTeam} from './frozen/m17-fixtures.mjs';
const n=(id,name,role,fields={})=>blankNode(id,{name,roleId:role,outputArtifact:id+'成果',instructions:'完成 '+name+' 并提交当前版本成果。',acceptance:'当前冻结输入与产物齐备',...fields});
const member=(id,roles,effort='high')=>({id,name:id,roleIds:roles,profileId:'codex-demo',modelId:'gpt-demo-v1',skills:'',effort});
export const profiles=inventories.full.profiles;
export const reviewRoles=[{id:'baseline-reader',name:'代码输入整理',skills:'docs'},{id:'quality-reviewer',name:'独立代码质量评审',skills:'review-checklist'},{id:'report-owner',name:'评审报告编写',skills:'technical-writing'}];
export const reviewCatalog=[...baseRoles,...reviewRoles];
export const reviewTeam={id:'team-quality',name:'独立质量评审团队',members:[member('quality-prep',['baseline-reader']),member('quality-review-a',['quality-reviewer'],'max'),member('quality-review-b',['quality-reviewer'],'high'),member('quality-report',['report-owner'])],defaults:{'baseline-reader':'quality-prep','quality-reviewer':'quality-review-a','report-owner':'quality-report'}};
export const reviewOverrides={nodes:{'review-maintainability':'quality-review-a','review-behavior':'quality-review-b'},skillOptions:{'review-behavior':[{skill:'interrogate',reason:'确认已声明的普通业务边界'}]}};
export const reviewWorkflow={id:'data-only-review',name:'独立代码质量评审（示例）',desc:'只读普通代码维护性/业务一致性评审，不含漏洞利用、攻击、修改、发布。',rev:'v1',revisionNumber:1,tag:'自定义',starts:['snapshot'],ends:['report'],outputs:'维护性与业务一致性评审记录',nodes:[
  n('snapshot','梳理给定版本和普通业务契约','baseline-reader',{access:'read',strictRead:true,workspace:'shared',skills:'research',outputArtifact:'普通业务评审基线'}),
  n('review-maintainability','维护性评审','quality-reviewer',{kind:'review',targetProducerId:'snapshot',deps:['snapshot'],access:'read',strictRead:true,workspace:'shared',skills:'code-review · principle-boundary-discipline',outputArtifact:'维护性证据'}),
  n('review-behavior','普通业务一致性评审','quality-reviewer',{kind:'review',targetProducerId:'snapshot',deps:['snapshot'],access:'read',strictRead:true,workspace:'shared',skills:'code-review',optionalSkills:'interrogate',outputArtifact:'普通业务一致性证据'}),
  n('check','宿主汇核独立评审',null,{kind:'quality',deps:['review-maintainability','review-behavior'],outputArtifact:'评审关卡收据',gate:{policy:'independent-sessions',distinctMembers:true,reviewIds:['review-maintainability','review-behavior'],testIds:[]}}),
  n('report','汇总只读评审意见','report-owner',{kind:'delivery',deps:['snapshot','check'],skills:'technical-writing',outputArtifact:'代码质量评审报告',access:'read',strictRead:true,workspace:'shared'})
]};
export const contentRoles=[{id:'brief-planner',name:'选题与资料',skills:'docs'},{id:'content-writer',name:'文档撰写',skills:'technical-writing'},{id:'content-reviewer',name:'内容复核',skills:'review-checklist'},{id:'content-delivery',name:'内容交付',skills:'docs'}];
export const contentCatalog=[...baseRoles,...contentRoles];
export const contentTeam={id:'team-content',name:'知识简报编辑团队',members:[member('content-brief',['brief-planner']),member('content-writer',['content-writer']),member('content-review-a',['content-reviewer'],'max'),member('content-review-b',['content-reviewer'],'high'),member('content-delivery',['content-delivery'])],defaults:{'brief-planner':'content-brief','content-writer':'content-writer','content-reviewer':'content-review-a','content-delivery':'content-delivery'}};
export const contentOverrides={nodes:{'fact-check':'content-review-a','style-check':'content-review-b'},skillOptions:{outline:[{skill:'why',reason:'说明取舍依据'}]}};
export const contentWorkflow={id:'data-only-content',name:'社区图书馆知识简报（示例）',desc:'利用本地给定资料写作、事实和风格独立复核，不发布、不外发。',rev:'v1',revisionNumber:1,tag:'自定义',starts:['brief','sources'],ends:['deliver'],outputs:'简报和复核记录',nodes:[
  n('brief','梳理读者问题','brief-planner',{access:'read',strictRead:true,workspace:'shared',skills:'grilling',outputArtifact:'读者问题单'}),
  n('sources','整理给定资料','brief-planner',{access:'read',strictRead:true,workspace:'shared',skills:'research',outputArtifact:'资料索引'}),
  n('outline','拟提纲','brief-planner',{deps:['brief','sources'],skills:'docs',optionalSkills:'why',outputArtifact:'编辑提纲'}),
  n('approve','确认提纲',null,{kind:'decision',deps:['outline'],outputArtifact:'编辑确认'}),
  n('write','撰写图书馆知识简报','content-writer',{deps:['approve','sources'],skills:'technical-writing',outputArtifact:'简报稿件'}),
  n('fact-check','抽查文中事实','content-reviewer',{kind:'review',targetProducerId:'write',deps:['write','sources'],access:'read',strictRead:true,workspace:'shared',skills:'research · review-checklist',outputArtifact:'事实复核报告'}),
  n('style-check','检查可读性与已定范围','content-reviewer',{kind:'review',targetProducerId:'write',deps:['write','approve'],access:'read',strictRead:true,workspace:'shared',skills:'review-checklist',outputArtifact:'编辑复核报告'}),
  n('check','核实当前稿件的复核记录',null,{kind:'quality',deps:['fact-check','style-check'],outputArtifact:'编辑检查收据',gate:{policy:'independent-sessions',distinctMembers:true,reviewIds:['fact-check','style-check'],testIds:[]}}),
  n('deliver','整理简报与复核报告','content-delivery',{kind:'delivery',deps:['check','write'],skills:'docs',outputArtifact:'已复核简报',access:'read',strictRead:true,workspace:'shared'})
]};
export const groupWorkflow={id:'data-only-content-group',name:'图书馆问答卡片制作（合成动态组验证）',desc:'分工制作卡片资料，不外发。',rev:'v1',revisionNumber:1,tag:'自定义',starts:['card-brief'],ends:['card-deliver'],nodes:[
  n('card-brief','梳理问答设计','brief-planner',{skills:'docs',outputArtifact:'问题规范'}),
  n('cards','卡片制作组','content-writer',{kind:'group',deps:['card-brief'],skills:'technical-writing',optionalSkills:'why',outputArtifact:'卡片制作组成果',ticketArtifact:'卡片成果'}),
  n('card-deliver','汇总问答卡片','content-delivery',{kind:'delivery',deps:['cards'],skills:'docs',outputArtifact:'成套问答卡片',access:'read',strictRead:true,workspace:'shared'})
]};
export const cardTickets=[
  {id:'a',name:'开放时间卡片',instructions:'根据给定资料制作开放时间卡片',acceptance:'一张可审查卡片',deps:[],memberId:'content-writer',roleId:'content-writer'},
  {id:'b',name:'借阅规则卡片',instructions:'根据给定资料制作借阅规则卡片',acceptance:'一张可审查卡片',deps:[],memberId:'content-writer',roleId:'content-writer'},
  {id:'c',name:'卡片目录',instructions:'使用前两张卡片的冻结成果制作目录',acceptance:'目录引用两个当前卡片版本',deps:['a','b'],memberId:'content-writer',roleId:'content-writer'}
];
