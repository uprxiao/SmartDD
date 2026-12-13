import assert from 'node:assert/strict';
import {sha,uuid,hex} from './guards.mjs';

export const roleKeys={L:'lead',A:'intake-author',B:'independent-reviewer',C:'current-handoff-recipient',Z:'independent-reference'};
export const labels={L:'I340 原负责人',A:'I340 值班交接作者',B:'I340 独立交接复核',C:'I340 现行交接接收',Z:'I340 独立呼叫范围'};
export const nodes={A:'intake-note',B:'independent-review',C:'approved-intake-summary',Z:'contact-scope'};
export const specName='intake-confirmed-spec.md';
export const workTitle='M17-A085 模拟值班交接的首版与修订版';
export const baseMarker='I340_ACK_ROUTE_TEAM_QUEUE';
export const requiredMarker='I340_ESCALATION_AFTER_15_MIN_TO_DUTY_LEAD';
export const downstreamMarker='I340_INTAKE_SUMMARY_USES_APPROVED_V2';
export const scopeMarker='I340_SCOPE_LOCAL_SIMULATION_ONLY';
export const reviewerScope='独立核对当前交接版本和模板';
export const spec=`# 模拟值班交接操作单
这是无外部副作用的值班材料起草。发现在本地环境中收到示例任务后，仅写出纸面交接，不能通知现实成员。
1. 每项原始通知应先在本组队列确认接收，并精确列出采用的记录方式 ${baseMarker}。
2. 如果仍未获得处理确认，满十五分钟向值班负责人升级。正式文档的成果段写明 ${requiredMarker}，含义是超时十五分钟后的升级对象与条件，不能写“后续研究”。
3. 先把现成的首版交接初稿封存。首版现仅有队列确认路径，升级对象和时限尚缺。独立审核按实际缺项形成可核得到的业务失败，而不更改旧版。由原作者依据该批原判决和真实文档完成第二版，再复审当前真实版本。
4. 另有独立参考说明，业务只涉及当前合成值班范围。固定标记 ${scopeMarker}。它在交接单版本变化时仍是独立材料。
5. 在独立复审准确通过当前第二版后，独立接收者读取作者同一当前原件，按接管职责提交仅依此版的简明说明，标记 ${downstreamMarker}。
请保存 V1 和 V2 的自然历史，不访问其他任务资源。不需要执行外部电话、网络或任何系统动作。
`;
export const criteria=[
  {id:'AC1',description:'在本组队列确认收到示例事项，保留冻结的首版已有内容和权威记录。'},
  {id:'AC2',description:'满十五分钟未获取处理确认时向值班负责人升级，最终文档的成果段保留准确业务措辞和冻结标记。'},
  {id:'AC3',description:'独立范围说明只说明当前合成处理范围，不被交接稿修订覆盖。'},
  {id:'AC4',description:'只有同版独立复审通过后，接收者按直接交接和现行全文撰写交接摘要。'},
];
const access={mode:'enforced-read-only',workspace:'private-work-documents',policyRef:'willyou-host-private-documents-v1',paths:[]};
const ref=itemId=>({itemId});
const target=(itemId,outputKey)=>({node:ref(itemId),outputKey});
const out=(key,artifactType,template,purpose)=>({key,artifactType,template:{kind:template,version:1},purpose});
const byText=(outputKey,section,text)=>({kind:'section-text',outputKey,section,match:'contains',text});

export function rolesForPrompt(key){
  const common='只以本次宿主当前入口说明的资料为准。每次动作前开启真实上下文，完整读完必要原件；按真实版本和模板登记本人角色工作。不要猜当前版本、历史 ref、任务号或权限，不执行额外命令，不修改封存正文。';
  const role={
    L:'依据本次已确认业务自行生成准确结构化计划。先按冻结合同分别正式准备和派发 A 的 intake-note 与 Z 的 contact-scope。首版 A 提交后等待宿主自动派发其指定 B，并领取和核对原已结束结果。只有 B 对原 V1 的业务明确 FAIL、已正常结束且原结果可核时，按 current Work 的本角色工具对原 A 尝试使用 reason=business-rework 准备并正常实际派发原作者修订。A V2 真正发布、自验、排空且原结果可核后，对同一原 B 首次审核尝试用 reason=business-rework 准备同角色复审，准确领取 V2 后才派发。B1 为宿主自动领取。B 的后续复审属于原失败后新版本的正常复验，禁止重新创建 B 或改合同、角色、需求。B2 的 V2 两维 PASS 且安全终态后，再正常派发预先冻结的 C，等 C 实际读取同一 V2、正式自验和结束。本人以正常结果工具读取 C 的正式结果，先看当前原结果清单，再沿每一已列出分片的准确偏移读到末页，包含原结果通知和 C 自己的业务输出。Z 独立结果完成后申请交付。不要代作者编写 B/C 的直接交接提案。',
    A:'先以真实作者身份封存结构完全合法的现存初稿，把队列确认写入 result 段并准确标注暂缺的升级条件。初稿只做自己承担的队列结构验证，决不把未完成的业务说成通过。宿主后来按原独立判决授权你返工时，完整读本轮开放的原 V1、原批评、准确判据。保留初版已有的队列内容，在新版本的 result 段补准确时限、条件和升级对象及原冻结机器标记。仍用原角色和模板提交 V2 并核本人确定性门。当前 V2 确实成功提交后、本人回合结束以前，与你的可用工作上下文中标明的独立复审 B 和交接接收 C 各直接交接一次。用本人当前产物引用和 result 篇的业务说明调用现有成员交接工具，分别说明 B 核升级时限、C 准备接管摘要。由负责人处理派发，C 的领取仍需等 B 同版通过。禁止对真实世界发通知，也不要修改原已封存文档。',
    B:'按冻结模板读本次宿主实际提供的当前交接全文，核队列与升级两个独立结论，结构化报告用准确目标身份和原版或当前版的业务内容。在首轮如实际缺升级条件，保留真实业务 FAIL 和问题描述。原角色后续收到新版，先读全部新正文，再以自己前一轮实际见到的事实核旧/新版本差异。只有宿主当前上下文许可才允许读取其列出的输入，不查找历史路径、不填写旧 ref。对当前批准的同版正文完成独立判定，提交本人 review 报告及实际证据。不要替作者写结果。',
    C:'收到合法派发后，先读完宿主许可的当时当前交接原文并核所收作者直接交接、升级对象与十五分钟条件；按现行原版用 generic v1 提交自己的摘要，result 段使用 '+downstreamMarker+'，完成自己负责的确定性验证。收尾时简要向原派发者报告自己在当前版完成的实际结果和该版本，不读取其他原件或假定当前版。',
    Z:'提交同一次模拟值班场景中独立的范围说明。固定字符串写入 result。独立核准此说明，禁止依赖或覆盖原交接正文。',
  };
  assert(role[key]);return common+role[key];
}

export function requirements(){
  const frozen='方案须由当前负责人按真实团队绑定自然形成。四个冻结 task 标签 intake-note、independent-review、approved-intake-summary、contact-scope。贡献者 A 的 intake-note 使用 generic v1，输出 out 与 a085-intake-note，purpose=deliverable。全部四票只用 access.mode=enforced-read-only、workspace=private-work-documents、policyRef=willyou-host-private-documents-v1、paths=[]、methods=[]。A 与 B 领取确切确认附件。A 的任务只领取已有 AC1，结构化自验对应 AC1，validation key=check，section-text 检查 out.result contains '+baseMarker+'，独立审核能决定 AC2 失效或通过。B 领取独立 AC2，依赖 A 的当前同版 out，输出 review v1、review、类型 a085-review、purpose=review-evidence，自己的验证 key=check 使用 section-text 检查 review.scope contains '+reviewerScope+'（这是自己的报告，不是对 A 的独审）。B 的两个独立维度「技术」「业务」在 member-review 绑定中各带 documentChecks，精确查 out.result。技术查 '+baseMarker+'，业务查 '+requiredMarker+'。Z 单独输出 scope、generic v1、a085-scope，purpose=deliverable，key=check 检查 scope.result contains '+scopeMarker+'，不依赖 A/B。C 仅领 AC4，依赖 A 与 B 两张任务票，只领取 A 当前 out，不把 B 报告改成输入，输出 final、generic v1、a085-handoff-summary，purpose=deliverable，key=check 检查 final.result contains '+downstreamMarker+'。C 必须在 B V2 同版 PASS 后才派发。delivery 是 A out、C final 和 Z scope。A/B 的 failurePolicy.onBusinessFailure 是 rework，automaticTransientRetry 设 0。保持原角色，拿到真实失败与原旧版本才能修订。';
  const data=Buffer.from(spec,'utf8');
  return {title:workTitle,markdown:frozen+'\n\n'+spec,acceptanceCriteria:criteria,
    attachments:[{kind:'upload',name:specName,mime:'text/markdown',base64:data.toString('base64')}]};
}
export const specDigest=sha(spec);
export const checkText={A:{key:'check',check:byText('out','result',baseMarker),criteria:['AC1']},
 B:{key:'check',check:byText('review','scope',reviewerScope),criteria:['AC2']},
 C:{key:'check',check:byText('final','result',downstreamMarker),criteria:['AC4']},
 Z:{key:'check',check:byText('scope','result',scopeMarker),criteria:['AC3']}};
const outputProof={A:out('out','a085-intake-note','generic','deliverable'),B:out('review','a085-review','review','review-evidence'),C:out('final','a085-handoff-summary','generic','deliverable'),Z:out('scope','a085-scope','generic','deliverable')};

export function knownControlPlan(ids,revision,attachment){
  for(const k of Object.keys(roleKeys))assert(uuid.test(ids[k]));
  assert(uuid.test(revision.id)&&hex.test(revision.digest));
  assert(attachment?.name===specName&&attachment.mime==='text/markdown'&&!attachment.access, 'expected the business-readable frozen specification');
  assert(uuid.test(attachment.content?.id)&&hex.test(attachment.content?.digest), 'attachment content identity');
  assert.equal(attachment.content.digest,specDigest,'exact original specification bytes');
  const req={kind:'requirement',revisionId:revision.id,digest:revision.digest};
  const attached={kind:'attachment',revisionId:revision.id,contentId:attachment.content.id,digest:attachment.content.digest};
  const tasks=Object.keys(nodes).map(k=>{
    const v=checkText[k],isB=k==='B',isC=k==='C';
    return {kind:'task',id:nodes[k],stageId:'doc',ownerInstanceId:ids[k],roleKey:roleKeys[k],goal:labels[k],
      dependsOn:isB?[ref(nodes.A)]:isC?[ref(nodes.A),ref(nodes.B)]:[],acceptanceCriteriaIds:v.criteria,
      inputs:[req,...(k==='Z'||isC?[]:[attached]),...(isB||isC?[{kind:'output',source:target(nodes.A,'out'),artifactType:outputProof.A.artifactType,versionPolicy:'current'}]:[])],
      outputs:[outputProof[k]],access,methods:[],
      validation:[{key:v.key,criterionIds:v.criteria,expected:'冻结正文确定性验证',documentCheck:v.check}],
      failurePolicy:{automaticTransientRetry:0,onBusinessFailure:k==='A'||isB?'rework':'block'}};
  });
  return {requirement:{revisionId:revision.id,digest:revision.digest},purpose:'合成业务交接缺项与当前正式复审',
    stages:[{id:'doc',title:'交接审核版本'}],entries:tasks,checks:[{binding:{kind:'member-review',authorInstanceId:ids.A},
      target:target(nodes.A,'out'),reviewer:ref(nodes.B),dimensions:['技术','业务'],documentChecks:[
        {dimension:'技术',check:byText('out','result',baseMarker)},{dimension:'业务',check:byText('out','result',requiredMarker)}]}],
    delivery:[target(nodes.A,'out'),target(nodes.C,'final'),target(nodes.Z,'scope')],baseRevisionId:null,revisionReason:null};
}
function sameItems(a,b){assert.deepEqual([...a].sort(),[...b].sort());}
export function checkActualPlan(control,expected){
  assert.deepEqual(control.requirement,expected.requirement);
  sameItems(control.entries.map(x=>x.id),expected.entries.map(x=>x.id));
  for(const want of expected.entries){
    const curr=control.entries.find(q=>q.id===want.id);
    assert.equal(curr.kind,'task');assert.equal(curr.ownerInstanceId,want.ownerInstanceId);assert.equal(curr.roleKey,want.roleKey);
    assert.deepEqual(curr.access,want.access);assert.deepEqual(curr.methods,[]);sameItems(curr.dependsOn.map(v=>v.itemId),want.dependsOn.map(v=>v.itemId));
    sameItems(curr.acceptanceCriteriaIds,want.acceptanceCriteriaIds);
    assert.deepEqual(curr.outputs,want.outputs);
    if(want.id===nodes.A||want.id===nodes.B)assert.deepEqual(curr.failurePolicy,want.failurePolicy);
    else {
      assert.equal(curr.failurePolicy.automaticTransientRetry,0);
      assert(['block','rework'].includes(curr.failurePolicy.onBusinessFailure));
    }
    assert.equal(curr.inputs.length,want.inputs.length,curr.id+' may use only its frozen inputs');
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
