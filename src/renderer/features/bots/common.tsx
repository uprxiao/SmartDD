import type { ReactNode } from 'react';
import {AlertCircle,Check,ChevronRight,FileText,LoaderCircle,Users} from 'lucide-react';
import {Button} from '@renderer/lib/ui/button';
import type {BotConfigInput,BotReferenceIssue} from '@shared/bot-config';
import type {ProjectTeam} from './api';

export function BotAvatar({config,small=false}:{config:Pick<BotConfigInput,'name'|'avatar'>;small?:boolean}){
  return <span aria-hidden="true" className={small?'wy-bot-avatar small':'wy-bot-avatar'} style={config.avatar.kind==='initials'?{background:config.avatar.color}:undefined}>
    {config.avatar.kind==='image'?<img src={'data:'+config.avatar.mime+';base64,'+config.avatar.base64} alt=""/>:config.name.trim().slice(0,1)||'B'}
  </span>;
}
export function Notice({children,error=false}:{children:ReactNode;error?:boolean}){
  return <div className={'wy-bot-notice'+(error?' error':'')} role={error?'alert':undefined}><AlertCircle size={15}/><span>{children}</span></div>;
}
export function Empty({title,children,icon='users'}:{title:string;children?:ReactNode;icon?:'users'|'file'}){
  const Icon=icon==='file'?FileText:Users;return <div className="wy-bot-empty"><Icon size={26}/><strong>{title}</strong>{children}</div>;
}
export function Loading(){return <p className="wy-bot-loading"><LoaderCircle size={15} className="animate-spin"/>正在读取实际数据…</p>;}
export function Field({label,hint,children}:{label:string;hint?:string;children:ReactNode}){
  return <label className="wy-bot-field"><span>{label}</span>{children}{hint&&<small>{hint}</small>}</label>;
}
export function NavTabs<T extends string>({items,current,select,label}:{items:readonly {id:T;label:string}[];current:T;select:(v:T)=>void;label:string}){
  return <nav className="wy-bot-tabs" role="tablist" aria-label={label}>{items.map(item=><button type="button" key={item.id} role="tab" aria-selected={current===item.id} onClick={()=>select(item.id)}>{item.label}</button>)}</nav>;
}
export const botModelLabel=(model:BotConfigInput['model'])=>model.model+(model.effort?' · '+model.effort:'')+(model.kind==='recommendation'?'（推荐，未绑定）':'（目标，待实证）');
export const issueLabel=(issue:BotReferenceIssue)=>{
  switch(issue.kind){
    case 'model-unbound':return '未绑定本机模型：'+issue.model;
    case 'profile-missing':return '本机 Profile 已缺失：'+issue.profileId;
    case 'model-unverified':return '实际模型/档位待核：'+issue.model;
    case 'skill-unbound':return '推荐方法未绑定包：'+issue.methodKey;
    case 'skill-unavailable':return '方法已不可用：'+issue.capabilityId;
    case 'skill-version-unverified':return '完整方法版本/实际加载待核：'+issue.capabilityId;
  }
};
export function ReferenceIssues({issues}:{issues:BotReferenceIssue[]}){
  if(!issues.length)return null;
  return <details className="wy-bot-issues"><summary><AlertCircle size={14}/> 当前有 {issues.length} 项实际配置/能力待核</summary><ul>{issues.map((issue,i)=><li key={i}>{issueLabel(issue)}</li>)}</ul></details>;
}
export function Status({value,label}:{value:string;label?:string}){
  const names:Record<string,string>={recorded:'已记录',canceled:'已取消',interrupted:'已中断',verified:'已核', 'needs-confirmation':'需确认', claimed:'实际占用',queued:'等待资源',released:'已释放',active:'启用',disabled:'停用',archived:'归档',draft:'需求草稿',confirmed:'需求已确认',accepted:'已受理',cancelled:'已取消',
    'awaiting-continue':'等待继续',running:'运行中',waiting:'等待',paused:'已暂停',blocked:'受阻','needs-user':'需要你',unknown:'待核原回执',delivered:'已交付',failed:'失败',
    pending:'待前置',prepared:'已准备',dispatching:'待原受理',dispatched:'已实际受理','in-flight':'执行中',complete:'完成',completed:'原执行完成',received:'已接收原结果',consumed:'已核实际消费',validated:'候选已核验',rejected:'拒绝',sealed:'已封存',superseded:'历史版本',
    PASS:'通过',FAIL:'不通过',BLOCKED:'受阻',WAITING:'等待',NOT_EXECUTED:'未执行',NOT_REQUIRED:'不适用',STALE:'旧版待复核',DEFERRED:'延至集成（非通过）',stopped:'停止使用',published:'已共享'};
  return <span className="wy-bot-status" data-state={value}>{label??names[value]??value}</span>;
}
export const memberDisplayLabel=(m:ProjectTeam['members'][number])=>m.revision.config.name+' · '+m.id;
export function MemberName({team,id}:{team:ProjectTeam;id:string|null|undefined}){
  const m=team.members.find(m=>m.id===id);return m?<span className="wy-bot-member-name" title={m.id}><BotAvatar config={m.revision.config} small/>{team.members.filter(v=>v.revision.config.name===m.revision.config.name).length>1?memberDisplayLabel(m):m.revision.config.name}</span>:<span className="wy-bot-muted">未绑定</span>;
}
export function RowLink({children,onClick,active=false,label}:{children:ReactNode;onClick:()=>void;active?:boolean;label?:string}){
  return <button type="button" className="wy-bot-row-link" aria-label={label} data-active={active||undefined} onClick={onClick}>{children}<ChevronRight size={15}/></button>;
}
export function ErrorLine({error}:{error:string|null|undefined}){return error?<Notice error>{error}</Notice>:null;}
export function SaveButton({busy,onClick,disabled=false,label='保存'}:{busy:boolean;onClick:()=>void;disabled?:boolean;label?:string}){
  return <Button type="button" disabled={busy||disabled} onClick={onClick}>{busy?<LoaderCircle size={15} className="animate-spin"/>:<Check size={15}/>} {label}</Button>;
}
export const newId=()=>crypto.randomUUID();
export async function fileBase64(file:File){const bytes=new Uint8Array(await file.arrayBuffer());let result='';for(let i=0;i<bytes.length;i+=0x8000)result+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(result);}
