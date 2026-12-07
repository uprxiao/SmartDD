import type { ProviderModel } from './ai-agents';

export const DEFAULT_CONTEXT_WINDOW = 128000;
type ContextModel = Pick<ProviderModel, 'contextWindow' | 'contextWindowSource' | 'contextWindowOverride'>;

export const isContextWindow = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

export function knownContextWindow(model: ContextModel): number | null {
  return model.contextWindowOverride ?? model.contextWindow ?? null;
}

export function effectiveContextWindow(model: ContextModel): number {
  return knownContextWindow(model) ?? DEFAULT_CONTEXT_WINDOW;
}

export function contextWindowSourceLabel(model: ContextModel): string {
  if (model.contextWindowOverride != null) {
    return model.contextWindowSource === 'legacy' && model.contextWindow == null ? '旧本地配置' : '手动配置';
  }
  if (model.contextWindow == null) return '默认值（模型容量未知）';
  if (model.contextWindowSource === 'input-limit') return '供应商输入上限（保守参考）';
  if (model.contextWindowSource === 'preset') return '已核实的内置配置';
  if (model.contextWindowSource === 'catalog') return '供应商目录';
  return '已有自动配置';
}

/** Old custom/manual model values could have been set in the original advanced form.
 * Preserve them as local configuration instead of silently erasing them on refresh.
 * Explicit null is a reset, never a legacy candidate. Presets keep their old known value.
 */
export function normalizeLegacyModelContext(model: ProviderModel, preset: string | null): ProviderModel {
  if (model.contextWindowSource !== undefined || model.contextWindowOverride !== undefined || model.contextWindow == null) return model;
  if (!preset || model.catalogSource === 'manual') {
    return { ...model, contextWindow: null, contextWindowSource: 'legacy', contextWindowOverride: model.contextWindow };
  }
  return { ...model, contextWindowSource: 'legacy' };
}

/** Directory capacity is explicitly total, or conservatively bounded by a declared
 * input limit on that protocol. Output limits must never be treated as context. */
export function directoryContextWindow(row: Record<string, unknown>, protocol: string):
  Pick<ProviderModel, 'contextWindow' | 'contextWindowSource'> {
  const totals = [row.context_window, row.context_length].filter(isContextWindow);
  if (totals.length) return { contextWindow: Math.min(...totals), contextWindowSource: 'catalog' };
  const input = protocol === 'anthropic' ? row.max_input_tokens : protocol === 'gemini' ? row.inputTokenLimit : undefined;
  if (isContextWindow(input)) return { contextWindow: input, contextWindowSource: 'input-limit' };
  return { contextWindow: null };
}

export function formatContextWindow(tokens: number): string {
  if (tokens === 1048576) return '1M';
  if (tokens >= 1000000) return `${Number((tokens / 1000000).toFixed(2))}M`;
  if (tokens >= 1000) return `${Number((tokens / 1000).toFixed(2))}K`;
  return `${tokens}T`;
}

/** Use an exact initial value, not a rounded display abbreviation. */
export function contextWindowInput(tokens: number): string {
  if (tokens % 1000000 === 0) return `${tokens / 1000000}M`;
  if (tokens % 1000 === 0) return `${tokens / 1000}K`;
  return `${tokens}T`;
}

export function parseContextWindowInput(input: string): number | null {
  const value = input.trim();
  if (value.length > 64) return null;
  const match = /^(\d+)(?:\.(\d+))?\s*([kmt])?$/i.exec(value);
  if (!match) return null;
  const fraction = match[2] ?? '';
  const multiplier = { K: 1000n, M: 1000000n, T: 1n }[(match[3]?.toUpperCase() ?? 'K') as 'K' | 'M' | 'T'];
  const scale = 10n ** BigInt(fraction.length);
  const numerator = BigInt(match[1] + fraction) * multiplier;
  if (numerator % scale !== 0n) return null;
  const tokens = numerator / scale;
  return tokens > 0n && tokens <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(tokens) : null;
}
