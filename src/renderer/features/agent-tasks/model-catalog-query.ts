import {queryOptions} from '@tanstack/react-query';
import type {AgentModelCatalog,AgentModelScope} from '@shared/agent-model-choice';
import {rpc} from '@renderer/lib/ipc';

/** Common account-scoped directory read; it never creates a task or sends a turn. */
export function modelCatalogQuery(scope:AgentModelScope|undefined,profileId:string,binding?:string){
  const queryKey=binding===undefined?['agent-model-catalog',scope,profileId] as const
    :['agent-model-catalog',scope,profileId,'bot-target',binding] as const;
  return queryOptions({
    queryKey,
    queryFn:():Promise<AgentModelCatalog>=>scope?rpc.agentTasks.modelCatalog(scope,profileId):Promise.resolve({status:'ready',models:[]}),
    staleTime:0,retry:false,refetchIntervalInBackground:true,
    refetchInterval:query=>{
      const state=query.state.data?.status;
      return state==='loading'||state==='refreshing'?180:false;
    },
  });
}
