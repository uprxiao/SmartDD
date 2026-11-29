// @vitest-environment jsdom
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {parse} from 'postcss';
import {EditorView} from '@codemirror/view';
import {ScheduleSidebar,ScheduleWorkspace,scheduleView} from './workspace';
const h=vi.hoisted(()=>({api:{list:vi.fn(),notices:vi.fn(),get:vi.fn(),run:vi.fn(),setEnabled:vi.fn(),save:vi.fn(),bindingPreview:vi.fn(),reconfirm:vi.fn(),cleanupWorkspace:vi.fn(),preview:vi.fn(async()=>[])},picker:vi.fn(),openTask:vi.fn(),panel:{diffTurn:null as string|null,open:vi.fn()}}));
vi.mock('@renderer/lib/ipc',()=>({rpc:{schedule:h.api},events:{on:()=>()=>{}}}));
vi.mock('@renderer/core/navigation',()=>({navigation:{openAgentTask:h.openTask}}));
vi.mock('@renderer/core/agent-tasks-store',()=>({agentTasksStore:{tasks:[]}}));
vi.mock('@renderer/lib/hooks/useAgents',()=>({useAgents:()=>({data:{configs:[{id:'p',name:'Codex',providerId:'provider',kind:'codex',source:'login',models:[],available:true,isDefault:true}],tools:[],providers:[{id:'provider',name:'Fixture Hub',models:[],endpoints:{}}]}})}));
vi.mock('@renderer/lib/hooks/useProjects',()=>({useProjectList:()=>({data:[]}),useProject:()=>({data:undefined})}));
vi.mock('@renderer/features/agent-tasks/agent-model-picker',()=>({AgentModelPicker:(props:unknown)=>{h.picker(props);return null;}}));
vi.mock('@renderer/features/agent-tasks/agent-task-view',()=>({ScheduledReply:({text}:{text:string})=><div>{text}</div>}));
vi.mock('@renderer/features/agent-tasks/workspace-panels-store',()=>({panelsFor:()=>h.panel}));
const config={title:'验收计划',prompt:'原提示词',projectId:null,dirId:null,cwd:null,workspace:'directory' as const,baseRef:null,destination:'new' as const,boundTask:null,profileId:'p',model:'fixture-model',effort:'medium',tier:'ask' as const,delegation:false,notifyCompleted:false};
const promptView=()=>EditorView.findFromDOM(screen.getByRole('textbox',{name:'提示词'}).closest('.cm-editor') as HTMLElement)!;
const setPrompt=(text:string)=>act(()=>{const view=promptView();view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text}});});
const schedule={type:'daily' as const,time:'09:00',zone:'UTC'};
const run={id:'r',planId:'plan',revision:1,trigger:'manual',status:'completed',due:1,claimedAt:1,startedAt:1,finishedAt:2,attempts:1,snapshot:{config,schedule,grace:60},turnId:'turn',taskId:'task',inputId:'input',reason:null,summary:'最终回复'};
const plan={id:'plan',revision:1,config,schedule,grace:60,enabled:true,archived:false,ended:false,nextDue:1234,repair:null,recent:{id:'r',status:'completed',summary:'最终回复',claimedAt:1}};
beforeEach(async()=>{vi.clearAllMocks();h.api.list.mockResolvedValue([plan]);h.api.notices.mockResolvedValue([]);h.api.get.mockResolvedValue({plan,history:[run],workspaces:[]});h.api.run.mockResolvedValue({run,requests:[],items:[],hasMore:false,target:{taskId:'task',turnId:'turn',archived:false},result:{taskId:'task',itemId:'reply',payload:{text:'最终回复'}},changes:[{taskId:'task',turnId:'owned-turn',status:'complete',archived:false,total:1,files:['owned.txt']}]});h.api.setEnabled.mockResolvedValue({...plan,enabled:false});scheduleView.open(null);await scheduleView.refresh();});
afterEach(()=>{cleanup();scheduleView.open(null);});
it('A41 list shows the real provider and recent run summary, and row pause does not navigate',async()=>{render(<ScheduleWorkspace/>);expect(screen.getByText('Codex · Fixture Hub')).toBeTruthy();expect(screen.getByText('最终回复')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'暂停 验收计划'}));await waitFor(()=>expect(h.api.setEnabled).toHaveBeenCalledWith('plan',1,false));expect(scheduleView.planId).toBeNull();});
it('A41 exact result view opens only owned file change turn, not later task history',async()=>{render(<ScheduleWorkspace/>);fireEvent.click(screen.getByText('验收计划'));await screen.findByRole('button',{name:'查看运行记录 ›'});fireEvent.click(screen.getByRole('button',{name:'查看运行记录 ›'}));await screen.findByText('成果文件');expect(screen.getByText('owned.txt')).toBeTruthy();expect(screen.getByText('最终回复')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'查看本轮 1 个文件改动'}));expect(h.panel.diffTurn).toBe('owned-turn');expect(h.panel.open).toHaveBeenCalledWith('diff');expect(h.openTask).toHaveBeenCalledWith('task',false,{turnId:'owned-turn'});});

it('M16 A23 exposes the normal native model catalog before a no-project schedule is created',async()=>{
  render(<ScheduleWorkspace/>);fireEvent.click(await screen.findByRole('button',{name:'新建计划'}));
  await waitFor(()=>expect(h.picker.mock.calls.at(-1)?.[0]).toMatchObject({scope:{kind:'standalone'}}));
});

it('offers all seven confirmed grace periods with the default still one hour',()=>{
  render(<ScheduleWorkspace/>);fireEvent.click(screen.getByRole('button',{name:'新建计划'}));
  const grace=screen.getByLabelText('宽限期') as HTMLSelectElement;
  expect([...grace.options].map(o=>[o.value,o.text])).toEqual([['0','不补跑'],['10','10 分钟'],['60','1 小时'],['180','3 小时'],['300','5 小时'],['480','8 小时'],['720','12 小时']]);
  expect(grace.value).toBe('60');
});

it('offers a distinct Markdown preview without changing the prompt source',async()=>{
  render(<ScheduleWorkspace/>);fireEvent.click(screen.getByRole('button',{name:'新建计划'}));
  expect(screen.getByRole('button',{name:'编辑'}).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('button',{name:'预览'}).getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(screen.getByRole('button',{name:'预览'}));
  expect(screen.getByRole('region',{name:'提示词预览'})).toBeTruthy();
});

it('creates and edits a paused plan with all added grace values and exact Markdown source',async()=>{
  const raw='# 标题\n\n1. **正文**  \n\n$Skill @file\n';
  h.api.save.mockResolvedValue({...plan,enabled:false,config:{...config,prompt:raw},grace:180});
  render(<ScheduleWorkspace/>);fireEvent.click(screen.getByRole('button',{name:'新建计划'}));
  fireEvent.change(screen.getByPlaceholderText('例如：每日研发摘要'),{target:{value:'Markdown 计划'}});setPrompt(raw);
  fireEvent.click(screen.getByRole('button',{name:'预览'}));expect(screen.getByRole('region',{name:'提示词预览'}).querySelector('strong')?.textContent).toBe('正文');
  fireEvent.change(screen.getByLabelText('宽限期'),{target:{value:'180'}});fireEvent.click(screen.getByLabelText('保存后启用'));fireEvent.click(screen.getByRole('button',{name:'创建'}));
  await waitFor(()=>expect(h.api.save).toHaveBeenCalledWith(expect.objectContaining({grace:180,enabled:false,config:expect.objectContaining({prompt:raw})}),false));
  for(const [previous,next] of [[180,300],[300,480]] as const){
    act(()=>scheduleView.edit({...plan,grace:previous,enabled:false,zone:'UTC',boundTask:null,createdAt:0,updatedAt:0,config:{...config,prompt:raw}}));
    expect((screen.getByLabelText('宽限期') as HTMLSelectElement).value).toBe(String(previous));expect(promptView().state.doc.toString()).toBe(raw);
    fireEvent.change(screen.getByLabelText('宽限期'),{target:{value:String(next)}});fireEvent.click(screen.getByRole('button',{name:'保存'}));
    await waitFor(()=>expect(h.api.save).toHaveBeenLastCalledWith(expect.objectContaining({id:'plan',grace:next,enabled:false,config:expect.objectContaining({prompt:raw})}),false));
    await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  }
});

it('keeps AM above PM after selection and writes the correct 24-hour plan time',async()=>{
  render(<ScheduleWorkspace/>);fireEvent.click(screen.getByRole('button',{name:'新建计划'}));
  const input=screen.getByLabelText('时间') as HTMLInputElement;
  expect(input.value).toBe('09:00');
  fireEvent.click(screen.getByRole('button',{name:'选择时间'}));
  const periods=await screen.findByRole('listbox',{name:'上午或下午'});
  const options=()=>within(periods).getAllByRole('option');
  expect(options().map(e=>e.textContent)).toEqual(['AM','PM']);
  fireEvent.click(within(periods).getByRole('option',{name:'PM'}));
  expect(options().map(e=>e.textContent)).toEqual(['AM','PM']);
  expect(options().map(e=>e.getAttribute('aria-selected'))).toEqual(['false','true']);
  expect(input.value).toBe('21:00');
  fireEvent.click(within(screen.getByRole('listbox',{name:'小时'})).getByRole('option',{name:'12'}));
  expect(input.value).toBe('12:00');
  fireEvent.click(within(periods).getByRole('option',{name:'AM'}));
  expect(input.value).toBe('00:00');
  expect(options().map(e=>e.textContent)).toEqual(['AM','PM']);
  fireEvent.click(within(screen.getByRole('listbox',{name:'分钟'})).getByRole('option',{name:'35'}));
  expect(input.value).toBe('00:35');
  await waitFor(()=>expect(h.api.preview).toHaveBeenLastCalledWith(expect.objectContaining({schedule:expect.objectContaining({time:'00:35'})})));
  fireEvent.keyDown(within(periods).getByRole('option',{name:'AM'}),{key:'ArrowDown'});
  expect(input.value).toBe('12:35');
  expect(options().map(e=>e.getAttribute('aria-selected'))).toEqual(['false','true']);
  fireEvent.click(screen.getByRole('button',{name:'完成'}));
  await waitFor(()=>expect(screen.queryByRole('listbox',{name:'上午或下午'})).toBeNull());
  fireEvent.change(input,{target:{value:'23:59'}});
  expect(input.value).toBe('23:59');
  fireEvent.keyDown(input,{key:'ArrowDown',altKey:true});
  const reopened=await screen.findByRole('listbox',{name:'上午或下午'});
  expect(within(reopened).getAllByRole('option').map(e=>e.getAttribute('aria-selected'))).toEqual(['false','true']);
  expect(within(screen.getByRole('listbox',{name:'小时'})).getByRole('option',{name:'11'}).getAttribute('aria-selected')).toBe('true');
  expect(within(screen.getByRole('listbox',{name:'分钟'})).getByRole('option',{name:'59'}).getAttribute('aria-selected')).toBe('true');
});

it('M16 A52 keeps the original long plan title recoverable in the sidebar and independent result navigation',async()=>{
  const title='每个工作日检查项目依赖、记录测试结果并生成超长中文标题用于滚动验收'.repeat(3);
  const longPlan={...plan,config:{...config,title}};
  const longRun={...run,snapshot:{...run.snapshot,config:{...config,title}}};
  h.api.list.mockResolvedValue([longPlan]);h.api.get.mockResolvedValue({plan:longPlan,history:[longRun],workspaces:[]});
  h.api.run.mockResolvedValue({run:longRun,requests:[],items:[],hasMore:false,result:null,changes:[],target:{taskId:'task',turnId:'turn',archived:false}});
  render(<><ScheduleSidebar/><ScheduleWorkspace/></>);
  await waitFor(()=>expect(document.querySelector('.schedule-side-name')?.getAttribute('title')).toBe(title));
  act(()=>scheduleView.open('plan','r'));
  const heading=await screen.findByRole('heading',{name:title});expect(heading.getAttribute('title')).toBe(title);
  expect(document.querySelector('.schedule-back-title')?.getAttribute('title')).toBe(title);
  expect(screen.getByRole('button',{name:'查看完整任务'})).toBeTruthy();
});

function withScheduleStyles(theme:'ylight'|'ydark',run:()=>void|Promise<void>){
  const style=document.createElement('style');
  style.textContent=['src/renderer/m6.css','src/renderer/features/schedules/workspace.css','src/renderer/features/schedules/prompt-editor.css'].map(path=>readFileSync(path,'utf8')).join('\n');
  document.head.append(style);document.documentElement.classList.add(theme);
  return Promise.resolve().then(run).finally(()=>{style.remove();document.documentElement.classList.remove(theme);});
}

it('the home and schedule page titles share both responsive typography breakpoints',()=>{
  const root=parse(readFileSync('src/renderer/m6.css','utf8'));
  for(const [width,size] of [[1000,'22px'],[850,'20px']] as const){
    const sizes:string[]=[];
    root.walkAtRules('media',media=>{if(!media.params.includes(`${width}px`))return;media.walkRules(rule=>{
      if(rule.selectors.includes('.reference-welcome h1')&&rule.selectors.includes('.schedule-content h1'))rule.walkDecls('font-size',declaration=>{sizes.push(declaration.value);});
    });});
    expect(sizes).toContain(size);
  }
});

it.each(['ylight','ydark'] as const)('schedule typography follows the home sidebar and page hierarchy in %s',theme=>withScheduleStyles(theme,()=>{
  render(<><aside className="sidebar reference-sidebar"><div className="reference-sidebar-head"><button className="workspace-picker">WillYou</button></div><nav className="reference-primary"><button className="nav-row">首页导航</button></nav><div className="reference-project-heading">项目</div></aside><div className="reference-welcome"><h1>首页标题</h1></div><ScheduleSidebar/><ScheduleWorkspace/></>);
  const style=(name:string)=>getComputedStyle(screen.getByText(name));
  expect(style('定时任务').fontSize).toBe(style('WillYou').fontSize);
  expect(style('定时任务').fontWeight).toBe(style('WillYou').fontWeight);
  expect(style('定时任务').color).toBe(style('WillYou').color);
  const nav=screen.getByRole('button',{name:'全部计划 1'});
  for(const property of ['fontSize','fontWeight','lineHeight','color'] as const)expect(getComputedStyle(nav)[property]).toBe(style('首页导航')[property]);
  expect(style('即将执行').fontWeight).toBe(style('项目').fontWeight);
  const heading=getComputedStyle(screen.getByRole('heading',{name:'全部计划'}));
  expect(heading.fontSize).toBe(style('首页标题').fontSize);
  expect(heading.fontWeight).toBe(style('首页标题').fontWeight);
  expect(getComputedStyle(screen.getByPlaceholderText('搜索计划')).fontSize).toBe('14px');
  expect(getComputedStyle(screen.getByRole('columnheader',{name:'名称'})).fontWeight).toBe('400');
  expect(getComputedStyle(screen.getByRole('columnheader',{name:'名称'})).fontSize).toBe('14px');
  expect(getComputedStyle(document.querySelector('.schedule-heading .schedule-primary')!).fontSize).toBe('14px');
  expect(getComputedStyle(document.querySelector('.scheduled-sidebar')!).getPropertyValue('--sidebar-foreground')).toBe(getComputedStyle(document.querySelector('.reference-sidebar')!).getPropertyValue('--sidebar-foreground'));
  expect(nav.getAttribute('aria-current')).toBe('page');
  fireEvent.click(screen.getByRole('button',{name:'通知与历史 0'}));
  expect(nav.getAttribute('aria-current')).toBeNull();
  expect(screen.getByRole('button',{name:'通知与历史 0'}).getAttribute('aria-current')).toBe('page');
}));

it.each(['ylight','ydark'] as const)('schedule form and confirmation keep normal-weight controls, shared sizes and dialog actions in %s',theme=>withScheduleStyles(theme,async()=>{
  render(<ScheduleWorkspace/>);fireEvent.click(screen.getByRole('button',{name:'新建计划'}));
  const form=screen.getByRole('dialog',{name:'新建定时任务'});
  expect(getComputedStyle(form.querySelector('header strong')!).fontSize).toBe('18px');
  for(const element of [screen.getByPlaceholderText('例如：每日研发摘要'),document.querySelector<HTMLElement>('.schedule-markdown-source .cm-editor')!,screen.getByLabelText('权限')]){
    expect(getComputedStyle(element).fontSize).toBe('14px');
    expect(getComputedStyle(element).fontWeight).toBe('400');
  }
  expect(getComputedStyle(document.querySelector<HTMLElement>('.schedule-markdown-surface')!).minHeight).toBe('250px');
  const create=screen.getByRole('button',{name:'创建'});
  expect(getComputedStyle(create).fontSize).toBe('14px');
  expect(getComputedStyle(create).color).toBe('var(--on-primary)');
  expect(getComputedStyle(create).fontWeight).toBe('500');
  expect((create as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button',{name:'取消'}));
  fireEvent.click(screen.getByText('验收计划'));
  fireEvent.click(screen.getByRole('button',{name:'删除计划'}));
  const confirm=screen.getByRole('alertdialog',{name:'删除计划'});
  expect(getComputedStyle(confirm.querySelector('h3')!).fontSize).toBe('18px');
  expect(getComputedStyle(confirm.querySelector('p')!).fontSize).toBe('14px');
  expect(getComputedStyle(screen.getByRole('button',{name:'确认'})).fontSize).toBe('14px');
  fireEvent.click(screen.getByRole('button',{name:'取消'}));
  expect(screen.queryByRole('alertdialog')).toBeNull();
}));

it.each(['ylight','ydark'] as const)('schedule form variants and nested permission confirmation use the same control styling in %s',theme=>withScheduleStyles(theme,async()=>{
  render(<ScheduleWorkspace/>);fireEvent.click(screen.getByRole('button',{name:'新建计划'}));
  const consistent=(element:HTMLElement)=>{expect(getComputedStyle(element).fontSize).toBe('14px');expect(getComputedStyle(element).fontWeight).toBe('400');};
  const cadence=screen.getByLabelText('日程');
  for(const [type,label] of [['interval','间隔（分钟）'],['once','日期'],['monthly','月日'],['cron','Cron']] as const){
    fireEvent.change(cadence,{target:{value:type}});consistent(screen.getByLabelText(label));
  }
  fireEvent.change(cadence,{target:{value:'weekly'}});
  const wednesday=screen.getByLabelText('三');expect(getComputedStyle(wednesday).width).toBe('14px');
  fireEvent.click(wednesday);expect((wednesday as HTMLInputElement).checked).toBe(true);
  fireEvent.change(screen.getByPlaceholderText('例如：每日研发摘要'),{target:{value:'样式验收计划'}});
  setPrompt('仅本地测试');
  fireEvent.change(screen.getByLabelText('权限'),{target:{value:'full'}});
  fireEvent.click(screen.getByRole('button',{name:'创建'}));
  const confirmation=await screen.findByRole('alertdialog',{name:'确认执行权限'});
  expect(getComputedStyle(confirmation.querySelector('h3')!).fontSize).toBe('18px');
  expect(getComputedStyle(confirmation.querySelector('p')!).fontSize).toBe('14px');
  const confirm=screen.getByRole('button',{name:'确认'});expect(confirm.className).toBe('schedule-primary');
  fireEvent.click(confirmation.querySelector('footer button')!);
  await waitFor(()=>expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(h.api.save).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog',{name:'新建定时任务'})).toBeTruthy();
}));

it.each(['ylight','ydark'] as const)('binding repair and workspace cleanup reuse the theme-aware confirmation in %s',theme=>withScheduleStyles(theme,async()=>{
  const repairPlan={...plan,enabled:false,repair:'绑定配置已变化',boundTask:'task'};
  h.api.list.mockResolvedValue([repairPlan]);
  h.api.get.mockResolvedValue({plan:repairPlan,history:[],workspaces:[{id:'w',path:'/fixture/worktree',branch:'fixture-branch',status:'ready'}]});
  const before={profileId:'p',compatibility:'old',cwd:'/fixture/worktree',tier:'ask',delegation:false};
  h.api.bindingPreview.mockResolvedValue({before,after:{...before,compatibility:'new'},token:'fixture'});
  await scheduleView.refresh();act(()=>scheduleView.open('plan'));render(<ScheduleWorkspace/>);
  fireEvent.click(screen.getByRole('button',{name:'查看差异并重新确认'}));
  const binding=await screen.findByRole('alertdialog',{name:'重新确认绑定'});
  expect(getComputedStyle(binding.querySelector('h3')!).fontSize).toBe('18px');
  expect(binding.querySelector('.schedule-primary')).toBeTruthy();
  fireEvent.click(binding.querySelector('footer button')!);
  await waitFor(()=>expect(screen.queryByRole('alertdialog')).toBeNull());
  fireEvent.click(screen.getByText('计划工作树'));fireEvent.click(screen.getByRole('button',{name:'清理工作树'}));
  const workspace=await screen.findByRole('alertdialog',{name:'清理工作树'});
  expect(getComputedStyle(workspace.querySelector('p')!).fontSize).toBe('14px');
  expect(workspace.querySelector('.schedule-danger')).toBeTruthy();
  fireEvent.click(workspace.querySelector('footer button')!);
  expect(h.api.reconfirm).not.toHaveBeenCalled();expect(h.api.cleanupWorkspace).not.toHaveBeenCalled();
}));

// Append to src/renderer/features/schedules/workspace.test.tsx; uses existing mocks.
import {agentTasksStore} from '@renderer/core/agent-tasks-store';
it('chooses only ordinary tasks as a new explicit target and retains an already bound historical dedicated target',()=>{
  const old=agentTasksStore.tasks;
  const row=(taskId:string,scheduleOwned:boolean,parentTaskId:string|null=null)=>({taskId,scheduleOwned,parentTaskId,projectId:null,dirId:null,title:taskId,cwd:'/fixture',selection:{profileId:'p',tier:'ask'},status:'completed'}) as typeof agentTasksStore.tasks[number];
  agentTasksStore.tasks=[row('ordinary-target',false),row('dedicated-target',true),row('ordinary-child',false,'ordinary-target'),row('dedicated-child',true,'dedicated-target')];
  try {
    const view=render(<ScheduleWorkspace/>);
    fireEvent.click(screen.getByRole('button',{name:'新建计划'}));
    fireEvent.change(screen.getByLabelText('任务去向'),{target:{value:'existing'}});
    const target=screen.getByLabelText('指定任务') as HTMLSelectElement;
    expect([...target.options].map(o=>o.value)).toEqual(['','ordinary-target']);
    view.unmount();
    act(()=>scheduleView.edit({...plan,zone:'UTC',createdAt:0,updatedAt:0,boundTask:'dedicated-target',config:{...config,destination:'existing',boundTask:'dedicated-target',cwd:'/fixture'}} as Parameters<typeof scheduleView.edit>[0]));
    render(<ScheduleWorkspace/>);
    const legacy=screen.getByLabelText('指定任务') as HTMLSelectElement;
    expect(legacy.value).toBe('dedicated-target');
    expect([...legacy.options].map(o=>o.value)).toContain('dedicated-target');
  }finally{agentTasksStore.tasks=old;}
});
