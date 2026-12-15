import type { BridgeFailure, BridgeTool } from '@shared/application-bridge';
import { ApplicationError } from '@shared/applications';
import { ManagedContextReadRequired } from '../agent/managed-context';
import type { RunContext } from './run-registry';
// The private broker and the published task tool catalogue share this exact allowlist.
// New host tools must be registered here; the immutable M13 bridge protocol remains unchanged.
export const AGENT_HOST_OPERATIONS = [
  'wy_targets','wy_delegate','wy_observe','wy_send','wy_cancel','wy_request_write','wy_history','wy_check_merge',
  'wy_work_memory_catalog','wy_work_memory_read','wy_work_memory_propose','wy_work_memory_pending','wy_work_memory_approve',
  'wy_work_context','wy_work_input','wy_work_reuse_input','wy_work_prepare_materials','wy_work_submit_materials','wy_work_preparation_note','wy_work_prepare_confirmation','wy_work_submit_plan','wy_work_apply_plan','wy_work_prepare_attempt',
  'wy_work_prepare_reattempt','wy_work_dispatch','wy_work_dispatch_receipt','wy_work_result_list','wy_work_result_manifest',
  'wy_work_result_part','wy_work_integrate_git','wy_work_submit_artifact','wy_work_propose_handoff','wy_work_operation_receipts',
  'wy_work_verify_document','wy_work_document_receipt','wy_work_verify_software','wy_work_software_receipt','wy_work_software_report',
  'wy_work_register_evidence','wy_work_observe_code_review','wy_work_submit_review','wy_work_request_delivery',
] as const;
export type AgentHostOperation = typeof AGENT_HOST_OPERATIONS[number];
export interface AgentHostTools {
  list(context: RunContext): BridgeTool[];
  call(context: RunContext, name: string, args: Record<string, unknown>, signal: AbortSignal): Promise<unknown>;
}

export function agentHostToolFailure(error: unknown): BridgeFailure {
  const code = error instanceof ApplicationError ? error.code : 'INVALID_INPUT';
  const unknown = code === 'UPSTREAM_RESULT_UNKNOWN';
  return {
    code,
    message: error instanceof Error ? error.message.slice(0, 1000) : '宿主工具调用未完成',
    layer: unknown ? 'bridge' : 'auth',
    retryable: false,
    attemptCount: unknown ? 1 : 0,
    retryExhausted: false,
    effectState: unknown ? 'unknown' : 'not-started',
    nextAction: error instanceof ManagedContextReadRequired
      ? '停止当前读取循环。单独调用一次 wy_work_context，按新清单重新读取必需资料。若再次失效，停止并报告阻塞。'
      : unknown ? '核对原请求的状态及收据，保留原请求键' : '核对收据及子任务状态后再操作',
  };
}
