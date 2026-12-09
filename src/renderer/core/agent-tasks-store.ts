// M14 新任务列表（侧栏与首页）。
import { makeAutoObservable, reaction, runInAction } from 'mobx';
import { agentTaskEvent } from '@shared/events';
import { events, rpc } from '@renderer/lib/ipc';
import { navigation } from '@renderer/core/navigation';

export type AgentTaskSummary = Awaited<ReturnType<typeof rpc.agentTasks.list>>[number];
const NOTIFY = 'willyou-m14-request-notify';
export const requestNotifyEnabled = () => { try { return localStorage.getItem(NOTIFY) !== 'false'; } catch { return true; } };
export const setRequestNotify = (on: boolean) => { try { localStorage.setItem(NOTIFY, String(on)); } catch { /* 无痕 */ } void rpc.schedule.setNotifyEnabled(on).catch(()=>{}); };

const READ_COMPLETIONS = 'willyou-sidebar-read-completions-v1';
function readCompletionState(): Map<string, string> | null {
  try {
    const value=JSON.parse(localStorage.getItem(READ_COMPLETIONS) ?? 'null');
    if (!Array.isArray(value)) return null;
    return new Map(value.filter((entry: unknown) => Array.isArray(entry) && entry.length === 2
      && entry.every(key => typeof key === 'string' && key.length > 0)));
  } catch { return null; }
}

export class AgentTasksStore {
  tasks: AgentTaskSummary[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribe: (() => void) | null = null;
  private refreshSequence = 0;
  private recentCompletions = new Map<string,{turnId:string;viewed:boolean}>();
  private disposeViewTracking:(()=>void)|null=null;
  private readCompletions: Map<string,string>;
  private initialized: boolean;

  constructor() {
    const saved=readCompletionState();
    this.readCompletions=saved ?? new Map();
    this.initialized=saved !== null;
    makeAutoObservable<AgentTasksStore, 'timer' | 'unsubscribe' | 'refreshSequence' | 'recentCompletions' | 'disposeViewTracking'>(this, { timer: false, unsubscribe: false, refreshSequence:false, recentCompletions:false, disposeViewTracking:false });
  }

  isUnread(task:AgentTaskSummary): boolean {
    return this.initialized && task.status==='completed' && !!task.completionTurnId
      && this.readCompletions.get(task.taskId)!==task.completionTurnId;
  }
  private persistReadCompletions() {
    try { localStorage.setItem(READ_COMPLETIONS,JSON.stringify([...this.readCompletions])); } catch { /* unavailable local storage */ }
  }
  markTaskViewed(taskId:string) {
    const task=this.tasks.find(row=>row.taskId===taskId);
    if (!task || !this.isUnread(task)) return;
    this.readCompletions.set(taskId,task.completionTurnId!);
    this.persistReadCompletions();
  }
  private activeTaskId() { return navigation.currentViewId==='agentTask' ? navigation.currentAgentTaskId : null; }
  private viewing(taskId:string) { return this.activeTaskId()===taskId && document.visibilityState==='visible' && document.hasFocus(); }
  private readActiveIfVisible() {
    const id=this.activeTaskId();
    if(id && this.viewing(id)) this.markTaskViewed(id);
  }
  private forgetTask(taskId:string) {
    if(this.readCompletions.delete(taskId)) this.persistReadCompletions();
    this.recentCompletions.delete(taskId);
  }

  start() {
    if (this.unsubscribe) return;
    void rpc.schedule.setNotifyEnabled(requestNotifyEnabled()).catch(()=>{});
    this.unsubscribe = events.on(agentTaskEvent, e => {
      if (e.type === 'task.removed') {
        this.forgetTask(e.taskId);
        if(navigation.currentViewId === 'agentTask' && navigation.currentAgentTaskId === e.taskId)
          navigation.newTask(this.tasks.find(task => task.taskId === e.taskId)?.projectId ?? undefined);
      }
      const terminal=e.payload as {turnId?:string;status?:string}|undefined;
      if(e.type==='turn.ended' && terminal?.status==='completed' && terminal.turnId)
        this.recentCompletions.set(e.taskId,{turnId:terminal.turnId,viewed:this.viewing(e.taskId)});
      // A cumulative assistant checkpoint changes a message, not the task
      // list's title/status. Lifecycle and terminal events still refresh it.
      if (!(e.payload as { streamCheckpoint?: boolean } | null)?.streamCheckpoint) this.scheduleRefresh();
      // 窗口在后台时用系统通知提醒待处理请求（需求 R01，设置可关）；页面内不做通知卡片。
      if (e.type === 'request.opened' && !e.scheduled && requestNotifyEnabled() && typeof Notification !== 'undefined' && !document.hasFocus()) {
        const title = this.tasks.find(t => t.taskId === e.taskId)?.title ?? '任务';
        const n = new Notification('WillYou · 等待你处理', { body: title });
        n.onclick = () => { window.focus(); navigation.openAgentTask(e.taskId); };
      }
    });
    // A navigation action is explicit viewing. A completion on the already-selected task
    // is read only while the window is visible and focused; refocusing also acknowledges it.
    const disposeReaction=reaction(()=>this.activeTaskId(), id=>{if(id) this.markTaskViewed(id);});
    const onFocus=()=>this.readActiveIfVisible();
    window.addEventListener('focus',onFocus);
    document.addEventListener('visibilitychange',onFocus);
    this.disposeViewTracking=()=>{
      disposeReaction();
      window.removeEventListener('focus',onFocus);
      document.removeEventListener('visibilitychange',onFocus);
    };
    void this.refresh();
  }
  stop() {
    this.unsubscribe?.(); this.unsubscribe=null;
    this.disposeViewTracking?.(); this.disposeViewTracking=null;
    if(this.timer) clearTimeout(this.timer);
    this.timer=null;
    this.refreshSequence++;
    this.recentCompletions.clear();
  }
  private scheduleRefresh() { if (this.timer) return; this.timer = setTimeout(() => { this.timer = null; void this.refresh(); }, 150); }

  async refresh() {
    const sequence=++this.refreshSequence;
    try {
      const list=await rpc.agentTasks.list();
      if(sequence!==this.refreshSequence) return;
      runInAction(()=>{
        let changed=!this.initialized;
        // On migration, previous completed conversations have no trustworthy unread history.
        // Treat that initial baseline as read, then use exact terminal turn identities.
        for(const task of list) {
          if(task.status!=='completed'||!task.completionTurnId) continue;
          const observed=this.recentCompletions.get(task.taskId);
          const observedThisTurn=observed?.turnId===task.completionTurnId;
          const seen=observedThisTurn && observed.viewed;
          if((!this.initialized && !observedThisTurn) || seen || this.viewing(task.taskId)) {
            if(this.readCompletions.get(task.taskId)!==task.completionTurnId) {
              this.readCompletions.set(task.taskId,task.completionTurnId);
              changed=true;
            }
          }
          if(observedThisTurn) this.recentCompletions.delete(task.taskId);
        }
        this.initialized=true;
        this.tasks=list;
        if(changed) this.persistReadCompletions();
      });
    } catch { /* 主进程未就绪时保留旧列表 */ }
  }
  get ordinary(){return this.tasks.filter(task=>!task.scheduleOwned&&!task.managedHidden);}
  of(projectId: string|null) {
    const rows = this.ordinary.filter(t => t.projectId === projectId).sort((a, b) => (b.pinnedAt ?? '').localeCompare(a.pinnedAt ?? ''));
    const ids = new Set(rows.map(t => t.taskId));
    return rows.filter(t => !t.parentTaskId || !ids.has(t.parentTaskId)).flatMap(t => [t, ...rows.filter(c => c.parentTaskId === t.taskId)]);
  }
}

export const agentTasksStore = new AgentTasksStore();
