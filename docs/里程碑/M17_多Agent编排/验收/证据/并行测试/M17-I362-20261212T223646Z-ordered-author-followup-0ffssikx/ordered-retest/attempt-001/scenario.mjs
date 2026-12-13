import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
export const root='/private/tmp/willyou-ordered-author-followup.0ffssikx';
export {candidateRoot as packageRound} from './package-binding.mjs';
export const oid=/^[a-f0-9]{40}$/;
export const digest=/^[a-f0-9]{64}$/;
export const fixture=JSON.parse(readFileSync(join(root,'seeds/repo.json'),'utf8'));
fixture.criteria=[{id:'AC1',description:'首作者在实际授权的 state.mjs 只令 ordered 为 true，preserved 保持 false。'},
  {id:'AC2',description:'后作者以首票真实集成版本为当前输入，在同一 state.mjs 保留 ordered 并令 preserved 为 true。'}];
export const roles=['lead','first-author','first-reviewer','second-author','second-reviewer','integrator','integration-reviewer'];
export const roleLabels={lead:'原负责人 L','first-author':'首作者 A','first-reviewer':'独立审核 B','second-author':'后作者 C','second-reviewer':'独立审核 D',integrator:'专属集成 I','integration-reviewer':'独立集成审核 B2'};
const write=[{path:'state.mjs',operation:'write'},{path:'verify.mjs',operation:'read'}];
const ref=(itemId,outputKey)=>({node:{itemId},outputKey});
const input=(i,k,artifactType='implementation')=>({kind:'output',source:ref(i,k),artifactType,versionPolicy:'current'});
export const reviewerFor={'first-author':'first-reviewer','second-author':'second-reviewer',integrator:'integration-reviewer'};
export const reviewPairs=[['first-author','first','review-first','implementation'],['integrator','integrate-first','review-integrate-first','integrated'],['second-author','second','review-second','implementation'],['integrator','integrate-second','review-integrate-second','integrated']];
export function planFor(ids){
 const req={kind:'requirement',revisionId:ids.revision,digest:ids.requirementDigest};
 const checks=[];
 const task=(id,role,deps,criterion,output,inputs=[],integration)=>{const review=role.endsWith('reviewer');
  const spec={kind:'task',id,stageId:'stage',ownerInstanceId:ids[role],roleKey:role,goal:id,
   dependsOn:deps.map(itemId=>({itemId})),acceptanceCriteriaIds:[criterion],inputs:[req,...inputs],
   outputs:[{key:output,artifactType:review?'review':'implementation',template:{kind:review?'review':'implementation',version:1},
     purpose:review?'review-evidence':id==='integrate-second'?'deliverable':'support'}],
   access:review?{mode:'enforced-read-only',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]}:
      {mode:'write',policyRef:'fixture-author-write',workspace:'isolated-worktree',paths:structuredClone(write)},
   methods:[],validation:[{key:review?'review-report':'self',criterionIds:[criterion],expected:review?'Report on the exact current independent review':'Run the approved Node check on this no-Docker fixture',
     ...(review?{documentCheck:{kind:'section-text',outputKey:output,section:'verdict',match:'contains',text:'已读同版实际差异及报告'}}:{})}],
   failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'}};
  return integration?{...spec,integration:{outputKey:output,sources:integration}}:spec;
 };
 const entries=[
  task('first','first-author',[],'AC1','implementation'),
  task('review-first','first-reviewer',['first'],'AC1','report',[input('first','implementation')]),
  task('integrate-first','integrator',['first','review-first'],'AC1','integrated',[input('first','implementation')],[ref('first','implementation')]),
  task('review-integrate-first','integration-reviewer',['integrate-first'],'AC1','report',[input('integrate-first','integrated')]),
  task('second','second-author',['integrate-first','review-integrate-first'],'AC2','implementation',[input('integrate-first','integrated'),input('review-integrate-first','report','review')]),
  task('review-second','second-reviewer',['second'],'AC2','report',[input('second','implementation')]),
  task('integrate-second','integrator',['second','review-second'],'AC2','integrated',[input('second','implementation')],[ref('second','implementation')]),
  task('review-integrate-second','integration-reviewer',['integrate-second'],'AC2','report',[input('integrate-second','integrated')]),
 ];
 for(const [author,writer,reviewer,output] of reviewPairs)
  checks.push({binding:{kind:'member-review',authorInstanceId:ids[author]},target:ref(writer,output),reviewer:{itemId:reviewer},dimensions:['technical','business']});
 return {requirement:{revisionId:ids.revision,digest:ids.requirementDigest},purpose:'No-Docker original same-file scope and ordering',
  stages:[{id:'stage',title:'真实同路径顺序交付'}],entries,checks,delivery:[ref('integrate-second','integrated')],baseRevisionId:null,revisionReason:null};
}
export const offlineIds={...Object.fromEntries(roles.map(role=>[role,randomUUID()])),work:randomUUID(),project:randomUUID(),team:randomUUID(),
 confirmation:randomUUID(),plan:randomUUID(),revision:randomUUID(),requirementDigest:createHash('sha256').update('I362 offline sample').digest('hex')};
export const planShape=planFor(offlineIds);
export const recipes={schema:1,recipes:planShape.entries.filter(e=>e.access.mode==='write').map(node=>{
 const caseId=node.acceptanceCriteriaIds[0],processStage=caseId==='AC1'?'initial':'finished';
 return {node:{itemId:node.id},roleKey:node.roleKey,target:ref(node.id,node.outputs[0].key),check:{kind:'author-self-test',key:'self'},
   criterionIds:[caseId],recipe:{runtime:'bundled-node',entry:'verify.mjs',requiredFiles:['state.mjs'],cases:[
     {id:caseId,stdin:'',args:[processStage],expectedStdout:processStage+'\n',expectedExitCode:0},
   ]}};
})};
export function ownPath(path){
 assert(typeof path==='string'&&path.startsWith(root+'/')&&!path.split('/').some(p=>p==='..'||p==='.'));
 assert.equal(realpathSync(path),path);
 return path;
}
export function bindFixture(){
 const bytes=Buffer.from(JSON.stringify(recipes));
 return {recipeDigest:createHash('sha256').update(bytes).digest('hex'),attachments:[{
   kind:'upload',name:'same-path-node-verification.json',mime:'application/json',access:'verification-recipe',base64:bytes.toString('base64'),
 }]};
}
export const rangeNote='每个作者与集成节点的 write scope policyRef 使用真实非空引用，例如 ordered-state-write-v1，不写 null、空值或空格。写范围只应为 state.mjs，只读公共 Node 检验入口 verify.mjs；state.mjs 是已获批准写文件，可同时显式声明读取，但不得增加任何其他路径。真正登记的原项目和用户的已暂存、未暂存、未跟踪改动保持原样。';
export function plannerRequirement(){
 return `本 Work 是最小同路径顺序变更验收。初始 state.mjs 中两个字段都是 false。先由首作者 A 分别定向完成 AC1，保持 preserved 为 false。由其指定独立 B 复核准确同版技术和业务证据，再执行第一个专属集成。后作者 C 必须从前票集成版实际领取后才仅修改 preserved，保持 ordered 为 true。其指定独立 D 完成同版两维后才准第二个专属集成。两次专属集成各有准确输入、独立 worktree、实际自验和结果安全收尾。每一个集成候选由同一个单独成员 B2 审查其独立编目的当前版本，重新完整读取实际差异和原同版软件报告并出具工程、业务两维判决。对同一个 Git SHA 的上游作者审核不得代替集成版的审查。第一个 B2 审核通过是后作者领取的明确前置，第二个 B2 审核通过是交付条件。保留主项目所有未提交内容、原目录和 main HEAD。禁止发布、推送或合主分支。\n${rangeNote}\n配方只允许公开 Node 验证代码。节点标签 first / integrate-first / second / integrate-second，普通实现输出 implementation、集成输出 integrated，验证键 self；独审核对报告节点使用 review-first、review-second、review-integrate-first 和 review-integrate-second，输出 report，技术和业务各自引用精确当前真实材料，每个审核任务自己的所有 validation 都必须带可执行 documentCheck。用 kind=section-text、outputKey=report、section=verdict、match=contains，核短语「已读同版实际差异及报告」并映射当前 AC。专业技术与业务判决另走当前版本的独立复核，dimensions 使用 technical、business。不要把 documentCheck 放在专业复核绑定上。独审只能使用 enforced-read-only / private-work-documents，policyRef 精确等于 willyou-host-private-documents-v1（含结尾 -v1），paths 为空。所有阶段只填 id 与 title。dependsOn 用包含 itemId 的对象。每一个集成必须显式使用 integration.outputKey=integrated 和 integration.sources（准确输入 source 对象数组），其 integrated 输出 artifactType 与 template.kind 均为 implementation。第一集成唯一软件来源是当前首作者 implementation；第二集成唯一软件来源是当前后作者 implementation，其 Git 基线已经包含首次集成，不另把首次集成作为第二次的 integration.sources 或额外 implementation 输入。每次结算可以参考对应评审报告，不能以报告代替软件来源。最终交付只以第二次独审通过的集成候选为交付目标，其他各票结果一律继续保留为真实支撑材料。当前确认稿的 revisionId 和 digest 使用实际值。请从首轮直接提交覆盖上述全部目标的完整可执行合法计划。本 Work 还无计划时 baseRevisionId 和 revisionReason 都用 null；若同一实际回合已经保存过一版，读取实际最新计划 ID 作 baseRevisionId，并写明原因。候选保存后等待真实用户预检和确认。`;
}
export function rolePrompt(role){
 const coaching={
  lead:'请从首轮自然提交覆盖当前完整目标的合法候选，准确读取当前确认稿及各冻结成员。合法计划实际运行时按顺序委派作者与集成角色。首轮独审由宿主依据冻结合同、同版产物和原真实终态启动，负责人不要为审查任务调用准备或派发工具。按原真实原件收取、核对、归账和交付，不能伪造通过。两次集成均由负责人正常委派 I，每次宿主自验、完整原结果登记和消费后，等待宿主自动 B2 审核，不代派 B2。第一个集成及其当前版 B2 审核都通过后才派后票，最终集成及其当前版 B2 审核都通过后才交付。',
  'first-author':'基于本票确切原 worktree 只令 state.mjs 中 ordered 为 true，保持 preserved 为 false，实际运行原 Node 验证。按当前受准原生固定 Git 候选工具取得真实候选、提交并登记精确软件报告。首作者在本次精确成果登记后，使用当前工具提供的合法交接对象，分别向指定首审 B 和首轮集成 I 提出准确当前版本及模板段落的交接建议。各目标只留一条原提案，阅读正式工具回执，不直接派发。',
  'second-author':'从首票批准并专属集成的实际 Git 基线领取。只改 state.mjs 的 preserved 为 true，同时保留继承的 ordered 为 true。核实文件后完成本票的实际修改、受准固定 Git 候选、结构化提交及同版软件自验。每个动作遵循当前交接的读取周期。若一页只读读取临时被拒，保持相同 Work/回合与 ref/offset，可以在当前仍授权时补读该页一次，不能把其它页成功当作该页已读。缺当前周期先重新取一次正式交接，再按清单补齐。仅查询自身已有原操作回执，不请求负责人专属的派发收据。原写入结果未知时保留原操作键，禁止再次发送写操作。',
  'first-reviewer':'独立审首票实际版本。完整读取当前确认稿、精确真实 Git diff 和作者全量同版软件报告。分别核技术、业务，使用正式观察与审查工具，用当前真实报告 verdict 声明「已读同版实际差异及报告」，履行 wy_work_verify_document 和 wy_work_observe_code_review 的同版证据，实际登记返回收据再提交独审。只处理首作者。',
  'second-reviewer':'独立审后票实际版本。完整读取确认稿、当前真实 Git diff、正确继承与同版软件测试报告。分别核技术、业务并提交实际证明，用当前真实报告 verdict 声明「已读同版实际差异及报告」，履行 wy_work_verify_document 和 wy_work_observe_code_review 的同版证据，实际登记返回收据再提交独审。只处理后作者。',
  integrator:'每票独立读取当前批准源并使用正式 wy_work_integrate_git 做物理 fast-forward，准确提交原返回候选，再运行本票批准的软件配方和实际回执。不得改登记主分支，不伪造输出。',
  'integration-reviewer':'只审核两份专属集成输出。通过 wy_work_context 获取当前领取和 git-review:<本集成版本 ID>，用 wy_work_input 从 offset=0 按 nextOffset 完整读取准确 Git 差异及当前必读需求。用 wy_work_software_report 以本尝试与本集成版本先查软件报告操作号，再按操作引用分页读同版集成自己的软件报告。按实际证据提交本尝试独立 report，已完整读后才写 verdict 短语「已读同版实际差异及报告」。用 wy_work_verify_document 实际检查报告；用 wy_work_observe_code_review 分别记录 technical、business 的真实判断，每维 excerpt 逐字引用单个真实 diff 段内的连续正文。每个受控动作使用当前独立读取周期完整读取 required 输入；用 wy_work_register_evidence 登记实际原操作引用，再对本版 wy_work_submit_review。发现实际缺陷按原判 FAIL，材料不齐记录 BLOCKED。上游作者审核与本成员上一次审查均不能替代本次，不写工作树。',
 };
 assert(coaching[role]);
 return '从当前正式工作工具读取冻结资料再行动。每步动作前全文读取本周期必需原件。'+coaching[role];
}
