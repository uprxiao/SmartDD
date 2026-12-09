// @vitest-environment jsdom
// Actual stored documents + real BotDocumentLinks and trusted IPC controller, real FileService/native readonly file broker + WorkspaceStore.
// No actual browser page, network, provider, PTY or real App. Browser transport returns explicit fixture-only route receipt.
import {cleanup,render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import * as schema from '@main/db/schema';
import {fixture,cleanupFormal,record,sha,formalRoot} from '@main/core/bots/formal-b-fixture';
import {makePreparation} from '@main/core/bots/formal-b-dev08-group-fixture';
import {BotPlanService} from '@main/core/bots/plan-service';
import {BotContentStore} from '@main/core/bots/content-store';
import {BotArtifactRepository} from '@main/core/bots/artifact-repository';
import {BotAttemptService} from '@main/core/bots/attempt-service';
import {BotDocumentLinks,createBotDocumentController} from '@main/core/bots/document-links';
import {FileService} from '@main/core/files/file-service';
import {FileSourceResolver} from '@main/core/files/sources';
import {FileRootsService} from '@main/core/files/roots';
import {FileRecoveryStore} from '@main/core/files/recovery-store';
import {NativeFileBroker} from '@main/core/files/native-broker';
import {FileWorkspacePersistence} from '@main/core/files/workspace-persistence';
import {createFileController} from '@main/core/files/controller';
import {registerRPCRouter} from '@shared/ipc/rpc';
import type {FileScope} from '@shared/files';
const h=vi.hoisted(()=>({rpc:{files:{} as any,botLinks:{} as any,browser:{create:vi.fn()}},nav:{currentViewId:'botGroup',currentProjectId:'',currentBotTeamId:'',currentBotPanelTaskId:null as string|null,currentBotDirectoryId:null as string|null,filePanelOpen:false,
 setBotWorkspace:vi.fn(),toggleFilePanel:vi.fn()},tasks:[] as any[]}));
vi.mock('electron',()=>({BrowserWindow:{},dialog:{},shell:{},app:{isPackaged:false}}));
vi.mock('@renderer/lib/ipc',()=>({rpc:h.rpc,events:{on:()=>()=>undefined}}));
vi.mock('@renderer/core/navigation',()=>({navigation:h.nav}));
vi.mock('@renderer/core/agent-tasks-store',()=>({agentTasksStore:{get tasks(){return h.tasks;}}}));
import {DocumentMarkdown} from './document-markdown';
import {fileWorkspaceFor,prepareFileWorkspaceClose} from '@renderer/features/files/workspace-store';
import {panelsFor} from '@renderer/features/agent-tasks/workspace-panels-store';
import {browserWorkspaceFor} from '@renderer/features/browser/store';
let f:ReturnType<typeof fixture>,prep:ReturnType<typeof makePreparation>,broker:NativeFileBroker,service:FileService,persistence:FileWorkspacePersistence,links:BotDocumentLinks;
const scopes:FileScope[]=[];
const bin=join(formalRoot,'source/out/native/willyou-files'),binDigest='12d2030bcc96e47dd1eb4f4dd811067c74f74761ac21df69d6b64e560fe94902';
const handlers=new Map<string,Function>();let event:any;
const href='docs/spec.md',url='http://127.0.0.1:17931/private-prototype-fixture',markdown='[普通项目资料]('+href+')\n[本地合成原型]('+url+')';
const scopeOf=(w:any)=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin});
const docOf=(w:any)=>({kind:'requirement' as const,scope:{...scopeOf(w),revisionId:w.requirement.id}});
const counts=()=>({tasks:f.count('agent_tasks'),works:f.count('bot_works'),runs:f.count('bot_work_runs'),native:f.count('capability_runs')});
function navigate(projectId:string,teamId:string){h.nav.currentProjectId=projectId;h.nav.currentBotTeamId=teamId;h.nav.currentBotPanelTaskId=null;h.nav.currentBotDirectoryId=null;h.nav.filePanelOpen=false;}
function mountDocument(w:any){cleanup();navigate(w.projectId,w.teamId);return render(<DocumentMarkdown markdown={w.requirement.markdown} document={docOf(w)}/>);}
function draft(team:any,title:string,taskId?:string){return f.works.createDraft({projectId:team.projectId,teamId:team.id,origin:taskId?{kind:'task',taskId}:{kind:'group',groupId:team.groupId},directoryId:'d-'+team.projectId,clientRequestId:randomUUID(),
 requirement:{title,markdown,workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'普通资料原件'}],attachments:[]}});}
function track(scope:FileScope){if(!scopes.some(s=>JSON.stringify(s)===JSON.stringify(scope)))scopes.push(scope);return fileWorkspaceFor(scope);}
beforeEach(()=>{
 f=fixture();prep=makePreparation(f,false);handlers.clear();h.tasks=[];localStorage.clear();vi.resetAllMocks();
 h.nav.setBotWorkspace.mockImplementation((directoryId,taskId)=>{h.nav.currentBotDirectoryId=directoryId;h.nav.currentBotPanelTaskId=taskId;});
 h.nav.toggleFilePanel.mockImplementation(()=>{h.nav.filePanelOpen=!h.nav.filePanelOpen;});
 h.rpc.browser.create.mockImplementation(async(input)=>({activeId:'fixture-route-only-no-page',tabs:[],taskId:input.taskId}));
 const frame={processId:123,routingId:456},sender=Object.assign(new EventEmitter(),{id:77,isDestroyed:()=>false,mainFrame:frame,send:()=>undefined});
 event={sender,senderFrame:frame};const trusted=(e:any)=>e.sender===sender;
 expect(realpathSync(bin)).toContain('/DEV10-B-replay/source/out/native/');expect(sha(readFileSync(bin))).toBe(binDigest);
 const sql=drizzle(f.db,{schema});f.db.prepare('UPDATE project_dirs SET label=id').run();const resolver=new FileSourceResolver(sql);
 broker=new NativeFileBroker(bin);const roots=new FileRootsService(resolver,broker);mkdirSync(join(f.root,'private-file-user-data'));service=new FileService(roots,broker,new FileRecoveryStore(broker,join(f.root,'private-file-user-data'),resolver));persistence=new FileWorkspacePersistence(sql);
 const plans=new BotPlanService(f.works,f.teams,prep.actors,f.now,f.methods),content=new BotContentStore(f.db,join(f.root,'work-content')),artifacts=new BotArtifactRepository(f.db,content,plans),attempts=new BotAttemptService(f.works,prep.actors,plans,content,artifacts);
 links=new BotDocumentLinks({works:f.works,groups:prep.groups,plans,attempts,artifacts,roots:resolver});
 const router={files:createFileController(service,trusted,persistence),botLinks:createBotDocumentController(links,trusted)};
 registerRPCRouter(router,{handle:(name:string,handler:Function)=>handlers.set(name,handler)} as never);
 for(const [namespace,controller] of Object.entries(router))for(const method of Object.keys(controller))(h.rpc as any)[namespace][method]=vi.fn(async(...args)=>handlers.get(namespace+'.'+method)!(event,...args));
});
afterEach(async()=>{
 cleanup();
 for(const scope of scopes.splice(0)){const store=fileWorkspaceFor(scope);try{await store.flushPersistence();const close=await prepareFileWorkspaceClose(scope,'discard');await close.commit();}catch{store.dispose();}}
 service?.closeOwner('77:123:456');await service?.watcher.dispose();broker?.dispose();
 await prep?.runs.closeAll();cleanupFormal();
});
it('B033 click exact confirmed project P1/P2 and original task snapshot link through actual host, FileService and native broker; close/reopen same file, no phantom run',async()=>{
 const user=userEvent.setup(),t1=f.makeTeam('p-a',[f.makeTemplate()]),t2=f.makeTeam('p-b',[f.makeTemplate()]);
 const p1=draft(t1,'P1 original confirmed'),p2=draft(t2,'P2 original confirmed');const confirmed=f.works.confirmRequirement({...scopeOf(p1),revisionId:p1.requirement.id,contentDigest:p1.requirement.digest});
 const privateTaskRoot=join(f.root,'ordinary-task-launch-snapshot');mkdirSync(join(privateTaskRoot,'docs'),{recursive:true});writeFileSync(join(privateTaskRoot,href),'distinct ordinary task snapshot version');
 const taskId=prep.store.createTask({projectId:'p-a',dirId:'d-p-a',cwd:privateTaskRoot,title:'Original ordinary task',selection:{driverId:'codex-app-server',profileId:'fixture-profile',tier:'ask'}});
 const taskOrigin=draft(t1,'Exact origin ordinary task',taskId),before=counts(),observed=[];
 for(const [work,scope,expectedRoot] of [[confirmed,{kind:'project',projectId:'p-a'},join(f.root,'p-a')],[p2,{kind:'project',projectId:'p-b'},join(f.root,'p-b')],[taskOrigin,{kind:'task',taskId},privateTaskRoot]] as [any,FileScope,string][]){
  const store=track(scope),expected=readFileSync(join(expectedRoot,href),'utf8');
  mountDocument(work);await user.click(screen.getByRole('link',{name:'普通项目资料'}));await waitFor(()=>expect(store.active?.buffer?.loadState).toBe('ready'));
  expect(store.active?.buffer?.raw).toBe(expected);expect(store.active?.buffer?.file.revision.hash).toBe(sha(expected));
  const target=await h.rpc.botLinks.resolve({document:docOf(work),href});expect(target.relativePath).toBe(href);expect(target.source.path).toBe(expectedRoot);
  const root=store.roots.roots.find(r=>r.lease===store.active?.buffer?.file.rootLease)??store.roots.roots.find(r=>r.sourceId===target.source.id);
  expect(root?.canonicalPath).toBe(realpathSync(expectedRoot));expect(panelsFor(scope).tabs).toContain('files');
  const route=store.active!.route,file=store.active!.buffer!.file;const first=store.active!.id;
  expect(await store.close(first)).toBe('closed');expect(store.tabs).toHaveLength(0);
  await user.click(screen.getByRole('link',{name:'普通项目资料'}));await waitFor(()=>expect(store.active?.buffer?.loadState).toBe('ready'));expect(store.active!.buffer!.raw).toBe(expected);expect(store.active!.route).toMatchObject({sourceId:target.source.id,relativePath:href});
  await store.flushPersistence();expect(persistence.snapshot(scope).state?.routes.some(v=>v.sourceId===target.source.id&&v.relativePath===href)).toBe(true);
  observed.push({scope,target,root,first:{route,file,hash:sha(expected)},reopen:{id:store.active!.id,exactFile:store.active!.buffer!.file.ref},counts:counts()});
 }
 expect(new Set(observed.map(v=>v.first.hash)).size).toBe(3);expect(counts()).toEqual(before);
 record('B033-exact-host-link-ui-files-dev10',{observed,before,after:counts(),broker:binDigest,actualRegisteredLinkCalls:h.rpc.botLinks.resolve.mock.calls,boundary:'direct production DocumentMarkdown component with persisted Work/links/real RPC, real FileService/native broker/private files, not packaged App. Task source is distinct actual registered cwd snapshot, not child worktree creation'});
},15000);
it('B035 actual no project browser owner shows explicit notice, actual original task link routes only that exact URL and invalid current owner refuses without network',async()=>{
 const user=userEvent.setup(),team=f.makeTeam('p-a',[f.makeTemplate()]),noTask=draft(team,'No owner draft'),taskId=prep.store.createTask({projectId:'p-a',dirId:'d-p-a',cwd:join(f.root,'p-a'),title:'Original ordinary owner',selection:{driverId:'codex-app-server',profileId:'fixture-profile',tier:'ask'}}),taskWork=draft(team,'Actual task-bound draft',taskId),before=counts();
 mountDocument(noTask);await user.click(screen.getByRole('link',{name:'本地合成原型'}));const denied=await screen.findByText(/没有可核的项目浏览器 owner/);expect(h.rpc.browser.create).not.toHaveBeenCalled();expect(counts()).toEqual(before);
 mountDocument(taskWork);await user.click(screen.getByRole('link',{name:'本地合成原型'}));await waitFor(()=>expect(h.rpc.browser.create).toHaveBeenCalledWith({taskId,address:url}));expect(h.rpc.browser.create).toHaveBeenCalledTimes(1);
 await waitFor(()=>expect(panelsFor({kind:'task',taskId}).tabs).toContain('browser'));expect(h.nav.currentBotPanelTaskId).toBe(taskId);
 const target=await h.rpc.botLinks.resolve({document:docOf(taskWork),href:url});expect(target).toMatchObject({kind:'web',taskId,url,projectId:'p-a'});expect(browserWorkspaceFor(taskId).snapshot().state?.activeId).toBe('fixture-route-only-no-page');
 // A benign private archived owner is no longer available; do not reuse an old browser tab or fabricate an owner.
 f.db.prepare('UPDATE tasks SET archived_at=? WHERE id=?').run(f.now(),taskId);mountDocument(taskWork);await user.click(screen.getByRole('link',{name:'本地合成原型'}));const stale=await screen.findByText(/所属任务已失效/);expect(h.rpc.browser.create).toHaveBeenCalledTimes(1);expect(counts()).toEqual(before);
 record('B035-exact-browser-route-no-owner-stale-dev10',{before,after:counts(),denied:denied.textContent,target,url,actualTaskId:taskId,routeCalls:h.rpc.browser.create.mock.calls,stale:stale.textContent,boundary:'actual host document/owner verification and actual BrowserWorkspaceStore routing, renderer browser transport fixture only; no page/network/native browser service URL/title/DOM or privilege claims'});
});
it('B033 group original immutable message link routes same actual project bytes and historical requirement link refuses instead of same-name current file',async()=>{
 const user=userEvent.setup(),team=f.makeTeam('p-b',[f.makeTemplate()]),w=draft(team,'Versioned document'),message=prep.groups.send({projectId:team.projectId,teamId:team.id,groupId:team.groupId,requestId:randomUUID(),kind:'goal',text:markdown,directoryId:'d-p-b',attachments:[]}),before=counts(),store=track({kind:'project',projectId:team.projectId});
 navigate(team.projectId,team.id);render(<DocumentMarkdown markdown={message.text} document={{kind:'group',scope:{projectId:team.projectId,teamId:team.id,groupId:team.groupId,requestId:message.requestId},role:'user'}}/>);
 await user.click(screen.getByRole('link',{name:'普通项目资料'}));await waitFor(()=>expect(store.active?.buffer?.loadState).toBe('ready'));const hash=store.active!.buffer!.file.revision.hash;expect(hash).toBe(sha(readFileSync(join(f.root,'p-b',href))));
 await store.close(store.active!.id);expect(store.tabs).toHaveLength(0);await user.click(screen.getByRole('link',{name:'普通项目资料'}));await waitFor(()=>expect(store.active?.buffer?.loadState).toBe('ready'));expect(store.active!.buffer!.file.revision.hash).toBe(hash);await store.close(store.active!.id);
 const next=f.works.reviseRequirement({...scopeOf(w),expectedRevisionId:w.requirement.id,requirement:{title:w.requirement.title,markdown:markdown+'\n普通新说明',workTypeId:null,acceptanceCriteria:w.requirement.acceptanceCriteria,attachments:[]}});
 mountDocument(w);await user.click(screen.getByRole('link',{name:'普通项目资料'}));const denial=await screen.findByText(/历史原件为只读/);expect(store.tabs).toHaveLength(0);
 mountDocument(next);await user.click(screen.getByRole('link',{name:'普通项目资料'}));await waitFor(()=>expect(store.active?.buffer?.loadState).toBe('ready'));
 expect(store.active!.buffer!.file.revision.hash).toBe(hash);expect(counts()).toEqual(before);
 record('B033-group-message-and-history-dev10',{message:message.requestId,old:w.requirement.id,current:next.requirement.id,hash,denial:denial.textContent,before,after:counts(),rpcCalls:h.rpc.botLinks.resolve.mock.calls,boundary:'actual stored group receipt and Work revision, actual file click reopen, historical linked live file intentionally not claimed as snapshot'});
},12000);
