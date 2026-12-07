import type { BridgeTool } from '@shared/application-bridge';
import type { RunContext } from './run-registry';
// The private broker and the published task tool catalogue share this exact allowlist.
// New host tools must be registered here; the immutable M13 bridge protocol remains unchanged.
export const AGENT_HOST_OPERATIONS = ['wy_targets','wy_delegate','wy_observe','wy_send','wy_cancel','wy_request_write','wy_history','wy_check_merge'] as const;
export type AgentHostOperation = typeof AGENT_HOST_OPERATIONS[number];
export interface AgentHostTools {
  list(context: RunContext): BridgeTool[];
  call(context: RunContext, name: string, args: Record<string, unknown>, signal: AbortSignal): Promise<unknown>;
}
