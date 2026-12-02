import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { rpc } from '@renderer/lib/ipc';
import { rpcErrorMessage } from '@shared/ipc/rpc';
import type { Token } from 'markdown-it';

export type MermaidBlock = { source: string };
export type MarkdownDiagramEnv = { diagrams: MermaidBlock[]; sourceLines: number; endsWithNewline: boolean; streaming: boolean };

/** Markdown-it also produces a fence token when the source ends mid-block.
 * A real close consumes one extra source line beyond the normalized body.
 * This works in block quotes and lists, where the raw close has prefixes. */
export function closedMermaid(token: Token, env: MarkdownDiagramEnv) {
  if (token.info.trim().split(/\s+/)[0] !== 'mermaid' || !token.map || !token.content.trim()) return false;
  const bodyLines = token.content.split('\n').length - (token.content.endsWith('\n') ? 1 : 0);
  if (token.map[1] - token.map[0] !== bodyLines + 2) return false;
  // In a live message an EOF marker may still acquire more characters on its
  // line. Wait for the newline or the authoritative terminal message.
  return !(env.streaming && !env.endsWithNewline && token.map[1] >= env.sourceLines);
}

type Theme = 'light' | 'dark';
const currentTheme = (): Theme => document.documentElement.classList.contains('ydark') ? 'dark' : 'light';
type DiagramResult = { source: string; theme: Theme; url?: string; width?: number; error?: string };

/** The portal target is recreated when surrounding Markdown changes, but this
 * component's request and Blob remain keyed by the fence, source, and theme. */
export function AgentMermaid({ source, target }: { source: string; target: HTMLElement }) {
  const [theme, setTheme] = useState(currentTheme);
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined');
  const [result, setResult] = useState<DiagramResult | null>(null);
  const [showSource, setShowSource] = useState(false);
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(currentTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    setTheme(currentTheme());
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (visible || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: '240px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [target, visible]);
  useEffect(() => {
    if (!visible) return;
    setResult(null);
    if (source.length > 262144) { setResult({ source, theme, error: '图表源码超出渲染预算' }); return; }
    const id = crypto.randomUUID();
    let active = true, pending = true, url: string | undefined;
    void (async () => {
      try {
        const svg = await rpc.files.messageDiagram({ id, source, theme });
        pending = false;
        if (!active) return;
        // The existing isolated renderer returns sanitized SVG. Treat it as
        // an image, not as inline HTML; never load Mermaid in the main page.
        url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        const viewBox = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement.getAttribute('viewBox');
        const width = Number(viewBox?.trim().split(/[\s,]+/)[2]);
        setResult({ source, theme, url, ...(Number.isFinite(width) && width > 0 ? { width } : {}) });
      } catch (error) {
        pending = false;
        if (active) setResult({ source, theme, error: rpcErrorMessage(error).slice(0, 600) });
      }
    })();
    return () => {
      active = false;
      if (pending) void rpc.files.cancelDiagram(id).catch(() => {});
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, theme, visible]);
  const current = result?.source === source && result.theme === theme ? result : null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(source); toast.success('已复制图表源码'); }
    catch (error) { toast.error(`复制失败：${rpcErrorMessage(error)}`); }
  };
  return createPortal(<figure className="agent-mermaid" aria-label="Mermaid 图表">
    <header><span>Mermaid</span><div>
      {!current?.error && <button type="button" aria-expanded={showSource} onClick={() => setShowSource(open => !open)}>{showSource ? '隐藏图表源码' : '显示图表源码'}</button>}
      <button type="button" onClick={() => void copy()}>复制图表源码</button>
    </div></header>
    {current?.url && <img src={current.url} alt="Mermaid 图表" style={current.width ? { width: '100%', maxWidth: current.width } : undefined}
      onError={() => setResult(value => value?.url === current.url ? { source, theme, error: '无法显示图表图片' } : value)} />}
    {current?.error ? <p role="status" className="agent-mermaid-error">图表渲染失败：{current.error}</p>
      : !current?.url && <p role="status">{visible ? '正在渲染图表…' : '滚动到图表时自动渲染'}</p>}
    {(showSource || current?.error) && <pre><code>{source}</code></pre>}
  </figure>, target);
}
