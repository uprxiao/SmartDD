// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';import{act,render,fireEvent,screen,cleanup,waitFor}from'@testing-library/react';
import {createPortal} from 'react-dom';
import {serialize} from 'node:v8';
const mock = vi.hoisted(()=>({page:vi.fn(async()=>({items:[],next:null})),turn:vi.fn(),hold:vi.fn(),release:vi.fn(),files:vi.fn(),patch:vi.fn(),
  artifactFiles:vi.fn(),artifactPatch:vi.fn(),artifactBody:vi.fn(),navigation:{filePanelOpen:true,toggleFilePanel:vi.fn(),currentBotTeamId:null as string|null,currentBotWorkId:null as string|null}}));
vi.mock('@renderer/lib/ipc',()=>({events:{on:()=>()=>{}},rpc:{nativeSurface:{overlay:vi.fn(async()=>undefined)},browser:{snapshot:vi.fn(async()=>({tabs:[],activeId:null})),overlay:vi.fn(async()=>null)},agentTasks:{changePage:mock.page,changeTurn:mock.turn,holdDiff:mock.hold,releaseDiff:mock.release,changeFiles:mock.files,changePatch:mock.patch},
  botExecution:{artifactDiffFiles:mock.artifactFiles,artifactDiffPatch:mock.artifactPatch,artifactDiffPatchBody:mock.artifactBody}}}));
vi.mock('@renderer/features/files/workspace-panel',()=>({FileWorkspacePanel:({workspaceHeader}: {
  workspaceHeader: { target: HTMLElement | null; onCloseDirectory(): void };
})=> <div>FILE_SURFACE{workspaceHeader.target&&createPortal(<button aria-label="关闭文件面板" onClick={workspaceHeader.onCloseDirectory}/>,workspaceHeader.target)}</div>}));
vi.mock('@renderer/features/browser/workspace',()=>({AgentBrowserSurface:()=> <div>BROWSER_SURFACE</div>}));
vi.mock('./agent-terminal',()=>({AgentTerminalDrawer:()=> <div>MANUAL_SHELL</div>}));
vi.mock('@renderer/core/navigation',async()=>({navigation:(await import('mobx')).observable(mock.navigation)}));
import {navigation} from '@renderer/core/navigation';
import {runInAction} from 'mobx';
import{AgentWorkspacePanels}from'./workspace-panels';import{panelsFor,homeWorkspace}from'./workspace-panels-store';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('A73: home exposes files/manual terminal only, menu keyboard actions cannot start a browser or a task',async()=>{
 const scope={kind:'project' as const,projectId:'home-panel-test'};homeWorkspace.set(scope.projectId,'dir','/fixture');render(<AgentWorkspacePanels scope={scope} projectId={scope.projectId}/>);await act(async()=>{fireEvent.click(screen.getByTitle('打开面板'));});expect(await screen.findByRole('button',{name:/浏览器.*创建任务后可用/})).toHaveProperty('disabled',true);expect(screen.getByRole('button',{name:/差异.*创建任务后可用/})).toHaveProperty('disabled',true);expect(screen.getByRole('button',{name:/终端/})).toHaveProperty('disabled',false);fireEvent.keyDown(document.body,{key:'b'});expect(panelsFor(scope).active).toBe('files');await act(async()=>{fireEvent.keyDown(document.body,{key:'t'});});expect(await screen.findByText('MANUAL_SHELL')).toBeTruthy();expect(panelsFor(scope).active).toBe('terminal');
});
it('A73: panel tabs can close to zero and reopen by their displayed key without losing another task selection',()=>{
 const a={kind:'task' as const,taskId:'panel-task-a'},b={kind:'task' as const,taskId:'panel-task-b'};panelsFor(b).open('browser');render(<AgentWorkspacePanels scope={a} projectId='p'/>);fireEvent.click(screen.getByRole('button',{name:'关闭文件面板'}));expect(screen.getByText('打开面板')).toBeTruthy();fireEvent.keyDown(document.body,{key:'f',isComposing:true});expect(panelsFor(a).tabs).toHaveLength(0);fireEvent.keyDown(document.body,{key:'f'});expect(screen.getByText('FILE_SURFACE')).toBeTruthy();expect(panelsFor(b).active).toBe('browser');
});

it('A65/A73: a standalone task can open its own diff/browser; switching the sole terminal tab into a drawer leaves a valid active surface',async()=>{
 const scope={kind:'task' as const,taskId:'unscoped-panel-test'};render(<AgentWorkspacePanels scope={scope} projectId={null}/>);fireEvent.click(screen.getByTitle('打开面板'));expect(await screen.findByRole('button',{name:/^差异/})).toHaveProperty('disabled',false);expect(screen.getByRole('button',{name:/^浏览器/})).toHaveProperty('disabled',false);const panels=panelsFor(scope);panels.close('files');panels.open('terminal');panels.terminalDrawer();expect(panels.drawer).toBe(true);expect(panels.tabs).toContain(panels.active);expect(panels.active).not.toBe('terminal');
});

it('G2 opens an exact old turn instead of falling back and can load earlier options',async()=>{
 const scope={kind:'task' as const,taskId:'panel-history-old'};
 const panels=panelsFor(scope);
 const latest={turnId:'latest',recordNumber:2,status:'none',reason:'Recent status',files:[],filesTotal:0};
 const old={turnId:'old',recordNumber:1,status:'none',reason:'快照已清理（空间回收）',files:[],filesTotal:0};
 mock.page.mockResolvedValueOnce({items:[latest],next:12} as never).mockResolvedValueOnce({items:[old],next:null} as never);
 mock.turn.mockResolvedValue(old);
 panels.diffTurn='old';
 panels.open('diff');
 render(<AgentWorkspacePanels scope={scope} projectId="p" readOnly/>);
 const select=await screen.findByRole('combobox',{name:'差异回合'});
 expect(select).toHaveProperty('value','old');
 expect(screen.getByRole('status').textContent).toContain('快照已清理（空间回收）');
 expect(screen.queryByTitle('打开面板')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'加载更早轮次'}));
 await waitFor(()=>expect(mock.page).toHaveBeenCalledWith(scope.taskId,12));
 expect(select).toHaveProperty('value','old');
});

it('B034 opens the original read-only Diff surface with only plain exact artifact IDs, never the ordinary same-name turn',async()=>{
 const scope={kind:'project' as const,projectId:'artifact-panel-project'},panels=panelsFor(scope);
 const owner={projectId:scope.projectId,teamId:'demo-team',workId:'demo-work',workRunId:'demo-run'},ref={artifactId:'artifact',versionId:'sealed-v1',ordinal:1,digest:'a'.repeat(64)};
 runInAction(()=>{navigation.currentBotTeamId=owner.teamId;navigation.currentBotWorkId=owner.workId;});
 mock.artifactFiles.mockImplementation(async input=>{serialize(input);return {total:1,files:[{path:'local.txt',added:1,removed:1,binary:false}],next:1,hasMore:false};});
 mock.artifactPatch.mockImplementation(async input=>{serialize(input);return {path:'local.txt',binary:false,patch:null,bodyHash:'b'.repeat(64)};});
 mock.artifactBody.mockImplementation(async input=>{serialize(input);return {chunk:JSON.stringify({path:'local.txt',binary:false,patch:null,reason:'exact sealed V1 preview'}),next:1,done:true};});
 const priorTurns=mock.page.mock.calls.length;
 panels.showArtifactDiff({scope:owner,ref:ref as never,sourceTaskId:'original-author',baseCommit:'1'.repeat(40),commitSha:'2'.repeat(40),selectionKey:'exact-selection'});
 const view=render(<AgentWorkspacePanels scope={scope} projectId={scope.projectId} botGroup/>);
 expect(await screen.findByText('成果 V1 · 原版本差异（只读）')).toBeTruthy();
 expect(await screen.findByText('exact sealed V1 preview')).toBeTruthy();
 expect(mock.artifactFiles).toHaveBeenCalledWith({scope:owner,ref,offset:0});
 expect(mock.artifactPatch).toHaveBeenCalledWith({scope:owner,ref,path:'local.txt'});
 expect(mock.artifactBody).toHaveBeenCalledWith({scope:owner,ref,path:'local.txt',hash:'b'.repeat(64),offset:0});
 expect(screen.queryByRole('combobox',{name:'差异回合'})).toBeNull();
 expect(screen.queryByRole('button',{name:'取消快照'})).toBeNull();
 expect(mock.page.mock.calls.length).toBe(priorTurns);
 act(()=>runInAction(()=>{navigation.currentBotWorkId='another-work';}));
 expect(screen.queryByTestId('bot-artifact-diff')).toBeNull();
 panels.close('diff',true);
 runInAction(()=>{navigation.currentBotTeamId=null;navigation.currentBotWorkId=null;});
});

it('shows changed lines and their original line numbers in a long file, with the file list out of the way',async()=>{
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const scope={kind:'task' as const,taskId:'long-file-review'};
  const path='src/deep/module/history/Service.java';
  const log={path,added:1,removed:1,binary:false};
  const turn={turnId:'long',recordNumber:1,status:'complete',reason:null,files:[log],filesTotal:1};
  const prefix='// unchanged\n'.repeat(6000);
  mock.page.mockResolvedValueOnce({items:[turn],next:null} as never);
  mock.files.mockResolvedValueOnce({files:[log],total:1,hasMore:false,next:1});
  mock.hold.mockResolvedValue('lease');
  mock.release.mockResolvedValue(undefined);
  mock.patch.mockResolvedValueOnce({path,binary:false,patch:[
    'diff --git a/'+path+' b/'+path, '--- a/'+path, '+++ b/'+path,
    '@@ -6001 +6001 @@', '-int timeout = 15;', '+int timeout = 30;', '',
  ].join('\n'),beforeText:prefix+'int timeout = 15;\n',afterText:prefix+'int timeout = 30;\n'});
  render(<AgentWorkspacePanels scope={scope} projectId="p" readOnly/>);
  const diff=await screen.findByRole('region',{name:'只读差异'});
  const visibleLines=()=>diff.querySelector('diffs-container')?.shadowRoot?.querySelector('pre')?.textContent ?? diff.textContent;
  // The diff renderer is lazy-loaded and lays out a 6000-line file; CI runners (2 workers) need more than the 1 s default.
  await waitFor(()=>expect(visibleLines()).toContain('int timeout = 15;'),{timeout:10_000});
  expect(visibleLines()).toContain('int timeout = 30;');
  expect(visibleLines()).toContain('6001');
  expect(visibleLines()).not.toContain('// unchanged');
  fireEvent.click(screen.getByRole('button',{name:'并排差异'}));
  expect(screen.getByRole('button',{name:'并排差异'}).getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByRole('navigation',{name:'改动文件'})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'显示改动文件'}));
  expect(screen.getByRole('navigation',{name:'改动文件'}).textContent).toContain('Service.java');
},20_000);
