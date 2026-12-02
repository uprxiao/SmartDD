import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X } from 'lucide-react';
import { toast } from 'sonner';
import { rpc } from '@renderer/lib/ipc';
import { rpcErrorMessage } from '@shared/ipc/rpc';
import { diagramViewBox, type DiagramSize } from '@shared/diagram-view-model.mjs';
import { DiagramViewport, DiagramZoomControls, useDiagramView } from '@shared/diagram-viewport';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@renderer/lib/ui/dialog';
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
type DiagramResult = { source: string; theme: Theme; url?: string; size?: DiagramSize; error?: string };

/** The portal target is recreated when surrounding Markdown changes, but this
 * component's request and Blob remain keyed by the fence, source, and theme. */
export function AgentMermaid({ source, target }: { source: string; target: HTMLElement }) {
  const [theme, setTheme] = useState(currentTheme);
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined');
  const [result, setResult] = useState<DiagramResult | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [fullscreenSource, setFullscreenSource] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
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
        setResult({ source, theme, url, size: diagramViewBox(viewBox) });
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
  const inline = useDiagramView(current?.size, 'width', source);
  const full = useDiagramView(current?.size, 'window', source);
  const fullscreen = fullscreenSource === source;
  useEffect(() => setFullscreenSource(previous => previous === source ? previous : null), [source]);
  const onSize = (size: DiagramSize) => setResult(value => value && value.url === current?.url && !value.size ? { ...value, size } : value);
  const onImageError = () => setResult(value => value && value.url === current?.url ? { source, theme, error: '无法显示图表图片' } : value);
  const copy = async () => {
    try { await navigator.clipboard.writeText(source); toast.success('已复制图表源码'); }
    catch (error) { toast.error(`复制失败：${rpcErrorMessage(error)}`); }
  };
  const preview = (view: typeof inline) => current?.url
    ? <DiagramViewport view={view} src={current.url} onSize={onSize} onError={onImageError}/>
    : null;
  // The dialog is a sibling of the inline portal. Streaming Markdown may
  // replace that portal's DOM, but it must not dismiss an open preview.
  return <Dialog open={fullscreen} onOpenChange={open => {
    if (open && current?.url && current.size) { full.reset(); setFullscreenSource(source); }
    else if (!open) setFullscreenSource(null);
  }}>
    {createPortal(<figure className="agent-mermaid" aria-label="Mermaid 图表">
      <header><span>Mermaid</span><div>
        <DiagramZoomControls view={inline}/>
        <DialogTrigger ref={trigger} type="button" className="diagram-icon" title="全屏查看图表" aria-label="全屏查看图表"
          disabled={!current?.url || !current.size}><Maximize2 size={14} aria-hidden/></DialogTrigger>
        {!current?.error && <button type="button" className="agent-mermaid-source-button" aria-expanded={showSource} onClick={() => setShowSource(open => !open)}>{showSource ? '隐藏图表源码' : '显示图表源码'}</button>}
        <button type="button" className="agent-mermaid-source-button" onClick={() => void copy()}>复制图表源码</button>
      </div></header>
      {preview(inline)}
      {current?.error ? <p role="status" className="agent-mermaid-error">图表渲染失败：{current.error}</p>
        : !current?.url && <p role="status">{visible ? '正在渲染图表…' : '滚动到图表时自动渲染'}</p>}
      {(showSource || current?.error) && <pre><code>{source}</code></pre>}
    </figure>, target)}
    <DialogContent className="agent-mermaid-fullscreen" aria-describedby={undefined}
      initialFocus={close} finalFocus={() => trigger.current?.isConnected ? trigger.current : null}>
      <header className="diagram-fullscreen-header">
        <DialogTitle>Mermaid 图表全屏预览</DialogTitle>
        <div><DiagramZoomControls view={full}/><DialogClose ref={close} type="button" className="diagram-icon" aria-label="关闭全屏预览" title="关闭（Esc）"><X size={18} aria-hidden/></DialogClose></div>
      </header>
      {preview(full)}
      {!current?.url && <div className="diagram-fullscreen-status" role="status">{current?.error ? '图表渲染失败：' + current.error : '正在渲染图表…'}</div>}
    </DialogContent>
  </Dialog>;
}
