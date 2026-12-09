import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useRef,useState} from 'react';
import {rpc} from '@renderer/lib/ipc';
import {rpcErrorMessage} from '@shared/ipc/rpc';
import type { BotConfigInput } from '@shared/bot-config';
import type { ManagedCapabilityView } from '@shared/managed-capabilities';
export const botSearchText=(config:BotConfigInput,registry:readonly ManagedCapabilityView[]=[])=>[config.name,config.description,...config.roleKeys,
  ...config.skills.map(s=>s.kind==='recommendation'?s.methodKey:registry.find(i=>i.id===s.capabilityId)?.name??s.capabilityId)].join(' ').toLowerCase();
export type BotTemplate=Awaited<ReturnType<typeof rpc.botConfig.template>>;
export type TeamTemplate=Awaited<ReturnType<typeof rpc.botTeams.template>>;
export type ProjectTeam=Awaited<ReturnType<typeof rpc.botTeams.team>>;
export type ProjectBot=ProjectTeam['members'][number];
export type BotWork=Awaited<ReturnType<typeof rpc.botWorks.get>>;
export type MemoryEntry=Awaited<ReturnType<typeof rpc.botMemory.list>>[number];
export const botsQuery=['bots'] as const;
export const useBotTemplates=()=>useQuery({queryKey:[...botsQuery,'templates'],queryFn:()=>rpc.botConfig.templates({includeArchived:true}),retry:false});
export const useTeamTemplates=()=>useQuery({queryKey:[...botsQuery,'team-templates'],queryFn:()=>rpc.botTeams.templates({includeArchived:true}),retry:false});
export const useBotMethodDirectory=()=>useQuery({queryKey:['bots','managed-skills'],queryFn:()=>rpc.capabilities.managedList(),retry:false});
export const useBotTypes=()=>useQuery({queryKey:[...botsQuery,'work-types'],queryFn:()=>rpc.botConfig.workTypes(),retry:false});
export function useProjectTeams(projectId:string|null){
  return useQuery({queryKey:[...botsQuery,'project',projectId],queryFn:()=>rpc.botTeams.list({projectId:projectId!,includeArchived:true}),enabled:!!projectId&&typeof rpc.botTeams?.list==='function',retry:false});
}
export function useTeamWorks(projectId:string,teamId:string){
  return useQuery({queryKey:[...botsQuery,'works',projectId,teamId],queryFn:()=>rpc.botWorks.list({projectId,teamId}),refetchInterval:2000,retry:false});
}
export function useBotAction(){
  const client=useQueryClient(),locked=useRef(false),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
  async function run<T>(work:()=>Promise<T>,done?:(value:T)=>void){
    if(locked.current)return;
    locked.current=true;setBusy(true);setError(null);
    try{const value=await work();done?.(value);await client.invalidateQueries({queryKey:botsQuery});return value;}
    catch(error){setError(rpcErrorMessage(error));return undefined;}
    finally{locked.current=false;setBusy(false);}
  }
  return {busy,error,run,clear:()=>setError(null)};
}
