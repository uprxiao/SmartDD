import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';
import { captureSnapshot, contents, finalProof, id, nodes, queries } from './review-proof.mjs';
import { signalSql, waitForOriginalPlanning, waitForProgress, workBudgetMs } from './workflow-progress.mjs';

export const root='/private/tmp/willyou-frozen-review-a72.4fe5285k';
export const bundle='/private/tmp/willyou-review-dispatch-package.pjq2vjfz';
export const build={packageSerial:'A72',manifestSha256:'9ce2c79b8e87e310ec8379df91d89f16556f94d48c63597036e9654f099196c6',
  asarSha256:'abc432d415b4451f75d53ace63e1fedee56f02d18467d6271e4554d7a9a9d9d7',mainSha256:'5c1054ad6c8848e68607f3f9dabcf70dc96e5c15021f4b5f9c301d7454eee2e5',
  appExecutableSha256:'dac426ea7be129e71e4cab46c7da92c38d3f7fd12493de28c699ab5bea9f9893'};
const proofRoot=join(root,'proof');
const ownerRoot=join(root,'owned-review','userData');
const sha=data=>createHash('sha256').update(data).digest('hex');
const one=(list,label)=>(assert.equal(list.length,1,label),list[0]);
const equalFields=(a,b,cols)=>{for(const col of cols)assert.deepEqual(a[col],b[col],col);};
export const labels={projectP1:'M17-A029 / M18-B037 合成私有 P1',projectP2:'M17-A029 / M18-B037 独立对照 P2',team:'A029 / B037 指定独立审核',work:'A029 / B037 当前 V1 自动派审与交付'};
export const roleInputs={L:'不要按姓名辨认成员，A 是具体绑定 reviewer 的 author，不是没有绑定的同名备选。B 是这个 A 的同名 reviewer。D 是 downstream。按实际 ID 和当前合同编制任务与验证。三个节点均使用宿主提供的只读文档策略 willyou-host-private-documents-v1，paths 为空。A 和 B 分别将确认附件的 contentId、所属 revisionId 和内容 digest 作为 attachment 输入。A 的 out 和 D 的 final 都是需要交付的 deliverable。B 只交 review 键的 review-evidence，独审两项 documentChecks 分别针对 out.result contains A029_B037_RESULT_17。依据已确认合同形成自然结构化计划。首次由你实际只预留和下发作者 A。A 提交后只消费 A 原完成结果并等待已配置宿主自动派审。禁止主动为 B 预留、创建、重试或派发；禁止为 C 派发。保持当前同版必要门；B 实际结束且确切 V1 PASS 后，由你正常下发已冻结的下游任务。它实际按同版输入取得当前成果并终态后，由你请求正式交付。',
 A:'只在宿主私有文档权限内精确读已确认规格及当前合同，输出一次 generic V1，result 段含批准值。调用宿主的确定性文档验证及证据登记，正常结束。不可自行审查和宣称交付。',
 B:'宿主自动派到你的独立审核任务后，按当前合同完整实读原规格附件、A 当前 V1 和可见原证据。使用宿主结构核对两维，登记原证据、自身 review V1 和当前 V1 的正式独立判决，正常结束。不要递归调用自己所绑定的 C。',
 C:'仅作为现存团队规则上的 B 的独立审核绑定。此 Work 的 B 输出是 review-evidence，本轮没有你的计划或操作范围。',
 D:'只有宿主确认原 B 已释放、对 A 同一当前 V1 两维已通过且 L 按当前合同实际派发，才读取该 V1 并发布自己的批准交付摘要。'};
export const requirementBody='合成验收用例。以确认稿的 docs/spec.md 为确切规格，给合成业务输出 A029_B037_RESULT_17，独审后由独立下游给出 A029_B037_DELIVERED_17。只使用本次已确认附件、本 Work 历史和私有文档宿主，不访问原项目命令或文件路径。作者节点 author-note，generic v1 交付 out；独审节点 independent-review，输出 review v1 和必要独立报告，依赖 author-note，使用原 A→具体 B，B→C 保持配置但本轮不递归。下游 approved-delivery-note 依赖 author-note 和 independent-review，真实同 V1，输出 generic v1 的 final。所有必要实际文档检查按 AC1 冻结 section-text(result contains 封存标记)，A 的两独立评价维度 技术/业务分别针对当前 out。审核自己的 review.scope 用确定性文字「本轮实际复核范围」，仅核自己的报告；计划不包含 C 的节点。L 真实派发 A。收到 A 终态后等待宿主自动建立 B，禁止负责人预留或派发 B；实际 B 的准确复核和安全终结后才由 L 推下游，得到必要结果后申请宿主交付。';
export const ac='AC1 依确认规格核作者当前 V1 中 A029_B037_RESULT_17，指定 B 两维正式实际通过并正常收尾，独立下游核同版输出 A029_B037_DELIVERED_17。';
const group='[data-testid="bot-group"]';
const panel='[data-testid="bot-work-draft"]';
const confirm='[data-testid="bot-requirement-card"]';
const planPane=group+' .wy-bot-work-pane';
export const readMethods=['botNativeProfile.status','botTeams.team','botWorks.list','botWorks.get','botWorks.planningStatus','botWorks.launchHistory','botPlans.current','botExecution.artifactQuality'];
export const assertPath=(path,base=root)=>{
  assert.equal(realpathSync(base),base);
  assert.equal(realpathSync(path),path);
  const child=relative(base,path);
  assert(child&&child!=='..'&&!child.startsWith('../')&&!isAbsolute(child));
  return path;
};
export function verifyPackage() {
  assert.equal(realpathSync(root),root);
  assert.equal(lstatSync(root).mode&0o777,0o700);
  assert.equal(realpathSync(bundle),bundle);
  const manifestPath=join(bundle,'package-verification.json'),bytes=readFileSync(manifestPath);
  assert.equal(sha(bytes),build.manifestSha256);
  const manifest=JSON.parse(bytes);
  equalFields(manifest,build,['asarSha256','mainSha256','appExecutableSha256']);
  assert.equal(manifest.codeSignatureVerified,true);
  for(const k of ['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher']) assert.equal(manifest.checks[k],'passed');
  return manifest;
}
async function checkOwner(d) {
  verifyPackage();
  const v=await d.guard();
  equalFields(v,build,['asarSha256','mainSha256','manifestSha256','appExecutableSha256']);
  assert.equal(v.packageRoot,bundle);
  assert.equal(v.appExecutable,join(bundle,'package/mac-arm64/WillYou.app/Contents/MacOS/WillYou'));
  assert.equal(v.userData,ownerRoot);
  assert.equal(lstatSync(assertPath(v.userData)).mode&0o777,0o700);
  assert.equal(v.exactRendererTarget,true);
  assert.equal(v.codeSignatureVerified,true);
  assert(Number.isSafeInteger(v.pid)&&v.pid>1&&v.startedAt&&v.targetId);
  return {pid:v.pid,startedAt:v.startedAt,targetId:v.targetId,userData:v.userData};
}
const save=(name,value)=>{
  assert.match(name,/^[a-z0-9-]+$/);
  const file=join(proofRoot,name+'.json');
  assert.equal(lstatSync(assertPath(proofRoot)).mode&0o777,0o700);
  writeFileSync(file,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
  return sha(readFileSync(file));
};
const listen=(d,read,accept,description,timeout=15000)=>d.until(read,accept,description,timeout);
export const localFixture=()=>JSON.parse(readFileSync(join(root,'synthetic-fixture.json')));
const specInput=(planNode,spec)=>{
  const orig=one(planNode.inputs.filter(q=>q.kind==='attachment'&&q.contentId===spec.id),'the exact confirmed specification input');
  assert.equal(orig.revisionId,spec.revisionId);
  assert.equal(orig.digest,spec.contentDigest);
};
const hasCheck=(node,text,key,section='result')=>node.validation.some(v=>v.criterionIds.includes('AC1')&&v.documentCheck?.kind==='section-text'&&v.documentCheck?.outputKey===key&&v.documentCheck?.section===section&&v.documentCheck?.match==='contains'&&v.documentCheck?.text===text);
export function verifyPlan(doc,ids,spec) {
  assert.deepEqual(doc.entries.map(x=>x.id).sort(),Object.values(nodes).sort());
  assert.equal(doc.checks.length,1);
  const byKey=Object.fromEntries(doc.entries.map(e=>[e.id,e]));
  const a=byKey[nodes.author],b=byKey[nodes.review],d=byKey[nodes.after];
  assert.deepEqual([a.ownerInstanceId,b.ownerInstanceId,d.ownerInstanceId],[ids.A,ids.B,ids.D]);
  assert(!doc.entries.some(n=>n.ownerInstanceId===ids.C||n.ownerInstanceId===ids.L));
  for(const step of [a,b,d]) {
    assert.equal(step.kind,'task');
    assert.deepEqual(step.access,{mode:'enforced-read-only',workspace:'private-work-documents',policyRef:'willyou-host-private-documents-v1',paths:[]});
  }
  specInput(a,spec);specInput(b,spec);
  const target={node:{itemId:nodes.author},outputKey:'out'};
  const out=one(a.outputs.filter(x=>x.key==='out'),'actual unique primary output');
  assert.equal(out.purpose,'deliverable');
  assert.deepEqual(out.template,{kind:'generic',version:1});
  assert.equal(a.outputs.length,1);
  assert(hasCheck(a,contents.VALUE,'out'));
  assert.deepEqual(b.dependsOn,[target.node]);
  assert.deepEqual(b.inputs.filter(x=>x.kind==='output'),[{kind:'output',source:target,artifactType:out.artifactType,versionPolicy:'current'}]);
  assert.deepEqual(b.outputs.map(x=>[x.key,x.purpose,x.template.kind,x.template.version]),[['review','review-evidence','review',1]]);
  assert(hasCheck(b,'本轮实际复核范围','review','scope'));
  assert.deepEqual(d.dependsOn.map(x=>x.itemId).sort(),[nodes.author,nodes.review].sort());
  assert(d.inputs.some(x=>x.kind==='output'&&x.source?.node?.itemId===nodes.author&&x.source.outputKey==='out'&&x.versionPolicy==='current'));
  assert.deepEqual(d.outputs.map(x=>[x.key,x.purpose,x.template.kind]),[['final','deliverable','generic']]);
  assert(hasCheck(d,contents.AFTER,'final'));
  const gate=doc.checks[0];
  assert.deepEqual(gate.binding,{kind:'member-review',authorInstanceId:ids.A});
  assert.deepEqual(gate.reviewer,{itemId:nodes.review});
  assert.deepEqual(gate.target,target);
  assert.deepEqual([...gate.dimensions].sort(),['业务','技术'].sort());
  assert.equal(gate.documentChecks.length,2);
  assert.deepEqual(gate.documentChecks.map(row=>row.dimension).sort(),['业务','技术'].sort());
  for(const {dimension,check} of gate.documentChecks) {
    assert(gate.dimensions.includes(dimension));
    assert.deepEqual(check,{kind:'section-text',outputKey:'out',section:'result',match:'contains',text:contents.VALUE});
  }
  assert(doc.delivery.some(x=>x.node.itemId===nodes.author&&x.outputKey==='out'));
  assert(doc.delivery.some(x=>x.node.itemId===nodes.after&&x.outputKey==='final'));
  return true;
}
const role=(t,id)=>one(t.members.filter(x=>x.id===id),'same saved concrete member');
export function verifyRoster(t,ids,q) {
  assert.equal(t.id,ids.teamId);
  assert.equal(t.projectId,ids.projectId);
  assert.equal(t.groupId,ids.groupId);
  assert.equal(t.leadInstanceId,ids.L);
  for(const k of ['L','A','A2','B','C','D','PM']) assert.equal(role(t,ids[k]).state,'active');
  for(const [who,reviewer] of [['A','B'],['B','C'],['C','D']]) assert.deepEqual(role(t,ids[who]).revision.review,{kind:'required',reviewerInstanceId:ids[reviewer]});
  assert.deepEqual(role(t,ids.A).revision.config.model,q.target);
  assert.deepEqual(role(t,ids.B).revision.config.model,q.target);
  assert.notEqual(role(t,ids.A).revision.id,role(t,ids.B).revision.id);
  assert.equal(role(t,ids.A).revision.config.name,role(t,ids.B).revision.config.name);
  assert.notEqual(role(t,ids.A).id,role(t,ids.B).id);
  assert.deepEqual(role(t,ids.A).revision.config.roleKeys,['author']);
  assert.deepEqual(role(t,ids.B).revision.config.roleKeys,['reviewer']);
  assert.match(role(t,ids.A).templateId,id);
  assert.equal(role(t,ids.A).templateId,role(t,ids.A2).templateId);
  assert.equal(role(t,ids.A).revision.config.name,role(t,ids.A2).revision.config.name);
  assert.equal(role(t,ids.L).revision.config.soul,roleInputs.L);
  return t.ruleRevision.id;
}
async function qualifies(d,q) {
  const status=await d.inspect('botNativeProfile.status',q.target);
  assert.equal(status.state,'verified');
  equalFields(status,q,['requestId','proofDigest']);
  assert.match(q.requestId,id);
  assert.match(q.proofDigest,/^[0-9a-f]{64}$/);
  const row=one(d.dbRead(`SELECT profile_id,model,effort,host_contract,state,evidence_digest AS digest,json_extract(evidence_json,'$.driverId') AS driver FROM bot_native_profile_probes WHERE request_id='${q.requestId}' AND invalidated_at IS NULL`),'same current observed qualification');
  assert.deepEqual([row.profile_id,row.model,row.effort,row.host_contract,row.state,row.digest,row.driver],[q.target.profileId,q.target.model,q.target.effort,build.mainSha256,'verified',q.proofDigest,q.driverId]);
}
function verifyControls(datum,ids,f) {
  assert.deepEqual([datum.projects.P1.physicalPath,datum.projects.P2.physicalPath],[f.projects.P1.path,f.projects.P2.path]);
  for(const [key,q] of Object.entries(datum.projects)) {
    assert.equal(q.head,f.projects[key].head);
    assert.equal(q.digest,f.projects[key].digest);
  }
  assert.equal(datum.projects.P1.projectId,ids.projectId);
  assert.equal(datum.projects.P2.projectId,ids.projectP2);
  assert.equal(datum.projects.P2.teamId,ids.teamP2);
  assert.equal(datum.projects.P2.unrelatedMemberId,ids.E);
  assert.equal(datum.projects.P2.homonymousMemberId,ids.A3);
  assert.match(datum.projects.P1.primaryTemplateId,id);
  assert.equal(datum.projects.P2.homonymousTemplateId,datum.projects.P1.primaryTemplateId);
  assert.equal(datum.independentWork.projectId,ids.projectP2);
  assert.match(datum.independentWork.digest,/^[0-9a-f]{64}$/);
  assert.deepEqual(datum.originalTasks,{T:ids.T,O:ids.O,O2:ids.O2,Q:ids.Q});
  assert.equal(datum.ordinaryBotLinks,0);
  assert(datum.currentScopedMethodsVerified&&datum.currentFrozenMemberScopesVerified);
  assert(datum.ordinaryFilesBrowserPtyBaselineVerified);
}
export async function runReviewWork(d,ids,qualifications) {
  const owner=await checkOwner(d),f=localFixture();
  assert(!existsSync(join(proofRoot,'new-work-intent.json')));
  for(const k of ['projectId','teamId','groupId','projectP2','teamP2','T','O','O2','Q','L','A','A2','A3','B','C','D','E','PM','directoryId']) assert.match(ids[k],id,k);
  assert.equal(new Set(['projectId','teamId','groupId','projectP2','teamP2','T','O','O2','Q','L','A','A2','A3','B','C','D','E','PM'].map(k=>ids[k])).size,18);
  assert.equal(qualifications.primary.driverId,'codex-app-server');
  await qualifies(d,qualifications.primary);
  if(qualifications.companion) {
    assert.notEqual(qualifications.companion.driverId,qualifications.primary.driverId);
    await qualifies(d,qualifications.companion);
  }
  const control=await d.observeOriginalControls(ids);
  verifyControls(control,ids,f);
  const exact={projectId:ids.projectId,teamId:ids.teamId};
  const team=await d.inspect('botTeams.team',exact);
  const ruleRevisionId=verifyRoster(team,ids,qualifications.primary);
  assert.equal(control.projects.P1.primaryTemplateId,role(team,ids.A).templateId);
  const list=()=>d.inspect('botWorks.list',exact);
  assert.deepEqual(await list(),[],'fresh P1 business ledger');
  await d.openTeamThroughUi(ids);
  await d.button('新建 Work',group+' header button');
  await d.fill({selector:panel+' input[placeholder="例如：完善工作流中的任务提醒"]'},labels.work);
  await d.select({selector:panel+' select',label:'项目工作目录'},ids.directoryId);
  await d.fill({selector:panel+' textarea',label:'需求正文（Markdown）'},requirementBody);
  await d.fill({selector:panel+' [aria-label="验收条件 1"]'},ac);
  const seedFile=assertPath(f.projects.P1.spec);
  assert.equal(sha(readFileSync(seedFile)),f.projects.P1.specSha256);
  await d.chooseOneFile({selector:panel+' input[aria-label="添加需求附件"]',file:seedFile,sha256:f.projects.P1.specSha256,owner});
  save('new-work-intent',{owner,projectId:ids.projectId,teamId:ids.teamId,groupId:ids.groupId,requirementDigest:sha(requirementBody),specSha256:f.projects.P1.specSha256});
  await d.button('保存需求草稿',panel+' button');
  const draft=await listen(d,async()=>{const rows=await list();assert(rows.length<=1);return rows[0];},w=>w?.state==='draft','exact new visible draft');
  assert.equal(draft.requirement.title,labels.work);
  assert.equal(draft.requirement.markdown,requirementBody);
  const item=one(draft.requirement.attachments,'same exact original spec attachment');
  assert.equal(item.name,'spec.md');
  assert.equal(item.content.digest,f.projects.P1.specSha256);
  const k={...exact,workId:draft.id};
  const reqScope={...k,origin:{kind:'group',groupId:ids.groupId}};
  const current=()=>d.inspect('botWorks.get',reqScope);
  await d.button('确认此需求版本',confirm+' button');
  const w=await listen(d,current,v=>v.state==='confirmed','same original requirement confirmed');
  assert.equal(w.confirmation.revisionId,draft.requirement.id);
  assert.equal(w.run,null);
  const confirmedSpec={id:item.content.id,contentDigest:item.content.digest,ref:'attachment:'+item.content.id,revisionId:w.requirement.id,requirementDigest:w.requirement.digest};
  const planning=()=>d.inspect('botWorks.planningStatus',reqScope);
  assert.equal((await planning()).checks.find(x=>x.key==='role-and-access')?.state,'verified');
  save('planning-intent',{reqScope,confirmedSpec,ruleRevisionId});
  const deadline=Date.now()+workBudgetMs;
  let samples=0;
  const progress=(read,done,label)=>waitForProgress({
    read,done,label,deadline,
    readSignal:async latest=>{
      await d.guard();
      return d.dbRead(signalSql(k.workId,latest?.status?.taskId));
    },
    record:sample=>save('workflow-progress-'+String(++samples).padStart(4,'0'),sample),
  });
  await d.button('由负责人准备计划',planPane+' button');
  const planRead=()=>d.inspect('botPlans.current',k);
  const planningEnd=await waitForOriginalPlanning({
    wait:progress,planRead,planning,recordRejected:latest=>save('original-plan-rejected-'+latest.id.toLowerCase(),{
      scope:k,id:latest.id,revision:latest.ordinal??null,source:latest.source,digest:latest.digest,
      diagnostics:latest.diagnostics?.map(v=>({code:v.code,path:v.path}))??[],
    }),
  });
  save('original-planning-terminal',{scope:k,status:planningEnd.status.originalTurn.status,
    turnId:planningEnd.originalTurnId,taskId:planningEnd.originalTaskId,retainedRejectedIds:planningEnd.retainedRejectedIds,
    candidateId:planningEnd.proposal.candidate?.id,latestId:planningEnd.proposal.latest?.id,latestState:planningEnd.proposal.latest?.state});
  assert.equal(planningEnd.status.originalTurn.status,'completed');
  const plan=planningEnd.proposal.candidate;
  assert.equal(plan?.state,'validated','Original turn completed without a validated current candidate');
  assert.equal(planningEnd.proposal.latest?.id,plan.id);
  assert.deepEqual([plan.source.taskId,plan.source.turnId],[planningEnd.originalTaskId,planningEnd.originalTurnId]);
  assert(verifyPlan(plan.document,ids,confirmedSpec));
  const history=()=>d.inspect('botWorks.launchHistory',reqScope);
  assert.deepEqual(await history(),[]);
  await d.button('运行启动预检',planPane+' button');
  const prepared=await listen(d,async()=>(await history())[0],v=>['prepared','rejected'].includes(v?.state),'one actual startup preflight',45000);
  assert.equal(prepared.state,'prepared');
  save('accept-intent',{reqScope,planId:plan.id,requestId:prepared.clientRequestId,prepareId:prepared.prepareId});
  await d.button('确认启动',planPane+' button');
  const accepted=await listen(d,current,v=>v.run?.id,'one real launch',45000);
  const receipt=one(await history(),'same formal receipt');
  assert.equal(receipt.state,'accepted');
  equalFields(receipt,prepared,['clientRequestId','prepareId','intentDigest']);
  const scope={...k,workRunId:accepted.run.id};
  const expect={...ids,scope,planId:plan.id,ruleRevisionId,model:qualifications.primary.target,confirmedSpec};
  save('accepted',{owner,expect,launchReceiptId:receipt.receipt.id});
  const snapshot=async()=>{await d.guard();return captureSnapshot(d.dbRead,scope.workRunId,ids.C);};
  let boundWaiting, seenInitialWait=false;
  const waiting=await progress(async()=>{
    await d.guard();
    const version=d.dbRead(queries.versions(scope.workRunId)).find(v=>v.node_key===nodes.author&&v.ordinal===1);
    if(!version) return null;
    const ref={artifactId:version.artifact_id,versionId:version.id,digest:version.digest,ordinal:1};
    assert.equal(version.current_version_id,ref.versionId);
    const quality=await d.inspect('botExecution.artifactQuality',{scope,ref});
    if(quality.state!=='WAITING')return {ref,quality};
    if(!seenInitialWait) {
      const ui=await d.showWorkArtifactThroughUi({scope,title:labels.work,outputKey:'out',ref},'review-waiting');
      assert.deepEqual(ui,{version:ref.versionId,digest:ref.digest,code:'WAITING',delivered:false});
      save('current-v1-original-unreviewed-ui',{scope,ref,ui});
      seenInitialWait=true;
      boundWaiting=ui;
    }
    const attempts=d.dbRead(queries.attempts(scope.workRunId));
    const observed=attempts.find(a=>a.node_key===nodes.review&&a.turn_state==='started'&&a.pid&&a.birth&&a.native_turn_id);
    if(!observed) return {ref,quality};
    const native=await d.nativeIdentity(observed.pid);
    if(native.state!=='running')return {ref,quality};
    assert.deepEqual([native.pid,native.startedAt],[observed.pid,observed.birth]);
    const reviews=d.dbRead(queries.reviews(scope.workRunId));
    if(reviews.length>0)return {ref,quality};
    const journal=d.dbRead(queries.journal(scope.workRunId));
    const auto=one(journal.filter(e=>e.kind==='host-review-registered'&&e.authority==='host'&&e.causation_id===observed.id),'in-flight automatic review originally registered');
    assert(!attempts.some(r=>r.node_key===nodes.after));
    const publication=one(journal.filter(e=>e.kind==='artifact-version-submitted'&&e.causation_id===ref.versionId),'original publication');
    assert.deepEqual(d.dbRead(queries.third(scope.workRunId,ids.C)),[{actors:0,attempts:0,admissions:0,budget:0}]);
    save('author-waiting-for-review',{scope,ref,quality:quality.state,hostReviewReceiptId:auto.id,
      actualReviewer:{id:observed.member_id,taskId:observed.agent_task_id,turnId:observed.agent_turn_id,runId:observed.agent_run_id,native},
      exactVisibleReceipt:publication.id});
    return {ref,quality,observed};
  }, x=>x&&(x.observed||['PASS','FAIL'].includes(x.quality.state)),'witness current V1 still unreviewed and real B in flight');
  assert(waiting.observed&&waiting.quality.state==='WAITING','must witness original B while current V1 is unreviewed');
  const waitingUi=boundWaiting;
  await progress(current,v=>['delivered','failed','cancelled','unknown'].includes(v.run?.state),'exact original delivered or meaningful terminal');
  const terminal=await snapshot();
  const result=finalProof(terminal,expect);
  const deliveredUi=await d.showWorkArtifactThroughUi({scope,title:labels.work,outputKey:'out',ref:result.artifact},'current-v1-pass-and-delivered');
  assert.deepEqual(deliveredUi,{version:result.artifact.versionId,digest:result.artifact.digest,code:'PASS',delivered:true});
  assert.deepEqual(await d.observeOriginalControls(ids),control,'unrelated other Work and ordinary controls stayed unchanged');
  const actualProofSha=save('actual-proof-before-close',{owner,build,expect,result,waitingUi,deliveredUi,officialAlternativeUsed:false,companionVerified:!!qualifications.companion});
  return {scope,result,actualProofSha,companionVerified:!!qualifications.companion};
}
