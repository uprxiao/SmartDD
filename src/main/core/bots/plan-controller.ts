import type { IpcMainInvokeEvent } from 'electron';
import { createScopedRPCController } from '@shared/ipc/rpc';
import type { BotPlanService } from './plan-service';

type Scope={projectId:string;teamId:string;workId:string};
export function createBotPlanController(service:BotPlanService,trustedRenderer:(event:IpcMainInvokeEvent)=>boolean){
  const authorize=(event:IpcMainInvokeEvent)=>{if(!trustedRenderer(event))throw new Error('仅可信主界面可以查看团队工作计划历史');};
  return createScopedRPCController({
    history:(event,input:Scope)=>{authorize(event);return service.listPlans(input);},
    get:(event,input:Scope&{revisionId:string})=>{authorize(event);return service.getPlan(input);},
    current:(event,input:Scope)=>{authorize(event);return service.getCurrentPlan(input);},
    nodes:(event,input:Scope&{workRunId:string})=>{authorize(event);return service.listCurrentNodes(input);},
    // No UI write/approve-plan or gate bypass. Only real bound leader native
    // tools may submit a candidate; host seals from actual intake.
  });
}
