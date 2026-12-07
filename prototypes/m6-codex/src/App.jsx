import {previewTerminalCurrent} from './application-reference-preview.mjs';
import { createPathPreviewDelivery } from './file-path-delivery.mjs';
import { createImagePreviewDelivery } from './file-image-input-preview.mjs';
import { FILE_DRAG_TYPE, resolveFileDrag, buildFilePathInsertion } from './file-drag-model.mjs';
import { buildInsertion } from './file-reference-model.mjs';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { observeTaskHeaderLayout } from '../../../src/shared/task-header-layout.mjs';
import { filePanelBounds, normalizedFilePanelWidth, readFilePanelWidthPreference, resolveFilePanelWidth } from '../../../src/shared/file-panel-layout.mjs';
import { ArrowDown, Archive, ArchiveRestore, ArrowRight, ArrowUp, Check, CheckCheck, ChevronDown, ChevronRight, Code2, Database, Ellipsis, Folder, FolderOpen, Info, Keyboard, List, LoaderCircle, Monitor, Moon, PanelLeft, Plus, Search, Server, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, Square, SquarePlus, SquarePen, SquareTerminal, Sun, X, Zap } from 'lucide-react';
import { Terminal } from '@xterm/xterm';
import { ReferenceSidebar } from './ReferenceSidebar';
import { RailIcon } from './RailIcon';
import { ReferenceHome } from './ReferenceHome';
import { ProjectWorkspace, ProjectEditor } from './ProjectWorkspace';
import { ProjectTransfer } from './ProjectTransfer';
import { FileWorkspace } from './FileWorkspace';
import { BrowserWorkspace } from './BrowserWorkspace';
import { STORAGE_KEY as BROWSER_STORAGE, emptyTaskBrowser, openTab as openWebTab, closeTab as closeWebTab, recentSites as recentProjectSites, recordVisit as recordWebVisit, currentUrl as webUrl, tabTitle as webTitle, agentMarked, serialize as serializeBrowser, restore as restoreBrowser, projectProfiles as webProjectProfiles, deleteProfile as deleteWebProfile } from './browser-prototype-model.mjs';
import './browser.css';
import { Globe as M12Globe, PanelRightOpen as M12NewTab } from 'lucide-react';
import { preparePrototypeTaskClose, serializeWorkspaceStore } from './file-workspace-model.mjs';
import { IntegrationWorkspace } from './IntegrationWorkspace';
import { M13Workspace, useM13State } from './M13Workspace';
import { M14TaskArea, M14HomeModelPicker, carryHomeExtensions } from './M14TaskArea';
import { AGENTS as M14_AGENTS } from './m14-model.mjs';
import { M14RightPanel, DiffSurface } from './M14RightPanel';
import { initialM15Scenario, M15_TASK, M15BrowserSurface, M15TaskPreview, useM15Preview } from './M15BrowserPreview';
import { M16ScheduleSidebar, M16ScheduleWorkspace, useM16SchedulePreview } from './M16SchedulePreview';
import { ManualTerminal, ComposerChips, pasteToChips, addFilesToChips } from './M14Extras.jsx';
import { PanelBottom, PanelRight as PanelRightIcon } from 'lucide-react';
import './m14.css';
import { ArchivedTasksPanel, M14ProjectDeleteDialog } from './M14ReviewPanels';
import { M13AgentSettings } from './M13AgentSettings.jsx';
import { AGENTS, agentSnapshot, choosePermission, DEFAULT_PERMISSION, effectivePermission, homeAgents, launchBlock, permissionOptions, permissionSnapshot, pluginSnapshot, resumedTask } from './m13-model.mjs';
import { M13FullAccessConfirm, M13LaunchSettings, M13ResumeDialog, M13SessionPlugins, M13TaskInfo, M13ServiceFailurePreview } from './M13TaskDialogs.jsx';
import { ProjectPlugins } from './M13Pages.jsx';
import { Puzzle as M13Puzzle, MessageSquare } from 'lucide-react';
import { useIntegrationPreview, ProjectApplications, SessionApplications } from './IntegrationPackageUI';
import { APP_DEFINITIONS, integrationSnapshot, projectPackages, packageVersion, snapshotCurrent, sessionApplicationState } from './integration-model.mjs';
import { ProfileEditor, ImportProfilesDialog } from './ProfileEditor';
import { CapabilitiesPanel } from './CapabilitiesPanel';
import { ConfirmDialog } from './PreviewUI';
import { makeProject } from './preview-model.mjs';
import { useVoicePreview, textareaTarget, VoiceFeedback, VoiceSettings, VoiceDemoDialog } from './VoicePreview';
import { Mic, RotateCcw } from 'lucide-react';
import './parity.css';
import { ArrowLeft, Bot, Clock3, Download, GitBranch, History, House, LayoutGrid, Link2, Settings } from 'lucide-react';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

const PROJECTS = [{ id: 'ais', name: 'AIS', path: '/workspace/AIS', description: 'AI 应用平台' }, { id: 'smartdd', name: 'WillYou', path: '/workspace/SmartDD', description: '你的 AI 开发工作台' }];
const PROFILES = [{ id: 'cc-work', name: 'CC-work', runner: 'claude', command: '/usr/local/bin/claude', source: '本机配置', isDefault: true }, { id: 'cc-deepseek', name: 'CC-deepseek', runner: 'claude', command: '/usr/local/bin/claude', source: '自定义配置', isDefault: false }];
// M13 P0.16（审核 N01／N07）：示例任务带智能体快照与启动时的插件、连接快照（只在 M13 预览中使用；旧版预览忽略这两个字段）
const M13_SEED_AGENT = { agentId: 'rc-cc-login', agentName: 'Claude Code · 订阅', tool: 'claude', source: 'login', method: 'subscription', providerId: null, providerName: null, model: null, models: [], modelNames: [] };
const M13_SEED_PLUGINS = [{ id: 'mail', name: '邮件', version: '0.1.4', connections: [{ type: 'source', connectionId: 'mail-local' }] }, { id: 'browser', name: '浏览器', version: '0.1.4', connections: [] }, { id: 'zentao', name: '禅道', version: '1.0.0', connections: [{ type: 'zentao', connectionId: 'zt-company' }] }];
const TASKS = [
  { id: 'research', project: 'ais', title: '调研开发环境中的 Skill 与 Agent', time: '刚刚', status: 'running', profile: 'cc-work', agent: M13_SEED_AGENT, pluginSnapshot: M13_SEED_PLUGINS },
  { id: 'structure', project: 'ais', title: '梳理项目结构和关键模块', time: '2 小时前', status: 'stopped', profile: 'cc-work', agent: M13_SEED_AGENT, pluginSnapshot: M13_SEED_PLUGINS },
  { id: 'build', project: 'smartdd', title: '检查多平台安装包', time: '昨天', status: 'stopped', profile: 'cc-work', agent: M13_SEED_AGENT, pluginSnapshot: M13_SEED_PLUGINS.filter(p => p.id !== 'zentao') },
];
const SETTINGS = [['general', Settings, '常规', '个人'], ['appearance', Sun, '外观', '个人'], ['ai', ShieldCheck, 'AI 配置', '个人'], ['terminal', SquareTerminal, '终端', '个人'], ['voice', Mic, '语音输入', '个人'], ['shortcuts', Keyboard, '键盘快捷键', '个人'], ['skills', Zap, 'Skill 与 MCP', '集成'], ['about', Info, '关于 WillYou', '应用']];
const CLI = { claude: 'Claude Code', codex: 'Codex' };
const id = () => 'preview-' + Math.random().toString(36).slice(2, 9);
const terminalTheme = dark => ({ background: dark ? '#181818' : '#ffffff', foreground: dark ? '#e3e3e3' : '#242424', cursor: dark ? '#eee' : '#292929', selectionBackground: dark ? '#494949' : '#dce5ef', black: '#202020', red: '#db6464', green: dark ? '#81c995' : '#298448', yellow: dark ? '#e4bb74' : '#9a6a17', blue: dark ? '#91b8f0' : '#3669a3', magenta: dark ? '#ca9ee6' : '#9863b7', cyan: dark ? '#7bc4cb' : '#318a94', white: '#e4e4e4', brightBlack: '#858585' });

/** M11 R1.0 §3.5 synthetic preview (?m11Resume=1): same wording and confirm flow as the App's ResumeAdviceNotice. */
function ResumeAdvicePreview({ notify }) {
  const [visible, setVisible] = useState(() => new URLSearchParams(location.search).get('m11Resume') === '1');
  const [confirm, setConfirm] = useState(false);
  if (!visible) return null;
  return <>
    <div role="status" className="task-resume-advice" style={{display:'flex',alignItems:'center',gap:12,padding:'8px 16px',fontSize:13,borderBottom:'1px solid var(--border)',background:'var(--surface)'}}>
      <span style={{flex:1,minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>应用已更新（邮件），恢复会话后生效</span>
      <button type="button" className="button secondary" onClick={() => setConfirm(true)}><RotateCcw size={14} />恢复</button>
    </div>
    {confirm && <Dialog title="恢复会话" onClose={() => setConfirm(false)}>
      <p className="m10-modal-copy">恢复会结束当前终端进程并按原会话重新打开，对话上下文保留；如果 Agent 正在回复，当前回复会被中断。</p>
      <div className="dialog-footer"><button type="button" className="button secondary" onClick={() => setConfirm(false)}>取消</button><button type="button" className="button primary" onClick={() => { setConfirm(false); setVisible(false); notify('已按原会话恢复 · 合成演示'); }}>恢复</button></div>
    </Dialog>}
  </>;
}
function IconButton({ icon: Icon, label, onClick, className = '', ...props }) {
  return <button type="button" className={'icon-button ' + className} aria-label={label} title={label} onClick={onClick} {...props}><Icon size={17} strokeWidth={1.65} /></button>;
}
function Status({ children, tone = 'muted', dot = true }) {
  return <span className={'status ' + tone}>{dot && <span className="status-dot" />}{children}</span>;
}
function Dialog({ title, subtitle, children, onClose, className = '' }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current, before = document.activeElement; d.showModal(); return () => { const active = document.activeElement, restore = active === document.body || active === before || d.contains(active); d.close(); if (restore && before?.isConnected) before.focus(); }; }, []);
  return <dialog ref={ref} className={'dialog ' + className} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target !== event.currentTarget) return; const r = event.currentTarget.getBoundingClientRect(); if (event.clientX < r.left || event.clientX >= r.right || event.clientY < r.top || event.clientY >= r.bottom) onClose(); }} aria-label={title}>
    <div className="dialog-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><IconButton icon={X} label="关闭弹窗" onClick={onClose} /></div>{children}
  </dialog>;
}
function Toggle({ checked, onChange, label }) {
  return <button type="button" className={'toggle ' + (checked ? 'checked' : '')} role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}><span /></button>;
}
function SettingRow({ title, description, children }) {
  return <div className="setting-row"><div><h3>{title}</h3>{description && <p>{description}</p>}</div><div className="setting-control">{children}</div></div>;
}
function SettingsGroup({ title, children }) {
  return <section className="settings-group"><h2>{title}</h2><div className="settings-card">{children}</div></section>;
}
const terminalSessions = new Map();
// Read-only snapshot for isolated prototype acceptance; never exposes the live session.
export function terminalPreviewSnapshot(taskId) { const value = terminalSessions.get(taskId); return value ? { input: value.input, output: value.output, images: (value.images || []).map(image => ({ ...image })) } : null; }
export function TerminalPreview({ task, profile, project, dark, fontSize, fontFamily, voiceTarget, integrationReference, onIntegrationReferenceHandled, pathDelivery, imageDelivery, integrationData }) {
  const container = useRef(null), terminal = useRef(null), fitRef = useRef(null), running = useRef(task.status === 'running'), dropHandler = useRef(null);
  const [dropStatus, setDropStatus] = useState('');
  const pathTransport = useRef(pathDelivery), delivery = useRef(null); pathTransport.current = pathDelivery;
  const imageTransport = useRef(imageDelivery), imageReceiver = useRef(null); imageTransport.current = imageDelivery;
  const applicationContext = useRef(null);
  applicationContext.current = { data: integrationData, snapshot: task.integrationSnapshot, projectId: task.project };
  useEffect(() => { running.current = task.status === 'running'; delivery.current?.invalidate(); imageReceiver.current?.invalidate(); setDropStatus(''); }, [task.status]);
  useEffect(() => {
    let disposed = false;
    const t = new Terminal({ fontFamily: fontFamily || 'Menlo, monospace', fontSize, lineHeight: 1.45, cursorBlink: true, theme: terminalTheme(dark), convertEol: true, scrollback: 600 });
    const fit = new FitAddon(); t.loadAddon(fit); t.open(container.current); terminal.current = t; fitRef.current = fit;
    const fitNow = () => { if (!disposed && container.current?.clientWidth && container.current?.clientHeight) { fit.fit(); t.refresh(0, t.rows - 1); } };
    fitNow();
    const observer = new ResizeObserver(fitNow); observer.observe(container.current); const timer = setTimeout(fitNow, 60);
    const ptyId = task.ptyId ?? task.id;
    const session = terminalSessions.get(ptyId) || { output: '', input: '' };
    terminalSessions.set(ptyId, session);
    const refreshOutput = () => { if (!disposed) { t.scrollToBottom(); t.refresh(0, t.rows - 1); } };
    const write = text => { session.output = (session.output + text).slice(-200000); t.write(text, refreshOutput); };
    const writeln = text => write(text + '\r\n');
    if (session.output) t.write(session.output, refreshOutput);
    else {
    writeln('\x1b[1m' + CLI[profile?.runner ?? 'claude'] + '\x1b[0m  \x1b[90m· ' + (profile?.name ?? 'CC-work') + '\x1b[0m');
    writeln('\x1b[90m' + project.path + '\x1b[0m\r\n');
    writeln('\x1b[90mM6 界面预览 · 本地演示终端，未连接模型、数据库或服务器\x1b[0m\r\n');
    writeln('\x1b[1m❯ ' + task.title + '\x1b[0m\r\n');
    writeln('\x1b[32m●\x1b[0m 我会先核对项目目录，再梳理相关配置。');
    writeln('  本页展示终端的排版、颜色和输入体验。\r\n');
    writeln('\x1b[90m  项目       \x1b[0m' + project.name);
    writeln('\x1b[90m  ' + (profile?.label === '智能体' ? '智能体     ' : 'AI 配置    ') + '\x1b[0m' + (profile?.name ?? 'CC-work'));
    if (profile?.model) writeln('\x1b[90m  模型       \x1b[0m' + profile.model);
    writeln('\x1b[90m  能力       \x1b[0m数据库诊断 · SSH');
    writeln('\x1b[90m  工作模式   \x1b[0m只读调研\r\n');
    writeln('\x1b[32m✓\x1b[0m 演示界面已准备好。');
    writeln('\x1b[90m  可输入 help、pwd、apps、status 或 clear，试试终端交互。\x1b[0m\r\n');
    write('\x1b[1m❯\x1b[0m ');
    }
    let input = session.input;
    // Read-only P-layer observation; it cannot inject input or mutate a session.
    const observePreview = event => { if (event.detail?.taskId === task.id) window.dispatchEvent(new CustomEvent('m10:terminal-preview-state', {detail:{requestId:event.detail.requestId,taskId:task.id,ptyId,input,output:session.output}})); };
    window.addEventListener('m10:terminal-preview-observe',observePreview);
    voiceTarget.current = {
      available: () => !!container.current?.isConnected && running.current,
      focus: () => t.focus(),
      insert: text => { input += text; session.input = input; write(text); },
      insertReference: (text, requestId) => { if (session.integrationRequest === requestId) return true; if (!running.current || !text || /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(text)) return false; const addition = (input && !/\s$/.test(input) ? ' ' : '') + text; input += addition; session.input = input; session.integrationRequest = requestId; write(addition); t.focus(); return true; },
    };
    // 合成演示只插入、不回车；生产使用独立主进程通道。默认ptyId=taskId，显式ptyId区分原型终端代次。
    const reply = detail => window.dispatchEvent(new CustomEvent('m9:terminal-insert-result', { detail }));
    const onInsert = event => {
      const d = event.detail; if (d?.taskId !== task.id) return;
      const r = buildInsertion({ text: d.text, bracketedPaste: !!session.bracketed, ptyId, taskId: task.id, owners: new Map([[ptyId, task.id]]), running: running.current ? new Set([task.id]) : new Set() });
      if (!r.ok) return reply({ requestId: d.requestId, ok: false, error: r.error });
      const shown = session.bracketed ? r.data.slice(6, -6).replace(/\r/g, '\n') : r.data;
      input += shown; session.input = input; write(shown);
      t.focus(); reply({ requestId: d.requestId, ok: true, mode: r.mode, collapsed: r.collapsed, sanitized: r.sanitized, removed: r.removed });
    };
    const pathSession = createPathPreviewDelivery({ available: () => !disposed && running.current, accept: data => { input += data; session.input = input; write(data); t.focus(); }, status: setDropStatus, transport: request => pathTransport.current ? pathTransport.current(request) : { state: request.accept() ? 'inserted' : 'failed', message: '任务未运行，文件路径未放入；请先恢复终端。' } }); delivery.current = pathSession; setDropStatus('');
    const imageGates = new Map();
    const releaseImages = () => { for (const release of [...imageGates.values()]) release(true); };
    const imageSession = createImagePreviewDelivery({ available: () => !disposed && running.current && !!container.current?.isConnected,
      accept: image => {
        // A separate synthetic payload record is retained with the task draft.
        // The visible token never substitutes for the image catalog identity.
        session.images = [...(session.images || []), image];
        const token = '[Image ' + session.images.length + ']'; input += token; session.input = input; write(token); t.focus();
      }, transport: request => {
        if (imageTransport.current) return imageTransport.current(request);
        if (request.behavior === 'reject') return { state: 'failed', message: '图片准备被示例适配器拒绝，已有输入和图片保留。' };
        if (request.behavior === 'pending') return new Promise(resolve => {
          const release = failed => { imageGates.delete(request.requestId); request.signal?.removeEventListener('abort', abort); resolve(failed ? { state: 'failed' } : { state: request.accept() ? 'inserted' : 'failed' }); };
          const abort = () => release(true); imageGates.set(request.requestId, release); request.signal?.addEventListener('abort', abort, { once: true });
          if (request.signal?.aborted) release(true);
        });
        return { state: request.accept() ? 'inserted' : 'failed' };
      } });
    imageReceiver.current = { invalidate() { imageSession.invalidate(); releaseImages(); } };
    const onImageInsert = event => {
      const request = event.detail;
      if (request?.taskId !== task.id || request.ptyId !== ptyId || request.handled) return;
      request.handled = true; void imageSession.insert(request);
    };
    const onImageComplete = event => { if (!event.detail?.taskId || event.detail.taskId === task.id) imageGates.get(event.detail?.requestId)?.(!!event.detail.failed); };
    window.addEventListener('m9:terminal-image-insert', onImageInsert);
    window.addEventListener('m9:terminal-image-complete', onImageComplete);
    const onFileContext = event => { if (event.detail?.taskId === task.id) { pathSession.invalidate(); imageReceiver.current?.invalidate(); setDropStatus(''); } };
    window.addEventListener('m9:file-context-invalidated', onFileContext);
    dropHandler.current = event => {
      event.preventDefault();
      const file = resolveFileDrag(event.dataTransfer.getData(FILE_DRAG_TYPE), task.id, ptyId);
      if (!file.ok) { setDropStatus(['cancelled-drag', 'foreign-task'].includes(file.error) ? '拖动来源或目标已改变，请重新拖动' : '无法放入：拖放文件不属于当前会话或已失效。'); return; }
      const result = buildFilePathInsertion({ path: file.path, existingInput: input, ptyId, taskId: task.id, owners: new Map([[ptyId, task.id]]), running: running.current ? new Set([task.id]) : new Set() });
      if (!result.ok) { setDropStatus(result.error === 'task-not-running' ? '任务未运行，文件路径未放入；请先恢复终端。' : '文件路径无法安全放入，未修改终端输入。'); return; }
      void pathSession.insert(task.id, result.data);
    };
    const onConfig = event => { if (event.detail?.taskId === task.id) session.bracketed = !!event.detail.bracketed; };
    window.addEventListener('m9:terminal-insert', onInsert); window.addEventListener('m9:terminal-config', onConfig);
    const onData = t.onData(data => {
      if (!running.current) return;
      if (data.startsWith('\x1b')) return;
      for (const ch of data) {
        if (ch === '\r') {
          writeln(''); const command = input.trim(); input = '';
          if (command === 'clear') { t.reset(); session.output = ''; }
          else if (command === 'pwd') writeln(project.path);
          else if (command === 'status') writeln('\x1b[32m预览就绪\x1b[0m · 没有启动真实 CLI 或外部连接。');
          else if (command === 'apps') {
            const context = applicationContext.current;
            const bundles = context.snapshot?.packages || [];
            writeln('应用与 Skill · 合成演示');
            if (!bundles.length) writeln(context.snapshot ? '本会话未选用应用；不自动新增。' : '历史能力未知；未自动补入应用。');
            for (const bundle of bundles) {
              const app = APP_DEFINITIONS.find(a => a.id === bundle.id);
              const status = sessionApplicationState(context.snapshot, context.data, context.projectId, bundle.id);
              writeln(app.name + ' · 会话固定 v' + bundle.version + ' · ' + status.label);
              writeln('  文件准备：模拟；Agent发现和实际调用：未验证');
              writeln('  Skill: ' + app.skills.map(s => s.name).join(' · '));
              writeln('  工具: ' + bundle.tools.join(', '));
            }
          }
          else if (command === 'help') writeln('help  帮助    pwd  项目路径    apps  应用与 Skill    status  预览状态    clear  清屏');
          else if (command) {
            writeln('\x1b[90m已收到演示输入。这里没有运行真实 CLI，也不会修改文件。\x1b[0m');
          }
          write('\r\n\x1b[1m❯\x1b[0m ');
        } else if (ch === '\u007f') { if (input.length) { input = input.slice(0, -1); write('\b \b'); } }
        else if (ch === '\u0003') { input = ''; write('^C\r\n❯ '); }
        else if (ch >= ' ') { input += ch; write(ch); }
      }
      // Keep the shared session model current for typed input as well as
      // path/reference delivery and remount restoration.
      session.input = input;
    });
    return () => { window.removeEventListener('m10:terminal-preview-observe',observePreview); window.removeEventListener('m9:terminal-insert', onInsert); window.removeEventListener('m9:terminal-config', onConfig); window.removeEventListener('m9:terminal-image-insert', onImageInsert); window.removeEventListener('m9:terminal-image-complete', onImageComplete); disposed = true; imageSession.dispose(); releaseImages(); imageReceiver.current = null; window.removeEventListener('m9:file-context-invalidated', onFileContext); pathSession.dispose(); if (delivery.current === pathSession) delivery.current = null; dropHandler.current = null; session.input = input; clearTimeout(timer); observer.disconnect(); onData.dispose(); t.dispose(); voiceTarget.current = null; terminal.current = null; fitRef.current = null; };
  }, [task.id, task.ptyId]);
  useEffect(() => {
    if (integrationReference?.taskId !== task.id || integrationReference.ptyId && integrationReference.ptyId !== (task.ptyId ?? task.id)) return;
    const ok = voiceTarget.current?.insertReference?.(integrationReference.text, integrationReference.requestId) || false;
    onIntegrationReferenceHandled?.(ok);
  }, [integrationReference?.requestId]);
  useEffect(() => { if (terminal.current) terminal.current.options.theme = terminalTheme(dark); }, [dark]);
  useEffect(() => { if (terminal.current) { if (terminal.current.options.fontSize !== fontSize) terminal.current.options.fontSize = fontSize; const family = fontFamily || 'Menlo, monospace'; if (terminal.current.options.fontFamily !== family) terminal.current.options.fontFamily = family; fitRef.current?.fit(); } }, [fontSize, fontFamily]);
  return <div className="terminal-stage" onDragOver={event => { if (event.dataTransfer.types.includes(FILE_DRAG_TYPE)) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } }} onDrop={event => { if (event.dataTransfer.types.includes(FILE_DRAG_TYPE)) dropHandler.current?.(event); }}><div ref={container} className="terminal-mount" aria-label="演示终端，可输入 help、pwd、apps、status、clear" />
    {dropStatus && <div className="terminal-drop-notice" role="status" style={{position:'absolute',bottom:8,left:12,right:12,padding:'6px 10px',fontSize:12,background:'var(--surface)',color:'var(--secondary)',borderRadius:6,pointerEvents:'none'}}>{dropStatus}</div>}
    {!task.archived && task.status !== 'running' && <div className="terminal-paused"><Square size={13} />任务已停止，在右上角更多菜单中选择“恢复”继续预览</div>}</div>;
}

export function App() {
  const searchParams = new URLSearchParams(location.search);
  const preview = searchParams.get('preview');
  const m15Preview = preview === 'm15';
  const m16Preview = preview === 'm16';
  const m15Initial = initialM15Scenario(location.search);
  const m15StartsInBrowser = m15Preview && m15Initial !== 'open';
  const m15 = useM15Preview(m15Initial);
  const [preparationPreview,setPreparationPreview]=useState(() => new URLSearchParams(location.search).get("m10Preparation") === "waiting");
  const [route, setRoute] = useState(location.hash.slice(1) || (m16Preview ? 'scheduled' : m15Preview ? 'task/' + M15_TASK : preview === 'm13' ? 'm13/plugins' : preview === 'm10' ? 'apps' : ['m9', 'm12', 'm14'].includes(preview) ? 'task/build' : 'home'));
  const voice = useVoicePreview(route), terminalVoiceTarget = useRef(null);
  const integration = useIntegrationPreview();
  const [integrationProjectId, setIntegrationProjectId] = useState('ais');
  const reviewProjects = new URLSearchParams(location.search).get('preview') === 'm14' ? [{ id: 'archive-review', name: '发布归档', path: '/workspace/release', archived: true }] : [];
  const [projects, setProjects] = useState(() => [...PROJECTS, ...reviewProjects].map(p => ({ ...makeProject(p, true), archived: !!p.archived }))), [profiles, setProfiles] = useState(PROFILES), [tasks, setTasks] = useState(() => TASKS.map(t => ({ ...t, firstMessage: t.title, ...(m16Preview ? { cwd: PROJECTS.find(p => p.id === t.project)?.path } : {}) })).concat(new URLSearchParams(location.search).get('preview') === 'm14' ? [
    { ...TASKS[0], id: 'archive-demo', title: '核对多平台构建说明', runner: 'codex', project: PROJECTS[0].id, archived: true, status: 'stopped', worktree: '/Users/demo/.willyou/worktrees/smartdd-a1b2c3/main_willyou_build-check' },
    { ...TASKS[0], id: 'archive-demo-child', parentId: 'archive-demo', title: '子任务：检查架构声明', runner: 'claude', project: PROJECTS[0].id, archived: true, status: 'stopped' },
    { ...TASKS[0], id: 'archive-demo-other', title: '整理启动检查结果', runner: 'claude', project: 'archive-review', archived: true, status: 'stopped', worktree: '/Users/demo/.willyou/worktrees/release-a1b2c3/main_willyou_launch-check' },
  ] : [], m15Preview ? [{ ...TASKS[2], id: M15_TASK, title: '核对十一月报表', runner: 'codex' }] : []));
  const m16 = useM16SchedulePreview(projects, tasks, m16Preview ? searchParams.get('m16') : '', m16Preview);
  const [projectId, setProjectId] = useState('smartdd'), [profileId, setProfileId] = useState('cc-work'), [homeInputs, setHomeInputs] = useState({});
  const prompt = homeInputs[projectId] || '';
  const setPrompt = value => setHomeInputs(current => ({ ...current, [projectId]: typeof value === 'function' ? value(current[projectId] || '') : value }));
  const [fileWorkspace, setFileWorkspace] = useState(['m9', 'm12', 'm15'].includes(preview));
  // M12 browser prototype: web tabs are task-scoped (D8); only addresses persist (R01.9).
  const m12Preview = new URLSearchParams(location.search).get('preview') === 'm12';
  // M14：统一任务区原型（?preview=m14）。中央终端换成时间线；右侧文件／浏览器沿用既有组件，经可选属性接收消息链接。
  const m14Preview = preview === 'm14' || m15Preview;
  const [m14Open, setM14Open] = useState(null), [m14Terminal, setM14Terminal] = useState(false), [m14Status, setM14Status] = useState(null);
  // M14 右侧统一面板（用户 2026-11-16 确认）：已打开的面板、当前面板、最大化、差异内容
  const [m14Surfaces, setM14Surfaces] = useState(m15StartsInBrowser ? ['files', 'browser'] : ['files']), [m14Active, setM14Active] = useState(m15StartsInBrowser ? 'browser' : 'files'), [m14HomeChips, setM14HomeChips] = useState([]), [m14HomeSel, setM14HomeSel] = useState(null), [m14Child, setM14Child] = useState(null), [m14Max, setM14Max] = useState(false), [m14Diffs, setM14Diffs] = useState({});
  // M14 侧栏任务状态（R02）：当前任务取演示状态；其余示例任务为固定演示值
  const m14Show = surface => { if (task?.archived && surface !== 'diff') return; if (m14Home && !['files', 'terminal'].includes(surface)) return; setFileWorkspace(true); setM14Surfaces(list => list.includes(surface) ? list : [...list, surface]); setM14Active(surface); };
  const m14SidebarStatus = t => t.id === M15_TASK ? m15.status : t.id === taskId ? m14Status : ({ research: { kind: 'running', label: '工作中 2 分' }, structure: { kind: 'waiting', label: '等待批准' }, build: { kind: 'done', label: '已完成', unread: true } })[t.id] ?? null;
  const [browserByTask, setBrowserByTask] = useState(() => { let saved = {}; try { saved = restoreBrowser(JSON.parse(localStorage.getItem(BROWSER_STORAGE) || '{}')); } catch { saved = {}; } if (m12Preview && !saved.build?.tabs.length) saved.build = openWebTab(emptyTaskBrowser(), 'https://qa.example.test/'); return saved; });
  const newWebTabRef = useRef(null);
  const [webShown, setWebShown] = useState(() => (m12Preview ? { build: true } : {}));
  // Login profiles are project-scoped (O10); stored metadata only (labels, hosts, decisions), never cookies or passwords.
  const [webProfiles, setWebProfiles] = useState(() => { try { return JSON.parse(localStorage.getItem('willyou-m12-prototype-profiles-v1') || '{}') || {}; } catch { return {}; } });
  const [webSettings, setWebSettings] = useState({ engine: 'bing', identity: 'clean', pendingIdentity: null });
  useEffect(() => { try { localStorage.setItem('willyou-m12-prototype-profiles-v1', JSON.stringify(webProfiles)); } catch { /* keep in memory */ } }, [webProfiles]);
  const [webVisits, setWebVisits] = useState(() => { try { return JSON.parse(localStorage.getItem('willyou-m12-prototype-visits-v1') || '{}') || {}; } catch { return {}; } });
  useEffect(() => { try { localStorage.setItem('willyou-m12-prototype-visits-v1', JSON.stringify(webVisits)); } catch { /* keep in memory */ } }, [webVisits]);
  const [, setBrowserTick] = useState(0);
  useEffect(() => { try { localStorage.setItem(BROWSER_STORAGE, JSON.stringify(serializeBrowser(browserByTask))); } catch { /* storage unavailable: keep in memory */ } }, [browserByTask]);
  useEffect(() => { if (!Object.values(browserByTask).some(item => item.agent)) return undefined; const timer = setInterval(() => setBrowserTick(value => value + 1), 1000); return () => clearInterval(timer); }, [browserByTask]);
  const fileFrame = useRef(null), fileArea = useRef(null);
  const taskHeaderRef = useRef(null);
  const [m14PanelHeader, setM14PanelHeader] = useState(null);
  const [taskHeaderLayout, setTaskHeaderLayout] = useState('default');
  const [fileAvailable, setFileAvailable] = useState(1000), [filePreference, setFilePreference] = useState(() => readFilePanelWidthPreference(localStorage.getItem('willyou-m9-prototype-panel-width')));
  const [directoryPreference, setDirectoryPreference] = useState(() => readFilePanelWidthPreference(localStorage.getItem('willyou-m14-prototype-directory-width'), true));
  const [theme, setTheme] = useState(searchParams.get('theme') === 'light' || ['m9', 'm10', 'm12', 'm13'].includes(preview) || ((m15Preview || m16Preview) && !searchParams.has('theme')) ? 'light' : 'dark'), [fontSize, setFontSize] = useState(13), [collapsed, setCollapsed] = useState(false), [sidebarWidth, setSidebarWidth] = useState(240);
  const [integrationReference, setIntegrationReference] = useState(null);
  const [settingsSearch, setSettingsSearch] = useState('');
  const [searchProject, setSearchProject] = useState('all'), [searchIndex, setSearchIndex] = useState(0);
  const [dirId, setDirId] = useState(null);
  const [fontFamily, setFontFamily] = useState('Menlo, Monaco, monospace');
  const [diagnostics, setDiagnostics] = useState(false), [launchError, setLaunchError] = useState(''), [launchFix, setLaunchFix] = useState(null);
  const [closedProjects, setClosedProjects] = useState([]), [popover, setPopover] = useState(null), [modal, setModal] = useState(() => new URLSearchParams(location.search).get('preview') === 'm8' ? { type: 'project-transfer', mode: 'import' } : null), [search, setSearch] = useState('');
  const [lastProjectPackage, setLastProjectPackage] = useState(null);
  const [toastActions, setToastActions] = useState(null);
  const [toast, setToast] = useState(''), [detecting, setDetecting] = useState(false), [testing, setTesting] = useState(null), [tested, setTested] = useState([]);
  const [capabilities, setCapabilities] = useState({ db: true, ssh: true, mcp: true });
  const [systemDark, setSystemDark] = useState(matchMedia('(prefers-color-scheme: dark)').matches);
  const homeInput = useRef(null), toastTimer = useRef(null);
  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  const project = projects.find(p => p.id === projectId && !p.archived) ?? projects.find(p => !p.archived) ?? { id: '', name: '选择项目', path: '', dirs: [], capabilities: {} };
  // M13（审核 P01）：M13 预览开启后，首页运行配置选择读取 M13 共享状态中的运行配置，离开 M13 区域不丢失。
  const m13 = useM13State();
  const [m13Active, setM13Active] = useState(() => ['m13', 'm14'].includes(new URLSearchParams(location.search).get('preview')) || location.hash.startsWith('#m13'));
  const [m13ProfileId, setM13ProfileId] = useState(null);
  // P0.17 智能体权限（需求补记 8）：首页记住上次选择（原型只存内存），默认请求批准；第一次选完全访问需确认，确认后记住
  const [m13Permission, setM13Permission] = useState(DEFAULT_PERMISSION), [m13FullConfirmed, setM13FullConfirmed] = useState(false);
  const m13Profiles = homeAgents(m13.configs, m13.tools).map(c => { const prov = m13.providers.find(x => x.id === c.provider); return { id: c.id, name: c.name, runner: c.tool, isDefault: !!c.default, agentIcon: { tool: c.tool, legacy: !!c.legacy, provider: prov ? { catalog: prov.catalog, name: prov.name } : null } }; }); // P0.12：首页只列打开“首页显示”、未退出登录且工具已安装的智能体
  const homeProfiles = m13Active ? m13Profiles : profiles;
  const profile = m13Active ? (m13Profiles.find(p => p.id === m13ProfileId) ?? m13Profiles.find(p => p.isDefault) ?? m13Profiles[0]) : (profiles.find(p => p.id === profileId) ?? profiles.find(p => p.isDefault) ?? profiles[0]);
  // M14 首页：权限列表与快照跟随 M14 选择的执行器（评审 RR05）
  const m13Tool = (m14Preview && m14HomeSel ? M14_AGENTS.find(a => a.id === m14HomeSel.agent)?.tool : null) || profile?.runner || 'claude';
  useEffect(() => { setLaunchFix(null); if (m13Active) setLaunchError(''); }, [m13ProfileId]); // 改选智能体后清掉上一次的预检提示
  const pickPermission = id => { const r = choosePermission(id, m13FullConfirmed); if (r.needConfirm) setModal({ type: 'm13-full-access' }); else setM13Permission(r.selected); };
  const dir = project.dirs.find(d => d.id === dirId) ?? project.dirs.find(d => d.isDefault) ?? project.dirs[0];
  const taskId = route.startsWith('task/') ? route.split('/')[1] : null, task = tasks.find(t => t.id === taskId);
  useLayoutEffect(() => observeTaskHeaderLayout(taskHeaderRef.current, setTaskHeaderLayout), [taskId]);
  const isSettings = route.startsWith('settings'), section = route.split('/')[1] || 'ai';
  const isProject = route.startsWith('project/'), projectTab = route.split('/')[2] || 'overview';
  const isApps = route === 'apps' || route.startsWith('apps/');
  const isM13 = route === 'm13' || route.startsWith('m13/');
  useEffect(() => { if (isM13) setM13Active(true); }, [isM13]);
  // M13 P0.7：智能体在“设置 › 智能体”（替代 AI 配置），设置中的“Skill 与 MCP”移除、统一到“自定义 › 技能”；旧地址自动跳转。
  const settingsItems = m14Preview ? [['archived-tasks', Archive, '已归档任务', '个人'], ...SETTINGS.filter(s => s[0] !== 'skills').map(s => s[0] === 'about' ? ['about', Info, '关于 WillYou', 'WillYou'] : s)] : m13Active ? SETTINGS.filter(s => s[0] !== 'skills').map(s => s[0] === 'ai' ? ['ai', Bot, '智能体', '个人'] : s[0] === 'about' ? ['about', Info, '关于 WillYou', 'WillYou'] : s) : SETTINGS;
  useEffect(() => { if (!m13Active) return; if (route.startsWith('m13/ai')) nav(route.replace('m13/ai', 'settings/ai')); else if (route.startsWith('settings/skills')) nav('m13/capabilities'); else if (/^project\/[^/]+\/skills/.test(route)) nav(route.replace(/\/skills.*$/, '')); }, [route, m13Active]);
  const storeFileWidth = (width, available = fileAvailable, directoryOnly = false) => {
    const next = normalizedFilePanelWidth(width, available, directoryOnly);
    if (!next) return;
    if (directoryOnly) setDirectoryPreference(next);
    else setFilePreference(next);
    localStorage.setItem(directoryOnly ? 'willyou-m14-prototype-directory-width' : 'willyou-m9-prototype-panel-width', String(next.value));
  };
  const directoryOnlyShown = () => Boolean(fileFrame.current?.querySelector('.m14-rp-surface:not([hidden]) .fw-directory-only'));
  useEffect(() => {
    const frame = fileFrame.current, area = fileArea.current; if (!frame || !area) return;
    const measure = () => { const available = frame.getBoundingClientRect().right - parseFloat(getComputedStyle(frame).paddingRight || '0') - area.getBoundingClientRect().left; if (available > 0) { setFileAvailable(available); if (task && fileWorkspace && filePreference.unit === 'pixels') storeFileWidth(filePreference.value, available); } };
    measure(); const observer = new ResizeObserver(measure); observer.observe(frame); observer.observe(area); return () => observer.disconnect();
  }, [task?.id, fileWorkspace, collapsed, sidebarWidth, filePreference.unit]);
  const fileWidth = resolveFilePanelWidth(filePreference, fileAvailable), fileBounds = filePanelBounds(fileAvailable);
  const directoryWidth = resolveFilePanelWidth(directoryPreference, fileAvailable, true);
  const lastIntegrationTask = useRef(null);
  useEffect(() => { if (taskId) lastIntegrationTask.current = taskId; }, [taskId]);
  const activeProject = projects.find(p => p.id === route.split('/')[1]) ?? project, taskProject = projects.find(p => p.id === task?.project) ?? { name: '未关联项目', path: task?.cwd || '/workspace', capabilities: {} };
  const m14Home = m14Preview && route === 'home';
  const homeProject = projects.find(p => p.id === projectId) || projects[0];
  const homeTask = { id: 'new-' + (homeProject?.id ?? 'x'), project: homeProject?.id, title: '新任务', status: 'stopped', time: '', archived: false };
  // 进入子任务视图时右侧切到子任务工作目录（评审 RV07，用户 2026-11-16 决定）；文件区按任务身份（主任务／子任务）分别挂载
  const childWs = task && m14Preview && m14Child?.branch ? { id: task.id + ':' + m14Child.id, branch: m14Child.branch, title: m14Child.title, path: '/Users/demo/.willyou/worktrees/smartdd-a1b2c3/' + m14Child.branch } : null;
  const removeM14Surface = surface => {
    const next = m14Surfaces.filter(item => item !== surface);
    setM14Surfaces(next);
    if (m14ActiveEff === surface) setM14Active(next.at(-1) ?? null);
  };
  const m15Task = m15Preview && task?.id === M15_TASK && !task.archived;
  const m15RegisterBrowser = () => setM14Surfaces(list => list.includes('browser') ? list : [...list, 'browser']);
  const m15SelectScene = scene => {
    m15.switchScene(scene);
    if (scene === 'open') { removeM14Surface('browser'); m14Show('files'); }
    else m14Show('browser');
  };
  const m15CloseTab = () => { m15.close(); removeM14Surface('browser'); };
  const hideRightPanel = () => {
    if (m15Task) m15.setViewChanged();
    setM14Max(false);
    setFileWorkspace(false);
  };
  const invalidateM15Presentation = m15.setViewChanged;
  useEffect(() => { if (m15Preview) invalidateM15Presentation(); }, [route, m15Preview, invalidateM15Presentation]);
  const m14PanelKey = childWs ? childWs.id : task?.id;
  const panelTask = task ? (childWs ? { ...task, id: childWs.id, cwd: childWs.path, title: childWs.title } : task) : (m14Home ? homeTask : null), panelProject = task ? (childWs ? { ...taskProject, name: '工作副本 · ' + childWs.branch.split('_willyou_')[1], path: childWs.path } : taskProject) : homeProject;
  const m14Visible = task?.archived ? m14Surfaces.filter(x => x === 'diff') : m14Home ? m14Surfaces.filter(x => x === 'files' || x === 'terminal') : m14Surfaces;
  const m14ActiveEff = m14Visible.includes(m14Active) ? m14Active : (m14Visible.at(-1) ?? null);
  const nav = next => {
    if (m14Preview && next === 'home') { setFileWorkspace(false); setM14Max(false); }
    location.hash = next; setRoute(next); setPopover(null);
  };
  const updateProject = value => setProjects(old => old.map(p => p.id === value.id ? value : p));
  const deleteProject = key => { setProjects(old => old.filter(p => p.id !== key)); setTasks(old => m14Preview ? old.filter(t => t.project !== key) : old.map(t => t.project === key ? { ...t, project: null } : t)); if (projectId === key) setProjectId(''); nav('home'); };
  const notify = (message, actions = null) => { setToastActions(actions); clearTimeout(toastTimer.current); setToast(message); toastTimer.current = setTimeout(() => setToast(''), 3500); };
  const stopApplicationTasks = ids => setTasks(old => old.map(t => ids.includes(t.id) ? { ...t, status: 'stopped' } : t));
  const newApplicationTask = (selectedProject, summary = '') => { setProjectId(selectedProject); if(summary)setHomeInputs(current => ({...current,[selectedProject]:(current[selectedProject]?current[selectedProject]+'\n':'')+summary})); nav('home'); };
  const useApplicationPrompt = (text, selectedProject, appId) => {
    const eligible = tasks.filter(t => t.project === selectedProject && t.status === 'running' && !t.archived);
    const target = eligible.find(t => t.id === lastIntegrationTask.current) || (eligible.length === 1 ? eligible[0] : null);
    if (!target) {
      if (eligible.length) return notify('请先打开目标终端，再从应用中使用示例。');
      newApplicationTask(selectedProject,text);
      return notify('已填入新任务输入，请选择配置后手动开始。');
    }
    setFileWorkspace(false); nav('task/' + target.id);
    if (!snapshotCurrent(target.integrationSnapshot, integration.data, selectedProject) || appId && !target.integrationSnapshot.packages.some(p => p.id === appId)) return setModal({ type: 'session-apps', prompt: text });
    setIntegrationReference({ taskId: target.id, text, requestId: id() });
  };
  const archiveTask = (item, archived) => {
    setTasks(old => old.map(t => (t.id === item.id || m14Preview && t.parentId === item.id) ? { ...t, archived, status: 'stopped', archivedAt: archived ? new Date().toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : null } : t));
    if (archived && taskId === item.id) { if (item.project) setProjectId(item.project); nav('home'); }
    setModal(null);
    notify(archived ? (m14Preview ? '已归档' : '会话已归档') : '已取消归档', archived ? { undo: () => archiveTask(item, false), view: () => nav('task/' + item.id) } : null);
  };
  const requestArchive = item => {
    if (m14Preview && !item.archived && item.status === 'running') return notify('请待任务收口后再归档');
    if (!item.archived && item.status === 'running') setModal({ type: 'archive-task', task: item });
    else archiveTask(item, !item.archived);
  };
  const closeSession = (item, action = 'save') => {
    let outcome;
    try {
      window.dispatchEvent(new CustomEvent('m9:prepare-session-close', { detail: { taskId: item.id, action, reply: value => { outcome = value; } } }));
      if (!outcome) {
        const store = JSON.parse(localStorage.getItem('willyou-m9-prototype-v1') || '{}');
        outcome = preparePrototypeTaskClose(store, item.id, action);
        localStorage.setItem('willyou-m9-prototype-v1', JSON.stringify(serializeWorkspaceStore(outcome.store)));
      }
      if (!outcome.ready) { setModal({ type: 'close-task', task: item, error: outcome.message, canDiscard: outcome.canDiscard }); return; }
      setTasks(old => old.map(t => t.id === item.id ? { ...t, status: 'stopped' } : t));
      setModal(null);
      if (taskId === item.id) { if (item.project) setProjectId(item.project); nav('home'); }
    } catch {
      setModal({ type: 'close-task', task: item, error: '示例文件状态未保存，原会话仍保留。' });
    }
  };
  useEffect(() => {
    const changed = () => setRoute(location.hash.slice(1) || 'home');
    const key = e => {
      if (e.defaultPrevented || e.isComposing || e.target.closest('[role=dialog], [role=menu]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(''); setModal({ type: 'search' }); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); nav('home'); }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'b' && newWebTabRef.current) { e.preventDefault(); newWebTabRef.current(); }
      if (e.key === 'Escape') setPopover(null);
    };
    window.addEventListener('hashchange', changed); window.addEventListener('keydown', key);
    const media = matchMedia('(prefers-color-scheme: dark)'), sync = e => setSystemDark(e.matches); media.addEventListener('change', sync);
    return () => { window.removeEventListener('hashchange', changed); window.removeEventListener('keydown', key); media.removeEventListener('change', sync); clearTimeout(toastTimer.current); };
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  const createTask = (goalMode = false) => {
    if (!project.id || !dir?.available || !profile) { setLaunchError(!project.id ? '请先添加并选择项目' : !dir?.available ? '请先添加可用的代码目录' : m13Active ? '请先新建智能体' : '请先添加 AI 配置'); return; }
    // M14 首页：同一份选择驱动预检、运行身份、快照与权限（复核 RR05）；附件未就绪不创建任务、不清空（复核 RR06）
    const m14Sel = m14Preview ? (m14HomeSel ?? { agent: 'cc-sub', model: 'default', effort: '中' }) : null;
    const m14Agent = m14Sel && M14_AGENTS.find(a => a.id === m14Sel.agent);
    const goalCommand = m14Preview && /^\/goal(?:\s+([\s\S]*))?$/.exec(prompt.trim());
    const objective = goalCommand ? (goalCommand[1] ?? '').trim() : goalMode ? prompt.trim() : undefined;
    if (objective !== undefined && (!m14Agent?.caps?.goal || !objective || objective.length > 4000
      || (goalCommand && objective === 'clear') || m14HomeChips.length)) {
      setLaunchError(!m14Agent?.caps?.goal ? '当前执行器的目标不可用'
        : m14HomeChips.length ? '目标不能带附件，附件已保留' : '请输入有效目标和可验证的完成条件');
      return;
    }
    if (m14Agent?.status?.kind === 'unavailable' || m14Agent?.status?.kind === 'notready') { setLaunchError(`${m14Agent.name}${m14Agent.status.label}：${m14Agent.status.reason}`); setLaunchFix({ label: '管理智能体', route: 'settings/ai/configs' }); return; }
    if (m14Preview) { const notReady = m14HomeChips.filter(c => c.state === 'preparing' || c.state === 'failed'); if (notReady.length) { setLaunchError(notReady.some(c => c.state === 'failed') ? '有附件准备失败：重试或移除后再开始任务' : '附件还在准备中，准备好后再开始任务'); setLaunchFix(null); return; } }
    // 审核 Q03：新建与恢复共用启动预检，供应商缺 Key／已删除时不创建运行中任务
    const block = !m14Preview && m13Active && launchBlock(m13.configs.find(c => c.id === profile.id), m13.providers);
    if (block) { setLaunchError(block.reason); setLaunchFix(block.providerId ? { label: '去填写 Key', route: 'settings/ai/providers/' + block.providerId } : { label: '管理智能体', route: 'settings/ai/configs' }); return; }
    const t = { id: id(), title: (objective ?? prompt.trim()) || '新任务', firstMessage: prompt.trim(), project: project.id, profile: profile.id, profileName: profile.name, runner: profile.runner, cwd: dir.path, configVersion: project.configVersion, time: '刚刚', status: 'running', integrationSnapshot: integrationSnapshot(integration.data, project.id),
      // M13 P0.16（审核 N01／N07）：记录智能体快照与启动时的插件、连接快照
      ...(m13Active ? { agent: agentSnapshot(m13.configs.find(c => c.id === profile.id), m13.providers), pluginSnapshot: pluginSnapshot(m13.plugins, m13.defaults, m13.bindings, project.id), permission: permissionSnapshot(m13Permission, m13Tool) } : {}),
      ...(m14Preview ? (() => { const mm = m14Agent.models.find(x => x.id === m14Sel.model) || m14Agent.models[0]; return { m14Sel, m14First: { text: objective ? '/goal ' + objective : prompt.trim(), chips: m14HomeChips, objective }, profile: m14Agent.id, profileName: m14Agent.name, runner: m14Agent.tool || 'claude',
        agent: { agentId: m14Agent.id, agentName: m14Agent.name, tool: m14Agent.tool || 'claude', source: m14Agent.provider ? 'provider' : 'login', method: null, providerId: m14Agent.provider ? 'deepseek' : null, providerName: m14Agent.provider ? 'DeepSeek' : null, model: mm.id, models: [mm.id], modelNames: [mm.name], runModel: m14Agent.provider ? mm.id : null, runModelName: m14Agent.provider ? mm.name : null } }; })() : {}) };
    if (m14Preview) t.m14Ext = carryHomeExtensions(t.id);
    setLaunchError(''); setLaunchFix(null);
    setTasks(old => [t, ...old]); setPrompt(''); if (m14Preview) setM14HomeChips([]); nav('task/' + t.id);
  };
  const addDetected = runner => {
    const existing = profiles.find(p => p.runner === runner && p.source === '本机配置');
    if (existing) { setModal({ type: 'profile', profile: existing }); return; }
    const p = { id: id(), name: CLI[runner], runner, command: runner === 'codex' ? '/opt/homebrew/bin/codex' : '/usr/local/bin/claude', source: '本机配置', isDefault: false };
    setProfiles(old => [...old, p]); notify('已添加 ' + p.name + '，现在可以在新建任务中选择');
  };
  const testProfile = p => { setTesting(p.id); setTimeout(() => { setTesting(null); setTested(old => [...new Set([...old, p.id])]); notify(p.name + ' 的演示检查完成；未调用真实模型'); }, 850); };
  const resize = event => {
    event.preventDefault(); const startX = event.clientX, width = sidebarWidth;
    const move = e => setSidebarWidth(Math.max(240, Math.min(420, width + e.clientX - startX)));
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', stop);
  };
  const railSelection = route === 'home' || route.startsWith('task/') ? 'home' : route === 'scheduled' ? 'clock' : isProject ? 'branch' : m13Active && route.startsWith('settings/') ? 'settings' : route.startsWith('settings/ai') ? 'bot' : route === 'settings/skills' ? 'grid' : null;
  const railButton = (name, label, onClick) => <button type="button" className={'rail-link ' + (name === 'home' ? 'rail-home' : '')} aria-label={label} title={label} aria-current={railSelection === name ? 'page' : undefined} onClick={onClick}><RailIcon name={name} selected={railSelection === name} /></button>;
  const suggestions = [['梳理项目结构', '帮我梳理这个项目的结构和关键模块', FolderOpen], ['只读调研环境', '帮我只读调研开发环境中的 Skill 与 Agent', Search], ['检查最近的修改', '帮我检查最近的代码修改并指出需要关注的地方', Code2]];
  const matchingTasks = tasks.filter(t => (searchProject === 'all' || (t.project || 'orphan') === searchProject) && (t.title + (t.firstMessage || '') + (projects.find(p => p.id === t.project)?.name || '未关联项目') + (profiles.find(p => p.id === t.profile)?.name || t.profileName || '')).toLowerCase().includes(search.toLowerCase()));
  const recentRow = (t, index) => <button key={t.id} className={"recent-row " + (index === searchIndex ? "search-selected" : "")} onClick={() => { nav('task/' + t.id); setModal(null); }}><SquareTerminal size={16} /><div><span>{t.title}{t.archived && <span className="tag">已归档</span>}</span><small>{projects.find(p => p.id === t.project)?.name || '未关联项目'} · {profiles.find(p => p.id === t.profile)?.name || t.profileName || '配置已删除'}</small></div><span>{t.time}</span><ChevronRight size={14} /></button>;

  const taskBrowser = task ? browserByTask[task.id] || emptyTaskBrowser() : null;
  const updateTaskBrowser = updater => { if (task) setBrowserByTask(all => ({ ...all, [task.id]: updater(all[task.id] || emptyTaskBrowser()) })); };
  const webAllowed = !!(task && projects.some(p => p.id === task.project));
  const webActiveId = webAllowed && webShown[task.id] && taskBrowser.active ? taskBrowser.active : null;
  const openNewWebTab = () => { setFileWorkspace(true); updateTaskBrowser(current => openWebTab(current)); setWebShown(shown => ({ ...shown, [task.id]: true })); };
  newWebTabRef.current = webAllowed && !m15Task ? openNewWebTab : null;
  const webRecent = webAllowed ? recentProjectSites(webVisits[task.project]) : [];
  const webVisitedUrl = webAllowed && taskBrowser.active ? webUrl(taskBrowser.tabs.find(item => item.id === taskBrowser.active) ?? { history: [''], index: 0 }) : '';
  const webVisitProject = webAllowed ? task.project : null;
  useEffect(() => { if (webVisitProject && webVisitedUrl) setWebVisits(all => ({ ...all, [webVisitProject]: recordWebVisit(all[webVisitProject], webVisitedUrl, Date.now()) })); }, [webVisitProject, webVisitedUrl]);
  const webTabs = webAllowed ? taskBrowser.tabs.map(item => ({ id: item.id, url: webUrl(item), title: item.invalid ? '无效地址' : webTitle(item), marked: agentMarked(taskBrowser, item.id, Date.now()) || (taskBrowser.paused && taskBrowser.agent?.tabId === item.id), paused: taskBrowser.paused })) : [];
  const m14PanelShown = !!(panelTask && fileWorkspace && m14Preview && (!task?.archived || m14ActiveEff === 'diff'));
  return <div ref={fileFrame} className={'app codex-frame ' + (m14Preview ? 'm14-preview ' : '') + (m14PanelShown ? 'm14-docked ' : '') + (isApps || isM13 ? 'apps-mode ' : isSettings ? 'settings-mode ' : route === 'scheduled' ? 'scheduled-mode ' : route === 'home' ? 'home-mode ' : '') + (collapsed ? 'sidebar-collapsed ' : '') + (m14Preview && fileWorkspace && m14Max && panelTask ? 'm14-panel-maximized ' : '') + ((task || m14Home) && fileWorkspace ? 'm9-active' : '')} style={{ '--sidebar-width': sidebarWidth + 'px', '--prototype-file-width': fileWidth + 'px', '--prototype-directory-width': directoryWidth + 'px' }}>
    <div className="window-navigation"><IconButton icon={ArrowLeft} label="返回工作台" onClick={() => nav('home')} /><IconButton icon={ArrowRight} label="前进" onClick={() => history.forward()} />{!isSettings && <IconButton icon={PanelLeft} label={collapsed ? '展开侧栏' : '收起侧栏'} onClick={() => setCollapsed(!collapsed)} />}{!task && <><button className="m7-preview-entry" onClick={() => { setFileWorkspace(true); nav("task/build"); }}><FolderOpen size={13} />M9 · 文件工作区</button><button className="m7-preview-entry" onClick={() => { setFileWorkspace(true); setBrowserByTask(all => (all.build?.tabs.length ? all : { ...all, build: openWebTab(emptyTaskBrowser(), "https://qa.example.test/") })); setWebShown(shown => ({ ...shown, build: true })); nav("task/build"); }}><M12Globe size={13} />M12 · 浏览器</button><button className="m7-preview-entry" onClick={() => { location.href = '?preview=m14'; }}><MessageSquare size={13} />M14 · 统一任务区</button><button className="m7-preview-entry" onClick={() => { location.href = '?preview=m15'; }}><M12Globe size={13} />M15 · 浏览器任务</button><button className="m7-preview-entry" onClick={() => { location.href = '?preview=m16&f35=1'; }}><Clock3 size={13} />M16 · 定时任务</button><button className="m7-preview-entry" onClick={() => { location.href = '?preview=m17'; }}><List size={13} />M17 · 协作执行底座</button><button className="m7-preview-entry" onClick={() => { location.href = '?preview=m18'; }}><List size={13} />M18 · Bot 与数字员工</button><button className="m7-preview-entry" onClick={() => nav('m13/plugins')}><M13Puzzle size={13} />M13 · 插件与能力</button><button className="m7-preview-entry" onClick={() => setModal({ type: 'project-transfer', mode: 'import' })}><Folder size={13} />M8 · 项目迁移</button><button className="m7-preview-entry" onClick={() => { voice.clear(); setModal({ type: 'voice-demo' }); }}><Mic size={13} />M7 · 语音预览</button>{voice.notice?.kind === 'sent' && <button className="m7-preview-entry" onPointerDown={e => e.preventDefault()} onClick={voice.fillExample}>演示文字回填</button>}</>}</div>
    {m14PanelShown && <div className="m14-rp-titlebar" ref={setM14PanelHeader}/>}
    {m14Home && !m14PanelShown && <div className="m14-home-controls"><IconButton icon={FolderOpen} label="打开右侧面板" onClick={() => { setM14Max(false); m14Show('files'); }} /><IconButton icon={PanelBottom} label="底部终端抽屉（⌃`）" onClick={() => { setM14Max(false); setM14Terminal(!m14Terminal); }} /></div>}
    {task && <header ref={taskHeaderRef} className="task-window-header" data-header-layout={taskHeaderLayout} aria-label="当前会话">
      <div className="task-window-title" title={taskProject.name + ' / ' + task.title}><Folder size={17} />{m14Preview && <><span className="m14-title-project">{taskProject.name}</span><span className="m14-title-slash">/</span></>}<span>{task.title}</span></div>
      {m14Preview ? <div className="task-window-actions m14-header-actions">
        <button className="m10-session-trigger" aria-label="会话插件" onClick={() => setModal({ type: 'session-apps' })}><Link2 size={16} /><span>插件</span><span>{projectPackages(integration.data, task.project).length}</span></button>
        {!task.archived && <div className="picker-wrap"><IconButton icon={Ellipsis} label="更多" aria-expanded={popover === 'task-actions'} onClick={() => setPopover(popover === 'task-actions' ? null : 'task-actions')} />
          {popover === 'task-actions' && <div className="popover task-actions-menu">
            <button className="menu-item" onClick={() => { setPopover(null); setModal({ type: 'task-info' }); }}><SlidersHorizontal size={16} />任务信息</button>
            <button className="menu-item" onClick={() => { setPopover(null); dispatchEvent(new Event('m14:diagnostics')); }}><List size={16} />运行诊断</button>
            <button className="menu-item" onClick={() => { setPopover(null); location.href = '?preview=m17&fromTask=' + encodeURIComponent(task.title) + '&fromTaskId=' + encodeURIComponent(task.id) + '&fromProjectId=' + encodeURIComponent(task.project || '') + '&fromProjectName=' + encodeURIComponent(taskProject.name) + '&m14=' + encodeURIComponent(new URLSearchParams(location.search).get('m14') || 'done'); }}><List size={16} />交给项目团队（合成）</button>
            <button className="menu-item" onClick={() => { setPopover(null); setModal({ type: 'rename-task', task }); }}><SquarePen size={16} />重命名</button>
            <button className="menu-item" onClick={() => { setPopover(null); setModal({ type: 'close-task', task }); }}><X size={16} />关闭会话</button>
            <button className="menu-item" onClick={() => { setTheme(dark ? 'light' : 'dark'); setPopover(null); }}>{dark ? <Sun size={16} /> : <Moon size={16} />}主题</button>
          </div>}
        </div>}
        {!task.archived && !m14PanelShown && <><span className="task-window-divider" /><IconButton icon={PanelBottom} label="底部终端抽屉（⌃`）" onClick={() => { if (!m14Terminal) setM14Max(false); setM14Terminal(!m14Terminal); }} /><IconButton icon={PanelRightIcon} label={fileWorkspace ? "收起右侧面板" : "打开右侧面板"} onClick={() => { if (fileWorkspace) setM14Max(false); setFileWorkspace(!fileWorkspace); }} /></>}
        {task.archived && !m14PanelShown && <IconButton icon={PanelRightIcon} label={fileWorkspace ? "收起右侧面板" : "打开差异面板"} onClick={() => {
          if (fileWorkspace) { setM14Max(false); setFileWorkspace(false); }
          else { m14Show('diff'); if (!m14Diffs[m14PanelKey]) dispatchEvent(new Event('m14:show-diff')); }
        }} />}
      </div> : <div className="task-window-actions">
        <button className="m10-session-trigger" aria-label={m13Active ? '会话插件' : '会话应用'} onClick={() => setModal({ type: 'session-apps' })}><Link2 size={16} /><span>{m13Active ? '插件' : '应用'}</span><span>{projectPackages(integration.data, task.project).length}</span>{!snapshotCurrent(task.integrationSnapshot, integration.data, task.project) && projectPackages(integration.data, task.project).length > 0 && <i />}</button><IconButton icon={FolderOpen} label="文件工作区" onClick={() => setFileWorkspace(!fileWorkspace)} />{webAllowed && <IconButton icon={M12NewTab} label="新建标签页（⇧⌘B）" onClick={openNewWebTab} />}
        <div className="picker-wrap"><IconButton icon={Ellipsis} label="更多" aria-expanded={popover === 'task-actions'} onClick={() => setPopover(popover === 'task-actions' ? null : 'task-actions')} />
          {popover === 'task-actions' && <div className="popover task-actions-menu">
            <button className="menu-item" disabled={task.archived} onClick={() => { setPopover(null); task.status === 'running' ? setTasks(old => old.map(t => t.id === task.id ? { ...t, status: 'stopped' } : t)) : setModal({ type: 'resume' }); }}>{task.status === 'running' ? <Square size={16} /> : <ArrowRight size={16} />}{task.status === 'running' ? '结束' : '恢复'}</button>
            <button className="menu-item" onClick={() => { setPopover(null); setModal({ type: 'close-task', task }); }}><X size={16} />关闭会话</button>
            <button className="menu-item" onClick={() => { setTheme(dark ? 'light' : 'dark'); setPopover(null); }}>{dark ? <Sun size={16} /> : <Moon size={16} />}主题</button>
            <div className="menu-divider" /><button className="menu-item" onClick={() => { setPopover(null); voice.clear(); setModal({ type: 'voice-demo' }); }}>M7 · 语音预览</button>
            <button className="menu-item" disabled={task.status !== 'running' || voice.busy || !voice.settings.globalEnabled} onPointerDown={e => e.preventDefault()} onClick={() => { setPopover(null); voice.trigger(terminalVoiceTarget.current); }}>演示终端快捷键（模拟）</button>
            {voice.notice?.kind === 'sent' && <button className="menu-item" onPointerDown={e => e.preventDefault()} onClick={() => { setPopover(null); voice.fillExample(); }}>演示文字回填</button>}
          </div>}
        </div>
        <IconButton icon={SlidersHorizontal} label="任务信息" onClick={() => setModal({ type: 'task-info' })} /><span className="task-window-divider" />
        <IconButton icon={SquarePlus} label="新建任务" onClick={() => { if (task.project) setProjectId(task.project); nav('home'); }} />
      </div>}
    </header>}
    <nav className="app-rail" aria-label="应用导航">
      <div className="rail-links">
        {railButton('home', '工作台', () => nav('home'))}
        {railButton('clock', '定时任务', () => nav('scheduled'))}
        {m13Active
          ? !m14Preview && railButton('settings', '设置', () => nav('settings/general'))
          : railButton('bot', 'AI 工具', () => nav('settings/ai'))}
        {!m13Active && <button type="button" className={'rail-link ' + (isApps ? 'selected' : '')} aria-label="应用接入" title="应用接入" aria-current={isApps ? 'page' : undefined} onClick={() => nav('apps')}><Link2 size={21} strokeWidth={1.7} /></button>}
        <button type="button" className={'rail-link ' + (isM13 ? 'selected' : '')} aria-label="插件与能力（M13 预览）" title="插件与能力（M13 预览）" aria-current={isM13 ? 'page' : undefined} onClick={() => nav('m13/plugins')}><M13Puzzle size={21} strokeWidth={1.7} /></button>
        {!m13Active && <>
          {railButton('more', '预览说明', () => setModal({ type: 'preview' }))}
          <span className="rail-separator" />
          {railButton('branch', '项目资源', () => project.id ? nav('project/' + project.id) : setModal({ type: 'project' }))}
          {railButton('grid', 'Skill 与 MCP', () => nav('settings/skills'))}
        </>}
      </div>
      <div className="rail-bottom">
        {!m13Active && <IconButton icon={Download} label="版本信息" className="rail-download" onClick={() => nav('settings/about')} />}
        {m14Preview && m13Active
          ? railButton('settings', '设置', () => nav('settings/general'))
          : <button className="rail-avatar" aria-label="设置" title="设置" onClick={() => nav('settings/general')}><img src="/assets/app-icon.png" alt="" /></button>}
      </div>
    </nav>
    <ReferenceSidebar agentMode={m14Preview} taskStatus={m14Preview ? m14SidebarStatus : null} projects={projects} tasks={tasks} route={route} collapsed={collapsed} closedProjects={closedProjects} activeProject={isProject ? activeProject.id : route === 'home' ? projectId : null} activeTaskId={taskId}
      onToggleProject={key => setClosedProjects(old => old.includes(key) ? old.filter(p => p !== key) : [...old, key])}
      onHome={key => { if (key) setProjectId(key); nav('home'); }} onSearch={() => { setSearch(''); setModal({ type: 'search' }); }} onOpenTask={key => nav('task/' + key)}
      onCreateProject={() => setModal({ type: 'project' })} onEditProject={p => { setProjectId(p.id); nav('project/' + p.id); }}
      onImportProject={() => setModal({ type: 'project-transfer', mode: 'import' })} onExportProject={p => setModal({ type: 'project-transfer', mode: 'export', project: p })}
      onRenameTask={t => setModal({ type: 'rename-task', task: t })} onArchiveTask={requestArchive}
      onPinTask={item => setTasks(old => old.map(t => t.id === item.id ? { ...t, pinnedAt: t.pinnedAt ? null : Date.now() } : t))}
      onDeleteTask={item => {
        if (item.status === 'running' || item.parentId || tasks.some(t => t.parentId === item.id)) return notify('当前任务或委派任务需要先收口（合成）');
        setModal({ type: 'delete-agent-task', task: item });
      }}
      onInfo={() => setModal({ type: 'preview' })} />
    {route === 'scheduled' && m16Preview && <M16ScheduleSidebar state={m16} />}
    {route === 'scheduled' && !m16Preview && <aside className="sidebar scheduled-sidebar"><h2>定时任务</h2><button className="nav-row" disabled title="后续开放"><Plus size={16} />新建任务</button><p>即将执行</p><span className="scheduled-empty">暂未开放</span></aside>}
    {!collapsed && <div className="sidebar-resizer" role="separator" aria-label="调整侧栏宽度" aria-orientation="vertical" tabIndex={0} aria-valuenow={sidebarWidth} aria-valuemin={240} aria-valuemax={420} onPointerDown={resize} onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setSidebarWidth(w => Math.max(240, Math.min(420, w + (e.key === 'ArrowRight' ? 10 : -10)))); } }} />}
    <main ref={fileArea} inert={m14Preview && fileWorkspace && m14Max && !!panelTask} className="workspace" style={(task || m14Home) && fileWorkspace ? { minWidth: 0 } : undefined}>
      {isM13 && <M13Workspace store={m13} route={route} nav={nav} projects={projects} tasks={tasks} dark={dark} onTheme={() => setTheme(dark ? 'light' : 'dark')} onTryPrompt={(text, pid) => { if (pid) setProjectId(pid); setPrompt(text); nav('home'); }} onInsertReference={(taskId, text) => { const t = tasks.find(x => x.id === taskId); if (!t) return false; setFileWorkspace(false); setIntegrationReference({ taskId, ptyId: t.ptyId ?? t.id, text, requestId: id() }); nav('task/' + taskId); return true; }} />}
      {isApps && <IntegrationWorkspace currentTerminalTaskId={lastIntegrationTask.current} selectedProjectId={integrationProjectId} onSelectProject={setIntegrationProjectId} integration={integration} onUsePrompt={useApplicationPrompt} onNewProjectTask={newApplicationTask} route={route} nav={nav} projects={projects} tasks={tasks} onStopTasks={stopApplicationTasks} onSimulateConnectionReference={connection=>{const pid=Object.keys(integration.data.bindings).find(key=>integration.data.bindings[key].includes(connection.id))||integrationProjectId;setTasks(current=>[...current,{...(current.find(item=>item.project===pid)||current[0]),id:id(),title:'预检新增历史引用 · 合成示例',firstMessage:'仅用于连接预检引用变化，不运行Agent。',project:pid,status:'stopped',archived:true,time:'刚刚',integrationSnapshot:{projectId:pid,evidence:'prepared-demo',packages:[{id:connection.app,version:packageVersion(integration.data,connection.app),connections:[{id:connection.id,revision:connection.revision}],skills:[],tools:[]}]}}]);}} dark={dark} onTheme={() => setTheme(dark ? 'light' : 'dark')} onInsertReference={(text, selectedProject, target) => { if (!previewTerminalCurrent(target, tasks, selectedProject, lastIntegrationTask.current)) { notify('原目标任务或终端已变化，请重新查看对象后再插入。'); return false; } setFileWorkspace(false); setIntegrationReference({ taskId: target.taskId, ptyId: target.ptyId, text, requestId: id() }); nav('task/' + target.taskId); return true; }} />}
      {!task && <header className="topbar"><div className="breadcrumbs">{isSettings ? <><span>设置</span><ChevronRight size={12} /><span>{settingsItems.find(s => s[0] === section)?.[2] || 'AI 配置'}</span></> : isProject ? <><Folder size={15} /><span>{activeProject.name}</span></> : <span className="quiet">工作台</span>}</div>
        <div className="topbar-actions"><button className="preview-badge" onClick={() => setModal({ type: 'preview' })}>界面预览</button><IconButton icon={dark ? Sun : Moon} label={dark ? '切换浅色主题' : '切换深色主题'} onClick={() => setTheme(dark ? 'light' : 'dark')} /></div>
      </header>}
      {route === 'home' && <ReferenceHome attachmentsSlot={m14Preview ? <ComposerChips chips={m14HomeChips} onRemove={cid => setM14HomeChips(cs => cs.filter(c => c.id !== cid))} onRetry={() => {}} /> : null} onPasteFiles={m14Preview ? e => pasteToChips(e, setM14HomeChips, notify) : null} onPickFiles={m14Preview ? files => addFilesToChips(files, setM14HomeChips, notify) : null} canStartGoal={m14Preview && !!M14_AGENTS.find(a => a.id === (m14HomeSel?.agent ?? 'cc-sub'))?.caps?.goal} profilePicker={m14Preview ? <M14HomeModelPicker value={m14HomeSel} onChange={setM14HomeSel} /> : null} agentLabels={m13Active} preparing={preparationPreview} onCancelPreparation={() => { const url = new URL(location.href); url.searchParams.delete('m10Preparation'); history.replaceState(null, '', url); setPreparationPreview(false); notify('已取消准备，输入已保留'); }} dir={dir} onDir={setDirId} onLaunchSettings={() => setModal({ type: 'launch-settings' })} launchError={launchError} launchFix={launchFix && { label: launchFix.label, onClick: () => { setLaunchError(''); setLaunchFix(null); nav(launchFix.route); } }}  project={project} projects={projects.filter(p => !p.archived)} profile={profile} profiles={homeProfiles} prompt={prompt} setPrompt={setPrompt} inputRef={homeInput} onProject={setProjectId} onProfile={m13Active ? setM13ProfileId : setProfileId} onSubmit={createTask} onSettings={() => nav('settings/ai')} onAddProject={() => setModal({ type: 'project' })} voiceBusy={voice.busy} onVoice={() => voice.trigger(textareaTarget(homeInput.current, setPrompt))} {...(m13Active && profile ? { permission: effectivePermission(m13Permission, m13Tool), permissionOptions: permissionOptions(m13Tool), permissionAgent: AGENTS[m13Tool], onPermission: pickPermission, onPermissionHelp: () => notify('演示：权限说明页（原型不打开外部链接）。各档对应的启动参数见补验 E。') } : {})} />}
      {m14Home && m14Terminal && <div className="m14-home-drawer"><ManualTerminal cwd={homeProject.path} /></div>}
      {route === 'scheduled' && m16Preview && <M16ScheduleWorkspace state={m16} dark={dark} onTheme={() => setTheme(dark ? 'light' : 'dark')} />}
      {route === 'scheduled' && !m16Preview && <section className="scheduled-placeholder" aria-label="定时任务规划"><span className="scheduled-clock" aria-hidden="true">🕗</span><h1>安排任务</h1><p>定时执行项目任务，让重复的工作按计划完成。</p><span className="scheduled-planned">功能规划中</span><p className="scheduled-note">已列入后续需求，本轮保留入口。暂不创建或执行定时任务。</p><button className="text-button" onClick={() => nav('home')}>返回工作台<ArrowRight size={14} /></button></section>}
      {m15Task && <section className="task-page"><M15TaskPreview demo={m15} selectScene={m15SelectScene} showBrowser={() => m14Show('browser')} registerBrowser={m15RegisterBrowser} /></section>}
      {task && m14Preview && !m15Task && <section className="task-page"><M14TaskArea key={task.id} taskId={task.id} archived={!!task.archived} onRestore={() => archiveTask(task, false)} ptyId={task.ptyId ?? task.id} onStatus={setM14Status} initialSel={task.m14Sel} initialPermission={task.permission?.id ?? task.permission?.selected ?? null} initialMessage={task.m14First?.chips?.length || task.m14First?.text ? task.m14First : null} onChildChange={setM14Child} fullConfirmed={m13FullConfirmed} requestFullAccess={then => setModal({ type: 'm13-full-access', then })} hasProject={!!task.project} projectRoot={task.cwd || taskProject.path} terminalOpen={m14Terminal} onTerminal={setM14Terminal}
        onOpenFile={task.archived ? undefined : (path, line, column) => { m14Show('files'); setM14Open({ id: id(), path, line, column }); }} onRevealDir={task.archived ? undefined : path => { m14Show('files'); setM14Open({ id: id(), path, directory: true }); }}
        onOpenUrl={url => { updateTaskBrowser(current => openWebTab(current, url)); m14Show('browser'); }} onOpenDiff={d => { setM14Diffs(m => ({ ...m, [m14PanelKey]: { ...d, key: id() } })); m14Show('diff'); }} /></section>}
      {task && !m14Preview && <section className="task-page">
        {task.status === 'running' && <ResumeAdvicePreview key={task.id} notify={notify} />}
        {task.status === 'running' && m13Active && <M13ServiceFailurePreview key={task.id + ':service-failure'} onStop={() => { setTasks(old => old.map(t => t.id === task.id ? { ...t, status: 'stopped' } : t)); setModal({ type: 'resume' }); notify('已中断，可选择智能体恢复 · 合成演示'); }} />}
        <TerminalPreview key={task.id + task.profile} task={task} profile={m13Active && task.agent ? { name: task.agent.agentName, runner: task.agent.tool, label: '智能体', model: task.agent.source === 'login' ? 'CLI 默认模型' : task.agent.runModelName || task.agent.modelNames?.[0] } : profiles.find(p => p.id === task.profile)} project={{ ...taskProject, path: task.cwd || taskProject.path }} dark={dark} fontSize={fontSize} fontFamily={fontFamily} voiceTarget={terminalVoiceTarget} integrationData={integration.data} integrationReference={integrationReference} onIntegrationReferenceHandled={ok => { setIntegrationReference(null); notify(ok ? '已插入终端输入，未发送。' : '终端不可用，引用未插入。'); }} />
        {task.archived && <div className="task-archive-notice"><Archive size={16} /><span>会话已归档</span><button className="text-button" onClick={() => archiveTask(task, false)}><ArchiveRestore size={15} />取消归档</button></div>}
        <footer className="task-statusbar"><Status tone={task.status === 'running' ? 'success' : 'muted'}>{task.status === 'running' ? '运行中' : '已停止'}</Status><span>{task.cwd || taskProject.path}</span><span className="push">{tasks.filter(t => t.status === 'running').length} 个运行中 · 演示终端</span><span>UTF-8</span></footer>
      </section>}
      {isSettings && <section className="settings-shell"><nav className="settings-nav" aria-label="设置分类"><h2>设置</h2><label className="settings-search"><Search size={16} /><input placeholder="搜索" aria-label="搜索设置" value={settingsSearch} onChange={e => setSettingsSearch(e.target.value)} /></label><div className="settings-nav-scroll">{(m13Active ? ['个人', 'WillYou'] : ['个人', '集成', '应用']).map(group => { const items = settingsItems.filter(([, , name, category]) => category === group && name.toLowerCase().includes(settingsSearch.toLowerCase())); return items.length > 0 && <div className="settings-nav-group" key={group}><h3>{group}</h3>{items.map(([key, Icon, name]) => <button key={key} className={'nav-row ' + (section === key ? 'selected' : '')} onClick={() => nav('settings/' + key)}><Icon size={17} strokeWidth={1.65} /><span>{name}</span>{key === 'voice' && <span className="m7-chip">M7</span>}</button>)}</div>; })}{!settingsItems.some(([, , name]) => name.toLowerCase().includes(settingsSearch.toLowerCase())) && <p className="settings-search-empty">没有找到设置</p>}</div></nav><div className="settings-content" key={section}>
        {m14Preview && section === 'archived-tasks' && <ArchivedTasksPanel projects={projects} tasks={tasks} onOpen={key => nav('task/' + key)} onRestore={item => archiveTask(item, false)} />}
        {section === 'voice' && <VoiceSettings voice={voice} notify={notify} />}
        {section === 'ai' && m13Active && <div className="settings-inner m13-settings-inner"><M13AgentSettings tab={route.split('/')[2]} focus={route.split('/')[3]} store={m13} nav={nav} /></div>}
        {section === 'ai' && !m13Active && <div className="settings-inner"><div className="page-heading"><div><h1>AI 配置</h1><p>连接你熟悉的 AI 工具，在不同任务中随时切换。</p></div><button className="button secondary" onClick={() => setModal({ type: 'profile' })}><Plus size={15} />新建配置</button></div>
          <div className="group-heading"><h2>本机工具</h2><button className="text-button" disabled={detecting} onClick={() => { setDetecting(true); setTimeout(() => { setDetecting(false); notify('演示检测完成，发现 2 个工具'); }, 750); }}>{detecting ? <LoaderCircle size={14} className="spin" /> : <Search size={14} />}{detecting ? '检测中…' : '重新检测'}</button></div><p className="section-description">将已安装的工具添加为配置，即可在新建任务中使用。</p>
          <div className="detection-list">{['codex', 'claude'].map(runner => { const exists = profiles.some(p => p.runner === runner && p.source === '本机配置'); return <div className="detection-row" key={runner}><div className="tool-icon"><SquareTerminal size={22} strokeWidth={1.4} /></div><div className="detection-info"><div><strong>{CLI[runner]}</strong><Status tone="success">{detecting ? '检测中' : '已检测到'}</Status></div><code>{runner === 'codex' ? '/opt/homebrew/bin/codex' : '/usr/local/bin/claude'} · 版本待真实检测（示例）</code></div><button className={'button small ' + (exists ? 'quiet-button' : 'secondary')} disabled={detecting} onClick={() => addDetected(runner)}>{exists ? <><Check size={14} />已添加<ChevronRight size={13} /></> : <><Plus size={14} />添加配置</>}</button></div>; })}</div>
          <div className="group-heading profiles-heading"><h2>你的配置 <span className="count">{profiles.length}</span></h2><button className="text-button" onClick={() => setModal({ type: 'import' })}><ArrowDown size={14} />导入配置</button></div>
          <div className="profile-list">{profiles.map(p => <div className="profile-row" key={p.id}><div className="profile-symbol" style={{ color: p.color || 'var(--secondary)' }}><SquareTerminal size={18} /></div><button className="profile-main" onClick={() => setModal({ type: 'profile', profile: p })}><strong>{p.name}{p.isDefault && <span className="tag">默认</span>}</strong><small>{CLI[p.runner]}<span>·</span>{p.source}</small></button><Status tone={p.runner === 'codex' && !tested.includes(p.id) ? 'muted' : 'success'}>{testing === p.id ? '测试中' : p.runner === 'codex' && !tested.includes(p.id) ? '未测试' : '可用 · 示例'}</Status><button className="button small quiet-button" disabled={testing !== null} onClick={() => testProfile(p)}>{testing === p.id ? <LoaderCircle size={14} className="spin" /> : <Zap size={14} />}测试</button><IconButton icon={Ellipsis} label={'编辑 ' + p.name} onClick={() => setModal({ type: 'profile', profile: p })} /></div>)}</div>
          <div className="quiet-note"><ShieldCheck size={16} /><p>优先使用本机已有的登录和配置。密钥加密保存在本机。</p></div>
        </div>}
        {section === 'general' && <div className="settings-inner"><div className="page-heading"><h1>常规</h1></div>
          {!m13Active && <SettingsGroup title="AI 配置"><SettingRow title="默认 AI 配置" description="开始新任务时，默认使用的 AI 工具与账号配置。已有任务继续使用原来的配置。"><select aria-label="默认 AI 配置" value={profiles.find(p => p.isDefault)?.id || profiles[0]?.id || ''} onChange={e => { setProfiles(old => old.map(p => ({ ...p, isDefault: p.id === e.target.value }))); setProfileId(e.target.value); }}>{profiles.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></SettingRow><SettingRow title="本机工具与登录" description="查看已检测到的 Codex、Claude Code，复用已有的本机登录与配置。可以为不同工作场景保存多套配置。"><button className="button small secondary" onClick={() => nav('settings/ai')}>管理配置</button></SettingRow></SettingsGroup>}
          <SettingsGroup title="常规"><SettingRow title="数据目录" description="保存项目、配置和任务记录的位置。"><code className="setting-path" title="/workspace/SmartDD/user-data">/workspace/SmartDD/user-data</code><button className="button small secondary" onClick={() => notify('演示数据目录；不会打开或读取本机文件')}>显示</button></SettingRow><SettingRow title="语言" description="应用界面语言。"><select aria-label="界面语言" defaultValue="zh-CN" onChange={() => notify('当前原型展示简体中文；完整中英文页面在正式接入阶段验证')}><option value="zh-CN">简体中文</option><option value="en">English</option></select></SettingRow><SettingRow title="环境诊断" description="检查 SQLite、终端和本机工具运行环境。"><button className="button small secondary" onClick={() => setDiagnostics(true)}>运行检查</button></SettingRow><SettingRow title="外观" description="调整工作空间的浅色或深色主题。"><button className="button small secondary" onClick={() => nav('settings/appearance')}>{dark ? '深色' : '浅色'}<ChevronDown size={14} /></button></SettingRow><SettingRow title="终端字体" description="任务工作区保留原生终端展示。"><button className="button small secondary" onClick={() => nav('settings/terminal')}>{fontSize}px<ChevronDown size={14} /></button></SettingRow><SettingRow title="键盘快捷键" description="查看新建任务、搜索和启动的快捷方式。"><button className="button small secondary" onClick={() => nav('settings/shortcuts')}>查看</button></SettingRow></SettingsGroup>{diagnostics && <div className="notice" role="status">示例诊断结果<table className="capability-table"><tbody>{['SQLite', 'PTY', 'Codex', 'Claude Code', '安全存储'].map(n => <tr key={n}><td>{n}</td><td>待真实检查 · 原型不运行系统探针</td></tr>)}</tbody></table></div>}
        </div>}
        {section === 'appearance' && <div className="settings-inner"><div className="page-heading"><h1>外观</h1></div><SettingsGroup title="外观"><SettingRow title="主题" description="选择应用的外观，或跟随系统设置。"><select aria-label="外观主题" value={theme} onChange={e => setTheme(e.target.value)}><option value="system">跟随系统</option><option value="light">浅色</option><option value="dark">深色</option></select></SettingRow><SettingRow title="项目侧栏宽度" description="调整工作台中的项目和任务列表。"><input aria-label="侧栏宽度" type="range" min="240" max="420" value={sidebarWidth} onChange={e => setSidebarWidth(Number(e.target.value))} /><span className="value-label">{sidebarWidth}px</span></SettingRow></SettingsGroup></div>}
        {section === 'shortcuts' && <div className="settings-inner"><div className="page-heading"><h1>键盘快捷键</h1></div><SettingsGroup title="任务"><SettingRow title="新建任务"><kbd>⌘ N</kbd></SettingRow><SettingRow title="搜索任务"><kbd>⌘ K</kbd></SettingRow><SettingRow title="启动任务"><kbd>⌘ Enter</kbd></SettingRow><SettingRow title="关闭弹窗"><kbd>Esc</kbd></SettingRow></SettingsGroup><SettingsGroup title="语音输入 · M7"><SettingRow title="全局唤起 Typeless" description={voice.settings.globalEnabled && voice.settings.enabled ? voice.settings.globalShortcut : '尚未启用'}><button className="button secondary" onClick={() => nav('settings/voice')}>配置语音快捷键<ChevronRight size={14} /></button></SettingRow></SettingsGroup></div>}
        {section === 'terminal' && <div className="settings-inner"><div className="page-heading"><h1>终端</h1></div><SettingsGroup title="显示"><SettingRow title="字体名称" description="保留字体回退列表。"><input aria-label="终端字体名称" value={fontFamily} onChange={e => setFontFamily(e.target.value)} /></SettingRow><SettingRow title="字体大小" description="即时应用到任务终端。"><select aria-label="终端字体大小" value={fontSize} onChange={e => setFontSize(Number(e.target.value))}>{Array.from({ length: 15 }, (_, n) => n + 10).map(n => <option key={n} value={n}>{n}px</option>)}</select></SettingRow><SettingRow title="终端配色" description="自动跟随工作空间的浅色或深色主题。"><Status dot={false}>跟随外观</Status></SettingRow></SettingsGroup><button className="button secondary" onClick={() => { setFontSize(13); setFontFamily('Menlo, Monaco, monospace'); }}>恢复终端默认设置</button><div className="terminal-sample" style={{ fontSize, fontFamily }}><span className="term-green">✓</span> 项目目录已就绪<br /><span className="term-muted">/workspace/AIS</span><br /><br /><span className="term-blue">❯</span> 开始下一项任务</div></div>}
        {section === 'skills' && <div className="settings-inner"><div className="page-heading"><h1>Skill 与 MCP</h1></div><CapabilitiesPanel profiles={profiles} bundledApplications={APP_DEFINITIONS.filter(a => integration.data.installed.includes(a.id)).map(a => ({ ...a, version: integration.data.packages?.[a.id] || '1.0.0' }))} onManageApplications={() => nav('apps')} /></div>}
        {section === 'about' && <div className="settings-inner"><div className="about-brand"><img src="/assets/app-icon.png" alt="WillYou 蚂蚁 Logo" /><h1>WillYou</h1><p>把项目、工具和任务放在一起。</p><span className="tag">M6 界面基线 · M7 语音 · M8 项目迁移</span></div><SettingRow title="本地工作空间" description="项目、配置和会话由你掌握。"><Monitor size={19} /></SettingRow><SettingRow title="这份原型" description="用于确认页面与交互，所有数据均为演示。"><button className="text-button" onClick={() => setModal({ type: 'preview' })}>了解范围<ChevronRight size={14} /></button></SettingRow></div>}
      </div></section>}
      {isProject && <ProjectWorkspace key={activeProject.id} project={activeProject} tab={projectTab} profiles={profiles} tasks={tasks} onNavigate={tab => nav('project/' + activeProject.id + '/' + tab)} onUpdate={updateProject} onDelete={deleteProject} renderDelete={m14Preview ? (close => <M14ProjectDeleteDialog project={activeProject} tasks={tasks.filter(t => t.project === activeProject.id)} onClose={close} onConfirm={() => { close(); deleteProject(activeProject.id); }} />) : undefined} onNewTask={() => { setProjectId(activeProject.id); nav('home'); }} onOpenTask={key => nav('task/' + key)} onExport={() => setModal({ type: 'project-transfer', mode: 'export', project: activeProject })} appsLabel={m13Active ? '插件' : undefined} skillsTab={!m13Active} applications={m13Active ? <ProjectPlugins project={activeProject} store={m13} nav={nav} notify={notify} tasks={tasks} /> : <ProjectApplications project={activeProject} integration={integration} nav={next => { setIntegrationProjectId(activeProject.id); nav(next); }} tasks={tasks} onStopTasks={stopApplicationTasks} onUse={useApplicationPrompt} onNewTask={() => newApplicationTask(activeProject.id)} />} bundledApplications={projectPackages(integration.data, activeProject.id).map(p => ({ ...APP_DEFINITIONS.find(a => a.id === p.id), version: p.version }))} />}
      {route !== 'home' && route !== 'scheduled' && !isApps && !isM13 && !isSettings && !isProject && !task && <div className="empty-state"><h2>任务暂不可用</h2><button className="button secondary" onClick={() => nav('home')}>返回工作台</button></div>}
    </main>
    {m14PanelShown && <><div className="m9-panel-resizer" role="separator" aria-label="调整右侧面板宽度" aria-orientation="vertical" tabIndex={0}
      onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={e => {
        const frame = fileFrame.current;
        if (frame && e.currentTarget.hasPointerCapture(e.pointerId)) {
          storeFileWidth(frame.getBoundingClientRect().right - parseFloat(getComputedStyle(frame).paddingRight || '0') - e.clientX, fileAvailable, directoryOnlyShown());
        }
      }}
      onPointerUp={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }}
      onKeyDown={e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const directoryOnly = directoryOnlyShown();
        storeFileWidth((directoryOnly ? directoryWidth : fileWidth) + (e.key === 'ArrowLeft' ? 10 : -10), fileAvailable, directoryOnly);
      }} />
      <M14RightPanel headerTarget={m14PanelHeader} terminalOpen={m14Terminal} onTerminal={task?.archived ? undefined : () => { setM14Max(false); setM14Terminal(!m14Terminal); }} onCollapse={hideRightPanel} open={m14Visible} active={m14ActiveEff} webTabs={m15Task ? m15.state.tab && {
        tabs: [m15.state.tab], activeId: m15.state.tab.id, onSelect: () => {}, onClose: m15CloseTab,
      } : webTabs.length ? {
        tabs: webTabs, activeId: taskBrowser.active,
        onSelect: tabId => updateTaskBrowser(current => ({ ...current, active: tabId })),
        onClose: tabId => { const next = closeWebTab(taskBrowser, tabId); updateTaskBrowser(() => next); if (!next.tabs.length) removeM14Surface('browser'); },
      } : undefined} disabled={task?.archived ? { files: '已归档任务只读', terminal: '已归档任务只读', browser: '已归档任务只读' } : m14Home ? { browser: '创建任务后可用', diff: '创建任务后可用' } : m15Task ? { browser: '使用上方合成场景开页' } : {}} onActive={surface => {
        if (m15Task) m15.setViewChanged();
        setM14Active(surface);
      }} onAdd={surface => {
        if (m15Task) m15.setViewChanged();
        m14Show(surface);
        if (surface === 'browser' && webAllowed) updateTaskBrowser(current => openWebTab(current));
        if (surface === 'diff' && !m14Diffs[m14PanelKey]) dispatchEvent(new Event('m14:show-diff'));
      }} onRemove={surface => {
        if (m15Task) m15.setViewChanged();
        removeM14Surface(surface);
      }} maximized={m14Max} onMaximize={() => setM14Max(!m14Max)}>
        {{ files: workspaceHeader => <>{childWs && <div className="m14-ws-banner" role="note"><GitBranch size={12} />工作副本 · <code>{childWs.branch}</code> · 子任务未合入的改动只在这里</div>}<FileWorkspace embedded workspaceHeader={workspaceHeader} key={panelTask.id + ":" + (panelTask.cwd || panelProject.path || "")} task={panelTask} project={panelProject} dark={dark} onTheme={() => setTheme(dark ? "light" : "dark")} onClose={() => setFileWorkspace(false)} openRequest={m14Open} dropToComposer savedSeed={childWs ? { 'scripts/build.mjs': '// 工作副本 ' + childWs.branch + '\n// 子任务新增的 node-pty 架构断言（尚未合入主目录）\nexport function assertArch(mod) {\n  return mod.arch === process.arch;\n}\n' } : undefined} /></>,
          browser: m15Task ? <div className="m14-browser-surface"><M15BrowserSurface demo={m15} /></div> : webAllowed ? <div className="m14-browser-surface">{webAllowed && <BrowserWorkspace key={task.id} state={taskBrowser} onChange={updateTaskBrowser} projectName={taskProject.name} taskTitle={task.title} peerTask={tasks.find(item => item.project === task.project && item.id !== task.id)} profileStore={webProfiles[task.project] ?? webProjectProfiles(taskProject.name)} onProfileStore={updater => setWebProfiles(all => ({ ...all, [task.project]: updater(all[task.project] ?? webProjectProfiles(taskProject.name)) }))} onDeleteProfile={id => { const result = deleteWebProfile(webProfiles[task.project] ?? webProjectProfiles(taskProject.name), browserByTask, id); setWebProfiles(all => ({ ...all, [task.project]: result.store })); setBrowserByTask(result.browserByTask); }} settings={webSettings} onSettings={setWebSettings} recentSites={webRecent} onOpenFiles={() => setWebShown(shown => ({ ...shown, [task.id]: false }))} />}</div> : <div className="m14-diff-empty-state"><p>内置浏览器需要任务关联项目</p><small>请先为这个任务关联项目。</small></div>,
          terminal: <ManualTerminal cwd={panelTask.cwd || panelProject.path} />,
          diff: <DiffSurface readOnly={!!task?.archived} diff={m14Diffs[panelTask.id] ?? null} onOpenFile={path => { m14Show('files'); setM14Open({ id: id(), path }); }} /> }}
      </M14RightPanel></>}
    {task && fileWorkspace && !m14Preview && <><div className="m9-panel-resizer" role="separator" aria-label="调整文件区域宽度" aria-orientation="vertical" tabIndex={0} aria-valuenow={Math.round(fileWidth)} aria-valuemin={Math.round(fileBounds.minimum)} aria-valuemax={Math.round(fileBounds.maximum)} onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) storeFileWidth(fileFrame.current.getBoundingClientRect().right - parseFloat(getComputedStyle(fileFrame.current).paddingRight || '0') - e.clientX); }} onPointerUp={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); }} onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); storeFileWidth(fileWidth + (e.key === 'ArrowLeft' ? 10 : -10)); } }} /><FileWorkspace key={task.id + ":" + (task.cwd || taskProject.path || "")} task={task} project={taskProject} dark={dark} onTheme={() => setTheme(dark ? "light" : "dark")} onClose={() => setFileWorkspace(false)} webTabs={webTabs} webActiveId={webActiveId} onWebSelect={id => { if (id) updateTaskBrowser(current => ({ ...current, active: id })); setWebShown(shown => ({ ...shown, [task.id]: !!id })); }} onWebClose={id => { const next = closeWebTab(taskBrowser, id); updateTaskBrowser(() => next); if (!next.tabs.length) setWebShown(shown => ({ ...shown, [task.id]: false })); }} onWebNew={webAllowed ? () => { updateTaskBrowser(current => openWebTab(current)); setWebShown(shown => ({ ...shown, [task.id]: true })); } : undefined} webView={webAllowed && <BrowserWorkspace key={task.id} state={taskBrowser} onChange={updateTaskBrowser} projectName={taskProject.name} taskTitle={task.title} peerTask={tasks.find(item => item.project === task.project && item.id !== task.id)} profileStore={webProfiles[task.project] ?? webProjectProfiles(taskProject.name)} onProfileStore={updater => setWebProfiles(all => ({ ...all, [task.project]: updater(all[task.project] ?? webProjectProfiles(taskProject.name)) }))} onDeleteProfile={id => { const result = deleteWebProfile(webProfiles[task.project] ?? webProjectProfiles(taskProject.name), browserByTask, id); setWebProfiles(all => ({ ...all, [task.project]: result.store })); setBrowserByTask(result.browserByTask); }} settings={webSettings} onSettings={setWebSettings} recentSites={webRecent} onOpenFiles={() => setWebShown(shown => ({ ...shown, [task.id]: false }))} />} /></>}
    {modal?.type === 'voice-demo' && <VoiceDemoDialog voice={voice} onClose={() => { voice.clear(); setModal(null); }} onNavigate={path => { voice.clear(); setModal(null); nav(path); }} />}
    {!modal && <VoiceFeedback voice={voice} onSettings={() => { voice.clear(); nav('settings/voice'); }} />}
    {popover && <button className="popover-dismiss" aria-label="关闭选择菜单" onClick={() => setPopover(null)} tabIndex={-1} />}
    {toast && <div className="toast" role="status"><CheckCheck size={16} /><span>{toast}</span>{toastActions && <><button onClick={() => { toastActions.undo(); }}>撤销</button><button onClick={() => { toastActions.view(); setToast(''); }}>查看</button></>}<button aria-label="关闭提示" onClick={() => setToast('')}><X size={14} /></button></div>}
    {modal?.type === 'search' && <Dialog title="搜索任务" onClose={() => setModal(null)} className="search-dialog"><div className="search-input"><Search size={18} /><input aria-label="搜索任务关键词" autoFocus placeholder="搜索标题、首条消息、项目或 AI 配置…" value={search} onChange={e => { setSearch(e.target.value); setSearchIndex(0); }} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSearchIndex(i => Math.max(0, Math.min(matchingTasks.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))); } else if (e.key === 'Enter' && matchingTasks[searchIndex]) { e.preventDefault(); e.stopPropagation(); nav('task/' + matchingTasks[searchIndex].id); setModal(null); } }} /><kbd>Esc</kbd></div><label className="search-filter">项目<select aria-label="筛选任务项目" value={searchProject} onChange={e => { setSearchProject(e.target.value); setSearchIndex(0); }}><option value="all">全部项目</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}{p.archived ? '（已归档）' : ''}</option>)}<option value="orphan">未关联项目</option></select></label><div className="search-results">{matchingTasks.map(recentRow)}{!matchingTasks.length && <div className="empty-state small-empty"><p>没有找到匹配的任务</p><small>换个关键词试试。</small></div>}</div></Dialog>}
    {modal?.type === 'profile' && <ProfileEditor profile={modal.profile} onClose={() => setModal(null)} onDelete={() => setModal({ type: 'delete-profile', profile: modal.profile })} onSave={value => { setProfiles(old => { const key = modal.profile?.id || id(); const next = old.some(p => p.id === key) ? old.map(p => p.id === key ? { ...p, ...value } : p) : [...old, { ...value, id: key }]; return next.map(p => value.isDefault ? { ...p, isDefault: p.id === key } : p); }); setModal(null); notify('配置已保存在本次预览中'); }} />}
    {modal?.type === 'delete-profile' && <ConfirmDialog title={'删除配置 ' + modal.profile.name + '？'} description="已有任务保留配置名称和运行器信息；后续恢复需选用同一运行器的其他配置。" secrets onClose={() => setModal(null)} onConfirm={() => { const removed = modal.profile; setTasks(old => old.map(t => t.profile === removed.id ? { ...t, profileName: removed.name, runner: removed.runner } : t)); setProfiles(old => { const rest = old.filter(p => p.id !== removed.id); return removed.isDefault ? rest.map((p, i) => ({ ...p, isDefault: i === 0 })) : rest; }); setModal(null); }} />}
    {modal?.type === 'project' && <ProjectEditor onClose={() => setModal(null)} onSave={value => { const p = makeProject({ ...value, id: id() }); setProjects(old => [...old, p]); setProjectId(p.id); setModal(null); nav('project/' + p.id); }} />}
    {modal?.type === 'project-transfer' && <ProjectTransfer key={modal.mode} mode={modal.mode} pluginTerminology={m13Active} project={modal.project} projects={projects} profiles={profiles} onOpenApplications={key => { setModal(null); nav("project/" + key + "/apps"); }} lastPackage={lastProjectPackage} onExport={setLastProjectPackage} onClose={() => setModal(null)} onImport={(p, importedProfiles) => {
      setProjects(old => [...old, p]);
      setProfiles(old => {
        const next = [...old];
        for (const source of importedProfiles) {
          let name = source.name, n = 1;
          while (next.some(x => x.name.toLowerCase() === name.toLowerCase())) {
            const suffix = '（导入 ' + n++ + '）';
            name = source.name.slice(0, 60 - suffix.length) + suffix;
          }
          next.push({ ...source, id: id(), name, isDefault: false });
        }
        return next;
      });
    }} onOpenProject={key => {
      if (key === 'import') { setModal({ type: 'project-transfer', mode: 'import' }); return; }
      setModal(null); setProjectId(key); nav('project/' + key);
    }} onStartTask={key => { setModal(null); setProjectId(key); nav('home'); }} />}
    {modal?.type === 'rename-task' && <Dialog title="重命名任务" onClose={() => setModal(null)}><form onSubmit={e => { e.preventDefault(); const title = String(new FormData(e.currentTarget).get('title')).trim(); if (!title) return; setTasks(old => old.map(t => t.id === modal.task.id ? { ...t, title } : t)); setModal(null); }}><label className="field">任务名称<input name="title" required autoFocus defaultValue={modal.task.title} onFocus={e => e.target.select()} /></label><div className="dialog-footer"><button type="button" className="button secondary" onClick={() => setModal(null)}>取消</button><button className="button primary">保存</button></div></form></Dialog>}
    {modal?.type === 'delete-agent-task' && <Dialog title="永久删除任务" onClose={() => setModal(null)}>
      <p className="section-description">将永久删除「{modal.task.title}」及其对话记录（合成）。</p>
      <div className="dialog-footer"><button className="button secondary" onClick={() => setModal(null)}>取消</button><button className="button primary" onClick={() => {
        setTasks(old => old.filter(t => t.id !== modal.task.id));
        if (taskId === modal.task.id) { setProjectId(modal.task.project); nav('home'); }
        setModal(null);
      }}>永久删除</button></div>
    </Dialog>}
    {modal?.type === 'close-task' && <Dialog title="关闭此会话？" onClose={() => setModal(null)}><p className="section-description">关闭“{modal.task.title}”前会保存文件并结束此会话的终端。任务历史、项目数据和已有恢复材料会保留。</p>{modal.error && <p role="alert">{modal.error}</p>}<div className="dialog-footer"><button className="button secondary" onClick={() => setModal(null)}>{modal.error ? '继续查看' : '取消'}</button>{modal.canDiscard && <button className="button secondary" onClick={() => closeSession(modal.task, 'discard')}>放弃修改并关闭</button>}<button className="button primary" onClick={() => closeSession(modal.task)}>保存并关闭</button></div></Dialog>}
    {modal?.type === 'archive-task' && <Dialog title="结束并归档此会话？" onClose={() => setModal(null)}><p className="section-description">“{modal.task.title}”正在运行。归档将结束该会话的终端，保留任务记录与 CLI 会话文件。之后可在已归档列表中查看或取消归档。</p><div className="dialog-footer"><button className="button secondary" onClick={() => setModal(null)}>取消</button><button className="button primary" onClick={() => archiveTask(modal.task, true)}>结束并归档</button></div></Dialog>}
    {modal?.type === 'session-apps' && task && m13Active && <M13SessionPlugins task={task} m13={m13} onClose={() => setModal(null)} />}
    {modal?.type === 'session-apps' && task && !m13Active && <Dialog title={modal.summary ? "使用当前版本新建会话" : "会话应用"} subtitle={modal.summary ? undefined : taskProject.name + ' · ' + task.title} onClose={() => setModal(null)} className="parity-dialog"><SessionApplications task={task} integration={integration} onNewSessionMode={summary => setModal(current => ({ ...current, summary }))} onContinue={() => setModal(null)} nav={next => { setModal(null); nav(next); }} onNewTask={summary => { setModal(null); newApplicationTask(task.project, summary); }} onUse={text => { setIntegrationReference({ taskId: task.id, text, requestId: id() }); setModal(null); }} /></Dialog>}
    {modal?.type === 'task-info' && task && m13Active && <M13TaskInfo task={task} project={taskProject} m13={m13} onClose={() => setModal(null)} onResume={() => { setTasks(old => old.map(t => t.id === task.id ? { ...t, status: 'stopped' } : t)); setModal({ type: 'resume' }); }} />}
    {modal?.type === 'task-info' && task && !m13Active && <Dialog title="任务信息" subtitle={task.title} onClose={() => setModal(null)} className="parity-dialog"><div className="info-list"><div><span>项目</span><strong>{taskProject.name}</strong></div><div><span>AI 配置</span><strong>{profiles.find(p => p.id === task.profile)?.name || task.profileName || '配置已删除'}</strong></div><div><span>模型</span><span>使用 CLI 配置的模型</span></div><div><span>工作目录</span><code>{task.cwd || taskProject.path}</code></div><div><span>注入环境变量</span><code>SMARTDD_PROJECT_ID · SMARTDD_CONFIG_PATH（示例，不显示值）</code></div><div><span>项目配置版本</span><span>v{task.configVersion || 1} / 当前 v{taskProject.configVersion || 1}</span></div><div><span>配置注入自检</span><span>未核验 · 演示任务</span></div><div><span>Skill / MCP 加载</span><span>未核验</span></div><div><span>任务状态</span><span>{task.status === 'running' ? '运行中' : '已停止，可恢复'}</span></div></div><details className="notice"><summary>运行快照与审计路径</summary><code>demo-config-hash · /preview/runtime/audit.json</code><p>数据库诊断 v1.0.0 · SSH v1.0.0 · WillYou MCP</p></details><div className="dialog-footer"><button className="button secondary" disabled={task.archived} onClick={() => { setTasks(old => old.map(t => t.id === task.id ? { ...t, status: 'stopped' } : t)); setModal({ type: 'resume' }); }}>切换 AI 配置恢复</button></div></Dialog>}
    {modal?.type === 'resume' && task && !task.archived && m13Active && <M13ResumeDialog task={task} m13={m13} nav={nav} onClose={() => setModal(null)} onResume={(agent, opts) => { const r = resumedTask(task, agent, m13, opts); setTasks(old => old.map(t => t.id === task.id ? r.task : t)); setModal(null); notify(`已用“${agent.name}”恢复任务（演示）${r.lost ? `；上次的模型不在该智能体里，改用 ${r.task.agent.runModelName}` : ''}`); }} />}
    {modal?.type === 'resume' && task && !task.archived && !m13Active && <Dialog title="恢复任务" subtitle="保留同一运行器，可选择另一套 AI 配置。" onClose={() => setModal(null)}><form onSubmit={e => { e.preventDefault(); const key = new FormData(e.currentTarget).get('profile'); if (!key) return; setTasks(old => old.map(t => t.id === task.id ? { ...t, profile: key, status: 'running' } : t)); setModal(null); }}><label className="field">AI 配置<select name="profile" defaultValue={task.profile}>{profiles.filter(p => p.runner === (profiles.find(x => x.id === task.profile)?.runner || task.runner || 'claude')).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><p className="notice">跨配置恢复时，模型能力可能不同。应用继续引用原固定版本；当前权限和连接重新检查，故障不阻止Agent恢复。本页仅演示。</p><button className="text-button" onClick={() => { setModal(null); nav('settings/ai'); }} type="button">管理 AI 配置</button><div className="dialog-footer"><button className="button primary" disabled={!profiles.some(p => p.runner === (profiles.find(x => x.id === task.profile)?.runner || task.runner || 'claude'))}>恢复任务</button></div></form></Dialog>}
    {modal?.type === 'm13-full-access' && m13Active && <M13FullAccessConfirm m14={m14Preview} onClose={() => setModal(null)} onConfirm={() => { setM13FullConfirmed(true); if (modal.then) modal.then(); else setM13Permission('full'); setModal(null); }} />}
    {modal?.type === 'launch-settings' && m13Active && <M13LaunchSettings project={project} dir={dir} setDirId={setDirId} profile={profile} profiles={homeProfiles} setProfileId={setM13ProfileId} nav={nav} setModal={setModal} onClose={() => setModal(null)} />}
    {modal?.type === 'launch-settings' && !m13Active && <Dialog title="任务配置" subtitle={project.name} onClose={() => setModal(null)} className="parity-dialog"><label className="field">代码目录<select value={dir?.id || ''} onChange={e => setDirId(e.target.value)}>{project.dirs.map(d => <option key={d.id} value={d.id}>{d.label || d.path}{d.isDefault ? ' · 默认' : ''}</option>)}</select></label><code>{dir?.path || '尚未添加代码目录'}</code><label className="field">AI 配置<select value={profile?.id || ''} onChange={e => setProfileId(e.target.value)}>{profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><div className="notice"><h3>启动前能力预览</h3><p>{project.capabilities.db ? '数据库诊断 · ' : ''}{project.capabilities.ssh ? 'SSH · ' : ''}{project.capabilities.mcp ? '项目上下文 MCP' : ''}</p><p>配置版本 v{project.configVersion || 1} · 会话加载尚未核验</p><p>应用：{projectPackages(integration.data, project.id).map(p => (APP_DEFINITIONS.find(a => a.id === p.id)?.name || p.id) + ' v' + p.version).join('、') || '未启用'} · 工具与配套 Skill 随任务带入（模拟）</p></div><div className="dialog-footer"><button className="button secondary" onClick={() => { setModal(null); project.id ? nav('project/' + project.id) : setModal({ type: 'project' }); }}>项目设置</button><button className="button secondary" onClick={() => { setModal(null); nav('settings/ai'); }}>管理 AI 配置</button><button className="button primary" onClick={() => setModal(null)}>完成</button></div></Dialog>}
    {modal?.type === 'import' && <ImportProfilesDialog profiles={profiles} onClose={() => setModal(null)} onImport={items => setProfiles(old => [...old, ...items])} />}
    {modal?.type === 'shortcuts' && <Dialog title="快捷键" onClose={() => setModal(null)}><div className="info-list"><div><span>新建任务</span><kbd>⌘ N</kbd></div><div><span>搜索任务</span><kbd>⌘ K</kbd></div><div><span>启动任务</span><kbd>⌘ Enter</kbd></div><div><span>关闭弹窗</span><kbd>Esc</kbd></div></div></Dialog>}
    {modal?.type === 'preview' && <Dialog title="WillYou 界面预览" subtitle="先确认界面，再接入现有功能。" onClose={() => setModal(null)}><div className="preview-description"><p>本版演示以 Codex 的界面规则重新组织 WillYou 的侧栏、首页、任务页外层、项目页和设置页。</p><p>M8 新增加密导出、接收方解锁预览与路径调整的交互演示。入口在项目“＋”和项目菜单；没有读取真实文件或保存凭据。</p><p>M7 新增语音按钮、Typeless 设置与全局快捷键的交互演示。顶部“M7 · 语音预览”可切换异常场景；没有调用本机 Typeless 或录音。</p><p>中央工作区保留终端。你可以切换页面、添加 Codex 配置、创建示例任务、搜索任务、切换主题，并在演示终端输入命令。</p><p>所有项目、配置、检测和任务结果均为示例，只在本次页面中生效。不会启动模型、读取个人配置或连接数据库、服务器。</p></div><div className="dialog-footer"><button className="button primary" onClick={() => setModal(null)}>开始查看</button></div></Dialog>}
  </div>;
}
