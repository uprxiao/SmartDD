import type {IpcMainInvokeEvent} from 'electron';
import {createScopedRPCController} from '@shared/ipc/rpc';
import type {z} from 'zod';
import type {botDraftRequestSchema} from '@shared/bot-draft';
import type {BotDraftService} from './draft-service';
export function createBotDraftController(drafts:BotDraftService,trusted:(event:IpcMainInvokeEvent)=>boolean){
  const authorize=(e:IpcMainInvokeEvent)=>{if(!trusted(e))throw new Error('只有可信主界面可以生成或取消配置草稿');};
  return createScopedRPCController({
    generate:(e,input:z.input<typeof botDraftRequestSchema>)=>{authorize(e);return drafts.generate(e.sender.id,input);},
    cancel:(e,id:string)=>{authorize(e);return drafts.cancel(e.sender.id,id);},
  });
}
