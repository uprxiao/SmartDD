import type {IpcMainInvokeEvent} from 'electron';
import type {z} from 'zod';
import {createScopedRPCController} from '@shared/ipc/rpc';
import type {botGroupListSchema,botGroupLookupSchema,botGroupSendSchema} from '@shared/bot-group';
import type {BotGroupService} from './group-service';
export function createBotGroupController(groups:BotGroupService,trusted:(event:IpcMainInvokeEvent)=>boolean){
  const check=(event:IpcMainInvokeEvent)=>{if(!trusted(event))throw new Error('仅可信主界面可以访问此项目长期群');};
  return createScopedRPCController({
    list:(event,input:z.input<typeof botGroupListSchema>)=>{check(event);return groups.list(input);},
    receipt:(event,input:z.input<typeof botGroupLookupSchema>)=>{check(event);return groups.receipt(input);},
    send:(event,input:z.input<typeof botGroupSendSchema>)=>{check(event);return groups.send(input);},
  });
}
