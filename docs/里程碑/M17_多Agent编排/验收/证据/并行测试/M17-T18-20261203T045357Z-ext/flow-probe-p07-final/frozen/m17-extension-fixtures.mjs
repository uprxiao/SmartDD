// D07: explicit data-only demonstration configurations, not additional official templates.
import {blankNode} from './m17-fixtures.mjs';
const n=(id,name,roleId,deps,fields)=>blankNode(id,{name,roleId,deps,...fields});
export function extensionExamples(){
  const docsRole={id:'doc-author',name:'文档作者',skills:'technical-writing'};
  const docsTeam={id:'team-docs-demo',name:'文档交付团队（扩展示例）',members:[
    {id:'member-doc-lead',name:'文档协调员',roleIds:['lead'],profileId:'gemini-demo',modelId:'gemini-demo-v1',skills:''},
    {id:'member-doc-author',name:'文档作者',roleIds:['doc-author'],profileId:'claude-demo',modelId:'opus-demo-v1',skills:'technical-writing'},
    {id:'member-doc-review',name:'独立文档评审',roleIds:['spec'],profileId:'codex-demo',modelId:'gpt-demo-v1',skills:''}
  ],defaults:{lead:'member-doc-lead','doc-author':'member-doc-author',spec:'member-doc-review'}};
  const review={id:'sample-review',rev:'v1',revisionNumber:1,tag:'自定义',name:'独立代码质量评审（示例）',desc:'普通业务逻辑与工程规范，只读核对，不修改代码或进行漏洞利用。',goal:'核对演示订单列表分页行为与边界规则，整理普通功能质量意见。',outputs:'冻结范围、独立评审、评审交付报告',starts:['scope'],ends:['report'],nodes:[
    n('scope','冻结评审范围','architect',[],{skills:'research',access:'read',workspace:'shared',instructions:'登记已授权的代码版本及普通业务行为、项目规范。',acceptance:'固定评审输入与范围',outputArtifact:'评审范围'}),
    n('review','独立质量评审','spec',['scope'],{kind:'review',skills:'code-review · principle-boundary-discipline',access:'read',strictRead:true,workspace:'shared',targetProducerId:'scope',instructions:'对普通业务行为与工程规范独立评审；不修改源代码。',acceptance:'明确意见和依据',outputArtifact:'质量评审凭据'}),
    n('check','评审证据关卡',null,['review'],{kind:'quality',gate:{policy:'independent-sessions',reviewIds:['review'],testIds:[]},instructions:'核当前评审收据',acceptance:'独立评审通过',outputArtifact:'检查收据'}),
    n('report','交付质量意见','lead',['check','review'],{kind:'delivery',access:'read',workspace:'shared',instructions:'汇总评审结果及边界，不执行修改。',acceptance:'评审报告',outputArtifact:'质量报告'})
  ]};
  const docs={id:'sample-docs',rev:'v1',revisionNumber:1,tag:'自定义',name:'项目文档交付（示例）',desc:'非研发流程；两项独立资料准备，冻结输入后撰写并独立审校。',goal:'整理演示项目的用户手册，形成范围、文档和独立审校记录。',outputs:'范围、术语、文档稿、审校报告',starts:['outline','terms'],ends:['deliver'],nodes:[
    n('outline','梳理文档范围','lead',[],{skills:'docs',instructions:'梳理目标读者和既有资料范围。',acceptance:'范围清单',outputArtifact:'范围清单'}),
    n('terms','核对术语','doc-author',[],{skills:'technical-writing',instructions:'整理术语、已有明确事实和未知。',acceptance:'术语清单',outputArtifact:'术语清单'}),
    n('write','撰写文档','doc-author',['outline','terms'],{skills:'technical-writing',instructions:'按冻结清单生成文档。',acceptance:'结构清晰且可追溯的稿件',outputArtifact:'文档稿'}),
    n('review','独立文档审校','spec',['write'],{kind:'review',skills:'review-checklist',access:'read',strictRead:true,workspace:'shared',targetProducerId:'write',instructions:'独立验证范围、事实和术语是否符合输入。',acceptance:'审校结果',outputArtifact:'审校凭据'}),
    n('gate','宿主审校关卡',null,['review'],{kind:'quality',gate:{policy:'independent-sessions',reviewIds:['review'],testIds:[]},instructions:'核验当前审校凭据',acceptance:'审校通过',outputArtifact:'关卡收据'}),
    n('deliver','交付文档','lead',['gate','write','review'],{kind:'delivery',access:'read',workspace:'shared',instructions:'汇总稿件版本与审校记录，不自动外发。',acceptance:'版本与交付记录',outputArtifact:'文档交付'})
  ]};
  return {workflows:[review,docs],roles:[docsRole],teams:[docsTeam]};
}
