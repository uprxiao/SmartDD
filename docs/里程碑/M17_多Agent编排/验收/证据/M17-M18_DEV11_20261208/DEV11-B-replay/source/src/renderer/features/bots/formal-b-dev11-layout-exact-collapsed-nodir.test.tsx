// @vitest-environment jsdom
// DEV09 actual Workspace shell and AgentWorkspacePanels with explicit child-surface and geometry fixtures. No native App/browser/PTY.
import {useEffect} from 'react';
import {createPortal} from 'react-dom';
import {cleanup,render,screen,waitFor,within,act} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fixture,cleanupFormal,record} from '@main/core/bots/formal-b-fixture';
const h=vi.hoisted(()=>({project:null as any,rpc:{nativeSurface:{overlay:vi.fn(async()=>null)},browser:{snapshot:vi.fn(async()=>({tabs:[],activeId:null})),overlay:vi.fn(async()=>null)},agentTasks:{}} as any,taskRows:[] as any[]}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(x:string)=>x})}));
vi.mock('@renderer/lib/ipc',()=>({rpc:h.rpc,events:{on:()=>()=>undefined}}));
vi.mock('@renderer/lib/theme',()=>({useTheme:()=>({theme:'ylight',setTheme:()=>{}})}));
vi.mock('@renderer/lib/hooks/useProjects',()=>({useProject:()=>({data:h.project})}));
vi.mock('@renderer/core/agent-tasks-store',()=>({agentTasksStore:{tasks:h.taskRows}}));
vi.mock('@renderer/views/home-view',()=>({HomeView:()=>null}));vi.mock('@renderer/views/project-view',()=>({ProjectView:()=>null}));vi.mock('@renderer/views/settings-view',()=>({SettingsView:()=>null}));vi.mock('@renderer/features/applications/workspace',()=>({ApplicationsWorkspace:()=>null}));vi.mock('@renderer/features/applications/api',()=>({useApplicationEvents:()=>undefined}));vi.mock('@renderer/features/schedules/workspace',()=>({ScheduleSidebar:()=>null,ScheduleWorkspace:()=>null,useScheduleEvents:()=>undefined}));vi.mock('@renderer/lib/layout/left-sidebar',()=>({LeftSidebar:()=>null}));vi.mock('@renderer/features/bots/library',()=>({BotLibrary:()=>null}));vi.mock('@renderer/features/bots/work-group',()=>({BotGroupWorkspace:()=> <div data-testid="group-slot-fixture">Actual layout group content slot fixture only</div>}));vi.mock('@renderer/features/agent-tasks/agent-task-view',()=>({AgentTaskView:()=> <div>Ordinary content slot fixture</div>}));vi.mock('@renderer/features/browser/workspace',()=>({useBrowserShortcuts:()=>undefined,AgentBrowserSurface:()=> <div>Browser surface fixture (no page)</div>}));
// Layout only: these sub-surfaces do not supply the shell controls, which remain production.
vi.mock('@renderer/features/files/workspace-panel',()=>({FileWorkspacePanel:({workspaceHeader}:any)=> <div data-testid="file-panel-fixture">Fixture file pane{workspaceHeader?.target&&createPortal(<div className="fw-tab"><button role="tab" aria-selected="true">文件</button><button aria-label="关闭文件面板" onClick={workspaceHeader.onCloseDirectory}/></div>,workspaceHeader.target)}</div>}));
vi.mock('@renderer/features/files/workspace-store',()=>({fileWorkspaceFor:()=>({subscribe:()=>()=>undefined,active:null})}));
vi.mock('@renderer/features/agent-tasks/agent-terminal',()=>({AgentTerminalDrawer:({taskId,home}:any)=><div data-testid="terminal-route-fixture" data-project={home?.projectId} data-dir={home?.dirId} data-task={taskId}>Synthetic route only, no PTY</div>}));
import {Workspace} from '@renderer/lib/layout/workspace';
import {navigation} from '@renderer/core/navigation';
import {panelsFor} from '@renderer/features/agent-tasks/workspace-panels-store';
let f:ReturnType<typeof fixture>;
const scope=(team:any)=>({kind:'project' as const,projectId:team.projectId});
function openGroup(t:any,dir=true){h.project={id:t.projectId,name:'合成测试项目',archivedAt:null,dirs:(f.db.prepare('SELECT id,path FROM project_dirs WHERE project_id=?').all(t.projectId) as any[]).map(x=>({...x,isDefault:true})),databases:[],servers:[]};navigation.openBotGroup(t.projectId,t.id);navigation.setBotWorkspace(dir?'d-'+t.projectId:null,null);if(navigation.filePanelOpen)navigation.toggleFilePanel();return render(<Workspace/>);}
beforeEach(()=>{vi.resetAllMocks();vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}});vi.spyOn(HTMLElement.prototype,'clientWidth','get').mockReturnValue(980);f=fixture();});
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();cleanupFormal();});
it('B031 actual collapsed group titlebar must include original maximize, terminal drawer and right pane controls together',async()=>{
 const team=f.makeTeam('p-a',[f.makeTemplate()]);openGroup(team);const actions=await screen.findByTestId('bot-titlebar-actions'),buttons=[...actions.querySelectorAll('button')].map(x=>({title:x.title,disabled:x.disabled}));record('B031-collapsed-titlebar-observation',{titles:buttons,actualMarkup:actions.outerHTML,contract:'BOT-27 three controls even closed; actual layout shell production; child surfaces fixtures'});expect(buttons).toHaveLength(3);expect(buttons.some(x=>/最大化|还原/.test(x.title))).toBe(true);
});
it('B035/B036 project-only group without real task or selected directory keeps browser unavailable and terminal disabled, no fake Task/Run',async()=>{
 const user=userEvent.setup(),team=f.makeTeam('p-c',[f.makeTemplate()]);openGroup(team,false);expect((await screen.findByTitle('底部终端抽屉（⌃`）') as HTMLButtonElement).disabled).toBe(true);await user.click(await screen.findByTitle('打开右侧面板'));const header=await screen.findByTestId('agent-workspace-panel-header');expect((within(header).getByTitle('底部终端抽屉（⌃`）') as HTMLButtonElement).disabled).toBe(true);await user.click(within(header).getByTitle('打开面板'));const browser=await screen.findByRole('button',{name:/浏览器.*创建任务后可用/}),terminal=screen.getByRole('button',{name:/终端.*创建任务后可用/});expect((browser as HTMLButtonElement).disabled).toBe(true);expect((terminal as HTMLButtonElement).disabled).toBe(true);expect(f.count('tasks')).toBe(0);expect(f.count('agent_tasks')).toBe(0);expect(f.count('bot_work_runs')).toBe(0);record('B035-B036-no-task-project-scope',{browser:browser.textContent,terminal:terminal.textContent,actualMenu:header.textContent,noTasks:true,noRun:true,boundary:'actual U menu state, no native page or terminal; links still need actual E/source integration'});
});
