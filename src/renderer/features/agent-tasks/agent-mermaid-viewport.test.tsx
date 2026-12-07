// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AgentMermaid } from './agent-mermaid';
import { nativeDialogLayer } from '@renderer/lib/ui/native-dialog-layer';

const api = vi.hoisted(() => ({ messageDiagram: vi.fn(), cancelDiagram: vi.fn(), surface: vi.fn(), browser: vi.fn() }));
vi.mock('@renderer/lib/ipc', () => ({ rpc: { files: api, nativeSurface: { overlay: api.surface }, browser: { overlay: api.browser } } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const source = 'flowchart TD\n A[开始] --> B[结束]\n';
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 2400"/>';
let cardWidth: number, modalWidth: number, modalHeight: number;
const observers = new Set<() => void>();
const create = vi.fn(), revoke = vi.fn();
const targets: HTMLElement[] = [];
const target = () => { const element = document.createElement('div'); document.body.append(element); targets.push(element); return element; };
const figure = (element: HTMLElement) => within(element);
const zoomOut = (scope: ReturnType<typeof within>) => scope.getByRole('button', { name: '缩小图表' });
const zoomIn = (scope: ReturnType<typeof within>) => scope.getByRole('button', { name: '放大图表' });
const fit = (scope: ReturnType<typeof within>, full = false) => scope.getByRole('button', { name: full ? '恢复适应窗口' : '恢复适应宽度' });
const open = (scope: ReturnType<typeof within>) => scope.getByRole('button', { name: '全屏查看图表' });
const image = (scope: ReturnType<typeof within>) => scope.getByRole('img', { name: 'Mermaid 图表' }) as HTMLImageElement;
const resize = async () => { await act(async () => { for (const notify of [...observers]) notify(); }); };

beforeEach(() => {
  vi.clearAllMocks();
  api.messageDiagram.mockResolvedValue(svg);
  api.cancelDiagram.mockResolvedValue(undefined);
  api.surface.mockResolvedValue(undefined);
  api.browser.mockResolvedValue(null);
  create.mockImplementation(() => 'blob:diagram-' + create.mock.calls.length);
  vi.stubGlobal('URL', class extends URL { static createObjectURL = create; static revokeObjectURL = revoke; });
  vi.stubGlobal('ResizeObserver', class {
    constructor(private callback: () => void) {}
    observe() { observers.add(this.callback); } disconnect() { observers.delete(this.callback); }
    unobserve() { this.disconnect(); }
  });
  cardWidth = 600; modalWidth = 900; modalHeight = 600;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.closest('.agent-mermaid-fullscreen') ? modalWidth : cardWidth;
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.closest('.agent-mermaid-fullscreen') ? modalHeight : 540;
  });
  (window as any).electronAPI = { invoke: vi.fn() };
});
afterEach(async () => {
  cleanup();
  await waitFor(() => expect(nativeDialogLayer.snapshot().blocked).toBe(false));
  for (const element of targets.splice(0)) element.remove();
  observers.clear();
  vi.restoreAllMocks(); vi.unstubAllGlobals();
  delete (window as any).electronAPI;
});

it('zooms each diagram independently and restores live width fitting without rendering the SVG again', async () => {
  const a = target(), b = target();
  render(<><AgentMermaid source={source} target={a}/><AgentMermaid source={source + ' B --> C\n'} target={b}/></>);
  await figure(a).findByRole('img', { name: 'Mermaid 图表' });
  await figure(b).findByRole('img', { name: 'Mermaid 图表' });
  const first = figure(a), second = figure(b);
  expect(fit(first).textContent).toBe('50%');
  expect(image(first).style.width).toBe('600px');
  fireEvent.click(zoomIn(first));
  expect(fit(first).textContent).toBe('67%');
  expect(image(first).style.width).toBe('804px');
  expect(fit(second).textContent).toBe('50%');
  fireEvent.click(zoomOut(first)); fireEvent.click(zoomOut(first));
  expect(fit(first).textContent).toBe('33%');
  expect(image(first).style.width).toBe('396px');
  fireEvent.click(fit(first));
  expect(fit(first).textContent).toBe('50%');
  cardWidth = 400; await resize();
  expect(image(first).style.width).toBe('400px');
  expect(image(second).style.width).toBe('400px');
  expect(api.messageDiagram).toHaveBeenCalledTimes(2);
});

it('opens a window-fitted modal over an embedded browser, enlarges and fits it, then restores the inline view and focus', async () => {
  const element = target();
  const browser = target();
  browser.className = 'bw-workspace'; browser.dataset.browserTask = 'task'; browser.dataset.browserPage = 'tab';
  const user = userEvent.setup();
  render(<AgentMermaid source={source} target={element}/>);
  await figure(element).findByRole('img', {name:'Mermaid 图表'});
  const inline = figure(element);
  await user.click(zoomIn(inline));
  const inlineScale = image(inline).style.width, inlineSrc = image(inline).src;
  const trigger = open(inline);
  await user.click(trigger);
  const dialog = await screen.findByRole('dialog', { name: 'Mermaid 图表全屏预览' });
  const full = within(dialog);
  expect(fit(full, true).textContent).toBe('25%');
  expect(image(full).style.width).toBe('300px');
  expect(image(full).style.height).toBe('600px');
  expect(image(full).src).toBe(inlineSrc);
  await user.click(zoomIn(full));
  expect(fit(full, true).textContent).toBe('33%');
  await user.click(fit(full, true));
  expect(fit(full, true).textContent).toBe('25%');
  expect(api.messageDiagram).toHaveBeenCalledTimes(1);
  expect(nativeDialogLayer.snapshot().blocked).toBe(true);
  const lease = api.surface.mock.calls[0][0];
  expect(lease.open).toBe(true);
  expect(api.browser).toHaveBeenCalledWith(expect.objectContaining({taskId:'task',tabId:'tab',owner:lease.owner,open:true}));
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(api.surface).toHaveBeenCalledWith({owner:lease.owner,open:false}));
  expect(api.browser).toHaveBeenCalledWith(expect.objectContaining({taskId:'task',tabId:'tab',owner:lease.owner,open:false}));
  expect(image(inline).style.width).toBe(inlineScale);
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

it('keeps a fullscreen preview open and zoomed when streaming replaces the original Markdown portal', async () => {
  const a = target(), b = target();
  const user = userEvent.setup();
  const view = render(<AgentMermaid source={source} target={a}/>);
  await figure(a).findByRole('img', { name: 'Mermaid 图表' });
  await user.click(zoomIn(figure(a)));
  await user.click(open(figure(a)));
  const dialog = await screen.findByRole('dialog', { name: 'Mermaid 图表全屏预览' });
  await user.click(zoomIn(within(dialog)));
  view.rerender(<AgentMermaid source={source} target={b}/>);
  expect(screen.getByRole('dialog', { name: 'Mermaid 图表全屏预览' })).toBe(dialog);
  expect(fit(within(dialog), true).textContent).toBe('33%');
  expect(api.messageDiagram).toHaveBeenCalledTimes(1);
  await user.click(within(dialog).getByRole('button', { name: '关闭全屏预览' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(fit(figure(b)).textContent).toBe('67%');
  await waitFor(() => expect(document.activeElement).toBe(open(figure(b))));
});

it('does not open a modal before a diagram is available or when rendering fails, retaining the source', async () => {
  let fail!: (error: Error) => void;
  api.messageDiagram.mockImplementationOnce(() => new Promise<string>((_resolve, reject) => { fail = reject; }));
  const element = target();
  render(<AgentMermaid source={source} target={element}/>);
  const inline = figure(element);
  expect((open(inline) as HTMLButtonElement).disabled).toBe(true);
  expect((zoomIn(inline) as HTMLButtonElement).disabled).toBe(true);
  await act(async () => fail(new Error('fixture diagram failure')));
  expect(await inline.findByText(/fixture diagram failure/)).toBeTruthy();
  expect((open(inline) as HTMLButtonElement).disabled).toBe(true);
  expect(inline.getByText(/flowchart TD/)).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('closes the exact native overlay and revokes the shared SVG when its diagram disappears', async () => {
  const element = target();
  const user = userEvent.setup();
  const view = render(<AgentMermaid source={source} target={element}/>);
  await figure(element).findByRole('img', { name: 'Mermaid 图表' });
  const url = image(figure(element)).src;
  await user.click(open(figure(element)));
  const dialog = await screen.findByRole('dialog', { name: 'Mermaid 图表全屏预览' });
  expect(image(within(dialog)).src).toBe(url);
  expect(revoke).not.toHaveBeenCalled();
  const lease = api.surface.mock.calls[0][0];
  view.unmount();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(nativeDialogLayer.snapshot().blocked).toBe(false));
  expect(api.surface).toHaveBeenCalledWith({owner:lease.owner,open:false});
  expect(revoke).toHaveBeenCalledExactlyOnceWith(url);
});
