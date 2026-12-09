import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Button} from '@renderer/lib/ui/button';
import {rpc} from '@renderer/lib/ipc';
import type {BotNativeProfileTarget} from '@shared/bot-native-profile';
import {botNativeProfileTargetSchema} from '@shared/bot-native-profile';
import {newId,Notice,ErrorLine} from './common';
import {useBotAction} from './api';

/** Explicit consent for actual provider calls. Loading a configuration or
 * rendering this panel never sends paid model traffic. */
export function NativeProfileProbe({target,readOnly}:{target:BotNativeProfileTarget;readOnly:boolean}){
  const valid=botNativeProfileTargetSchema.safeParse(target).success;
  const key='wy-native-profile-probe:'+target.profileId+':'+target.model+':'+(target.effort??''),[confirm,setConfirm]=useState(false),action=useBotAction();
  const [pending,setPending]=useState<string|null>(()=>{try{return localStorage.getItem(key);}catch{return null;}});
  const query=useQuery({queryKey:['bots','native-profile',target],queryFn:()=>rpc.botNativeProfile.status(target),enabled:valid,retry:false,refetchInterval:q=>q.state.data?.state==='running'?1500:false});
  const finish=()=>{setConfirm(false);try{localStorage.removeItem(key);setPending(null);}catch{/* retain the original receipt key */}void query.refetch();};
  if(!valid)return null;
  const data=query.data,canStart=!readOnly&&!pending&&!action.busy&&(data?.state==='unverified'||data?.state==='failed');
  const begin=()=>{const requestId=newId();try{localStorage.setItem(key,requestId);setPending(requestId);}catch{return;}void action.run(()=>rpc.botNativeProfile.start({target,requestId}),finish);};
  return <div className="wy-bot-card" data-testid="bot-native-profile-probe">
    <h3>原生执行资格</h3><small>{data?.detail??'正在核对实际 Profile 资格'}</small>
    {data?.proofDigest&&<small title={data.proofDigest}>原回执 {data.proofDigest.slice(0,12)}</small>}
    {pending&&!readOnly&&<Button type="button" size="sm" variant="outline" disabled={action.busy} onClick={()=>void action.run(()=>rpc.botNativeProfile.receipt({target,requestId:pending}),v=>{if(v)finish();else void query.refetch();})}>查询原验证回执</Button>}
    {canStart&&(!confirm?<Button type="button" size="sm" variant="outline" onClick={()=>setConfirm(true)}>验证原生能力</Button>:<div>
      <Notice>将使用选择的实际 Profile 进行有界合成资料、自然和手动压缩及恢复验证，产生真实供应商调用，可能计费。不读取项目资料，不授权项目写入或 Skill。</Notice>
      <div className="wy-bot-inline"><Button type="button" size="sm" variant="outline" onClick={()=>setConfirm(false)}>取消</Button><Button type="button" size="sm" onClick={begin}>确认实际调用并验证</Button></div>
    </div>)}
    <ErrorLine error={action.error||query.error?.message}/>
  </div>;
}
