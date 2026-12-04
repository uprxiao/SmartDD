import {useState} from 'react';
import {AlertCircle,ArrowLeft,ArrowRight,ArrowRightLeft,CheckCircle2,ChevronRight,GitBranch,ListChecks,Plus,RefreshCw,Settings2,ShieldCheck,Trash2,Users,Workflow} from 'lucide-react';
import {bindAll,inventories,modelBinding,effortLabel,validateWorkflow,updateMember,setDefault} from './m17-config.mjs';
import {blankNode,kinds,requiresRole,demoLimits,fixtureSkills} from './m17-fixtures.mjs';

const newId=prefix=>prefix+'-'+crypto.randomUUID().slice(0,8);
const examples=[
  ['任务交接','将当前普通功能任务交给另一个已接入的 Agent，说明目标、当前上下文和完成标准。',ArrowRightLeft],
  ['跨工作区交接','将工作移交给另一个已存在的工作树中的 Agent，明确范围并记录交接。',GitBranch],
  ['按阶段执行','请按调研、实现、测试三个阶段执行当前普通功能需求，每阶段完成后再启动下一阶段。',ListChecks],
  ['并行独立工作','请分派独立的只读分析任务，按实际能力决定执行策略并汇总证据。',Workflow],
  ['拆分独立变更','请将普通界面改动按独立业务切片拆分，各自使用独立工作副本，再统一验证。',GitBranch]
];
export function Errors({errors,title='请先处理以下问题'}){
  return errors.length>0&&<div className="m17-config-errors" role="status"><AlertCircle size={17}/><div><b>{title}</b>{errors.map(e=><p key={e}>{e}</p>)}</div></div>
}
function ProfileFields({member,profiles,onChange}){
  const profile=profiles.find(p=>p.id===member.profileId),model=profile?.models.find(m=>m.id===member.modelId);
  return <>
    <label>Agent 运行配置<select aria-label="成员 Agent 运行配置" value={member.profileId} onChange={e=>{const p=profiles.find(x=>x.id===e.target.value);onChange({...member,profileId:p?.id??'',modelId:p?.models[0]?.id??'',effort:p?.models[0]?.defaultEffort??null})}}>
      <option value="">请选择可用配置</option>{member.profileId&&!profile&&<option value={member.profileId}>原配置不可用（需要重新绑定）</option>}
      {profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label>具体模型<select aria-label="成员模型" value={member.modelId} disabled={!profile} onChange={e=>{const selected=profile?.models.find(m=>m.id===e.target.value);onChange({...member,modelId:e.target.value,effort:selected?.defaultEffort??null})}}>
      <option value="">未选择</option>{member.modelId&&!profile?.models.some(m=>m.id===member.modelId)&&<option value={member.modelId}>原模型不可用</option>}
      {profile?.models.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
    <label>推理等级（合成）<select aria-label="成员推理等级" value={member.effort??model?.defaultEffort??''} disabled={!model?.efforts?.length} onChange={e=>onChange({...member,effort:e.target.value})}>
      {!model?.efforts?.length&&<option value="">档位未知 · 不宣称满足下限</option>}
      {member.effort&&!model?.efforts?.includes(member.effort)&&<option value={member.effort}>原档位不可用</option>}
      {model?.efforts?.map(e=><option key={e} value={e}>{effortLabel(e)}</option>)}</select></label>
  </>
}
export function BasicSettings({inventoryKey,setInventoryKey,onTeam,onWorkflow}){
  const [example,setExample]=useState(null),[refresh,setRefresh]=useState(false);
  const inventory=inventories[inventoryKey];
  return <section className="m17-config m17-settings">
    <span className="m17-kicker">编排能力 / P0.8</span><h1>编排基础设置</h1>
    <p>普通任务继续使用现有 M14 会话内动态委派；需要持续复用的研发方法才使用标准工作流。下列配置和能力均为合成演示。</p>
    <div className="m17-config-card">
      <div className="m17-setting-row"><div><h3>Agent 与 Skill 可用性</h3><p>正式版复用现有 AI 工具和能力管理，不随模板分发模型账号。普通独立评审优先不同模型；允许同模型时使用独立会话且推理等级不低于研发。</p></div><button onClick={()=>setRefresh(true)}><RefreshCw size={14}/> 重新检查（合成）</button></div>
      <label className="m17-inline-label">模拟本机配置<select aria-label="模拟本机 Agent 配置" value={inventoryKey} onChange={e=>{setInventoryKey(e.target.value);setRefresh(false)}}>{Object.entries(inventories).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select></label>
      <div className="m17-notice">{inventory.profiles.length?inventory.profiles.length+' 个合成可用运行配置。':'没有可用运行配置；工作流启动必须阻塞。'}{refresh?' 本次模拟检查完成。':''}</div>
      <div className="m17-capabilities-list">{inventory.profiles.map(p=><div key={p.id}><CheckCircle2 size={15}/><span><b>{p.name}</b><small>{p.models.map(m=>m.label+(m.identity?'':' · 身份未知')).join(' / ')}</small></span><span className="m17-pill">{p.trustedRead?'可信只读（示例）':'不可证明强制只读'}</span></div>)}</div>
      <div className="m17-setting-row"><div><h3>工作区和并发</h3><p>业务依赖等待前置成果，必要共享资源按需独占；不同项目与独立工作树经核实可并行，沿用 M14 普通独立并行；本原型用 4 个 Worker / 6 个 Ticket 演示限额，不是生产默认。</p></div><span className="m17-pill">宿主管理</span></div>
      <div className="m17-setting-row"><div><h3>任务组层级</h3><p>标准工作流骨架固定，允许研发任务组内一层，禁止任意递归或绕过关卡。</p></div><span className="m17-pill">1 层展开</span></div>
      <div className="m17-setting-row"><div><h3>权限与 Skills</h3><p>强制只读不可降级；项目强制规则优先。仅演示要求加载与有序组合；正式执行器能力、完整官方包及授权链路须实测，不宣称排他隔离。</p></div><span className="m17-pill">不授予权限</span></div>
    </div>
    <h3>动态委派怎么用？</h3><p>示例仅说明已有任务会话的使用方式，不会在本页启动 Worker。</p>
    <div className="m17-example-grid">{examples.map(([title,desc,Icon],i)=><button key={title} onClick={()=>setExample(i)}><Icon size={18}/><span><b>{title}</b><small>{desc}</small></span><ArrowRight size={14}/></button>)}</div>
    <div className="m17-setting-row"><div><h3>标准工作流</h3><p>配置复用团队和工作流，运行时由宿主按任务计划推进。</p></div><div className="m17-actions"><button onClick={onTeam}>团队与成员</button><button onClick={onWorkflow}>工作流</button></div></div>
    {example!==null&&<div className="m17-dialog-scrim"><div role="dialog" aria-label="编排使用示例" className="m17-dialog"><h2>{examples[example][0]}</h2><p>在原任务工作台的已有会话使用动态委派。</p><textarea aria-label="示例提示词" readOnly value={examples[example][1]}/><div className="m17-actions"><button onClick={()=>setExample(null)}>关闭</button><a href="?preview=m14" className="m17-quiet">查看原任务工作台 <ArrowRight size={14}/></a></div></div></div>}
  </section>
}
export function TeamManager({teams,teamId,onSelect,onChange,profiles,catalog,onUpsertRole,onBack}){
  const [teamDraft,setTeamDraft]=useState(null),[memberDraft,setMemberDraft]=useState(null),[roleDraft,setRoleDraft]=useState(null),[remove,setRemove]=useState(null);
  const team=teams.find(t=>t.id===teamId);
  const replace=t=>onChange(teams.map(x=>x.id===t.id?t:x));
  const saveTeam=()=>{
    if(!teamDraft.name.trim())return;
    const existing=teams.find(t=>t.id===teamDraft.id);
    const t=existing?{...existing,name:teamDraft.name.trim()}:{id:newId('team'),name:teamDraft.name.trim(),members:[],defaults:{}};
    if(existing)replace(t);else onChange([...teams,t]);
    onSelect(t.id);setTeamDraft(null);setMemberDraft(null);
  };
  const add=()=>setMemberDraft({id:newId('member'),name:'',roleIds:[],skills:'',profileId:'',modelId:''});
  const saveMember=()=>{
    if(!memberDraft.name.trim()||!memberDraft.roleIds.length)return;
    replace(updateMember(team,{...memberDraft,name:memberDraft.name.trim()}));setMemberDraft(null);
  };
  const removeMember=id=>{
    const defaults=Object.fromEntries(Object.entries(team.defaults).filter(([,m])=>m!==id));
    replace({...team,members:team.members.filter(m=>m.id!==id),defaults});
    setMemberDraft(null);setRemove(null);
  };
  const removeTeam=()=>{
    const next=teams.filter(t=>t.id!==teamId);onChange(next);onSelect(next[0]?.id??'');setRemove(null);setMemberDraft(null);
  };
  return <section className="m17-config m17-config-wide">
    {onBack&&<button className="m17-quiet" onClick={onBack}><ArrowLeft size={14}/> 返回启动配置</button>}
    <span className="m17-kicker">TEAM DIRECTORY</span>
    <div className="m17-titlebar"><div><h1>团队与成员</h1><p>同一角色可有多个候选、唯一默认；成员可以承担多个角色，运行时才创建 Worker。</p></div><button className="m17-primary" onClick={()=>setTeamDraft({name:''})}><Plus size={15}/> 新建团队</button></div>
    <div className="m17-team-toolbar"><label>当前团队<select aria-label="选择团队" value={teamId} onChange={e=>{onSelect(e.target.value);setMemberDraft(null)}}><option value="">请选择团队</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      {team&&<><button className="m17-primary" onClick={add}><Plus size={14}/> 新增成员</button><button aria-label="重命名团队" onClick={()=>setTeamDraft({id:team.id,name:team.name})}><Settings2 size={14}/>重命名</button><button aria-label="移除团队" onClick={()=>setRemove({kind:'team',name:team.name})}><Trash2 size={14}/></button></>}
    </div>
    {teamDraft&&<div className="m17-config-card m17-form"><label>团队名称<input aria-label="团队名称" value={teamDraft.name} onChange={e=>setTeamDraft({...teamDraft,name:e.target.value})}/></label><div className="m17-actions"><button className="m17-primary" disabled={!teamDraft.name.trim()} onClick={saveTeam}>{teamDraft.id?'保存团队':'创建团队'}</button><button onClick={()=>setTeamDraft(null)}>取消</button></div></div>}
    {team&&<>
      <div className="m17-notice">当前团队 {team.members.length} 名配置成员；默认成员不可用时阻塞，不自动替换。既有运行的历史快照不随配置变化。{profiles.length===1?' 单模型仍可承担多个角色。':''}</div>
      <div className="m17-titlebar"><h3>角色与默认成员</h3><button onClick={()=>setRoleDraft({id:newId('role'),name:'',skills:''})}><Plus size={14}/> 新增角色</button></div>
      <div className="m17-role-grid m17-role-table"><div className="m17-role-table-head"><span>角色</span><span>候选成员</span><span>默认成员</span><span>候选与默认关系</span></div>{catalog.map(role=>{
        const candidates=team.members.filter(m=>m.roleIds.includes(role.id)),defaultBinding=modelBinding(candidates.find(m=>m.id===team.defaults[role.id]),profiles);
        return <div className="m17-role-card" key={role.id}><div><b>{role.name}</b><small>{role.skills||'无角色级 Skill'}</small><button className="m17-quiet" aria-label={'编辑角色 '+role.name} onClick={()=>setRoleDraft({...role})}><Settings2 size={13}/></button></div>
          <span className="m17-muted">{candidates.length} 名候选</span>
          <label>默认成员<select aria-label={role.name+' 默认成员'} value={team.defaults[role.id]??''} onChange={e=>replace(setDefault(team,role.id,e.target.value))}><option value="">未设置默认成员</option>{candidates.map(m=><option key={m.id} value={m.id}>{m.name}{modelBinding(m,profiles)?'':'（不可用）'}</option>)}</select><small>{defaultBinding?defaultBinding.model.label+' · '+effortLabel(defaultBinding.effort):'未匹配有效模型'}</small></label>
          <div className="m17-chip-set">{candidates.map(m=><span className="m17-chip" key={m.id}>{m.name}{team.defaults[role.id]===m.id?' · 默认':' · 备选'}</span>)}</div>
        </div>
      })}</div>
      <div className="m17-titlebar"><h3>成员配置</h3><span className="m17-muted">{team.members.length} 人</span></div>
      {profiles.length===1&&team.members.length>0&&<button aria-label="绑定所有成员至唯一配置" onClick={()=>replace(bindAll(team,profiles[0]))}>将全部成员显式绑定唯一配置（合成）</button>}
      {team.members.map(m=>{
        const binding=modelBinding(m,profiles);
        return <button className="m17-member-row" key={m.id} onClick={()=>setMemberDraft(structuredClone(m))}>
          <span className="m17-role-mark">{m.name[0]}</span><span><b>{m.name}</b><small>{m.roleIds.map(id=>catalog.find(r=>r.id===id)?.name??id).join(' / ')} · {m.skills||'沿用角色 Skills'}</small></span>
          <span className="m17-member-binding">{binding?<><b>{binding.profile.name}</b><small>{binding.model.label} · {effortLabel(binding.effort)}</small></>:<span className="m17-state-waiting">需重新绑定</span>}</span><Settings2 size={15}/>
        </button>
      })}
      {!team.members.length&&<div className="m17-empty">还没有成员，请按角色新增。</div>}
    </>}
    {memberDraft&&<div className="m17-dialog-scrim"><section role="dialog" aria-label="配置团队成员" className="m17-dialog">
      <h2>配置团队成员</h2><div className="m17-form">
        <label>成员名称<input aria-label="成员名称" value={memberDraft.name} onChange={e=>setMemberDraft({...memberDraft,name:e.target.value})}/></label>
        <div className="m17-check-grid"><b>承担角色（可多选）</b>{catalog.map(r=><label className="m17-switch" key={r.id}><input type="checkbox" aria-label={'承担角色 '+r.name} checked={memberDraft.roleIds.includes(r.id)} onChange={e=>setMemberDraft({...memberDraft,roleIds:e.target.checked?[...memberDraft.roleIds,r.id]:memberDraft.roleIds.filter(x=>x!==r.id)})}/>{r.name}</label>)}</div>
        <label>成员专项 Skills（合成登记）<input aria-label="成员 Skills" placeholder="technical-writing · docs" value={memberDraft.skills} onChange={e=>setMemberDraft({...memberDraft,skills:e.target.value})}/></label>
        <ProfileFields member={memberDraft} profiles={profiles} onChange={setMemberDraft}/>
      </div>
      <p className="m17-notice">首个候选默认成为角色默认成员；新增备选不覆盖已有默认。允许保存未绑定配置，启动时明确阻塞。</p>
      <div className="m17-actions"><button className="m17-primary" disabled={!memberDraft.name.trim()||!memberDraft.roleIds.length} onClick={saveMember}>保存成员</button><button onClick={()=>setMemberDraft(null)}>取消</button>{team?.members.some(m=>m.id===memberDraft.id)&&<button onClick={()=>setRemove({kind:'member',id:memberDraft.id,name:memberDraft.name})}><Trash2 size={14}/> 移除成员</button>}</div>
    </section></div>}
    {roleDraft&&<div className="m17-dialog-scrim"><section role="dialog" aria-label="角色定义" className="m17-dialog"><h2>角色定义</h2><div className="m17-form"><label>角色名称<input aria-label="角色名称" value={roleDraft.name} onChange={e=>setRoleDraft({...roleDraft,name:e.target.value})}/></label><label>通用专业 Skills<input aria-label="角色 Skills" value={roleDraft.skills} onChange={e=>setRoleDraft({...roleDraft,skills:e.target.value})}/></label></div><div className="m17-actions"><button className="m17-primary" disabled={!roleDraft.name.trim()||catalog.some(r=>r.id!==roleDraft.id&&r.name===roleDraft.name.trim())} onClick={()=>{onUpsertRole({...roleDraft,name:roleDraft.name.trim()});setRoleDraft(null)}}>保存角色</button><button onClick={()=>setRoleDraft(null)}>取消</button></div></section></div>}
    {remove&&<div className="m17-dialog-scrim m17-remove-layer"><section role="dialog" aria-label="确认移除配置" className="m17-dialog"><h2>移除 {remove.name}？</h2><p>仅移除当前合成配置，已经冻结的运行历史不受影响。移除默认成员不会自动选其他成员。</p><div className="m17-actions"><button onClick={()=>remove.kind==='team'?removeTeam():removeMember(remove.id)}>确认移除</button><button onClick={()=>setRemove(null)}>取消</button></div></section></div>}
  </section>
}

const policyNames={'different-models':'严格跨模型评审','independent-sessions':'独立会话评审（允许同模型）'};
export function LaunchTeamConfig({template,teams,teamId,onTeam,profiles,catalog,overrides,onOverride,result,onEdit,ack,onAck,lockedTeam=false}){
  const team=teams.find(t=>t.id===teamId);
  const roles=[...new Set(template.nodes.filter(requiresRole).map(n=>n.roleId))];
  const candidates=role=>team?.members.filter(m=>m.roleIds.includes(role))??[];
  const updateChoice=(scope,id,value)=>onOverride({...overrides,[scope]:{...overrides[scope],[id]:value}});
  const options=role=>candidates(role).map(m=><option key={m.id} value={m.id}>{m.name}{modelBinding(m,profiles)?'':'（不可用）'}</option>);
  return <>
    <div className="m17-team-toolbar"><label>执行团队<select aria-label="本次执行团队" disabled={lockedTeam} value={teamId} onChange={e=>onTeam(e.target.value)}><option value="">请选择团队</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>{!lockedTeam&&<button onClick={onEdit}><Settings2 size={14}/> 配置团队成员</button>}</div>
    {result.reviewChecks.length>0&&<details className="m17-review-checks m17-flow-details" open={result.errors.some(e=>e.includes('评审')||e.includes('模型身份'))||undefined}><summary>评审独立性 · 查看策略和结果</summary>{result.reviewChecks.map(v=><div className="m17-notice" key={v.nodeId}><b>{template.nodes.find(n=>n.id===v.nodeId)?.name} · {policyNames[v.policy]}</b><p>{v.state==='proven_different'?'演示身份已证实不同':v.state==='proven_same'?'同模型独立会话，不标记为跨模型验证':'底层模型身份无法确认'}{v.duplicate?' · 评审槽位成员重复':''}。默认优先已证实不同模型；允许同模型时须独立会话且不低于研发档位（最高对最高，固定档一致）。不同模型档位不横比。硬性策略属于已保存定义，不在启动时降级。</p></div>)}</details>}
    {result.warnings.length>0&&<div className="m17-notice m17-warnings"><b>访问策略需要知悉</b>{result.warnings.map(w=><p key={w}>{w}</p>)}<label className="m17-switch"><input type="checkbox" checked={ack} aria-label="知悉提示只读策略" onChange={e=>onAck(e.target.checked)}/>已知悉提示只读按串行管理，未增加写入权限</label></div>}
    <Errors errors={result.errors} title="启动前需要配置"/>
    {result.errors.length===0&&<small className="m17-check-note">所有必要角色与节点通过合成配置检查。{template.nodes.some(n=>n.kind==='group')?'任务组生成清单后仍需二次预检和确认。':''}</small>}
    <small className="m17-check-note">选择顺序：本次节点 / Ticket 显式选择 → 本次角色选择 → 团队默认。</small>
    <details className="m17-flow-details m17-role-overrides"><summary>角色成员匹配 · 可覆盖 ({roles.length})</summary><div className="m17-roles">{roles.map(id=>{
      const binding=result.configuration.roleBindings[id],role=catalog.find(r=>r.id===id),fallback=team?.members.find(m=>m.id===team.defaults[id]);
      return <div className="m17-role" key={id}><span className="m17-role-mark">{role?.name[0]??'?'}</span><div><b>{role?.name??id}</b><small>{binding?.name?binding.name+' · '+binding.model+' · '+effortLabel(binding.effort):'需有效成员'}</small></div><label><select aria-label={role?.name+' 本次角色成员'} value={overrides.roles?.[id]??''} onChange={e=>updateChoice('roles',id,e.target.value)}><option value="">默认 · {fallback?.name??'未配置'}</option>{options(id)}</select></label></div>
    })}</div></details>
    {result.configuration.projectVerification&&<div className="m17-notice m17-form"><b>项目验证入口（合成）</b><label>项目验证是否就绪<select aria-label="项目验证入口状态" value={overrides.projectVerification??'ready'} onChange={e=>onOverride({...overrides,projectVerification:e.target.value})}><option value="ready">已就绪 · 复用项目验证 Skill</option><option value="missing">缺失 · 本次允许准备候选</option><option value="stale">漂移 · 本次允许维护候选</option><option value="unapproved">未就绪 · 未获准备授权</option></select></label><p>{result.configuration.projectVerification.state==='missing'?'准备用例自动选 create-verification-skill，候选自验齐备后方可独立验收。':result.configuration.projectVerification.state==='stale'?'准备用例自动选 maintain-verification-skill，复验入口后方可独立验收。':result.configuration.projectVerification.state==='unapproved'?'未获必要授权，不得自动安装或继续验收。':'复用已就绪项目验证入口，无需重新生成。'}</p></div>}
    <h3>节点执行预检</h3><div className="m17-preflight">
      {template.nodes.map(n=>{
        const info=result.configuration.nodeBindings[n.id];
        const blocked=result.errors.some(e=>e.startsWith(n.name+'：'))||info?.resources.strategy==='blocked',warn=!!info?.resources.warning;
        return <div className={'m17-preflight-row '+(blocked?'m17-row-blocked':'')} key={n.id}><div><b>{n.name}</b><small>{kinds[n.kind]}{requiresRole(n)?' · '+(info?.binding?.name??'未匹配'):''}</small></div>
          <div><span className={'m17-resource-label '+(info?.resources.strategy==='blocked'?'m17-state-failed':'')}>{info?.resources.label??'宿主 / 人工'}</span><small>{info?.binding?info.binding.model+' · '+effortLabel(info.binding.effort):''}{warn?' · 需知悉':''}{blocked?' · 阻塞':''}</small><details className="m17-node-details" open={blocked||warn||undefined}><summary>执行方法与产物{info?.skills.selectedOptional.length?' · 条件方法 '+info.skills.selectedOptional.length:''}</summary>{info?.resources.reason&&<small>{info.resources.reason}</small>}{info&&<><small>主方法：{info.skills.primary||'按宿主合同执行'} · 辅助：{info.skills.companions.join('、')||'无'}（同一会话）</small><small>角色/成员 {info.skills.role.length} · 项目 {info.skills.project.join('、')}（强制）</small>{info.skills.optional.length>0&&<details className="m17-optional"><summary>可选方法（已选 {info.skills.selectedOptional.length}）</summary>{info.skills.optional.map(skill=>{const auto=info.skills.selectedOptional.find(c=>c.skill===skill&&c.automatic);if(auto)return <div key={skill}><b>✓ {skill}（条件选用）</b><small>{auto.reason}</small></div>;if(n.verificationPrep&&['create-verification-skill','maintain-verification-skill'].includes(skill))return <div key={skill}><small>{skill}（条件未触发）</small></div>;const choices=overrides.skillOptions?.[n.id]??[];const put=(reason)=>updateChoice('skillOptions',n.id,[...choices.filter(c=>c.skill!==skill),{skill,reason}]);return <div key={skill}><label><input type="checkbox" aria-label={n.name+' 选择 '+skill} checked={choices.some(c=>c.skill===skill)} onChange={e=>e.target.checked?put(''):updateChoice('skillOptions',n.id,choices.filter(c=>c.skill!==skill))}/>{skill}</label>{choices.some(c=>c.skill===skill)&&<input aria-label={n.name+' '+skill+' 选择依据'} placeholder="填写本次选用依据" value={choices.find(c=>c.skill===skill)?.reason??''} onChange={e=>put(e.target.value)}/>}</div>})}</details>}</>}{n.outputArtifact&&<small>交接：{n.deps.map(id=>template.nodes.find(x=>x.id===id)?.outputArtifact||'通用产物').join('＋')||'用户目标'} → {n.outputArtifact}</small>}</details></div>
          {requiresRole(n)&&<label><select aria-label={n.name+' 本次节点成员'} value={overrides.nodes?.[n.id]??''} onChange={e=>updateChoice('nodes',n.id,e.target.value)}><option value="">按角色选择</option>{options(n.roleId)}</select></label>}
        </div>
      })}
    </div>
  </>
}

function RunPolicy({value,onChange}){
  const limits={...demoLimits,...value};
  const fields=[['maxWorkers','最大并发 Worker',1],['maxTickets','动态任务组容量',1],['maxRetries','临时失败重试上限',0],['maxRework','返工上限',0],['maxDispatches','总派发次数上限',1]];
  return <details className="m17-flow-details m17-policy"><summary>运行策略与限额 · {limits.maxWorkers} 并发 · 派发 {limits.maxDispatches??'未设'}</summary><p>按当前工作流修订冻结，均为合成设置。次数限制不等于供应方费用或 Token 硬封顶；实际用量未知。</p><div className="m17-form m17-two-cols">
    {fields.map(([key,label,min])=><label key={key}>{label}<input type="number" min={min} step="1" aria-label={label} value={limits[key]??''} placeholder={key==='maxDispatches'?'未设置':''} onChange={e=>onChange({...limits,[key]:e.target.value===''?null:Number(e.target.value)})}/></label>)}
  </div></details>
}
function ManagedSkills({label,value,onChange}){
  const values=String(value??'').split(/[·,，\n]/).map(x=>x.trim()).filter(Boolean);
  const put=next=>onChange(next.join(' · '));
  return <div className="m17-skillpicker"><label>{label}<select aria-label={label+'（选择）'} value="" onChange={e=>e.target.value&&put([...values,e.target.value])}><option value="">从已管理 Skills 添加（合成）</option>{[...fixtureSkills].filter(x=>x&&!values.includes(x)).map(x=><option key={x}>{x}</option>)}</select></label><div className="m17-chip-set">{values.map((v,i)=><span className="m17-chip" key={i}>{i===0&&label==='节点专项 Skills'?'主 · ':''}{v}<button aria-label={'移除 '+v} onClick={()=>put(values.filter((_,j)=>j!==i))}>×</button></span>)}</div><details><summary>高级：按名称编辑</summary><input aria-label={label} value={value??''} onChange={e=>onChange(e.target.value)}/></details></div>;
}
export function WorkflowEditor({initial,catalog,onUpsertRole,onCancel,onSave}){
  const [draft,setDraft]=useState(()=>initial?structuredClone(initial):{id:newId('workflow'),name:'',desc:'',tag:'自定义',rev:'草稿',revisionNumber:0,goal:'',outputs:'',nodes:[],starts:[],ends:[]});
  const [selectedId,setSelectedId]=useState(initial?.nodes?.[0]?.id??'');
  const [deleteId,setDeleteId]=useState(null),[roleDraft,setRoleDraft]=useState(null);
  const errors=validateWorkflow(draft,catalog),selected=draft.nodes.find(n=>n.id===selectedId);
  const patch=fields=>setDraft(d=>({...d,...fields}));
  const edit=fields=>setDraft(d=>({...d,nodes:d.nodes.map(n=>n.id===selectedId?{...n,...fields}:n)}));
  const toggleBoundary=(key,id,value)=>patch({[key]:value?[...new Set([...draft[key],id])]:draft[key].filter(x=>x!==id)});
  const add=mode=>{
    const id=newId('step'),ref=selected??draft.nodes.at(-1);
    if(!ref||mode==='root'){
      patch({nodes:[...draft.nodes,blankNode(id,{name:'新步骤'})],starts:[...draft.starts,id],ends:[...draft.ends,id]});
    }else if(mode==='parallel'){
      const hasChildren=draft.nodes.some(n=>n.deps.includes(ref.id));
      patch({nodes:[...draft.nodes.map(n=>n.deps.includes(ref.id)?{...n,deps:[...n.deps,id]}:n),blankNode(id,{name:'并行步骤',roleId:ref.roleId??'lead',deps:[...ref.deps]})],
        starts:ref.deps.length?draft.starts:[...draft.starts,id],ends:hasChildren?draft.ends:[...draft.ends,id]});
    }else{
      const next=blankNode(id,{name:'新步骤',deps:[ref.id]});
      const index=draft.nodes.findIndex(n=>n.id===ref.id);
      const nodes=draft.nodes.map(n=>n.deps.includes(ref.id)?{...n,deps:n.deps.map(d=>d===ref.id?id:d)}:n);
      nodes.splice(index+1,0,next);
      patch({nodes,ends:draft.ends.map(x=>x===ref.id?id:x)});
    }
    setSelectedId(id);
  };
  const deleteNode=()=>{
    patch({nodes:draft.nodes.filter(n=>n.id!==deleteId),starts:draft.starts.filter(x=>x!==deleteId),ends:draft.ends.filter(x=>x!==deleteId)});
    setSelectedId(draft.nodes.find(n=>n.id!==deleteId)?.id??'');setDeleteId(null);
  };
  const setKind=kind=>edit({kind,
    ...(kind==='quality'?{roleId:null,gate:{policy:'independent-sessions',distinctMembers:true,reviewIds:[],testIds:[]}}:{roleId:selected.roleId??'lead',gate:undefined}),
    ...(kind==='integrate'?{access:'write',workspace:'shared',strictRead:false,target:'inputs'}:{}),
    ...(kind==='group'?{target:'inputs'}:{})
  });
  const editGate=changes=>edit({gate:{...selected.gate,...changes}});
  const gateIds=(key,id,value)=>editGate({[key]:value?[...new Set([...(selected.gate?.[key]??[]),id])]:(selected.gate?.[key]??[]).filter(x=>x!==id)});
  const nameOf=id=>draft.nodes.find(n=>n.id===id)?.name??'已删除节点 '+id;
  const missingDeps=selected?.deps.filter(id=>!draft.nodes.some(n=>n.id===id))??[];
  return <section className="m17-config m17-editor">
    <button className="m17-quiet" onClick={onCancel}><ArrowLeft size={14}/> 返回工作流</button>
    <div className="m17-titlebar"><div><span className="m17-kicker">WORKFLOW DEFINITION</span><h1>{initial?'编辑自定义工作流':'新建工作流'}</h1><p>编辑可复用的固定骨架；运行时仅在声明的任务组内动态生成 Ticket。</p></div><button className="m17-primary" disabled={errors.length>0} onClick={()=>onSave({...draft,tag:'自定义'})}>保存工作流</button></div>
    <div className="m17-editor-meta m17-form"><label>工作流名称<input aria-label="工作流名称" value={draft.name} onChange={e=>patch({name:e.target.value})}/></label><label>用途<input aria-label="工作流用途" value={draft.desc} onChange={e=>patch({desc:e.target.value})}/></label><label>预期交付物<input aria-label="预期交付物" value={draft.outputs} onChange={e=>patch({outputs:e.target.value})}/></label></div>
    <RunPolicy value={draft.limits} onChange={limits=>patch({limits})}/><div className="m17-editor-split"><div className="m17-editor-outline"><div className="m17-titlebar"><h3>流程结构</h3><span className="m17-pill">{draft.nodes.length} 步</span></div>
      <div className="m17-actions"><button onClick={()=>add('next')}><Plus size={14}/> 新增 / 插入</button><button disabled={!selected} onClick={()=>add('parallel')}>新增并行分支</button><button onClick={()=>add('root')}>独立起点</button></div>
      {draft.nodes.map((n,i)=><button key={n.id} className={'m17-editor-step '+(n.id===selectedId?'m17-selected':'')} onClick={()=>setSelectedId(n.id)}><span className="m17-step-index">{String(i+1).padStart(2,'0')}</span><span><b>{n.name||'未命名步骤'}</b><small>{kinds[n.kind]}{draft.starts.includes(n.id)?' · 起点':''}{draft.ends.includes(n.id)?' · 完成边界':''}</small><small>{n.deps.length?'依赖：'+n.deps.map(nameOf).join('、'):'无前置'}</small></span><ChevronRight size={13}/></button>)}
      <div className="m17-notice">任务组是大骨架的一步，清单数量与依赖在运行时确认。保存不会修改旧修订。</div>
    </div><div className="m17-editor-detail">
      {selected?<><div className="m17-titlebar"><h3>节点配置</h3><button aria-label="移除选中步骤" onClick={()=>setDeleteId(selected.id)}><Trash2 size={14}/> 移除</button></div>
        <div className="m17-form"><label>节点名称<input aria-label="节点名称" value={selected.name} onChange={e=>edit({name:e.target.value})}/></label>
          <label>节点类型<select aria-label="节点类型" value={selected.kind} onChange={e=>setKind(e.target.value)}>{Object.entries(kinds).map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}</select></label>
          {requiresRole(selected)&&<><label>执行角色<select aria-label="节点角色" value={selected.roleId??''} onChange={e=>edit({roleId:e.target.value})}><option value="">请选择</option>{catalog.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><button className="m17-quiet" onClick={()=>setRoleDraft({id:newId('role'),name:'',skills:''})}><Plus size={14}/> 新增角色</button><div className="m17-form-section">执行方法 · 主方法与辅助同一会话</div><ManagedSkills label="节点专项 Skills" value={selected.skills} onChange={skills=>edit({skills})}/><ManagedSkills label="条件 Skills" value={selected.optionalSkills} onChange={optionalSkills=>edit({optionalSkills})}/>
            <div className="m17-form-section">访问与工作区</div><div className="m17-two-cols"><label>访问意图<select aria-label="访问意图" value={selected.access} onChange={e=>edit({access:e.target.value,strictRead:false})}><option value="write">写入</option><option value="read">只读</option></select></label><label>工作区<select aria-label="节点工作区" value={selected.workspace} disabled={selected.access==='read'||selected.kind==='integrate'} onChange={e=>edit({workspace:e.target.value})}><option value="worktree">独立 Worktree</option><option value="shared">集成目录串行</option></select></label></div>
            {selected.access==='read'&&<label className="m17-switch"><input type="checkbox" aria-label="强制只读" checked={selected.strictRead} onChange={e=>edit({strictRead:e.target.checked,workspace:'shared'})}/>硬性强制只读（能力不足阻塞）</label>}</>}
          <div className="m17-form-section">任务与交付合同</div><label>任务指令<textarea aria-label="节点任务指令" value={selected.instructions} onChange={e=>edit({instructions:e.target.value})}/></label>
          <label>交接产物类型<input aria-label="交接产物类型" value={selected.outputArtifact??''} onChange={e=>edit({outputArtifact:e.target.value})} placeholder="可核对的产物类型"/></label><label>交付与验收要求<textarea aria-label="节点验收要求" value={selected.acceptance} onChange={e=>edit({acceptance:e.target.value})}/></label>
          {selected.kind==='group'&&<div className="m17-notice"><b>受控动态任务组</b><p>使用本节点角色、Skills 和工作区策略，由前置任务提供候选清单，经二次预检、一次确认；仅一层、合成限额 {draft.limits?.maxTickets??6} 项。生产限额待评审。</p></div>}
          {selected.kind==='work'&&<label className="m17-switch"><input type="checkbox" aria-label="测试证据节点" checked={selected.evidenceKind==='test'} onChange={e=>edit({evidenceKind:e.target.checked?'test':undefined})}/>产生测试证据</label>}
          {['work','review','quality','delivery'].includes(selected.kind)&&<label>证据目标<select aria-label="证据目标" value={selected.target} onChange={e=>edit({target:e.target.value})}><option value="inputs">本节点前置产物</option><option value="integration">冻结集成版本</option></select></label>}
          {selected.kind==='review'&&selected.target==='inputs'&&<label>主要评审产物<select aria-label="主要评审产物" value={selected.targetProducerId??''} onChange={e=>edit({targetProducerId:e.target.value||undefined})}><option value="">按前置产物</option>{selected.targetProducerId&&!selected.deps.includes(selected.targetProducerId)&&<option value={selected.targetProducerId}>失效引用（请选择）</option>}{selected.deps.map(id=><option key={id} value={id}>{nameOf(id)}</option>)}</select></label>}{selected.kind==='quality'&&<div className="m17-config-card m17-form">
            <b>宿主质量规则</b><label>评审独立性策略<select aria-label="评审独立性策略" value={selected.gate?.policy??'independent-sessions'} onChange={e=>editGate({policy:e.target.value})}><option value="independent-sessions">独立会话（优先不同模型，允许同模型）</option><option value="different-models">严格跨模型（不可降级）</option></select></label>
            <label className="m17-switch"><input type="checkbox" checked={selected.gate?.distinctMembers??true} onChange={e=>editGate({distinctMembers:e.target.checked})}/>评审槽位必须使用不同成员</label>
            <div className="m17-deps"><b>必需评审槽位</b>{draft.nodes.filter(n=>n.kind==='review'&&selected.deps.includes(n.id)).map(n=><label key={n.id}><input type="checkbox" checked={selected.gate?.reviewIds?.includes(n.id)??false} onChange={e=>gateIds('reviewIds',n.id,e.target.checked)}/>{n.name}</label>)}</div>
            <div className="m17-deps"><b>必需测试槽位</b>{draft.nodes.filter(n=>n.evidenceKind==='test'&&selected.deps.includes(n.id)).map(n=><label key={n.id}><input type="checkbox" checked={selected.gate?.testIds?.includes(n.id)??false} onChange={e=>gateIds('testIds',n.id,e.target.checked)}/>{n.name}</label>)}</div>
            <small>只有宿主根据当前证据判定；运行时没有人工通过按钮。</small></div>}
          <div className="m17-form-section">依赖与流程边界</div><div className="m17-boundary"><label className="m17-switch"><input type="checkbox" checked={draft.starts.includes(selected.id)} aria-label="声明起点" onChange={e=>toggleBoundary('starts',selected.id,e.target.checked)}/>明确起点</label><label className="m17-switch"><input type="checkbox" checked={draft.ends.includes(selected.id)} aria-label="声明完成边界" onChange={e=>toggleBoundary('ends',selected.id,e.target.checked)}/>完成边界</label></div>
          <div className="m17-deps"><b>前置依赖</b>{draft.nodes.filter(n=>n.id!==selected.id).map(n=><label key={n.id}><input type="checkbox" aria-label={'依赖 '+n.name} checked={selected.deps.includes(n.id)} onChange={e=>edit({deps:e.target.checked?[...selected.deps,n.id]:selected.deps.filter(d=>d!==n.id)})}/>{n.name}</label>)}{missingDeps.map(id=><button key={id} onClick={()=>edit({deps:selected.deps.filter(d=>d!==id)})}>移除悬空引用 {nameOf(id)}</button>)}</div>
          <small>后续：{draft.nodes.filter(n=>n.deps.includes(selected.id)).map(n=>n.name).join('、')||'无'}</small>
        </div>
      </>:<div className="m17-empty">新增一个步骤开始配置。</div>}
    </div></div>
    <Errors errors={errors} title="保存前请修正流程"/>
    {deleteId&&<div className="m17-dialog-scrim"><section role="dialog" aria-label="移除节点影响" className="m17-dialog"><h2>移除 {nameOf(deleteId)}？</h2><p>上游：{draft.nodes.find(n=>n.id===deleteId)?.deps.map(nameOf).join('、')||'无'}</p><p>受影响下游：{draft.nodes.filter(n=>n.deps.includes(deleteId)).map(n=>n.name).join('、')||'无'}</p><p>移除后保留后续的悬空引用；请显式重接依赖与起点/完成边界，不会悄悄启动其他分支。</p><div className="m17-actions"><button onClick={deleteNode}>确认移除，手工处理关系</button><button onClick={()=>setDeleteId(null)}>取消</button></div></section></div>}
    {roleDraft&&<div className="m17-dialog-scrim"><section role="dialog" aria-label="新增语义角色" className="m17-dialog"><h2>新增角色</h2><div className="m17-form"><label>角色名称<input aria-label="新角色名称" value={roleDraft.name} onChange={e=>setRoleDraft({...roleDraft,name:e.target.value})}/></label><label>通用 Skills<input aria-label="新角色 Skills" value={roleDraft.skills} onChange={e=>setRoleDraft({...roleDraft,skills:e.target.value})}/></label></div><div className="m17-actions"><button className="m17-primary" disabled={!roleDraft.name.trim()||catalog.some(r=>r.name===roleDraft.name.trim())} onClick={()=>{onUpsertRole({...roleDraft,name:roleDraft.name.trim()});edit({roleId:roleDraft.id});setRoleDraft(null)}}>创建角色</button><button onClick={()=>setRoleDraft(null)}>取消</button></div></section></div>}
  </section>
}
