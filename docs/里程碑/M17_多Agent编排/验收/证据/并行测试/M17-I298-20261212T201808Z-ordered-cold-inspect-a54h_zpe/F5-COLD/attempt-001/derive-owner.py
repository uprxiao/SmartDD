from pathlib import Path
old=Path('/private/tmp/willyou-ordered-plan-resume.cpu262he')
new=Path('/private/tmp/willyou-ordered-cold-inspect.a54h_zpe')
s=(old/'owner-a73-resume.mjs').read_text();t=(old/'continuation.mjs').read_text()
t=t.replace("['unordered','outside','ordered']","['unordered','outside','ordered','repair-integration']",1)
t=t.replace("  assert(plan&&plan.entries.length===6);", """  if(stage==='repair-integration')return [base,'无需重做两条已发生的拒绝样本。保留第5稿正确的角色、已批准范围、同版独立审核、六节点真实顺序和传递依赖。',
    '只补足两个专属集成任务的实际 Git 合同。两组集成分别以本票当前已被独立复核的作者 implementation 为唯一 Git 集成来源，依旧保留审核报告作为普通当前输入。每个集成节点填写其自身正式 integration，输出键为 integrated，产物类型和模板 kind 均为 implementation，模板版本 1。不要只用 integration 产物标签冒充正式 Git 集成。后作者的 current 输入仍指向首个集成票 integrated，修正该输入的 artifactType 为 implementation，不能从登记项目旧 HEAD 领取。终交付必须包括最终集成的准确当前 integrated。保持原 AC、可执行审核文档验证和冻结的 Node 配方验证键，不改写入范围。',onlySubmit].join('\\n');
  assert(plan&&plan.entries.length===6);""")
(new/'continuation.mjs').write_text(t)
s=s.replace("from './continuation.mjs';", "from './continuation.mjs';\nimport {reviewContract,requireRepairOnly} from './plan-contract.mjs';")
s=s.replace(" const report={build,originalDatabaseHash:retained.dbSha256", " const actualContract=reviewContract(retained.actualPlan,{work:retained.work,members:retained.config.members});\n assert(actualContract.missing.length&&actualContract.acceptedVariants.some(v=>v.includes('transitively')));\n const report={build,actualContract,retainedBusinessRows:retained.history.length,actualPreAuthNegatives:retained.observedRed,originalDatabaseHash:retained.dbSha256")
s=s.replace("scope:'IES291 original Work and same preparation Task'", "scope:'I295 same original confirmed Work, precise Git integration repair and original ordered author execution'")
s=s.replace('i293-','i298-')
s=s.replace("  assert.notEqual(owner.pid,retained.previousPid);", "  assert.notEqual(owner.pid,retained.previousPid);\n  assert.notEqual(owner.startedAt,retained.closedBorn);")
s=s.replace("  const knownTurns=new Set([retained.originalTurn.turn_id]);\n  const historyBefore=dbRead(planRowsSql(workId));\n  assert.deepEqual(historyBefore,[retained.priorPlan]);", """  const historyBefore=dbRead(planRowsSql(workId));
  assert.deepEqual(historyBefore,retained.history);
  const knownTurns=new Set(historyBefore.map(row=>row.source_turn_id));
  const observedOriginal=(await current()).candidate;
  assert.deepEqual([observedOriginal?.id,observedOriginal?.digest],[retained.priorPlan.id,retained.priorPlan.plan_digest]);
  assert.deepEqual(observedOriginal.document,retained.actualPlan);
  const priorCheck=reviewContract(observedOriginal.document,{work:retained.work,members:config.members});
  assert(priorCheck.missing.length,'The actual cold candidate required the specific original contract repair');
  save('actual-old-validated-candidate-and-real-contract-gaps',{candidateId:observedOriginal.id,priorCheck,originalNegativeCases:retained.observedRed},'wx');""")
s=s.replace("    if(stage!=='ordered'){", "    if(stage==='unordered'||stage==='outside'){")
start=s.index('  let rows=historyBefore;'); end=s.index(" const history=()=>inspect('botWorks.launchHistory',scope);",start)
s=s[:start]+'''  const repair=await sendReply('repair-integration',historyBefore);
  const yes=repair.stageResult,proposed=repair.after;
  assert.equal(proposed.candidate?.state,'validated');
  assert.equal(proposed.candidate?.id,yes.latest.id);
  assert.equal(proposed.candidate.digest,yes.latest.plan_digest);
  assert.deepEqual(JSON.parse(yes.latest.diagnostics_json),[]);
  assert.equal((await get()).confirmation.revisionId,confirmed.requirement.id);
  await expectNoChild();
  const actualContract=reviewContract(proposed.candidate.document,{work:retained.work,members:config.members});
  requireRepairOnly(proposed.candidate.document,retained.actualPlan);
  const observed={workId,confirmedRevision:confirmed.requirement.id,plan:proposed.candidate.document,validation:yes,actualContract};
  save('actual-corrected-plan-before-confirming',observed,'wx');
  assert.deepEqual(actualContract.missing,[],'The real candidate still lacks the original ordered Git integration contract');
'''+s[end:]
s=s.replace("  assert.deepEqual(checkRetained(),retained);", "  assert.deepEqual(checkRetained({assertProcessStopped:true}),retained);")
(new/'owner-a73-repair.mjs').write_text(s)
