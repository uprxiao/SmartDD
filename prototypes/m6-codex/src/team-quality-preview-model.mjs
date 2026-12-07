// D32 isolated design candidate: all inputs/receipts are synthetic, not the production host.
export const outcomeKinds = [
  ['codeChanged', '发生实际代码改动'],
  ['technicalDesign', '提交实质技术方案'],
  ['testPlan', '提交测试用例'],
  ['document', '提交文档成果'],
];
export const outcomeName = kind => outcomeKinds.find(([key]) => key === kind)?.[1] ?? kind;

export function seedQualityPolicy(team) {
  const memberFor = role => team.members.find(m => m.id === team.defaults?.[role])?.id ?? '';
  const rules = team.templateId === 'tt-dev' ? [{
    id: 'official-code-review',
    name: '代码改动双评审',
    trigger: 'codeChanged',
    checks: [
      { id: 'engineering', name: '工程规范评审', reviewerId: memberFor('standard') },
      { id: 'specification', name: '规格评审', reviewerId: memberFor('spec') },
    ],
  }] : [];
  return { revision: 1, rules };
}

export function reviewRequirements(policy, facts, roster, authorId) {
  return policy.rules.filter(rule => facts[rule.trigger] === true).flatMap(rule => {
    const reviewers = rule.checks.map(check => check.reviewerId);
    return rule.checks.map(check => {
      const reviewer = roster.find(member => member.id === check.reviewerId);
      const invalid = !reviewer ? '缺少有效复核成员' : reviewer.id === authorId ? '作者不能复核自己的成果' :
        reviewers.filter(id => id === reviewer.id).length !== 1 ? '当前规则需要不同的独立复核成员' : '';
      return { ...check, key: rule.id + '/' + check.id, ruleName: rule.name, reviewer, invalid };
    });
  });
}

export function qualityOutcome(requirements, receipts, version) {
  const checks = requirements.map(check => {
    const receipt = receipts.find(r => r.key === check.key && r.version === version && r.reviewerId === check.reviewerId);
    return { ...check, state: check.invalid ? 'blocked' : receipt?.state ?? 'pending' };
  });
  const passed = checks.filter(check => check.state === 'pass').length;
  const state = checks.length === 0 ? 'not-applicable' : checks.some(check => check.state === 'fail') ? 'fail' :
    checks.some(check => check.state === 'blocked') ? 'blocked' : passed === checks.length ? 'pass' : 'pending';
  return { checks, passed, state };
}

export function validateQualityRule(rule, roster) {
  if (!rule.name.trim() || !outcomeKinds.some(([key]) => key === rule.trigger)) return false;
  if (!rule.checks.length || rule.checks.some(c => !c.name.trim() || !roster.some(m => m.id === c.reviewerId))) return false;
  return new Set(rule.checks.map(c => c.reviewerId)).size === rule.checks.length;
}
