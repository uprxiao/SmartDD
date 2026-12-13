import { archiveAgentTask, registerTaskDraftSaver } from './agent-task-actions';
import { observer } from 'mobx-react-lite';
import { inlineCodeFilePathCandidate,absoluteFilePathMatches,markdownDestinationHostPath } from '@shared/t3-links/markdownLinks';
import { openMessageLink,resolveMessageLink } from './message-links';
import {VoiceButton} from '@renderer/views/voice-controls';
import {voiceStore,textareaVoiceTarget} from '@renderer/core/voice-store';
import {FILE_TERMINAL_DRAG_TYPE,dropFileToAgentComposer} from '@renderer/features/files/terminal-context/store';
import {agentComposerTargets} from './composer-target';
import { panelsFor } from './workspace-panels-store';
import { revealBrowserTab } from '@renderer/features/browser/store';
import { rememberBrowserPresentation } from '@renderer/features/browser/open-presentation';
import { BrowserScriptCard } from '@renderer/features/browser/script-card';
import { BrowserCheckpointCard } from '@renderer/features/browser/checkpoint-card';
// M14 新任务区（阶段 2：单 Agent）。时间线、工作折叠、请求面板（输入框位置）、输入框（档位／模型／排队／停止）。
// 视觉以共享原型 prototypes/m6-codex/?preview=m14 为准，逐项对齐在原型评审基线上继续。
import MarkdownIt, { type Token } from 'markdown-it';
import { installAgentCjkStrong } from './agent-markdown-cjk';
import { Archive, MoreHorizontal, Plug, PanelBottom, PanelRight, Brain, ChevronRight, CircleAlert, CircleStop, Clock3, Copy, FilePenLine, FileSearch, GitBranch, Globe, Image as ImageIcon, Info, List, Loader2, MessageCircle, Network, Pencil, SquareTerminal, Target, ThumbsUp, Trash2, TriangleAlert, WifiOff, Wrench, X } from 'lucide-react';
import { AgentTerminalDrawer } from './agent-terminal';
import { AgentCommandDetails } from './agent-command-details';
import { NativeChildTimeline } from './native-child-timeline';
import { NativeProcessPane } from './native-process-pane';
import { AgentModelPicker } from './agent-model-picker';
import { ComposerPrimaryAction, ComposerStopIcon, QueuedSendIcon } from './composer-primary-action';
import { ANTIGRAVITY_FULL_ACCESS_WARNING, FULL_ACCESS_NOTE, FULL_ACCESS_WARNING } from '@renderer/features/agents/full-access-confirm';
import { PermissionPicker } from '@renderer/features/agents/permission-picker';
import { agentPermissionSchema } from '@shared/agent-permissions';
import { AgentChildSummary, AgentLineage, AgentRelations, anchoredChildSummaries, openRelatedTask, workspaceModeLabel, type Relations } from './agent-relations';
import { AttachmentChips, prepareChip, type Chip, type PreparedAttachment } from './attachment-chips';
import { attachmentImageBlob, MessageWithAttachments } from './attachment-images';
import { attachmentImageMime } from '@shared/agent-attachment-image';
import { applyItem, commandItems, fileItems, findTrigger, skillItems, type Catalog, type MenuItem, type MenuTrigger } from './composer-menu';
import { ComposerMenu, useComposerSkills } from './composer-menu-view';
import { ComposerAddMenu, ComposerGoalMode, GOAL_PLACEHOLDER } from './composer-add-menu';
import { composerGoal } from '@shared/agent-goal';
import { navigation } from '@renderer/core/navigation';
import { agentTasksStore } from '@renderer/core/agent-tasks-store';
import { useAppSettingsKey } from '@renderer/lib/hooks/useAppSettingsKey';
import { AgentDialog } from '@renderer/features/agents/ui';
import { Fragment, createContext, useContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { AgentActivityStatus, AgentRetryProgress } from '@shared/agent-activity';
import type { MailSendReview } from '@shared/mail-execution';
import { BrowserAccessReview, MailReviewCard, mailEdits, type MailEdits } from './agent-business-review';
import { toast } from 'sonner';
import { agentTaskEvent, agentToolsChangedEvent, applicationsChangedEvent, windowShownEvent } from '@shared/events';
import { rpcErrorMessage } from '@shared/ipc/rpc';
import { events, rpc } from '@renderer/lib/ipc';
import { useProject } from '@renderer/lib/hooks/useProjects';
import { buildTimeline, independentChildResult, visibleRunDiagnostics, retainOlderTimeline, formatDuration, requestForm, requestOptions, requestTitle, workLabel, workSegments, summarizeTools, type RequestForm, type TurnGroup, type TurnInfo, type TimelineItem, type TimelineRequest } from './agent-timeline';
import { AgentMermaid, closedMermaid, type MarkdownDiagramEnv } from './agent-mermaid';
import './agent-tasks.css';

type Snapshot = Awaited<ReturnType<typeof rpc.agentTasks.snapshot>>;
type Profile = Awaited<ReturnType<typeof rpc.agentTasks.profiles>>[number];
const NOTICE_LABEL: Record<string, string> = { configWarning: '配置提示', warning: '提示', deprecationNotice: '弃用提示', guardianWarning: '自动审核提示', settingSkipped: '所选推理强度未应用', directoryHandoff: '目录交接', portableContextRecovery: '原生会话安全恢复', portableResultRecovery: '已恢复待交接子任务结果' };
const RESULT_STATUS: Record<string, string> = { completed: '已完成', finished: '已完成', canceled: '已取消', failed: '失败', unknown: '结果未知' };
const STATUS_LABEL: Record<string, string> = { idle: '', working: '工作中', waiting: '等待你处理', needs_attention: '需要你处理', completed: '已完成', stopped: '已停止', failed: '失败', limited: '受限' };
const LIMIT_LABEL: Record<string, string> = { usage: '额度已用完', rate: '请求过于频繁，已被限流', context: '上下文已达上限', output: '输出长度到上限' };
const COMPACTION_LABEL: Record<AgentActivityStatus, string> = {
  running: '正在压缩上下文…', completed: '上下文已压缩', failed: '上下文压缩失败', interrupted: '上下文压缩已中断',
};
const RETRY_LABEL: Record<AgentActivityStatus, string> = {
  running: '模型请求异常，正在重试', completed: '模型请求已恢复', failed: '模型请求重试失败', interrupted: '模型请求重试已中断',
};
/** 短暂抖动不提示；等待较久时说明重试前模型多久没有返回数据，便于区分上游无响应与执行器卡住。 */
const RETRY_WAIT_NOTICE_MS = 30_000;

function waitDuration(ms: number) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} 秒`;
  return s % 60 ? `${Math.floor(s / 60)} 分 ${s % 60} 秒` : `${s / 60} 分钟`;
}

function retryWaitText(retry: AgentRetryProgress, status: AgentActivityStatus) {
  if (!retry.waitedMs || retry.waitedMs < RETRY_WAIT_NOTICE_MS) return '';
  const d = waitDuration(retry.waitedMs), live = status === 'running';
  return retry.noResponse
    ? ` · ${live ? '' : '此前'}模型 ${d}未返回响应`
    : ` · ${live ? '已' : '此前'} ${d}未收到模型数据`;
}

function activityStatus(status: AgentActivityStatus, turnStatus?: TurnGroup['status']): AgentActivityStatus {
  if (status !== 'running') return status;
  // A task reopened after a lost process may have only the last live activity revision.
  if (turnStatus === 'interrupted' || turnStatus === 'unknown' || turnStatus === 'canceled') return 'interrupted';
  if (turnStatus === 'completed' || turnStatus === 'failed') return 'failed';
  return 'running';
}

function subscribeToNetwork(onChange: () => void) {
  window.addEventListener('offline', onChange);
  window.addEventListener('online', onChange);
  return () => {
    window.removeEventListener('offline', onChange);
    window.removeEventListener('online', onChange);
  };
}

function TaskOfflineNotice() {
  const offline = useSyncExternalStore(subscribeToNetwork, () => navigator.onLine === false);
  return offline ? <div className="agent-offline-notice" role="status"><WifiOff size={15} aria-hidden />网络已断开</div> : null;
}

async function changedHistoryIds(taskId: string, from: number, through: number, cached: ReadonlySet<string>, active: () => boolean) {
  const changed = new Set<string>();
  let seq = from;
  while (active() && seq < through) {
    const page = await rpc.agentTasks.events(taskId, seq, through);
    if (!page.length) return null;
    for (const event of page) {
      if (event.taskId !== taskId || event.seq !== seq + 1 || event.seq > through) return null;
      seq = event.seq;
      if (event.itemId && cached.has(event.itemId) && (event.type === 'item.updated' || event.type === 'item.deleted' || event.type === 'reply.liked')) changed.add(event.itemId);
    }
  }
  return seq === through ? [...changed] : null;
}

async function readHistoryItems(taskId: string, itemIds: string[], active: () => boolean) {
  const result: TimelineItem[] = [];
  for (let index = 0; active() && index < itemIds.length; index += 8) {
    result.push(...await rpc.agentTasks.historyItems(taskId, itemIds.slice(index, index + 8)));
  }
  return result;
}

// 消息里的链接在阶段 5 按 T3 规则接入路由；此前只显示为文字，不打开任何地址。
const md = new MarkdownIt({ html: false, linkify: true, breaks: false }).use(installAgentCjkStrong);
const validateMarkdownLink = md.validateLink.bind(md);
// File links are routed through the host's task-root checks; the link never navigates the renderer.
md.validateLink = url => validateMarkdownLink(url) || (/^file:\/\/(?:localhost)?\/(?![/\\])/i.test(url) && markdownDestinationHostPath(url) !== null);
// GFM-style automatic web links: explicit HTTP(S) and www., never fuzzy domains or emails.
type LinkMatch = { raw: string; url: string };
type Linkifier = {
  set(options: { fuzzyLink: boolean; fuzzyEmail: boolean }): Linkifier;
  add(prefix: string, rule: null | {
    validate(text: string, offset: number, parser: Linkifier): number;
    normalize(match: LinkMatch): void;
  }): Linkifier;
  testSchemaAt(text: string, schema: string, offset: number): number;
};
const linkifier = (md as unknown as { linkify: Linkifier }).linkify;
linkifier.set({ fuzzyLink: false, fuzzyEmail: false }).add('//', null).add('ftp:', null).add('mailto:', null).add('www.', {
  validate(text, offset, parser) {
    const prefix = '//www.';
    return Math.max(0, parser.testSchemaAt(prefix + text.slice(offset), 'http:', 0) - prefix.length);
  },
  normalize(match) { match.url = 'http://' + match.raw; },
});
// 本项目的 markdown-it 类型声明只含最小接口；这里只覆盖链接与图片的渲染规则。
const mdRules = (md as unknown as { renderer: { rules: Record<string, (tokens: Token[], idx: number, options: unknown, env: MarkdownDiagramEnv) => string> } }).renderer.rules;
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const anchor=(href:string,label:string)=>`<a href="#" data-agent-link="${escapeHtml(encodeURIComponent(href))}">${label}</a>`;
mdRules.link_open = (tokens,idx) => `<a href="#" data-agent-link="${escapeHtml(encodeURIComponent((tokens[idx] as any).attrGet('href')??''))}">`;
mdRules.link_close = () => '</a>';
mdRules.table_open = () => '<div class="agent-table-scroll" role="region" aria-label="回复表格" tabindex="0"><table>';
mdRules.table_close = () => '</table></div>';
mdRules.code_inline=(tokens,idx)=>{const text=tokens[idx].content,path=inlineCodeFilePathCandidate(text);return '<code>'+(path?anchor(path,escapeHtml(text)):escapeHtml(text))+'</code>';};
mdRules.text=(tokens,idx)=>{const text=tokens[idx].content;if(tokens.slice(0,idx).reduce((n,t)=>n+((t as any).type==='link_open'?1:(t as any).type==='link_close'?-1:0),0)>0)return escapeHtml(text);const matches=absoluteFilePathMatches(text);let pos=0,out='';for(const m of matches){out+=escapeHtml(text.slice(pos,m.index))+anchor(m.path,escapeHtml(m.path));pos=m.index+m.path.length;}return out+escapeHtml(text.slice(pos));};
// 代码块带“在终端运行”：把完整命令送入本任务手动终端的输入行，不自动执行（用例 A52）。
mdRules.fence = (tokens, idx, _options, env) => {
  const t = tokens[idx];
  const lang = String(t.info ?? '').trim().split(/\s+/)[0];
  if (env?.diagrams && closedMermaid(t, env)) {
    const slot = env.diagrams.push({ source: t.content }) - 1;
    return `<div class="agent-mermaid-slot" data-agent-mermaid="${slot}"></div>`;
  }
  const runnable = !lang || /^(sh|bash|zsh|shell|console|fish)$/i.test(lang);
  return `<div class="agent-code">${runnable ? `<button type="button" class="agent-run-in-terminal" data-code="${escapeHtml(encodeURIComponent(t.content))}">在终端运行</button>` : ''}<pre><code>${escapeHtml(t.content)}</code></pre></div>`;
};
mdRules.image = (tokens, idx) => `<span class="agent-link-text">[${escapeHtml(tokens[idx].content)}]</span>`;

export { newClientInputId } from './agent-ids';
import { newClientInputId } from './agent-ids';

/** 由任务区提供：把代码块命令送进手动终端。 */
const ArchivedScope = createContext(false);
const NativeProcessScope = createContext<(item: TimelineItem) => void>(() => {});
const RelationsScope = createContext<Relations|null>(null);
const RunInTerminal = createContext<null|((code:string)=>void)>(null);
function Markdown({ text, itemId, readOnly = false,scheduled=false, streaming=false }: { text: string; itemId?: string; readOnly?: boolean;scheduled?:boolean;streaming?:boolean }) {
  const archived=useContext(ArchivedScope),taskId=useContext(TaskScope),terminal=useContext(RunInTerminal);const [menu,setMenu]=useState<{href:string;x:number;y:number}|null>(null);
  const passive = archived || readOnly;
  const route=(href:string,external=false)=>{if(!itemId){toast.message('这条内容仍在生成，完成后再打开链接');return;}if(scheduled)navigation.openAgentTask(taskId);void openMessageLink(taskId,itemId,href,external).catch(e=>toast.error(rpcErrorMessage(e)));};
  const rendered = useMemo(() => {
    const normalized = text.replace(/\r\n?/g, '\n');
    const env: MarkdownDiagramEnv = { diagrams: [], streaming, sourceLines: normalized.split('\n').length,
      endsWithNewline: normalized.endsWith('\n') };
    const html = md.render(text, env as unknown as Record<string, unknown>);
    const body = passive||scheduled ? html.replace(/<button[^>]*class="agent-run-in-terminal"[^>]*>[\s\S]*?<\/button>/g,'') : html;
    return { html: readOnly ? body.replace(/<a href="#" data-agent-link="[^"]*">([\s\S]*?)<\/a>/g, '$1') : body, diagrams: env.diagrams };
  }, [text,passive,readOnly,scheduled,streaming]);
  const host = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<HTMLElement[]>([]);
  useLayoutEffect(() => {
    const next = [...host.current?.querySelectorAll<HTMLElement>('[data-agent-mermaid]') ?? []];
    setTargets(old => old.length === next.length && old.every((el, index) => el === next[index]) ? old : next);
  }, [rendered.html]);
  return <><div ref={host} className="agent-md" onContextMenu={e=>{if(passive)return; const link=(e.target as HTMLElement).closest<HTMLElement>('[data-agent-link]');if(link?.dataset.agentLink){e.preventDefault();setMenu({href:decodeURIComponent(link.dataset.agentLink),x:Math.min(e.clientX,window.innerWidth-210),y:Math.min(e.clientY,window.innerHeight-180)});}}} dangerouslySetInnerHTML={{ __html: rendered.html }} onClick={e => {
    if (passive) { e.preventDefault(); return; }
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.agent-run-in-terminal');
    if (btn?.dataset.code) terminal?.(decodeURIComponent(btn.dataset.code));
    const link=(e.target as HTMLElement).closest<HTMLElement>('[data-agent-link]');if(link?.dataset.agentLink){e.preventDefault();route(decodeURIComponent(link.dataset.agentLink),e.metaKey||e.ctrlKey);}
  }} />{rendered.diagrams.map((diagram, index) => targets[index] && <AgentMermaid key={index} source={diagram.source} target={targets[index]}/>)}
    {!passive&&menu&&<><button type='button' className='agent-context-scrim' aria-label='关闭链接菜单' onClick={()=>setMenu(null)}/><div className='agent-link-menu' style={{left:menu.x,top:menu.y}}><button type='button' onClick={()=>{route(menu.href);setMenu(null);}}>打开</button><button type='button' onClick={()=>{route(menu.href,true);setMenu(null);}}>在外部编辑器打开</button><button type='button' onClick={()=>{if(itemId)void resolveMessageLink(taskId,itemId,menu.href).then(r=>navigator.clipboard.writeText(r.kind==='file'?r.absolutePath:r.url)).then(()=>toast.success('已复制完整路径')).catch(e=>toast.error(rpcErrorMessage(e)));setMenu(null);}}>复制完整路径</button></div></>}</>;
}
export function ScheduledReply({text,itemId,taskId,archived}:{text:string;itemId:string;taskId:string;archived:boolean}){
  return <TaskScope.Provider value={taskId}><Markdown text={text} itemId={itemId} scheduled readOnly={archived}/></TaskScope.Provider>;
}


const DEFAULT_COMMANDS: Record<string, string[]> = { 'codex-app-server': ['goal', 'compact', 'review'], 'claude-sdk': ['goal', 'compact', 'init'] };
type RangeChunk = { chunk: string; next: number; done: boolean; revision?: number };
/**
 * 按字节偏移分段读取完整正文并解析（复核 NR06、FR02）。首段带回修订号，后续段按该修订读取；
 * 读取中途内容被更新时服务端拒绝，从头按新修订重读，不拼接不同修订的片段（复核 SR05）。
 */
async function readRange(read: (offset: number, revision?: number) => Promise<RangeChunk>, signal?: AbortSignal): Promise<{ value: any; revision?: number }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    let off = 0, text = '', revision: number | undefined;
    try {
      for (let i = 0; i < 1000; i++) {
        signal?.throwIfAborted();
        const r = await read(off, revision);
        signal?.throwIfAborted();
        if (i === 0) revision = r.revision;
        text += r.chunk;
        if (r.done) return { value: JSON.parse(text), revision };
        if (r.next <= off) throw new Error('读取完整内容失败');
        off = r.next;
      }
    } catch (e) { if (attempt < 2 && /已更新/.test(rpcErrorMessage(e))) continue; throw e; }
  }
  throw new Error('读取完整内容失败');
}
/** 读取指定修订的条目全文；条目已推进到其他修订时服务端拒绝，不返回别的修订的内容。 */
const TaskScope = createContext('');
type TimelineActions = { unsent(turnId: string | null): boolean; retry(turnId: string): void; restore(turnId: string): void; editMessage(text: string): void; continuation(itemId:string): (() => void) | undefined; busy: boolean };
const TimelineActionScope = createContext<TimelineActions | null>(null);

function UserMessageEditor({ initial, hasDraft, blocked, onApply, onClose }: {
  initial: string; hasDraft: boolean; blocked: boolean; onApply(text: string): void; onClose(): void;
}) {
  const [value, setValue] = useState(initial);
  return <AgentDialog title="编辑消息" wide onClose={onClose}
    sub="编辑后填回当前输入框，不会改写历史消息或自动发送。"
    footer={<><button type="button" className="m10-button" onClick={onClose}>取消</button>
      <button type="button" className="m10-button primary" disabled={blocked || !value.trim()} onClick={() => onApply(value)}>{hasDraft ? '替换输入框' : '填入输入框'}</button></>}>
    {hasDraft && <p className="agent-message-edit-note">输入框已有草稿，确认将替换其中的文字。</p>}
    <textarea className="agent-message-edit-input" aria-label="消息内容" value={value} autoFocus rows={8}
      onChange={event => setValue(event.target.value)} />
    <p className="agent-message-edit-note">只填入文字；原消息的附件不会重新加入，当前输入框已有的附件保持不变。</p>
    {blocked && <p className="agent-message-edit-note" role="status">请先完成当前草稿保存或发送操作。</p>}
  </AgentDialog>;
}

/**
 * 截断条目的全文（复核 FR04）。缓存按条目＋修订有效（复核 SR05）：修订推进后旧全文作废，已展开的自动按新修订重取；
 * 迟到的旧读取结果不写回；复制等操作只用当前修订的全文。
 */
function useFullPayload(item: TimelineItem) {
  const taskId = useContext(TaskScope);
  const key = `${taskId}:${item.itemId}:${item.revision}`;
  const [full, setFull] = useState<{ key: string; payload: any } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const current = useRef(key); current.current = key;
  const reading = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    reading.current = controller;
    return () => controller.abort();
  }, [taskId, item.itemId]);
  const valid = full && full.key === key ? full.payload : null;
  const truncated = !!item.payload?.truncated && !valid;
  const stream = useRef(false);
  if (item.type === 'assistant_message' && item.terminal === null) stream.current = true;
  const followStream = item.type === 'assistant_message' && stream.current;
  const lastText = useRef<{ scope: string; text: string } | null>(null);
  const scope = `${taskId}:${item.itemId}`;
  const confirmed = valid ?? (!truncated ? item.payload : null);
  if (followStream && typeof confirmed?.text === 'string') lastText.current = { scope, text: confirmed.text };
  // A revision can cross the IPC preview threshold mid-stream. Keep the
  // longer, already displayed prefix while fetching that revision's body;
  // never concatenate it with unrelated text or use it for copying.
  const previous = followStream && truncated && lastText.current?.scope === scope
    && typeof item.payload?.text === 'string' && lastText.current.text.startsWith(item.payload.text)
    ? lastText.current.text : undefined;
  const load = async (silent = false, revisionSignal?: AbortSignal): Promise<any> => {
    const want = key;
    const ownerSignal = reading.current?.signal;
    const signal = ownerSignal && revisionSignal ? AbortSignal.any([ownerSignal, revisionSignal]) : ownerSignal;
    if (!signal || signal.aborted) return null;
    try {
      const { value } = await readRange(off => rpc.agentTasks.itemBody(taskId, item.itemId, off, item.revision), signal);
      if (signal.aborted) return null;
      // 读取期间条目已更新：旧结果不写回，也不交给复制／下载。
      if (current.current !== want) { if (!silent) toast.message('内容已更新，请重试'); return null; }
      // 旧版本只剩前缀与摘要的截断记录不是全文：不缓存，明确失败（复核 T02）。
      if (isLegacyTruncated(value)) { if (!silent) toast.error('历史只保留了开头部分，无法读取全文'); return null; }
      setFull({ key: want, payload: value }); setExpanded(true); return value;
    } catch (e) {
      if (!signal.aborted && !silent) toast.error(`读取完整内容失败：${rpcErrorMessage(e)}`);
      return null;
    }
  };
  useEffect(() => {
    if (!(expanded || followStream) || !item.payload?.truncated || valid) return;
    const revision = new AbortController();
    void load(followStream, revision.signal);
    return () => revision.abort();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const preview = previous !== undefined ? { ...item.payload, text: previous } : item.payload;
  return { payload: valid ?? preview ?? {}, truncated, load };
}
/** 历史正文是否不完整：超过保存上限按结构截短（storedTruncated），或旧版本的通用截断记录。 */
const isLegacyTruncated = (v: any) => !!v && v.truncated === true && typeof v.sha256 === 'string' && 'head' in v && !v.storedTruncated;
const isIncomplete = (v: any) => !!v && (v.storedTruncated === true || isLegacyTruncated(v));
/**
 * 正文完整性的统一展示（复核 U02）：预览→“展开全文”；不可恢复的部分内容→明确提示；完整→不显示。
 * 普通条目与工作过程条目共用，避免展开后把残缺内容呈现为已经完整。
 */
function Completeness({ truncated, payload, onExpand }: { truncated: boolean; payload: any; onExpand: () => void }) {
  if (truncated) return <ExpandButton onClick={onExpand} />;
  if (isIncomplete(payload)) return <div className="agent-limited" role="note">内容超过保存上限，只保留了开头部分，后面的内容无法恢复</div>;
  return null;
}
function ExpandButton({ onClick }: { onClick: () => void }) {
  return <button type="button" className="agent-older" onClick={onClick}>内容较长，已截断显示 · 展开全文</button>;
}

function ReplyActions({ item, copy, stamp }: { item: TimelineItem; copy?: () => void; stamp: Date }) {
  const taskId = useContext(TaskScope), archived = useContext(ArchivedScope);
  const [liked, setLiked] = useState(!!item.liked);
  const [busy, setBusy] = useState<'like' | 'branch'>();
  useEffect(() => setLiked(!!item.liked), [item.liked]);

  const toggleLike = async () => {
    setBusy('like');
    try {
      const result = await rpc.agentTasks.setReplyLiked(taskId, item.itemId, !liked);
      setLiked(result.liked);
    } catch (e) { toast.error(rpcErrorMessage(e)); }
    finally { setBusy(undefined); }
  };
  const branch = async () => {
    setBusy('branch');
    try {
      const { taskId: branchId } = await rpc.agentTasks.branchFromReply(taskId, item.itemId);
      void agentTasksStore.refresh();
      navigation.openAgentTask(branchId);
    } catch (e) { toast.error(rpcErrorMessage(e)); }
    finally { setBusy(undefined); }
  };
  const likeLabel = liked ? '取消点赞' : '点赞';
  return <div className="agent-reply-actions" role="group" aria-label="回复操作">
    {copy && <button type="button" className="agent-head-btn" aria-label="复制回复" title="复制回复" onClick={copy}><Copy size={14} aria-hidden/></button>}
    {!archived && <button type="button" className="agent-head-btn" aria-label={likeLabel} title={likeLabel} aria-pressed={liked}
      disabled={!!busy} onClick={() => void toggleLike()}><ThumbsUp size={14} aria-hidden/></button>}
    <button type="button" className="agent-head-btn" aria-label="分支到新聊天" title="分支到新聊天"
      disabled={!!busy} onClick={() => void branch()}><GitBranch size={14} aria-hidden/></button>
    {!Number.isNaN(stamp.getTime()) && <time dateTime={stamp.toISOString()} title={stamp.toLocaleString()}>
      {stamp.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })}
    </time>}
  </div>;
}

function ItemRow({ item, finalReply, completedAt, turnStatus }: {
  item: TimelineItem; finalReply?: boolean; completedAt?: string | null; turnStatus?: TurnGroup['status'];
}) {
  const useTaskId=useContext(TaskScope);
  const archived=useContext(ArchivedScope);
  const relations=useContext(RelationsScope);
  const actions = useContext(TimelineActionScope);
  const [showMessage, setShowMessage] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);
  const [userMessageBusy, setUserMessageBusy] = useState(false);
  const { payload: p, truncated, load } = useFullPayload(item);
  // 复制／下载计划先取得全文；读不到就提示失败，不输出残缺内容（复核 FR04）。
  // 正文不完整（超过保存上限）或读不到计划字段时提示失败，不复制／下载空的或残缺的内容（复核 T02）。
  const planText = async (): Promise<string | null> => {
    const src = truncated ? await load() : p;
    if (!src) return null;
    if (isIncomplete(src)) { toast.error('计划超过保存上限，历史只保留了开头部分，无法复制或下载全文'); return null; }
    if (typeof src.plan !== 'string') { toast.error('读取完整计划失败'); return null; }
    return src.plan;
  };
  const copyPlan = async () => { const t = await planText(); if (t === null) return; try { await navigator.clipboard.writeText(t); toast.success('已复制计划'); } catch (e) { toast.error(`复制失败：${rpcErrorMessage(e)}`); } };
  const downloadPlan = async () => { const t = await planText(); if (t === null) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/markdown' })); a.download = 'plan.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const saveProjectPlan = async () => {
    setSavingPlan(true);
    try {
      const receipt = await rpc.agentTasks.saveProjectPlan(useTaskId, item.itemId, item.revision);
      if (receipt.cleanupPending) toast.warning('计划已保存到任务目录的计划.md，临时材料待核对清理');
      else toast.success('计划已保存到任务目录的计划.md');
    } catch (e) { toast.error(`保存计划失败：${rpcErrorMessage(e)}`); }
    finally { setSavingPlan(false); }
  };
  const more = <Completeness truncated={truncated} payload={p} onExpand={() => void load()} />;
  switch (item.type) {
    case 'user_message': {
      const message = String(p.text ?? '');
      const stamp = new Date(item.createdAt);
      const hasTime = !Number.isNaN(stamp.getTime());
      const hasText = !!message || truncated;
      const messageAction = async (kind: 'copy' | 'edit') => {
        setUserMessageBusy(true);
        try {
          const value = truncated ? await load() : p;
          if (!value) return;
          if (isIncomplete(value)) { toast.error('历史只保留了开头部分，无法复制或编辑完整消息'); return; }
          if (typeof value.text !== 'string' || !value.text.trim()) return;
          if (kind === 'edit') actions?.editMessage(value.text);
          else {
            await navigator.clipboard.writeText(value.text);
            toast.success('已复制消息');
          }
        } catch (e) { toast.error(`复制失败：${rpcErrorMessage(e)}`); }
        finally { setUserMessageBusy(false); }
      };
      const fold = !truncated && !isIncomplete(p) && (message.length > 600 || message.split('\n', 9).length > 8);
      const preview = message.slice(0, 600).split('\n').slice(0, 8).join('\n').replace(/[\uD800-\uDBFF]$/, '');
      const body = <div className="agent-user-message">
        {fold && !showMessage ? preview + '…' : message}
        {fold && <button type="button" className="agent-inline-action agent-fold" aria-expanded={showMessage} onClick={() => setShowMessage(!showMessage)}>{showMessage ? '收起全文' : '显示全文'}</button>}
        <Completeness truncated={truncated} payload={p} onExpand={() => { setShowMessage(true); void load(); }}/>
      </div>;
      return <div data-history-row={item.itemId} className="agent-user"><div className="agent-user-card"><div className="agent-user-bubble">
        {Array.isArray(p.attachments) && p.attachments.length > 0
          ? <MessageWithAttachments attachments={p.attachments} taskId={useTaskId} turnId={item.turnId}>{body}</MessageWithAttachments>
          : body}
        {!archived && item.turnId && actions?.unsent(item.turnId) && <div className="agent-inline-actions"><span>发送失败</span>
          <button type="button" disabled={actions.busy} onClick={() => actions.retry(item.turnId!)}>重试</button>
          <button type="button" disabled={actions.busy} onClick={() => actions.restore(item.turnId!)}>放回输入框</button>
        </div>}
      </div>{(hasText || hasTime) && <div className="agent-user-actions" role="group" aria-label="消息操作">
        {hasTime && <time dateTime={stamp.toISOString()} title={stamp.toLocaleString()}>{stamp.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })}</time>}
        {hasText && <button type="button" className="agent-head-btn" title="复制消息" aria-label="复制消息" disabled={userMessageBusy} onClick={() => void messageAction('copy')}><Copy size={14} aria-hidden /></button>}
        {hasText && !archived && actions && <button type="button" className="agent-head-btn" title="编辑消息" aria-label="编辑消息" disabled={userMessageBusy} onClick={() => void messageAction('edit')}><Pencil size={14} aria-hidden /></button>}
      </div>}</div></div>;
    }
    case 'assistant_message': {
      const text = String(p.text ?? '');
      const streaming = item.terminal === null;
      const stamp = new Date(completedAt || item.updatedAt || item.createdAt);
      const copy = async () => {
        const value = truncated ? await load() : p;
        if (!value) return;
        if (isIncomplete(value)) { toast.error('历史只保留了开头部分，无法复制完整回复'); return; }
        if (typeof value.text !== 'string' || !value.text.trim()) return;
        try { await navigator.clipboard.writeText(value.text); toast.success('已复制回复'); }
        catch (e) { toast.error(`复制失败：${rpcErrorMessage(e)}`); }
      };
      return <div data-history-row={item.itemId} className={`agent-assistant${streaming ? ' streaming' : ''}`}><Markdown itemId={streaming ? undefined : item.itemId} text={text} streaming={streaming || truncated} />{more}
        {streaming && p.streamTruncated === true && <p className="agent-limited" role="status">部分内容未在流式预览中显示，完成后可查看全文。</p>}
        {item.terminal === 'unconfirmed' && <p className="agent-limited" role="note">回复未取得完整结束确认，已保留收到的正文。{p.streamTruncated === true ? '部分流式内容超过保留上限。' : ''}</p>}
        {finalReply && (text.trim() || truncated) && <ReplyActions item={item} stamp={stamp}
          copy={truncated || !isIncomplete(p) ? () => void copy() : undefined}/>}
      </div>;
    }
    case 'proposed_plan': return <div data-history-row={item.itemId} className="agent-plan"><div className="agent-plan-head">计划 · Claude Code 计划模式</div><Markdown itemId={item.itemId} text={String(p.plan ?? '')} />{more}
      <div className="agent-plan-actions"><button type="button" onClick={() => void copyPlan()}>复制</button>
        <button type="button" onClick={() => void downloadPlan()}>下载</button>
        {!archived && <button type="button" disabled={savingPlan} onClick={() => void saveProjectPlan()}>保存到项目</button>}</div></div>;
    case 'todo_list': {
      const entries: {id:string;status:string;subject:string}[] = p.entries ?? [];
      return <div data-history-row={item.itemId} className="agent-todo"><header><b>待办清单</b><span>{entries.filter(e => e.status === 'completed').length}/{entries.length}{truncated ? '（预览）' : ''}</span></header>
        {entries.map(e => <div key={e.id} className={`agent-todo-row ${e.status}`}><span className="agent-todo-box" aria-hidden>{e.status === 'completed' ? '✓' : ''}</span>{e.subject}</div>)}{more}</div>;
    }
    case 'subtask':
    case 'thread_created': {
      const child = relations?.children.find(value=>value.childTaskId===p.childTaskId);
      const mode = workspaceModeLabel(child?.workspaceMode??p.workspaceMode,child?.access??p.access,child?.workspace?.branch);
      const detail = [p.target?.name, item.type === 'thread_created' ? p.model ?? '默认模型' : null, mode ?? '已接受委派', p.notice].filter(Boolean).join(' · ');
      return <div data-history-row={item.itemId} className="agent-child-result">
        <button type="button" onClick={()=>openRelatedTask(useTaskId,p.childTaskId,child?.archived??archived)}>宿主子任务 · {p.title}</button>
        <small>{detail}</small>{more}
      </div>;
    }
    case 'files_changed': return <ChangeCard payload={p} />;
    case 'notification': {
      if(useTaskId&&p.sourceKind==='browser_checkpoint'&&p.checkpoint){
        return <BrowserCheckpointCard taskId={useTaskId} receipt={p.checkpoint} archived={archived}/>;
      }
      const receipt = p.result?.value;
      const script=receipt?.data?.result;
      if(useTaskId&&receipt?.source?.appId==='browser'&&['browser.script.run','browser.script.resume'].includes(receipt.capabilityId)
            &&typeof script?.executionId==='string'){
        return <BrowserScriptCard taskId={useTaskId} executionId={script.executionId} archived={archived}/>;
      }
      const pageId = receipt?.data?.pageId;
      if (p.status === 'finished' && receipt?.status === 'ok' && receipt.source?.appId === 'browser'
        && ['browser.tab.create','browser.tab.open'].includes(receipt.capabilityId) && typeof pageId === 'string') {
        return <div data-history-row={item.itemId} className="agent-child-result">
          <b>{receipt.capabilityId==='browser.tab.open'&&receipt.data.reused?'内置浏览器已复用标签':'内置浏览器已创建标签'}</b>
          {typeof receipt.data?.url === 'string' && <small>{receipt.data.url}</small>}
          {!archived && useTaskId && <button type="button" onClick={() => void revealBrowserTab(useTaskId, pageId)
            .catch(error => toast.error(rpcErrorMessage(error)))}>查看网页标签</button>}
        </div>;
      }
      return <div data-history-row={item.itemId} className="agent-child-result"><b>{p.title ?? '任务结果'} · {RESULT_STATUS[p.status] ?? p.status ?? '已收到'}</b>{p.childTaskId && <button type="button" onClick={() => openRelatedTask(useTaskId,p.childTaskId,archived)}>查看子任务</button>}<small>来源：{p.sourceKind === 'child_result' ? '子任务结果' : '宿主业务通知'}</small>{(p.summary||p.error||p.result)&&<pre>{p.summary??p.error??JSON.stringify(p.result,null,2)}</pre>}{more}</div>;
    }
    case 'error': {
      const retry = p.retry as AgentRetryProgress | undefined;
      const count = retry?.attempt ? ` · ${retry.attempt}${retry.maxAttempts ? `/${retry.maxAttempts}` : ' 次'}` : '';
      if (retry && !p.limited) {
        const status = activityStatus(retry.status, turnStatus);
        const delay = status === 'running' && retry.retryDelayMs
          ? ` · ${retry.retryDelayMs < 1000 ? retry.retryDelayMs + ' 毫秒' : retry.retryDelayMs / 1000 + ' 秒'}后重试`
          : '';
        const waited = retryWaitText(retry, status);
        const http = retry.httpStatus ? ` · HTTP ${retry.httpStatus}` : '';
        return <div data-history-row={item.itemId} className="agent-retry-activity" data-status={status}>
          <div role="status">{status === 'running' && <Loader2 size={13} className="spin" aria-hidden />}{RETRY_LABEL[status]}{count}{delay}{waited}{http}</div>
          {status === 'failed' && (p.message || p.code) && <details>
            <summary>查看错误详情</summary><pre>{String(p.message ?? p.code)}</pre>{more}
          </details>}
        </div>;
      }
      if (!p.limited) return <div data-history-row={item.itemId} className="agent-error agent-error-details">
        <details><summary><CircleAlert size={15} aria-hidden/>查看错误详情</summary>
          <pre>{String(p.message ?? p.code ?? '未提供错误详情')}</pre>
          {p.code && p.message && <small>{String(p.code)}</small>}{more}
        </details>
      </div>;
      const { kind, resetAt } = p.limited;
      const resume = actions?.continuation(item.itemId);
      return <div data-history-row={item.itemId} className="agent-limit-card" role="status"><TriangleAlert size={16}/><div><b>{LIMIT_LABEL[kind] ?? '受限'}</b>
        {retry && <small>{RETRY_LABEL.failed}{count}</small>}
        <small>{kind === 'output' ? '部分回答已保留，可手动继续。' : `本轮已暂停，部分结果已保留。${resetAt ? `可在 ${resetAt} 后` : '稍后'}手动继续（不会自动换账号或到点重跑）。`}</small>{more}</div>
        {resume && <button type="button" className="agent-inline-action" disabled={actions?.busy} onClick={resume}>继续</button>}
      </div>;
    }
    case 'compaction': {
      const status = activityStatus(p.status ?? 'completed', turnStatus);
      return <div data-history-row={item.itemId} className="agent-divider agent-compaction-activity" role="status" data-status={status} title={p.message}>
        <span>{status === 'running' && <Loader2 size={13} className="spin" aria-hidden />}{COMPACTION_LABEL[status]}</span>
      </div>;
    }
    case 'provider_switch': {
      const describe = (model?: string, effort?: string) => [model || '执行器默认', effort === 'max' ? '最高' : effort === 'ultra' ? 'Ultra' : effort].filter(Boolean).join(' · ');
      return <div data-history-row={item.itemId} className="agent-divider">{p.kind === 'model_choice_ack' ? `${describe(p.toModel, p.toEffort)} · ${p.future ? '执行器已接收后续回合配置' : '新回合已接收配置'}` : p.kind === 'model_choice' ? `已设置 ${describe(p.fromModel, p.fromEffort)} → ${describe(p.toModel, p.toEffort)} · 后续回合应用` : `此处切换到 ${p.toName ?? p.to}`}{more}</div>;
    }
    case 'handoff': return <details data-history-row={item.itemId} className="agent-notice"><summary>{p.kind === 'full' ? '已准备全量交接' : '已准备增量交接'}{(p.omittedCount ?? p.omissions?.length) ? ` · ${p.omittedCount ?? p.omissions.length} 项未交接` : ''}</summary><pre>{p.text}</pre>{p.omissions?.map((x: any) => <div key={x.itemId}>{x.itemId}：{x.reason}</div>)}{more}</details>;
    case 'omission_notice': return <div data-history-row={item.itemId} className="agent-limited">{p.detail}{more}</div>;
    case 'system_notice': {
      if (p.code === 'unknownNativeItem' && p.detail === 'imageView') {
        return <details data-history-row={item.itemId} className="agent-notice agent-system-notice info"><summary><ImageIcon size={15} aria-hidden/>查看图片 · 旧版记录</summary>
          <pre>旧版仅记录了条目类型，未保存图片路径和次数；这不是原生执行错误。</pre>{more}</details>;
      }
      const severity = p.severity === 'error' ? 'error' : p.severity === 'warning' || ['warning','configWarning','guardianWarning','deprecationNotice'].includes(p.code) ? 'warning' : 'info';
      const Icon = severity === 'error' ? CircleAlert : severity === 'warning' ? TriangleAlert : Info;
      return <details data-history-row={item.itemId} className={`agent-notice agent-system-notice ${severity}`}><summary><Icon size={15}/>{p.title ?? NOTICE_LABEL[String(p.code)] ?? '提示'}</summary><pre>{String(p.detail ?? '')}</pre>{more}</details>;
    }
    default: return null;
  }
}

type ChangedFile = { path: string; added: number | null; removed: number | null; binary: boolean };
function ChangeCard({ payload }: { payload: {turnId:string; fileCount:number; files?:ChangedFile[]} }) {
  const taskId = useContext(TaskScope);
  const {turnId, fileCount, files} = payload;
  const [loaded, setLoaded] = useState<{turnId:string; files:ChangedFile[]}>();
  useEffect(() => {
    if (files) return;
    let current = true;
    void rpc.agentTasks.changeFiles(taskId, turnId).then(result => {
      if (current) setLoaded({ turnId, files: result.files.slice(0, 8) });
    }).catch(() => {});
    return () => { current = false; };
  }, [taskId, turnId, fileCount, files]);
  const rows = files ?? (loaded?.turnId === turnId ? loaded.files : []);
  return <button type="button" className="agent-change-card" onClick={() => {
    const panel = panelsFor({ kind: 'task', taskId }); panel.diffTurn = turnId; panel.open('diff');
  }}>
    <span className="agent-change-head"><b>本轮改动 · {fileCount} 个文件</b><span>查看差异 <ChevronRight size={12}/></span></span>
    {rows.length > 0 && <span className="agent-change-files">{rows.map(file => <span key={file.path}><code title={file.path}>{file.path}</code>{file.binary ? <span>二进制</span> : <><em className="added">{file.added === null ? '—' : '+' + file.added}</em><em className="removed">{file.removed === null ? '—' : '−' + file.removed}</em></>}</span>)}</span>}
    {rows.length > 0 && fileCount > rows.length && <small>另有 {fileCount - rows.length} 个文件</small>}
  </button>;
}


function NativeProcess({ item, onClose }: { item: TimelineItem; onClose(): void }) {
  const {payload:p,truncated,load}=useFullPayload(item);
  const taskId=useContext(TaskScope), archived=useContext(ArchivedScope);
  const [value, setValue] = useState<Awaited<ReturnType<typeof rpc.agentTasks.nativeHistory>> | null>(null);
  const [error, setError] = useState('');
  const epoch = useRef(0), reading = useRef(false), pendingRefresh = useRef(false);
  const bodyRead = useRef<AbortController | null>(null);
  const bodiesInFlight = useRef(new Set<string>());
  const read = async (before?: number) => {
    if (before !== undefined && reading.current) return;
    const mine = ++epoch.current; reading.current = true;
    try {
      const r = await rpc.agentTasks.nativeHistory(taskId, item.itemId, before);
      if (mine !== epoch.current) return;
      setValue(v => {
        const map = new Map((v?.items ?? []).map(i => [i.itemId, i]));
        for (const i of r.items) {
          const previous = map.get(i.itemId);
          if (!previous || previous.revision < i.revision) map.set(i.itemId, i);
        }
        const items = [...map.values()].sort((a, b) => a.ordinal - b.ordinal);
        return { ...r, hasMore: items.length < r.total, nextOrdinal: items[0]?.ordinal ?? null, items };
      }); setError('');
    } catch (e) { if (mine === epoch.current) setError(rpcErrorMessage(e)); }
    finally { if (mine === epoch.current) { reading.current = false; if (pendingRefresh.current) { pendingRefresh.current = false; void read(); } } }
  };
  const readBody = async (source: TimelineItem) => {
    const signal = bodyRead.current?.signal;
    const key = source.itemId + ':' + source.revision;
    const inFlight = bodiesInFlight.current;
    if (!signal || signal.aborted || inFlight.has(key)) return;
    inFlight.add(key);
    try {
      const { value: payload } = await readRange(off => rpc.agentTasks.itemBody(taskId, source.itemId, off, source.revision), signal);
      if (signal.aborted) return;
      if (isLegacyTruncated(payload)) {
        toast.error('历史只保留了开头部分，无法读取全文');
        return;
      }
      setValue(current => current && {
        ...current,
        items: current.items.map(old => old.itemId === source.itemId && old.revision === source.revision ? { ...old, payload } : old),
      });
    } catch (e) {
      if (!signal.aborted) toast.error('读取完整内容失败：' + rpcErrorMessage(e));
    } finally { inFlight.delete(key); }
  };
  useEffect(() => {
    const controller = new AbortController();
    bodyRead.current = controller;
    bodiesInFlight.current = new Set();
    setValue(null); void read();
    const off = events.on(agentTaskEvent, e => { if (e.taskId === taskId) { if (reading.current) pendingRefresh.current = true; else void read(); } });
    return () => { controller.abort(); ++epoch.current; pendingRefresh.current = false; off(); };
  }, [taskId, item.itemId]);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      if (event.target instanceof Element && event.target.closest('dialog, [role="dialog"], [role="menu"]')) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  const stateLabels: Record<string,string> = {running:'工作中',needs_attention:'需要你处理',completed:'已完成',interrupted:'已停止',failed:'失败',unconfirmed:'结果未确认'};
  const status = item.terminal === 'unconfirmed' ? item.terminal : p.status ?? item.terminal;
  const states = value?.states.length ? value.states : typeof status === 'string' ? [status] : [];
  const state = states.length ? states.map(status => stateLabels[status] ?? status).join('、') : '状态未知';
  const stopRunId = value?.stopRunId;
  const title = String(p.input?.description ?? p.tool ?? p.name ?? '子 Agent');
  const childLog = (value || error) && !value?.items.length && Array.isArray(p.childLog) ? p.childLog as string[] : [];
  const output = typeof p.output === 'string' ? p.output : undefined;
  return <section className="agent-native-process" aria-label="执行器原生子 Agent">
    <header className="agent-native-heading">
      <Network size={16} aria-hidden />
      <div><h2 title={title}>{title}</h2><small>{state}</small></div>
      <button type="button" aria-label="关闭过程" onClick={onClose}><X size={14}/></button>
    </header>
    <div className="agent-native-process-body">
      {p.prompt && <details className="agent-native-prompt"><summary>委派指令</summary><pre tabIndex={0}>{p.prompt}</pre></details>}
      {error && <p role="alert">子消息读取失败：{error}<button type="button" onClick={() => void read()}>重试</button></p>}
      {!value && !error && <p role="status">正在读取子消息…</p>}
      {value?.hasMore && <button type="button" className="agent-older" onClick={() => void read(value.nextOrdinal ?? undefined)}>加载更早的子消息</button>}
      {childLog.length > 0 && <>
        <p role="note">{error ? '当前显示最近消息预览。' : '这份旧记录仅保留了子消息预览，没有可恢复的完整记录。'}</p>
        <ol className="agent-native-timeline">{childLog.map((line, index) => <li className="agent-native-entry legacy" key={index}>{line}</li>)}</ol>
      </>}
      {value && !value.items.length && !childLog.length && !output && <p>执行器尚未返回子消息。</p>}
      <NativeChildTimeline items={value?.items ?? []} summary={output} markdown={text => <Markdown text={text} readOnly />}
        completeness={source => <Completeness truncated={source.payload?.truncated === true && !isLegacyTruncated(source.payload)}
          payload={source.payload} onExpand={() => void readBody(source)} />} />
      <Completeness truncated={truncated} payload={p} onExpand={() => void load()} />
    </div>
    {!archived && stopRunId && <footer><button type="button" className="agent-stop agent-stop-run" onClick={() => void rpc.agentTasks.stop(taskId,false,stopRunId).then(onClose).catch(e=>toast.error(rpcErrorMessage(e)))}><CircleStop size={14}/>停止所属运行</button></footer>}
  </section>;
}

const WORK_ICONS: Record<string, typeof Brain> = {
  reasoning:Brain, command_execution:SquareTerminal, file_change:FilePenLine, file_search:FileSearch,
  web_search:Globe, tool_call:Wrench, subagent:Network,
};

function WorkItem({ it, now, inGroup = false }: { it: TimelineItem; now: number; inGroup?: boolean }) {
  const { payload: p, truncated, load } = useFullPayload(it);
  const viewProcess = useContext(NativeProcessScope);
  const taskId = useContext(TaskScope);
  const [open, setOpen] = useState(false);
  const trackOpen = (event: React.SyntheticEvent<HTMLDetailsElement>) => {
    if (event.target === event.currentTarget) setOpen(event.currentTarget.open);
  };
  const isImageView = it.type === 'file_search' && p.nativeType === 'imageView';
  const Icon = isImageView ? ImageIcon : WORK_ICONS[it.type] ?? Info;
  const isCommand = it.type === 'command_execution';
  const entry = { ...it, payload: p };
  const completeness = <Completeness truncated={truncated} payload={p} onExpand={() => void load()} />;
  if (it.type === 'subagent') {
    const status = it.terminal === 'unconfirmed' ? it.terminal : (it.terminal && p.status === 'running' ? it.terminal : p.status ?? it.terminal);
    const label = ({ running: '运行中', needs_attention: '需要你处理', completed: '已完成', interrupted: '已停止', failed: '失败', unconfirmed: '结果未确认' } as Record<string, string>)[status];
    const title = workLabel(entry);
    const result: string = typeof p.output === 'string' ? p.output : '';
    const preview = result.slice(0, 600).split(/\r?\n/).map(line => line.trim())
      .find(line => line && !/^(?:#{1,6}\s|```|---+$)/.test(line))
      ?.replace(/^(?:[-+*>]|\d+\.)\s+/, '').replace(/[`*]/g, '').slice(0, 180);
    return <details data-history-row={it.itemId} className="agent-work-row agent-subagent-card" data-status={status} onToggle={trackOpen}>
      <summary>
        <Network size={15} aria-hidden />
        <div className="agent-subagent-caption">
          <span title={title}>{title}</span>
          {!open && preview && <small className="agent-subagent-excerpt">{preview}</small>}
        </div>
        {label && <small className="agent-subagent-status">{label}</small>}
        <ChevronRight size={14} className="agent-native-chevron" aria-hidden />
      </summary>
      <div className="agent-subagent-body">
        {open && result && <Markdown text={result} readOnly />}
        {completeness}
        <button type="button" className="agent-older" onClick={() => viewProcess(it)}>查看过程 <ChevronRight size={12} aria-hidden /></button>
      </div>
    </details>;
  }
  const label = workLabel(entry, isCommand && !inGroup);
  return <details data-history-row={it.itemId} className={`agent-work-row ${it.terminal === 'unconfirmed' ? 'unconfirmed' : p.status ?? ''}${isCommand ? ' agent-work-command-row' : ''}`}
    onToggle={isCommand ? trackOpen : undefined}>
    <summary><Icon size={14} aria-hidden/><span title={isImageView ? label : undefined}>{label}</span>{(isCommand || isImageView) && <ChevronRight size={13} aria-hidden/>}</summary>
    {isCommand ? open && <>
      <AgentCommandDetails command={String(p.command ?? p.input?.command ?? '')} output={String(p.output ?? '')}
        outputTruncated={p.outputTruncated} exitCode={typeof p.exitCode === 'number' ? p.exitCode : undefined} running={p.status === 'running' && !it.terminal}
        taskId={taskId} runId={it.runId} itemKey={p.outputKey} startedAt={it.createdAt} heartbeatAt={p.heartbeatAt} elapsedSeconds={p.elapsedSeconds} now={now}/>
      {completeness}
    </> : <>
      {isImageView ? <pre>{p.input?.file_path || '原生条目未提供图片路径。'}</pre>
        : p.output ? <pre>{String(p.output)}</pre> : it.type === 'reasoning' ? <Markdown itemId={it.itemId} text={String(p.text ?? '')} /> : null}
      {completeness}
    </>}
  </details>;
}

type WorkHeading = { text: string; tone: 'stop' | 'failed' };
function WorkHeadingLabel({ heading }: { heading: WorkHeading }) {
  const Icon = heading.tone === 'failed' ? CircleAlert : CircleStop;
  return <><Icon size={15} aria-hidden/>{heading.text}</>;
}

function WorkContents({ items, now }: { items: TimelineItem[]; now: number }) {
  return <div className="agent-work-rows">{workSegments(items).map(segment => {
    if (segment.kind === 'single') return segment.item.type === 'assistant_message'
      ? <ItemRow key={segment.item.itemId} item={segment.item}/>
      : <WorkItem key={segment.item.itemId} it={segment.item} now={now}/>;
    const [first] = segment.items;
    if (segment.items.length === 1) return <WorkItem key={first.itemId} it={first} now={now}/>;
    return <details data-history-row={first.itemId} className="agent-work-row agent-work-group" key={first.itemId}>
      <summary><Wrench size={14} aria-hidden/><span>{summarizeTools(segment.items)}</span><ChevronRight size={13} aria-hidden/></summary>
      {segment.items.map(item => <WorkItem key={item.itemId} it={item} now={now} inGroup/>)}
    </details>;
  })}</div>;
}

const countsAsActivity = (row: TurnGroup['rows'][number]) => row.kind !== 'item'
  || (!independentChildResult(row.item) && !['user_message', 'system_notice', 'files_changed', 'handoff'].includes(row.item.type));

function TurnRows({ group, stopping, showActivity, liveChildIds, now, childrenCard, childAnchor, coveredChildren }: {
  group: TurnGroup; stopping: boolean; showActivity: boolean; liveChildIds: ReadonlySet<string>; now: number; childrenCard?: ReactNode; childAnchor?: string; coveredChildren?: ReadonlySet<string>;
}) {
  const completed = group.status === 'completed';
  const running = showActivity || group.status === 'dispatching' || group.status === 'started';
  const [choice, setChoice] = useState<{ completed: boolean; open: boolean }>();
  const open = choice?.completed === completed ? choice.open : !completed;
  const duration = formatDuration(group.seconds);
  let heading: WorkHeading | undefined;
  if (stopping) heading = { text:'正在停止…', tone:'stop' };
  else if (group.status === 'interrupted') heading = { text:`你在 ${duration}后停止了`, tone:'stop' };
  else if (group.failed) heading = { text:`工作 ${duration}后失败`, tone:'failed' };

  const activeReply = running ? group.rows.findLast(row => row.kind === 'item' && row.item.type === 'assistant_message') : undefined;
  const isProcess = (row: TurnGroup['rows'][number]) => row.kind === 'work'
    || ((completed || running) && row.kind === 'item' && row.item.type === 'assistant_message' && !row.finalReply
      && row.item.terminal !== null && row.item.terminal !== 'unconfirmed' && row !== activeReply);
  const waitDetail = !stopping && ['completed', 'interrupted', 'failed', 'unknown'].includes(group.status ?? '') && group.waitingSeconds > 0
    ? `用户处理耗时 ${formatDuration(group.waitingSeconds)}` : undefined;
  const hasDetails = !!waitDetail || group.rows.some(isProcess);
  const footer = group.rows.find(row => row.kind === 'footer');
  const firstUser = group.rows.findIndex(row => row.kind === 'item' && row.item.type === 'user_message');
  const lastSteer = group.rows.findLastIndex(row => row.kind === 'item' && row.item.type === 'user_message'
    && row.item.turnId !== group.turnId);
  const showThinking = showActivity && !heading && !group.rows.slice(lastSteer + 1).some(countsAsActivity);

  const label = heading ? <WorkHeadingLabel heading={heading}/> : footer?.label
    ?? (running ? `${group.waitingForUser ? '等待处理 · 已用' : '工作中'} ${formatDuration(group.activeSeconds)}`
      : completed ? `用时 ${duration}` : '工作过程');
  const tone = heading?.tone === 'failed' || footer?.failed ? ' agent-turn-failed' : '';
  const headClass = `agent-work-head${tone}${running && !heading && !group.waitingForUser ? ' shine' : ''}`;
  const summary = (heading || footer || hasDetails || running || completed) && <div className="agent-work">
    {hasDetails ? <button type="button" className={headClass} aria-expanded={open}
      onClick={() => setChoice({ completed, open: !open })}>
      {label}<ChevronRight size={13} className={open ? 'open' : ''} aria-hidden/>
    </button> : <div className={headClass}>{label}</div>}
    {(showThinking || (open && hasDetails)) && <div className="agent-work-divider" aria-hidden/>}
    {open && waitDetail && <div className="agent-turn-footer">{waitDetail}</div>}
  </div>;
  const thinking = showThinking && <div className="agent-starting-phase" role="status"><Brain size={14} aria-hidden/><span>思考中……</span></div>;
  const anchorIndex = childAnchor ? group.rows.findIndex(row => row.kind === 'item' && row.item.itemId === childAnchor) : -1;
  const beforeReply = anchorIndex < 0 ? group.rows.findIndex(row => row.kind === 'item' && !!row.finalReply) : -1;
  const rows = group.rows.map((row, index) => {
    if (row.kind === 'footer') return null;
    const visible = (open || !isProcess(row)) && !(row.kind === 'item' && row.item.type === 'subtask' && coveredChildren?.has(row.item.payload?.childTaskId));
    const work = row.kind === 'work' ? (visible ? row.items : row.items.filter(item => liveChildIds.has(item.itemId))) : [];
    const content = row.kind === 'work' ? (work.length > 0 && <WorkContents items={work} now={now}/>)
      : visible && <ItemRow item={row.item} finalReply={row.finalReply} completedAt={group.completedAt} turnStatus={group.status}/>;
    return <Fragment key={row.kind === 'item' ? row.item.itemId : row.id}>
      {index === beforeReply && childrenCard}
      {content}
      {index === firstUser && summary}
      {index === Math.max(firstUser, lastSteer) && thinking}
      {index === anchorIndex && childrenCard}
    </Fragment>;
  });
  return <div className="agent-turn" data-turn-id={group.turnId ?? undefined} data-status={group.status ?? undefined}>
    {firstUser < 0 && summary}
    {firstUser < 0 && thinking}
    {rows}
    {anchorIndex < 0 && beforeReply < 0 && childrenCard}
    {group.failed && !group.rows.some(row => row.kind === 'item' && row.item.type === 'error') && <div className="agent-error agent-error-details"><details>
      <summary><CircleAlert size={15} aria-hidden/>查看错误详情</summary><pre>{group.failureCode ?? '未提供错误详情'}</pre>
    </details></div>}
    {group.status === 'unknown' && <div className="agent-unknown-result" role="note"><TriangleAlert size={15} aria-hidden/><div>
      <b>接收未知</b><p>无法确认执行器是否收到这条输入。WillYou 不会自动重发。</p>
    </div></div>}
  </div>;
}

/** Agent 提问按各自原生协议回传答案。 */
export function RequestFormView({ form, busy, onSubmit }: { form: RequestForm; busy: boolean; onSubmit: (result: unknown) => void }) {
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [other, setOther] = useState<Record<string, string>>({});
  const final = () => Object.fromEntries(form.questions.map(q => [q.id, [...(answers[q.id] ?? []), ...(other[q.id]?.trim() ? [other[q.id].trim()] : [])]]));
  const missing = form.questions.some(q => !(final()[q.id]?.length));
  const select = (q: typeof form.questions[number], label: string) => setAnswers(a => {
    const current = a[q.id] ?? [];
    return { ...a, [q.id]: !q.multi ? [label] : current.includes(label) ? current.filter(x => x !== label) : [...current, label] };
  });
  const confirm = () => { if (!missing && !busy) onSubmit(form.toResult(final())); };
  return <div className="agent-form" tabIndex={0} aria-label="回答 Agent 的问题" onKeyDown={e => {
    if (busy || e.nativeEvent.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement;
    if (target.matches('button, textarea, input:not([type=radio]):not([type=checkbox])')) return;
    if (e.key === 'Enter' && !missing) { e.preventDefault(); confirm(); return; }
    if (!/^[1-9]$/.test(e.key)) return;
    const index = target.closest<HTMLElement>('[data-question]')?.dataset.question;
    const question = index !== undefined ? form.questions[Number(index)] : form.questions.find(q => !final()[q.id]?.length) ?? form.questions.at(-1);
    const option = question?.options[Number(e.key) - 1];
    if (question && option) { e.preventDefault(); select(question, option.label); }
  }}>
    {form.questions.map((q, i) => <fieldset key={q.id} data-question={i} className="agent-form-q"><legend>{q.header ? `${q.header} · ` : ''}{q.question}</legend>
      {q.options.map((o, j) => { const on = (answers[q.id] ?? []).includes(o.label); return <label key={o.label} className={on ? 'on' : ''}>
        <input type={q.multi ? 'checkbox' : 'radio'} name={q.id} checked={on} disabled={busy} onChange={() => select(q, o.label)} />
        {j < 9 && <kbd aria-hidden>{j + 1}</kbd>}<span>{o.label}{o.description && <small>{o.description}</small>}</span></label>; })}
      {q.allowOther && <input className="agent-form-other" type={q.secret ? 'password' : 'text'} placeholder={q.options.length ? '其他（自己填写）' : '你的回答'} value={other[q.id] ?? ''} onChange={e => setOther(o => ({ ...o, [q.id]: e.target.value }))} />}
    </fieldset>)}
    <div className="agent-form-actions"><span className="agent-request-hint">数字键选择 · Enter 确认</span><button type="button" disabled={busy} onClick={() => onSubmit(form.decline())}>不回答</button><button type="button" className="primary" disabled={busy || missing} onClick={confirm}>提交回答</button></div>
  </div>;
}

function RequestPanel({ requests, more = 0,focusRequestId, driverId, visiblePlans, cwd: taskCwd, mailSlot, onRespond, onStop }: { requests: TimelineRequest[]; more?: number;focusRequestId?:string;driverId: string; visiblePlans: ReadonlyMap<string,string>; cwd:string; mailSlot:HTMLDivElement | null; onRespond: (r: TimelineRequest, result: unknown) => Promise<void>; onStop: (r: TimelineRequest) => void }) {
  const [index, setIndex] = useState(0);
  const [reason, setReason] = useState<Record<string, string>>({});
  const submitting = useRef(new Set<string>());
  const [inFlight, setInFlight] = useState<ReadonlySet<string>>(() => new Set());
  const [selection, setSelection] = useState<{ request: string; option: string } | null>(null);
  const taskId = useContext(TaskScope);
  const panel = useRef<HTMLDivElement>(null);
  const shown = requests[Math.min(index, requests.length - 1)];
  useEffect(()=>{
    if(!focusRequestId)return;
    const target=requests.findIndex(r=>r.requestId===focusRequestId);if(target<0)return;
    if(shown.requestId!==focusRequestId){setIndex(target);return;}
    panel.current?.scrollIntoView({block:'nearest'});panel.current?.focus();
    const focus=navigation.scheduledTaskFocus;if(focus?.taskId===taskId&&focus.requestId===focusRequestId)navigation.clearScheduledTaskFocus(taskId,focus.turnId);
  },[focusRequestId,shown.requestId,requests.length,taskId]);
  const effectiveDriver = shown.driverId ?? driverId;
  // 过大的关键请求：先读完整内容再开放批准（复核 NR06）；读不全只能拒绝或停止。
  const [full, setFull] = useState<Record<string, TimelineRequest['payload'] | 'error'>>({});
  const requestKey = `${shown.ownerTaskId ?? taskId}:${shown.requestId}`;
  const reqKey = `${requestKey}:${shown.revision}`;
  const busy = inFlight.has(requestKey);
  useEffect(() => {
    if (!(shown as any).detailTruncated || full[reqKey]) return;
    void (async () => {
      try { const { value } = await readRange(off => rpc.agentTasks.requestBody(shown.ownerTaskId ?? taskId, shown.requestId, off, shown.revision)); setFull(f => ({ ...f, [reqKey]: value?.truncated ? 'error' : value })); }
      catch { setFull(f => ({ ...f, [reqKey]: 'error' })); }
    })();
  }, [reqKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const loaded = full[reqKey];
  const incomplete = !!(shown as any).detailTruncated && (loaded === undefined || loaded === 'error');
  const r = loaded && loaded !== 'error' ? { ...shown, payload: loaded } : shown;
  const form = incomplete ? null : requestForm(r, effectiveDriver);
  const nativeOptions = form ? [] : incomplete ? requestOptions(r, effectiveDriver).filter(o => o.deny) : requestOptions(r, effectiveDriver);
  const options = [...nativeOptions, ...(r.ownerTaskId && !form ? [{ key: 'open-child', label: '打开子任务查看', result: () => null, deny: false }] : [])];
  const selected = selection?.request === reqKey ? options.find(o => o.key === selection.option) : undefined;
  const hostBusiness = r.kind === 'host_business';
  const isMail = hostBusiness && r.payload.businessKind === 'mail_send';
  const isBrowser = hostBusiness && r.payload.businessKind === 'browser_access';
  const isBrowserLogin = hostBusiness && r.payload.businessKind === 'browser_login';
  const phase = r.payload.phase;
  const review = isMail && phase === 'waiting_user' && r.payload.review?.content ? r.payload.review as MailSendReview : undefined;
  const unknownExecutions = review?.priorUnknownExecutionIds ?? [];
  const [mailDisplay, setMailDisplay] = useState<{key:string; state:'ready' | 'error'}>();
  const [mailDraft, setMailDraft] = useState<{key:string; edits:MailEdits}>();
  const [checkedUnknown, setCheckedUnknown] = useState<string | null>(null);
  const unknownConfirmed = checkedUnknown === reqKey;
  const edits = mailDraft?.key === reqKey ? mailDraft.edits : null;
  const mailState = mailDisplay?.key === reqKey ? mailDisplay.state : 'loading';
  const currentRequest = useRef(reqKey);
  currentRequest.current = reqKey;
  const readReview = () => rpc.agentTasks.businessReview(r.ownerTaskId ?? taskId, r.requestId, r.revision);
  useEffect(() => {
    let active = true;
    if (review && !incomplete) void readReview().then(() => {
      if (active) setMailDisplay({ key:reqKey, state:'ready' });
    }).catch(error => {
      if (active) {
        setMailDisplay({ key:reqKey, state:'error' });
        toast.error(rpcErrorMessage(error));
      }
    });
    return () => { active = false; };
  }, [reqKey, Boolean(review), incomplete]);
  const hostStatus = phase === 'queued_for_slot' ? '已批准，正在等待宿主放行。你可以撤销本次批准。'
    : phase === 'approved_pending_bind' ? '已批准，待新运行登记后重新核对并绑定；目前尚无可用权限。'
    : phase === 'executing' ? '业务正在执行，结果以业务回执为准。'
    : undefined;
  const head = hostBusiness ? {
    title: isBrowser ? `需要授权：访问${r.targetTaskTitle ? `任务「${r.targetTaskTitle}」` : '另一任务'}的网页` : r.payload.title ?? '宿主业务请求',
    detail: !isMail && !isBrowser && !isBrowserLogin ? hostStatus ?? JSON.stringify(r.payload.review, null, 2) : undefined,
  } : requestTitle(r);

  useEffect(() => {
    // 宿主业务／子任务请求不占回合，不从输入框抢焦点（2026-11-20 对齐 T3）。
    if (hostBusiness || r.ownerTaskId) return;
    (panel.current?.querySelector<HTMLElement>('[aria-label="回答 Agent 的问题"]') ?? panel.current)?.focus();
  }, [reqKey, incomplete]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async (result: unknown) => {
    if (submitting.current.has(requestKey)) return;
    submitting.current.add(requestKey);
    setInFlight(new Set(submitting.current));
    try {
      const response = typeof result === 'function' ? await result() : result;
      if (currentRequest.current !== reqKey) return;
      await onRespond(r, response);
      if (currentRequest.current !== reqKey) return;
      if (!isMail || (response as {choice?: string} | null)?.choice !== 'edit') setIndex(0);
      setSelection(null);
    } catch (e) { toast.error(rpcErrorMessage(e)); }
    finally {
      submitting.current.delete(requestKey);
      setInFlight(new Set(submitting.current));
    }
  };
  const canReviewMail = !!review && !!mailSlot && mailState === 'ready';
  const disabled = (key: string) => (busy && key !== 'revoke')
    || isMail && key === 'edit' && (!canReviewMail || !!edits)
    || isMail && key === 'allow' && (!canReviewMail || !!edits || (unknownExecutions.length > 0 && !unknownConfirmed));
  // 输入框是第三种处理方式：不选 1/2、只写说明也能确认，说明交给 Agent（2026-12-01 用户确认）。
  const noteBox = !form && r.kind !== 'elicitation' && !!(r.ownerTaskId || hostBusiness || r.kind === 'plan_approval');
  const note = (reason[r.requestId] ?? '').trim();
  const reviseOption = options.find(o => o.key === 'revise');
  const canInstruct = noteBox && !selected && !!note && !busy && (hostBusiness ? phase === 'waiting_user' : !!reviseOption);
  const canConfirm = selected ? !disabled(selected.key) : canInstruct;
  const choose = () => {
    const o = selected;
    if (!o) {
      if (!canInstruct) return;
      if (isMail) { void send({ choice:'agentedit', instructions:note }); return; }
      if (hostBusiness) { void send({ choice:'instruct', instructions:note }); return; }
      if (reviseOption) void send(reviseOption.result(note));
      return;
    }
    if (disabled(o.key)) return;
    if (o.key === 'open-child' && r.ownerTaskId) { openRelatedTask(taskId, r.ownerTaskId, false); return; }
    const why = reason[r.requestId] ?? '';
    if (o.key === 'revoke') { void onRespond(r, o.result(why)).catch(e => toast.error(rpcErrorMessage(e))); return; }
    if (isMail && o.key === 'edit' && review) { setMailDraft({ key:reqKey, edits:mailEdits(review.content) }); return; }
    if (isMail && o.key === 'agentedit') {
      if (!why.trim()) { toast.warning('请先写邮件修改要求'); return; }
      void send({ choice:'agentedit', instructions:why }); return;
    }
    if (isMail && o.key === 'allow' && review) {
      void send(async () => {
        const display = await readReview() as { displayReceiptId?: string };
        if (!display?.displayReceiptId) throw new Error('无法确认当前邮件的审阅回执');
        return { choice:'allow', displayReceiptId:display.displayReceiptId, reviewedUnknownExecutionIds:unknownConfirmed ? unknownExecutions : [] };
      });
      return;
    }
    if (o.key === 'revise' && !why.trim()) { toast.warning('先在下方写修改意见'); return; }
    void send(o.result(why));
  };
  // 数字键只选中，Enter 确认（复核 CR10）；只在面板内生效，输入框里与组合输入时不处理。
  const onKey = (e: React.KeyboardEvent) => {
    if (!panel.current?.contains(e.target as Node)) return;
    const tag = (e.target as HTMLElement).tagName;
    if (e.nativeEvent.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey || ['TEXTAREA','INPUT','SELECT'].includes(tag) || form) return;
    const option = /^[1-9]$/.test(e.key) ? options[Number(e.key) - 1] : undefined;
    if (option && !disabled(option.key)) { e.preventDefault(); setSelection({ request: reqKey, option: option.key }); return; }
    if (e.key === 'Enter' && selected && (tag !== 'BUTTON' || (e.target as HTMLElement).role === 'option')) { e.preventDefault(); choose(); }
  };
  const cwd = r.payload.params?.cwd ?? r.payload.input?.cwd ?? (!r.ownerTaskId && ['command_approval','file_approval'].includes(r.kind) ? taskCwd : undefined);
  const optionNote = (key: string, deny: boolean | undefined) => {
    const native = key.split(':').at(-1);
    if (key === 'open-child') return '查看子任务的上下文，当前请求继续等待';
    if (key === 'revoke') return '取消此前的批准';
    if (isBrowser && key === 'observe') return '只读，可查看页面、截图和读取内容';
    if (isBrowser && key === 'control') return '可点击、输入和执行页面脚本';
    if (isMail && key === 'edit') return '在上方卡片修改收件人、主题或正文';
    if (isMail && key === 'agentedit') return '在下方填写要求，Agent 修改后会重新请你批准';
    if (isMail && deny) return '邮件不会发送';
    if (key === 'revise') return '把填写的修改意见交回 Agent';
    if (deny) return '拒绝当前请求';
    if (native === 'acceptForSession' || key === 'session') return '当前原生会话中同类操作无需再次批准';
    if (key === 'turn') return '授权范围为当前这一轮';
    if (['once', 'accept'].includes(native ?? '')) return '仅批准这次请求';
    if (key === 'approve') return '按时间线中的计划开始执行';
    return undefined;
  };
  return <div className="agent-request" role="dialog" aria-label="待处理请求" tabIndex={-1} ref={panel} onKeyDown={onKey}>
    <div className="agent-request-head"><b>{head.title}</b>{r.ownerTaskId && <small>来自子任务 · {r.ownerName}</small>}{r.origin.nodeId && <small>来自执行器原生子 Agent</small>}{requests.length > 1 && <span className="agent-request-nav"><button type="button" onClick={() => setIndex(i => (i - 1 + requests.length) % requests.length)}>‹</button>{Math.min(index + 1, requests.length)}/{requests.length}<button type="button" onClick={() => setIndex(i => (i + 1) % requests.length)}>›</button></span>}{more > 0 && <small className="agent-request-more">另有 {more} 个请求，处理完前面的会继续显示</small>}</div>
    {incomplete && <div className="agent-limited">{r.kind === 'elicitation' ? '完整请求详情暂不可用，可取消请求。' : loaded === 'error' ? '请求内容过大或读取失败，只能拒绝或停止' : '正在读取完整内容，读完后才能批准…'}</div>}
    {!form && head.detail && (r.kind !== 'plan_approval' || r.ownerTaskId || !r.origin.turnId || visiblePlans.get(r.origin.turnId) !== head.detail) && <pre className="agent-request-detail">{head.detail}</pre>}
    {(isMail || isBrowser) && hostStatus && <p className="agent-business-status" role="status">{hostStatus}</p>}
    {isBrowser && !incomplete && <BrowserAccessReview pages={r.payload.review?.pages} waitingForUser={phase === 'waiting_user'} />}
    {isBrowserLogin && !incomplete && <div className="agent-business-status">
      <p>{hostStatus??'请在右侧完成登录并返回原业务页，再确认继续。'}</p>
      {typeof r.payload.review?.pageId==='string'&&<button type="button" onClick={()=>void revealBrowserTab(r.ownerTaskId??taskId,r.payload.review.pageId).catch(error=>toast.error(rpcErrorMessage(error)))}>查看网页标签</button>}
    </div>}
    {review && mailSlot && createPortal(<MailReviewCard key={reqKey} review={review} state={mailState} edits={edits} busy={busy} unknownConfirmed={unknownConfirmed}
      onField={(field, value) => setMailDraft(draft => draft?.key === reqKey ? { ...draft, edits:{ ...draft.edits, [field]:value } } : draft)}
      onUnknown={checked => setCheckedUnknown(checked ? reqKey : null)}
      onCancel={() => { setMailDraft(undefined); panel.current?.focus(); }}
      onSave={value => void send({ choice:'edit', edits:value })}/>, mailSlot)}
    {review && <p className="agent-business-status">{edits ? '正在编辑邮件，保存修改并重新审阅后才能批准。' : '邮件内容见上方卡片。'}</p>}
    {typeof cwd === 'string' && cwd && <small className="agent-request-cwd">工作目录 · <code>{cwd}</code></small>}
    {form ? <RequestFormView key={reqKey} form={form} busy={busy} onSubmit={result => void send(result)} /> : <>
      <div className="agent-request-options" role="listbox">{options.map((o, i) => <button key={o.key} type="button" role="option" aria-label={o.label} aria-selected={selected?.key === o.key} disabled={disabled(o.key)} className={`${o.deny ? 'deny' : ''}${selected?.key === o.key ? ' on' : ''}${o.key === 'open-child' ? ' agent-child-request-link' : ''}`} onClick={() => setSelection({ request: reqKey, option: o.key })}><kbd>{i + 1}</kbd><span>{o.label}{optionNote(o.key, o.deny) && <small>{optionNote(o.key, o.deny)}</small>}</span></button>)}</div>
      {noteBox && <textarea className="agent-request-reason" aria-label="告诉 Agent 怎么做" placeholder="或直接告诉 Agent 怎么做，写完即可确认" value={reason[r.requestId] ?? ''} onChange={e => setReason(s => ({ ...s, [r.requestId]: e.target.value }))}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229 && canConfirm) { e.preventDefault(); choose(); } }} rows={2} />}
    </>}
    <div className="agent-request-foot">
      {!form && options.length > 0 && <span className="agent-request-hint">数字键选择 · Enter 确认</span>}
      <button type="button" className="agent-stop agent-stop-run" onClick={() => onStop(r)}><CircleStop size={14} />{r.origin.nodeId ? '停止所属运行' : r.ownerTaskId ? '停止子任务本轮' : '停止'}</button>
      {!form && options.length > 0 && <button type="button" className="agent-confirm-choice" disabled={!canConfirm} onClick={choose}>确认</button>}
    </div>
  </div>;
}

const GOAL_STATUS: Record<string, string> = { active: '进行中', paused: '已暂停', complete: '已完成' };
/** 目标条目（照 T3 goal 条目）：目标、状态、时长与轮次，不显示 token；Codex 可暂停和继续，Claude 和 Gemini 提供清除。 */
function GoalRow({ goal, driverId, working, liveSeconds, pending, canResumeWaiting, onOp }: {
  goal: NonNullable<Snapshot['goal']>; driverId: string; working: boolean; liveSeconds: number; pending: boolean; canResumeWaiting: boolean; onOp: (op: 'pause' | 'resume' | 'clear') => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const reason = goal.status === 'paused' ? (goal.pausedReason === 'waiting_children' ? canResumeWaiting ? '子任务等待已解除，已暂停' : '等子任务，已自动暂停' : goal.pausedReason === 'limit' ? '额度受限，已暂停' : '已暂停') : goal.status === 'active' && !working ? '已设定' : GOAL_STATUS[goal.status] ?? goal.status;
  return <div className="agent-goal" data-testid="agent-goal">
    <Target size={14} /><div className="agent-goal-body">
      <button type="button" className="agent-goal-objective" title={goal.objective} aria-label="查看完整目标" onClick={() => setExpanded(true)}>{goal.objective}</button>
      <small>{reason} · {formatDuration((goal.timeUsedSeconds ?? 0) + liveSeconds)} · {goal.turns} 轮</small></div>
    <div className="agent-goal-actions">
      {driverId === 'codex-app-server' && goal.status === 'active' && <button type="button" disabled={pending} onClick={() => onOp('pause')}>暂停</button>}
      {driverId === 'codex-app-server' && goal.status === 'paused' && (goal.pausedReason !== 'waiting_children' || canResumeWaiting) && <button type="button" disabled={pending} onClick={() => onOp('resume')}>继续</button>}
      <button type="button" disabled={pending} onClick={() => onOp('clear')}>清除</button>
    </div>
    {expanded && <AgentDialog title="目标全文" onClose={() => setExpanded(false)} footer={<button className="button secondary" onClick={() => setExpanded(false)}>关闭</button>}>
      <p className="agent-goal-full-text">{goal.objective}</p>
    </AgentDialog>}
  </div>;
}

function TaskProjectBreadcrumb({projectId}: {projectId: string | null}) {
  const {data: project} = useProject(projectId);
  return project && <><span className="agent-task-project" title={project.name}>{project.name}</span><span className="agent-task-project-divider" aria-hidden="true">/</span></>;
}

export const AgentTaskView=observer(function AgentTaskView({ taskId, titlebarTarget, panelControlsInTitlebar = false }: {
  taskId: string; titlebarTarget?: HTMLElement | null; panelControlsInTitlebar?: boolean;
}) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [mailSlot, setMailSlot] = useState<HTMLDivElement | null>(null);
  const [relations, setRelations] = useState<Relations | null>(null);
  const [parentRelations, setParentRelations] = useState<Relations | null>(null);
  const [nativeProcess, setNativeProcess] = useState<TimelineItem | null>(null);
  const [compactingRun, setCompactingRun] = useState<string | null>(null);
  const nativeProcessWidth = useRef<number | null>(null);
  const [childRequests, setChildRequests] = useState<TimelineRequest[]>([]);
  const [childRequestsMore, setChildRequestsMore] = useState(0);
  const loadRelations = useCallback(() => {
    void rpc.agentTasks.relations?.(taskId)?.then(async value=>{
      setRelations(value);
      setParentRelations(value.parentTaskId ? await rpc.agentTasks.relations(value.parentTaskId) : null);
    }).catch(() => {});
    void rpc.agentTasks.treeRequests?.(taskId)?.then(v => { setChildRequests(v.requests as TimelineRequest[]); setChildRequestsMore(v.more); }).catch(() => {});
  }, [taskId]);
  const [plugins,setPlugins]=useState<{id:string;name:string}[]>([]),[pluginsOpen,setPluginsOpen]=useState(false);
  useEffect(()=>{let alive=true;const load=()=>void rpc.agentTasks.plugins?.(taskId)?.then(v=>{if(alive)setPlugins(v);}).catch(()=>{});load();const off=events.on(applicationsChangedEvent,load);return()=>{alive=false;off();};},[taskId]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [text, setText] = useState('');
  const [editingUserMessage, setEditingUserMessage] = useState<string | null>(null);
  const [goalMode, setGoalMode] = useState(false);
  const goalModeRef = useRef(false);
  const restoreGoalMode = useCallback((active: boolean) => {
    goalModeRef.current = active;
    setGoalMode(active);
  }, []);
  const [chips, setChips] = useState<Chip[]>([]);
  const [draftEditorId] = useState(() => crypto.randomUUID());
  const draftLeaseActive = useRef(false);
  const heldDraftPaths = useRef<string[]>([]);
  const holdDraftAttachments = useCallback(async (paths: string[], preserveCurrent = false) => {
    if (!draftLeaseActive.current) return;
    const previous = heldDraftPaths.current;
    const next = [...new Set(preserveCurrent ? [...previous, ...paths] : paths)].sort();
    if (next.length === previous.length && next.every((path, i) => path === previous[i])) return;
    heldDraftPaths.current = next;
    try { await rpc.agentTasks.holdDraftAttachments(taskId, draftEditorId, next); }
    catch (error) {
      if (heldDraftPaths.current === next) heldDraftPaths.current = previous;
      throw error;
    }
  }, [taskId, draftEditorId]);
  useEffect(() => {
    draftLeaseActive.current = true;
    return () => { draftLeaseActive.current = false; };
  }, [taskId]);
  const isHistoryReadOnly = !!snap?.archivedAt || snap?.workReadOnly===true;
  useEffect(() => {
    const paths = isHistoryReadOnly ? [] : chips.flatMap(chip => chip.data?.storedPath ? [chip.data.storedPath] : []);
    void holdDraftAttachments(paths).catch(error => toast.error(rpcErrorMessage(error)));
  }, [chips, isHistoryReadOnly, holdDraftAttachments]);
  const removedWhilePreparing = useRef(new Set<string>());
  const [sending, setSending] = useState(false);
  const [stopRequested, setStopRequested] = useState(false);
  const stopInFlight = useRef(false);
  const resumeBlockedUntil = useRef(0);
  const [action, setAction] = useState<string | null>(null);
  const actionRef = useRef(false);
  const actionInputs = useRef(new Map<string, string>());
  const sendingRef = useRef(false);
  const pendingInput = useRef<{ text: string; chips: string; goalMode: boolean; clientInputId: string } | null>(null);
  const [now, setNow] = useState(Date.now());
  const permissionPref = useAppSettingsKey('agentPermissions');
  const [confirmFull, setConfirmFull] = useState(false);
  const panels=panelsFor({kind:'task',taskId}),terminalOpen=panels.drawer,setTerminalOpen=(value:boolean|((v:boolean)=>boolean))=>{panels.setDrawer(typeof value==='function'?value(panels.drawer):value);};const[moreMenu,setMoreMenu]=useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [trigger, setTrigger] = useState<MenuTrigger | null>(null);
  const [menuIndex, setMenuIndex] = useState(0);
  const [fileHits, setFileHits] = useState<string[]>([]);
  const selectingSkill = trigger?.kind === '$';
  const skillCatalog = useComposerSkills(selectingSkill, { taskId });
  const textarea = useRef<HTMLTextAreaElement>(null);
  // D06-78: when the terminal drawer closes, its focused xterm is removed and focus falls to <body>. Hand it back to the
  // composer, but only if it really fell to the page; never steal focus the user already moved elsewhere.
  const terminalWasOpen = useRef(terminalOpen);
  useEffect(() => {
    const wasOpen = terminalWasOpen.current; terminalWasOpen.current = terminalOpen;
    if (!wasOpen || terminalOpen) return;
    const lost = () => !document.activeElement || document.activeElement === document.body;
    if (lost()) textarea.current?.focus();
    else requestAnimationFrame(() => { if (lost()) textarea.current?.focus(); });
  }, [terminalOpen]);
  const modelSelect = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (trigger?.kind !== '@') return;
    const q = trigger.query, h = setTimeout(() => { void rpc.agentTasks.searchFiles(taskId, null, q).then(setFileHits).catch(() => setFileHits([])); }, 120);
    return () => clearTimeout(h);
  }, [trigger?.kind, trigger?.query, taskId]);
  const draftRev = useRef(0), draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null), reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const followTail = useRef(true);
  const lastHistoryScrollTop = useRef(0);
  const autoHistory = useRef(false);
  const historyBrowsing = useRef(false);
  const historyAnchor = useRef<{ key?: string; top: number; scrollTop: number; scrollHeight: number } | null>(null);
  const historyThreshold = 280;
  useLayoutEffect(() => {
    const el = scroller.current, anchor = historyAnchor.current;
    if (!el || !anchor) return;
    historyAnchor.current = null;
    if (followTail.current) return;
    const node = anchor.key && [...el.querySelectorAll<HTMLElement>('[data-history-row]')].find(row => row.dataset.historyRow === anchor.key);
    // Read the actual row offset: Chromium may already have compensated for the prepend.
    if (node) el.scrollTop += node.getBoundingClientRect().top - el.getBoundingClientRect().top - anchor.top;
    else el.scrollTop = anchor.scrollTop + el.scrollHeight - anchor.scrollHeight;
    lastHistoryScrollTop.current = el.scrollTop;
  });
  const hasSnapshot = snap !== null;
  useEffect(() => {
    const el = scroller.current, timeline = timelineRef.current;
    if (!el || !timeline || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (followTail.current) { el.scrollTop = el.scrollHeight; lastHistoryScrollTop.current = el.scrollTop; }
    });
    observer.observe(timeline);
    return () => observer.disconnect();
  }, [hasSnapshot, taskId]);
  const seqRef = useRef(0);
  const snapshotAssigned = useRef(false);
  const timelineScope = useRef(0);
  const reloadWork = useRef<Promise<void> | null>(null);
  const reloadAgain = useRef(false);
  const recoveringTimeline = useRef(false);
  const [history, setHistory] = useState({ items: [] as TimelineItem[], turns: [] as TurnInfo[], hasOlder: null as boolean | null, cursor: null as string | null });
  const { items: older, turns: olderTurns } = history;
  // Completed timeline durations are fixed. Avoid rebuilding the entire visible history every second
  // while idle; keep the clock for progressing turns, waiting/stop time and live command details.
  const needsTurnClock = (turn: TurnInfo) => ['dispatching', 'started'].includes(turn.status)
    || (!turn.ended_at && ['completed', 'interrupted', 'failed', 'unknown'].includes(turn.status));
  const needsCommandClock = (entry: TimelineItem) => entry.type === 'command_execution'
    && !entry.terminal && entry.payload?.status === 'running';
  const ticking = !!snap && (snap.status === 'working' || snap.status === 'waiting' || !!snap.stopping
    || !!snap.preparingTurnId || !!snap.run?.busy || !!snap.backgroundWork?.length
    || (snap.turns as TurnInfo[]).some(needsTurnClock) || olderTurns.some(needsTurnClock)
    || (snap.items as TimelineItem[]).some(needsCommandClock) || older.some(needsCommandClock));
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [ticking, taskId]);
  const olderItems = useRef(older);
  olderItems.current = older;
  const snapshotRef = useRef<Snapshot | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const olderRequest = useRef<symbol | null>(null);
  const resetHistory = useCallback(() => {
    olderRequest.current = null;
    historyAnchor.current = null;
    autoHistory.current = false;
    historyBrowsing.current = false;
    setLoadingOlder(false);
    setHistory({ items: [], turns: [], hasOlder: null, cursor: null });
  }, []);
  useEffect(() => () => { olderRequest.current = null; }, [taskId]);
  const [draftConflict, setDraftConflict] = useState<number | null>(null);
  const [confirmOtherDraft, setConfirmOtherDraft] = useState(false);
  const [resolvingDraft, setResolvingDraft] = useState(false);
  const conflictRevision = useRef<number | null>(null);
  const draftWrite = useRef<Promise<boolean> | null>(null);
  const localDraftVersion = useRef(0);
  const draftDirty = useRef(false);

  // 首份被采纳的快照完成一次草稿初始化（不论它来自初始化还是事件补拉）；本地已编辑则保留本地内容（复核 FR05）。
  const draftInit = useRef(false);
  const [draftReady, setDraftReady] = useState(false);
  const adoptDraft = useCallback(async (s: Snapshot) => {
    if (draftInit.current || s.archivedAt || s.workReadOnly) return;
    draftInit.current = true;
    draftRev.current = s.draft?.revision ?? 0;
    try {
      if (editedRef.current || !s.draft) return;
      // 旧版本截断写入的草稿已无法还原：明确提示，不当作空草稿静默加载（复核 SR02）。
      if ('damaged' in s.draft && s.draft.damaged) { toast.warning('上次保存的草稿不完整（旧版本超长截断），已无法恢复'); return; }
      let draft = s.draft.draft as any;
      let bodyRevision: number | undefined;
      if ((s.draft as any).truncated) { try { const r = await readRange((off, rev) => rpc.agentTasks.draftBody(taskId, off, rev)); draft = r.value; bodyRevision = r.revision; } catch (e) { toast.error(`草稿读取失败：${rpcErrorMessage(e)}`); return; } }
      // 兜底：读到的仍是旧版本的截断记录（只剩前缀与摘要），同样提示无法恢复，不当作空草稿。
      if (draft && draft.truncated === true && typeof draft.sha256 === 'string') { toast.warning('上次保存的草稿不完整（旧版本超长截断），已无法恢复'); return; }
      // 读取期间已开始编辑：保留本地内容，修订仍按快照比较，真实冲突交给 CAS（复核 T01）。
      if (editedRef.current) return;
      // 采纳正文的同时采纳它实际所属的修订，首次保存才不会带着旧修订被拒（复核 T01）。
      const saved = (draft?.attachments ?? []) as PreparedAttachment[];
      const paths = saved.flatMap(a => a.storedPath ? [a.storedPath] : []);
      if (paths.length) {
        try { await holdDraftAttachments(paths, true); }
        catch (error) { toast.error(rpcErrorMessage(error)); }
      }
      if (editedRef.current || !draftLeaseActive.current) return;
      if (bodyRevision !== undefined) draftRev.current = bodyRevision;
      setText(String(draft?.text ?? ''));
      restoreGoalMode(draft?.goalMode === true);
      setChips(saved.map(a => ({ localId: a.id, name: a.name, status: 'ready', data: a })));
    } finally { setDraftReady(true); }
  }, [taskId, holdDraftAttachments, restoreGoalMode]);

  const applySnapshot = useCallback((s: Snapshot) => {
    seqRef.current = s.seq;
    snapshotAssigned.current = true;
    snapshotRef.current = s;
    setHistory(prev => {
      if (!prev.items.length) return prev;
      const kept = retainOlderTimeline(prev, { items: s.items as TimelineItem[], turns: s.turns as TurnInfo[] });
      return { ...prev, ...kept };
    });
    setSnap(s);
    void adoptDraft(s);
    loadRelations();
  }, [adoptDraft, loadRelations]);

  const reload = useCallback(() => {
    if (reloadWork.current) {
      reloadAgain.current = true;
      return reloadWork.current;
    }
    const scope = timelineScope.current;
    const currentScope = () => scope === timelineScope.current;
    const pull = async () => {
      do {
        reloadAgain.current = false;
        const recovering = recoveringTimeline.current;
        recoveringTimeline.current = false;
        const before = seqRef.current;
        try {
          const snapshot = await rpc.agentTasks.snapshot(taskId);
          if (!currentScope()) return;
          const from = seqRef.current;
          const reset = snapshot.seq < from && recovering && before === from;
          if (snapshot.seq < from && !reset) continue;
          let contiguous = !reset;
          const previousSnapshot = snapshotRef.current;
          const nextIds = historyBrowsing.current ? new Set(snapshot.items.map(item => item.itemId)) : null;
          const retainedLive = nextIds ? (previousSnapshot?.items ?? []).filter(item => !nextIds.has(item.itemId)) as TimelineItem[] : [];
          let updates: TimelineItem[] = [], requested: string[] = [];
          if (snapshotAssigned.current && snapshot.seq > from) {
            try {
              const cached = new Set([...olderItems.current, ...retainedLive].map(item => item.itemId));
              const changes = await changedHistoryIds(taskId, from, snapshot.seq, cached, currentScope);
              contiguous = changes !== null;
              if (changes) {
                requested = changes;
                updates = await readHistoryItems(taskId, requested, currentScope);
              }
            } catch {
              // The authoritative snapshot is still usable when the retained event range is unavailable.
              contiguous = false;
            }
          }
          if (!currentScope()) return;
          if (seqRef.current !== from) {
            if (snapshot.seq > seqRef.current) reloadAgain.current = true;
            continue;
          }
          if (!contiguous) {
            resetHistory();
          } else if (requested.length || retainedLive.length) {
            const ids = new Set(requested), byId = new Map(updates.map(item => [item.itemId, item]));
            setHistory(prev => {
              const merged = new Map(prev.items.map(item => [item.itemId, item]));
              // When the latest bounded snapshot rolls forward during reading, keep the rows it
              // previously contained. Reconcile changed/deleted rows using the same event range.
              for (const item of retainedLive) {
                const previous = merged.get(item.itemId);
                if (!previous || previous.revision <= item.revision) merged.set(item.itemId, item);
              }
              return { ...prev, turns: [...prev.turns, ...(previousSnapshot?.turns as TurnInfo[] ?? [])],
                items: [...merged.values()].flatMap(item => {
                  if (!ids.has(item.itemId)) return [item];
                  const latest = byId.get(item.itemId);
                  return latest ? [latest.revision >= item.revision ? latest : item] : [];
                }).sort((a,b) => a.ordinal-b.ordinal) };
            });
          }
          applySnapshot(snapshot);
        } catch (e) {
          if (currentScope()) toast.error(rpcErrorMessage(e));
        }
      } while (currentScope() && reloadAgain.current);
    };
    const work = pull().finally(() => { if (reloadWork.current === work) reloadWork.current = null; });
    reloadWork.current = work;
    return work;
  }, [taskId, applySnapshot, resetHistory]);

  useEffect(() => {
    let alive = true;
    // 先订阅再读快照，避免读快照与事件之间漏掉更新（技术方案 §3.1）。
    // Duplicates and late notices do not trigger another pull. Catch-up is bounded by the next snapshot watermark.
    const offEvent = events.on(agentTaskEvent, e => { if (e.taskId === taskId && e.seq > seqRef.current && !reloadTimer.current) reloadTimer.current = setTimeout(() => { reloadTimer.current = null; if (alive) void reload(); }, 80); });
    // 窗口恢复或页面重新可见时查询最新水位，弥补尾部通知丢失。
    const recoverTimeline = () => {
      if (!alive) return;
      recoveringTimeline.current = true;
      void reload();
    };
    const onVisible = () => { if (document.visibilityState === 'visible') recoverTimeline(); };
    const offWindowShown = events.on(windowShownEvent, recoverTimeline);
    window.addEventListener('focus', onVisible); document.addEventListener('visibilitychange', onVisible);
    void (async () => {
      const s = await rpc.agentTasks.snapshot(taskId).catch(e => { toast.error(rpcErrorMessage(e)); return null; });
      if (!alive || !s) return;
      // 初始化同样做水位保护：已有更新的快照不覆盖；用户已开始编辑则不用服务端草稿覆盖本地内容（复核 NR07）。
      if (s.seq < seqRef.current) return;
      applySnapshot(s);
    })();
    const loadProfiles = () => { void rpc.agentTasks.profiles().then(p => alive && setProfiles(p)).catch(() => {}); };
    const offToolsChanged = events.on(agentToolsChangedEvent, loadProfiles);
    loadProfiles();
    return () => {
      alive = false;
      timelineScope.current++;
      reloadWork.current = null;
      reloadAgain.current = false;
      recoveringTimeline.current = false;
      offEvent();
      offWindowShown();
      offToolsChanged();
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      reloadTimer.current = null;
    };
  }, [taskId, reload, applySnapshot]);

  const loadOlder = async (fromScroll = false) => {
    if (!snap || !(history.hasOlder ?? snap.hasOlder) || loadingOlder || olderRequest.current) return;
    const first=older[0]??(snap.items as TimelineItem[])[0];
    const cursor = history.cursor ?? (older.length ? null : snap.historyCursor) ?? first?.ordinal;
    if (cursor === undefined) { autoHistory.current = false; return; }
    const request = Symbol();
    historyBrowsing.current = true;
    olderRequest.current = request;
    setLoadingOlder(true);
    try {
      let watermark = seqRef.current;
      const page = await rpc.agentTasks.history(taskId, cursor);
      if (olderRequest.current !== request) return;
      let incoming = page.items as TimelineItem[];
      const ids = incoming.map(item => item.itemId);
      while (watermark !== seqRef.current) {
        watermark = seqRef.current;
        incoming = await readHistoryItems(taskId, ids, () => olderRequest.current === request);
        if (olderRequest.current !== request) return;
      }
      const latest = snapshotRef.current ?? snap;
      const el = scroller.current;
      if (fromScroll && el && !followTail.current) {
        const viewport = el.getBoundingClientRect();
        const row = [...el.querySelectorAll<HTMLElement>('[data-history-row]')].find(node => {
          const rect = node.getBoundingClientRect();
          return rect.bottom > viewport.top && rect.top < viewport.bottom;
        });
        historyAnchor.current = { key: row?.dataset.historyRow, top: row ? row.getBoundingClientRect().top - viewport.top : 0, scrollTop: el.scrollTop, scrollHeight: el.scrollHeight };
      }
      const nextCursor = page.historyCursor ?? incoming[0]?.ordinal;
      if (!page.hasOlder || nextCursor === undefined || nextCursor === cursor) autoHistory.current = false;
      setHistory(prev => {
        const olderPage = { items: [...incoming, ...prev.items], turns: [...page.turns as TurnInfo[], ...prev.turns] };
        const kept = retainOlderTimeline(olderPage, { items: latest.items as TimelineItem[], turns: latest.turns as TurnInfo[] });
        return { ...kept, hasOlder: page.hasOlder, cursor: page.historyCursor };
      });
    } catch (e) {
      if (olderRequest.current === request) {
        autoHistory.current = false;
        toast.error(rpcErrorMessage(e));
      }
    } finally {
      if (olderRequest.current === request) {
        olderRequest.current = null;
        setLoadingOlder(false);
      }
    }
  };
  const requestHistoryAtTop = (el: HTMLDivElement) => {
    if (el.scrollTop > historyThreshold || !(history.hasOlder ?? snap?.hasOlder)) return;
    followTail.current = false;
    autoHistory.current = true;
    void loadOlder(true);
  };
  // A short/hidden page can leave the view at the top. Continue until enough visible content
  // arrives or the cursor reaches the beginning, without another click or overlapping request.
  useEffect(() => {
    const el = scroller.current;
    if (!autoHistory.current || loadingOlder || !el || followTail.current) return;
    if (el.scrollTop <= historyThreshold && (history.hasOlder ?? snap?.hasOlder)) void loadOlder(true);
    else autoHistory.current = false;
  }, [history, loadingOlder]);
  const scheduledFocus=navigation.scheduledTaskFocus,skipScroll=useRef(false);
  const scheduledRequest=scheduledFocus?.taskId===taskId?scheduledFocus.requestId:undefined;
  useEffect(()=>{
    const el=scroller.current;
    if(scheduledFocus?.taskId===taskId&&snap){
      const request=scheduledFocus.requestId;
      if(request&&snap.requests.some(r=>r.requestId===request)){skipScroll.current=true;return;}
      const target=[...el?.querySelectorAll<HTMLElement>('[data-turn-id]')??[]].find(node=>node.dataset.turnId===scheduledFocus.turnId);
      if(target){followTail.current=false;target.scrollIntoView({block:'start'});lastHistoryScrollTop.current=el?.scrollTop??0;skipScroll.current=true;navigation.clearScheduledTaskFocus(taskId,scheduledFocus.turnId);}
      else if((history.hasOlder??snap.hasOlder)&&!loadingOlder&&!olderRequest.current)void loadOlder();
      else if(!(history.hasOlder??snap.hasOlder)&&!loadingOlder){
        toast.message('原回合已不可读取；可从定时任务运行记录查看保留证据');
        skipScroll.current=true;navigation.clearScheduledTaskFocus(taskId,scheduledFocus.turnId);
      }
      return;
    }
    if(skipScroll.current){skipScroll.current=false;return;}
    if(el && followTail.current){el.scrollTop=el.scrollHeight;lastHistoryScrollTop.current=el.scrollTop;}
  },[snap?.seq,relations?.childrenTotal,childRequests.length,scheduledFocus,older.length,history.hasOlder,loadingOlder]);

  const chipsRef = useRef<Chip[]>([]); chipsRef.current = chips;
  const textRef = useRef(''); textRef.current = text;
  const editedRef = useRef(false);
  const draftError = useRef<string | null>(null);
  const updateDraftConflict = (revision: number | null) => {
    conflictRevision.current = revision;
    setDraftConflict(revision);
  };
  const scheduleDraftSave = () => {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = null;
    if (conflictRevision.current !== null) return;
    draftTimer.current = setTimeout(() => {
      draftTimer.current = null;
      void persistDraft();
    }, 400);
  };
  const persistDraft = async (chooseLocalAt: number | null = null): Promise<boolean> => {
    while (draftWrite.current) await draftWrite.current;
    if (conflictRevision.current !== chooseLocalAt) return false;
    if (!draftDirty.current) return true;
    const version = localDraftVersion.current;
    const value = textRef.current;
    const write = (async () => {
      const attachments = chipsRef.current.filter(c => c.status === 'ready' && c.data).map(c => c.data!);
      try {
        const r = await rpc.agentTasks.saveDraft(taskId, { text: value, attachments, ...(goalModeRef.current ? { goalMode: true } : {}) }, chooseLocalAt ?? draftRev.current);
        draftError.current = null;
        if (!r.ok) { updateDraftConflict(r.revision); return false; }
        draftRev.current = r.revision;
        updateDraftConflict(null);
        draftDirty.current = version !== localDraftVersion.current;
        if (draftDirty.current) scheduleDraftSave();
        return true;
      } catch (e) {
        const message = rpcErrorMessage(e);
        if (draftError.current !== message) { draftError.current = message; toast.error(`草稿未保存：${message}`); }
        return false;
      }
    })();
    draftWrite.current = write;
    try { return await write; }
    finally { if (draftWrite.current === write) draftWrite.current = null; }
  };
  const saveDraft = (value: string) => {
    editedRef.current = true;
    textRef.current = value;
    localDraftVersion.current++;
    draftDirty.current = true;
    scheduleDraftSave();
  };
  useEffect(() => registerTaskDraftSaver(taskId, async () => {
    if (draftTimer.current) { clearTimeout(draftTimer.current); draftTimer.current = null; }
    return await persistDraft() && !draftDirty.current;
  }));
  useEffect(() => () => {
    let saving = draftWrite.current;
    if (draftTimer.current) {
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
      saving = persistDraft();
    }
    void Promise.resolve(saving).finally(() => {
      if (draftLeaseActive.current || !heldDraftPaths.current.length) return;
      heldDraftPaths.current = [];
      void rpc.agentTasks.holdDraftAttachments(taskId, draftEditorId, []).catch(() => {});
    });
  }, [taskId, draftEditorId]);
  const resolveDraft = async (useOther: boolean) => {
    const revision = conflictRevision.current;
    if (revision === null || resolvingDraft || sendingRef.current) return;
    setResolvingDraft(true);
    try {
      if (!useOther) {
        await persistDraft(revision);
        return;
      }
      const version = localDraftVersion.current, currentChips = chipsRef.current;
      const draft = await readRange(offset => rpc.agentTasks.draftBody(taskId, offset, revision));
      if (draft.revision !== revision) throw new Error('草稿已更新，请重新读取');
      if (draft.value?.truncated) throw new Error('另一份草稿不完整');
      const attachments: PreparedAttachment[] = draft.value?.attachments ?? [];
      const paths = attachments.flatMap(a => a.storedPath ? [a.storedPath] : []);
      if (paths.length) await holdDraftAttachments(paths, true);
      if (version !== localDraftVersion.current || currentChips !== chipsRef.current || conflictRevision.current !== revision || sendingRef.current) {
        void holdDraftAttachments(chipsRef.current.flatMap(chip => chip.data?.storedPath ? [chip.data.storedPath] : [])).catch(() => {});
        toast.warning('本地草稿在读取期间有修改，请重新确认');
        return;
      }
      const nextText = String(draft.value?.text ?? '');
      const nextChips: Chip[] = attachments.map(a => ({ localId:a.id, name:a.name, status:'ready', data:a }));
      for (const chip of currentChips) {
        if (chip.status === 'preparing') removedWhilePreparing.current.add(chip.localId);
      }
      textRef.current = nextText; setText(nextText);
      restoreGoalMode(draft.value?.goalMode === true);
      chipsRef.current = nextChips; setChips(nextChips);
      draftRev.current = revision;
      draftDirty.current = false;
      updateDraftConflict(null);
    } catch (e) {
      const message = rpcErrorMessage(e);
      if (/已更新/.test(message)) {
        const latest = await rpc.agentTasks.snapshot(taskId).catch(() => null);
        const latestRevision = latest?.draft?.revision;
        if (latestRevision !== undefined && conflictRevision.current === revision) updateDraftConflict(latestRevision);
      }
      toast.error(`没有替换当前草稿：${message}`);
    } finally {
      setConfirmOtherDraft(false);
      setResolvingDraft(false);
    }
  };

  const insertDraftRef=useRef<(value:string)=>void>(()=>{});
  insertDraftRef.current=value=>{const start=textarea.current?.selectionStart??textRef.current.length,end=textarea.current?.selectionEnd??start,next=textRef.current.slice(0,start)+value+textRef.current.slice(end);textRef.current=next;setText(next);saveDraft(next);requestAnimationFrame(()=>{textarea.current?.focus();textarea.current?.setSelectionRange(start+value.length,start+value.length);});};
  useEffect(() => {
    if (snap?.taskId===taskId) navigation.setAgentTaskReadOnly(taskId,!!snap.archivedAt||snap.workReadOnly===true);
  }, [taskId,snap?.taskId,snap?.archivedAt,snap?.workReadOnly]);
  const requests = [...(snap?.requests ?? []) as TimelineRequest[], ...childRequests].filter(r => r.status === 'pending' || r.status === 'approved_pending_bind');
  // 回合确实在等的请求：本任务自己的原生请求（命令／文件／权限审批、计划、提问）。宿主业务请求不占回合（需求 R01），子任务请求属于子任务。
  const blocking = requests.find(r => !r.ownerTaskId && r.kind !== 'host_business');
  const composerReady = draftReady && snap?.taskId === taskId && !snap.archivedAt && !snap.workReadOnly && !navigation.agentTaskReadOnly && !requests.length;
  const composerProject = snap?.projectId ?? null;
  useEffect(()=>{
    if (!composerReady) return;
    const target={taskId,projectId:composerProject,insert:(value:string)=>insertDraftRef.current(value),focus:()=>textarea.current?.focus(),attachFile:async(file:import('@shared/files').FileDocument,baseHash:string,signal:AbortSignal)=>{
      const original=await rpc.files.read(file.ref);signal.throwIfAborted();if(agentComposerTargets.current!==target)throw Error('目标任务已经切换');if(original.document.revision.hash!==baseHash)throw Error('图片内容已变化，请重新打开后附加');
      const data=await rpc.agentTasks.prepareAttachment(taskId,null,{name:file.name,mime:file.content?.kind==='image'?file.content.mime:undefined,dataBase64:original.base64});signal.throwIfAborted();if(agentComposerTargets.current!==target)throw Error('目标任务已经切换');
      const mime = attachmentImageMime(data.name, data.mime);
      const previewBlob = mime ? attachmentImageBlob(original.base64, mime) : undefined;
      editedRef.current=true;setChips(value=>[...value,{localId:data.id,name:data.name,status:'ready',data,previewBlob}]);saveDraft(textRef.current);
    }};return agentComposerTargets.register(target);
  },[taskId,composerProject,composerReady]);

  if (!snap) return <div className="agent-task-view loading"><Loader2 className="spin" size={18} /></div>;
  const profile = profiles.find(p => p.profileId === snap.selection.profileId);
  const canGoal = !snap.parentTaskId && (snap.run?.goal ?? profile?.goalSupported ?? false);
  const rawCatalog: Catalog = snap.run?.catalog ?? { commands: DEFAULT_COMMANDS[snap.selection.driverId] ?? [], skills: [] };
  // 目标命令只在运行冻结的能力允许时出现（复核 CR15）。
  const catalog: Catalog = { ...rawCatalog, commands: [
    ...(canGoal ? ['goal'] : []), ...rawCatalog.commands.filter(c => c.replace(/^\//, '') !== 'goal'),
  ] };
  const menuItems: MenuItem[] = !trigger ? [] : trigger.kind === '/' ? commandItems(catalog, trigger.query) : trigger.kind === '$' ? skillItems(catalog, trigger.query, skillCatalog.managed) : fileItems(fileHits);
  const activeMenuIndex = Math.min(menuIndex, Math.max(0, menuItems.length - 1));
  const refreshTrigger = (value: string, caret: number) => { const t = findTrigger(value, caret); setTrigger(t); setMenuIndex(0); };
  const pick = (item: MenuItem) => {
    if (!trigger) return;
    editedRef.current = true;
    if (item.action === 'terminal') { setTerminalOpen(true); const r = applyItem(text, trigger, item); setText(r.text); setTrigger(null); return; }
    if (item.action === 'model') { const r = applyItem(text, trigger, item); setText(r.text); setTrigger(null); modelSelect.current?.focus(); return; }
    const r = applyItem(text, trigger, item);
    setText(r.text); saveDraft(r.text); setTrigger(null);
    requestAnimationFrame(() => { textarea.current?.focus(); textarea.current?.setSelectionRange(r.caret, r.caret); });
  };
  const turns = [...olderTurns, ...snap.turns] as TurnInfo[];
  const turnById = new Map(turns.map(t => [t.turn_id, t]));
  const currentItems = snap.items as TimelineItem[];
  const byItemId = new Map(older.map(item => [item.itemId, item]));
  for (const item of currentItems) {
    const cached = byItemId.get(item.itemId);
    if (!cached || item.revision >= cached.revision) byItemId.set(item.itemId, item);
  }
  const items = [...byItemId.values()];
  const groups = buildTimeline(items.filter(it => {
    if (it.type === 'user_message' && it.turnId) {
      const status = turnById.get(it.turnId)?.status;
      if (status === 'canceled' || (status === 'accepted' && it.turnId !== snap.preparingTurnId)) return false;
    }
    return true;
  }), turns, now);
  const inlineChildren = anchoredChildSummaries(groups, relations);
  const coveredChildren = new Set([...inlineChildren.values()].flatMap(summary => summary.value.children.map(child => child.childTaskId)));
  const diagnostics = diagnosticsOpen ? visibleRunDiagnostics(items).sort((a,b)=>a.ordinal-b.ordinal) : [];
  const visiblePlans = new Map<string,string>(items.filter(it => it.type === 'proposed_plan' && !it.payload?.truncated && !isIncomplete(it.payload) && it.turnId).map(it => [it.turnId!, it.payload.plan]));
  const hasOlder = history.hasOlder ?? snap.hasOlder;
  const working = snap.status === 'working' || snap.status === 'waiting';
  const stopping = snap.stopping;
  const stopElapsed = stopping ? Math.max(0, Math.floor((now - stopping.requestedAt) / 1000)) : 0;
  const canForceStop = stopping && !stopping.closing && now >= stopping.forceAt;
  const activeTurnId = groups.findLast(group => group.status === 'dispatching' || group.status === 'started')?.turnId
    ?? snap.preparingTurnId;
  const backgroundWork = (snap.backgroundWork ?? []) as TimelineItem[];
  const liveChildIds = new Set(backgroundWork.filter(item => item.type === 'subagent').map(item => item.itemId));
  const backgroundOnly = !activeTurnId && !snap.run?.busy && backgroundWork.length > 0;
  const backgroundCommands = backgroundWork.length - liveChildIds.size;
  const backgroundLabel = [liveChildIds.size ? `${liveChildIds.size} 个子 Agent` : '',
    backgroundCommands ? `${backgroundCommands} 条命令` : ''].filter(Boolean).join(' · ');

  const addFiles = (files: File[]) => {
    for (const file of files) {
      const localId = crypto.randomUUID();
      editedRef.current = true;
      setChips(cs => [...cs, { localId, name: file.name || '粘贴的图片', status: 'preparing', file }]);
      void prepareChip(file, f => rpc.agentTasks.prepareAttachment(taskId, null, f))
        .then(data => {
          if (removedWhilePreparing.current.delete(localId)) {
            if (data.storedPath) void rpc.agentTasks.discardAttachment(taskId,data).catch(e=>toast.error(rpcErrorMessage(e)));
            return;
          }
          setChips(cs=>cs.map(c=>c.localId===localId?{...c,status:'ready',data,name:data.name}:c));
          setTimeout(()=>saveDraft(textRef.current),0);
        })
        .catch(e=>{
          if (!removedWhilePreparing.current.delete(localId)) setChips(cs=>cs.map(c=>c.localId===localId?{...c,status:'failed',error:rpcErrorMessage(e)}:c));
        });
    }
  };
  const retryChip = (localId: string) => {
    const chip = chips.find(c => c.localId === localId); if (!chip?.file) { toast.warning('原文件已不可用，请重新粘贴'); return; }
    setChips(cs => cs.filter(c => c.localId !== localId)); addFiles([chip.file]);
  };
  const removeChip = (localId: string) => {
    const chip=chipsRef.current.find(item=>item.localId===localId);
    if(chip?.status==='preparing')removedWhilePreparing.current.add(localId);
    if(chip?.data?.storedPath)void rpc.agentTasks.discardAttachment(taskId,chip.data).catch(e=>toast.error(rpcErrorMessage(e)));
    setChips(cs=>cs.filter(c=>c.localId!==localId));
    setTimeout(()=>saveDraft(textRef.current),0);
  };

  const redirect = async (r: TimelineRequest, value: string) => {
    const driver = r.driverId ?? snap.selection.driverId;
    if (r.kind === 'elicitation' || requestForm(r, driver)) { toast.warning('请在上方回答 Agent 的问题'); return; }
    const options = requestOptions(r, driver);
    const option = r.kind === 'plan_approval' ? options.find(o => o.key === 'revise') : options.find(o => o.deny);
    if (!option) { toast.warning('这个请求不能用文字拒绝，请在上方选择'); return; }
    if (sendingRef.current) return;
    sendingRef.current = true; setSending(true);
    try {
      await rpc.agentTasks.respond(taskId, r.requestId, r.revision, option.result(value));
      // Codex 的拒绝不带原因：照 T3 把这句话并入当前回合（不支持插话时排队）。Claude 的原因已写进拒绝消息，不重复发送。
      if (driver !== 'claude-sdk') await rpc.agentTasks.submit(taskId, { clientInputId: newClientInputId(), text: value, expectedSelectionRevision: snap.selectionRevision, mode: snap.run?.steer ? 'steer' : 'queue' });
      setText(''); saveDraft('');
      void reload();
    } catch (e) { toast.error(rpcErrorMessage(e)); }
    finally { sendingRef.current = false; setSending(false); }
  };
  const changeGoalMode = (active: boolean) => {
    restoreGoalMode(active);
    saveDraft(textRef.current);
    setTrigger(null);
    requestAnimationFrame(() => textarea.current?.focus());
  };
  const send = async () => {
    const value = text.trim();
    const goalCmd = composerGoal(value, goalMode);
    if (goalCmd && !canGoal) { toast.warning('当前执行器的目标不可用'); return; }
    if (goalCmd && blocking) { toast.warning('请先处理上方请求，目标草稿已保留'); return; }
    if (goalCmd?.kind === 'set' && !goalCmd.objective) { toast.warning('请输入目标和可验证的完成条件'); return; }
    // 对齐 T3：本任务原生请求等待时，发送文字＝拒绝该请求并说明原因（计划审批＝继续修改）；宿主业务请求与子任务请求不拦截正常发送。
    if (blocking) { if (value && !chips.length) await redirect(blocking, value); else if (chips.length) toast.warning('请先处理上方请求，附件已保留'); return; }
    // 准备中或失败的附件不能发送也不能排队，给出原因且不清空输入（用例 A75）。
    if (chips.some(c => c.status === 'preparing')) { toast.warning('附件还在准备中，准备好后再发送'); return; }
    if (chips.some(c => c.status === 'failed')) { toast.warning('有附件准备失败，请重试或移除后再发送'); return; }
    const attachments = chips.map(c => c.data!).filter(Boolean);
    if (!value && !attachments.length) return;
    // 同一次发送冻结草稿与输入标识（复核 CR08）：回执前不重复提交；失败后同一内容重试沿用原标识，宿主按标识去重。
    if (sendingRef.current) return;
    const frozenChipIds = new Set(chips.map(c => c.localId));
    const prior = pendingInput.current;
    const clientInputId = prior && prior.text === value && prior.goalMode === goalMode && prior.chips === [...frozenChipIds].join(',') ? prior.clientInputId : newClientInputId();
    if (!goalCmd) rememberBrowserPresentation(taskId,clientInputId);
    pendingInput.current = { text: value, chips: [...frozenChipIds].join(','), goalMode, clientInputId };
    sendingRef.current = true; setSending(true);
    try {
      const nativeCmd = !goalCmd && /^\/([A-Za-z0-9_:.-]+)(?:\s+([\s\S]*))?$/.exec(value);
      // 命令不支持附件：提示并完整保留，不能成功后把附件丢掉（复核 NR10）。
      if ((goalCmd || (nativeCmd && catalog.commands.map(c => c.replace(/^\//, '')).includes(nativeCmd[1]))) && attachments.length) { toast.warning('命令不能带附件，附件已保留；请去掉命令或附件后再发送'); return; }
      // Known executor commands the current executor has not published must not reach the model as text (A69, D06-65).
      if (nativeCmd && ['compact', 'review', 'init'].includes(nativeCmd[1]) && !catalog.commands.map(c => c.replace(/^\//, '')).includes(nativeCmd[1])) { toast.warning(`当前执行器没有公布 /${nativeCmd[1]} 命令，未发送`); return; }
      if (nativeCmd && catalog.commands.map(c => c.replace(/^\//, '')).includes(nativeCmd[1])) {
        await rpc.agentTasks.command(taskId, nativeCmd[1], (nativeCmd[2] ?? '').trim() || undefined);
      } else if (goalCmd) {
        await rpc.agentTasks.goal(taskId, goalCmd);
      } else {
        await rpc.agentTasks.submit(taskId, { clientInputId, text: value, expectedSelectionRevision: snap.selectionRevision, mode: 'queue', attachments });
      }
      pendingInput.current = null;
      followTail.current = true;
      // 只清除这次发出的内容：回执期间新写的文字与新加的附件保留。
      const rest = chipsRef.current.filter(c => !frozenChipIds.has(c.localId));
      setChips(rest); chipsRef.current = rest;
      if (textRef.current.trim() === value && goalModeRef.current === goalMode) {
        if (goalMode) restoreGoalMode(false);
        setText('');
        saveDraft('');
      } else saveDraft(textRef.current);
      void reload();
    } catch (e) { toast.error(rpcErrorMessage(e)); void reload(); }
    finally { sendingRef.current = false; setSending(false); }
  };
  const goalOp = async (op: 'pause' | 'resume' | 'clear') => { try { await rpc.agentTasks.goal(taskId, { kind: op }); void reload(); } catch (e) { toast.error(rpcErrorMessage(e)); } };
  const restore = async () => {
    try {
      await rpc.agentTasks.unarchive(taskId);
      await agentTasksStore.refresh();
      navigation.openAgentTask(taskId);
      await reload();
    } catch(e) { toast.error(rpcErrorMessage(e)); }
  };
  const archive = async () => {
    try {
      await archiveAgentTask(taskId, snap.projectId);
    } catch (e) { toast.error(rpcErrorMessage(e)); }
  };
  const stop = async () => {
    if (stopInFlight.current || stopping) return;
    stopInFlight.current = true;
    setStopRequested(true);
    try {
      await rpc.agentTasks.stop(taskId, false, snap.run?.runId);
      // The button can turn into Resume under the pointer when the stop lands.
      resumeBlockedUntil.current = Date.now() + 500;
      await reload();
    } catch (e) { toast.error(rpcErrorMessage(e)); }
    finally { stopInFlight.current = false; setStopRequested(false); }
  };
  const actOnInput = async (name: string, callback: () => Promise<unknown>) => {
    if (actionRef.current) return;
    actionRef.current = true; setAction(name);
    try { await callback(); await reload(); }
    catch (e) { toast.error(rpcErrorMessage(e)); void reload(); }
    finally { actionRef.current = false; setAction(null); }
  };
  const followUp = (key: string, value: string) => void actOnInput(key, async () => {
    const clientInputId = actionInputs.current.get(key) ?? newClientInputId();
    actionInputs.current.set(key, clientInputId);
    await rpc.agentTasks.submit(taskId, { clientInputId, text: value, expectedSelectionRevision: snap.selectionRevision });
  });
  const readInput = (turnId: string, version: string | null) => readRange(off => rpc.agentTasks.readUserInput(taskId, turnId, off, version));
  const lastLimit = [...snap.items].reverse().find(i => i.type === 'error' && i.payload?.limited);
  const timelineActions: TimelineActions = {
    busy: !!action,
    editMessage: value => setEditingUserMessage(value),
    unsent: turnId => {
      const t = turnId && turnById.get(turnId);
      return !!t && t.source_kind === 'user' && t.status === 'failed' && !t.native_turn_id && !t.started_at && (!t.run_id || t.error_code === 'REJECTED');
    },
    retry: turnId => void actOnInput('retry:' + turnId, () => rpc.agentTasks.retryFailedInput(taskId, turnId, snap.selectionRevision)),
    restore: turnId => void actOnInput('restore:' + turnId, async () => {
      if (sendingRef.current || textRef.current || chipsRef.current.length) { toast.warning('请先处理输入框里的草稿'); return; }
      const { value } = await readInput(turnId, null);
      if (sendingRef.current || textRef.current || chipsRef.current.length) { toast.warning('请先处理输入框里的草稿'); return; }
      const restored: Chip[] = value.attachments.map((attachment: PreparedAttachment, index: number) => ({
        localId: attachment.id, data: attachment, name: attachment.name, status: 'ready', previewSource: { kind: 'message', turnId, index },
      }));
      textRef.current = value.text; setText(value.text);
      chipsRef.current = restored; setChips(restored);
      saveDraft(value.text); textarea.current?.focus();
    }),
    continuation: itemId => !snap.archivedAt && !snap.workReadOnly && !stopping && !working && !requests.length && lastLimit?.itemId === itemId && groups.findLast(group => group.turnId)?.turnId === lastLimit.turnId
      ? () => followUp('continue:' + itemId, '继续') : undefined,
  };
  const setSelection = async (patch: { tier?: string; model?: string | null; effort?: string | null; carryExtensions?: boolean }) => {
    try { const r = await rpc.agentTasks.setSelection(taskId, patch as never, snap.selectionRevision); if (!r.ok) toast.warning('设置已在别处变更，已刷新'); void reload(); }
    catch (e) { toast.error(rpcErrorMessage(e)); }
  };

  const selectedPermission = agentPermissionSchema.safeParse(snap.selection.tier).data ?? 'ask';
  const effectivePermission = snap.run?.busy
    ? agentPermissionSchema.safeParse(snap.run.tier).data ?? selectedPermission
    : selectedPermission;
  const archived = !!snap.archivedAt, managed = snap.workReadOnly===true, readOnly = archived || managed;
  const parentId=relations?.parentTaskId ?? taskId;
  const family=relations?.parentTaskId ? parentRelations : relations;
  const lineage=panelsFor({kind:'task',taskId:parentId});
  const showLineage=!!family?.childrenTotal && lineage.lineage;
  const openNativeProcess = (item: TimelineItem) => {
    lineage.setLineage(false);
    setNativeProcess(item);
  };
  const lineageLabel = family?.childrenTotal ? `任务关系 · ${family.childrenTotal}` : null;
  const lineageToggle=lineageLabel ? <button type="button" className="agent-head-btn agent-lineage-toggle" aria-label={lineageLabel} title={lineageLabel} aria-expanded={lineage.lineage}
    onClick={()=>{if(!lineage.lineage)setNativeProcess(null);lineage.setLineage(!lineage.lineage);}}><Network size={14}/><span className="agent-head-label">{lineageLabel}</span></button> : null;
  const activeProcess=nativeProcess && (snap.items.find(item=>item.itemId===nativeProcess.itemId) ?? nativeProcess);
  const panelOpen = navigation.filePanelOpen;
  const panelTitle = panelOpen ? '收起右侧面板' : '打开右侧面板';
  const queueSendLabel = snap.run?.busy ? '插入当前轮' : '立即发送';
  const queueSteerUnavailable = !!snap.run?.busy && !snap.run.steer;
  const composerStopping = !!stopping || stopRequested;
  const goalWorking = snap.status === 'working' && snap.goal?.status === 'active';
  const goalStart = goalWorking && !backgroundOnly && snap.selection.driverId !== 'codex-app-server'
    ? Date.parse(snap.turns.findLast(turn => turn.status === 'started')?.started_at ?? '') : NaN;
  const goalLiveSeconds = Number.isFinite(goalStart) ? Math.max(0, Math.floor((now - goalStart) / 1000)) : 0;
  const hasDraftContent = !!text.trim() || chips.length > 0;
  const canContinue = !working && !composerStopping && !snap.switching && !snap.selection.pendingSwitch
    && !snap.preparingTurnId && !requests.length && !snap.requestsTotal && !snap.run?.busy;
  const nextQueued = snap.queued[0];
  // Keep the authoritative FIFO head for continuation; display the independently bounded user queue.
  const queuedUsers = snap.queuedUsers ?? snap.queued.filter(q => !q.sourceKind || q.sourceKind === 'user');
  const queuedUserTotal = snap.queuedUserTotal ?? queuedUsers.length;
  const queuedChildResultCount = snap.queuedChildResultCount ?? snap.queued.filter(q => q.sourceKind === 'notification' && q.text.startsWith('宿主子任务结果通知')).length;
  const queuedOtherHostCount = snap.queuedOtherHostCount ?? Math.max(0, snap.queued.length - queuedUsers.length - queuedChildResultCount);
  const resumeQueue = canContinue && snap.status === 'stopped' ? nextQueued ?? null : null;
  const resumeLegacyResults = canContinue && ['stopped','failed'].includes(snap.status) && !nextQueued && !!snap.recoverableResultCount;
  const resumeQueuedWork = !!resumeQueue || resumeLegacyResults;
  const canResumeWaiting = relations?.counts.pending === 0;
  const resumeGoal = canContinue && snap.selection.driverId === 'codex-app-server' && snap.run?.goal !== false
    && snap.goal?.status === 'paused' && (snap.goal.pausedReason !== 'waiting_children' || canResumeWaiting);
  const composerAction = composerStopping || (working && !hasDraftContent) ? 'stop'
    : hasDraftContent ? working && !blocking && !backgroundOnly ? 'queue' : 'send'
    : resumeQueuedWork || resumeGoal ? 'resume' : 'send';
  const stopLabel = backgroundOnly ? '停止后台工作' : '停止本轮';
  const composerLabel = composerAction === 'stop' ? composerStopping ? '正在停止…' : stopLabel
    : composerAction === 'resume' ? resumeQueuedWork ? '继续排队消息' : '继续目标'
    : composerAction === 'queue' ? '加入队列' : '发送';
  const canEscapeStop = working && !composerStopping && !requests.length && !snap.requestsTotal
    && !confirmFull && !diagnosticsOpen;
  const compactionRun = snap.run?.runId;
  const compacting = !!compactionRun && compactingRun === compactionRun;
  const compactManagedContext = async () => {
    if(!compactionRun||compacting||!snap.canCompactManagedContext)return;
    setCompactingRun(compactionRun);
    try{
      const result=await rpc.botControls.compactContext({taskId,runId:compactionRun,requestId:crypto.randomUUID()});
      if(result.status==='completed')toast.success('上下文已压缩');
      else toast.warning('原生压缩未完成');
    }catch(error){toast.error(rpcErrorMessage(error));}
    finally{setCompactingRun(current=>current===compactionRun?null:current);}
  };
  const taskHeader = <header className="agent-task-head" aria-label="当前任务">
    {titlebarTarget && snap.projectId && <TaskProjectBreadcrumb projectId={snap.projectId} />}
    <h1 title={snap.title}>{snap.title}</h1>
    {(readOnly || composerStopping || STATUS_LABEL[snap.status]) && <span className={`agent-status ${snap.status}`}>{managed ? '受团队 Work 管理 · 只读' : archived ? '已归档 · 只读' : composerStopping ? '正在停止…' : backgroundOnly && snap.status === 'working' ? '后台运行中' : goalWorking ? '目标进行中' : STATUS_LABEL[snap.status]}</span>}
    {!readOnly && working && composerAction !== 'stop' && <button type="button" className="agent-head-btn agent-header-stop"
      title={stopLabel} aria-label={stopLabel} onClick={() => void stop()}><ComposerStopIcon /></button>}
    <span className="push" />
    {lineageToggle}
    {readOnly ? <>
      <button type="button" className="agent-head-btn" title="运行诊断" aria-label="运行诊断" onClick={()=>setDiagnosticsOpen(true)}><List size={15}/></button>
      {managed&&(snap.canCompactManagedContext||compacting)&&<button type="button" className="agent-head-btn"
        disabled={compacting} onClick={()=>void compactManagedContext()}>{compacting?'正在压缩上下文…':'压缩上下文'}</button>}
      {managed&&snap.projectId&&snap.workSourceTeamId&&<button type="button" className="agent-head-btn agent-work-source-btn" aria-label="查看团队工作" title="查看团队工作" onClick={()=>navigation.openBotGroup(snap.projectId!,snap.workSourceTeamId!,taskId)}><MessageCircle size={15} aria-hidden/><span className="agent-head-label">查看团队工作</span></button>}
      {archived&&!managed&&<button type="button" className="agent-head-btn" onClick={()=>void restore()}>恢复</button>}
      {!panelControlsInTitlebar && <button type="button" className="agent-head-btn" title={panelOpen ? panelTitle : '打开差异面板'} aria-pressed={panelOpen} onClick={()=>{
        if (panelOpen) { panels.maximized = false; navigation.toggleFilePanel(); }
        else panels.open('diff');
      }}><PanelRight size={15}/></button>}
    </> : <>
      <button type="button" className="agent-head-btn agent-plugin-btn" aria-label="项目插件" title="项目插件" onClick={()=>setPluginsOpen(true)}><Plug size={15}/><span className="agent-head-label">插件 {plugins.length}</span></button>
      <button type="button" className="agent-head-btn" title="更多" aria-expanded={moreMenu} onClick={()=>setMoreMenu(v=>!v)}><MoreHorizontal size={16}/></button>
      {titlebarTarget && !panelControlsInTitlebar && <button type="button" className="agent-head-btn" data-testid="agent-titlebar-terminal-toggle" title="底部终端抽屉（⌃`）" aria-pressed={terminalOpen} onClick={()=>panels.terminalDrawer()}><PanelBottom size={15}/></button>}
      {!panelControlsInTitlebar && <button type="button" className="agent-head-btn" title={panelTitle} aria-pressed={panelOpen} onClick={()=>{
        if (panelOpen) panels.maximized = false;
        navigation.toggleFilePanel();
      }}><PanelRight size={15}/></button>}
      {moreMenu && <div className="agent-head-menu">
        {snap.projectId&&!snap.parentTaskId&&<button type="button" data-testid="agent-to-bot-team" onClick={()=>{setMoreMenu(false);const projectId=snap.projectId!;void rpc.botTeams.list({projectId}).then(teams=>{const team=teams.find(t=>t.state==='active');if(team)navigation.openBotGroup(projectId,team.id,taskId);else navigation.openProject(projectId,'bots');}).catch(error=>toast.error(rpcErrorMessage(error)));}}>交给数字员工团队</button>}
        <button type="button" data-testid="agent-terminal-toggle" onClick={()=>{panels.terminalDrawer();setMoreMenu(false);}}>底部终端</button>
        <button type="button" onClick={()=>{setMoreMenu(false);setDiagnosticsOpen(true);}}>运行诊断</button>
        <button type="button" data-testid="agent-archive" onClick={()=>{setMoreMenu(false);void archive();}}>归档任务</button>
      </div>}
    </>}
  </header>;

  return <RelationsScope.Provider value={relations}><ArchivedScope.Provider value={readOnly}><RunInTerminal.Provider value={readOnly ? null : code=>{setTerminalOpen(true);void rpc.agentTasks.pasteToTerminal(taskId,code).then(()=>toast.message('已送入终端输入行，按回车执行')).catch(e=>toast.error(rpcErrorMessage(e)));}}><TaskScope.Provider value={taskId}><section className="agent-task-view agent-task-layout" aria-label="统一任务区"><NativeProcessScope.Provider value={openNativeProcess}><div className="agent-task-main">
    {titlebarTarget === undefined ? taskHeader : titlebarTarget && createPortal(taskHeader, titlebarTarget)}
    <AgentRelations taskId={taskId} value={relations} readOnly={readOnly} reload={() => { loadRelations(); void reload(); }} />
    <div className="agent-scroll" ref={scroller} onWheel={event => {
      const el = event.currentTarget;
      // A wheel pressed against the very top may not generate a scroll event.
      // Zoom gestures or an inner scrollable preview must not browse conversation history.
      if (event.deltaY >= 0 || event.ctrlKey || event.metaKey || el.scrollTop > 1) return;
      for (let node = event.target instanceof Element ? event.target : null; node && node !== el; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (/(auto|scroll)/.test(style.overflowY) && (node.scrollTop > 0 || style.overscrollBehaviorY === 'contain' || style.overscrollBehaviorY === 'none')) return;
      }
      requestHistoryAtTop(el);
    }} onScroll={event => {
      const el = event.currentTarget;
      const movingUp = el.scrollTop < lastHistoryScrollTop.current;
      const movingDown = el.scrollTop > lastHistoryScrollTop.current;
      lastHistoryScrollTop.current = el.scrollTop;
      followTail.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      if (movingDown) autoHistory.current = false;
      if (movingUp) requestHistoryAtTop(el);
    }}><div className="agent-timeline" ref={timelineRef}><TimelineActionScope.Provider value={timelineActions}>
      {groups.map(group => {
        const active = group.turnId !== null && group.turnId === activeTurnId;
        const childSummary = inlineChildren.get(group.key);
        return <TurnRows key={group.key} group={group} stopping={active && !!stopping} liveChildIds={liveChildIds} now={now}
          coveredChildren={coveredChildren}
          childAnchor={childSummary?.anchorItemId}
          childrenCard={childSummary && <AgentChildSummary taskId={taskId} value={childSummary.value} readOnly={readOnly} reload={() => void reload()} />}
          showActivity={active && !readOnly && !stopping && snap.status === 'working'}/>;
      })}
      {!readOnly && backgroundOnly && <section className="agent-background-work" aria-label="后台工作">
        <header><Clock3 size={14} aria-hidden/><b>后台仍在运行</b><span>{backgroundLabel}</span></header>
        {backgroundWork.filter(item => item.type === 'command_execution' || !byItemId.has(item.itemId)).map(item =>
          <WorkItem key={item.itemId} it={byItemId.get(item.itemId) ?? item} now={now}/>)}
      </section>}
      {!readOnly && queuedChildResultCount > 0 && <div className="agent-starting-phase" role="status"><Clock3 size={14} aria-hidden/><span>{queuedChildResultCount} 条子任务结果待交接</span></div>}
      {!readOnly && queuedOtherHostCount > 0 && <div className="agent-starting-phase" role="status"><Clock3 size={14} aria-hidden/><span>{queuedOtherHostCount} 条宿主内部消息待处理</span></div>}
      {!readOnly && snap.goal && <GoalRow goal={snap.goal} driverId={snap.selection.driverId} working={goalWorking} liveSeconds={goalLiveSeconds} pending={!!snap.goalPending} canResumeWaiting={canResumeWaiting} onOp={op => void goalOp(op)} />}
      {!readOnly && snap.goalPending && <div className="agent-goal pending" data-testid="agent-goal-pending"><Target size={14} /><div className="agent-goal-body"><b>{snap.goalPending.kind === 'set' ? snap.goalPending.objective : '清除目标'}</b><small>{snap.goalPending.queued ? '目标命令排队中' : '已发给执行器，等待确认'}</small></div></div>}
      {!readOnly && !snap.goalPending && snap.goalUnknown && <div className="agent-goal" data-testid="agent-goal-unknown"><Target size={14} /><div className="agent-goal-body"><b>{snap.goalUnknown.kind === 'set' ? snap.goalUnknown.objective : '清除目标'}</b><small>状态未知 · 执行器的回复无法识别</small></div><div className="agent-goal-actions"><button type="button" onClick={() => void goalOp('clear')}>清除</button></div></div>}
      {snap.selection.pendingSwitch && <div className="agent-limited">本轮和已有排队输入结束后切换到 {profiles.find(p => p.profileId === snap.selection.pendingSwitch?.profileId)?.name ?? snap.selection.pendingSwitch.profileId}</div>}
      <div ref={setMailSlot} className="agent-mail-slot"/>
    </TimelineActionScope.Provider></div></div>
    <div className="agent-bottom">
      {!readOnly && draftConflict !== null && <div className="agent-limit-card agent-draft-conflict" role="alert">
        <TriangleAlert size={16} aria-hidden/><div><b>草稿已在别处更新</b><small>当前文字和附件仍保留在输入框，请选择要保留的草稿。</small></div>
        <button type="button" className="agent-inline-action" disabled={resolvingDraft || sending} onClick={() => setConfirmOtherDraft(true)}>用另一份</button>
        <button type="button" className="agent-inline-action" disabled={resolvingDraft || sending} onClick={() => void resolveDraft(false)}>保留当前</button>
      </div>}
      {!readOnly && stopping && <div className={`agent-stop-banner${canForceStop ? ' unresponsive' : ''}`}>
        {canForceStop ? <TriangleAlert size={14} aria-hidden /> : <CircleStop size={14} aria-hidden />}
        <div role="status"><b>{stopping.closing ? '正在关闭执行器，等待退出…' : canForceStop ? 'Agent 未响应停止' : '正在停止…'}</b>
          <span className="elapsed">（已等待 {stopElapsed} 秒）</span>
          {canForceStop && ' · 可能内存不足，强制停止会结束它的进程'}
        </div>
        {canForceStop && <button type="button" className="agent-force-stop" onClick={() => void rpc.agentTasks.forceStop(taskId, stopping.runId, stopping.requestedAt).catch(e => toast.error(rpcErrorMessage(e)))}>强制停止</button>}
      </div>}
      {!readOnly && snap.portableRecovery && <div className="agent-offline-notice" role="status">
        <Loader2 size={15} className="spin" aria-hidden />
        {snap.portableRecovery.phase==='closing' ? '正在安全恢复会话' : '等待安全恢复会话'}
        {snap.portableRecovery.reasons.length > 0 && <span> · {snap.portableRecovery.reasons.join('；')}</span>}
      </div>}
      {!readOnly && queuedUserTotal > 0 && <div className="agent-queue" aria-label="排队消息">
        {queuedUsers.map(q => <div key={q.turnId} className="agent-queue-entry">
          <div className="agent-queue-row"><Clock3 size={14}/><span className="agent-queue-text" title={q.text}>{q.text || '附件消息'}{q.attachmentCount > 0 && <small> · {q.attachmentCount} 个附件</small>}</span>
            {q.acceptedAt && <time dateTime={q.acceptedAt}>{new Date(q.acceptedAt).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</time>}
            {q.editable && <div className="agent-queue-actions">
              <button type="button" className="agent-queue-send" aria-label={queueSendLabel} title={queueSteerUnavailable ? '当前轮暂不能接收插话，消息将在本轮结束后发送' : queueSendLabel}
                disabled={queueSteerUnavailable || !!action || !!snap.preparingTurnId || !!stopping || !!snap.switching || !!snap.selection.pendingSwitch || !!blocking || (!snap.run?.busy && q.turnId !== snap.queued[0]?.turnId)}
                onClick={() => void actOnInput('send:' + q.turnId, async () => {
                const result = await rpc.agentTasks.sendQueued(taskId, q.turnId, q.version, snap.selectionRevision);
                if (result.status === 'unknown') toast.warning('无法确认消息是否已送达，请查看回答后再决定');
              })}><QueuedSendIcon steer={!!snap.run?.busy}/><span>{queueSendLabel}</span></button>
              <button type="button" disabled={!!action} title="删除排队消息" onClick={() => void actOnInput('delete:' + q.turnId, () => rpc.agentTasks.cancelQueued(taskId, q.turnId))}><Trash2 size={13}/></button>
            </div>}
          </div>
        </div>)}
        {queuedUserTotal > queuedUsers.length && <small>另有 {queuedUserTotal - queuedUsers.length} 条排队</small>}
      </div>}
      {readOnly ? <div className="agent-composer agent-archive-composer"><textarea rows={3} disabled aria-label={managed?"团队工作原会话输入":"已归档任务输入"} placeholder={managed?"此为原会话，只读；请从团队工作操作":"恢复后可以继续此会话"} /></div> : <>
        <TaskOfflineNotice />
        {/* 2026-11-20 对齐 T3：请求面板在输入框上方，输入框与模型／档位／执行器入口始终保留（A72）。 */}
        {requests.length > 0 && <RequestPanel requests={requests} focusRequestId={scheduledRequest} more={Math.max(0, (snap.requestsTotal ?? snap.requests.length) - snap.requests.length) + childRequestsMore} driverId={snap.selection.driverId} cwd={snap.cwd} visiblePlans={visiblePlans} mailSlot={mailSlot} onStop={r => void rpc.agentTasks.stop(r.ownerTaskId ?? taskId).then(reload).catch(e => toast.error(rpcErrorMessage(e)))} onRespond={async (r, result) => { await rpc.agentTasks.respond(r.ownerTaskId ?? taskId, r.requestId, r.revision, result); void reload(); }} />}
        <form className="agent-composer" onSubmit={e => { e.preventDefault(); if (!composerStopping) void send(); }}
          onKeyDown={e => {
            if (e.key !== 'Escape' || !canEscapeStop || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey
              || e.nativeEvent.isComposing || e.keyCode === 229
              || (e.target !== textarea.current && !(e.target instanceof HTMLElement && e.target.classList.contains('agent-composer-primary')))) return;
            e.preventDefault();
            e.stopPropagation();
            void stop();
          }}>
          <AttachmentChips chips={chips} taskId={taskId} onRemove={removeChip} onRetry={retryChip} />
          <ComposerMenu items={menuItems} index={activeMenuIndex} onPick={pick} skills={selectingSkill} empty={skillCatalog.empty} />
          <textarea ref={textarea} value={text} onSelect={e => refreshTrigger(e.currentTarget.value, e.currentTarget.selectionStart ?? 0)} onBlur={() => setTimeout(() => setTrigger(null), 150)} onPaste={e => { const files = [...e.clipboardData.files]; if (files.length) { e.preventDefault(); addFiles(files); } }}
            onDragOver={e => { if (e.dataTransfer.types.includes('Files')||e.dataTransfer.types.includes(FILE_TERMINAL_DRAG_TYPE)) e.preventDefault(); }} onDrop={e => { const token=e.dataTransfer.getData(FILE_TERMINAL_DRAG_TYPE);if(token){e.preventDefault();void dropFileToAgentComposer(token,taskId,m=>toast.message(m));return;}const files = [...e.dataTransfer.files]; if (files.length) { e.preventDefault(); addFiles(files); } }} placeholder={blocking ? (blocking.kind === 'plan_approval' ? '发送文字即请 Agent 按意见继续修改计划' : blocking.kind === 'elicitation' || requestForm(blocking, blocking.driverId ?? snap.selection.driverId) ? '请在上方回答 Agent 的问题' : '发送文字即拒绝这次请求并说明原因') : goalMode ? GOAL_PLACEHOLDER : working && !backgroundOnly && snap.run?.busy ? '继续输入，本轮结束后发送' : requests.length ? '随心输入；待批准的请求会继续保留' : working && !backgroundOnly ? '继续输入，本轮结束后发送' : '随心输入'} rows={3}
            onChange={e => { setText(e.target.value); saveDraft(e.target.value); refreshTrigger(e.target.value, e.target.selectionStart ?? e.target.value.length); }}
            onKeyDown={e => {
              if (e.key === 'Escape' && (menuItems.length || selectingSkill) && !e.nativeEvent.isComposing) {
                e.preventDefault(); setTrigger(null); return;
              }
              if (menuItems.length && !e.nativeEvent.isComposing) {
                if (e.key === 'ArrowDown') { e.preventDefault(); setMenuIndex((activeMenuIndex + 1) % menuItems.length); return; }
                if (e.key === 'ArrowUp') { e.preventDefault(); setMenuIndex((activeMenuIndex - 1 + menuItems.length) % menuItems.length); return; }
                if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(menuItems[activeMenuIndex]); return; }
              }
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!composerStopping) void send(); } }} />
          <div className="agent-composer-bar">
            <ComposerAddMenu onFiles={addFiles} disabled={sending || !draftReady}
              onGoal={canGoal && !blocking ? () => changeGoalMode(true) : undefined} />
            <PermissionPicker task testId="task-permission" selected={selectedPermission}
              effective={effectivePermission} allowAuto={profile?.tiers.includes('auto') ?? snap.selection.driverId === 'codex-app-server'}
              changing={snap.run?.tierChanging} deferred={!!snap.run?.busy && selectedPermission !== effectivePermission}
              disabled={!!snap.parentTaskId} title={snap.parentTaskId ? '跟随主任务的权限档位' : undefined}
              onPick={tier => {
                if (tier === selectedPermission) return;
                if (tier === 'full' && !permissionPref.value?.fullConfirmed) setConfirmFull(true);
                else void setSelection({ tier });
              }}/>
            {goalMode && <ComposerGoalMode onExit={() => changeGoalMode(false)} disabled={sending} />}
            <span className="push" />
            <AgentModelPicker triggerRef={modelSelect} profiles={profiles} profileId={snap.selection.profileId} model={snap.selection.model} effort={snap.selection.effort} defaultModel={snap.run?.defaultModel} nativeModels={snap.run?.models} scope={{kind:'task',taskId}} locked={!!snap.goal && snap.goal.status !== 'complete'} busy={working} extensions={snap.selection.extensionPreferences} carryExtensions={snap.selection.carryExtensions} profileChoices={snap.selection.profileChoices} modelEfforts={snap.selection.modelEfforts} pendingSwitch={snap.selection.pendingSwitch} modelChoicePending={!!snap.selection.modelChangeRevision && snap.selection.modelChangeRevision !== snap.selection.modelChangeAcknowledgedRevision}
              onPick={async (id, model, effort) => {
                const scope = timelineScope.current;
                try {
                  const result = await rpc.agentTasks.switchProfile(taskId, id, snap.selectionRevision, model, effort);
                  if (scope !== timelineScope.current) return false;
                  setSnap(current => !current || current.selectionRevision >= result.revision
                    ? current : { ...current, selection: result.selection, selectionRevision: result.revision,
                      run: current.selection.profileId === result.selection.profileId ? current.run : null });
                  if (!result.ok) toast.warning('选择已在别处变化，请重试');
                  else if (result.selection.pendingSwitch) toast.message('本轮和已有排队输入结束后切换');
                  if (result.ok && id !== snap.selection.profileId) textarea.current?.focus();
                  void reload();
                  return result.ok;
                } catch (e) { toast.error(rpcErrorMessage(e)); return false; }
              }}
              onExtensions={async (id, enabled) => { try { const r = await rpc.agentTasks.setExtensions(taskId, id, enabled, snap.selectionRevision); if (!r.ok) toast.warning('选择已在别处变化，请重试'); void reload(); } catch (e) { toast.error(rpcErrorMessage(e)); } }} />
            <VoiceButton compact disabled={sending} onClick={()=>void voiceStore.trigger(textareaVoiceTarget(textarea.current),'home')}/>
            <ComposerPrimaryAction action={composerAction} label={composerLabel}
              disabled={composerStopping || (composerAction === 'resume' ? !!action || sending : composerAction !== 'stop' && (sending || !hasDraftContent))}
              escapeEnabled={composerAction === 'stop' && canEscapeStop}
              onClick={e => {
                if (composerAction === 'stop') { void stop(); return; }
                if (composerAction !== 'resume' || e.detail > 1 || resumeBlockedUntil.current > Date.now()) return;
                void actOnInput('composer-resume', () => resumeQueuedWork
                  ? resumeQueue?.editable
                    ? rpc.agentTasks.sendQueued(taskId, resumeQueue.turnId, resumeQueue.version, snap.selectionRevision)
                    : rpc.agentTasks.resumeQueued(taskId, snap.selectionRevision, resumeQueue?.turnId??null, resumeQueue?.version??null)
                  : rpc.agentTasks.goal(taskId, { kind: 'resume' }));
              }} />
          </div>
        </form></>}
    </div>
    {!readOnly && terminalOpen && <AgentTerminalDrawer taskId={taskId} onClose={() => setTerminalOpen(false)} />}
    {diagnosticsOpen && <AgentDialog title="运行诊断" onClose={()=>setDiagnosticsOpen(false)}>
      <div data-testid="agent-run-diagnostics">
        <TimelineActionScope.Provider value={timelineActions}>
          {!diagnostics.length && <p>当前记录没有运行诊断。</p>}
          {diagnostics.map(item=><ItemRow key={item.itemId} item={item}/>)}
        </TimelineActionScope.Provider>
        {hasOlder && <button type="button" className="m10-button" disabled={loadingOlder} onClick={()=>void loadOlder()}>加载更早的诊断记录</button>}
      </div>
    </AgentDialog>}
    {!readOnly && editingUserMessage !== null && <UserMessageEditor initial={editingUserMessage} hasDraft={text.length > 0}
      blocked={sending || resolvingDraft || draftConflict !== null}
      onClose={() => setEditingUserMessage(null)}
      onApply={value => {
        if (sendingRef.current || conflictRevision.current !== null || resolvingDraft || !value.trim()) return;
        setText(value);
        saveDraft(value);
        setTrigger(null);
        setEditingUserMessage(null);
        requestAnimationFrame(() => {
          textarea.current?.focus();
          textarea.current?.setSelectionRange(value.length, value.length);
        });
      }} />}
    {!readOnly && draftConflict !== null && confirmOtherDraft && <AgentDialog title="用另一份草稿？" onClose={() => { if (!resolvingDraft) setConfirmOtherDraft(false); }} footer={<>
      <button type="button" className="m10-button" disabled={resolvingDraft} onClick={() => setConfirmOtherDraft(false)}>取消</button>
      <button type="button" className="m10-button primary" disabled={resolvingDraft} onClick={() => void resolveDraft(true)}>确认替换</button>
    </>}>
      <p>将替换输入框中尚未保存的文字和附件。</p>
    </AgentDialog>}
    {!readOnly&&pluginsOpen&&<AgentDialog title='项目插件' sub='业务操作仍按当前档位和插件最高档位裁定；等待中的请求会重新核对版本与账号。' onClose={()=>setPluginsOpen(false)} footer={<button type='button' className='m10-button' onClick={()=>{setPluginsOpen(false);if(snap.projectId)navigation.openProject(snap.projectId,'applications');else toast.message('先关联项目以配置插件');}}>管理项目插件</button>}>{plugins.length?<ul>{plugins.map(p=><li key={p.id}>{p.name}</li>)}</ul>:<p>当前任务没有可用的项目插件</p>}</AgentDialog>}
    {!readOnly && confirmFull && <AgentDialog title="使用完全访问权限？" onClose={() => setConfirmFull(false)} footer={<><button className="m10-button" onClick={() => setConfirmFull(false)}>取消</button><button className="m10-button primary" data-testid="agent-confirm-full" onClick={() => { void permissionPref.update({ fullConfirmed: true }); setConfirmFull(false); void setSelection({ tier: 'full' }); }}>继续使用完全访问</button></>}>
      <p className="m13-perm-warn">{snap.selection.driverId === 'antigravity-acp' ? ANTIGRAVITY_FULL_ACCESS_WARNING : FULL_ACCESS_WARNING}</p>
      <div className="m13-note">{FULL_ACCESS_NOTE}</div>
    </AgentDialog>}
    </div>
    {activeProcess ? <NativeProcessPane preference={nativeProcessWidth}>
      <NativeProcess key={activeProcess.itemId} item={activeProcess} onClose={()=>setNativeProcess(current=>current?.itemId===activeProcess.itemId?null:current)} />
    </NativeProcessPane> : showLineage && family && <aside className="agent-task-aux">
      <AgentLineage parentId={parentId} title={family.taskTitle} parentArchived={relations?.parentTaskId ? relations.parentArchived : archived}
        currentId={taskId} value={family} close={()=>{lineage.setLineage(false);}} reload={loadRelations} readOnly={readOnly} />
    </aside>}
  </NativeProcessScope.Provider></section></TaskScope.Provider></RunInTerminal.Provider></ArchivedScope.Provider></RelationsScope.Provider>;
});
