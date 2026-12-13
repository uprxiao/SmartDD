import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixture} from '/private/tmp/willyou-b041-parallel-subscription.bgtMJASP/fixtures.mjs';
import {preflightOriginalB030,acceptOriginalB030} from '/private/tmp/willyou-b030-e49.dPzhuEk1/b030.mjs';
import {assertB049PrePlan} from '/private/tmp/willyou-b049-r442-resume.nZ0dM4E3/r442-resume.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const group='[data-testid="bot-group"]', pane=group+' .wy-bot-work-pane';
const draft='[data-testid="bot-work-draft"]', card='[data-testid="bot-requirement-card"]';
const marker='纸盒账单三笔一致', reviewMarker='A108 本次当前纸盒账单独立核对';
const criteria='验收条件 AC1：当前 sealed out 的 result 段保留标记“'+marker+'”以及原三笔纸盒明细，独立核对两维。';
const dimensions=['业务数字核对','原件版本核对'];
const records=[['A01',7,7],['A02',11,11],['A03',4,4]];
export function verifyAcceptance(history,accepted,delivered){
  assert.equal(history.length,1);
  const {run:atDelivery,...actual}=history[0], {run:atAcceptance,...original}=accepted;
  assert.deepEqual(actual,original);
  assert.deepEqual([atDelivery.id,atDelivery.snapshotId],[atAcceptance.id,atAcceptance.snapshotId]);
  assert(atDelivery.version>=atAcceptance.version);
  assert.deepEqual([atDelivery.id,atDelivery.state],[delivered.run.id,'delivered']);
}
const forbidden=row=>['failed','cancelled','canceled','unknown','needs-user','interrupted'].includes(row?.state??row?.status);
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;
const q=id=>{assert.match(id,uuid);return "'"+id+"'";};
const one=(rows,label)=>{assert.equal(rows.length,1,label);return rows[0];};
const access='private-work-documents / enforced-read-only / willyou-host-private-documents-v1';

function body(ids,arm){
  return [
    '资料供给编组 '+arm+'。',
    '在本机宿主私有文档中，以当前书面原资料计算纸盒账单。使用以下原始三笔资料（实收、应收）：'+records.map(row=>row.join(' / ')).join('；')+'。不得使用外部请求、命令或磁盘项目文件。',
    '冻结两节点：原 A='+ids.A+' / author / author-note，无上游、输出 generic V1 的 out/deliverable；原 B='+ids.B+' / reviewer / independent-review，唯一依赖 author-note，读取当前版本 out、输出 review V1 的 review/review-evidence。两者 '+access+'，paths=[]、methods=[]、不设集成。交付只用 author-note 的准确 out。A 用 AC1 的 section-text contains 在 result 段验证“'+marker+'”。',
    'A 真正逐项核验，并在 out 的 result 正文分别用三行明细（格式 A01: 7/7 等，编号、两列数字获自当前原资料），结尾另写“'+marker+'”。只提交一个 out 版本。独立 B 的 scope 段保留“'+reviewMarker+'”，并做本人确定性 documentCheck。独立 gate 冻结两个维度 '+dimensions.join(' 和 ')+'，都以 section-text contains 检查作者当前 result 的标记。B 先真实读取、逐一检查原三笔、再分别执行并登记两个实际维度，以实际结论提交审阅。不得把作者自验当独立审核。',
    '仅 A 的第一次有影响动作前进行材料比较。第一次调用 wy_work_context 开启 C1，完整逐页读取当期全部 required 材料，保存真实当期 requirement:* 的末页 receiptId 和 digest。没有中间业务动作，立即再次调用 wy_work_context 开启 C2，核准确 ref/digest/绑定，同一回合内其它必要资料完整重新读取。AA 编组对同一 requirement:* 再全文逐页。BB 编组仅调用 wy_work_reuse_input（ref、C1 末页 previousReceiptId、digest）并核返回零正文交付。确认是当前组，再用 C2 直接执行第一次 wy_work_submit_artifact（此间不要第三次读 current）。若资格或原件变更则按宿主规则重读且如实记录，不冒充对照完成。之后两组均走正常逐周期验收与结案，后续 required 一律照常全文。',
    '负责人 '+ids.L+' 真实受理后仅派真实 A，取得原接收即结束该回合。宿主安排指定 B 的正常独立复核。真实判决完结后读取准确判决，并按现有流程申请一次实际交付。任何未知、失效、异常或拒绝均保留原键，严禁不同参数重复派发。'
  ].join('\n');
}

export function proposal(plan,ids){
  const dims=assertB049PrePlan(plan,{author:ids.A,reviewer:ids.B,marker,reviewMarker});
  assert.deepEqual([...dims].sort(),[...dimensions].sort());
  const nodes=plan.entries.map(({id,kind,ownerInstanceId,roleKey,access,methods,dependsOn,outputs,inputs,validation,failurePolicy})=>({
    id,kind,ownerInstanceId,roleKey,access,methods,dependsOn,
    outputs:outputs.map(({key,template,purpose})=>({key,template,purpose})),
    inputs:inputs.map(({kind,versionPolicy,source})=>({kind,versionPolicy,source})),
    validation:validation.map(({criterionIds,documentCheck,defer})=>({criterionIds,documentCheck,defer})),
    failurePolicy
  }));
  return {nodes,checks:plan.checks,delivery:plan.delivery};
}

async function preparePlan(d,f,arm,save){
  const title='A108 材料路径 '+arm, markdown=body(f.ids,arm), dir=f.p1.dir;
  await d.openTeamThroughUi({P1:f.p1.id,team:f.scope.teamId,G:f.ids.G});
  await d.button('新建 Work',group+' header button');
  await d.fill({selector:draft+' input[placeholder="例如：完善工作流中的任务提醒"]'},title);
  await d.select({selector:draft+' select',label:'项目工作目录'},dir);
  await d.fill({selector:draft+' textarea',label:'需求正文（Markdown）'},markdown);
  await d.fill({selector:draft+' [aria-label="验收条件 1"]'},criteria);
  await d.button('保存需求草稿',draft+' button');
  const w=await d.until(async()=>(await d.inspect('botWorks.list',f.scope)).find(x=>x.requirement.title===title),
    x=>x?.state==='draft','exact new A108 '+arm);
  assert.deepEqual([w.directoryId,w.requirement.markdown],[dir,markdown]);
  const basic={...f.scope,workId:w.id},origin={...basic,origin:{kind:'group',groupId:f.ids.G}};
  const history=()=>d.inspect('botWorks.launchHistory',origin);
  await d.button('确认此需求版本',card+' button');
  const confirmed=await d.until(()=>d.inspect('botWorks.get',origin),x=>x.state==='confirmed','original A108 confirmation');
  assert.deepEqual([confirmed.run,confirmed.confirmation.revisionId],[null,w.requirement.id]);
  await d.button('由负责人准备计划',pane+' button');
  const planning=await d.until(()=>d.inspect('botWorks.planningStatus',origin),x=>x.originalTurn?.status==='completed',
    'actual original A108 leader plan '+arm,340000,x=>forbidden(x.originalTurn));
  const {candidate:plan}=await d.inspect('botPlans.current',basic);
  assert(plan?.state==='validated');
  assert.deepEqual([plan.source.turnId,plan.requirementRevisionId,plan.configDigest],
    [planning.originalTurn.id,w.requirement.id,f.baseline.executionDigest]);
  save('plan-'+arm,{work:w.id,plan:plan.document,id:plan.id,digest:plan.digest,source:plan.source,bodyDigest:sha(markdown)});
  await d.shot('A108-'+arm+'-exact-plan');
  return {title,origin,history,plan,arm,materialRef:'requirement:'+w.requirement.id,materialDigest:sha(markdown)};
}

export function verifyReadEvents(events,w,identity){
  const current=events.filter(event=>event.value.source==='current-read');
  const submit=one(events.filter(event=>event.value.source==='before-effect'&&event.value.action==='submit-artifact'),'one original author submission receipt');
  const begins=current.filter(x=>x.seq<submit.seq);
  assert.equal(begins.length,2,'exact two pre-submission read cycles');
  const [first,second]=begins;
  assert.equal(submit.value.contextReceiptId,second.value.receiptId);
  assert.notEqual(first.value.receiptId,second.value.receiptId);
  assert.equal(first.value.contractDigest,second.value.contractDigest);
  assert.equal(second.value.contractDigest,submit.value.contractDigest);
  for(const event of [first,second,submit]){
    for(const field of ['taskId','runId','turnId','nativeTurnId','bindingId','generation','nativeSessionId'])
      assert.deepEqual(event.value[field],identity[field],field);
  }
  const reads=events.filter(x=>x.seq<submit.seq&&x.value.inputRef===w.materialRef);
  const originals=reads.filter(x=>x.seq>first.seq&&x.seq<second.seq);
  const repeated=reads.filter(x=>x.seq>second.seq);
  function checkFull(sequence,cycle){
    let consumed=0;
    for(const {value} of sequence){
      assert.deepEqual([value.source,value.offset,value.contextReceiptId,value.inputDigest],['input-read',consumed,cycle,w.materialDigest]);
      consumed+=value.bytes;
    }
    const last=sequence.at(-1)?.value;
    assert(last?.complete&&last.mode==='full-read');
    assert.equal(consumed,last.totalBytes);
    return last;
  }
  const original=checkFull(originals,first.value.receiptId);
  if(w.arm==='AA'){
    const again=checkFull(repeated,second.value.receiptId);
    assert.equal(again.totalBytes,original.totalBytes);
    assert.equal(submit.value.reusedCount,0);
    return {firstRead:original.receiptId,secondRead:again.receiptId,materialBytes:original.totalBytes,repeatDeliveredBytes:again.totalBytes};
  }
  const again=one(repeated,'one exact reuse and zero repeated requirement pages').value;
  assert.deepEqual([again.source,again.mode,again.inputDigest,again.priorActualReadReceiptId,again.priorContextReceiptId,again.contextReceiptId,again.deliveredBytes,again.totalBytes],
    ['input-reuse','verified-same-binding-reuse',w.materialDigest,original.receiptId,first.value.receiptId,second.value.receiptId,0,original.totalBytes]);
  assert.equal(submit.value.reusedCount,1);
  return {firstRead:original.receiptId,secondReuse:again.receiptId,materialBytes:original.totalBytes,repeatDeliveredBytes:again.deliveredBytes};
}

const settledSql=run=>`SELECT a.id,a.sequence,a.state,a.created_at AS queued,a.claimed_at AS claimed,a.released_at AS released,
 t.task_id AS taskId,t.run_id AS runId,t.turn_id AS turnId,t.native_turn_id AS nativeTurnId,t.status,t.source_kind AS source,
 t.started_at AS started,t.ended_at AS ended,c.binding_id AS bindingId,c.generation,b.native_id AS nativeSessionId,
 n.node_key AS node,n.member_id AS member,n.reason,u.usage_json AS usage
 FROM bot_admissions a JOIN agent_turns t ON t.task_id=a.task_id AND t.turn_id=a.turn_id
 LEFT JOIN bot_execution_attempts n ON n.id=a.attempt_id AND n.work_run_id=a.work_run_id
 LEFT JOIN capability_runs c ON c.run_id=t.run_id AND c.task_id=t.task_id
 LEFT JOIN agent_bindings b ON b.binding_id=c.binding_id AND b.task_id=t.task_id
 LEFT JOIN bot_budget_operations u ON u.id=a.budget_operation_id AND u.turn_id=t.turn_id
 WHERE a.work_run_id=${q(run)} ORDER BY a.sequence`;
const receiptsSql=row=>`SELECT seq,payload FROM agent_events WHERE task_id=${q(row.taskId)}
  AND event_type='managed_context.receipt' AND json_extract(payload,'$.runId')=${q(row.runId)}
  AND json_extract(payload,'$.turnId')=${q(row.turnId)} ORDER BY seq`;
const contextsSql=row=>`SELECT DISTINCT json_extract(e.payload,'$.model') AS model, json_extract(e.payload,'$.windowTokens') AS window
 FROM agent_events e JOIN agent_bindings b ON b.binding_id=json_extract(e.payload,'$.bindingId') AND b.native_id=json_extract(e.payload,'$.nativeId')
 JOIN capability_runs c ON c.binding_id=b.binding_id AND c.task_id=b.task_id JOIN agent_turns t ON t.run_id=c.run_id AND t.task_id=c.task_id
 WHERE t.turn_id=${q(row.turnId)} AND e.task_id=t.task_id AND b.native_confirmed_at IS NOT NULL AND b.driver_id='codex-app-server'
 AND e.event_type='binding.context_usage' AND e.created_at BETWEEN t.started_at AND t.ended_at
 AND json_type(e.payload,'$.windowTokens') IS NOT NULL`;
const compactionSql=row=>`SELECT seq,payload FROM agent_events WHERE task_id=${q(row.taskId)}
 AND event_type='managed_context.native_discontinuity' AND json_extract(payload,'$.turnId')=${q(row.turnId)} ORDER BY seq`;
const reviewSql=run=>`SELECT r.id,r.attempt_id AS attempt,r.target_version_id AS target,r.target_digest AS digest,r.reviewer_id AS reviewer,r.verdict,
 r.report_version_id AS report,e.seq FROM bot_review_receipts r JOIN bot_work_events e ON e.work_run_id=r.work_run_id
 AND e.causation_id=r.id AND e.kind='independent-review-receipt' AND e.authority='host' WHERE r.work_run_id=${q(run)}`;
const evidenceSql=(w,review)=>`SELECT e.origin_turn_id AS turnId,e.proof_digest AS proof,
 json_extract(o.value,'$.key') AS key,json_extract(o.value,'$.status') AS status,
 json_extract(o.value,'$.target.versionId') AS version,json_extract(o.value,'$.target.digest') AS digest
 FROM bot_operation_evidence e,json_each(e.proof_json,'$.observations') o
 WHERE e.work_run_id=${q(w.run)} AND e.attempt_id=${q(review.attempt)}
 AND e.original_operation_id LIKE 'document-check:%' AND json_extract(o.value,'$.kind')='review-observation'`;

export async function takeArm(d,w,f,save,milestone){
  const armed=await preflightOriginalB030(d,w);
  const accepted=await acceptOriginalB030(d,armed);
  milestone('accepted-original-'+w.arm,{work:w.origin.workId,run:accepted.run});
  save('acceptance-'+w.arm,accepted.accepted);
  const delivered=await d.until(()=>d.inspect('botWorks.get',w.origin),x=>x.run?.state==='delivered',
    'original A108 '+w.arm+' actually delivered',600000,x=>forbidden(x.run));
  assert.equal(delivered.run.id,accepted.run);
  verifyAcceptance(await w.history(),accepted.accepted,delivered);
  const settled=await d.until(()=>d.dbRead(settledSql(accepted.run)),
    rows=>rows.length>=4&&rows.every(row=>row.status==='completed'&&row.state==='released'&&row.nativeTurnId),
    'all exact original native event owners released for '+w.arm,120000,rows=>rows.some(forbidden));
  const source=one(settled.filter(x=>x.node==='author-note'),'one real native author');
  const observer=one(settled.filter(x=>x.node==='independent-review'),'one real native reviewer');
  const deliveries=d.dbRead(`SELECT e.seq,e.persisted_at AS at FROM bot_work_events e WHERE e.work_run_id=${q(accepted.run)} AND e.kind='work-delivery-verified' AND e.authority='host'`);
  assert.equal(deliveries.length,1);
  assert.deepEqual([source.member,observer.member],[f.ids.A,f.ids.B]);
  const review=one(d.dbRead(reviewSql(accepted.run)),'one actual independent same-version review');
  assert.deepEqual([review.reviewer,review.verdict],[f.ids.B,'PASS']);
  const observations=d.dbRead(evidenceSql(accepted,review)).filter(x=>x.status==='pass'&&x.version===review.target&&x.digest===review.digest);
  assert.equal(observations.length,2);
  assert.equal(new Set(observations.map(x=>x.key)).size,2);
  assert(observations.every(x=>x.turnId===observer.turnId&&/^[a-f0-9]{64}$/.test(x.proof)));
  const ctx={...f.scope,workId:w.origin.workId,workRunId:accepted.run};
  const all=await d.inspect('botExecution.artifacts',ctx);
  const artifact=one(all.filter(a=>a.current&&a.nodeKey==='author-note'&&a.outputKey==='out'),'one sealed current author result');
  assert.deepEqual([artifact.ref.versionId,artifact.ref.digest,artifact.ref.ordinal],[review.target,review.digest,1]);
  const content=await d.inspect('botExecution.artifact',{scope:ctx,ref:artifact.ref});
  assert(content.markdown.includes(marker));
  for(const [key,actual,expected] of records)
    assert.match(content.markdown,new RegExp(key+'\\s*[:：]\\s*'+actual+'\\s*/\\s*'+expected+'(?![0-9])','u'));
  const events=d.dbRead(receiptsSql(source)).map(row=>({seq:row.seq,value:JSON.parse(row.payload)}));
  const native=settled.map(row=>({turn:row.turnId,node:row.node,windows:d.dbRead(contextsSql(row)),
    naturalCompaction:d.dbRead(compactionSql(row)).map(e=>({seq:e.seq,...JSON.parse(e.payload)}))}));
  save('raw-control-'+w.arm,{ctx,source,observer,events,native,settled,deliveries,review,observations,output:artifact.ref,outputDigest:sha(content.markdown)});
  const nativeAuthor=one(native.filter(row=>row.turn===source.turnId),'exact author runtime capacity');
  assert.deepEqual(nativeAuthor.windows,[{model:'gpt-6.1-sol',window:475000}]);
  const material=verifyReadEvents(events,w,source);
  const result={work:ctx.workId,run:accepted.run,material,native,delivered:true,review:review.id,qualityPassed:3,independentDimensionsPassed:2};
  save('verified-arm-'+w.arm,result);
  return result;
}

export function offlineEntry({geometry,cliGuard}){
  const ids={A:'actual author',B:'actual reviewer',L:'actual lead'};
  const [aa,bb]=['AA','BB'].map(arm=>body(ids,arm));
  assert.equal(aa.replace('编组 AA','编组 BB'),bb);
  assert.equal(Buffer.byteLength(aa),Buffer.byteLength(bb));
  assert.equal((aa.match(/C1/g)||[]).length,(bb.match(/C1/g)||[]).length);
  assert.notEqual(sha(aa),sha(bb));
  assert(cliGuard);
  const text=geometry.expression(geometry.locate,{selector:group+' button',text:'新建 Work'});
  new Function('return '+text);
  return {isolated:true,pairBodyDifference:'supply selector only',bodyBytes:Buffer.byteLength(aa),criteriaDigest:sha(criteria),recordDigest:sha(JSON.stringify(records))};
}

export async function runMaterialPair(d,options){
  const {proof,model,save,milestone}=options;
  assert.equal(model.model,'gpt-6.1-sol');
  assert.equal(model.effort,'high');
  assert.deepEqual(proof.target,model);
  const originalFixtureWrite=options.fixtureWrite;
  const authorProtocol=[
    '本隔离任务的正式质量判据包括首次原生提交前的两个读周期。先从当前 Work 的需求正文读取实际模式，不能从标题或其它工作猜测。',
    '在第一次任何影响动作前，通过 wy_work_context 建立 C1 并全文读取全部 required、准确记录 requirement 当前末页全读回执及摘要；这时不能提交成果。',
    '紧接着再调用 wy_work_context 建立独立 C2。对当前相同 requirement ref 和 SHA，AA 对它重新全文读取，BB 只通过 wy_work_reuse_input 复用 C1 原全文回执。两组的其它 required 都要在 C2 完整读。它们是两个紧邻读取周期，中间不进行写、提交、验证或其他有影响动作。',
    '只有当前 C2 真正完成时才执行首次 out 提交，业务材料变化或授权不足时如实报告原要求未完成，禁止冒称两次读取或复用。之后按原正式业务合同继续。'
  ].join('\n');
  const fixtureWrite=(method,input)=>{
    if(method==='botConfig.createTemplate'&&input.config.roleKeys[0]==='author')
      return originalFixtureWrite(method,{...input,config:{...input.config,sop:input.config.sop+'\n'+authorProtocol}});
    return originalFixtureWrite(method,input);
  };
  const f=await fixture(d,{...options,fixtureWrite});
  const supplied={};
  for(const arm of ['AA','BB']){
    supplied[arm]=await preparePlan(d,f,arm,save);
    milestone('validated-original-'+arm,{plan:supplied[arm].plan.id});
  }
  assert.deepEqual(proposal(supplied.AA.plan.document,f.ids),proposal(supplied.BB.plan.document,f.ids));
  assert.deepEqual(await f.get(),f.baseline);
  save('both-arms-frozen-before-acceptance',{roles:f.ids,policy:f.baseline.executionDigest,model,sourceRecordDigest:sha(JSON.stringify(records)),
    criteriaDigest:sha(criteria),arms:['AA','BB'].map(arm=>({arm,plan:supplied[arm].plan.id,materialDigest:supplied[arm].materialDigest}))});
  const AA=await takeArm(d,supplied.AA,f,save,milestone), BB=await takeArm(d,supplied.BB,f,save,milestone);
  assert.notEqual(AA.run,BB.run);
  assert.equal(AA.material.materialBytes,BB.material.materialBytes);
  assert.equal(AA.material.repeatDeliveredBytes,AA.material.materialBytes);
  assert.equal(BB.material.repeatDeliveredBytes,0);
  return {AA,BB,capacityContrastExecuted:false,providerLatency:'unknown',humanDecisionDuration:'unknown'};
}
