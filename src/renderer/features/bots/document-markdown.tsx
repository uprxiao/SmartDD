import {useMemo,useRef,useState} from 'react';
import {botDocumentLinks,renderBotDocument} from '@shared/bot-document-links';
import {rpc} from '@renderer/lib/ipc';
import {navigation} from '@renderer/core/navigation';
import {fileWorkspaceFor} from '@renderer/features/files/workspace-store';
import {panelsFor} from '@renderer/features/agent-tasks/workspace-panels-store';
import {openBrowserLink} from '@renderer/features/browser/store';
import {Notice} from './common';

type Document=Parameters<typeof rpc.botLinks.resolve>[0]['document'];
async function openDocumentLink(document:Document,href:string,current:()=>boolean){
  if(typeof rpc.botLinks?.resolve!=='function')throw Error('原文档链接路由不可用');
  const target=await rpc.botLinks.resolve({document,href});
  if(!current())return;
  navigation.setBotWorkspace(target.directoryId,target.taskId);
  if(target.kind==='web'){
    await openBrowserLink(target.taskId,target.url);return;
  }
  const store=fileWorkspaceFor(target.scope);
  await store.initialize();
  if(!current())return;
  const root=store.roots.roots.find(r=>r.source===target.source.kind&&r.sourceId===target.source.id&&r.path===target.source.path);
  if(!root)throw Error('原工作目录 lease 已失效；未打开其他同名路径');
  panelsFor(target.scope).open('files');
  if(target.directory){
    store.selectRoot(root);
    const parts=target.relativePath.split(/[\\/]/).filter(Boolean);
    for(let n=1;n<=parts.length&&current();n++){const dir=parts.slice(0,n).join('/');if(!store.currentExpanded.includes(dir))await store.toggleDirectory(dir);}
    return;
  }
  await store.open(root,target.relativePath,true,{line:target.line,column:target.column,endLine:target.endLine});
}
export function DocumentMarkdown({markdown,document,className='wy-bot-document'}:{markdown:string;document:Document;className?:string}){
  const ref=useRef<HTMLDivElement>(null),epoch=useRef(0),[error,setError]=useState('');
  const identity=JSON.stringify(document),last=useRef(identity);
  if(last.current!==identity){last.current=identity;epoch.current++;}
  const html=useMemo(()=>botDocumentLinks(markdown).size?renderBotDocument(markdown):null,[markdown]);
  if(!html)return <pre className={className}>{markdown}</pre>;
  const route=(href:string)=>{
    const id=++epoch.current;setError('');
    const current=()=>epoch.current===id&&ref.current?.isConnected===true&&navigation.currentViewId==='botGroup'&&navigation.currentProjectId===document.scope.projectId&&navigation.currentBotTeamId===document.scope.teamId;
    void openDocumentLink(document,href,current).catch(e=>{if(current())setError(e instanceof Error?e.message:String(e));});
  };
  return <div ref={ref}><div className={className+' wy-bot-markdown'} dangerouslySetInnerHTML={{__html:html}} onClick={e=>{
    const link=e.target instanceof Element?e.target.closest<HTMLAnchorElement>('a[data-bot-link]'):null;
    if(!link||!link.dataset.botLink)return;
    e.preventDefault();route(decodeURIComponent(link.dataset.botLink));
  }}/>{error&&<Notice error>{error}</Notice>}</div>;
}
