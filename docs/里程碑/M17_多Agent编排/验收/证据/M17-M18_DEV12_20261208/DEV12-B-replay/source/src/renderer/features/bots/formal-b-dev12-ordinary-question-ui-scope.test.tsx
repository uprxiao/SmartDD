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
import {readFileSync,mkdirSync,writeFileSync,realpathSync} from 'node:fs';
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
function openGroup(team:any){h.project={id:team.projectId,name:'合成布局项目',archivedAt:null,dirs:(f.db.prepare('SELECT id,path FROM project_dirs WHERE project_id=?').all(team.projectId) as any[]).map(x=>({...x,isDefault:x.id==='d-'+team.projectId})),databases:[],servers:[]};h.taskRows=[];
 if(navigation.filePanelOpen)navigation.toggleFilePanel();navigation.openBotGroup(team.projectId,team.id);navigation.setBotWorkspace('d-'+team.projectId,null);return render(<QueryClientProvider client={client}><Workspace/></QueryClientProvider>);}
const styleOf=(el:HTMLElement)=>{const s=getComputedStyle(el);return {display:s.display,flexDirection:s.flexDirection,flexGrow:s.flexGrow,minHeight:s.minHeight,overflow:s.overflow,height:s.height};};
const pane=()=>within(screen.getByTestId('bot-group-messages'));


import {randomUUID} from "node:crypto";
it('actual focused Work in alternate registered root stays selected on repeated same-group navigation and ordinary question UI retains that exact chosen root rather than default or execution',async()=>{
 const user=userEvent.setup(),team=f.makeTeam('p-a',[f.makeTemplate()]),p=makePreparation(f,false),plans=new BotPlanService(f.works,f.teams,p.actors,f.now,f.methods),budget=new BotBudgetService(f.works),alt=join(f.root,'p-a-alternate');
 mkdirSync(join(alt,'docs'),{recursive:true});writeFileSync(join(alt,'docs/spec.md'),'alternate private selected Work file');f.db.prepare('INSERT INTO project_dirs(id,project_id,label,path,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('d-p-a-alt','p-a','Alternate actual root',alt,1,2);
 const w=f.works.createDraft({projectId:team.projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:'d-p-a-alt',requirement:{title:'Original focused alternate work',markdown:'Original approved text only',workTypeId:null,acceptanceCriteria:[],attachments:[]}});
 bridge({botWorks:createBotWorkController(f.works,f.launches,trusted,p.prep),botConfig:createBotConfigurationController(f.bots,trusted),botTeams:createBotTeamController(f.teams,trusted),botPlans:createBotPlanController(plans,trusted),botGroup:createBotGroupController(p.groups,trusted)});h.rpc.botControls={admissions:vi.fn(async()=>[]),budget:vi.fn(async(s:any)=>budget.getForUser(s))};
 openGroup(team);const group=await screen.findByTestId('bot-group');await pane().findByRole('heading',{name:'当前 Work 消息'});await waitFor(()=>expect(navigation.currentBotDirectoryId).toBe('d-p-a-alt'));
 const before={project:navigation.currentProjectId,team:navigation.currentBotTeamId,dir:navigation.currentBotDirectoryId,task:navigation.currentBotPanelTaskId};act(()=>navigation.openBotGroup(team.projectId,team.id));expect(screen.getByTestId('bot-group')).toBe(group);expect(navigation.currentBotDirectoryId).toBe('d-p-a-alt');expect(pane().getByRole('heading',{name:'当前 Work 消息'})).toBeTruthy();
 await user.click(pane().getByRole('button',{name:'普通问答'}));const text='只对当前选定目录普通答疑 [原项目资料](docs/spec.md)，不启动工作。';fireEvent.change(pane().getByLabelText('给团队发消息'),{target:{value:text}});await user.click(pane().getByRole('button',{name:'发送给团队'}));await pane().findByRole('heading',{name:'长期群全部消息'});await pane().findByText(/只对当前选定目录普通答疑/);
 const input=h.rpc.botGroup.send.mock.calls[0][0],scope={projectId:team.projectId,teamId:team.id,groupId:team.groupId,requestId:input.requestId};expect(input).toMatchObject({kind:'question',directoryId:'d-p-a-alt',text});const receipt=p.groups.receipt(scope);expect(receipt).toMatchObject({kind:'question',workId:null,state:'blocked',taskId:null,turnId:null});expect(p.groups.questionDirectory(scope)).toEqual({id:'d-p-a-alt',path:realpathSync(alt)});expect(f.works.listWorks({projectId:team.projectId,teamId:team.id}).map(v=>v.id)).toEqual([w.id]);expect(f.count('bot_work_runs')).toBe(0);expect(f.count('tasks')).toBe(0);
 record('DEV12-ordinary-question-UI-alternate-selected-root',{before,afterSameGroup:{sameMountedGroup:screen.getByTestId('bot-group')===group,unchangedSelectedScope:before.dir},input,receipt,exactRoot:p.groups.questionDirectory(scope),activeDraftId:w.id,currentAfterMessage:{dir:navigation.currentBotDirectoryId,workMode:'all messages'},boundary:'actual Workspace, group message UI and production registered SQLite controllers, actual NavigationStore. Native/real App/provider are absent. File service roots separately verified.'});
},15000);
