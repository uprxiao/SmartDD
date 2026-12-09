import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Button} from '@renderer/lib/ui/button';
import {Input} from '@renderer/lib/ui/input';
import {Textarea} from '@renderer/lib/ui/textarea';
import {rpc} from '@renderer/lib/ipc';
import {useAgents} from '@renderer/lib/hooks/useAgents';
import {botConfigInputSchema,type BotConfigInput,type BotReviewBinding} from '@shared/bot-config';
import type {ProjectTeam} from './api';
import {useBotAction,useBotTypes} from './api';
import {AiDraftPanel} from './ai-draft';
import {NativeProfileProbe} from './native-profile-probe';
import {BotModelTargetFields} from './model-target-fields';
import {BotAvatar,ErrorLine,Field,NavTabs,Notice,SaveButton,botModelLabel,fileBase64,memberDisplayLabel} from './common';
const tabs=[{id:'basic',label:'基本信息'},{id:'identity',label:'身份与职责'},{id:'sop',label:'工作规范'},{id:'model',label:'模型与 Skills'}] as const;
type Tab=typeof tabs[number]['id'];
export function emptyBotConfig():BotConfigInput{
  return {name:'',description:'',avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:[],soul:'',scope:'',sop:'',model:{kind:'profile',profileId:'',model:'',effort:null},skills:[]};
}
export function BotConfigEditor({initial,onSave,onCancel,readOnly=false,busy=false,saveLabel='保存版本',team,instanceId,initialReview,allowAi=false}:{
  initial:BotConfigInput;onSave?:(config:BotConfigInput,review:BotReviewBinding,draftReceiptId?:string)=>void;onCancel?:()=>void;allowAi?:boolean;readOnly?:boolean;busy?:boolean;saveLabel?:string;team?:ProjectTeam;instanceId?:string;initialReview?:BotReviewBinding;
}){
  const [draft,setDraft]=useState<BotConfigInput>(structuredClone(initial)),[review,setReview]=useState<BotReviewBinding>(initialReview??{kind:'none'}),[tab,setTab]=useState<Tab>('basic');
  const [roleText,setRoleText]=useState(initial.roleKeys.join(', ')),[ai,setAi]=useState(false),[draftReceiptId,setDraftReceiptId]=useState<string|undefined>();
  const [typeSearch,setTypeSearch]=useState(''),[skillSearch,setSkillSearch]=useState(''),[newType,setNewType]=useState(''),[formError,setFormError]=useState<string|null>(null),
    types=useBotTypes(),agents=useAgents(),registry=useQuery({queryKey:['bots','managed-skills'],queryFn:()=>rpc.capabilities.managedList(),retry:false}),action=useBotAction();
  const update=<K extends keyof BotConfigInput>(key:K,value:BotConfigInput[K])=>setDraft(v=>({...v,[key]:value}));
  const save=()=>{
    const parsed=botConfigInputSchema.safeParse({...draft,roleKeys:roleText.split(/[,，]/).map(x=>x.trim()).filter(Boolean)});
    if(!parsed.success){setFormError(parsed.error.issues[0]?.message??'请完成配置');return;}
    setFormError(null);onSave?.(parsed.data,review,draftReceiptId);
  };
  const model=draft.model,profiles=(agents.data?.configs??[]).filter(p=>p.source!=='legacy'),currentProfile=model.kind==='profile'?profiles.find(p=>p.id===model.profileId):undefined;
  const currentProvider=agents.data?.providers?.find(p=>p.id===currentProfile?.providerId),currentTool=agents.data?.tools?.find(t=>t.id===currentProfile?.toolId);
  const skillKey=(r:BotConfigInput['skills'][number])=>r.kind==='catalog'?r.capabilityId:r.methodKey;
  const skills=(registry.data?.items??[]).filter(s=>s.kind==='skill'&&s.managed&&s.enabled&&s.present&&s.status==='managed');
  return <div className="wy-bot-editor">
    {allowAi&&!readOnly&&<>{!ai&&<Button type="button" size="sm" variant="outline" onClick={()=>setAi(true)}>AI 辅助草稿</Button>}
      {ai&&<AiDraftPanel kind="bot" close={()=>setAi(false)} apply={result=>{
        if(result.kind!=='bot')return;setDraft(v=>({...v,...result.candidate}));setRoleText(result.candidate.roleKeys.join(', '));setDraftReceiptId(result.source.requestId);setAi(false);
      }}/>}</>}
    <NavTabs items={tabs} current={tab} select={setTab} label="Bot 配置"/>
    <fieldset disabled={readOnly||busy} className="wy-bot-fields">
      {tab==='basic'&&<>
        <div className="wy-bot-editor-avatar"><BotAvatar config={draft}/><div><Field label="头像颜色"><input aria-label="头像颜色" type="color" value={draft.avatar.kind==='initials'?draft.avatar.color:'#167d68'} onChange={e=>update('avatar',{kind:'initials',color:e.target.value})}/></Field>
          <Field label="上传图片（PNG/JPG/WebP）"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>2*1024*1024){setFormError('头像最大 2 MiB');return;}if(!['image/png','image/jpeg','image/webp'].includes(file.type)){setFormError('图片格式不支持');return;}const mime=file.type as 'image/png'|'image/jpeg'|'image/webp';void fileBase64(file).then(base64=>{update('avatar',{kind:'image',mime,base64});setFormError(null);}).catch(()=>setFormError('图片不可读'));}}/></Field></div></div>
        <Field label="名称"><Input value={draft.name} onChange={e=>update('name',e.target.value)} maxLength={120}/></Field>
        <Field label="职责简介"><Textarea rows={3} value={draft.description} onChange={e=>update('description',e.target.value)} maxLength={2000}/></Field>
        <Field label="角色标签" hint="逗号分隔，参与能力目录匹配，不产生权限"><Input value={roleText} onChange={e=>setRoleText(e.target.value)}/></Field>
        <div><h3>擅长的工作</h3><Input aria-label="搜索工作类型" placeholder="搜索工作类型" value={typeSearch} onChange={e=>setTypeSearch(e.target.value)}/>
          <div className="wy-bot-check-grid">{types.data?.filter(t=>t.name.toLowerCase().includes(typeSearch.toLowerCase())).map(t=><label key={t.id}><input type="checkbox" checked={draft.workTypeIds.includes(t.id)} onChange={e=>update('workTypeIds',e.target.checked?[...draft.workTypeIds,t.id]:draft.workTypeIds.filter(id=>id!==t.id))}/>{t.name}</label>)}</div>
          {!readOnly&&<div className="wy-bot-inline"><Input aria-label="新工作类型" placeholder="新增自定义类型" value={newType} onChange={e=>setNewType(e.target.value)}/><Button type="button" variant="outline" disabled={!newType.trim()||action.busy} onClick={()=>void action.run(()=>rpc.botConfig.createWorkType({name:newType}),value=>{update('workTypeIds',[...draft.workTypeIds,value.id]);setNewType('');})}>添加</Button></div>}
          <ErrorLine error={action.error}/></div>
      </>}
      {tab==='identity'&&<>
        <Field label="SOUL.md · 身份与专业原则"><Textarea rows={11} value={draft.soul} onChange={e=>update('soul',e.target.value)}/></Field>
        <Field label="Scope · 职责、边界与交付"><Textarea rows={11} value={draft.scope} onChange={e=>update('scope',e.target.value)}/></Field>
      </>}
      {tab==='sop'&&<>
        <Field label="SOP.md · 工作步骤与协作规范"><Textarea rows={20} value={draft.sop} onChange={e=>update('sop',e.target.value)}/></Field>
        {team&&<Field label="独立复核关系" hint="必须是本项目另一实际成员，由宿主核验。">
          <select aria-label="独立复核关系" value={review.kind==='required'?review.reviewerInstanceId:review.kind==='required-unassigned'?'unassigned':'none'} onChange={e=>setReview(e.target.value==='none'?{kind:'none'}:e.target.value==='unassigned'?review:{kind:'required',reviewerInstanceId:e.target.value as Extract<BotReviewBinding,{kind:'required'}>['reviewerInstanceId']})}>
            <option value="none">不设置成员专属复核</option>{review.kind==='required-unassigned'&&<option value="unassigned">必须绑定：{review.expectedRole}</option>}
            {review.kind==='required'&&!team.members.some(m=>m.id===review.reviewerInstanceId&&m.state==='active')&&<option value={review.reviewerInstanceId}>原复核者已不可用</option>}
            {team.members.filter(m=>m.id!==instanceId&&m.state==='active').map(m=><option value={m.id} key={m.id}>{memberDisplayLabel(m)}</option>)}
          </select></Field>}
      </>}
      {tab==='model'&&<>
        <Notice>配置只保存目标。实际模型、推理档位、完整方法包和安全权限在宿主预检确认，未证不自动回退。</Notice>
        {model.kind==='recommendation'&&<div className="wy-bot-recommendation">官方目标：{botModelLabel(model)}</div>}
        <Field label="本机 Agent / Profile"><select value={model.kind==='profile'?model.profileId:''} onChange={e=>{
          if(!e.target.value)return;const p=profiles.find(p=>p.id===e.target.value);if(!p?.available||p.loggedOut)return;
          update('model',{kind:'profile',profileId:p.id,model:model.model,effort:model.effort});
        }}><option value="">{model.kind==='recommendation'?'尚未选择本机 Profile':'选择本机 Profile'}</option>
          {model.kind==='profile'&&model.profileId&&!currentProfile&&<option value={model.profileId}>原 Profile 缺失</option>}
          {profiles.map(p=><option key={p.id} value={p.id} disabled={!p.available||p.loggedOut}>{p.name} · {p.kind}{!p.available||p.loggedOut?'（不可用）':''}</option>)}</select></Field>
        {model.kind==='profile'&&<>
          <BotModelTargetFields key={model.profileId} target={model} profile={currentProfile} provider={currentProvider} tool={currentTool}
            readOnly={readOnly} update={value=>update('model',value)}/>
          <NativeProfileProbe key={model.profileId+':'+model.model+':'+(model.effort??'')} target={model} readOnly={readOnly}/>
        </>}
        <div><h3>已选方法（{draft.skills.length}）</h3><div className="wy-bot-chip-list">{draft.skills.map(s=><span key={skillKey(s)} className="wy-bot-chip">{s.kind==='recommendation'?s.methodKey+'（待绑定）':registry.data?.items.find(i=>i.id===s.capabilityId)?.name??s.capabilityId}{!readOnly&&<button type="button" aria-label={'移除 '+skillKey(s)} onClick={()=>update('skills',draft.skills.filter(r=>skillKey(r)!==skillKey(s)))}>×</button>}</span>)}</div></div>
        <Field label="搜索已纳管方法"><Input value={skillSearch} onChange={e=>setSkillSearch(e.target.value)} placeholder="按名称、来源筛选"/></Field>
        <div className="wy-bot-check-grid">{skills.filter(s=>(s.name+' '+s.sourceLabel).toLowerCase().includes(skillSearch.toLowerCase())).map(s=><label key={s.id}><input type="checkbox" checked={draft.skills.some(r=>r.kind==='catalog'&&r.capabilityId===s.id)} onChange={e=>update('skills',e.target.checked?[...draft.skills,{kind:'catalog',capabilityId:s.id}]:draft.skills.filter(r=>r.kind!=='catalog'||r.capabilityId!==s.id))}/>{s.name}<small>{s.botMethod?'官方完整包 · ':''}{s.version??'版本待核'}{s.botMethod?.available?' · '+s.botMethod.packageDigest.slice(0,10):''}</small></label>)}</div>
        {!!registry.data?.items.some(s=>s.sourceScope==='bot-method'&&!s.present)&&<Notice>部分官方方法的完整包不可用，在全局 Skills 查看来源和摘要；不会自动改用其他同名包。</Notice>}
        {registry.error&&<Notice>方法目录暂不可用，不代表当前推荐已具备执行资格。</Notice>}
      </>}
    </fieldset>
    <ErrorLine error={formError}/>
    {!readOnly&&onSave&&<div className="wy-bot-save">{onCancel&&<Button type="button" variant="outline" disabled={busy||action.busy} onClick={onCancel}>取消</Button>}<SaveButton busy={busy} onClick={save} label={saveLabel}/></div>}
  </div>;
}
