import {useState} from 'react';
import {Plus,ShieldCheck,Trash2} from 'lucide-react';
import type {z} from 'zod';
import {botTeamRulesSchema} from '@shared/bot-config';
import {Button} from '@renderer/lib/ui/button';
import {Input} from '@renderer/lib/ui/input';
import {rpc} from '@renderer/lib/ipc';
import {useBotAction,useBotTypes,type ProjectTeam} from './api';
import {ErrorLine,Field,MemberName,Notice,SaveButton,newId,memberDisplayLabel} from './common';
type Rules=z.input<typeof botTeamRulesSchema>;
type Rule=Rules['rules'][number];
type Check=Rule['checks'][number];
const kinds=['requirements','prototype','research','experiment','design','spec','plan','ticket','implementation','review','test-cases','test-report','defect','integration','delivery','generic'] as const;
const changes=['new','update','ordinary-bug','read-only','non-ordinary-bug'] as const;
const kindLabels:Record<string,string>={review:'独立评审',test:'实际测试',coverage:'业务覆盖'};
export function TeamRulesEditor({team,readOnly=false}:{team:ProjectTeam;readOnly?:boolean}){
  const [draft,setDraft]=useState<Rules>(structuredClone(team.ruleRevision.rules)),[error,setError]=useState<string|null>(null),action=useBotAction(),types=useBotTypes();
  const members=team.members.filter(m=>m.state==='active');
  const updateRule=(id:string,f:(r:Rule)=>Rule)=>setDraft(v=>({...v,rules:v.rules.map(r=>r.id===id?f(r):r)}));
  const addRule=()=>setDraft(v=>({...v,rules:[...v.rules,{id:newId(),name:'新质量规则',enabled:true,when:[{kind:'artifact-type',value:'文档'}],checks:[{key:newId(),kind:'review',memberId:null,unassignedLabel:'待指定成员',dimensions:['业务'],independentOf:['author'],predecessorKeys:[]}]}]}));
  const updateCheck=(ruleId:string,key:string,f:(c:Check)=>Check)=>updateRule(ruleId,r=>({...r,checks:r.checks.map(c=>c.key===key?f(c):c)}));
  const save=()=>{
    const parsed=botTeamRulesSchema.safeParse(draft);
    if(!parsed.success){setError(parsed.error.issues[0]?.message??'规则不完整');return;}
    setError(null);void action.run(()=>rpc.botTeams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,rules:parsed.data}));
  };
  const memberOptions=(value?:string|null)=><><option value="">待绑定成员</option>{value&&!members.some(m=>m.id===value)&&<option value={value}>原成员不可用</option>}{members.map(m=><option key={m.id} value={m.id}>{memberDisplayLabel(m)}</option>)}</>;
  return <section className="wy-bot-rules">
    <div className="wy-bot-inline"><h3><ShieldCheck size={17}/>工作规则</h3><small>R{team.ruleRevision.number} · {new Date(team.ruleRevision.savedAt).toLocaleString()}</small></div>
    <Notice>规则只影响未来受理的 Work；已有工作保留冻结版本。不通过界面手工置为 PASS。</Notice>
    <div className="wy-bot-card"><strong>当前负责人</strong><MemberName team={team} id={team.leadInstanceId}/>
      {team.members.filter(m=>m.revision.review.kind!=='none').map(m=><div className="wy-bot-inline" key={m.id}><MemberName team={team} id={m.id}/><span>→</span>{m.revision.review.kind==='required'?<MemberName team={team} id={m.revision.review.reviewerInstanceId}/>:<span className="wy-bot-muted">缺必需复核者：{m.revision.review.kind==='required-unassigned'?m.revision.review.expectedRole:''}</span>}</div>)}</div>
    <fieldset disabled={readOnly||action.busy} className="wy-bot-fields">
      <div className="wy-bot-card"><h3>角色默认候选</h3><p className="wy-bot-muted">只作为未明确选择时的候选，不授予权限或代替实际准入。可明确选择其他合资格成员。</p>
        {[...new Set(members.flatMap(m=>m.revision.config.roleKeys))].map(role=>{
          const selected=draft.roleDefaults?.find(v=>v.roleKey===role)?.instanceId??'';
          return <Field key={role} label={'默认候选 '+role}><select value={selected} onChange={e=>setDraft(v=>{
            const next=(v.roleDefaults??[]).filter(r=>r.roleKey!==role);
            if(e.target.value)next.push({roleKey:role,instanceId:e.target.value});
            if(!next.length){const {roleDefaults:_,...rest}=v;return rest;}return {...v,roleDefaults:next};
          })}><option value="">不设置默认</option>{selected&&!members.some(m=>m.id===selected&&m.revision.config.roleKeys.includes(role))&&<option value={selected}>原默认不可用</option>}
          {members.filter(m=>m.revision.config.roleKeys.includes(role)).map(m=><option key={m.id} value={m.id}>{memberDisplayLabel(m)}</option>)}</select></Field>;
        })}
      </div>
      <div className="wy-bot-card"><h3>普通 Bug 的独立实现评审</h3><p className="wy-bot-muted">默认 OFF 仍要求实际复现、有限恢复、真实差异与作者自测四事实，再由 QA 实测。未证不豁免。</p>
        <Field label="评审策略"><select value={draft.ordinaryBugReview.kind} onChange={e=>{
          if(e.target.value==='default-skip')setDraft(v=>({...v,ordinaryBugReview:{kind:'default-skip'}}));
          else if(members.length)setDraft(v=>({...v,ordinaryBugReview:{kind:'required',reviewerInstanceId:''}}));
        }}><option value="default-skip">OFF · 事实满足时不适用</option><option value="required">ON · 必须独立评审</option></select></Field>
        {draft.ordinaryBugReview.kind==='required'&&<Field label="指定实际复核成员"><select value={draft.ordinaryBugReview.reviewerInstanceId} onChange={e=>setDraft(v=>({...v,ordinaryBugReview:{kind:'required',reviewerInstanceId:e.target.value}}))}>{memberOptions(draft.ordinaryBugReview.reviewerInstanceId)}</select></Field>}
      </div>
      {draft.rules.map(rule=><div className="wy-bot-card wy-bot-rule" key={rule.id}>
        <div className="wy-bot-inline"><label><input type="checkbox" checked={rule.enabled} onChange={e=>updateRule(rule.id,r=>({...r,enabled:e.target.checked}))}/>启用</label><Input aria-label="规则名称" value={rule.name} onChange={e=>updateRule(rule.id,r=>({...r,name:e.target.value}))}/><Button type="button" variant="ghost" size="sm" onClick={()=>setDraft(v=>({...v,rules:v.rules.filter(r=>r.id!==rule.id)}))} aria-label="移除此规则"><Trash2 size={15}/></Button></div>
        <h4>适用条件（同时满足）</h4>
        {rule.when.map((fact,i)=><div key={i} className="wy-bot-inline">
          <select aria-label="条件类型" value={fact.kind} onChange={e=>updateRule(rule.id,r=>({...r,when:r.when.map((f,j)=>j!==i?f:
            e.target.value==='template-kind'?{kind:'template-kind',value:'generic'}:e.target.value==='work-type'?{kind:'work-type',workTypeId:types.data?.[0]?.id??''}:e.target.value==='member-participation'?{kind:'member-participation',instanceId:members[0]?.id??''}:e.target.value==='change-kind'?{kind:'change-kind',value:'new'}:{kind:'artifact-type',value:'文档'})}))}>
            <option value="artifact-type">成果类型</option><option value="template-kind">MD 模板</option><option value="work-type">工作类型</option><option value="member-participation">实际成员</option><option value="change-kind">实际变更事实</option>
          </select>
          {fact.kind==='artifact-type'?<Input aria-label="成果类型" value={fact.value} onChange={e=>updateRule(rule.id,r=>({...r,when:r.when.map((f,j)=>j===i?{...fact,value:e.target.value}:f)}))}/>:
            <select aria-label="条件值" value={fact.kind==='work-type'?fact.workTypeId:fact.kind==='member-participation'?fact.instanceId:fact.value} onChange={e=>{
              const v=e.target.value;updateRule(rule.id,r=>({...r,when:r.when.map((f,j)=>j!==i?f:fact.kind==='work-type'?{...fact,workTypeId:v}:fact.kind==='member-participation'?{...fact,instanceId:v}:fact.kind==='template-kind'?{...fact,value:v as typeof kinds[number]}:{...fact,value:v as typeof changes[number]})}));
            }}>{fact.kind==='template-kind'?kinds.map(v=><option key={v}>{v}</option>):fact.kind==='change-kind'?changes.map(v=><option key={v}>{v}</option>):fact.kind==='work-type'?types.data?.map(v=><option key={v.id} value={v.id}>{v.name}</option>):memberOptions(fact.instanceId)}</select>}
          <Button size="sm" variant="ghost" disabled={rule.when.length===1} onClick={()=>updateRule(rule.id,r=>({...r,when:r.when.filter((_,j)=>i!==j)}))}>移除</Button>
        </div>)}
        <Button size="sm" variant="outline" onClick={()=>updateRule(rule.id,r=>({...r,when:[...r.when,{kind:'artifact-type',value:'文档'}]}))}>添加条件</Button>
        <h4>检查和实际成员</h4>
        {rule.checks.map(c=><div className="wy-bot-check-box" key={c.key}>
          <div className="wy-bot-inline"><select aria-label="检查类型" value={c.kind} onChange={e=>updateCheck(rule.id,c.key,v=>({...v,kind:e.target.value as Check['kind']}))}>{Object.entries(kindLabels).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>
            <select aria-label="检查成员" value={c.memberId??''} onChange={e=>updateCheck(rule.id,c.key,v=>{const {unassignedLabel,...rest}=v;return e.target.value?{...rest,memberId:e.target.value}:{...rest,memberId:null,unassignedLabel:unassignedLabel??'待指定成员'};})}>{memberOptions(c.memberId)}</select>
            <Button size="sm" variant="ghost" disabled={rule.checks.length===1} onClick={()=>updateRule(rule.id,r=>({...r,checks:r.checks.filter(v=>v.key!==c.key)}))}>移除</Button></div>
          <Field label="独立判决维度"><Input defaultValue={c.dimensions.join('、')} onBlur={e=>updateCheck(rule.id,c.key,v=>({...v,dimensions:e.target.value.split(/[,，、]/).map(s=>s.trim()).filter(Boolean)}))}/></Field>
          <div className="wy-bot-inline">{(['author','tester','reviewer'] as const).map((x,i)=><label key={x}><input type="checkbox" checked={c.independentOf.includes(x)} onChange={e=>updateCheck(rule.id,c.key,v=>({...v,independentOf:e.target.checked?[...v.independentOf,x]:v.independentOf.filter(a=>a!==x)}))}/>独立于{['作者','测试者','评审者'][i]}</label>)}</div>
          {!!c.waitForKinds?.length&&<small>必须等待：{c.waitForKinds.map(x=>kindLabels[x]).join('、')}</small>}
          {!!rule.checks.filter(x=>x.key!==c.key).length&&<div className="wy-bot-inline"><small>同规则前置检查：</small>{rule.checks.filter(x=>x.key!==c.key).map((x,i)=><label key={x.key}><input type="checkbox" checked={c.predecessorKeys.includes(x.key)} onChange={e=>updateCheck(rule.id,c.key,v=>({...v,predecessorKeys:e.target.checked?[...v.predecessorKeys,x.key]:v.predecessorKeys.filter(a=>a!==x.key)}))}/>检查{i+1}</label>)}</div>}
        </div>)}
        <Button size="sm" variant="outline" onClick={()=>updateRule(rule.id,r=>({...r,checks:[...r.checks,{key:newId(),kind:'review',memberId:null,unassignedLabel:'待指定成员',dimensions:['业务'],independentOf:['author'],predecessorKeys:[]}]}))}>添加检查</Button>
      </div>)}
      <Button variant="outline" onClick={addRule}><Plus size={15}/>自定义成果质量规则</Button>
    </fieldset>
    <ErrorLine error={error||action.error}/>{!readOnly&&<div className="wy-bot-save"><SaveButton busy={action.busy} onClick={save} label="保存规则新版本"/></div>}
    {!!team.diagnostics.length&&<Notice>{team.diagnostics.join('；')}</Notice>}
  </section>;
}
