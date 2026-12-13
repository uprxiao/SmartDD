import type { BotPreparationService } from './preparation-service';
import type { IpcMainInvokeEvent } from 'electron';
import type { z } from 'zod';
import { createScopedRPCController } from '@shared/ipc/rpc';
import type {
  botCreateWorkSchema,botReviseRequirementSchema,botConfirmRequirementSchema,botCancelWorkSchema,
  botWorkOriginScopeSchema,botWorkListSchema,botRequirementRevisionLookupSchema,botPrepareWorkSchema,botLaunchLookupSchema,botLaunchSettleSchema,
  botProposeAcceptedChangeSchema,botDecideAcceptedChangeSchema,
} from '@shared/bot-work';
import type { BotWorkService } from './work-service';
import type { BotLaunchService } from './launch-service';

export function createBotWorkController(works:BotWorkService,launches:BotLaunchService,trustedRenderer:(event:IpcMainInvokeEvent)=>boolean,preparation?:BotPreparationService){
  const authorize=(event:IpcMainInvokeEvent)=>{if(!trustedRenderer(event))throw new Error('仅可信主界面可以访问原工作、确认与启动收据');};
  return createScopedRPCController({
    preparationMaterials:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{
      authorize(event);
      if(!preparation)throw new Error('实际准备服务不可用');
      return preparation.materialViews(input);
    },
    planningStatus:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{authorize(event);if(!preparation)throw new Error('实际准备服务不可用');return preparation.status(input);},
    startPlanning:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{authorize(event);if(!preparation)throw new Error('实际准备服务不可用');return preparation.startByUser(input);},
    frozenMembers:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{authorize(event);return launches.frozenMembers(input);},
    list:(event,input:z.input<typeof botWorkListSchema>)=>{authorize(event);return works.listWorks(input);},
    get:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{authorize(event);return works.getWork(input);},
    createDraft:(event,input:z.input<typeof botCreateWorkSchema>)=>{authorize(event);return works.createDraft(input);},
    reviseRequirement:(event,input:z.input<typeof botReviseRequirementSchema>)=>{authorize(event);return works.reviseRequirement(input);},
    pendingRequirementChange:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{authorize(event);return works.pendingAcceptedRequirementChange(input);},
    proposeRequirementChange:(event,input:z.input<typeof botProposeAcceptedChangeSchema>)=>{authorize(event);return works.proposeAcceptedRequirementChange(input);},
    decideRequirementChange:(event,input:z.input<typeof botDecideAcceptedChangeSchema>)=>{authorize(event);return works.decideAcceptedRequirementChange(input);},
    confirmRequirement:(event,input:z.input<typeof botConfirmRequirementSchema>)=>{authorize(event);return works.confirmRequirement(input);},
    cancelDraft:(event,input:z.input<typeof botCancelWorkSchema>)=>{authorize(event);return works.cancelDraft(input);},
    requirementHistory:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{authorize(event);return works.listRequirements(input);},
    requirementRevision:(event,input:z.input<typeof botRequirementRevisionLookupSchema>)=>{authorize(event);return works.getRequirement(input);},
    prepare:(event,input:z.input<typeof botPrepareWorkSchema>)=>{authorize(event);return launches.prepareWork(input);},
    launchReceipt:(event,input:z.input<typeof botLaunchLookupSchema>)=>{authorize(event);return launches.getLaunchReceipt(input);},
    launchHistory:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{authorize(event);return launches.listLaunchPreparations(input);},
    withdraw:(event,input:z.input<typeof botLaunchSettleSchema>)=>{authorize(event);return launches.withdrawPreparation(input);},
    accept:(event,input:z.input<typeof botLaunchSettleSchema>)=>{authorize(event);return launches.acceptWork(input);},
  });
}
