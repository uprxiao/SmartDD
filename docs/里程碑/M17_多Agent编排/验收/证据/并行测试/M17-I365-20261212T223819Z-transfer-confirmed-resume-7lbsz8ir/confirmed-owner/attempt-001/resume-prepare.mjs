import assert from 'node:assert/strict';

export const supplement='原确认稿已完成确认。当前不是新需求。请以原 Task 与同一 Work 的负责人身份读取现行需求修订、批准配方、团队成员及工作规则，依据已确认稿自然提交一个真实可执行计划。保留原澄清的两个条件：无传入值时默认 ready，有传入值时原样返回。方案只走原文的 author / reviewer，作用域、校验和直接依赖保持原确认稿，使用真实宿主提交工具，不提前派发、修改项目、重开任务或再确认。';

export function planningBranch(status,plan,retained) {
  assert.equal(status.taskId,retained.scope.origin.taskId);
  if(plan.candidate?.state==='validated')return 'observe-existing-validated';
  if(!status.originalTurn)return 'missing-original-receipt';
  if(['accepted','dispatching','started','unknown'].includes(status.originalTurn.status))return 'retain-in-flight-or-unknown';
  assert.equal(status.originalTurn.id,retained.originTurns.at(-1).turn_id);
  if(status.originalTurn.status==='completed'&&status.state==='ready'&&status.checks.every(x=>x.state==='verified'))return 'new-supplement';
  return 'retain-blocked';
}

export function visiblePlanningSummary(selector){
  const pane=document.querySelector(selector);
  const paint=node=>node.getClientRects().length>0&&getComputedStyle(node).visibility!=='hidden';
  const buttons=pane?[...pane.querySelectorAll('button')].filter(paint).map(n=>n.innerText.trim()):[];
  const text=pane?.innerText??'';
  return {firstButton:buttons.includes('由负责人准备计划'),originalPreparation:text.includes('原计划准备回合'),
    supplementalInstruction:text.includes('可回复当前 Work 的新补充说明'),uncertain:text.includes('原回执待核')};
}
