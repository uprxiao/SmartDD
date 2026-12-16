import { describe, expect, it, vi } from 'vitest';
import { WorkReadQueue } from '../work-read-queue';

describe('per-bridge work material reads', () => {
  it('keeps the host queue available between six concurrent material reads (A038)', async () => {
    const queue = new WorkReadQueue();
    const started: number[] = [];
    const signal = new AbortController().signal;
    // R582 events 1356–1372. Each operation held the main process for about 3.85 s.
    const delays = [3829, 3834, 3853, 3842, 3939, 3850];
    vi.useFakeTimers();
    try {
      const results = delays.map((duration, i) => queue.run('wy_work_reuse_input', signal, async () => {
        started.push(i);
        await new Promise(resolve => setTimeout(resolve, duration));
        return i;
      }));
      await vi.advanceTimersByTimeAsync(0);
      expect(started).toEqual([0]);
      for (let i = 0; i < delays.length; i++) {
        await vi.advanceTimersByTimeAsync(delays[i]);
        expect(started).toEqual(delays.map((_, n) => n).slice(0, i + 2));
      }
      expect(await Promise.all(results)).toEqual([0, 1, 2, 3, 4, 5]);
    } finally { vi.useRealTimers(); }
  });

  it('does not send canceled reads, replay failures, or stall unrelated calls or bridges', async () => {
    const queue = new WorkReadQueue();
    const cancel = new AbortController();
    const signal = new AbortController().signal;
    const sent: string[] = [];
    let release!: () => void;
    const barrier = new Promise<void>(resolve => { release = resolve; });
    const first = queue.run('wy_work_input', signal, async () => {
      sent.push('first');
      await barrier;
      throw new Error('read failed');
    });
    const skipped = queue.run('wy_work_reuse_input', cancel.signal, async () => sent.push('skipped'));
    const last = queue.run('wy_work_input', signal, async () => sent.push('last'));
    await Promise.resolve();
    cancel.abort();
    await queue.run('wy_work_operation_receipts', signal, async () => sent.push('other'));
    await new WorkReadQueue().run('wy_work_input', signal, async () => sent.push('independent'));
    const settled = Promise.allSettled([first, skipped, last]);
    release();
    expect((await settled).map(x => x.status)).toEqual(['rejected','rejected','fulfilled']);
    expect(sent).toEqual(['first','other','independent','last']);
  });
});
