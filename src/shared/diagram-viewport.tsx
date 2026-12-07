import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent, type UIEvent } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { clampDiagramZoom, diagramSize, diagramZoomBounds, diagramZoomLabel, fitDiagramZoom, scaledDiagramSize, stepDiagramZoom, type DiagramFit, type DiagramSize } from './diagram-view-model.mjs';
import './diagram-viewport.css';

type Anchor = { x: number; y: number };
type ScrollPoint = { identity: string; left: number; top: number };
type ScrollIntent = { identity: string; anchor: Anchor | null };

/** Keep the viewport state with the fence, not the transient Markdown DOM.
 * A null manual zoom follows the measured available width/window on resize. */
export function useDiagramView(size: DiagramSize | undefined, mode: DiagramFit, identity: string) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const currentNode = useRef<HTMLDivElement | null>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [manual, setManual] = useState<{ identity: string; zoom: number } | null>(null);
  const savedScroll = useRef<ScrollPoint | null>(null);
  const intent = useRef<ScrollIntent | null>(null);
  const applied = useRef<{ node: HTMLDivElement; identity: string } | null>(null);

  const viewportRef = useCallback((element: HTMLDivElement | null) => {
    currentNode.current = element;
    setNode(element);
  }, []);
  useLayoutEffect(() => {
    if (!node) return;
    const measure = () => {
      const next = { width: node.clientWidth, height: node.clientHeight };
      setArea(old => old.width === next.width && old.height === next.height ? old : next);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  const fit = size ? fitDiagramZoom(size, area, mode) : 1;
  const zoom = size ? clampDiagramZoom(manual?.identity === identity ? manual.zoom : fit, size, fit) : 1;
  const dimensions = size ? scaledDiagramSize(size, zoom) : undefined;
  const bounds = size ? diagramZoomBounds(size, fit) : null;

  const change = (direction: -1 | 1) => {
    if (!size) return;
    const next = stepDiagramZoom(zoom, direction, size, fit);
    if (next === zoom) return;
    const element = currentNode.current, image = element?.querySelector('img');
    if (element && image) {
      const viewport = element.getBoundingClientRect(), rect = image.getBoundingClientRect();
      const fraction = (p: number) => Math.max(0, Math.min(1, p));
      if (rect.width && rect.height) intent.current = { identity, anchor: {
        x: fraction((viewport.left + element.clientWidth / 2 - rect.left) / rect.width),
        y: fraction((viewport.top + element.clientHeight / 2 - rect.top) / rect.height),
      } };
    }
    setManual({ identity, zoom: next });
  };
  const reset = () => {
    intent.current = { identity, anchor: null };
    savedScroll.current = { identity, left: 0, top: 0 };
    const element = currentNode.current;
    if (element) { element.scrollLeft = 0; element.scrollTop = 0; }
    setManual(null);
  };
  const remember = (event: UIEvent<HTMLDivElement>) => {
    savedScroll.current = { identity, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop };
  };

  useLayoutEffect(() => {
    if (!node || !dimensions) return;
    if (applied.current?.node !== node || applied.current.identity !== identity) {
      const saved = savedScroll.current?.identity === identity ? savedScroll.current : null;
      node.scrollLeft = saved?.left ?? 0;
      node.scrollTop = saved?.top ?? 0;
      applied.current = { node, identity };
    }
    const request = intent.current;
    if (request?.identity === identity) {
      intent.current = null;
      if (!request.anchor) { node.scrollLeft = 0; node.scrollTop = 0; }
      else {
        const image = node.querySelector('img'), viewport = node.getBoundingClientRect(), rect = image?.getBoundingClientRect();
        if (rect) {
          node.scrollLeft += rect.left + rect.width * request.anchor.x - viewport.left - node.clientWidth / 2;
          node.scrollTop += rect.top + rect.height * request.anchor.y - viewport.top - node.clientHeight / 2;
        }
      }
    }
    savedScroll.current = { identity, left: node.scrollLeft, top: node.scrollTop };
  }, [node, identity, zoom, dimensions?.width, dimensions?.height]);

  return { viewportRef, remember, zoom, dimensions, mode, ready: !!size,
    canShrink: !!bounds && zoom > bounds.min, canGrow: !!bounds && zoom < bounds.max,
    change, reset, pannable: !!dimensions && ((area.width > 0 && dimensions.width > area.width + 1)
      || (area.height > 0 && dimensions.height > area.height + 1)) };
}
export type DiagramView = ReturnType<typeof useDiagramView>;

export function DiagramZoomControls({ view }: { view: DiagramView }) {
  const fitLabel = view.mode === 'window' ? '恢复适应窗口' : '恢复适应宽度';
  return <div className="diagram-zoom-controls" role="group" aria-label="图表缩放">
    <button type="button" className="diagram-icon" title="缩小图表" aria-label="缩小图表" disabled={!view.canShrink} onClick={() => view.change(-1)}><ZoomOut size={14} aria-hidden/></button>
    <button type="button" className="diagram-zoom-value" title={fitLabel + '（点击重置）'} aria-label={fitLabel} aria-description={view.ready ? '当前缩放 ' + diagramZoomLabel(view.zoom) : undefined} disabled={!view.ready} onClick={view.reset}>{view.ready ? diagramZoomLabel(view.zoom) : '—'}</button>
    <button type="button" className="diagram-icon" title="放大图表" aria-label="放大图表" disabled={!view.canGrow} onClick={() => view.change(1)}><ZoomIn size={14} aria-hidden/></button>
  </div>;
}

/** Native scrolling gives both axes their own reachable range, including the
 * top/left when the diagram is larger than the viewport. Mouse drag merely
 * scrolls this view; touch scrolling and keyboard scrolling stay native. */
export function DiagramViewport({ view, src, onSize, onError }: {
  view: DiagramView; src: string; onSize(size: DiagramSize): void; onError(): void;
}) {
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const begin = (event: PointerEvent<HTMLDivElement>) => {
    const node = event.currentTarget;
    if (event.button !== 0 || event.pointerType === 'touch' || event.target === node ||
      (node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight)) return;
    event.preventDefault();
    node.setPointerCapture?.(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: node.scrollLeft, top: node.scrollTop };
    setDragging(true);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    const node = event.currentTarget;
    node.scrollLeft = active.left + active.x - event.clientX;
    node.scrollTop = active.top + active.y - event.clientY;
  };
  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setDragging(false);
  };
  return <div className={'diagram-viewport diagram-viewport-' + view.mode} ref={view.viewportRef} tabIndex={0} role="region"
    aria-label="图表浏览区域" data-pannable={view.pannable} data-dragging={dragging}
    onScroll={view.remember} onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
    onKeyDown={event => {
      if (event.nativeEvent.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.target !== event.currentTarget) return;
      if (['+', '=', '-', '0'].includes(event.key)) {
        event.preventDefault(); event.stopPropagation();
        if (event.key === '0') view.reset(); else view.change(event.key === '-' ? -1 : 1);
      }
    }}>
    <div className="diagram-view-canvas"><img src={src} alt="Mermaid 图表" draggable={false}
      style={view.dimensions ? { width: view.dimensions.width, height: view.dimensions.height } : { maxWidth: '100%', height: 'auto' }}
      onLoad={event => {
        if (view.ready) return;
        const natural = diagramSize(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight);
        if (natural) onSize(natural);
      }} onError={onError}/></div>
  </div>;
}
