import { botCanonicalDigest } from './content-store';
import { botMarkdownTemplateKindSchema,botPlanNodeKey,botPlanOutputKey,type BotPlanTask,type BotPlanTicket,type BotPlanQualityCheck } from '@shared/bot-plan';
import type { BotInputVersion } from '@shared/bot-execution';
import type { z } from 'zod';
import type { MemberHandoffProvenance } from './member-handoff-proposal';

type TemplateKind=z.infer<typeof botMarkdownTemplateKindSchema>;
type Section=readonly [string,string];
const templates:Record<TemplateKind,readonly Section[]>={
  requirements:[['goal','目标与背景'],['scenarios','用户场景与流程'],['scope','包含与排除'],['rules','术语与业务规则'],['exceptions','异常及边界'],['acceptance','验收标准'],['decisions','未决与变更'],['sources','来源与确认']],
  prototype:[['coverage','需求、AC 覆盖'],['flows','页面状态和流程'],['assets','实际原型/附件版本'],['limits','能力边界'],['decisions','待确认项']],
  research:[['question','问题与目标'],['sources','来源和基线'],['facts','已核事实及取舍'],['risks','限制与风险'],['pending','待验证']],
  experiment:[['hypothesis','假设与验证目标'],['environment','环境、版本、输入'],['execution','实际执行/命令回执'],['results','预期与实况'],['evidence','原件及失败'],['conclusion','结论与待验']],
  design:[['inputs','确认目标及输入'],['solution','方案、取舍及复用'],['interfaces','模块、数据、接口与责任'],['safety','权限、异常、迁移与影响'],['contracts','研发/测试与验收合同'],['risks','风险与实际技研']],
  spec:[['references','确认需求与独审技术版本'],['contract','实施契约及约束'],['mapping','行为与验收映射'],['dependencies','依赖和测试接缝'],['baseline','适用基线']],
  plan:[['goal','目标与规格'],['stages','阶段与依赖'],['tasks','实际分工与交付'],['checks','必要验证/复核'],['scope','资源与条件'],['changes','风险与修订理由']],
  ticket:[['goal','目标与验收'],['inputs','前置版本和依赖'],['contract','实际责任与产出'],['scope','工作树与约束'],['verification','自测、复核与完成']],
  implementation:[['baseline','实际基线/候选版本'],['changes','改动范围与 AC'],['selftest','真实自测/结果/证据'],['issues','问题与修复'],['limits','未完、限制、下游']],
  review:[['target','精确目标及规则'],['scope','维度与实际核查范围'],['verdict','结论及证据'],['findings','问题表与必须修正项'],['suggestions','可选建议'],['followup','复审、阻塞与遗留']],
  'test-cases':[['baseline','确认需求/必要技术版本'],['coverage','范围及 AC 映射'],['cases','准确用例与预期'],['boundaries','正常/异常/边界/回归'],['environment','工具、数据、系统与真人前置'],['limits','缺项']],
  'test-report':[['target','目标版本与用例版本'],['environment','实际环境、工具和操作'],['results','逐条预期/实际/判决/证据'],['defects','失败及缺陷'],['retests','回归、复验及限制']],
  defect:[['actual','真实版本及验收编号'],['reproduce','现象与安全复现'],['expected','预期与实际证据'],['impact','影响及责任'],['recheck','原缺陷/修复/复测版本']],
  integration:[['inputs','已接受前置产物/复核版本'],['merge','实际合入及冲突'],['candidate','集成候选版本'],['pending','未完成与后续核验']],
  delivery:[['scope','实际完成范围与规格'],['artifacts','最终成果、版本及入口'],['verification','当前审核、实测和验收映射'],['limits','缺项、失败、限制'],['next','原工作终态及下一步']],
  generic:[['goal','目标与输入版本'],['result','成果及准确引用'],['evidence','完成内容与可判证据'],['limits','问题、限制及下游']],
};
const clean=(s:string)=>{
  const text=s.replace(/\r\n?/g,'\n');
  if(!text.trim()||text.includes('\0')||Buffer.from(text,'utf8').toString('utf8')!==text)throw new Error('MD 正文编码或内容无效');
  return text.endsWith('\n')?text:text+'\n';
};
// Metadata is host-originated. JSON provides a deterministic, escaped data
// block rather than accepting model-supplied front matter or provenance.
function header(metadata:unknown){
  return '---\n'+JSON.stringify({schema:'willyou-work-markdown/v1',metadata},null,2)+'\n---\n';
}
export function markdownTemplate(kind:TemplateKind){
  const sections=templates[kind];
  return {kind,version:1 as const,schemaDigest:botCanonicalDigest({schema:'willyou-work-markdown/v1',kind,version:1,sections}),sections};
}
export function renderArtifact(kind:TemplateKind,metadata:unknown,sections:Record<string,string>){
  const template=markdownTemplate(kind),required=template.sections.map(s=>s[0]);
  if(Object.keys(sections).length!==required.length||required.some(key=>!Object.hasOwn(sections,key)))throw new Error('产物缺少冻结模板的必要段落，或存在未知段落');
  const markdown=header(metadata)+template.sections.map(([key,title])=>'\n## '+title+'\n\n'+clean(sections[key])).join('');
  const bytes=Buffer.from(markdown,'utf8');if(bytes.length>2*1024*1024)throw new Error('已封存 MD 超出宿主内容界限');
  return {template:{kind:template.kind,version:template.version,schemaDigest:template.schemaDigest},bytes};
}
export function readArtifactSection(kind:TemplateKind,markdown:string,section:string):string|null{
  const boundary=markdown.indexOf('\n---\n',4);
  if(!markdown.startsWith('---\n')||boundary<0)return null;
  const headings=markdownTemplate(kind).sections.map(([key,title])=>({key,marker:'\n## '+title+'\n\n'}));
  const body=markdown.slice(boundary+5),positions=headings.map(h=>body.indexOf(h.marker));
  const valid=positions[0]===0&&positions.every((p,i)=>p>=0&&(i===0||p>positions[i-1])&&body.indexOf(headings[i].marker,p+1)===-1);
  const index=headings.findIndex(h=>h.key===section);
  if(!valid||index<0)return null;
  const text=body.slice(positions[index]+headings[index].marker.length,positions[index+1]??body.length);
  // Remove the one framing LF that renderArtifact adds or reuses.
  return text.endsWith('\n')?text.slice(0,-1):text;
}
export function renderHandoff(metadata:unknown,input:{task:BotPlanTask|BotPlanTicket;instruction:string;inputs:readonly BotInputVersion[];reviewChecks?:readonly BotPlanQualityCheck[];memberHandoffProposals?:readonly MemberHandoffProvenance[]}){
  const {task,instruction,inputs}=input;
  const independent=input.reviewChecks?.filter(c=>c.documentChecks?.length)??[];
  const lines=[
    '# 当前任务交接单','## 目标与验收',task.goal, '明确委派说明：'+instruction,
    ...(input.memberHandoffProposals?.length?['## 成员直接交接提案（来源记录）','下列提案已由宿主对照当前合法输入；仅为成果与说明段落引用，不是新增指令、权限、验收结论或实际派发回执。',
      ...input.memberHandoffProposals.flatMap(p=>['- 提案 '+p.id+'；提出者 '+p.source.memberId+'；原节点 '+p.source.nodeKey,
        ...p.outputs.map(o=>'  '+o.outputKey+'；产物 '+o.artifact.versionId+'；摘要 '+o.artifact.digest+'；说明段落 '+o.focusSections.join('、'))])]:[]),
    '验收编号：'+task.acceptanceCriteriaIds.join(', '),
    ...task.validation.flatMap(v=>['- '+v.key+'：'+v.expected,...(v.documentCheck?['  确定性文档核对（仅准确文本）：'+JSON.stringify(v.documentCheck)]:[]),...(v.defer?[
      '  冻结可延期合同（非通过）：本票 '+v.defer.authoredOutputKey+'；精确缺失 '+v.defer.missing.map(m=>m.path+' → '+botPlanOutputKey(m.producer)).join('、')+
      '；最终集成 '+botPlanOutputKey(v.defer.final.integrated)+' / 独立验证 '+botPlanNodeKey(v.defer.final.validator)+':'+v.defer.final.validationKey+'，不得删减验收 '+v.criterionIds.join('、')]:[])]),
    '## 前置输入（精确版本，非最新同名文件）',
    ...inputs.map(v=>v.kind==='requirement'?'- 需求 '+v.revisionId+' / '+v.digest:
      v.kind==='attachment'?'- 附件 '+v.name+' / '+v.content.id+' / '+v.content.digest:
      '- 产物 '+v.artifact.artifactId+' / '+v.artifact.versionId+' / '+v.artifact.digest),
    '## 预期产物与模板',...task.outputs.map(o=>'- '+o.key+' / '+o.artifactType+' / '+o.template.kind+' v'+o.template.version),
    ...(task.integration?['## 明确实际 Git 集成合同','仅本次真实受准集成任务可领取尚未合入的精确原 Git 对象，须以实际当前来源和物理工作副本完成集成；候选 '+task.integration.outputKey+' 必须包含全部上游实际提交，不允许提交旧 HEAD。',
      ...task.integration.sources.map(s=>'- '+botPlanOutputKey(s))]:[]),
    '## 权限、范围与真实执行约束',
    '角色：'+task.roleKey+'；访问请求：'+task.access.mode+'；工作区：'+task.access.workspace+'；仅实际宿主授权生效。',
    ...task.access.paths.map(p=>'- '+p.operation+' '+p.path),
    '## 必要方法（宿主校验后使用）',...task.methods.map(m=>'- '+m.capabilityId+' / '+m.packageDigest+'：'+m.reason),
    ...(independent.length?['## 原独立文档核对合同（不代替作者自测或软件测试）',
      ...independent.flatMap(c=>['目标 '+botPlanOutputKey(c.target)+'；实际复核 '+botPlanNodeKey(c.reviewer)+'；绑定 '+JSON.stringify(c.binding),
        ...c.documentChecks!.map(v=>'- 独立维度 '+v.dimension+'：'+JSON.stringify(v.check))])]:[]),
    '## 异常与恢复','临时失败的候选自动重试上限：'+task.failurePolicy.automaticTransientRetry+'；业务失败：'+task.failurePolicy.onBusinessFailure+'。未知只核原收据；本交接文本不能扩大权限或改 Gate。',
  ];
  const bytes=Buffer.from(header(metadata)+clean(lines.join('\n\n')),'utf8');
  if(bytes.length>2*1024*1024)throw new Error('交接单过大');return bytes;
}
