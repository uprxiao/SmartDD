import type { IpcMainInvokeEvent } from 'electron';
import type { z } from 'zod';
import { createScopedRPCController } from '@shared/ipc/rpc';
import type { botWorkOriginScopeSchema } from '@shared/bot-work';
import type { botBudgetSaveSchema } from '@shared/bot-admission';
import type { BotBudgetService } from './budget-service';
import type { BotAdmissionService } from './admission-service';
import type { BotWorkControl,botWorkDecisionSchema } from './work-control';
import type { BotWorkService } from './work-service';
import type {BotWorkspaceCleanupService} from './workspace-cleanup-service';
import type {botWorkspaceCleanupSchema} from '@shared/bot-workspace-cleanup';
import type {BotContextRuntime,manualWorkCompactionSchema} from './context-runtime';
export function createBotControlController(services:{works:BotWorkService;budget:BotBudgetService;admissions:BotAdmissionService;control:BotWorkControl;workspaceCleanup?:BotWorkspaceCleanupService;context?:Pick<BotContextRuntime,'requestManualCompaction'>},trustedRenderer:(event:IpcMainInvokeEvent)=>boolean){
  const authorize=(event:IpcMainInvokeEvent)=>{if(!trustedRenderer(event))throw new Error('仅可信主界面可以作 Work 预算及运行决定');};
  return createScopedRPCController({
    budget:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{authorize(event);return services.budget.getForUser(input);},
    saveBudget:(event,input:z.input<typeof botBudgetSaveSchema>)=>{authorize(event);return services.budget.savePolicy(input);},
    admissions:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{authorize(event);const work=services.works.getWork(input);return services.admissions.listForWork(work.id);},
    decide:(event,input:z.input<typeof botWorkDecisionSchema>)=>{authorize(event);return services.control.decide(input);},
    compactContext:(event,input:z.input<typeof manualWorkCompactionSchema>)=>{
      authorize(event);if(!services.context)throw Error('Work 原生上下文服务不可用');return services.context.requestManualCompaction(input);
    },
    workspaceRetention:(event,input:z.input<typeof botWorkOriginScopeSchema>)=>{
      authorize(event);if(!services.workspaceCleanup)throw Error('工作副本保留服务尚不可核');return services.workspaceCleanup.retention(input);
    },
    cleanupWorkspace:(event,input:z.input<typeof botWorkspaceCleanupSchema>)=>{
      authorize(event);if(!services.workspaceCleanup)throw Error('工作副本清理服务尚不可核');return services.workspaceCleanup.cleanup(input);
    },
  });
}
