import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock3, Info, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { outcomeKinds, outcomeName, reviewRequirements, qualityOutcome, validateQualityRule } from './team-quality-preview-model.mjs';
import './team-quality-preview.css';

const uid = () => crypto.randomUUID();
const blankCheck = () => ({ id: uid(), name: '', reviewerId: '' });
const blankRule = () => ({ id: uid(), name: '', trigger: 'document', checks: [blankCheck()] });
const statusLabels = { pass: '已通过', pending: '待复核', blocked: '受阻', fail: '未通过', 'not-applicable': '不触发' };
const label = (id, members) => {
  const member = members.find(m => m.id === id);
  if (!member) return '缺少复核成员';
  return member.name + (members.filter(m => m.name === member.name).length > 1 ? ' · '+member.id.slice(-8) : '');
};

export function TeamQualityRulePreview({ team, policy, onSave, onShowWork }) {
  const [draft, setDraft] = useState(null);
  const update = change => setDraft(old => ({ ...old, ...change }));
  const changeCheck = (id, change) => update({ checks: draft.checks.map(c => c.id === id ? { ...c, ...change } : c) });
  const save = () => {
    const rules = policy.rules.some(r => r.id === draft.id)
      ? policy.rules.map(r => r.id === draft.id ? draft : r) : [...policy.rules, draft];
    onSave({ revision: policy.revision+1, rules });
    setDraft(null);
  };
  return <div className="pt-card tq-card" aria-label="团队成果复核规则">
    <div className="tq-heading">
      <div><h3><ShieldCheck size={17}/> 成果复核规则</h3><p>规则由团队配置，宿主按实际成果触发；不是固定工作流程。</p></div>
      <button onClick={() => setDraft(blankRule())}><Plus size={14}/> 新增规则</button>
    </div>
    <div className="tq-meta"><span className="pt-badge">规则版本 R{policy.revision}</span><small>新工作使用新配置；已启动工作保留原版本。</small></div>
    {policy.rules.length === 0 && <p className="pt-muted">此团队尚无额外成果复核规则。</p>}
    {policy.rules.map(rule => <div className="tq-rule" key={rule.id}>
      <div className="tq-rule-title"><div><b>{rule.name}</b>{rule.id === 'official-code-review' && <span className="pt-badge">官方默认</span>}<small>当{outcomeName(rule.trigger)}时</small></div><button aria-label={'编辑 '+rule.name} onClick={() => setDraft(structuredClone(rule))}><Pencil size={14}/> 编辑</button></div>
      <div className="tq-rule-columns"><span>复核项</span><span>指定复核 Bot</span></div>
      {rule.checks.map((check, i) => <div className="tq-rule-check" key={check.id}><span className="tq-index">{i+1}</span><b>{check.name}</b><span className={team.members.some(m => m.id === check.reviewerId) ? '' : 'pt-error'}>{label(check.reviewerId, team.members)}</span></div>)}
      <div className="tq-rule-footer"><CheckCircle2 size={15}/> 所有复核项均通过同一当前版本后才能交付</div>
    </div>)}
    {draft && <div className="tq-editor" role="region" aria-label="编辑成果复核规则">
      <h3>{policy.rules.some(r => r.id === draft.id) ? '编辑规则' : '新增规则'} <span className="pt-badge">原型候选</span></h3>
      <label className="pt-field"><span>规则名称</span><input value={draft.name} placeholder="例如：文档交付复核" onChange={e => update({ name: e.target.value })}/></label>
      <label className="pt-field"><span>触发条件</span><select value={draft.trigger} onChange={e => update({ trigger: e.target.value })}>{outcomeKinds.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      <div className="tq-form-title"><b>必须经过的复核</b><button onClick={() => update({ checks: [...draft.checks, blankCheck()] })}><Plus size={14}/> 添加复核项</button></div>
      {draft.checks.map((check, i) => <div className="tq-form-row" key={check.id}>
        <input aria-label={'复核项名称 '+(i+1)} value={check.name} placeholder="复核项名称" onChange={e => changeCheck(check.id, { name: e.target.value })}/>
        <select aria-label={'复核成员 '+(i+1)} value={check.reviewerId} onChange={e => changeCheck(check.id, { reviewerId: e.target.value })}>
          <option value="">选择项目复核成员</option>{team.members.map(m => <option key={m.id} value={m.id}>{label(m.id, team.members)}</option>)}
        </select>
        <button aria-label={'移除复核项 '+(i+1)} disabled={draft.checks.length <= 1} onClick={() => update({checks: draft.checks.filter(c => c.id !== check.id)})}><Trash2 size={14}/></button>
      </div>)}
      <p className="pt-muted">通过条件：全部独立复核通过当前版；不得由作者自审。这里只演示配置形态，正式编辑权限待评审。</p>
      <div className="pt-actions"><button onClick={() => setDraft(null)}>取消</button><button className="pt-primary" disabled={!validateQualityRule(draft, team.members)} onClick={save}>保存规则（原型）</button></div>
    </div>}
    <div className="tq-demo-link">
      <div><b>工作时自动触发</b><small>负责人安排工作，系统核对必要评审，遗漏项在获权范围内补齐。</small></div>
      <button className="pt-primary" onClick={onShowWork}>查看任务中的效果 <ArrowRight size={15}/></button>
    </div>
  </div>;
}

const examples = {
  code: { title: '将保存按钮文字改为确认', facts: { codeChanged: true }, artifact: '代码改动 · V', note: '实际源码有变化，即使只改一行也触发。' },
  read: { title: '查询项目进度（只读）', facts: {}, artifact: '进度说明 · V', note: '没有代码或其他受管交付物变更，不强制派评审。' },
  document: { title: '整理项目说明文档', facts: { document: true }, artifact: '文档成果 · V', note: '仅触发本团队配置的文档规则，不触发代码规则。' },
};

export function TeamQualityWorkPreview({ team, policy, onBack }) {
  const [frozen] = useState(() => structuredClone(policy));
  const [exampleId, setExampleId] = useState('code');
  const [version, setVersion] = useState(1);
  const [receipts, setReceipts] = useState([]);
  const author = team.members.find(m => m.id === team.defaults?.developer) ?? team.members.find(m => m.id === team.managerId);
  const example = examples[exampleId];
  const requirements = reviewRequirements(frozen, example.facts, team.members, exampleId === 'code' ? author?.id : team.managerId);
  const result = qualityOutcome(requirements, receipts, version);
  const setSample = id => { setExampleId(id); setVersion(1); setReceipts([]); };
  const currentReceipts = receipts.filter(r => r.version === version);
  function nextReceipt(state) {
    const target = result.checks.find(check => check.state === 'pending');
    if (!target) return;
    setReceipts(rows => [...rows, { key: target.key, reviewerId: target.reviewerId, version, state }]);
  }
  const participantIds = new Set([team.managerId, ...(exampleId === 'code' && author ? [author.id] : []), ...requirements.map(c => c.reviewer?.id).filter(Boolean)]);
  return <section className="pt-page tq-work" aria-label="工作任务投影演示">
    <button className="pt-link" onClick={onBack}><ArrowLeft size={15}/> 返回团队工作规则</button>
    <div className="pt-page-title"><div><div className="pt-kicker">{team.name} / 工作详情（合成演示）</div><h1>{example.title}</h1><p>适用规则 R{frozen.revision} · {participantIds.size} 位示例参与者 · 真实业务仍以任务合同为准</p></div><span className="pt-badge">原型 · 非真实执行</span></div>
    <div className="tq-selector" aria-label="切换演示场景">{Object.entries(examples).map(([id, data]) => <button key={id} aria-pressed={exampleId === id} className={exampleId === id ? 'pt-picked' : ''} onClick={() => setSample(id)}>{id === 'code' ? '一行代码改动' : id === 'read' ? '只读简单需求' : '文档需求'}</button>)}</div>
    <div className="pt-tabs"><span className="tq-task-tab">任务</span><span className="pt-muted">任务列表及成果状态投影示意</span></div>
    <div className="pt-card tq-work-card">
      <div className="tq-heading"><div><h3>{exampleId === 'code' ? '实现并自测' : example.title}</h3><p>{exampleId === 'code' ? author?.name : label(team.managerId, team.members)} · 提交 {example.artifact}{version}</p></div><span className={'tq-state tq-state-'+result.state}>{result.state === 'not-applicable' ? '已提交 · 无额外复核' : result.state === 'pass' ? '必要复核已齐备' : result.state === 'blocked' ? '待处理 · 受阻' : result.state === 'fail' ? '待返工' : '待复核 '+result.passed+'/'+result.checks.length}</span></div>
      <div className="tq-trigger"><Info size={15}/><span>{example.note}</span></div>
      {result.checks.length ? <>
        <div className="tq-section-label">独立复核任务 <small>同一成果 V{version}</small></div>
        {result.checks.map((check, i) => <div className="tq-task-row" key={check.key}>
          <div className="tq-task-icon">{check.state === 'pass' ? <CheckCircle2 size={18}/> : <Clock3 size={18}/>}</div>
          <div><b>{check.name}</b><small>{check.reviewer?.name ?? '缺少复核成员'} · {i === 0 ? '负责人安排' : '宿主按规则补齐'} · {check.ruleName}</small>{check.invalid && <small className="pt-error">{check.invalid}</small>}</div>
          <span className={'tq-state tq-state-'+check.state}>{statusLabels[check.state]}</span>
        </div>)}
        <div className="tq-rule-footer"><ShieldCheck size={16}/>{result.state === 'pass' ? '当前全部复核齐备，可继续必要验收及交付。' : result.state === 'blocked' ? '必要复核无法执行，不允许交付。' : result.state === 'fail' ? '当前版未通过，原作者需返工，不能交付。' : '缺少当前版本复核结论，等待，不允许交付。'}</div>
      </>:<div className="tq-empty"><CheckCircle2 size={17}/> 未触发额外复核规则；按本任务自身合同验收，不新增评审任务。</div>}
    </div>
    <div className="pt-card tq-sim">
      <h3>模拟回执 <small>仅为原型测试控件，正式工作页不提供手动通过门禁按钮</small></h3>
      <div className="pt-actions">
        <button className="pt-primary" disabled={!result.checks.some(c => c.state === 'pending')} onClick={() => nextReceipt('pass')}>模拟下一项评审通过</button>
        <button disabled={!result.checks.some(c => c.state === 'pending')} onClick={() => nextReceipt('fail')}>模拟审核发现问题</button>
        <button disabled={!result.checks.length || !currentReceipts.length} onClick={() => setVersion(v => v+1)}>模拟原作者提交新版</button>
      </div>
      {receipts.some(r => r.version < version) && <p className="pt-muted">旧版 {Array.from(new Set(receipts.filter(r => r.version < version).map(r => 'V'+r.version))).join('、')} 评审历史保留，不计入当前版通过。</p>}
    </div>
  </section>;
}
