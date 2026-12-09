// @vitest-environment jsdom
// Actual stored documents + real BotDocumentLinks and trusted IPC controller, real FileService/native readonly file broker + WorkspaceStore.
// No actual browser page, network, provider, PTY or real App. Browser transport returns explicit fixture-only route receipt.
import {cleanup,render,screen,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,realpathSync,lstatSync,renameSync,existsSync} from 'node:fs';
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
import {BotNativeQualification} from '@main/core/bots/native-qualification';
import {BotGroupConversationService} from '@main/core/bots/group-conversation';
import {BotGroupService} from '@main/core/bots/group-service';
import {BotBudgetService} from '@main/core/bots/budget-service';
let conversations:BotGroupConversationService,native:BotNativeQualification,configCalls:number,taskKicks:ReturnType<typeof vi.spyOn>;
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
 expect(realpathSync(bin)).toContain('/DEV12-B-replay/source/out/native/');expect(sha(readFileSync(bin))).toBe(binDigest);
 const sql=drizzle(f.db,{schema});f.db.prepare('UPDATE project_dirs SET label=id').run();const resolver=new FileSourceResolver(sql);
 broker=new NativeFileBroker(bin);const roots=new FileRootsService(resolver,broker);mkdirSync(join(f.root,'private-file-user-data'));service=new FileService(roots,broker,new FileRecoveryStore(broker,join(f.root,'private-file-user-data'),resolver));persistence=new FileWorkspacePersistence(sql);
 const plans=new BotPlanService(f.works,f.teams,prep.actors,f.now,f.methods),content=new BotContentStore(f.db,join(f.root,'work-content')),artifacts=new BotArtifactRepository(f.db,content,plans),attempts=new BotAttemptService(f.works,prep.actors,plans,content,artifacts);
 configCalls=0;const notInvoked=()=>{configCalls++;throw Error('without installed native supplier there is no external model/profile discovery');};
 native=new BotNativeQualification({agents:{configs:notInvoked,providers:notInvoked,tools:notInvoked},registry:{list:notInvoked},methods:f.methods,plans,budget:new BotBudgetService(f.works)} as never);
 conversations=new BotGroupConversationService({store:prep.store,runs:prep.runs,tasks:prep.tasks,teams:f.teams,works:f.works,root:join(f.root,'group-private-conversations'),ownerEpoch:'isolated-host-no-native'},native.group,f.now);
 taskKicks=vi.spyOn(prep.tasks,'kick');prep.groups=new BotGroupService(f.works,f.teams,prep.store,prep.prep,f.now,conversations);
 links=new BotDocumentLinks({works:f.works,groups:prep.groups,plans,attempts,artifacts,roots:resolver});
 const router={files:createFileController(service,trusted,persistence),botLinks:createBotDocumentController(links,trusted)};
 registerRPCRouter(router,{handle:(name:string,handler:Function)=>handlers.set(name,handler)} as never);
 for(const [namespace,controller] of Object.entries(router))for(const method of Object.keys(controller))(h.rpc as any)[namespace][method]=vi.fn(async(...args)=>handlers.get(namespace+'.'+method)!(event,...args));
});
afterEach(async()=>{
 cleanup();
 for(const scope of scopes.splice(0)){const store=fileWorkspaceFor(scope);try{await store.flushPersistence();const close=await prepareFileWorkspaceClose(scope,'discard');await close.commit();}catch{store.dispose();}}
 service?.closeOwner('77:123:456');await service?.watcher.dispose();broker?.dispose();
 conversations?.close();await prep?.runs.closeAll();vi.restoreAllMocks();cleanupFormal();
});
const qs=(team:any,requestId=randomUUID())=>({projectId:team.projectId,teamId:team.id,groupId:team.groupId,requestId});
const doc=(q:any)=>({kind:'group' as const,scope:q,role:'user' as const});
function mountQuestion(q:any,text:string){cleanup();navigate(q.projectId,q.teamId);return render(<DocumentMarkdown markdown={text} document={doc(q)}/>);}
const realCounts=()=>({...counts(),conversation:f.count('bot_group_conversations'),questionAdmissions:f.count('bot_group_question_admissions'),actualTurns:f.count('agent_turns')});

it('ordinary group blocked by real missing native qualification yet exact P1/P2 question project root links reopen real same-name files via FileService without creating model, conversation, task, Work, or Run',async()=>{
 const user=userEvent.setup(),t1=f.makeTeam('p-a',[f.makeTemplate()]),t2=f.makeTeam('p-b',[f.makeTemplate()]),before=realCounts(),seen=[];
 expect(native.group.available()).toBe(false);
 for(const t of [t1,t2]){
  const q=qs(t),scope={kind:'project' as const,projectId:t.projectId},root=join(f.root,t.projectId),store=track(scope),expected=readFileSync(join(root,href),'utf8'),text='普通问答，核对这个项目的原资料，不授权执行。\n'+markdown;
  const originalInput={...q,kind:'question' as const,text,directoryId:'d-'+t.projectId},receipt=prep.groups.send(originalInput),repeat=prep.groups.send(originalInput);expect(repeat).toEqual(receipt);
  expect(receipt).toMatchObject({kind:'question',text,workId:null,state:'blocked',taskId:null,turnId:null,reply:null});expect(receipt.detail).toContain('真实负责人会话权限尚未核证');expect(receipt.detail).toContain('未建立正式 Work 或调用模型');
  expect(prep.groups.questionDirectory(q)).toEqual({id:'d-'+t.projectId,path:realpathSync(root)});
  const saved=f.db.prepare('SELECT * FROM bot_group_message_roots WHERE message_id=?').get(receipt.id) as any,st=lstatSync(root,{bigint:true});expect(saved).toMatchObject({directory_id:'d-'+t.projectId,absolute_path:realpathSync(root),device:String(st.dev),inode:String(st.ino)});
  mountQuestion(q,receipt.text);await user.click(screen.getByRole('link',{name:'普通项目资料'}));await waitFor(()=>expect(store.active?.buffer?.loadState).toBe('ready'));
  const target=await h.rpc.botLinks.resolve({document:doc(q),href});expect(target).toMatchObject({kind:'file',projectId:t.projectId,directoryId:'d-'+t.projectId,taskId:null,relativePath:href,scope});expect(target.source.path).toBe(root);expect(store.active?.buffer?.raw).toBe(expected);expect(store.active?.buffer?.file.revision.hash).toBe(sha(expected));
  const lease=store.roots.roots.find(r=>r.lease===store.active?.buffer?.file.rootLease)??store.roots.roots.find(r=>r.sourceId===target.source.id);expect(lease?.canonicalPath).toBe(realpathSync(root));expect(panelsFor(scope).tabs).toContain('files');
  const first=store.active!.id;expect(await store.close(first)).toBe('closed');await user.click(screen.getByRole('link',{name:'普通项目资料'}));await waitFor(()=>expect(store.active?.buffer?.loadState).toBe('ready'));expect(store.active?.buffer?.file.revision.hash).toBe(sha(expected));expect(await store.close(store.active!.id)).toBe('closed');
  // A question's browser URL has no legal project browser owner. No process/page or network call.
  await expect(links.resolve({document:doc(q),href:url})).rejects.toThrow('没有可核的项目浏览器 owner');expect(h.rpc.browser.create).not.toHaveBeenCalled();
  seen.push({q,receipt,saved,actualFileHash:sha(expected),file:target,lease,counts:realCounts()});
 }
 expect(new Set(seen.map(x=>x.actualFileHash)).size).toBe(2);expect(realCounts()).toEqual(before);expect(configCalls).toBe(0);expect(taskKicks).not.toHaveBeenCalled();expect(existsSync(join(f.root,'group-private-conversations'))).toBe(false);
 record('DEV12-ordinary-group-question-exact-project-file-roots',{seen,before,after:realCounts(),actualRootRecords:f.count('bot_group_message_roots'),noNativeSupplier:native.group.available()===false,profileTransportCalls:configCalls,taskKickCalls:taskKicks.mock.calls.length,brokerSha:binDigest,boundary:'actual BotNativeQualification.group with no installed qualified supplier, actual BotGroupConversationService+GroupService SQLite, actual scoped DocumentMarkdown -> registered controller/FileService/native disk file helper. Browser deliberately not opened. No account/provider/native model, no packaged App/CDP.'});
},15000);

it('ordinary question root is an exact originally recorded physical identity; missing root cannot borrow another project, wrong project is rejected, and safe local replacement requires original path identity',async()=>{
 const t=f.makeTeam('p-a',[f.makeTemplate()]),before=realCounts(),text='只核普通项目资料。\n'+markdown,root=join(f.root,'p-a'),backup=join(f.root,'p-a-original-test-only'),without=qs(t),wrong=qs(t),exact=qs(t);
 const missing=prep.groups.send({...without,kind:'question',text});expect(missing.state).toBe('blocked');expect(prep.groups.questionDirectory(without)).toBeNull();await expect(links.resolve({document:doc(without),href})).rejects.toThrow('未登记可证的工作目录');
 expect(()=>prep.groups.send({...wrong,kind:'question',text,directoryId:'d-p-b'})).toThrow();expect(prep.groups.receipt(wrong)).toBeNull();
 const message=prep.groups.send({...exact,kind:'question',text,directoryId:'d-p-a'});expect(message.state).toBe('blocked');const good=await links.resolve({document:doc(exact),href});expect(good.source.path).toBe(root);
 const stored=prep.groups.questionDirectory(exact);const oldStat=lstatSync(root,{bigint:true});renameSync(root,backup);let mismatch='';
 try{mkdirSync(join(root,'docs'),{recursive:true});writeFileSync(join(root,href),'ordinary local replacement with different original inode');const newStat=lstatSync(root,{bigint:true});expect(String(newStat.ino)).not.toBe(String(oldStat.ino));
  await expect(links.resolve({document:doc(exact),href})).rejects.toThrow('原群问答项目目录物理身份已改变');try{prep.groups.questionDirectory(exact);}catch(e){mismatch=(e as Error).message;}
  const moved=join(f.root,'p-a-displaced-private-new-test-only');renameSync(root,moved);
 }finally{if(!existsSync(root)&&existsSync(backup))renameSync(backup,root);}
 expect(prep.groups.questionDirectory(exact)).toEqual(stored);const recovered=await links.resolve({document:doc(exact),href});expect(recovered.source.path).toBe(root);expect(f.count('bot_group_message_roots')).toBe(1);expect(realCounts()).toEqual(before);expect(configCalls).toBe(0);expect(taskKicks).not.toHaveBeenCalled();
 record('DEV12-ordinary-group-exact-root-physical-loss-and-no-fallback',{missing,wrongReceipt:prep.groups.receipt(wrong),message,stored,good,recovered,mismatch,before,after:realCounts(),nativeSupplier:false,boundary:'test-only private physical project directory replacement, original inode restored; validates no borrowing other root and no model/Work creation; not a native actor ACL test.'});
},15000);
