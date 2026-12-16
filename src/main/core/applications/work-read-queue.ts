// One queue per MCP bridge. Reading or reusing a work input synchronously
// validates the current work on the host. Keep the rest of a parallel batch
// here so other host events can run between reads. Never retry a request.
export class WorkReadQueue {
  private tail = Promise.resolve();

  run<T>(operation: string, signal: AbortSignal, send: () => Promise<T>): Promise<T> {
    if (operation !== 'wy_work_input' && operation !== 'wy_work_reuse_input') return send();
    const result = this.tail.then(() => {
      signal.throwIfAborted();
      return send();
    });
    this.tail = result.then(() => undefined, () => undefined);
    return result;
  }
}
