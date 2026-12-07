import React,{useState} from 'react';
import {M14RightPanel,DiffSurface} from './M14RightPanel.jsx';
import {FileWorkspace} from './FileWorkspace.jsx';
import {BrowserWorkspace} from './BrowserWorkspace.jsx';
import {emptyTaskBrowser,openTab,closeTab,currentUrl,tabTitle,projectProfiles} from './browser-prototype-model.mjs';
import './file-workspace.css';
import './browser.css';
import './m14.css';

export function artifactFixture(run,nodeId,version,type,goal){
 const workId=run?.taskId??goal?.id??'draft';
 const basename=(type||'工作成果').replace(/[\\/:*?"<>|]/g,'-')+'.md';
 const path='团队成果/'+workId+'/'+(nodeId??'draft')+'/'+String(version??'draft').split('/').slice(-3).join('-')+'/'+basename;
 return {path,kind:'markdown',text:'# '+(type||'工作成果')+'\n\n> 合成原型 · 仅展示成果与版本关联，非真实项目文件。\n\n- 工作：'+(run?.displayName??goal?.title??workId)+'\n- 成果版本：'+(version??'待确认稿')+'\n- 任务：'+(run?.nodes.find(n=>n.id===nodeId)?.name??'需求准备')+'\n\n## 工作范围\n'+(run?.goal??goal?.title??'本次工作需求')+'\n\n## 交付说明\n依据本次冻结任务合同、对应产物及复核结果；实际内容将在正式应用中打开。'};
}
// Same existing WillYou file/browser surfaces. Independent right workspace is outside the team task area.
export function GroupRightWorkspace({project,task,run,theme,visible,onClose,active,setActive,surfaces,setSurfaces,context,files,request,maximized,onMaximize,headerTarget,onTerminal,terminalOpen}){
 const scope=context?.scope??task?.id??project?.id??'group';
 const [browsers,setBrowsers]=useState({}),[profiles,setProfiles]=useState({});
 const browser=browsers[scope]??emptyTaskBrowser();
 const updateBrowser=fn=>setBrowsers(all=>({...all,[scope]:typeof fn==='function'?fn(all[scope]??emptyTaskBrowser()):fn}));
 const profileStore=profiles[project.id]??projectProfiles(project.name);
 const fileTask={id:'group-view-'+scope,project:project.id,title:task?.title??project.name,cwd:project.path};
 const [lastLink,setLastLink]=useState(null);
 React.useEffect(()=>{if(!context?.url||context.id===lastLink)return;setLastLink(context.id);updateBrowser(s=>openTab(s,context.url));},[context?.id,scope]);
 const add=id=>{setSurfaces(s=>s.includes(id)?s:[...s,id]);setActive(id);if(id==='browser'&&!browser.tabs.length)updateBrowser(s=>openTab(s));};
 const remove=id=>{setSurfaces(s=>{const next=s.filter(x=>x!==id);if(active===id)setActive(next[0]??'files');return next});};
 const webTabs={tabs:browser.tabs.map(t=>({id:t.id,url:currentUrl(t),title:tabTitle(t)})),activeId:browser.active,onSelect:id=>updateBrowser(s=>({...s,active:id})),onClose:id=>updateBrowser(s=>closeTab(s,id))};
 if(!visible||!project)return null;
 return <div className={'pt-native-workspace '+(maximized?'pt-native-max':'')}><M14RightPanel open={surfaces} active={active} onActive={setActive} onAdd={add} onRemove={remove} maximized={maximized} onMaximize={onMaximize} onCollapse={onClose} headerTarget={headerTarget} onTerminal={onTerminal} terminalOpen={terminalOpen} webTabs={webTabs} disabled={{terminal:'团队运行期间由各 Bot 会话管理'}}>{{
 files:workspaceHeader=><>{context?.version&&<div className="pt-native-context"><b>{project.name}</b> · {context.label??task?.title??'工作成果'} <small>成果快照 · 只读 {context.version}</small></div>}<FileWorkspace key={fileTask.id} embedded workspaceHeader={workspaceHeader} task={fileTask} project={project} dark={theme==='dark'} onTheme={()=>{}} onClose={()=>remove('files')} openRequest={request} fixtureFiles={files}/></>,
 browser:<div className="m14-browser-surface"><BrowserWorkspace key={scope} state={browser} onChange={updateBrowser} projectName={project.name} taskTitle={task?.title??'团队工作'} profileStore={profileStore} onProfileStore={fn=>setProfiles(all=>({...all,[project.id]:fn(profileStore)}))} onDeleteProfile={()=>{}} settings={{engine:'bing',identity:'clean',pendingIdentity:null}} onSettings={()=>{}} onOpenFiles={()=>add('files')}/></div>,
 diff:<DiffSurface diff={null} readOnly/>,
 terminal:<div className="pt-muted">请在具体 Bot 执行会话查看终端记录。</div>
 }}</M14RightPanel></div>;
}
