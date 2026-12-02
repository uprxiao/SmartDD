import type { SDKPartialAssistantMessage } from '@anthropic-ai/claude-agent-sdk';
import type { ItemUpsert } from './timeline';

// A cumulative draft has the same key as its eventual authoritative answer.
// The live budget bounds unconfirmed output only; a final answer uses the
// existing full-body/artifact storage contract, not this preview limit.
const DRAFT_BYTES = 8 * 1024 * 1024;
const DRAFT_ITEMS = 2_000;
type Draft = { text: string; bytes: number; truncated: boolean; fields: Record<string, unknown> };

function bytePrefix(text: string, limit: number) {
  const size = Buffer.byteLength(text);
  if (size <= limit) return text;
  let lo = 0, hi = Math.min(text.length, limit);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (Buffer.byteLength(text.slice(0, mid)) <= limit) lo = mid;
    else hi = mid - 1;
  }
  if (lo > 0 && /[\uD800-\uDBFF]/.test(text[lo - 1]) && /[\uDC00-\uDFFF]/.test(text[lo] ?? '')) lo--;
  return text.slice(0, lo);
}

export class AssistantStream {
  private readonly drafts = new Map<string, Draft>();
  private readonly closed = new Set<string>();
  private readonly fields = new Map<string, Record<string, unknown>>();
  private bytes = 0;
  private limited = false;

  prepare(key: string, fields: Record<string, unknown>) {
    if (!this.closed.has(key)) this.fields.set(key, fields);
  }

  private item(key: string, draft: Draft, terminal: ItemUpsert['terminal']): ItemUpsert {
    return { key, type: 'assistant_message', terminal, payload: {
      ...draft.fields, text: draft.text, streamPartial: true, ...(draft.truncated ? { streamTruncated: true } : {}),
    } };
  }

  append(key: string, text: string, fields: Record<string, unknown> = {}): ItemUpsert[] {
    if (!text || this.closed.has(key)) return [];
    let draft = this.drafts.get(key);
    if (!draft) {
      if (this.drafts.size >= DRAFT_ITEMS) {
        if (this.limited) return [];
        this.limited = true;
        return [{ key: 'assistant-stream-limit:' + key, type: 'system_notice', terminal: 'completed',
          payload: { severity: 'warning', detail: '流式条目超过预览上限；将保留能确认的最终正文。' } }];
      }
      draft = { text: '', bytes: 0, truncated: false, fields: { ...this.fields.get(key), ...fields } };
      this.drafts.set(key, draft);
    }
    if (draft.truncated) return [];
    const part = bytePrefix(text, DRAFT_BYTES - this.bytes), bytes = Buffer.byteLength(part);
    draft.text += part;
    draft.bytes += bytes;
    this.bytes += bytes;
    draft.truncated = part.length !== text.length;
    return [this.item(key, draft, null)];
  }

  text(key: string) { return this.drafts.get(key)?.text; }

  complete(item: ItemUpsert): ItemUpsert {
    this.closed.add(item.key);
    this.fields.delete(item.key);
    const draft = this.drafts.get(item.key);
    if (!draft) return item;
    this.drafts.delete(item.key);
    this.bytes -= draft.bytes;
    // An empty/missing terminal payload cannot prove the already received
    // text disappeared. Retain the checkpoint, without claiming a full reply.
    return (draft.text || draft.truncated) && (typeof item.payload.text !== 'string' || item.payload.text === '')
      ? this.item(item.key, draft, 'unconfirmed') : item;
  }

  settle(): ItemUpsert[] {
    const items = [...this.drafts].map(([key, draft]) => this.item(key, draft, 'unconfirmed'));
    this.drafts.clear();
    this.fields.clear();
    this.closed.clear();
    this.bytes = 0;
    this.limited = false;
    return items;
  }
}

type TextBlock = { key: string; stopped: boolean; snapshot?: string; completedText?: string };
type TextMessage = { id: string; model: string | null; anonymous: boolean; blocks: Map<number, TextBlock> };

/** Claude SDK emits a UUID per stream event and another UUID for the assistant
 * snapshot. Only the native message id + content-block index is stable. A
 * snapshot may contain one block or the full message; consume text blocks in
 * their native order and remember its UUID so a replay cannot consume another. */
export class ClaudeTextStream {
  private readonly messages = new Map<string, TextMessage>();
  private readonly snapshotKeys = new Map<string, string>();
  private current?: TextMessage;
  private sequence = 0;
  constructor(private readonly stream: AssistantStream) {}

  frame(frame: SDKPartialAssistantMessage): ItemUpsert[] {
    if (frame?.parent_tool_use_id || !frame?.event) return [];
    const event = frame.event;
    if (event.type === 'message_start') {
      const id = event.message?.id;
      if (typeof id !== 'string' || !id) { this.current = undefined; return []; }
      const message = this.messages.get(id) ?? { id, model: event.message.model ?? null, anonymous: false, blocks: new Map() };
      this.messages.set(id, message);
      this.current = message;
      return [];
    }
    if (event.type === 'message_stop') { this.current = undefined; return []; }
    if (!('index' in event) || typeof event.index !== 'number') return [];
    const opens = event.type === 'content_block_start' && event.content_block?.type === 'text';
    const delta = event.type === 'content_block_delta' && event.delta?.type === 'text_delta';
    if (!this.current && (opens || delta)) {
      // Older SDK variants/fixtures may omit message_start. Keep the observed
      // prefix under a distinct local identity and only match compatible text.
      const id = 'anonymous:' + ++this.sequence;
      this.current = { id, model: null, anonymous: true, blocks: new Map() };
      this.messages.set(id, this.current);
    }
    const message = this.current;
    if (!message) return [];
    let block = message.blocks.get(event.index);
    if (event.type === 'content_block_stop') {
      if (block) block.stopped = true;
      return [];
    }
    if (!opens && !delta || block && (block.stopped || block.snapshot || opens)) return [];
    if (!block) {
      block = { key: `claude-text:${message.id}:${event.index}`, stopped: false };
      message.blocks.set(event.index, block);
    }
    const content = event.type === 'content_block_start' && event.content_block.type === 'text' ? event.content_block.text
      : event.type === 'content_block_delta' && event.delta.type === 'text_delta' ? event.delta.text : '';
    return this.stream.append(block.key, content, { model: message.model });
  }

  key(messageId: string | undefined, outerId: string, index: number, blockCount: number, text: string): string {
    const alias = `${outerId}:${index}`, known = this.snapshotKeys.get(alias);
    if (known) return known;
    const compatible = (block: TextBlock) => {
      const partial = this.stream.text(block.key);
      return !!partial && (text.startsWith(partial) || partial.startsWith(text));
    };
    const message = (messageId ? this.messages.get(messageId) : undefined)
      ?? [...this.messages.values()].find(m => m.anonymous && [...m.blocks.values()].some(b => !b.snapshot && compatible(b)));
    if (!message) return alias;
    const blocks = [...message.blocks.values()];
    const unmatched = blocks.filter(b => !b.snapshot);
    const indexed = blockCount > 1 && [...message.blocks.keys()].every(rawIndex => rawIndex < blockCount) ? message.blocks.get(index) : undefined;
    const replayed = blocks.filter(b => b.snapshot && b.completedText === text);
    const block = indexed ?? unmatched.find(compatible) ?? (!message.anonymous ? unmatched[0] : undefined)
      ?? (replayed.length === 1 ? replayed[0] : undefined);
    if (!block) return alias;
    block.snapshot = alias;
    block.completedText = text;
    block.stopped = true;
    this.snapshotKeys.set(alias, block.key);
    return block.key;
  }

  reset() {
    this.current = undefined;
    this.messages.clear();
    this.snapshotKeys.clear();
  }
}
