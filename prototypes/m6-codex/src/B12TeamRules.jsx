import React,{useEffect,useState} from 'react';
import {AlertCircle,ArrowRight,ShieldCheck} from 'lucide-react';
import {b12RuleLabel,b12Cases} from './team-b12-model.mjs';
const MemberSelect=({label,team,value,onChange,filter=()=>true})=><label className="pt-field"><span>{label}</span><select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}><option value="">请选择本项目成员</option>{team.members.filter(filter).map(m=><option key={m.id} value={m.id}>{m.name} · {m.id.slice(-8)}</option>)}</select></label>;
export function B12TeamRules({team,onSave,onScenario}){
 const rules=team.b12Rules,[draft,setDraft]=useState(()=>structuredClone(rules));
 useEffect(()=>setDraft(structuredClone(rules)),[rules]);
 const put=x=>setDraft(d=>({...d,...x}));
 const member=id=>team.members.find(m=>m.id===id);
 const dev=team.defaults.developer,qa=team.defaults.tester,arch=team.defaults.architect;
 const validSpec=m=>m.roleIds.includes('spec')&&m.id!==dev&&m.id!==arch;
 const validProduct=m=>m.roleIds.includes('product')&&m.id!==qa;
 const validBug=m=>m.id!==dev&&m.id!==qa&&(m.roleIds.includes('spec')||String(m.skills).split(' · ').includes('code-review'));
 const valid=rules.kind==='software' ? !!member(draft.independentReviewerId)&&validSpec(member(draft.independentReviewerId))&&!!member(draft.coverageReviewerId)&&validProduct(member(draft.coverageReviewerId))&&(!draft.bugReviewEnabled||!!member(draft.bugReviewerId)&&validBug(member(draft.bugReviewerId))) :
  !draft.documentReviewEnabled||!!member(draft.documentProducerId)&&!!member(draft.documentReviewerId)&&draft.documentReviewerId!==draft.documentProducerId;
 const modified=JSON.stringify(draft)!==JSON.stringify(rules);
 return <section className="pt-card tq-card" aria-label="团队成果条件与质量门">
 <div className="tq-heading"><div><h3><ShieldCheck size={17}/> 团队成果条件与质量门</h3><p>只配置角色职责、触发条件与当前项目成员。负责人按每次确认范围拟定计划，不是固定的人数或 DAG。</p></div><span className="pt-badge">规则 R{rules.revision}</span></div>
 <div className="tq-meta"><small>当前配置：{rules.kind==='software'?'软件研发六岗种子':'自建通用团队'} · 只影响下一次工作，既有工作保留冻结版。所有执行均为合成演示。</small></div>
 {rules.kind==='software'?<>
 <div className="tq-rule"><div className="tq-rule-title"><div><b>主架构参与 · 必须配对</b><span className="pt-badge">必要门</span><small>主架构师参与时，独立架构师须审同版方案，再允许依赖研发。</small></div></div><MemberSelect label="主架构 / 实现独立评审 Bot" team={team} value={draft.independentReviewerId} onChange={id=>put({independentReviewerId:id})} filter={validSpec}/>
 <div className="tq-rule-check"><span className="tq-index">1</span><b>技术设计独立评审</b><span>{b12RuleLabel(team,draft.independentReviewerId)}</span></div><div className="tq-rule-check"><span className="tq-index">2</span><b>实现双维：工程、业务</b><span>{b12RuleLabel(team,draft.independentReviewerId)}</span></div><div className="tq-rule-footer">同一独立责任者 · 两个不同成果版本/评审时机；新功能实现始终需要独立审，不需伪造主架任务。</div></div>
 <div className="tq-rule"><h4>QA 独立用例 · 业务覆盖</h4><p>QA 设计用例；产品经理独立核覆盖及预期。适用前置合格后 QA 正式执行。</p><MemberSelect label="业务覆盖复核 Bot" team={team} value={draft.coverageReviewerId} onChange={id=>put({coverageReviewerId:id})} filter={validProduct}/><small>作者自测、实现评审、独立测试与交付分别登记。</small></div>
 <div className="tq-rule"><h4>普通 Bug 实现评审</h4><label className="pt-actions"><input aria-label="普通 Bug 开启独立实现评审" type="checkbox" checked={draft.bugReviewEnabled} onChange={e=>put({bugReviewEnabled:e.target.checked})}/> 对已确认普通 Bug 增加独立实现评审</label>{draft.bugReviewEnabled?<MemberSelect label="普通 Bug 指定独立评审 Bot" team={team} value={draft.bugReviewerId} onChange={id=>put({bugReviewerId:id})} filter={validBug}/>:<div className="tq-rule-footer">默认 NOT_REQUIRED（不适用），不是评审 PASS；复现、有限修复、自测、QA 独立复测仍必须完成。</div>}<p className="pt-muted">独立评审开启后，须当前修复版通过指定另一位 Bot 的复核才能进 QA；范围或业务规则变化须重新确认，不能仅凭任务标签免审。</p></div>
 </>:<div className="tq-rule"><h4>文档成果 · 独立事实与内容复核</h4><label className="pt-actions"><input aria-label="开启文档成果独立复核" type="checkbox" checked={draft.documentReviewEnabled} onChange={e=>put({documentReviewEnabled:e.target.checked})}/> 当本工作产出文档成果时，增加独立复核</label>{draft.documentReviewEnabled&&<><MemberSelect label="文档成果责任 Bot" team={team} value={draft.documentProducerId} onChange={id=>put({documentProducerId:id})}/><MemberSelect label="文档独立评审 Bot" team={team} value={draft.documentReviewerId} onChange={id=>put({documentReviewerId:id})} filter={m=>m.id!==draft.documentProducerId}/></>}<p className="pt-muted">这里仅演示通用条件和成员绑定，不要求任何研发岗位、代码评审或 QA 测试。其他工作类型可通过团队成员与 SOP 配置。</p></div>}
 {!valid&&<p className="pt-error"><AlertCircle size={14}/> 缺少有效角色、不同实例或绑定。请修正后保存；已有无效绑定将在计划预检阻塞依赖。</p>}
 <div className="pt-actions"><button className="pt-primary" disabled={!modified||!valid} onClick={()=>onSave({...draft,revision:rules.revision+1})}>保存工作规则（原型）</button><button disabled={!modified} onClick={()=>setDraft(structuredClone(rules))}>取消修改</button></div>
 <div className="tq-demo-link"><div><b>查看工作中适用条件</b><small>走原群需求确认 → 计划、任务、成员、成果四页签；仅合成回执。</small></div></div>
 <div className="pt-actions">{(rules.kind==='software'?['feature','architecture','bug','read']:['document','read']).map(k=><button key={k} onClick={()=>onScenario(b12Cases[k].title)}><span>{b12Cases[k].label}</span><ArrowRight size={13}/></button>)}</div>
 </section>;
}
