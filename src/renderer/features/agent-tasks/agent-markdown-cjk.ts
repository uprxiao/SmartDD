import type MarkdownIt from 'markdown-it';

// CommonMark's delimiter-flanking rule treats punctuation next to a word as
// a potential opener, not a closer. In CJK prose spaces are normally omitted.
// Limit the compatibility extension to the two-star strong delimiter and
// explicit CJK punctuation; leave ordinary Markdown semantics to markdown-it.
const OPEN_PUNCTUATION = /^[（【《〈〔〖〘〚「『“‘]/u;
const CLOSE_PUNCTUATION = /[：；，、。！？…）】》〉〕〗〙〛」』”’％]$/u;
const WORD = /[\p{L}\p{N}]/u;

interface InlineDelimiter {
  marker: number;
  length: number;
  token: number;
  end: number;
  open: boolean;
  close: boolean;
}
interface InlineState {
  src: string;
  pos: number;
  posMax: number;
  tokens: unknown[];
  delimiters: InlineDelimiter[];
  scanDelims(start: number, canSplitWord: boolean): { length: number; can_open: boolean; can_close: boolean };
  push(type: string, tag: string, nesting: number): { content: string };
}
type InlineRule = (state: InlineState, silent: boolean) => boolean;

function cjkStrong(state: InlineState, silent: boolean) {
  const { src, pos, posMax } = state;
  // O(1) fast path: the original parser handles all other delimiter lengths,
  // including long runs, single-star emphasis and underscores.
  if (silent || pos + 1 >= posMax || src[pos] !== '*' || src[pos + 1] !== '*'
      || (pos + 2 < posMax && src[pos + 2] === '*')) return false;
  const scanned = state.scanDelims(pos, true);
  if (scanned.length !== 2) return false;
  // Inspect actual code points: Electron's V8 can misclassify an astral
  // ideograph with a Unicode-property regexp anchored at the string end.
  const previous = Array.from(src.slice(Math.max(0, pos - 2), pos)).at(-1) ?? '';
  const next = Array.from(src.slice(pos + 2, Math.min(posMax, pos + 4)))[0] ?? '';
  const opens = !scanned.can_open && WORD.test(previous) && OPEN_PUNCTUATION.test(next);
  const closes = !scanned.can_close && CLOSE_PUNCTUATION.test(previous) && WORD.test(next);
  if (!opens && !closes) return false;

  // Emit the same delimiter entries as the pinned markdown-it 14.1.0
  // emphasis tokenizer (MIT; licenses/M9/markdown-it@14.1.0__LICENSE.txt).
  // The native balance_pairs/emphasis post-processing
  // still owns actual pairing and nesting. No source rewriting or HTML.
  for (let i = 0; i < scanned.length; i++) {
    const token = state.push('text', '', 0);
    token.content = '*';
    state.delimiters.push({
      marker: 0x2a,
      length: scanned.length,
      token: state.tokens.length - 1,
      end: -1,
      open: scanned.can_open || opens,
      close: scanned.can_close || closes,
    });
  }
  state.pos += scanned.length;
  return true;
}

/** Install only on the chat Markdown-it instance. Escape, backticks, linkify
 * and block parsing keep their original precedence; file Markdown is untouched. */
export function installAgentCjkStrong(md: MarkdownIt) {
  const inline = (md as unknown as { inline: { ruler: { before(name: string, ruleName: string, rule: InlineRule): void } } }).inline;
  inline.ruler.before('emphasis', 'agent_cjk_strong', cjkStrong);
}
