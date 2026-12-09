import type {IpcMainInvokeEvent} from 'electron';
import type {z} from 'zod';
import {createScopedRPCController} from '@shared/ipc/rpc';
import type {botTeamScopeSchema} from '@shared/bot-config';
import type {botMemoryListSchema,botMemoryLookupSchema,botMemoryCreateSchema,botMemoryReviseSchema,botMemorySetStateSchema,botMemoryProposeSchema,botMemoryProposalDecisionSchema} from '@shared/bot-memory';
import type {BotMemoryService} from './memory-service';
export function createBotMemoryController(service:BotMemoryService,trusted:(event:IpcMainInvokeEvent)=>boolean){
  const authorize=(event:IpcMainInvokeEvent)=>{if(!trusted(event))throw new Error('仅可信主界面可审阅和编辑当前项目的 Bot 记忆');};
  return createScopedRPCController({
    list:(event,input:z.input<typeof botMemoryListSchema>)=>{authorize(event);return service.list(input);},
    history:(event,input:z.input<typeof botMemoryLookupSchema>)=>{authorize(event);return service.history(input);},
    create:(event,input:z.input<typeof botMemoryCreateSchema>)=>{authorize(event);return service.create(input);},
    revise:(event,input:z.input<typeof botMemoryReviseSchema>)=>{authorize(event);return service.revise(input);},
    setState:(event,input:z.input<typeof botMemorySetStateSchema>)=>{authorize(event);return service.setState(input);},
    propose:(event,input:z.input<typeof botMemoryProposeSchema>)=>{authorize(event);return service.propose(input);},
    proposals:(event,input:z.input<typeof botTeamScopeSchema>)=>{authorize(event);return service.listProposals(input);},
    decideProposal:(event,input:z.input<typeof botMemoryProposalDecisionSchema>)=>{authorize(event);return service.decide(input);},
  });
}
