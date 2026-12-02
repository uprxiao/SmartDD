import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { FileService } from './file-service';
import { FileRootsService } from './roots';
import { FileRecoveryStore } from './recovery-store';
import { NativeFileBroker } from './native-broker';
import type { FileDiagramRenderer } from './diagram-renderer';
import { FileError } from '@shared/files';

vi.mock('electron', () => ({ BrowserWindow: {}, dialog: {}, shell: {} }));

it('BUGFIX-B03 message diagrams share the isolated renderer limits, cancel only their owner, and do not grant file access', async () => {
  const jobs: { source: string; theme: string; signal: AbortSignal; finish: () => void }[] = [];
  const render = vi.fn((source: string, theme: string, signal: AbortSignal) => new Promise<string>((resolve, reject) => {
    jobs.push({ source, theme, signal, finish: () => resolve('<svg/>') });
    signal.addEventListener('abort', () => reject(new FileError('CANCELLED', '取消')), { once: true });
  }));
  const sources = { sources: () => [] }, broker = new NativeFileBroker('/never-launch');
  const files = new FileService(new FileRootsService(sources, broker), broker, new FileRecoveryStore(broker, '/never-read', sources),
    { render } as unknown as FileDiagramRenderer);
  const input = { id: randomUUID(), source: 'flowchart LR\n A-->B', theme: 'light' as const };
  try {
    expect(() => files.messageDiagram('a', { ...input, source: 'x'.repeat(262145) })).toThrow();
    expect(() => files.messageDiagram('a', { ...input, path: '/not-authorized' } as any)).toThrow();
    await expect(files.diagram('a', { id: randomUUID(), lease: randomUUID(), generation: 0 }, input)).rejects.toThrow();
    expect(render).not.toHaveBeenCalled();
    const first = files.messageDiagram('a', input);
    const rejected = expect(first).rejects.toMatchObject({ code: 'CANCELLED' });
    await expect(files.messageDiagram('a', input)).rejects.toMatchObject({ code: 'IDEMPOTENCY' });
    const other = files.messageDiagram('b', { ...input, theme: 'dark' });
    files.cancelDiagram('foreign', input.id);
    expect(jobs.every(job => !job.signal.aborted)).toBe(true);
    files.closeOwner('a');
    await rejected;
    expect(jobs[0].signal.aborted).toBe(true);
    expect(jobs[1].signal.aborted).toBe(false);
    jobs[1].finish();
    await expect(other).resolves.toBe('<svg/>');
    const retry = files.messageDiagram('a', input);
    const canceled = expect(retry).rejects.toMatchObject({ code: 'CANCELLED' });
    files.cancelDiagram('a', input.id);
    await canceled;
    expect(render).toHaveBeenCalledTimes(3);
    expect(broker.activeProcesses).toBe(0);
  } finally { files.closeOwner('a'); files.closeOwner('b'); await files.watcher.dispose(); broker.dispose(); }
});
