import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { installAgentCjkStrong } from './agent-markdown-cjk';

const options = { html: false, linkify: true, breaks: false };
const standard = new MarkdownIt(options);
const chat = new MarkdownIt(options).use(installAgentCjkStrong);
const render = (source: string) => chat.render(source).trim();

describe('chat CJK strong delimiter compatibility', () => {
  it.each([
    ['**功能开发：**独立架构师', '<strong>功能开发：</strong>独立架构师'],
    ['**普通 Bug：**研发修复', '<strong>普通 Bug：</strong>研发修复'],
    ['**状态：**QA', '<strong>状态：</strong>QA'],
    ['**编号：**42', '<strong>编号：</strong>42'],
    ['**第一：**甲；**第二：**乙', '<strong>第一：</strong>甲；<strong>第二：</strong>乙'],
    ['中文**（说明）**继续', '中文<strong>（说明）</strong>继续'],
    ['中文**「说明」**继续', '中文<strong>「说明」</strong>继续'],
    ['𠮷**（说明）**𠮷', '𠮷<strong>（说明）</strong>𠮷'],
    ['**规则！**继续', '<strong>规则！</strong>继续'],
    ['**规则、**继续', '<strong>规则、</strong>继续'],
    ['**含有 *斜体*：**继续', '<strong>含有 <em>斜体</em>：</strong>继续'],
    ['正文：**原来正常**；**新标签：**继续', '正文：<strong>原来正常</strong>；<strong>新标签：</strong>继续'],
    ['[**链接：**说明](https://example.com/test)', '<a href="https://example.com/test"><strong>链接：</strong>说明</a>'],
  ])('renders %s without inserting spaces or losing characters', (source, expected) => {
    expect(render(source)).toBe('<p>' + expected + '</p>');
  });

  const unchanged = [
    '**常规**加粗',
    '正文：**加粗**',
    '**标题：** 中文内容',
    '**标签**：内容',
    '**English bold** text',
    '**English:**text',
    '*中文：*继续',
    '***中文：***继续',
    '__中文：__继续',
    '**尚未完成',
    '正文：**没有开头',
    '**打开：**',
    '**打开：**。',
    '数学 2**3 和 5 * 6',
    '\\*\\*标签：\\*\\*中文',
    '\\**标签：**中文',
    '`**标签：**中文`',
    '``**标签：**中文 ` literal``',
    '```js\nconst label = "**标签：**中文";\n```',
    '```js\nconst label = "**标签：**中文";',
    '    **标签：**中文',
    '[原链接](https://example.com/a?value=**标签：**内容 "原题")',
    'https://example.com/path?term=**中文：**测试',
    '<https://example.com/path?term=**中文：**测试>',
    '<script>**literal**</script>',
    '**甲：**\n\n乙',
    '*未匹配：**文本',
  ];
  it.each(unchanged)('preserves native Markdown outside the intended boundary: %j', source => {
    expect(chat.render(source)).toBe(standard.render(source));
  });
  it('leaves long delimiter runs and unmatched punctuation bounded and native', () => {
    for (const source of ['literal ' + '*'.repeat(12000) + ' tail', Array(500).fill('正文：**未配对').join('\n\n')]) {
      expect(chat.render(source)).toBe(standard.render(source));
    }
  });
  it('supports list, table, and headings without changing the block structure', () => {
    const src = '# **标题：**说明\n\n- **功能：**开发\n- **状态：**测试\n\n| 名称 | 状态 |\n| --- | --- |\n| **功能：**开发 | **状态：**测试 |';
    const html = render(src);
    expect(html).toContain('<h1><strong>标题：</strong>说明</h1>');
    expect(html).toContain('<li><strong>功能：</strong>开发</li>');
    expect(html).toContain('<td><strong>状态：</strong>测试</td>');
    expect(html).toContain('<table>');
  });
  it('does not change another Markdown-it instance (the file editor remains standard)', () => {
    const source = '**功能：**研发';
    expect(chat.render(source)).toContain('<strong>');
    expect(standard.render(source)).not.toContain('<strong>');
    expect(new MarkdownIt(options).render(source)).toBe(standard.render(source));
  });
});
