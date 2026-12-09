import type { IpcMainInvokeEvent } from 'electron';
import { createScopedRPCController } from '@shared/ipc/rpc';
import type { BotTemplateArchiveInput,BotTemplateCopyInput,BotTemplateCreateInput,BotTemplateUpdateInput } from '@shared/bot-config';
import type { BotDraftService } from './draft-service';
import type { BotConfigurationService } from './configuration-service';

/** Global configuration is a user operation, never an Agent tool.
 * Electron supplies the sender; the renderer cannot provide its authority. */
export function createBotConfigurationController(service:BotConfigurationService, trustedRenderer:(event:IpcMainInvokeEvent)=>boolean,drafts?:BotDraftService){
  const authorize=(event:IpcMainInvokeEvent)=>{
    if(!trustedRenderer(event))throw new Error('仅可信主界面可以读取或编辑 Bot 配置');
  };
  return createScopedRPCController({
    workTypes:(event)=>{authorize(event);return service.listWorkTypes();},
    createWorkType:(event,input:{name:string})=>{authorize(event);return service.createWorkType(input);},
    templates:(event,input?:{includeArchived?:boolean})=>{authorize(event);return service.listTemplates(input);},
    template:(event,input:{templateId:string})=>{authorize(event);return service.getTemplate(input);},
    templateRevision:(event,input:{templateId:string;revisionId:string})=>{authorize(event);return service.getTemplateRevision(input);},
    templateHistory:(event,input:{templateId:string})=>{authorize(event);return service.listTemplateHistory(input);},
    createTemplate:(event,input:BotTemplateCreateInput)=>{authorize(event);return service.createTemplate(input,input.draftReceiptId?drafts?.source(event.sender.id,input.draftReceiptId):undefined);},
    copyTemplate:(event,input:BotTemplateCopyInput)=>{authorize(event);return service.copyTemplate(input,input.draftReceiptId?drafts?.source(event.sender.id,input.draftReceiptId):undefined);},
    updateTemplate:(event,input:BotTemplateUpdateInput)=>{authorize(event);return service.updateTemplate(input);},
    setTemplateArchived:(event,input:BotTemplateArchiveInput)=>{authorize(event);return service.setArchived(input);},
  });
}
