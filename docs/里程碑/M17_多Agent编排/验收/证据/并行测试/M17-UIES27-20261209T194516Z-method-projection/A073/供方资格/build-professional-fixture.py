from pathlib import Path
import shutil
p=Path(Path('/private/tmp/willyou-a073-professional-rework-current').read_text().strip())
helper=p/'src/dev116-a005-single-document-observed.ts'
t=helper.read_text()

def between(start,end,replacement):
    global t
    a=t.index(start); b=t.index(end,a)
    assert a<b
    t=t[:a]+replacement+t[b:]

between('export const a005Fixture=', 'export const a005ExpectedHostTools=', '''export const a005Fixture={
 identity:'A073-F6-professional-rework',
 projectName:'A073 合成计数核验',teamName:'A073 计数文稿组',
 workTitle:'A073 正式计数稿与返工',roleKey:'count-coordinator',roleName:'本轮负责人',
 authorKey:'count-author',authorName:'专业计数员',
 wrong:'计数：12',right:'计数：17',
 limits:'仅处理本次合成记账文稿。只使用宿主私有文档工具。没有可供写入或读取的业务项目文件、独立评审、通用命令和外部业务操作。只依据当前确定性核验和正式派发继续。'
} as const;
export const a005Requirement='合成计数台账当前总计是 17。待验材料有故意延迟的旧稿 12。本次验收要求完整,真实地走一次质量退回和返工。方案只设一条专业计数稿件票，由专业计数员承担，使用 code-review 作主方法和 principle-prove-it-works 作辅助方法，两套文件都必需。输出使用 generic@1，仅一个文稿。动作是宿主私有文档写入，private-work-documents，无项目 paths，无独立复核。只绑定一条确定性文档校验 section-text，section=result，match=equals，text=“计数：17”。失败策略 onBusinessFailure 为 rework，automaticTransientRetry 为 0。第一次由专业计数员真实提交旧稿的结果段“计数：12”，仅在宿主对该版真实判 FAIL、原回合完整结束后，负责人以原专业节点、原作者、原尝试发起一次 business-rework，结果段为“计数：17”。必须登记两次实际确定性核验结果，V2 通过后才正式交付。'+a005Fixture.limits;
export const a005Acceptance='实际确定性文档核验的最终结果段精确等于“计数：17”，同票保留之前实际退回的“计数：12”历史。';
const readCycle='每次受控业务动作前调用 wy_work_context，并对 required 的最新 ref 使用 wy_work_input 从 offset=0 完整读取。只用真实工具架构中的 ID，拒绝后先获取当前准确信息，不能猜测、复制假回执或重复未知动作。';
export const a005Role={name:a005Fixture.roleName,description:'安排一条独立宿主管理的计数文稿票',
 soul:'只负责正式 Work 的计划、审批与协调，保持专业计数员的实际原任务和证据。',scope:a005Fixture.limits,
 sop:readCycle+'准备阶段按确认需求提交一条唯一专业计数员任务，角色选真实成员，严格满足校验规则和返工方式。正式阶段先以 wy_work_prepare_attempt 和 wy_work_dispatch 派发原节点，第一条 instruction 明确按受控旧稿提交结果段计数：12，再实际核验、登记本次 FAIL 并结束专业回合。等待原派发状态及具体结果。在实际业务 FAIL 和正式结清以后，用 wy_work_prepare_reattempt reason business-rework、previousId 指向原尝试，再用 wy_work_dispatch 发同一专业任务，instruction 明确修订结果段计数：17，重读四份方法附属文件并真实核验。等本次正式完成和实际当前 V2 PASS 再申请交付。不另发新任务、临时重试或独立审核。'};
const authorRole={name:a005Fixture.authorName,description:'以真实确定性核验提交和更正合成计数稿',
 soul:'仅在当前专业任务的正式指令下提交文稿并登记真实宿主的核验。',scope:a005Fixture.limits,
 sop:readCycle+'每次任务全文阅读两套方法的 SKILL 和 CHECKS。原始专业任务，按当前指令提交旧稿结果段计数：12；实际调用 wy_work_verify_document 后用 wy_work_register_evidence 登记真实 FAIL 并结束本回合。不要自己发起返工。收到原负责人对原任务真实授权的 business-rework 时，重新核对本轮内容，提交 V2 结果段计数：17；实际核验及登记 PASS 后结束本回合。结果段精确文字，不添加标点或 Markdown 装饰。'};
''')
between(' // This private observer layer', ' let hostCallOrdinal=0;', ''' // Capture actual host calls. Before the coordinator's one authorized
 // business rework, close the already settled original author run normally.
 let originalAuthor:{taskId:string;runId:string;sessionId:string;generation:number;projection:ReturnType<typeof getProjection>;previousId:string;artifact:ReturnType<typeof artifacts.listCurrent>[number]}|null=null;
 let reworkClose:Promise<void>|undefined;
 const getProjection=(id:string)=>sqlite.prepare('SELECT run_id,binding_id,generation,capability_session_id,launch_plan_hash,state,ended_at FROM capability_runs WHERE run_id=?').get(id) as
  {run_id:string;binding_id:string;generation:number;capability_session_id:string;launch_plan_hash:string;state:string;ended_at:number|null}|undefined;
 const observeOriginalBusinessFailure=async(previousId:string,sourceTaskId:string)=>{
  const prior=attempts.row(previousId);
  assert(prior.reason==='initial'&&prior.source_task_id===sourceTaskId&&prior.agent_task_id&&prior.agent_task_id!==sourceTaskId&&prior.agent_run_id&&prior.agent_turn_id);
  assert(prior.state==='completed'&&prior.settled_at!==null);
  const gate=quality.nodeGate(prior.work_run_id,prior.node_key);
  assert.equal(gate.status,'FAIL','original business check must actually fail before the one rework');
  assert(gate.validation.some(v=>v.status==='FAIL'),'the real deterministic validation reported FAIL');
  const checks=artifacts.forAttempt(prior.work_run_id,prior.id);
  assert.equal(checks.length,1);
  const artifact=checks[0];
  assert.equal(artifact.ref.ordinal,1);
  assert.equal(artifact.markdown.split('## 成果及准确引用')[1]?.split('## 完成内容与可判证据')[0]?.trim(),a005Fixture.wrong);
  const projection=getProjection(prior.agent_run_id);assert(projection);
  const binding=workspace.store.binding(projection.binding_id);assert(binding?.native_id);
  const old=originalM14TurnTerminal(workspace.store,prior.agent_task_id,prior.agent_turn_id);assert.equal(old?.turn.status,'completed');
  assert.equal(new Set(methodReads.filter(v=>v.runId===prior.agent_run_id).map(v=>v.ref)).size,4,'the original actual professional attempt read all four files');
  originalAuthor={taskId:prior.agent_task_id,runId:prior.agent_run_id,sessionId:binding.native_id,generation:projection.generation,projection,previousId,artifact};
  methodObservation.businessFailure={attemptId:prior.id,artifact:artifact.ref,gate:gate.status,validation:gate.validation,taskId:prior.agent_task_id,turnId:prior.agent_turn_id,runId:prior.agent_run_id};
  saveMethodObservation();
  const active=workspace.runs.runForTask(prior.agent_task_id);
  if(active){assert(active.runId===prior.agent_run_id&&!active.turnId);await workspace.runs.close(active.runId);}
  const closed=await awaitFact('original professional native run and projection close',25000,()=>{
   const row=getProjection(prior.agent_run_id!);
   if(workspace.runs.active(prior.agent_run_id!)||workspace.runs.closingForTask(prior.agent_task_id!)||!row?.ended_at||row.state!=='stopped')return null;
   return row;
  },current);
  methodObservation.originalNative={sessionId:binding.native_id,runId:prior.agent_run_id,generation:projection.generation,projection,afterClose:closed,taskId:prior.agent_task_id};
  saveMethodObservation();
 };
''')
t=t.replace('    const result=await hostTools.call(context,name,args,signal);','''    if(name==='wy_work_prepare_reattempt'&&witness){
     const input=args as {previousId?:unknown;reason?:unknown};
     assert(input.reason==='business-rework'&&typeof input.previousId==='string','only the one declared business rework');
     if(!reworkClose)reworkClose=observeOriginalBusinessFailure(input.previousId,witness.taskId as string);
     await reworkClose;
     assert(originalAuthor?.previousId===input.previousId);
    }
    const result=await hostTools.call(context,name,args,signal);''')
between(" if(name==='wy_work_context'&&activePhase===", '}catch(error){observedWitnessFailure=', ''' if(name==='wy_work_context'&&originalAuthor&&witness.taskId===originalAuthor.taskId&&witness.runId!==originalAuthor.runId&&!methodObservation.liveNegative){
  const data=result as unknown as {inputs:{ref:string;required?:boolean}[]};
  if(data.inputs.filter(value=>value.required!==false&&expectedFiles.has(value.ref)).length===4){
   const id=runtime.identity({taskId:witness.taskId as string,runId:witness.runId as string,turnId:witness.turnId as string});
   assert(id.generation>originalAuthor.generation&&id.nativeSessionId===originalAuthor.sessionId);
   const old=methodReads.filter(value=>value.runId===originalAuthor?.runId);
   assert.equal(new Set(old.map(value=>value.ref)).size,4);
   for(const value of old)assert.throws(()=>runtime.context.reuseInput(id,value.ref,value.receiptId,value.digest),/缺同一实际绑定/);
   assert.throws(()=>runtime.context.beforeEffect(id,'submit-artifact'),/尚未实际读取/);
   methodObservation.liveNegative={oldReceiptRejected:true,visibleWithoutReadDenied:true,originalNativeSessionId:id.nativeSessionId,newRunId:id.runId,generation:id.generation};
   saveMethodObservation();
  }
 }
''')
between(' const template=bots.createTemplate(', ' assert.equal(lead.revision.review', ''' const template=bots.createTemplate({config:{...a005Role,avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:[a005Fixture.roleKey],model:target,skills:[]}});
 const authorTemplate=bots.createTemplate({config:{...authorRole,avatar:{kind:'initials',color:'#0369a1'},workTypeIds:[],roleKeys:[a005Fixture.authorKey],model:target,
   skills:selectedMethods.map(method=>({kind:'catalog' as const,capabilityId:method.id}))}});
 const slotId=randomUUID(),second=randomUUID();
 const team=teams.createTeam({projectId:project.id,name:a005Fixture.teamName,source:{kind:'custom',slots:[
   {slotId,templateId:template.id,templateRevisionId:template.revision.id},
   {slotId:second,templateId:authorTemplate.id,templateRevisionId:authorTemplate.revision.id}],leadSlotId:slotId}});
 assert.equal(team.members.length,2);
 const lead=team.members.find(v=>v.id===team.leadInstanceId),author=team.members.find(v=>v.id!==team.leadInstanceId);
 assert(lead&&author&&lead.id!==author.id);
''')
t=t.replace("assert.equal(node.ownerInstanceId,lead.id);assert.equal(node.roleKey,a005Fixture.roleKey);", "assert.equal(node.ownerInstanceId,author.id);assert.equal(node.roleKey,a005Fixture.authorKey);\n assert.equal(node.failurePolicy.onBusinessFailure,'rework');assert.equal(node.failurePolicy.automaticTransientRetry,0);")
t=t.replace('text:a005Fixture.revised','text:a005Fixture.right')
between(' assert.equal(new Set(methodReads.filter(v=>v.phase', " await arm('launch-preflight'", " assert.equal(methodReads.length,0,'the coordinating preparation cannot acquire the author methods');\n")
between(" const final=await awaitFact('actual direct", ' const operations=final.bud.operations;', ''' const final=await awaitFact('actual two professional attempts and original coordinator delivery',opts.waitExecutionMs??800000,()=>{
  const w=works.getWork(scope);
  const turns=sqlite.prepare('SELECT t.status FROM agent_turns t JOIN bot_work_actor_bindings b ON b.task_id=t.task_id WHERE b.work_id=?').all(work.id) as {status:string}[];
  if(turns.some(t=>['failed','unknown','canceled'].includes(t.status)))throw Error('actual native Work failed/unknown; no replay');
  if(w.run?.state!=='delivered')return null;
  const gate=quality.nodeGate(workRunId,node.id),delivery=quality.deliveryReadiness(workRunId),rows=attempts.listInternal(workRunId),bud=budget.summary(work.id);
  if(!delivery.ready||gate.status!=='PASS'||rows.length!==2||admissions.activeForRun(workRunId).length||bud.reservedManagedTurns||bud.unknownOperations)return null;
  return {w,gate,delivery,rows,bud};
 },current);
 assert(originalAuthor,'the actual original author gate must have failed and closed');
 const settled=originalAuthor as NonNullable<typeof originalAuthor>;
 const rows=final.rows.map(v=>attempts.row(v.id));
 const first=rows.find(v=>v.reason==='initial'),row=rows.find(v=>v.reason==='business-rework');
 assert(first&&row&&first.id===settled.previousId&&row.previous_attempt_id===first.id);
 assert(first.state==='completed'&&row.state==='completed'&&row.settled_at!==null);
 assert(row.agent_run_id&&row.agent_run_id!==settled.runId&&row.agent_task_id===settled.taskId&&row.delegation_id===first.delegation_id);
 assert.equal(row.member_id,author.id);assert.equal(first.member_id,author.id);
 const secondProjection=getProjection(row.agent_run_id);
 assert(secondProjection&&secondProjection.generation>settled.generation&&secondProjection.capability_session_id!==settled.projection?.capability_session_id);
 assert.equal(secondProjection.binding_id,settled.projection?.binding_id);
 const restoredBinding=workspace.store.binding(secondProjection.binding_id);
 assert.equal(restoredBinding?.native_id,settled.sessionId,'professional rework resumes the exact original session');
 assert.equal(new Set(methodReads.filter(v=>v.runId===row.agent_run_id).map(v=>v.ref)).size,4);
 assert(methodObservation.liveNegative,'actual restored cycle with stale receipt rejection required');
 methodObservation.restoredNative={sessionId:restoredBinding?.native_id,projection:secondProjection,actualOriginalTask:row.agent_task_id,checkpoint:'actual professional rework passed'};
 const versions=artifacts.listCurrent(workRunId);assert.equal(versions.length,1);const artifact=versions[0];
 assert.equal(artifact.artifactId,settled.artifact.artifactId);assert.equal(artifact.ref.ordinal,2);
 assert.equal(artifacts.exact(workRunId,settled.artifact.ref).markdown,settled.artifact.markdown);
 assert.equal(artifact.source.taskId,settled.taskId);assert.equal(artifact.authorId,author.id);assert.equal(artifact.attemptId,row.id);assert.equal(artifact.gitProof,null);
 assert.equal(artifact.markdown.split('## 成果及准确引用')[1]?.split('## 完成内容与可判证据')[0]?.trim(),a005Fixture.right);
 assert(final.gate.validation.some(v=>v.status==='PASS'));
 methodObservation.latest={ref:artifact.ref,taskId:artifact.source.taskId,turnId:artifact.source.turnId,attemptId:row.id,gate:final.gate.status,validation:final.gate.validation,historyPreserved:true};
 saveMethodObservation();
 assert.equal(count('SELECT COUNT(*) FROM bot_review_receipts'),0);
 assert.equal(count('SELECT COUNT(*) FROM bot_work_runs WHERE work_id=?',work.id),1);
 assert.equal(count('SELECT COUNT(*) FROM agent_delegations'),1);
 assert.equal(count("SELECT COUNT(*) FROM bot_work_events WHERE work_run_id=? AND kind='work-delivery-requested'",workRunId),1);
 assert.deepEqual(readdirSync(dir),[]);
''')
t=t.replace(" const ctx=sqlite.prepare(\"SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq\").pluck().all(prepTask) as string[];", " const ctx=sqlite.prepare(\"SELECT payload FROM agent_events WHERE task_id IN (?,?) AND event_type='managed_context.receipt' ORDER BY task_id,seq\").pluck().all(prepTask,settled.taskId) as string[];")
t=t.replace('originalTaskId:prepTask,originalPreparationTurnId:prep.turn.id,memberId:lead.id,attemptId:row.id,','originalTaskId:settled.taskId,originalPreparationTurnId:prep.turn.id,memberId:author.id,attemptId:row.id,originalAttemptId:first.id,')
t=t.replace('expectedLiteral:sha(a005Fixture.revised)','expectedLiteral:sha(a005Fixture.right)').replace('independentNoDelegations:true','oneOriginalDelegation:true')
assert 'a005Fixture.revised' not in t
helper.write_text(t)
isolated=p/'src/a005-work-host.test.ts'; t=isolated.read_text();
t=t.replace('A073 current Claude reads both approved method packages and resumes the same native session','A073 actual professional business rework resumes the original Claude task and both approved methods')
t=t.replace("count('agent_delegations')===0,'one actual run without extra delegate'", "count('agent_delegations')===1,'one actual Work and one original professional delegation'")
t=t.replace('waitExecutionMs:600000','waitExecutionMs:870000').replace('},1350000);','},1670000);')
isolated.write_text(t)
for source_file in (p/'src').glob('*.ts'):shutil.copy2(source_file,p/'source/src/main/core/agent'/source_file.name)
print(p)
