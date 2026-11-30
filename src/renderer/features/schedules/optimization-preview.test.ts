import {expect,it} from 'vitest';
import {optimizationMarkdownPreview} from './optimization-preview';

it('shows the real Markdown prefix without the envelope or incomplete JSON escapes',()=>{
  const full=JSON.stringify({prompt:'# 标题\n- 真实文字 "引用"\n- 路径 \\folder',changes:['不显示解释']});
  expect(optimizationMarkdownPreview(full)).toBe('# 标题\n- 真实文字 "引用"\n- 路径 \\folder');
  expect(optimizationMarkdownPreview('{"prompt":"abc\\')).toBe('abc');
  expect(optimizationMarkdownPreview('{"prompt":"abc\\u4')).toBe('abc');
  expect(optimizationMarkdownPreview('{"prompt":"abc\\u4e2d')).toBe('abc中');
  expect(optimizationMarkdownPreview('```json\n'+full)).toContain('# 标题');
});
it('does not treat unrelated or incomplete envelope text as a Markdown candidate',()=>{
  expect(optimizationMarkdownPreview('not JSON')).toBe('');
  expect(optimizationMarkdownPreview('{"changes":["prompt"]}')).toBe('');
  expect(optimizationMarkdownPreview('{"prompt":')).toBe('');
  expect(optimizationMarkdownPreview('{"prompt":"abc\\ud83d')).toBe('abc');
});
