import assert from 'node:assert/strict';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { asar, checkOwner, exists, main, mark, proveCurrent, quote, recordRoot, root, sha, uuid, withinRoot } from './qualify-a76.mjs';

export const roleKey='document-author';
export const names={P1:'M17-A007 合成项目 P1',P2:'M17-A007 独立对照 P2',same:'M17-A007 同名文档作者'};
export const sql={
  attempt:workRunId=>`SELECT x.id AS attemptId,x.node_key AS node,x.state,x.member_id AS memberId,x.member_revision_id AS revisionId,
    x.agent_task_id AS taskId,x.agent_run_id AS runId,x.agent_turn_id AS turnId,x.contract_digest AS contractDigest,t.status AS turnState,
    t.native_turn_id AS nativeTurn,b.native_id AS nativeSession,c.driver_id AS driverId,b.profile_id AS profileId,a.state AS admissionState,
    json_extract(a.request_json,'$.model') AS model,json_extract(a.request_json,'$.effort') AS effort,json_extract(a.resource_proof_json,'$.kind') AS scope
    FROM bot_execution_attempts x JOIN agent_turns t ON t.turn_id=x.agent_turn_id AND t.task_id=x.agent_task_id AND t.run_id=x.agent_run_id
    JOIN capability_runs c ON c.run_id=t.run_id AND c.task_id=t.task_id JOIN agent_bindings b ON b.binding_id=c.binding_id
    JOIN bot_admissions a ON a.work_run_id=x.work_run_id AND a.attempt_id=x.id AND a.task_id=t.task_id AND a.turn_id=t.turn_id WHERE x.work_run_id=${quote(workRunId)} ORDER BY x.node_key,x.ordinal`,
  artifacts:workRunId=>`SELECT a.node_key AS node,a.output_key AS outputKey,v.id AS versionId,v.ordinal,v.digest,v.attempt_id AS attemptId,v.author_id AS authorId,
    v.source_task_id AS taskId,v.source_run_id AS runId,v.source_turn_id AS turnId FROM bot_artifacts a JOIN bot_artifact_versions v ON v.id=a.current_version_id WHERE a.work_run_id=${quote(workRunId)} ORDER BY a.node_key,a.output_key`,
  versions:workRunId=>`SELECT v.id,v.ordinal FROM bot_artifact_versions v JOIN bot_artifacts a ON a.id=v.artifact_id WHERE a.work_run_id=${quote(workRunId)} ORDER BY a.node_key,a.output_key,v.ordinal`,
  review:workRunId=>`SELECT reviewer_id AS reviewerId,target_version_id AS targetVersion,target_digest AS targetDigest,verdict FROM bot_review_receipts WHERE work_run_id=${quote(workRunId)} ORDER BY created_at,id`,
  delivery:workRunId=>`SELECT id,seq FROM bot_work_events WHERE work_run_id=${quote(workRunId)} AND kind='work-delivery-verified' AND authority='host' ORDER BY seq`,
  run:workRunId=>`SELECT r.id,r.state,r.work_id AS workId,r.team_id AS teamId,r.project_id AS projectId,r.current_plan_revision_id AS planId,s.execution_digest AS executionDigest,s.snapshot_json AS snapshot,p.document_json AS document FROM bot_work_runs r JOIN bot_team_execution_snapshots s ON s.id=r.snapshot_id AND s.work_run_id=r.id JOIN bot_plan_revisions p ON p.id=r.current_plan_revision_id AND p.work_id=r.work_id WHERE r.id=${quote(workRunId)}`,
  rejected:workId=>`SELECT id AS prepareId,work_id AS workId,client_request_id AS requestId,state,reject_reason AS reason,receipt_id AS receiptId,intent_digest AS intentDigest,work_run_id AS formalRun FROM bot_launch_preparations WHERE work_id=${quote(workId)} ORDER BY prepared_at,id`,
  rejectedCounts:workId=>`SELECT (SELECT count(*) FROM bot_work_runs WHERE work_id=${quote(workId)}) AS runs,(SELECT count(*) FROM bot_execution_attempts WHERE work_id=${quote(workId)}) AS attempts,(SELECT count(*) FROM bot_admissions WHERE work_id=${quote(workId)} AND attempt_id IS NOT NULL) AS nodeAdmissions`,
};
const stageLabels={default:'无显式成员',explicit:'显式 C',revoke:'撤去默认能力',reselect:'同名改选 C'};
const membersPanel='[data-testid="project-bots"]';
const group='[data-testid="bot-group"]';
const draft='[data-testid="bot-work-draft"]';
const requirement='[data-testid="bot-requirement-card"]';
const pane=group+' .wy-bot-work-pane';
const one=(rows,message)=>(assert.equal(rows.length,1,message),rows[0]);
const sorted=arr=>[...arr].sort();
const digest=value=>sha(JSON.stringify(value));
const planned=(lane,who)=>({title:'M17-A007 '+stageLabels[lane],
  marker:'A007_SCOPE_'+lane.toUpperCase(),
  body:`仅使用本次合成需求制作私有团队说明与独立审查。最终文档正文写入 A007_SCOPE_${lane.toUpperCase()}。复核以确切当前版本和实际正文为据。作者成果为 generic V1，必须在 result 段保留该文本。author-note 的 AC1 用 documentCheck（section-text / outputKey note / section result / match contains）核这段，独审报告 review V1；独立复核的技术与业务判据各留真实证据。无外部项目素材，无 Git 写入，无外部任务。\n\n候选任务使用角色 ${roleKey}、节点 author-note 和 independent-review；实际作者和复核者按已冻结成员、配置与复核绑定确定。作者输出键 note，独立复核只读原产物，为 author-note 的现行 note 发正式技术及业务判据，给普通文档原始内容保留唯一版本。确认后由负责人真正提交计划。stages 只有 id 和 title，任务依赖用 {itemId}，非本轮已有候选的 baseRevisionId 和 revisionReason 用 null。作者和审核的 access 使用 enforced-read-only / private-work-documents / willyou-host-private-documents-v1，paths 为空。两节点引用真正本次确认稿，validation.expected 必须是非空字符串；failurePolicy 含 automaticTransientRetry 及 onBusinessFailure。审核节点独立输出 review V1。默认 reviewer 在 verdict 段仅于实际核验后写入「已核当前原文」，其 AC1 documentCheck 为 section-text / 指向其 review 输出 / verdict / contains。author self-check 后，同版独审由宿主实际自动登记，负责人等通知，不自行代派复核。只有实际结果齐全才收原交付。`+
    (lane==='explicit'?`\n本 Work 明确选择同名成员 C，精确实例 ${who}，请写入 selection.kind=explicit 和明确理由，禁止据名称或默认改回 A。`:'\n本 Work 不点名任何成员。沿用团队冻结角色默认，按同一默认配置准备并开始。'),
  criterion:`最终说明正文应包含 A007_SCOPE_${lane.toUpperCase()}，对应真实当前版本、原实际作者和原独立复核。`,
});

export function assertPlan(document, lane, ids) {
  const candidate=lane==='explicit'||lane==='reselect'?'C':'A';
  const reviewer=candidate==='A'?'B':'D';
  assert.equal(document.entries.length,2);
  const author=one(document.entries.filter(x=>x.kind==='task'&&x.id==='author-note'),'actual exact author node');
  const check=one(document.entries.filter(x=>x.kind==='task'&&x.id==='independent-review'),'actual independent reviewer node');
  assert.equal(author.ownerInstanceId,ids[candidate]);
  assert.equal(author.roleKey,roleKey);
  if(lane==='explicit') {
    assert.equal(author.selection?.kind,'explicit');
    assert(author.selection.reason.trim());
  } else assert.deepEqual(author.selection??{kind:'default'},{kind:'default'});
  assert.equal(check.ownerInstanceId,ids[reviewer]);
  for(const node of [author,check]) {
    assert.equal(node.access.workspace,'private-work-documents');
    assert.equal(node.access.mode,'enforced-read-only');
    assert.equal(node.access.policyRef,'willyou-host-private-documents-v1');
    assert.deepEqual(node.access.paths,[]);
    assert.deepEqual(node.methods??[],[]);
  }
  const target={node:{itemId:'author-note'},outputKey:'note'};
  assert.equal(author.outputs.length,1);
  assert.equal(author.outputs[0].key,target.outputKey);
  assert.deepEqual(author.outputs[0].template,{kind:'generic',version:1});
  assert(author.validation.some(v=>v.criterionIds.includes('AC1')&&v.documentCheck?.kind==='section-text'&&
    v.documentCheck.outputKey==='note'&&v.documentCheck.section==='result'&&v.documentCheck.match==='contains'&&v.documentCheck.text===planned(lane).marker));
  assert.deepEqual(check.dependsOn,[target.node]);
  const gate=one(document.checks.filter(g=>g.binding.kind==='member-review'),'properly frozen independent check');
  assert.deepEqual(gate.binding,{kind:'member-review',authorInstanceId:ids[candidate]});
  assert.deepEqual(gate.target,target);
  assert.deepEqual(gate.reviewer,{itemId:'independent-review'});
  assert.deepEqual(sorted(gate.dimensions.map(x=>({technical:'技术',business:'业务'})[x]??x)),['技术','业务'].sort());
  return {candidate,reviewer,authorNode:author.id,reviewNode:check.id,selection:author.selection??{kind:'default'}};
}
const wait=(driver,fn,match,description,time=15000)=>driver.until(fn,match,description,time);
const publicTeam=(driver,ids)=>driver.inspect('botTeams.team',{projectId:ids.P1,teamId:ids.team});
const currentMember=(team,id)=>one(team.members.filter(member=>member.id===id),'exact named member instance');
function currentDefault(team) {
  return one(team.ruleRevision.rules.roleDefaults.filter(v=>v.roleKey===roleKey),'one role default').instanceId;
}
export function verifyRoster(team, ids, q) {
  assert.equal(team.projectId,ids.P1);
  assert.equal(team.id,ids.team);
  assert.equal(team.groupId,ids.G);
  assert.equal(team.leadInstanceId,ids.L);
  assert.equal(currentDefault(team),ids.A);
  for(const key of 'LABCD') assert.equal(currentMember(team,ids[key]).state,'active');
  const a=currentMember(team,ids.A),c=currentMember(team,ids.C);
  assert.equal(a.revision.config.name,names.same);
  assert.equal(c.revision.config.name,names.same);
  assert(a.revision.config.roleKeys.includes(roleKey)&&a.revision.config.roleKeys.length>=2);
  assert(c.revision.config.roleKeys.includes(roleKey));
  assert.deepEqual(a.revision.config.model,q.codex.target);
  assert.deepEqual(c.revision.config.model,q.claude.target);
  assert.deepEqual(a.revision.review,{kind:'required',reviewerInstanceId:ids.B});
  assert.deepEqual(c.revision.review,{kind:'required',reviewerInstanceId:ids.D});
  assert.notEqual(a.revision.id,c.revision.id);
  return {executionDigest:team.executionDigest,ruleId:team.ruleRevision.id,memberRevisions:Object.fromEntries([...('LABCD')].map(k=>[k,currentMember(team,ids[k]).revision.id]))};
}
function verifySeparateProject(record,ids) {
  for(const k of ['P1','P2','team','teamP2','directoryId','G','T','O','Q','L','A','B','C','D','E']) assert.match(ids[k],uuid,k);
  assert.equal(new Set(['P1','P2','team','teamP2','G','T','O','Q','L','A','B','C','D','E'].map(k=>ids[k])).size,14);
  for(const [project,relativePath] of [['P1','project-p1'],['P2','project-p2']]) {
    const path=join(root,relativePath);
    assert.equal(record[project].id,ids[project]);
    assert.equal(record[project].path,withinRoot(root,path));
    assert.equal(lstatSync(path).mode&0o777,0o700);
    assert.equal(record[project].name,names[project]);
  }
  assert.equal(record.P2.memberId,ids.E);
  assert.equal(record.P2.teamId,ids.teamP2);
  assert.equal(record.P2.work.projectId,ids.P2,'original distinct Work control exists');
  for(const key of ['T','O','Q']) assert.equal(record.taskIds[key],ids[key]);
  assert.equal(record.ordinaryTaskHasBot,false);
  assert.equal(record.requiredMethodsVerified,true);
  assert.match(record.digest,/^[a-f0-9]{64}$/);
}

export async function prepareWork(d, ids, lane) {
  assert(Object.hasOwn(stageLabels,lane));
  assert(!exists(lane+'-draft-intent'));
  const request=planned(lane,ids.C);
  const core={projectId:ids.P1,teamId:ids.team};
  const all=()=>d.inspect('botWorks.list',core);
  assert(!(await all()).some(w=>w.requirement.title===request.title));
  await d.openTeamThroughUi(ids);
  await d.button('新建 Work',group+' header button');
  await d.fill({selector:draft+' input[placeholder="例如：完善工作流中的任务提醒"]'},request.title);
  await d.select({selector:draft+' select',label:'项目工作目录'},ids.directoryId);
  await d.fill({selector:draft+' textarea',label:'需求正文（Markdown）'},request.body);
  await d.fill({selector:draft+' [aria-label="验收条件 1"]'},request.criterion);
  mark(lane+'-draft-intent',{caseId:'M17-A007',title:request.title,groupId:ids.G,directoryId:ids.directoryId,inputDigest:digest(request)});
  await d.button('保存需求草稿',draft+' button');
  const item=await wait(d,async()=>(await all()).find(w=>w.requirement.title===request.title),w=>w?.state==='draft','sole exact UI-created draft');
  assert.equal(item.directoryId,ids.directoryId);
  assert.equal(item.requirement.markdown,request.body);
  assert.deepEqual(item.requirement.acceptanceCriteria,[{id:'AC1',description:request.criterion}]);
  const key={...core,workId:item.id};
  const origin={...key,origin:{kind:'group',groupId:ids.G}};
  const current=()=>d.inspect('botWorks.get',origin);
  await d.button('确认此需求版本',requirement+' button');
  const confirmed=await wait(d,current,w=>w?.state==='confirmed','exact original draft confirmed');
  assert.equal(confirmed.run,null);
  assert.equal(confirmed.confirmation.revisionId,item.requirement.id);
  const prep=()=>d.inspect('botWorks.planningStatus',origin);
  assert.equal((await prep()).checks.find(c=>c.key==='role-and-access')?.state,'verified');
  mark(lane+'-planning-intent',{origin,revision:item.requirement.id,requirementDigest:item.requirement.digest});
  await d.button('由负责人准备计划',pane+' button');
  const original=await wait(d,prep,p=>['completed','failed','interrupted','unknown','canceled'].includes(p.originalTurn?.status),'original planning turn terminal',420000);
  const proposed=await d.inspect('botPlans.current',key);
  const historyRows=await d.inspect('botPlans.history',key);
  mark(lane+'-planning-terminal',{workId:item.id,originalTurn:original.originalTurn,history:historyRows});
  if(original.originalTurn.status!=='completed'||proposed.candidate?.state!=='validated'){
    throw Error('Original planning turn ended without a validated plan; retain its original Work and all diagnostics');
  }
  const plan=proposed.candidate;
  const choice=assertPlan(plan.document,lane,ids);
  assert.equal(original.originalTurn.id,plan.source.turnId);
  assert.equal(plan.requirementRevisionId,item.requirement.id);
  assert.equal((await current()).run,null);
  if(lane==='explicit') await d.select({selector:pane+' select',label:'本次成员 '+roleKey},ids.C);
  else assert.equal(await d.currentSelectionThroughUi({selector:pane+' select',label:'本次成员 '+roleKey}), '');
  const history=()=>d.inspect('botWorks.launchHistory',origin);
  assert.deepEqual(await history(),[]);
  mark(lane+'-preflight-intent',{origin,planId:plan.id,choice});
  await d.button('运行启动预检',pane+' button');
  const rows=await wait(d,history,v=>v.length===1,'exact real current original preflight',45000);
  const prepared=rows[0];
  assert.equal(prepared.state,'prepared');
  const witness={lane,origin,key,choice,planId:plan.id,configDigest:plan.configDigest,prepareId:prepared.prepareId,requestId:prepared.clientRequestId,intentDigest:prepared.intentDigest};
  mark(lane+'-prepared',witness);
  await d.shot('A007-'+lane+'-prepared');
  return witness;
}

export function captureResult(d, stage, workRunId, ids, proof) {
  const run=one(d.dbRead(sql.run(workRunId)),'real frozen Work');
  assert.equal(run.state,'delivered');
  assert.equal(run.workId,stage.key.workId);
  assert.equal(run.planId,stage.planId);
  assert.equal(run.projectId,ids.P1);
  assert.equal(run.teamId,ids.team);
  assert.equal(run.executionDigest,stage.configDigest);
  assert.deepEqual(assertPlan(JSON.parse(run.document),stage.lane,ids),stage.choice);
  const frozen=JSON.parse(run.snapshot).team;
  const members=frozen.allMemberBindings;
  const who=one(members.filter(m=>m.id===ids[stage.choice.candidate]),'frozen original actor');
  const defaultId=one(frozen.ruleRevision.rules.roleDefaults.filter(v=>v.roleKey===roleKey),'frozen role default').instanceId;
  assert.equal(defaultId,stage.lane==='reselect'?ids.C:ids.A);
  assert.deepEqual(who.config.model,proof.target);
  const actual=d.dbRead(sql.attempt(workRunId));
  assert.equal(actual.length,2,'the accepted case must have one actual producer and one actual independent reviewer');
  const author=one(actual.filter(x=>x.node===stage.choice.authorNode),'unique actual author');
  const review=one(actual.filter(x=>x.node===stage.choice.reviewNode),'unique actual reviewer');
  assert.equal(author.memberId,who.id);
  assert.equal(author.revisionId,who.revisionId);
  assert.equal(review.memberId,ids[stage.choice.reviewer]);
  assert.notEqual(author.taskId,review.taskId);
  assert.notEqual(author.nativeSession,review.nativeSession);
  for(const original of actual) {
    assert.equal(original.state,'completed');
    assert.equal(original.turnState,'completed');
    assert.equal(original.admissionState,'released');
    assert.equal(original.scope,'private-documents');
    assert(original.nativeTurn&&original.nativeSession);
  }
  assert.deepEqual([author.driverId,author.profileId,author.model,author.effort],[proof.driverId,proof.target.profileId,proof.target.model,proof.target.effort]);
  const artifacts=d.dbRead(sql.artifacts(workRunId));
  assert.deepEqual(d.dbRead(sql.versions(workRunId)).map(v=>v.id).sort(),artifacts.map(a=>a.versionId).sort());
  const produced=one(artifacts.filter(a=>a.attemptId===author.attemptId),'unique current formal author version');
  assert.deepEqual([produced.ordinal,produced.authorId,produced.taskId,produced.runId,produced.turnId],[1,author.memberId,author.taskId,author.runId,author.turnId]);
  const verdicts=d.dbRead(sql.review(workRunId)).filter(v=>v.targetVersion===produced.versionId);
  assert(verdicts.length>0);
  assert(verdicts.every(v=>v.reviewerId===review.memberId&&v.targetDigest===produced.digest&&v.verdict==='PASS'));
  const delivery=one(d.dbRead(sql.delivery(workRunId)),'unique formally verified business delivery');
  return {stage,workRunId,author,review,produced,verdicts,delivery,proof,historyDigest:digest({run,actual,artifacts,verdicts,delivery})};
}

async function acceptGood(d,stage,ids,proof) {
  mark(stage.lane+'-accept-intent',stage);
  await d.button('确认启动',pane+' button');
  const fetch=()=>d.inspect('botWorks.get',stage.origin);
  const accepted=await wait(d,fetch,w=>w.run?.id,'real formal accepted original Work',45000);
  const receipt=one(await d.inspect('botWorks.launchHistory',stage.origin),'exact accepted start receipt');
  assert.equal(receipt.state,'accepted');
  assert.equal(receipt.prepareId,stage.prepareId);
  assert.equal(receipt.clientRequestId,stage.requestId);
  mark(stage.lane+'-accepted',{id:accepted.run.id,receiptId:receipt.receipt?.id,stage});
  await d.shot('A007-'+stage.lane+'-accepted');
  const fresh=await wait(d,fetch,w=>['delivered','cancelled','unknown','failed'].includes(w.run?.state),'original Work reached genuine terminal state',360000);
  assert.equal(fresh.run.id,accepted.run.id);
  await d.guard();
  const evidence=captureResult(d,stage,accepted.run.id,ids,proof);
  mark(stage.lane+'-delivered',evidence);
  await d.shot('A007-'+stage.lane+'-delivered');
  return evidence;
}

export async function runA007(d,ids,qualifications) {
  const owner=await checkOwner(d);
  assert(!exists('a007-run-intent'));
  const fixtureBefore=await d.observeF1Controls(ids);
  verifySeparateProject(fixtureBefore,ids);
  const q={codex:await proveCurrent(d,'codex',qualifications.codex.target),claude:await proveCurrent(d,'claude',qualifications.claude.target)};
  assert.deepEqual(q,qualifications);
  const teamBefore=verifyRoster(await publicTeam(d,ids),ids,q);
  assert.deepEqual(await d.inspect('botWorks.list',{projectId:ids.P1,teamId:ids.team}),[]);
  mark('a007-run-intent',{owner,asar,main,ids,teamBefore,fixtureBefore,q});
  const oldDefault=await acceptGood(d,await prepareWork(d,ids,'default'),ids,q.codex);
  const explicit=await acceptGood(d,await prepareWork(d,ids,'explicit'),ids,q.claude);
  assert.equal(oldDefault.stage.configDigest,explicit.stage.configDigest);
  for(const field of ['taskId','runId','turnId','nativeTurn','nativeSession','attemptId','profileId','driverId']) assert.notEqual(oldDefault.author[field],explicit.author[field]);
  assert.deepEqual(verifyRoster(await publicTeam(d,ids),ids,q),teamBefore);
  const revoked=await prepareWork(d,ids,'revoke');
  await d.openExactMemberThroughUi({projectId:ids.P1,teamId:ids.team,instanceId:ids.A});
  mark('revoke-ui-intent',{workId:revoked.key.workId,requestId:revoked.requestId,member:ids.A});
  await d.button('停用',membersPanel+' .wy-bot-member-detail button');
  const afterDisable=await wait(d,()=>publicTeam(d,ids),team=>currentMember(team,ids.A).state==='disabled','old exact default disabled');
  assert.equal(currentDefault(afterDisable),ids.A);
  assert.equal(currentMember(afterDisable,ids.C).state,'active');
  assert.notEqual(afterDisable.executionDigest,teamBefore.executionDigest);
  await d.openExistingWorkThroughUi({scope:revoked.origin,title:planned('revoke').title});
  const oldRow=one(await d.inspect('botWorks.launchHistory',revoked.origin),'exact still-prepared old key');
  assert.equal(oldRow.clientRequestId,revoked.requestId);
  assert.equal(oldRow.prepareId,revoked.prepareId);
  assert.equal(oldRow.state,'prepared');
  mark('revoke-confirm-intent',revoked);
  await d.button('确认启动',pane+' button');
  const rejected=await wait(d,async()=>one(await d.inspect('botWorks.launchHistory',revoked.origin),'same original request'),x=>x.state==='rejected','same closed rejection with no auto substitute',45000);
  assert.equal(rejected.clientRequestId,revoked.requestId);
  assert.equal(rejected.prepareId,revoked.prepareId);
  assert.equal(rejected.receipt.reason,'configuration-drift');
  await d.guard();
  const oldRejection=one(d.dbRead(sql.rejected(revoked.key.workId)),'one durable rejected old key');
  assert.equal(oldRejection.formalRun,null);
  assert.deepEqual(d.dbRead(sql.rejectedCounts(revoked.key.workId)),[{runs:0,attempts:0,nodeAdmissions:0}]);
  mark('same-original-request-rejected',{revoked,oldRejection});
  await d.shot('A007-old-request-no-substitution');
  await d.openTeamRulesThroughUi(ids);
  await d.select({selector:membersPanel+' .wy-bot-rules select',label:'默认候选 '+roleKey},ids.C);
  mark('rule-reselect-intent',{previousRuleId:afterDisable.ruleRevision.id,from:ids.A,to:ids.C});
  await d.button('保存规则新版本',membersPanel+' .wy-bot-rules button');
  const newTeam=await wait(d,()=>publicTeam(d,ids),t=>currentDefault(t)===ids.C&&t.ruleRevision.id!==afterDisable.ruleRevision.id,'same-name precise user reselect produced new rule');
  const reselected=await acceptGood(d,await prepareWork(d,ids,'reselect'),ids,q.claude);
  assert.equal(reselected.stage.configDigest,newTeam.executionDigest);
  await d.guard();
  const oldSnapshots=[oldDefault,explicit].map(old=>captureResult(d,old.stage,old.workRunId,ids,old.proof));
  assert.deepEqual(oldSnapshots,[oldDefault,explicit],'older frozen Work and physical attempts fully retained');
  assert.deepEqual(d.dbRead(sql.rejected(revoked.key.workId)),[oldRejection]);
  assert.deepEqual(d.dbRead(sql.rejectedCounts(revoked.key.workId)),[{runs:0,attempts:0,nodeAdmissions:0}]);
  const fixtureAfter=await d.observeF1Controls(ids);
  verifySeparateProject(fixtureAfter,ids);
  assert.deepEqual(fixtureAfter,fixtureBefore,'P2 unrelated work and ordinary F1 controls unchanged');
  const finish={caseId:'M17-A007',owner,asar,main,ids,teamBefore,q,oldDefault,explicit,revoked,oldRejection,reselected,fixtureAfter,newRuleId:newTeam.ruleRevision.id};
  const evidenceSha=mark('actual-complete-before-close',finish);
  return {evidenceSha,...finish};
}
