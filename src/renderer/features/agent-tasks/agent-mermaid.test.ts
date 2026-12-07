import MarkdownIt from 'markdown-it';
import { expect, it } from 'vitest';
import { closedMermaid } from './agent-mermaid';

const md = new MarkdownIt();
const fence = '```';
const body = 'flowchart TD\n A[开始] --> B[完成]\n';
function gate(source: string, streaming = false) {
  const token = md.parse(source, {}).find(value => value.type === 'fence');
  return !!token && closedMermaid(token, { diagrams: [], sourceLines: source.replace(/\r\n?/g, '\n').split('\n').length,
    endsWithNewline: /[\r\n]$/.test(source), streaming });
}
it('BUGFIX-B03 only renders a genuinely closed Mermaid fence, including nested and CRLF forms', () => {
  const full = fence + 'mermaid\n' + body + fence;
  expect(gate(full)).toBe(true);
  expect(gate(full, true)).toBe(false);
  expect(gate(full + '\n', true)).toBe(true);
  expect(gate(full.replaceAll('\n', '\r\n'))).toBe(true);
  expect(gate(full.split('\n').map(line => '> ' + line).join('\n'))).toBe(true);
  expect(gate('- text\n\n' + full.split('\n').map(line => '  ' + line).join('\n'))).toBe(true);
  expect(gate(full.replaceAll(fence, '~~~'))).toBe(true);
  expect(gate(fence + 'mermaid\n' + body)).toBe(false);
  expect(gate(full + 'not-a-close')).toBe(false);
  expect(gate(fence + 'mermaid\n' + fence)).toBe(false);
  expect(gate(full.replace('mermaid', 'js'))).toBe(false);
  expect(gate(fence + fence[0] + 'mermaid\n' + body + fence)).toBe(false);
});
