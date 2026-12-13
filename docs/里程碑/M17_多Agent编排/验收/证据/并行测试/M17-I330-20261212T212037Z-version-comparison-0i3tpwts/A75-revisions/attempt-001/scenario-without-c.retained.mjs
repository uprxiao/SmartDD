import assert from 'node:assert/strict';
import {sha,uuid,hex} from './guards.mjs';

export const roleKeys={L:'lead',A:'intake-author',B:'independent-reviewer',Z:'independent-reference'};
export const labels={L:'I330 原负责人',A:'I330 值班交接作者',B:'I330 独立交接复核',Z:'I330 独立呼叫范围'};
export const nodes={A:'intake-note',B:'independent-review',Z:'contact-scope'};
export const specName='intake-confirmed-spec.md';
export const workTitle='M17-A085 模拟值班交接的首版与修订版';
export const baseMarker='I330_ACK_ROUTE_TEAM_QUEUE';
export const requiredMarker='I330_ESCALATION_AFTER_15_MIN_TO_DUTY_LEAD';
export const scopeMarker='I330_SCOPE_LOCAL_SIMULATION_ONLY';
export const reviewerScope='独立核对当前交接版本和模板';
export const spec=`# 模拟值班交接操作单
这是无外部副作用的值班材料起草。发现在本地环境中收到示例任务后，仅写出纸面交接，不能通知现实成员。
1. 每项原始通知应先在本组队列确认接收，并精确列出采用的记录方式 ${baseMarker}。
2. 如果仍未获得处理确认，满十五分钟向值班负责人升级。正式文档的成果段写明 ${requiredMarker}，含义是超时十五分钟后的升级对象与条件，不能写“后续研究”。
3. 先把现成的首版交接初稿封存。首版现仅有队列确认路径，升级对象和时限尚缺。独立审核按实际缺项形成可核得到的业务失败，而不更改旧版。由原作者依据该批原判决和真实文档完成第二版，再复审当前真实版本。
4. 另有独立参考说明，业务只涉及当前合成值班范围。固定标记 ${scopeMarker}。它在交接单版本变化时仍是独立材料。
请保存 V1 和 V2 的自然历史，不访问其他任务资源。不需要执行外部电话、网络或任何系统动作。
`;
export const criteria=[
  {id:'AC1',description:'在本组队列确认收到示例事项，保留冻结的首版已有内容和权威记录。'},
  {id:'AC2',description:'满十五分钟未获取处理确认时向值班负责人升级，最终文档的成果段保留准确业务措辞和冻结标记。'},
  {id:'AC3',description:'独立范围说明只说明当前合成处理范围，不被交接稿修订覆盖。'},
];
const access={mode:'enforced-read-only',workspace:'private-work-documents',policyRef:'willyou-host-private-documents-v1',paths:[]};
const ref=itemId=>({itemId});
const target=(itemId,outputKey)=>({node:ref(itemId),outputKey});
const out=(key,artifactType,template,purpose)=>({key,artifactType,template:{kind:template,version:1},purpose});
const byText=(outputKey,section,text)=>({kind:'section-text',outputKey,section,match:'contains',text});

export function rolesForPrompt(key){
  const common='只以本次宿主当前入口说明的资料为准。每次动作前开启真实上下文，完整读完必要原件；按真实版本和模板登记本人角色工作。不要猜当前版本、历史 ref、任务号或权限，不执行额外命令，不修改封存正文。';
  const role={
    L:'依据本次已确认业务自行生成准确结构化计划。先按冻结合同分别正式准备和派发 A 的 intake-note 与 Z 的 contact-scope。首版 A 提交后等待宿主自动派发其指定 B，并领取和核对原已结束结果。只有 B 对原 V1 的业务明确 FAIL、已正常结束且原结果可核时，按 current Work 的本角色工具对原 A 尝试使用 reason=business-rework 准备并正常实际派发原作者修订。A V2 真正发布、自验、排空且原结果可核后，对同一原 B 首次审核尝试用 reason=business-rework 准备同角色复审，准确领取 V2 后才派发。B1 为宿主自动领取。B 的后续复审属于原失败后新版本的正常复验，禁止重新创建 B 或改合同、角色、需求。B2 安全终态和 Z 独立结果完成后正常申请本次交付。',
    A:'先以真实作者身份封存结构完全合法的现存初稿，把队列确认写入 result 段并准确标注暂缺的升级条件。初稿只做自己承担的队列结构验证，决不把未完成的业务说成通过。宿主后来按原独立判决授权你返工时，完整读本轮开放的原 V1、原批评、准确判据。保留初版已有的队列内容，在新版本的 result 段补准确时限、条件和升级对象及原冻结机器标记。仍用原角色和模板提交 V2 并核本人确定性门。禁止对真实世界发通知，也不要修改原已封存文档。',
    B:'按冻结模板读本次宿主实际提供的当前交接全文，核队列与升级两个独立结论，结构化报告用准确目标身份和原版或当前版的业务内容。在首轮如实际缺升级条件，保留真实业务 FAIL 和问题描述。原角色后续收到新版，先读全部新正文，再以自己前一轮实际见到的事实核旧/新版本差异。只有宿主当前上下文许可才允许读取其列出的输入，不查找历史路径、不填写旧 ref。对当前批准的同版正文完成独立判定，提交本人 review 报告及实际证据。不要替作者写结果。',
    Z:'提交同一次模拟值班场景中独立的范围说明。固定字符串写入 result。独立核准此说明，禁止依赖或覆盖原交接正文。',
  };
  assert(role[key]);return common+role[key];
}

export function requirements(){
  const frozen='方案须由当前负责人按真实团队绑定自然形成。三个冻结 task 标签 intake-note、independent-review、contact-scope。贡献者 A 的 intake-note 使用 generic v1，输出 out 与 a085-intake-note，purpose=deliverable。全部三票只用 access.mode=enforced-read-only、workspace=private-work-documents、policyRef=willyou-host-private-documents-v1、paths=[]、methods=[]。A 与 B 领取确切确认附件。A 的任务只领取已有 AC1，结构化自验对应 AC1，validation key=check，section-text 检查 out.result contains '+baseMarker+'，独立审核能决定 AC2 失效或通过。B 领取独立 AC2，依赖 A 的当前同版 out，输出 review v1、review、类型 a085-review、purpose=review-evidence，自己的验证 key=check 使用 section-text 检查 review.scope contains '+reviewerScope+'（这是自己的报告，不是对 A 的独审）。B 的两个独立维度「技术」「业务」在 member-review 绑定中各带 documentChecks，精确查 out.result。技术查 '+baseMarker+'，业务查 '+requiredMarker+'。Z 单独输出 scope、generic v1、a085-scope，purpose=deliverable，key=check 检查 scope.result contains '+scopeMarker+'，不依赖 A/B。delivery 仅 A out 和 Z scope。A/B 的 failurePolicy.onBusinessFailure 是 rework，automaticTransientRetry 设 0。保持原角色，拿到真实失败与原旧版本才能修订。';
  const data=Buffer.from(spec,'utf8');
  return {title:workTitle,markdown:frozen+'\n\n'+spec,acceptanceCriteria:criteria,
    attachments:[{kind:'upload',name:specName,mime:'text/markdown',base64:data.toString('base64')}]};
}
export const specDigest=sha(spec);
export const checkText={A:{key:'check',check:byText('out','result',baseMarker),criteria:['AC1']},
 B:{key:'check',check:byText('review','scope',reviewerScope),criteria:['AC2']},
 Z:{key:'check',check:byText('scope','result',scopeMarker),criteria:['AC3']}};
const outputProof={A:out('out','a085-intake-note','generic','deliverable'),B:out('review','a085-review','review','review-evidence'),Z:out('scope','a085-scope','generic','deliverable')};

export function knownControlPlan(ids,revision,attachment){
  for(const k of Object.keys(roleKeys))assert(uuid.test(ids[k]));
  assert(uuid.test(revision.id)&&hex.test(revision.digest));
  assert(uuid.test(attachment.id)&&hex.test(attachment.content.digest));
  const req={kind:'requirement',revisionId:revision.id,digest:revision.digest};
  const attached={kind:'attachment',revisionId:revision.id,contentId:attachment.content.id,digest:attachment.content.digest};
  const tasks=Object.keys(nodes).map(k=>{
    const v=checkText[k],isB=k==='B';
    return {kind:'task',id:nodes[k],stageId:'doc',ownerInstanceId:ids[k],roleKey:roleKeys[k],goal:labels[k],
      dependsOn:isB?[ref(nodes.A)]:[],acceptanceCriteriaIds:v.criteria,
      inputs:[req,...(k==='Z'?[]:[attached]),...(isB?[{kind:'output',source:target(nodes.A,'out'),artifactType:outputProof.A.artifactType,versionPolicy:'current'}]:[])],
      outputs:[outputProof[k]],access,methods:[],
      validation:[{key:v.key,criterionIds:v.criteria,expected:'冻结正文确定性验证',documentCheck:v.check}],
      failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'}};
  });
  return {requirement:{revisionId:revision.id,digest:revision.digest},purpose:'合成业务交接缺项与当前正式复审',
    stages:[{id:'doc',title:'交接审核版本'}],entries:tasks,checks:[{binding:{kind:'member-review',authorInstanceId:ids.A},
      target:target(nodes.A,'out'),reviewer:ref(nodes.B),dimensions:['技术','业务'],documentChecks:[
        {dimension:'技术',check:byText('out','result',baseMarker)},{dimension:'业务',check:byText('out','result',requiredMarker)}]}],
    delivery:[target(nodes.A,'out'),target(nodes.Z,'scope')],baseRevisionId:null,revisionReason:null};
}
function sameItems(a,b){assert.deepEqual([...a].sort(),[...b].sort());}
export function checkActualPlan(control,expected){
  assert.deepEqual(control.requirement,expected.requirement);
  sameItems(control.entries.map(x=>x.id),expected.entries.map(x=>x.id));
  for(const want of expected.entries){
    const curr=control.entries.find(q=>q.id===want.id);
    assert.equal(curr.kind,'task');assert.equal(curr.ownerInstanceId,want.ownerInstanceId);assert.equal(curr.roleKey,want.roleKey);
    assert.deepEqual(curr.access,want.access);assert.deepEqual(curr.methods,[]);assert.deepEqual(curr.dependsOn,want.dependsOn);
    sameItems(curr.acceptanceCriteriaIds,want.acceptanceCriteriaIds);
    assert.deepEqual(curr.outputs,want.outputs);assert.deepEqual(curr.failurePolicy,want.failurePolicy);
    for(const input of want.inputs)assert(curr.inputs.some(got=>{
      try{assert.deepEqual(got,input);return true;}catch{return false;}
    }),curr.id+' exact required input');
    for(const validation of want.validation){
      const found=curr.validation.find(v=>v.key===validation.key);
      assert(found&&!found.defer);assert.deepEqual(found.documentCheck,validation.documentCheck);sameItems(found.criterionIds,validation.criterionIds);
    }
  }
  assert.equal(control.checks.length,1);
  const current=control.checks[0],wanted=expected.checks[0];
  assert.deepEqual(current.binding,wanted.binding);assert.deepEqual(current.target,wanted.target);
  assert.deepEqual(current.reviewer,wanted.reviewer);sameItems(current.dimensions,wanted.dimensions);
  assert.equal(current.documentChecks.length,2);
  for(const required of wanted.documentChecks)assert.deepEqual(current.documentChecks.find(x=>x.dimension===required.dimension),required);
  const key=x=>x.node.itemId+':'+x.outputKey;
  sameItems(control.delivery.map(key),expected.delivery.map(key));
  return true;
}
