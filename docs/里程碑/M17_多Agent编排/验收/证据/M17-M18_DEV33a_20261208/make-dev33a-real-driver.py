from pathlib import Path
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip())
s=(R/'DEV33-real-document-resume2-driver.mjs').read_text()
def rep(a,b):
 global s
 assert s.count(a)==1,(s.count(a),a[:160])
 s=s.replace(a,b)
rep("DEV33-release/mac-arm64/WillYou.app","DEV33a-release/mac-arm64/WillYou.app") if s.count("DEV33-release/mac-arm64/WillYou.app")==1 else None
s=s.replace("DEV33-release/mac-arm64/WillYou.app","DEV33a-release/mac-arm64/WillYou.app")
rep("process.argv[2]||'DEV33-real-document-work-resume2'","process.argv[2]||'DEV33a-real-document-continue'")
rep("const upstream=https.request(url,{method:'POST',headers,agent:upstreamAgent},response=>{row.status=response.statusCode;const out={...response.headers};for(const n of ['connection','transfer-encoding','keep-alive','location'])delete out[n];res.writeHead(response.statusCode??502,out).flushHeaders();save();void pipeline(response,res).catch(()=>{response.destroy();res.destroy();});});\n upstream.on('error',()=>{row.status=502;save();if(!res.headersSent)res.writeHead(502).end();else res.destroy();});res.on('close',()=>{if(!res.writableFinished)upstream.destroy();});upstream.end(body);", """const upstream=https.request(url,{method:'POST',headers,agent:upstreamAgent},response=>{
  row.status=response.statusCode;const out={...response.headers};for(const n of ['connection','transfer-encoding','keep-alive','location'])delete out[n];
  const isSse=String(response.headers['content-type']??'').includes('text/event-stream'),enc=response.headers['content-encoding']??'identity';
  row.response={sse:isSse,encoding:['identity','gzip','br','deflate'].includes(enc)?enc:'other',bytes:0,end:false,complete:false,aborted:false,pipelineFinished:false,messageStop:isSse&&enc==='identity'?false:null,sseError:isSse&&enc==='identity'?false:null};
  let tail='';
  response.on('data',chunk=>{row.response.bytes+=chunk.length;if(row.response.messageStop!==null){const sample=tail+chunk.toString('utf8');if(/event:\\s*message_stop/.test(sample))row.response.messageStop=true;if(/event:\\s*error/.test(sample))row.response.sseError=true;tail=sample.slice(-80);}});
  response.on('end',()=>{row.response.end=true;row.response.complete=response.complete;save();});
  response.on('aborted',()=>{row.response.aborted=true;save();});
  res.on('finish',()=>{row.response.downstreamFinish=true;save();});
  res.writeHead(response.statusCode??502,out).flushHeaders();save();
  void pipeline(response,res).then(()=>{row.response.pipelineFinished=true;save();}).catch(error=>{row.response.pipelineError=typeof error?.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:'pipeline-error';save();response.destroy();res.destroy();});
 });
 upstream.on('error',error=>{if(row.status===null)row.status=502;row.upstreamError=typeof error?.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:'transport-error';save();if(!res.headersSent)res.writeHead(502).end();else res.destroy();});res.on('close',()=>{if(!res.writableFinished){row.downstreamAborted=true;save();upstream.destroy();}});upstream.end(body);""")
rep("let project,team,profile,target,work,scope,runScope,templates=[],lead,writer,reviewer;","let project,team,profile,target,work,scope,runScope,templates=[],lead,writer,reviewer,explicitTurn;")
s=s.replace("if(last.candidate?.state==='validated'&&prep.length&&prep.every(t=>!['accepted','dispatching','started'].includes(t.status)))","if(last.candidate?.state==='validated'&&last.candidate.source.turnId===explicitTurn&&prep.some(t=>t.turn_id===explicitTurn&&t.status==='completed')&&prep.every(t=>!['accepted','dispatching','started'].includes(t.status)))")
rep("if(prep.some(t=>['failed','unknown','canceled','interrupted'].includes(t.status)))throw Error('Original preparation terminal, no automatic reissue: '+JSON.stringify(prep));","if(prep.some(t=>t.turn_id===explicitTurn&&['failed','unknown','canceled','interrupted'].includes(t.status)))throw Error('New explicitly authorized original-Work turn failed; no further issue: '+JSON.stringify(prep));")
rep("assert.equal((await briefProfileRows()).length,2);","assert.equal((await briefProfileRows()).length,3);")
rep("assert.equal(before.length,2);","assert.equal(before.length,3);")
rep("v=>v.length===3,'one new original qualified request'","v=>v.length===4,'one new original qualified request'")
rep("requestId=entered[2].request_id;","requestId=entered[3].request_id;")
rep("v=>v.length===3&&v[2].state!=='running'","v=>v.length===4&&v[3].state!=='running'")
rep("assert.equal(latest[2].request_id,requestId);assert.equal(latest[2].state,'verified',clean(latest[2].stage));assert(latest[2].evidence_digest);","assert.equal(latest[3].request_id,requestId);assert.equal(latest[3].state,'verified',clean(latest[3].stage));assert(latest[3].evidence_digest);")
a=s.index(" const prep=await record('M17 A003")
b=s.index("  const plan=await waitPlan()",a)
s=s[:a]+""" const prep=await record('M17 A003 A011 / M18 B021 B022 original failure and explicit new Work reply','actual same original confirmed synthetic Work and preparation task, failure preserved; distinct user clarification via actual UI (not resend)',async()=>{
  fixture.stage='preparation';await click(button('打开团队群'));await wait(by('[data-testid=bot-group]'));
  const rows=await app.invoke('botWorks.list',scopeFor(project,team));const matches=rows.filter(w=>w.requirement.title===workTitle);
  assert.equal(matches.length,1);work=matches[0];scope={...scopeFor(project,team),workId:work.id,origin:work.origin};
  assert.equal(work.id,'f33bc6ee-dd21-4e10-b162-05d0029f281d');assert.equal(work.state,'confirmed');assert.equal(work.run,null);
  assert.equal(work.requirement.id,'5598a63e-2e5b-466a-8bd6-d0b8006b06d8');assert.equal(work.confirmation.id,'36ea914c-22b4-414b-a2a9-d1864e5b6d9a');
  assert(work.requirement.markdown.includes(authorLiteral)&&work.requirement.acceptanceCriteria.length===1);
  await expectText(workTitle);await expectText('供应商响应流中断；原回执已保留。');await expectText('原输入已保留，不自动重新发行');
  assert.equal(await has(button('由负责人准备计划')),false);await shot('actual-original-preparation-failure');
  const before=inspectWork(),prior=before.turns[0];
  assert.equal(before.run.length,0);assert.equal(before.actor.length,1);assert.equal(before.actor[0].task_id,'7baed907-70b6-46cf-81ae-ccf268fc7c4c');
  assert.equal(before.turns.length,1);assert.equal(prior.turn_id,'0d768408-c496-4edb-a2c2-cbca21434aec');assert.equal(prior.status,'failed');
  assert.equal(before.admissions.length,1);assert.equal(before.admissions[0].state,'released');assert.equal((await readPlan()).candidate,null);
  const clarification='请在当前这一个已确认 Work 中继续制定候选计划（不是重发原失败回合，也不改范围/权限/确认稿）。本次工具 wy_work_input 返回 text 时请直接读取准确 UTF-8 并继续 nextOffset，严禁猜测 Base64 中的字面值。请重新读取当前及全部 required 输入后直接用一个 wy_work_submit_plan 调用提交符合合同的简明候选，不需要先长篇总结。按现有两个不同成员和准确文档判据，作者 result 精确为“'+authorLiteral+'”，独立报告 target 精确为“'+reportLiteral+'”，无额外空格或引号；只使用已提供的私有文档政策和准确匹配的已核作者方法。';
  await click(button('回复当前工作'));await input(by('textarea[aria-label="给团队发消息"]'),clarification);
  await click(accessible('发送给团队'));
  const receipt=await waitActual(()=>rowsForTable('bot_group_messages','id,client_request_id,work_id,recipient_instance_id,recipient_revision_id,source_task_id,source_turn_id,state'),v=>v.length===1&&v[0].state==='queued','exact new explicit group reply receipt',25000);
  assert.equal(receipt[0].source_task_id,before.actor[0].task_id);assert.equal(receipt[0].recipient_instance_id,lead.id);explicitTurn=receipt[0].source_turn_id;
  assert(explicitTurn&&explicitTurn!==prior.turn_id);
  result.explicitReply={receipt:receipt[0],priorFailedTurn:prior};save();
  await shot('actual-new-same-work-reply');
"""+s[b:]
# Ensure potential downstream helper searches still identify this exact setup.
rep("if(!prep)throw Error('original actual preparation failed/unknown; no reissue');","if(!prep)throw Error('new explicit original-Work continuation failed/unknown; no further issue');")
# The current require/explicit binding check remains original.
rep("  return {work:work.id,requirement:work.requirement.id,confirmation:work.confirmation.id,plan,leadTask:task,originalPrepActor:all.actor[0],turns:all.turns,admissions:all.admissions};",
"""  assert.equal(plan.source.turnId,explicitTurn);
  const readRows=sql("SELECT json_extract(payload,'$.source') source,json_extract(payload,'$.turnId') turnId,json_extract(payload,'$.inputRef') inputRef,json_extract(payload,'$.complete') complete FROM agent_events WHERE task_id="+q(task.id)+" AND event_type='managed_context.receipt' AND json_extract(payload,'$.turnId')="+q(explicitTurn)+" ORDER BY seq");
  assert(readRows.some(x=>x.source==='input-read'&&x.complete===1&&x.inputRef==='requirement:'+work.requirement.id));
  return {work:work.id,requirement:work.requirement.id,confirmation:work.confirmation.id,plan,leadTask:task,originalPrepActor:all.actor[0],turns:all.turns,admissions:all.admissions,explicitReply:receipt[0],newReadReceipts:readRows};""")
(R/'DEV33a-real-document-continue-driver.mjs').write_text(s)
