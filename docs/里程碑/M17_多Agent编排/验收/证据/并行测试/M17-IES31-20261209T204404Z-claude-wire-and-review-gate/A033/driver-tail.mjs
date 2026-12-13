const group='[data-testid="bot-group"]', details=group+' .wy-bot-work-detail';
const pane=details+' .wy-bot-work-pane', tabs='nav[aria-label="团队工作四页签"] button[role=tab]';
const scope={projectId,teamId,workId:seed.workId,workRunId:seed.workRunId};
const qa=seed.review.qa, targetRef=seed.candidate.ref;
const productLabel=kind==='BLOCKED'?'受阻':'不通过';
const currentReason=kind==='BLOCKED'?'实际证据/环境受阻':'当前目标有明确独立失败';
const byChild=(selector,childText)=>click({selector,childSelector:'strong',childText});
async function enter(){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-project"][data-project-id='+JSON.stringify(projectId)+'] [data-testid="sidebar-project-team"]'});
 await textAt(group+' header h1',seed.teamName);
 await byChild(group+' .wy-bot-work-list button',seed.title);
 await textAt(details+' .wy-bot-detail-head h2',seed.title);
 await textAt(details+' .wy-bot-detail-head','Work '+seed.workId.slice(0,12));
}
async function go(){
 await enter();
 await btn('成果',tabs);
 await textAt(pane,'当前成果与交付质量判决');
 await textAt(pane,'当前必要成果或质量门尚未齐备，不得交付');
 await byChild(pane+' button','out · implementation');
 const selected=await until(()=>obs((selector,ref,qa)=>{
  const el=document.querySelector(selector), selects=Array.from(el?.querySelectorAll('select')??[]);
  const values=selects.flatMap(select=>Array.from(select.options).map(option=>({value:option.value,label:option.textContent?.trim(),selected:option.selected})));
  const gates=Array.from(el?.querySelectorAll('.wy-bot-checklist > div')??[]).map(e=>e.innerText?.trim());
  return {values,gate:gates.find(e=>e?.includes(qa)),artifactDigest:el?.innerText?.includes(ref.digest)===true,
   originalDiff:Array.from(el?.querySelectorAll('button')??[]).some(b=>b.textContent?.includes('查看成果 V1 原版本差异（只读）'))};
 },pane,targetRef,qa.receipt.id),v=>v.artifactDigest&&v.gate?.includes(targetRef.versionId),'Visible original V1 and current independent receipt');
 assert.deepEqual(selected.values,[{value:targetRef.versionId,label:'V1 · '+targetRef.digest.slice(0,12)+' 当前',selected:true}]);
 assert(selected.gate.includes(productLabel));
 assert(selected.gate.includes(currentReason));
 assert(selected.gate.includes(qa.report.versionId));
 assert(selected.gate.includes(qa.receipt.reviewerId));
 assert(selected.gate.includes(qa.evidence.id));
 const product=await readOnly('botExecution.artifactQuality',{scope,ref:targetRef});
 const exact=product.gates.find(g=>g.key===qa.key);
 assert.equal(exact.receiptId,qa.receipt.id);assert.equal(exact.status,kind);
 assert.equal(exact.targetVersionId,targetRef.versionId);assert.equal(exact.reportVersionId,qa.report.versionId);
 assert.equal(exact.reviewerInstanceId,qa.receipt.reviewerId);
 const faults=await readOnly('botExecution.executionFaults',scope);assert.deepEqual(faults,[]);
 const history=await readOnly('botExecution.artifactHistory',{scope,artifactId:targetRef.artifactId});
 assert.deepEqual(history.map(v=>({ref:v.ref,current:v.current,commit:v.gitProof?.commitSha})),[{ref:targetRef,current:true,commit:seed.candidate.commit}]);
 step('actual-candidate-v1-gate',{selected,exact,faults});
 await screenshot('01-exact-v1-and-independent-gate');

 if(selected.originalDiff){
  await btn('查看成果 V1 原版本差异（只读）',pane+' button');
  const diff=await until(()=>obs((sha,base)=>{
   const el=document.querySelector('[data-testid="bot-artifact-diff"]');
   return {seen:!!el,text:el?.innerText??'',exactCommits:el?.querySelector('.agent-diff-message')?.getAttribute('title')===base+' → '+sha};
  },seed.candidate.commit,seed.candidate.base),v=>v.seen&&v.exactCommits&&v.text.includes('基于已封存成果的原 Git 提交，只读'),'Read-only exact Git diff pane');
  step('actual-git-diff',{...diff,text:diff.text.slice(0,4500),commitFromArtifact:seed.candidate.commit});
  await screenshot('02-original-v1-git-diff');
  const available=await obs(()=>Array.from(document.querySelectorAll('button')).filter(b=>b.getBoundingClientRect().width>0).map(b=>b.getAttribute('aria-label')));
  if(available.includes('关闭差异面板'))await click({selector:'button[aria-label="关闭差异面板"]'});
 }
 await btn('任务',tabs);
 await textAt(pane,'实际派发与交接');
 await byChild(pane+' button','qa');
 await textAt(pane,qa.actor.taskId);
 await textAt(pane,'本次成果及复核记录');
 const reviewSummary=pane+' .wy-bot-review-record summary';
 await until(()=>obs((s,label)=>Array.from(document.querySelectorAll(s)).some(e=>e.textContent?.includes('原独立复核收据')&&e.textContent?.includes(label)),reviewSummary,productLabel),Boolean,'Original QA review summary');
 await click({selector:reviewSummary,text:(await obs(s=>Array.from(document.querySelectorAll(s)).find(e=>e.textContent?.includes('原独立复核收据'))?.textContent?.trim(),reviewSummary))});
 const record=await until(()=>obs((s,id)=>Array.from(document.querySelectorAll(s)).map(e=>e.innerText?.trim()).find(e=>e?.includes(id)),pane+' .wy-bot-review-record[open]',qa.receipt.id),Boolean,'Expanded original QA receipt');
 assert(record.includes(qa.receipt.reviewerId)&&record.includes(qa.report.versionId)&&record.includes(targetRef.versionId)&&record.includes(productLabel));
 if(kind==='FAIL')assert(record.includes(qa.findings[0].id)&&record.includes(qa.findings[0].description));
 const actualQA=await readOnly('botExecution.attemptOutcomes',{scope,attemptId:qa.attemptId});
 assert(actualQA.recordedReviews.some(r=>r.id===qa.receipt.id&&r.verdict===kind));
 const reportLine='report · V1 · 当前版本 · '+qa.report.digest.slice(0,12);
 await textAt(pane,reportLine.split(' · ')[0]);
 await click({selector:pane+' details summary',text:reportLine});
 await textAt(pane,qa.detail);
 step('actual-qa-report-and-receipt',{record,independentRole:qa.receipt.reviewerId,reportLine,originalReason:qa.detail,attemptId:qa.attemptId});
 await screenshot('03-exact-qa-report-and-receipt');

 const overview=await obs(selector=>{
  const el=document.querySelector(selector),all=Array.from(el?.querySelectorAll('button')??[]);
  return {visibleText:el?.innerText??'',actionLabels:all.map(b=>b.getAttribute('aria-label')||b.textContent?.trim()).filter(Boolean)};
 },details);
 assert(!overview.visibleText.includes('执行故障：'));
 assert(!overview.actionLabels.some(label=>/授权一次有界返工|重新复核|重新审核/.test(label)));
 if(kind==='BLOCKED'){
  assert(!overview.visibleText.includes('当前目标有明确独立失败'));
  assert(!overview.visibleText.includes('新版须接受当前必要独立复核'));
 }
 await click({selector:details+' button[aria-label="工作信息"]'});
 await textAt(details,'控制原因（真实宿主决策）');
 const continuation=await obs(s=>{
  const buttons=Array.from(document.querySelector(s)?.querySelectorAll('button')??[]);
  return buttons.filter(b=>['暂停','继续','取消并等待原收尾'].includes(b.textContent?.trim())).map(b=>({label:b.textContent?.trim(),disabled:b.disabled}));
 },details);
 assert(continuation.some(b=>b.label==='继续'&&b.disabled));
 step('available-entry-remains-guarded',{actionLabels:overview.actionLabels,continuation,observedFailureCycle:qa.count,executedReviewRetry:false});
 await screenshot('04-guarded-user-entry');
}

try{
 await start('same-approved-sha-'+kind.toLowerCase());
 await go();
 result.passed=true;
}catch(error){
 result.failure={message:String(error?.message??error),stack:String(error?.stack??'')};
 process.exitCode=1;save();
 if(app&&current)try{await screenshot('failure');}catch(error){result.screenshotError=String(error);}
}finally{
 if(app)try{await stop();}catch(error){result.cleanupError=String(error);process.exitCode=1;}
 try{
  const closed=inspect();saveJSON('closed-'+kind,closed);
  const {run:beforeRun,...before}=preflight,{run:afterRun,...after}=closed;
  assert.deepEqual(after,before,'Original proof, attempts, receipts, author V1, failure cycle, credentials and project files');
  result.businessRowsRetained=true;result.hostLifecycle={beforeRun,afterRun};
 }catch(error){result.closedAuditError=String(error);process.exitCode=1;}
 save();
}
