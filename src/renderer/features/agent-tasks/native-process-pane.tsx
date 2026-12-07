import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

function limits(available: number) {
  const initial = Math.min(336, available * .46);
  const minimum = Math.min(240, available * .46);
  const maximum = Math.max(initial, available - 240);
  return { initial, minimum, maximum };
}

/** This is the inner task split, not the separate file/browser workspace. */
export function NativeProcessPane({ children, preference }: { children: ReactNode; preference: RefObject<number | null> }) {
  const separator = useRef<HTMLDivElement>(null);
  const dragOffset = useRef(0);
  const [available, setAvailable] = useState(0);
  const [desired, setDesired] = useState(preference.current);
  useLayoutEffect(() => {
    const layout = separator.current?.parentElement;
    if (!layout) return;
    const measure = () => setAvailable(layout.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(layout);
    return () => observer.disconnect();
  }, []);
  const { initial, minimum, maximum } = limits(available);
  const clamp = (width: number) => Math.min(maximum, Math.max(minimum, width));
  const width = clamp(desired ?? initial);
  const resize = (next: number) => {
    if (available <= 0 || !Number.isFinite(next)) return;
    const clamped = clamp(next);
    preference.current = clamped;
    setDesired(clamped);
  };
  return <>
    <div ref={separator} className="agent-native-process-resizer" data-testid="agent-native-process-resizer"
      role="separator" aria-label="调整子 Agent 过程面板宽度" aria-orientation="vertical"
      aria-valuenow={Math.round(width)} aria-valuemin={Math.round(minimum)} aria-valuemax={Math.round(maximum)} tabIndex={0}
      onPointerDown={event => {
        if (event.button !== 0) return;
        event.preventDefault();
        dragOffset.current = event.clientX - event.currentTarget.getBoundingClientRect().left;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        const layout = event.currentTarget.parentElement;
        if (layout && event.currentTarget.hasPointerCapture(event.pointerId))
          resize(layout.getBoundingClientRect().right - event.clientX + dragOffset.current);
      }}
      onPointerUp={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        resize(width + (event.key === 'ArrowLeft' ? 10 : -10));
      }}
    />
    <aside className="agent-task-aux" style={available > 0 ? { width } : undefined}>{children}</aside>
  </>;
}
