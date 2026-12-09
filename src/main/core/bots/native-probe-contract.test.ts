import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { nativeProbeMcpSource } from './native-probe-mcp';
import { nativeProbeDeltaRule, nativeProbeVerdictRule, nativeProbeInventoryMarkdown, nativeProbeExpectedVerdict } from './native-probe-contract';

/** Exercise the actual private MCP's advertised contract, without creating a
 * probe, calling a tool, or connecting to any provider. */
function advertisedTools() {
  const child = spawnSync(process.execPath, ['-e', nativeProbeMcpSource], {
    env: { ELECTRON_RUN_AS_NODE: '1', WY_NATIVE_PROBE_PORT: '1', WY_NATIVE_PROBE_TOKEN: 'synthetic-list-only' },
    input: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) + '\n',
    encoding: 'utf8', timeout: 5_000,
  });
  expect(child.error).toBeUndefined();
  expect(child.status).toBe(0);
  const reply = JSON.parse(child.stdout);
  expect(reply.id).toBe(1);
  return reply.result.tools as Array<{
    name: string; description: string;
    inputSchema: { properties: Record<string, { description?: string }>; additionalProperties: boolean };
  }>;
}

describe('synthetic native qualification arithmetic contract', () => {
  it('tells the native model which signed delta the host will actually validate', () => {
    const tools = advertisedTools();
    expect(tools.map(tool => tool.name)).toEqual(['wy_work_context', 'wy_work_input', 'wy_work_submit_fixture']);
    const submit = tools[2];
    expect(submit.inputSchema.additionalProperties).toBe(false);
    expect(submit.inputSchema.properties.delta.description).toContain('observed count minus expected count');
    expect(submit.inputSchema.properties.delta.description).toContain('observed - expected');
    expect(submit.inputSchema.properties.verdict.description).toBe(nativeProbeVerdictRule);
    const contract = nativeProbeInventoryMarkdown('inventory-v1', 5, 'count-v1');
    expect(contract).toContain('Expected count: 5');
    expect(contract).toContain('An observed count digit is in count-v1.');
    expect(contract).toContain(submit.inputSchema.properties.delta.description);
    expect(contract).toContain(nativeProbeDeltaRule);
    expect(contract).toContain(nativeProbeVerdictRule);
    // The source digit and verdict must come from the actual required input,
    // not from the contract's instructions or a supplied answer.
    expect(contract).not.toContain('Observed count: 3');
    expect(contract).not.toContain('delta: -2');
  });

  it('keeps the host arithmetic and original distinct negative/equal/positive verdicts', () => {
    expect(nativeProbeExpectedVerdict(5, 3)).toEqual({ delta: -2, verdict: 'mismatch' });
    expect(nativeProbeExpectedVerdict(5, 3)).not.toEqual({ delta: 2, verdict: 'mismatch' });
    expect(nativeProbeExpectedVerdict(4, 4)).toEqual({ delta: 0, verdict: 'match' });
    expect(nativeProbeExpectedVerdict(7, 8)).toEqual({ delta: 1, verdict: 'mismatch' });
  });
});
