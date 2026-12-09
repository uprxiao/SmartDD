// @vitest-environment jsdom
// DEV09 actual Workspace shell and AgentWorkspacePanels with explicit child-surface and geometry fixtures. No native App/browser/PTY.
import {useEffect} from 'react';
import {createPortal} from 'react-dom';
import {cleanup,fireEvent,render,screen,waitFor,within,act} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fixture,cleanupFormal,record} from '@main/core/bots/formal-b-fixture';
const h=vi.hoisted(()=>({project:null as any,rpc:{nativeSurface:{overlay:vi.fn(async()=>null)},browser:{snapshot:vi.fn(async()=>({tabs:[],activeId:null})),overlay:vi.fn(async()=>null)},agentTasks:{}} as any,taskRows:[] as any[]}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(x:string)=>x})}));
vi.mock('@renderer/lib/ipc',()=>({rpc:h.rpc,events:{on:()=>()=>undefined}}));
vi.mock('@renderer/lib/theme',()=>({useTheme:()=>({theme:'ylight',setTheme:()=>{}})}));
vi.mock('@renderer/lib/hooks/useProjects',()=>({useProject:()=>({data:h.project})}));
vi.mock('@renderer/core/agent-tasks-store',()=>({agentTasksStore:{tasks:h.taskRows}}));
vi.mock('@renderer/views/home-view',()=>({HomeView:()=>null}));vi.mock('@renderer/views/project-view',()=>({ProjectView:()=>null}));vi.mock('@renderer/views/settings-view',()=>({SettingsView:()=>null}));vi.mock('@renderer/features/applications/workspace',()=>({ApplicationsWorkspace:()=>null}));vi.mock('@renderer/features/applications/api',()=>({useApplicationEvents:()=>undefined}));vi.mock('@renderer/features/schedules/workspace',()=>({ScheduleSidebar:()=>null,ScheduleWorkspace:()=>null,useScheduleEvents:()=>undefined}));vi.mock('@renderer/lib/layout/left-sidebar',()=>({LeftSidebar:()=>null}));vi.mock('@renderer/features/bots/library',()=>({BotLibrary:()=>null}));vi.mock('@renderer/features/agent-tasks/agent-task-view',()=>({AgentTaskView:()=> <div>Ordinary content slot fixture</div>}));vi.mock('@renderer/features/browser/workspace',()=>({useBrowserShortcuts:()=>undefined,AgentBrowserSurface:()=> <div>Browser surface fixture (no page)</div>}));
// Layout only: these sub-surfaces do not supply the shell controls, which remain production.
vi.mock('@renderer/features/files/workspace-panel',()=>({FileWorkspacePanel:({workspaceHeader}:any)=> <div data-testid="file-panel-fixture">Fixture file pane{workspaceHeader?.target&&createPortal(<div className="fw-tab"><button role="tab" aria-selected="true">文件</button><button aria-label="关闭文件面板" onClick={workspaceHeader.onCloseDirectory}/></div>,workspaceHeader.target)}</div>}));
vi.mock('@renderer/features/files/workspace-store',()=>({fileWorkspaceFor:()=>({subscribe:()=>()=>undefined,active:null})}));
vi.mock('@renderer/features/agent-tasks/agent-terminal',()=>({AgentTerminalDrawer:({taskId,home}:any)=><div data-testid="terminal-route-fixture" data-project={home?.projectId} data-dir={home?.dirId} data-task={taskId}>Synthetic route only, no PTY</div>}));
import {Workspace} from '@renderer/lib/layout/workspace';
import {navigation} from '@renderer/core/navigation';
import {panelsFor,botGroupDrawerFor} from '@renderer/features/agent-tasks/workspace-panels-store';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {makePreparation} from '@main/core/bots/formal-b-dev08-group-fixture';
import {BotPlanService} from '@main/core/bots/plan-service';
import {BotBudgetService} from '@main/core/bots/budget-service';
import {createBotWorkController} from '@main/core/bots/work-controller';
import {createBotConfigurationController} from '@main/core/bots/controller';
import {createBotTeamController} from '@main/core/bots/team-controller';
import {createBotPlanController} from '@main/core/bots/plan-controller';
import {createBotGroupController} from '@main/core/bots/group-controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import {sha} from '@main/core/bots/formal-b-fixture';
let f:ReturnType<typeof fixture>,client:QueryClient,css:HTMLStyleElement;const handlers=new Map<string,Function>(),trusted=(e:any)=>e.sender.id===77;
function bridge(router:Record<string,any>){registerRPCRouter(router,{handle:(name:string,fn:Function)=>handlers.set(name,fn)} as never);for(const [ns,controller] of Object.entries(router)){h.rpc[ns]={};for(const name of Object.keys(controller))h.rpc[ns][name]=vi.fn(async(...args)=>handlers.get(ns+'.'+name)!({sender:{id:77}},...args));}}
beforeEach(()=>{vi.resetAllMocks();localStorage.clear();vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}});vi.spyOn(HTMLElement.prototype,'clientWidth','get').mockReturnValue(980);f=fixture({installMethods:true});client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});handlers.clear();});
afterEach(()=>{cleanup();client?.clear();css?.remove();vi.unstubAllGlobals();vi.restoreAllMocks();cleanupFormal();});
function openGroup(team:any){h.project={id:team.projectId,name:'合成布局项目',archivedAt:null,dirs:(f.db.prepare('SELECT id,path FROM project_dirs WHERE project_id=?').all(team.projectId) as any[]).map(x=>({...x,isDefault:true})),databases:[],servers:[]};h.taskRows=[];
 if(navigation.filePanelOpen)navigation.toggleFilePanel();navigation.openBotGroup(team.projectId,team.id);navigation.setBotWorkspace('d-'+team.projectId,null);return render(<QueryClientProvider client={client}><Workspace/></QueryClientProvider>);}
const styleOf=(el:HTMLElement)=>{const s=getComputedStyle(el);return {display:s.display,flexDirection:s.flexDirection,flexGrow:s.flexGrow,minHeight:s.minHeight,overflow:s.overflow,height:s.height};};
const pane=()=>within(screen.getByTestId('bot-group-messages'));

it('B031 B036 actual BotGroupWorkspace and group message feed coexist with the real shell slot/scoped CSS and drawer route; no mock group content or native action',async()=>{
 const user=userEvent.setup(),team=f.makeTeam('p-a',[f.makeTemplate()]),p=makePreparation(f,false),plans=new BotPlanService(f.works,f.teams,p.actors,f.now,f.methods),budget=new BotBudgetService(f.works);
 bridge({botWorks:createBotWorkController(f.works,f.launches,trusted,p.prep),botConfig:createBotConfigurationController(f.bots,trusted),botTeams:createBotTeamController(f.teams,trusted),botPlans:createBotPlanController(plans,trusted),botGroup:createBotGroupController(p.groups,trusted)});
 h.rpc.botControls={admissions:vi.fn(async()=>[]),budget:vi.fn(async(s:any)=>budget.getForUser(s))};
 const stylesheet=readFileSync(join(process.cwd(),'src/renderer/features/bots/style.css'),'utf8'),baseStylesheet=readFileSync(join(process.cwd(),'src/renderer/m6.css'),'utf8');
 // Vitest jsdom has no actual window geometry; explicitly load frozen stylesheet bytes so CSS selector assignment is exercised instead of guessing layout.
 css=document.createElement('style');css.textContent=baseStylesheet+'\n'+stylesheet;document.head.append(css);
 openGroup(team);const group=await screen.findByTestId('bot-group');const slot=group.closest('.m6-view-slot') as HTMLElement;expect(slot).toBeTruthy();expect(slot.classList.contains('m6-bot-slot')).toBe(true);expect(group.parentElement).toBe(slot);
 const groupStyle=styleOf(group),slotStyle=styleOf(slot);expect(slotStyle.display).toBe('flex');expect(slotStyle.flexDirection).toBe('column');expect(slotStyle.overflow).toBe('hidden');expect(groupStyle.flexGrow).toBe('1');expect(groupStyle.height).toBe('auto');expect(['0','0px']).toContain(groupStyle.minHeight);
 const controls=await screen.findByTestId('bot-titlebar-actions');expect(controls.querySelectorAll('button')).toHaveLength(3);
 const originalText='合成普通 [已确认项] 查问范围，不启动工作。';fireEvent.change(pane().getByLabelText('给团队发消息'),{target:{value:originalText}});await user.click(pane().getByRole('button',{name:'发送给团队'}));await pane().findByText(originalText);await pane().findByText(/普通群问答的真实负责人会话权限尚未核证/);
 const input=h.rpc.botGroup.send.mock.calls[0][0],exact=p.groups.receipt({projectId:team.projectId,teamId:team.id,groupId:team.groupId,requestId:input.requestId});expect(exact).toMatchObject({kind:'question',text:originalText,workId:null,state:'blocked',taskId:null,turnId:null,reply:null});expect(f.count('tasks')).toBe(0);expect(f.count('bot_work_runs')).toBe(0);
 await user.click(await screen.findByTitle('打开右侧面板'));const header=await screen.findByTestId('agent-workspace-panel-header');expect(header.closest('.agent-workspace-titlebar')).toBeTruthy();expect(screen.getAllByTestId('agent-workspace-panel-header')).toHaveLength(1);expect(screen.queryByTestId('bot-titlebar-actions')).toBeNull();
 await user.click(within(header).getByTitle('底部终端抽屉（⌃`）'));const drawer=await screen.findByTestId('terminal-route-fixture');expect(drawer.parentElement).toBe(slot);expect(drawer.previousElementSibling).toBe(group);expect(drawer.getAttribute('data-project')).toBe(team.projectId);expect(drawer.getAttribute('data-dir')).toBe('d-'+team.projectId);expect(drawer.getAttribute('data-task')).toBeNull();
 expect(pane().getByText(originalText)).toBeTruthy();await user.click(within(header).getByTitle('收起右侧面板'));expect(screen.getByTestId('terminal-route-fixture')).toBe(drawer);expect(botGroupDrawerFor(team.projectId).drawer).toBe(true);
 await user.click(await screen.findByTitle('打开右侧面板'));await screen.findByTestId('agent-workspace-panel-header');expect(screen.getByTestId('terminal-route-fixture')).toBe(drawer);expect(pane().getByText(originalText)).toBeTruthy();
 await user.click(pane().getByRole('button',{name:'发起独立工作'}));const goal='独立合成文档摘要\n按当前已确认工作资料。';fireEvent.change(pane().getByLabelText('给团队发消息'),{target:{value:goal}});await user.click(pane().getByRole('button',{name:'发送给团队'}));await pane().findByRole('heading',{name:'当前 Work 消息'});await pane().findByText(/独立合成文档摘要/);expect(pane().queryByText(originalText)).toBeNull();
 const goalInput=h.rpc.botGroup.send.mock.calls[1][0],goalReceipt=p.groups.receipt({projectId:team.projectId,teamId:team.id,groupId:team.groupId,requestId:goalInput.requestId});expect(goalReceipt).toMatchObject({kind:'goal',text:goal,taskId:null,turnId:null,state:'blocked'});expect(goalReceipt?.workId).toBeTruthy();const actualWork=f.works.listWorks({projectId:team.projectId,teamId:team.id});expect(actualWork).toHaveLength(1);expect(actualWork[0].id).toBe(goalReceipt!.workId);expect(actualWork[0].requirement.markdown).toBe(goal);expect(actualWork[0].state).toBe('draft');expect(f.count('bot_work_runs')).toBe(0);expect(f.count('tasks')).toBe(0);
 await user.click(screen.getByRole('button',{name:'全部消息'}));await pane().findByText(originalText);await pane().findByText(/独立合成文档摘要/);expect(screen.getByTestId('terminal-route-fixture')).toBe(drawer);
 record('DEV11-B031-B036-real-shell-group-feed-css',{styles:{botSha:sha(stylesheet),baseSha:sha(baseStylesheet),slot:slotStyle,group:groupStyle,actualChildClasses:[...slot.children].map(x=>x.className)},originalQuestion:exact,goalReceipt,work:{id:actualWork[0].id,state:actualWork[0].state,body:actualWork[0].requirement.markdown},drawer:{project:drawer.getAttribute('data-project'),dir:drawer.getAttribute('data-dir'),task:drawer.getAttribute('data-task'),sameElementThroughout:true},groupMessages:pane().getByRole('heading',{name:'长期群全部消息'}).parentElement?.textContent,actualCalls:h.rpc.botGroup.send.mock.calls,scope:'actual Workspace + actual BotGroupWorkspace and GroupMessages + registered IPC controllers/SQLite. File/natively executing subpanes and jsdom viewport synthetic; CSS selector computed state not real geometry or E/S/native role or PTY. Ordinary question correctly blocked; draft does not create execution.'});
},20000);
