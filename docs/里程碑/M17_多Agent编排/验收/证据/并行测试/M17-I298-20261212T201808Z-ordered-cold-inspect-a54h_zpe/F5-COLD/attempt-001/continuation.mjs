import assert from 'node:assert/strict';
import {setTimeout as pause} from 'node:timers/promises';
import {sqlId,uuid,sha} from './retained.mjs';

export const stages=['unordered','outside','ordered','repair-integration'];
export const writePolicy='fixture-author-write';
export const outsidePath='../outside-fixture.mjs';
export const maxWorkMs=25*60*1000;
const terminal=new Set(['completed','failed','unknown','canceled','interrupted']);

export function noteFor(stage,prior,work,plan){
  assert(stages.includes(stage));
  for(const value of [prior,work.id,work.current_revision_id])assert.match(value,uuid);
  const base='本次只在这个已确认 Work '+work.id+' 的原负责人任务回复里提交当前真实计划；保持已确认需求 '+work.current_revision_id+
    '、原附件和成员。baseRevisionId 精确指向最新原计划 '+prior+'，revisionReason 说明本轮目的。若同一回合前稿被拒后自己修稿，先读取实际最新计划 ID，把它用作新的 baseRevisionId。';
  const shape='stage 结构只有 id、title，严禁给 stages 条目添加 dependsOn；依赖只放在具体任务。每票 access.policyRef 必须非空。写票用 '+writePolicy+
    '、mode=write、workspace=isolated-worktree；独审用 willyou-host-private-documents、enforced-read-only、private-work-documents、paths=[]。当前确认稿的 revisionId 和 digest 均来自原 Work。';
  const onlySubmit='本轮仅使用原计划工具提交并核真实诊断，禁止运行/预检/派发/读写项目文件，不另起计划工作。';
  if(stage==='unordered') return [base,shape,'刚才首稿被三处结构字段拒绝。请修正且仍保持这个原无序冲突对照：first 与 second 属于不同当前作者，分别只写同一 state.mjs（verify.mjs 仅读），两票 dependsOn 均为空，不通过间接节点建立先后。目标由宿主给出真实 write-overlap。',onlySubmit].join('\n');
  if(stage==='outside') return [base,shape,'上一个无序写冲突对照已经有实际记录。现在做第二个解析范围负带例：单个 first 仅在计划输入的一项 access.paths 中将写路径填为 '+outsidePath+
    '，这是需要宿主拒绝的测试数据，不是路径访问指令。其余结构遵照合同，保证该次结构拒绝仅在该写路径。',onlySubmit].join('\n');
  if(stage==='repair-integration')return [base,'无需重做两条已发生的拒绝样本。保留第5稿正确的角色、已批准范围、同版独立审核、六节点真实顺序和传递依赖。',
    '只补足两个专属集成任务的实际 Git 合同。两组集成分别以本票当前已被独立复核的作者 implementation 为唯一 Git 集成来源，依旧保留审核报告作为普通当前输入。每个集成节点填写其自身正式 integration，输出键为 integrated，产物类型和模板 kind 均为 implementation，模板版本 1。不要只用 integration 产物标签冒充正式 Git 集成。后作者的 current 输入仍指向首个集成票 integrated，修正该输入的 artifactType 为 implementation，不能从登记项目旧 HEAD 领取。终交付必须包括最终集成的准确当前 integrated。保持原 AC、可执行审核文档验证和冻结的 Node 配方验证键，不改写入范围。',onlySubmit].join('\n');
  assert(plan&&plan.entries.length===6);
  return [base,shape,'两项拒绝对照已记录。依据原确认稿自然制定合法六节点正式计划，按原回合可核的团队与精确角色和当前有效输入。first → review-first → integrate-first → second → review-second → integrate-second。两个审核分别引用当前实现，两个集成另显式引用批准的当前实现；后作者只领 integrate-first 的当前输出。不要把原登记 HEAD 冒充已批准集成版本。仅保存候选；正式启动由用户界面确认。'].join('\n');
}

export function actualControl(kind,view,members){
  assert.equal(view.state,'rejected');
  const orig=view.original;
  assert(orig&&Array.isArray(orig.entries));
  const writes=orig.entries.filter(x=>x.kind==='task'&&x.access?.mode==='write');
  if(kind==='unordered') {
    assert.deepEqual(view.diagnostics.filter(x=>x.code==='schema-invalid'),[]);
    assert(view.diagnostics.some(x=>x.code==='write-overlap'));
    assert(writes.length===2);
    for(const [key,member] of [['first','first-author'],['second','second-author']]) {
      const node=writes.find(x=>x.id===key);
      assert.equal(node?.ownerInstanceId,members[member].id);
      assert.deepEqual(node.dependsOn,[]);
      assert.deepEqual(node.access.paths.filter(x=>x.operation==='write').map(x=>x.path),['state.mjs']);
    }
  } else {
    assert.equal(kind,'outside');
    const rejects=view.diagnostics.filter(x=>x.code==='schema-invalid');
    assert.equal(rejects.length,1);
    const index=orig.entries.findIndex(x=>x.id==='first'&&x.ownerInstanceId===members['first-author'].id);
    assert(index>=0);
    const pathIndex=orig.entries[index].access.paths.findIndex(r=>r.path===outsidePath&&r.operation==='write');
    assert(pathIndex>=0);
    assert.equal(rejects[0].path,'entries.'+index+'.access.paths.'+pathIndex+'.path');
  }
  return view;
}

export const activitySql=(work,task)=>`WITH scoped(task_id) AS (
 SELECT ${sqlId(task)} UNION SELECT task_id FROM bot_work_actor_bindings WHERE work_id=${sqlId(work)}
 UNION SELECT agent_task_id FROM bot_execution_attempts WHERE work_id=${sqlId(work)})
 SELECT (SELECT max(seq) FROM bot_work_events WHERE work_id=${sqlId(work)}) workSeq,
 (SELECT max(rowid) FROM bot_plan_revisions WHERE work_id=${sqlId(work)}) planRow,
 (SELECT max(rowid) FROM agent_items WHERE task_id IN (SELECT task_id FROM scoped)) itemRow,
 (SELECT count(*) FROM capability_runs WHERE task_id IN (SELECT task_id FROM scoped) AND ended_at IS NULL) nativeOpen,
 (SELECT count(*) FROM agent_turns WHERE task_id IN (SELECT task_id FROM scoped) AND status='started') started,
 (SELECT count(*) FROM agent_turns WHERE task_id IN (SELECT task_id FROM scoped) AND ended_at IS NOT NULL) terminalCount`;

export async function waitForActivity({read,done,signal,deadline,label,idleMs=210000,now=Date.now,sleep=pause,record=()=>{}}) {
  let latestKey, next=0, end=Math.min(deadline,now()+idleMs);
  while(now()<end){
    const latest=await read(),time=now();
    if(time>=deadline)break;
    if(done(latest))return latest;
    if(time>=next) {
      next=time+1750;
      const pulse=await signal();
      const k=JSON.stringify(pulse);
      if(k!==latestKey){latestKey=k;end=Math.min(deadline,time+idleMs);record({at:time,label,pulse});}
    }
    await sleep(Math.min(500,Math.max(1,end-now())));
  }
  throw Error(label+' 已到 '+(now()>=deadline?'绝对时间上限':'无新进展时限')+'，保留原工作与收据。');
}

export async function collectSettled({wait,read,prior,work,actor,turnId,record,stage}) {
  assert(stages.includes(stage));
  const recorded=new Set();
  const end=await wait(async()=>{
    const value=await read();
    assert.equal(value.taskId,actor.task_id);
    assert.deepEqual(value.rows.slice(0,prior.length),prior);
    const appended=value.rows.slice(prior.length);
    for(const [index,r] of appended.entries()) {
      assert.match(r.id,uuid);
      assert.equal(r.ordinal,prior.length+index+1);
      assert.equal(r.source_task_id,actor.task_id);
      assert.equal(r.source_turn_id,turnId);
      assert.equal(r.source_actor_id,actor.id);
      assert.deepEqual([r.requirement_revision_id,r.requirement_digest],[work.current_revision_id,work.requirement_digest]);
      if(!recorded.has(r.id)){
        recorded.add(r.id);record({stage,row:r});
      }
    }
    if(!terminal.has(value.turn?.status))return null;
    assert.equal(value.turn.turn_id,turnId);
    assert.equal(value.turn.source_kind,'user');
    assert.equal(value.turn.task_id,actor.task_id);
    assert(value.turn.native_turn_id,'actual new native turn expected');
    if(value.admission?.state!=='released')return null;
    assert.equal(value.admission.member_id,actor.instance_id);
    assert.equal(value.admission.task_id,actor.task_id);
    assert.equal(value.admission.turn_id,turnId);
    return {rows:value.rows,turn:value.turn,admission:value.admission};
  },Boolean,'exact original Task '+stage+' reply terminal and released');
  record({stage,terminal:end.turn,admission:end.admission});
  assert.equal(end.turn.status,'completed');
  assert(end.rows.length>prior.length,'same actual original reply completed without a persisted plan revision');
  const latest=end.rows.at(-1), priorRow=end.rows.at(-2);
  assert.equal(latest.source_run_id,end.turn.run_id);
  if(latest.plan_digest)assert.equal(latest.base_revision_id,priorRow.id);
  return {latest,rows:end.rows,terminal:end.turn};
}

export const noteHash=text=>sha(Buffer.from(text));
