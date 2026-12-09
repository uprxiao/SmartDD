import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {ArrowRight,History,Plus,Users} from 'lucide-react';
import {Button} from '@renderer/lib/ui/button';
import {Input} from '@renderer/lib/ui/input';
import {rpc} from '@renderer/lib/ipc';
import {navigation} from '@renderer/core/navigation';
import type {ProjectDetail} from '@shared/projects';
import type {BotConfigInput,BotReviewBinding} from '@shared/bot-config';
import {botSearchText,useBotAction,useBotMethodDirectory,useBotTemplates,useProjectTeams,useTeamTemplates,type BotTemplate,type ProjectBot,type ProjectTeam,type TeamTemplate} from './api';
import {BotConfigEditor} from './config-editor';
import {TeamTemplateForm} from './library';
import {BotMemoryPanel} from './memory';
import {TeamRulesEditor} from './rules';
import {BotAvatar,Empty,ErrorLine,Field,Loading,NavTabs,Notice,ReferenceIssues,RowLink,SaveButton,Status,botModelLabel,MemberName,memberDisplayLabel} from './common';
import {BotTemplateFilters,emptyBotFilter,matchesBotFilter} from './template-filters';
type CopyTeam=Awaited<ReturnType<typeof rpc.botTeams.copySources>>[number];
const tabs=[{id:'members',label:'管理团队'},{id:'rules',label:'工作规则'},{id:'memory',label:'团队记忆'}] as const;
type Tab=typeof tabs[number]['id'];
function TemplateChoice({project,template,bots,onCreated}: {project:ProjectDetail;template:TeamTemplate;bots:BotTemplate[];onCreated:()=>void}){
  const registry=useBotMethodDirectory(),[filter,setFilter]=useState(emptyBotFilter);
  const config=template.revision.config,[name,setName]=useState(config.name),[selected,setSelected]=useState<string[]>(config.slots.map(s=>s.slotId)),[lead,setLead]=useState<string>(config.leadSlotId),[search,setSearch]=useState(''),action=useBotAction();
  return <div className="wy-bot-card">
    <Field label="项目团队名称"><Input value={name} onChange={e=>setName(e.target.value)}/></Field>
    <Field label="筛选成员"><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="按名称、职责或 Skill 筛选"/></Field>
    <BotTemplateFilters configs={bots.map(b=>b.revision.config)} filter={filter} change={setFilter}/>
    <p className="wy-bot-muted">已勾选 {selected.length} 位。只有所选槽位会生成项目独立成员。</p>
    {config.slots.map(slot=>{const t=bots.find(b=>b.id===slot.templateId),c=t?.revision.config;if(!c||!matchesBotFilter(c,filter)||!botSearchText(c,registry.data?.items).includes(search.toLowerCase()))return null;return <div className="wy-bot-select-row" key={slot.slotId}>
      <input type="checkbox" aria-label={'选择 '+c.name} checked={selected.includes(slot.slotId)} onChange={e=>{setSelected(v=>e.target.checked?[...v,slot.slotId]:v.filter(id=>id!==slot.slotId));if(!e.target.checked&&lead===slot.slotId)setLead('');}}/>
      <BotAvatar config={c}/><div><strong>{c.name}</strong><small>{c.description}</small><small>{botModelLabel(c.model)}</small></div>
      <label><input type="radio" name="project-team-lead" checked={lead===slot.slotId} disabled={!selected.includes(slot.slotId)} onChange={()=>setLead(slot.slotId)}/>负责人</label>
    </div>;})}
    <ErrorLine error={action.error}/>
    <SaveButton label="创建项目团队" busy={action.busy} disabled={!selected.length||!selected.includes(lead)||!name.trim()||project.archivedAt!==null} onClick={()=>void action.run(()=>rpc.botTeams.createTeam({projectId:project.id,name,source:{kind:'template',templateId:template.id,revisionId:template.revision.id,selectedSlotIds:selected,leadSlotId:lead}}),onCreated)}/>
  </div>;
}
function CopyTeamChoice({project,source,onCreated}:{project:ProjectDetail;source:CopyTeam;onCreated:()=>void}){
  const [name,setName]=useState(source.name+'（副本）'),[selected,setSelected]=useState<string[]>(source.members.map(m=>m.id)),
    [lead,setLead]=useState<string>(source.leadInstanceId??''),[search,setSearch]=useState(''),[filter,setFilter]=useState(emptyBotFilter),registry=useBotMethodDirectory(),action=useBotAction();
  return <div className="wy-bot-card" data-testid="bot-copy-team">
    <Notice>从 {source.projectName} 的 R{source.configRevision} 复制所选成员当前允许配置。在目标项目生成新 Team、群和成员 ID，不继承具体复核关系、旧团队规则、记忆、工作或会话历史，也不复制账号凭据。</Notice>
    <Field label="项目团队名称"><Input value={name} onChange={e=>setName(e.target.value)}/></Field>
    <Field label="筛选复制成员"><Input value={search} onChange={e=>setSearch(e.target.value)}/></Field>
    <BotTemplateFilters configs={source.members.map(m=>m.config)} filter={filter} change={setFilter}/>
    <p className="wy-bot-muted">已勾选 {selected.length} 位。</p>
    {source.members.filter(m=>matchesBotFilter(m.config,filter)&&botSearchText(m.config,registry.data?.items).includes(search.toLowerCase())).map(m=><div className="wy-bot-select-row" key={m.id}>
      <input aria-label={'复制成员 '+m.config.name+' '+m.id} type="checkbox" checked={selected.includes(m.id)} onChange={e=>{setSelected(v=>e.target.checked?[...v,m.id]:v.filter(id=>id!==m.id));if(!e.target.checked&&lead===m.id)setLead('');}}/>
      <BotAvatar config={m.config}/><div><strong>{m.config.name}</strong><small title={m.id}>来源实例 {m.id} · 模板 V{m.sourceVersion}</small><small>{botModelLabel(m.config.model)}</small></div>
      <label><input type="radio" name="wy-copy-lead" checked={lead===m.id} disabled={!selected.includes(m.id)} onChange={()=>setLead(m.id)}/>负责人</label>
    </div>)}
    <ErrorLine error={action.error}/>
    <SaveButton label="确认复制到本项目" busy={action.busy} disabled={!name.trim()||!selected.includes(lead)||project.archivedAt!==null} onClick={()=>void action.run(()=>rpc.botTeams.createTeam({projectId:project.id,name,source:{kind:'copy',sourceProjectId:source.projectId,sourceTeamId:source.id,expectedSourceTeamRevision:source.configRevision,selectedMemberIds:selected,leadMemberId:lead}}),onCreated)}/>
  </div>;
}
function TeamCreator({project,onCreated}:{project:ProjectDetail;onCreated:()=>void}){
  const teams=useTeamTemplates(),bots=useBotTemplates(),action=useBotAction(),[choice,setChoice]=useState<string>('');
  const copies=useQuery({queryKey:['bots','copy-sources',project.id],queryFn:()=>rpc.botTeams.copySources({projectId:project.id}),enabled:typeof rpc.botTeams.copySources==='function',retry:false});
  const available=teams.data?.filter(t=>t.state==='active')??[],copy=copies.data?.find(t=>choice==='copy:'+t.id);
  const selected=available.find(t=>t.id===choice)??(!choice?available[0]:undefined);
  return <div><h3>创建项目数字员工团队</h3><p className="wy-bot-muted">从官方或自建团队模板选择成员，也可自定义成员。项目实例、授权、记忆及版本互相独立。</p>
    <Field label="来源"><select value={copy?'copy:'+copy.id:selected?.id??(choice==='ai'?'ai':'custom')} onChange={e=>setChoice(e.target.value)}>{available.map(t=><option key={t.id} value={t.id}>{t.revision.config.name}</option>)}<option value="custom">自定义成员</option><option value="ai">AI 辅助草稿</option>{copies.data?.map(t=><option key={t.id} value={'copy:'+t.id}>复制已有团队：{t.projectName} / {t.name}</option>)}</select></Field>
    {(teams.isLoading||bots.isLoading)&&<Loading/>}
    {copy?<CopyTeamChoice key={copy.id+copy.configRevision} project={project} source={copy} onCreated={onCreated}/>:selected&&bots.data?<TemplateChoice key={selected.revision.id} project={project} template={selected} bots={bots.data} onCreated={onCreated}/>:
      bots.data&&<TeamTemplateForm key={choice} startDraft={choice==='ai'} templates={bots.data} busy={action.busy} readOnly={project.archivedAt!==null} save={config=>void action.run(()=>rpc.botTeams.createTeam({projectId:project.id,name:config.name,source:{kind:'custom',slots:config.slots,leadSlotId:config.leadSlotId}}),onCreated)}/>}
    <ErrorLine error={action.error||teams.error?.message||bots.error?.message||copies.error?.message}/></div>;
}
function MemberDetail({team,member,readOnly}:{team:ProjectTeam;member:ProjectBot;readOnly:boolean}){
  const action=useBotAction(),scope={projectId:team.projectId,teamId:team.id,instanceId:member.id},[history,setHistory]=useState<string|null>(null),[showMemory,setShowMemory]=useState(false),[upgrade,setUpgrade]=useState(false),[fields,setFields]=useState<string[]>([]),[editorEpoch,setEditorEpoch]=useState(0);
  const versions=useQuery({queryKey:['bots','member-history',scope],queryFn:()=>rpc.botTeams.memberHistory(scope),retry:false});
  const preview=useQuery({queryKey:['bots','upgrade',scope,member.revision.id],queryFn:()=>rpc.botTeams.previewUpgrade(scope),enabled:upgrade,retry:false});
  const old=versions.data?.find(v=>v.id===history),config=old?.config??member.revision.config,review=old?.review??member.revision.review;
  const save=(config:BotConfigInput,review:BotReviewBinding)=>void action.run(()=>rpc.botTeams.updateMember({...scope,expectedRevisionId:member.revision.id,config,review}));
  return <div className="wy-bot-card wy-bot-member-detail">
    <div className="wy-bot-detail-head"><BotAvatar config={member.revision.config}/><div><h2>{member.revision.config.name}</h2>
      <p>实例 V{member.revision.number} · 来源模板 V{member.sourceVersion} · {new Date(member.revision.savedAt).toLocaleString()}</p></div><Status value={member.state}/></div>
    <div className="wy-bot-inline">
      <select aria-label="成员历史版本" value={history??''} onChange={e=>{setHistory(e.target.value||null);setUpgrade(false);}}><option value="">当前版本</option>{versions.data?.filter(v=>v.id!==member.revision.id).map(v=><option key={v.id} value={v.id}>V{v.number}</option>)}</select>
      <Button size="sm" variant="outline" onClick={()=>setShowMemory(v=>!v)}>{showMemory?'返回配置':'私有记忆'}</Button>
      {!readOnly&&member.updateGap>0&&<Button size="sm" variant="outline" onClick={()=>{setUpgrade(v=>!v);setFields([]);}}>落后 {member.updateGap} 版 · 更新预览</Button>}
      {!readOnly&&!history&&member.id!==team.leadInstanceId&&member.state==='active'&&<Button size="sm" variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botTeams.setLead({...scope,expectedTeamRevision:team.configRevision}))}>设为负责人</Button>}
      {!readOnly&&!history&&member.id!==team.leadInstanceId&&<Button size="sm" variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botTeams.setMemberState({...scope,expectedTeamRevision:team.configRevision,state:member.state==='active'?'disabled':'active'}))}>{member.state==='active'?'停用':'启用'}</Button>}
      {!readOnly&&!history&&member.id!==team.leadInstanceId&&member.state!=='archived'&&<Button size="sm" variant="outline" disabled={action.busy} onClick={()=>{if(window.confirm('归档此成员？保留其原始版本、记忆及正在工作记录。'))void action.run(()=>rpc.botTeams.setMemberState({...scope,expectedTeamRevision:team.configRevision,state:'archived'}));}}>归档成员</Button>}
    </div>
    {upgrade&&preview.data&&<div className="wy-bot-card"><h3>手动更新模板 V{preview.data.sourceVersion} → V{preview.data.targetVersion}</h3><Notice>明确选择要覆盖的字段；未勾选的本地内容和项目独立复核关系保留。</Notice>
      {preview.data.differences.map(d=><details key={d.field}><summary><label><input type="checkbox" checked={fields.includes(d.field)} onChange={e=>setFields(v=>e.target.checked?[...v,d.field]:v.filter(x=>x!==d.field))}/>{d.field} {d.localChanged?'· 有本地修改':''}</label></summary><div className="wy-bot-inline"><pre className="wy-bot-document">{JSON.stringify(d.local,null,2)}</pre><pre className="wy-bot-document">{JSON.stringify(d.target,null,2)}</pre></div></details>)}
      <SaveButton busy={action.busy} label="确认更新到最新模板" onClick={()=>void action.run(()=>rpc.botTeams.upgradeMember({...scope,expectedRevisionId:preview.data!.expectedRevisionId,targetTemplateRevisionId:preview.data!.targetTemplateRevisionId,selectedFields:fields as Parameters<typeof rpc.botTeams.upgradeMember>[0]['selectedFields']}),()=>setUpgrade(false))}/></div>}
    <ReferenceIssues issues={member.referenceIssues}/>
    {history&&!old?<Notice error>原历史版本暂不可读，不以当前版本代替。</Notice>:showMemory?<BotMemoryPanel scope={{projectId:team.projectId,teamId:team.id,owner:{kind:'private',instanceId:member.id}}} readOnly={readOnly}/>:
      <BotConfigEditor key={(old?.id??member.revision.id)+':'+editorEpoch} initial={config} initialReview={review} instanceId={member.id} team={team} readOnly={readOnly||!!history||member.state==='archived'} busy={action.busy} onSave={save} onCancel={()=>{action.clear();setEditorEpoch(v=>v+1);}}/>}
    <ErrorLine error={action.error||preview.error?.message||versions.error?.message}/>
  </div>;
}
export function ProjectBots({project}:{project:ProjectDetail}){
  const query=useProjectTeams(project.id),templates=useBotTemplates(),registry=useBotMethodDirectory(),action=useBotAction(),[tab,setTab]=useState<Tab>('members'),[selectedId,setSelectedId]=useState<string|null>(null),[add,setAdd]=useState(false),[search,setSearch]=useState(''),[archiveHistory,setArchiveHistory]=useState(false),[filter,setFilter]=useState(emptyBotFilter);
  const team=query.data?.find(t=>t.state==='active')??(archiveHistory?query.data?.[0]:undefined),readOnly=project.archivedAt!==null||team?.state==='archived',member=team?.members.find(m=>m.id===selectedId)??team?.members[0];
  if(query.isLoading)return <Loading/>;
  if(query.error)return <ErrorLine error={query.error.message}/>;
  if(!team)return <section className="wy-project-bots">{project.archivedAt===null?<TeamCreator project={project} onCreated={()=>setTab('members')}/>:<Empty title="项目未创建团队"/>}
    {!!query.data?.length&&<Button variant="outline" onClick={()=>setArchiveHistory(true)}>查看归档团队</Button>}</section>;
  return <section className="wy-project-bots" data-testid="project-bots"><div className="wy-bot-detail-head"><div className="wy-bot-team-icon"><Users size={24}/></div><div><h2>{team.name}</h2><p>项目团队 · R{team.configRevision} · {team.members.length} 位成员</p></div><Status value={team.state}/>
    <Button variant="outline" onClick={()=>navigation.openBotGroup(team.projectId,team.id)}><ArrowRight size={15}/>打开团队群</Button></div>
    <NavTabs label="团队管理" items={tabs} current={tab} select={setTab}/>
    {tab==='members'&&<>
      <div className="wy-bot-inline"><h3>团队成员</h3>{!readOnly&&<Button size="sm" variant="outline" onClick={()=>setAdd(v=>!v)}><Plus size={15}/>添加成员</Button>}</div>
      {add&&!readOnly&&<div className="wy-bot-card"><Field label="选择 Bot 模板"><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="搜索名称、职责或方法"/></Field>
        <BotTemplateFilters configs={(templates.data??[]).map(t=>t.revision.config)} filter={filter} change={setFilter}/><div className="wy-bot-picker">{templates.data?.filter(t=>t.state==='active'&&matchesBotFilter(t.revision.config,filter)&&botSearchText(t.revision.config,registry.data?.items).includes(search.toLowerCase())).map(t=><div className="wy-bot-select-row" key={t.id}><BotAvatar config={t.revision.config} small/><span>{t.revision.config.name}</span><Button disabled={action.busy} size="sm" variant="outline" onClick={()=>void action.run(()=>rpc.botTeams.addMember({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,templateId:t.id,templateRevisionId:t.revision.id}),()=>setAdd(false))}>加入</Button></div>)}</div><ErrorLine error={action.error}/></div>}
      <div className="wy-bot-member-grid">{team.members.map(m=><RowLink key={m.id} label={memberDisplayLabel(m)} active={member?.id===m.id} onClick={()=>setSelectedId(m.id)}><BotAvatar config={m.revision.config}/><span><strong>{m.revision.config.name}{m.id===team.leadInstanceId?' · 负责人':''}</strong><small title={m.id}>实例 {m.id} · V{m.revision.number} · {botModelLabel(m.revision.config.model)}</small></span><Status value={m.state}/></RowLink>)}</div>
      {member&&<MemberDetail key={member.id} team={team} member={member} readOnly={readOnly}/>}
      {!readOnly&&<Button variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botTeams.setTeamArchived({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,archived:true}))}>归档团队（保留历史）</Button>}
      {team.state==='archived'&&project.archivedAt===null&&<Button variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botTeams.setTeamArchived({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,archived:false}))}>恢复团队</Button>}
    </>}
    {tab==='rules'&&<TeamRulesEditor key={team.ruleRevision.id} team={team} readOnly={readOnly}/>}
    {tab==='memory'&&<BotMemoryPanel scope={{projectId:team.projectId,teamId:team.id,owner:{kind:'team'}}} readOnly={readOnly}/>}
    <ErrorLine error={action.error}/>
  </section>;
}
