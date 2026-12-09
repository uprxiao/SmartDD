import {useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Input} from '@renderer/lib/ui/input';
import {Button} from '@renderer/lib/ui/button';
import {rpc} from '@renderer/lib/ipc';
import {modelCatalogQuery} from '@renderer/features/agent-tasks/model-catalog-query';
import {agentProtocol,codeAgentKindSchema,type CodeAgentTool,type ProviderView,type RunConfigView} from '@shared/ai-agents';
import {providerModelOptions,type AgentModelOption,type AgentModelScope} from '@shared/agent-model-choice';
import type {BotConfigInput} from '@shared/bot-config';
import {Field,Notice} from './common';

type Target=Extract<BotConfigInput['model'],{kind:'profile'}>;
type Offering={model:AgentModelOption;confirmed:boolean;detail:string};
const scope:AgentModelScope={kind:'standalone'};

function configuredOfferings(profile:RunConfigView,provider:ProviderView|undefined):Offering[]{
  const kind=codeAgentKindSchema.safeParse(profile.kind);
  const metadata=new Map(providerModelOptions(provider,profile).map(m=>[m.id,m]));
  return [...new Set(profile.models)].map(id=>{
    const row=provider?.models.find(m=>m.id===id);
    const detail=!provider||!row?'配置项当前缺失':row.offline?'已下线':
      !kind.success||!provider.endpoints[agentProtocol[kind.data]]?'所需协议未配置':
        !provider.hasKey?'供应商连接待配置':row.availability[kind.data]==='unavailable'?'实际检测不可用':
          row.availability[kind.data]!=='available'?'模型可用性待核':'已配置且已测试';
    return {model:metadata.get(id)??{id,name:row?.name??id,efforts:[]},confirmed:detail==='已配置且已测试',detail};
  });
}

function nativeOfferings(models:readonly AgentModelOption[],confirmed:boolean):Offering[]{
  const ids=new Map<string,AgentModelOption[]>();
  for(const model of models){
    // "default" is a native default alias, not an explicit Bot offering.
    if(model.id==='default')continue;
    const rows=ids.get(model.id)??[];
    rows.push(model);ids.set(model.id,rows);
  }
  return [...ids.values()].map(rows=>({
    model:rows[0],confirmed:confirmed&&rows.length===1,
    detail:rows.length!==1?'相同 offering ID 存在歧义，待核':confirmed?'当前目录已确认':'旧目录，仅供核对',
  }));
}

/** Bot bindings are frozen targets, not ordinary M14 conversation defaults.
 * Reuse its account directory read, but never auto-pick an offering or effort. */
export function BotModelTargetFields({target,profile,provider,tool,readOnly,update}:{
  target:Target;profile:RunConfigView|undefined;provider:ProviderView|undefined;tool:CodeAgentTool|undefined;
  readOnly:boolean;update:(value:Target)=>void;
}){
  const [search,setSearch]=useState(''),client=useQueryClient();
  const available=!!profile?.available&&!profile.loggedOut&&(!tool||tool.installed&&
    (profile.source!=='login'||tool.login!=='none'));
  const nativeLogin=profile?.source==='login'&&(profile.kind==='codex'||profile.kind==='claude');
  const nativeProvider=profile?.source==='provider'&&profile.kind==='antigravity';
  const native=nativeLogin||nativeProvider;
  const enabled=!readOnly&&available&&native&&(!nativeProvider||!!provider?.hasKey);
  // Re-rendering an edited or replaced Profile with the same id must not show
  // its predecessor's catalogue as the current one. The shared prefix also
  // retains the ordinary AgentToolEvents reset on account re-detection.
  const identity=JSON.stringify([profile?.id,profile?.toolId,profile?.kind,profile?.source,profile?.providerId,
    profile?.available,profile?.loggedOut,profile?.models,profile?.defaultModel,provider?.identityRevision,
    tool?.id,tool?.login,tool?.version,tool?.executable,tool?.customPath]);
  const options=modelCatalogQuery(scope,profile?.id??'',identity);
  const query=useQuery({...options,enabled});
  const confirmed=enabled&&query.data?.status==='ready'&&!query.isFetching&&!query.isError;
  const status=query.isError?'unavailable':query.isFetching&&query.data?.status==='ready'?'refreshing':query.data?.status??'loading';
  const rows=readOnly||!available?[]:native
    ? nativeOfferings(enabled?query.data?.models??[]:[],confirmed)
    : profile?.source==='provider'?configuredOfferings(profile,provider):[];
  const exact=rows.find(o=>o.model.id===target.model);
  const visible=rows.filter(({model:m})=>[m.id,m.name,m.resolvedId??''].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const retry=()=>{
    if(!enabled||!profile)return;
    void client.fetchQuery({...options,queryFn:()=>rpc.agentTasks.modelCatalog(scope,profile.id,'retry')}).catch(()=>{});
  };
  let directoryNotice:string;
  if(readOnly)directoryNotice='历史目标只读，不重新查询或改写当前模型目录。';
  else if(!available)directoryNotice=profile?'当前 Profile 不可用或已退出登录；保留原模型与档位。':'当前 Profile 缺失或未选择；保留原模型与档位。';
  else if(native){
    if(!enabled)directoryNotice='当前供应商连接待配置；目录尚未确认，保留原目标。';
    else if(confirmed)directoryNotice=(nativeLogin?'当前订阅模型目录已确认':'当前原生模型目录已确认')+' · '+rows.length+' 项，仅是目录，不代表原生执行资格。';
    else directoryNotice='目录尚未确认'+(status==='loading'?'（正在读取）':status==='refreshing'?'（正在刷新）':'（当前不可用）')+'；旧目录仅供核对，不能作为当前可用 offering。';
  }else directoryNotice='来自当前 Profile 的已配置模型及供应商检测结果；配置不等于原生执行资格。';
  let targetIssue:string|undefined;
  if(!readOnly&&available&&target.model){
    if(confirmed&&!exact)targetIssue='当前目标模型未在已确认目录中：'+target.model+'；保留原值，不自动更换。';
    else if(!native&&!exact)targetIssue='当前目标模型未登记在所选 Profile 中：'+target.model+'；保留原值。';
    else if(exact&&!exact.confirmed&&(!native||confirmed))targetIssue='当前目标模型 '+target.model+' '+exact.detail+'；保留原值。';
  }
  const missingEffort=!!exact?.confirmed&&!!target.effort&&!exact.model.efforts.includes(target.effort);
  return <>
    <Field label="目标模型"><Input aria-label="目标模型" value={target.model} onChange={e=>update({...target,model:e.target.value})}
      placeholder="明确选择或输入目标 ID（未核目标仅保存）"/></Field>
    <div data-testid="bot-model-catalog" className="wy-bot-model-directory">
      <p role="status" className="wy-bot-muted">{directoryNotice}</p>
      {!readOnly&&available&&<>
        {native&&enabled&&(status==='unavailable'||query.isError)&&<Button size="sm" type="button" variant="outline" onClick={retry}>重新读取模型目录</Button>}
        <Field label="搜索模型目录"><Input aria-label="搜索模型目录" value={search} onChange={e=>setSearch(e.target.value)} placeholder="按模型名称或准确 ID 搜索"/></Field>
        <div className="wy-bot-model-offerings" role="group" aria-label="当前模型目录">
          {visible.map(({model,confirmed:usable,detail})=><button type="button" key={model.id} aria-label={'选择模型 '+model.id}
            aria-pressed={target.model===model.id} disabled={!usable} onClick={()=>{if(usable)update({...target,model:model.id});}}>
            <span>{model.name}</span><small>{model.id}{model.resolvedId&&model.resolvedId!==model.id?' · '+model.resolvedId:''} · {detail}</small>
          </button>)}
          {!visible.length&&<small className="wy-bot-muted">{rows.length?'没有匹配的模型':'没有已读目录项'}</small>}
        </div>
      </>}
    </div>
    {targetIssue&&<Notice>{targetIssue}</Notice>}
    <Field label="目标推理档位"><Input aria-label="目标推理档位" value={target.effort??''} placeholder="执行器默认（留空）"
      onChange={e=>update({...target,effort:e.target.value||null})}/></Field>
    {!readOnly&&available&&exact?.confirmed&&<div className="wy-bot-model-efforts" role="group" aria-label="当前模型公布的推理档位">
      {[...new Set(exact.model.efforts)].map(e=><Button type="button" key={e} size="sm" variant="outline" aria-label={'选择档位 '+e}
        aria-pressed={target.effort===e} onClick={()=>update({...target,effort:e})}>{e}</Button>)}
      <Button type="button" size="sm" variant="outline" aria-pressed={target.effort===null} onClick={()=>update({...target,effort:null})}>执行器默认（不指定档位）</Button>
    </div>}
    {missingEffort&&<Notice>{'目标档位 '+target.effort+' 未在已确认目录中；保留原值，请明确选择或在预检核实。'}</Notice>}
  </>;
}
