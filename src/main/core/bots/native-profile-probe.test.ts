import { describe, expect, it, vi } from 'vitest';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DriverEvent, DriverInstance } from '../agent/driver';
import { NativeProbeUnknownError, probeCodexHostOnly, waitForNativeProbeTurn } from './native-profile-probe';

it('distinguishes launch resolution failure from fixture preparation before any native turn', async () => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'willyou-probe-stage-'));
  const stages: string[] = [];
  const failure = new Error('private resolver detail');
  try {
    await expect(probeCodexHostOnly({
      root,
      model: { kind: 'profile', profileId: 'e9d5ae5d-f081-4ee0-86d2-f298708a84fd', model: 'test', effort: 'high' },
      onStage: stage => stages.push(stage),
      resolve: async () => { throw failure; },
    })).rejects.toBe(failure);
    expect(stages).toEqual(['准备独立合成资料', '核验原生执行器启动配置']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const threadId = 'native-test-thread';
const turnId = 'native-test-turn';
const timeout = 245_000;

function fixture() {
  const listeners = new Set<(event: DriverEvent) => void>();
  const on: DriverInstance['on'] = listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  const emit = (event: DriverEvent) => listeners.forEach(listener => listener(event));
  const complete = () => emit({ type: 'turn.completed', nativeTurnId: turnId, status: 'completed' });
  const issue = vi.fn(async () => ({ nativeTurnId: turnId }));
  const retry = (overrides: Record<string, unknown> = {}) => emit({
    type: 'native', name: 'error', payload: {
      threadId, turnId, willRetry: true,
      error: { codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: 429 } } },
      ...overrides,
    },
  });
  const controller = new AbortController();
  const onRetry = vi.fn();
  const wait = (codex = true) => waitForNativeProbeTurn({ on }, issue, {
    codexTurn: codex ? () => ({ threadId, turnId }) : undefined, signal: controller.signal, onRetry,
  });
  return { wait, retry, complete, issue, controller, onRetry, listeners };
}

describe('Codex native qualification retry observation', () => {
  it.each([false, true])('waits for the original turn through native HTTP backoff (stream retry event: %s)', async notified => {
    vi.useFakeTimers();
    try {
      const f = fixture();
      const result = f.wait();
      const settled = expect(result).resolves.toMatchObject({ end: { nativeTurnId: turnId, status: 'completed' } });
      await vi.advanceTimersByTimeAsync(100);
      if(notified)f.retry();
      await vi.advanceTimersByTimeAsync(392_000);
      f.complete();
      await settled;
      expect(f.issue).toHaveBeenCalledTimes(1);
      expect(f.onRetry).toHaveBeenCalledTimes(notified ? 1 : 0);
      expect(f.listeners.size).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('ignores another thread, an earlier turn, a terminal error and a non-transport alert', async () => {
    vi.useFakeTimers();
    try {
      const f = fixture();
      const settled = expect(f.wait()).rejects.toBeInstanceOf(NativeProbeUnknownError);
      await vi.advanceTimersByTimeAsync(100);
      f.retry({ threadId: 'different-thread' });
      f.retry({ turnId: 'earlier-turn' });
      f.retry({ willRetry: false });
      f.retry({ error: { codexErrorInfo: 'other' } });
      await vi.advanceTimersByTimeAsync(665_000);
      await settled;
      expect(f.onRetry).not.toHaveBeenCalled();
      expect(f.issue).toHaveBeenCalledTimes(1);
      expect(f.listeners.size).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('keeps the ordinary qualification deadline for a non-Codex driver', async () => {
    vi.useFakeTimers();
    try {
      const f = fixture();
      const settled = expect(f.wait(false)).rejects.toBeInstanceOf(NativeProbeUnknownError);
      await vi.advanceTimersByTimeAsync(100);
      f.retry();
      await vi.advanceTimersByTimeAsync(timeout);
      await settled;
      expect(f.onRetry).not.toHaveBeenCalled();
      expect(f.issue).toHaveBeenCalledTimes(1);
      expect(f.listeners.size).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('caps the wait even when the original native turn keeps reporting retries', async () => {
    vi.useFakeTimers();
    try {
      const f = fixture();
      const settled = expect(f.wait()).rejects.toBeInstanceOf(NativeProbeUnknownError);
      await vi.advanceTimersByTimeAsync(100);
      f.retry({ error: { codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: null } } } });
      await vi.advanceTimersByTimeAsync(664_800);
      f.retry();
      await vi.advanceTimersByTimeAsync(200);
      await settled;
      expect(f.onRetry).toHaveBeenCalledTimes(1);
      expect(f.issue).toHaveBeenCalledTimes(1);
      expect(f.listeners.size).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('releases the observer immediately when the original qualification is aborted', async () => {
    vi.useFakeTimers();
    try {
      const f = fixture();
      const settled = expect(f.wait()).rejects.toBeInstanceOf(NativeProbeUnknownError);
      await vi.advanceTimersByTimeAsync(100);
      f.retry();
      f.controller.abort();
      await settled;
      expect(f.issue).toHaveBeenCalledTimes(1);
      expect(f.listeners.size).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
});
