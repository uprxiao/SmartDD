import assert from 'node:assert/strict';
import {join,basename,dirname} from 'node:path';
import {mkdirSync,writeFileSync,readFileSync,realpathSync,existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {app,BrowserWindow} from 'electron';
import {BrowserService,type BrowserScope} from '@main/core/browser/service';
import {MessageLinks} from '@main/core/agent/message-links';
import {FileSourceResolver} from '@main/core/files/sources';
import {FileRootsService} from '@main/core/files/roots';
import {NativeFileBroker} from '@main/core/files/native-broker';
import {FileRecoveryStore} from '@main/core/files/recovery-store';
import {FileService} from '@main/core/files/file-service';
import {PtyManager} from '@main/pty-manager';
import {AgentManualTerminals} from '@main/core/agent/manual-terminal';
import {runtime,sha,until,activeSample,repo,type Runtime} from './runtime';

const base=realpathSync(process.argv.at(-1)!);
assert(base.startsWith('/private/tmp/d15-stability/'));
const userData=join(base,'userdata'),privateHome=join(base,'home'), privateDownloads=join(base,'downloads');
for(const dir of [userData,privateHome,privateDownloads,join(base,'state')])mkdirSync(dir,{recursive:true});
app.setPath('home',privateHome);app.setPath('userData',userData);app.setPath('sessionData',join(userData,'session'));
app.setPath('downloads',privateDownloads);
app.commandLine.appendSwitch('disable-background-networking');app.commandLine.appendSwitch('no-first-run');
const report:any={layer:'I: real Electron main process Electron/Chromium WebContentsView and BrowserService/native agent-browser helper, actual file roots/broker/FileService, actual node-pty/manual terminal, same disk M14 services; deterministic synthetic fixture worker & local HTTP only; candidate Work-to-task bridge; no product renderer/page or real model; no system input',at:new Date().toISOString(),electron:process.versions,checks:[],samples:[],serverRequests:[],metrics:{}};
const resultPath=join(base,'browser-result.json');const start=performance.now();
function save(){writeFileSync(resultPath,JSON.stringify(report,null,2)+'\n');}
function record(name:string,observed:any){report.checks.push({name,observed,passed:true});save();}
let f:Runtime|undefined,win:BrowserWindow|undefined,browser:BrowserService|undefined,files:FileService|undefined,broker:NativeFileBroker|undefined,pty:PtyManager|undefined,terminals:AgentManualTerminals|undefined;
const ownedRoutes = new Map<string,string>();
const requests:any[]=report.serverRequests;
const server=createServer((req,res)=>{
 const path=new URL(req.url??'/', 'http://127.0.0.1').pathname;
 if(!ownedRoutes.has(path)){res.writeHead(404);res.end('not found');return;}
 const marker=ownedRoutes.get(path)!;requests.push({time:Date.now(),path,method:req.method,marker});
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
 res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width"><title>'+marker+' page</title></head><body style="font:20px sans-serif;padding:24px"><h1 id="work">'+marker+'</h1><p>Isolated synthetic artifact preview</p><button>Local report ready</button></body></html>');
});
function err(e:any){return {name:e?.name,code:e?.code,message:e?.message};}
async function rejected(label:string,fn:()=>unknown|Promise<unknown>){
 let proof:any;try{await fn();}catch(e){proof=err(e);}assert(proof,label+' must reject');return proof;
}
app.whenReady().then(async()=>{
 try{
  assert.equal(realpathSync(app.getPath('userData')),userData);assert.equal(realpathSync(app.getPath('home')),privateHome);
  await new Promise<void>((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',()=>{server.off('error',no);ok()});});
  const addr=server.address();assert(addr&&typeof addr!=='string'&&addr.address==='127.0.0.1');
  report.loopback=addr;save();
  f=await runtime(base);
  const appResource=join(repo,'release/mac-arm64/WillYou.app/Contents/Resources/agent-browser'),helperSource=JSON.parse(readFileSync(join(appResource,'SOURCE.json'),'utf8'));
  const helperEntry=helperSource.files.find((x:any)=>x.arch===process.arch);assert(helperEntry);
  const helper=join(appResource,helperEntry.path);assert.equal(sha(readFileSync(helper)),helperEntry.sha256);
  report.helper={version:helperSource.version,...helperEntry,actualHash:sha(readFileSync(helper))};
  win=new BrowserWindow({show:false,focusable:false,skipTaskbar:true,title:'[I] D15 isolated native workspace probe',width:960,height:640,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  await win.loadURL('data:text/html,<title>Isolated D15 I-layer host</title>');win.showInactive();
  const p1=f.createProject('D15 native workspace P',[join(base,'work-A'),join(base,'work-B')]);
  const p2=f.createProject('D15 native workspace Q',[join(base,'work-C')]);
  const works=['A','B','C'].map((k,i)=>({workId:'work-'+k,marker:'D15-WORK-'+k,root:join(base,'work-'+k),projectId:(i<2?p1:p2).id,taskId:'',url:'http://127.0.0.1:'+addr.port+'/work-'+k}));
  for(const w of works){w.taskId=f.create('D15 workspace '+w.workId,w.root,w.projectId,true);ownedRoutes.set('/'+w.workId,w.marker);}
  report.works=works;
  const first=await Promise.all(works.map(w=>f!.send(w.taskId,w.marker+' create fixture artifact')));
  const artifactName='D15-artifact.md';
  const body=(w:typeof works[number])=>'# '+w.marker+'\nArtifact from exact task '+w.taskId+'\n';
  await Promise.all(works.map((w,i)=>first[i].instance.finish('Fixture delivered [local file]('+artifactName+'#L2), [preview]('+w.url+')',{filename:artifactName,text:body(w)})));
  await until('all fixture artifact turns completed',()=>first.every(a=>f!.store.turn(a.turnId)?.status==='completed'));
  const items=works.map((w,i)=>{
   const item=f!.db.sqlite.prepare("SELECT item_id FROM agent_items WHERE task_id=? AND turn_id=? AND type='assistant_message' ORDER BY ordinal DESC LIMIT 1").get(w.taskId,first[i].turnId) as any;
   if(item)return item.item_id;
   const all=f!.db.sqlite.prepare('SELECT item_id, type, substr(payload_ref,1,512) AS payload FROM agent_items WHERE task_id=? AND turn_id=? ORDER BY ordinal').all(w.taskId,first[i].turnId) as any[];
   const message=all.find(r=>r.payload.includes('Fixture delivered'));
   assert(message,'native fixture result item: '+JSON.stringify(all));return message.item_id;
  });
  const active=await Promise.all(works.map(w=>f!.send(w.taskId,w.marker+' fixture active for workspace probe')));
  record('actual M14 work fixture processes & stored result item, separate work directories; synthetic artifact generated by own worker',{works:works.map((w,i)=>({...w,itemId:items[i],nativeId:active[i].nativeId,identity:active[i].identity,runId:active[i].runId,artifactSha:sha(readFileSync(join(w.root,artifactName)))})),sample:activeSample(f,'three workspace fixture turns')});
  const taskProject=(id:string)=>f!.store.task(id)?.project_id??null,taskDirectory=(id:string)=>f!.store.task(id)?.cwd??null;
  const browserFactory=()=>new BrowserService({userData,sqlite:f!.db.sqlite,helper:{executable:helper,sha256:helperEntry.sha256,processes:f!.processes},window:()=>win!,promptPreloadPath:join(repo,'out/preload/browser-prompt.js'),taskProject,taskDirectory,taskOwnerExists:id=>!!f!.store.task(id)});
  browser=browserFactory();
  const pageEvents:any[]=[];report.pageEvents=pageEvents;
  const attachObserver=()=>browser!.pages.observe(e=>pageEvents.push({kind:e.type,task:e.page.taskId,page:e.page.id,webContentsId:e.page.contents.id,time:Date.now()}));
  attachObserver();
  const sources=new FileSourceResolver(f.db.db);broker=new NativeFileBroker(join(repo,'out/native/willyou-files'));const roots=new FileRootsService(sources,broker),recovery=new FileRecoveryStore(broker,userData,sources);files=new FileService(roots,broker,recovery);
  const links=new MessageLinks(f.store,sources,privateHome);
  const ctrl=works.map(()=>new AbortController());
  const scope=(i:number):BrowserScope=>{
   const w=works[i],runId=active[i].runId,signal=ctrl[i].signal;
   const a=()=>{assert(!signal.aborted&&f!.runs.runForTask(w.taskId)?.runId===runId&&taskProject(w.taskId)===w.projectId,'fixture work/run not active');};
   return {taskId:w.taskId,projectId:w.projectId,runId,signal,runSignal:signal,requestId:randomUUID(),operationId:randomUUID(),assertActive:a,assertRetained:a};
  };
  // Known linked URLs from actual stored fixture result items, no external access.
  const hrefs=await Promise.all(works.map((w,i)=>links.resolve({taskId:w.taskId,itemId:items[i],href:w.url})));
  assert(hrefs.every((h,i)=>h.kind==='web'&&h.url===works[i].url&&h.taskId===works[i].taskId));
  const openedAt=performance.now();
  const pageIds=works.map((w,i)=>browser!.workspace.create(w.taskId,hrefs[i].url).activeId!);
  assert.equal(new Set(pageIds).size,3);
  const pages=await Promise.all(works.map((w,i)=>browser!.workspace.target(w.taskId,pageIds[i])));
  await Promise.all(works.map((w,i)=>until('loaded actual page '+w.marker,()=>{const p=pages[i];return p.contents.getURL()===w.url&&p.contents.getTitle()===w.marker+' page'&&p.contents.isLoading()===false;})));
  const pageProof=await Promise.all(works.map(async(w,i)=>{
   const p=pages[i],dom=await p.contents.executeJavaScript("document.getElementById('work').textContent");
   assert.equal(dom,w.marker);assert.equal(p.taskId,w.taskId);assert.equal(p.contents.getURL(),w.url);
   return {taskId:p.taskId,pageId:p.id,webContentsId:p.contents.id,profileId:p.profileId,url:p.contents.getURL(),title:p.contents.getTitle(),dom};
  }));
  assert.equal(new Set(pageProof.map(p=>p.webContentsId)).size,3);assert.equal(pageProof[0].profileId,pageProof[1].profileId);assert.notEqual(pageProof[0].profileId,pageProof[2].profileId);
  report.metrics.threePageLoadMs=Math.round(performance.now()-openedAt);
  record('actual native Chromium WebContents for 3 Work tasks/2 projects, own URL/title/DOM, separate page IDs and project partitions; stored result links resolve under owning task',pageProof);
  // Render only the owned isolated native page. Background compositor operation, not desktop/system clicks.
  await browser.pages.placement(works[0].taskId,pageIds[0],{x:0,y:0,width:960,height:640});
  const snapshotAt=performance.now();
  const observations=await Promise.all(works.map(async(w,i)=>{
   const t=performance.now();const data:any=await browser!.execute(scope(i),'snapshot',{page:pageIds[i]});
   const serialized=JSON.stringify(data);assert(serialized.includes(w.marker)&&data.browserPageId===pageIds[i],serialized.slice(0,300));
   writeFileSync(join(base,'native-snapshot-'+w.workId+'.json'),JSON.stringify(data,null,2)+'\n');
   return {taskId:w.taskId,pageId:pageIds[i],title:data.title,url:data.url,bytes:Buffer.byteLength(serialized),ms:Math.round(performance.now()-t)};
  }));
  report.metrics.parallelHelperSnapshotMs=Math.round(performance.now()-snapshotAt);
  record('actual BrowserService snapshot through native agent-browser helper for all active Work scopes',observations);
  // Existing FileService: same relative name but three distinct real task roots/documents.
  const fileFacts=[];
  for(const [i,w] of works.entries()){
   const l:any=await links.resolve({taskId:w.taskId,itemId:items[i],href:artifactName+'#L2'});
   assert.equal(l.kind,'file');assert.equal(l.taskId,w.taskId);assert.equal(l.relativePath,artifactName);assert.equal(l.line,2);assert.equal(l.absolutePath,realpathSync(join(w.root,artifactName)));
   const owner='d15-window-'+w.workId;
   const options=await files.openScope(owner,{kind:'task',taskId:w.taskId});const root=options.roots.find(r=>r.source==='task-cwd'&&r.sourceId===w.taskId)!;
   assert(root);const ref={lease:root.lease,generation:root.generation};
   const ls=await files.list(owner,{...ref,relativePath:''});assert(ls.some(e=>e.name===artifactName));
   const doc=await files.open(owner,{...ref,relativePath:l.relativePath});
   const read=await files.read(owner,doc.ref);
   const bytes=Buffer.from(read.base64,'base64');assert.equal(bytes.toString(),body(w));
   fileFacts.push({owner,taskId:w.taskId,link:l,root:{...root},docId:doc.ref.id,sha:sha(bytes),tree:ls.map(e=>({name:e.name,relativePath:e.relativePath,kind:e.kind})),ref:doc.ref});
  }
  assert.equal(new Set(fileFacts.map(x=>x.sha)).size,3);
  const wrongItem=await rejected('another work result item',()=>links.resolve({taskId:works[0].taskId,itemId:items[2],href:works[2].url}));
  const wrongFile=await rejected('another private window file reference',()=>files!.read(fileFacts[1].owner,fileFacts[0].ref));
  record('original task-scoped file tree/list and file preview with exact link/line + actual Rust broker bytes; ordinary owner/scope isolation',{fileFacts,wrongItem,wrongFile});
  const captures=[];
  for(const i of [0,1,2]){
   const w=works[i],p=pages[i];await browser.pages.placement(w.taskId,p.id,{x:0,y:0,width:960,height:640});browser.workspace.select(w.taskId,p.id);
   const st=performance.now();const shot:any=await browser.execute(scope(i),'screenshot',{page:p.id});
   assert(shot.file&&shot.width>0&&shot.height>0);const bytes=readFileSync(shot.file.path);assert.equal(sha(bytes),shot.file.sha256);assert(realpathSync(shot.file.path).startsWith(userData+'/browser/artifacts/'+w.taskId+'/'));
   assert(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
   const previewOwner='d15-shot-'+w.workId;
   // Candidate host mapping from engine-produced receipt to existing read-only document API. No renderer-supplied arbitrary path.
   const doc=await files.openTaskAttachment(previewOwner,w.taskId,{root:dirname(shot.file.path),relativePath:basename(shot.file.path),mimeType:'image/png'});
   assert(doc.sourceReadOnly&&!doc.writable);const read=await files.read(previewOwner,doc.ref);
   assert.equal(sha(Buffer.from(read.base64,'base64')),shot.file.sha256);
   writeFileSync(join(base,'capture-'+w.workId+'.png'),bytes);
   captures.push({taskId:w.taskId,pageId:p.id,receipt:shot,preview:{name:doc.name,sha256:sha(bytes),sourceReadOnly:doc.sourceReadOnly},ms:Math.round(performance.now()-st)});
  }
  record('native Chromium screenshots with actual dimensions/hash; candidate receipt->existing FileService read-only preview preserves exact bytes',captures);
  // Real native PTYs: same task cwd and fixture artifacts, distinct owner handles; manual PTY is not Agent authority.
  process.env.SHELL='/bin/sh';pty=new PtyManager();
  const outputs=new Map<string,string>(),ptyIdentity:any[]=[];
  pty.on('data',(id,chunk)=>outputs.set(id,(outputs.get(id)??'')+chunk));
  const terminalsClosed:any[]=[];pty.on('exit',(id,code)=>terminalsClosed.push({id,code,at:Date.now()}));
  terminals=new AgentManualTerminals({ptys:pty,taskCwd:id=>taskDirectory(id)!,taskProject,baseEnv:()=>({PATH:'/usr/bin:/bin',HOME:privateHome,ENV:'/dev/null',SHELL:'/bin/sh',PS1:'d15> '})});
  const ttyAt=performance.now();
  await Promise.all(works.map(async(w)=>{
   const id=terminals!.open(w.taskId).ptyId;assert.equal(terminals!.open(w.taskId).ptyId,id);
   const pid=pty!.nativePid(id)!;const identity=await until('pty native process',()=>f!.processes.read(pid),5000);
   const marker='TERMINAL-PROOF-'+w.workId;
   pty!.writeControlled(id,"printf '\\n%s\\n' '"+marker+"'; pwd -P; cat ./D15-artifact.md\r");
   await until('real PTY data '+w.marker,()=>{const s=outputs.get(id)??'';return s.includes('\n'+marker+'\r\n')&&s.includes(w.root)&&s.includes(body(w).split('\n')[1]);},8000);
   const log=outputs.get(id)!;writeFileSync(join(base,'pty-'+w.workId+'.log'),log);
   assert(f!.processes.state(identity)==='running');
   ptyIdentity.push({taskId:w.taskId,id,identity,project:terminals!.project(w.taskId),root:w.root,log});
  }));
  assert.equal(new Set(ptyIdentity.map(x=>x.id)).size,3);assert.equal(new Set(ptyIdentity.map(x=>x.identity.pid)).size,3);
  report.metrics.threePtyProofMs=Math.round(performance.now()-ttyAt);
  const t0=ptyIdentity.find(x=>x.taskId===works[0].taskId);
  terminals.close(works[0].taskId);
  await until('isolated PTY close',()=>!pty!.has(t0.id)&&f!.processes.state(t0.identity)==='stopped',5000);
  assert(ptyIdentity.filter(x=>x!==t0).every(x=>pty!.has(x.id)&&f!.processes.state(x.identity)==='running'));
  record('actual 3 native manual PTY shells in corresponding Work cwd/read same artifact; open idempotence and one close leaves other shells active',{ptyIdentity,terminalsClosed});
  const beforeClose=browser.workspace.snapshot(works[1].taskId);
  await browser.workspace.close(works[0].taskId,pageIds[0]);
  assert(pages[0].contents.isDestroyed());assert(!pages[1].contents.isDestroyed()&&!pages[2].contents.isDestroyed());assert.equal(browser.workspace.snapshot(works[1].taskId).activeId,beforeClose.activeId);
  let wrongPage=await rejected('another work native page cannot be opened in current task',()=>browser!.workspace.target(works[0].taskId,pageIds[2]));
  let newA=browser.workspace.reopen(works[0].taskId).activeId!;assert.notEqual(newA,pageIds[0]);
  const pa=await browser.workspace.target(works[0].taskId,newA);await until('re-open owned URL',()=>pa.contents.getTitle()===works[0].marker+' page');
  assert.equal(await pa.contents.executeJavaScript("document.getElementById('work').textContent"),works[0].marker);
  record('native close of one Work page and reopen own persisted URL; unrelated Work tab/native engines remain intact',{closed:pageIds[0],reopened:newA,otherIds:pageIds.slice(1),wrongPage});
  const persistent=[newA,pageIds[1],pageIds[2]];
  await browser.dispose();browser=undefined;
  // Reconstruct real BrowserService from same SQLite & userData: product tab metadata survives; native engine regenerated lazily.
  browser=browserFactory();attachObserver();
  for(const [i,w] of works.entries()){
   const ss=browser.workspace.snapshot(w.taskId);assert.equal(ss.activeId,persistent[i]);assert(ss.tabs.some(t=>t.id===persistent[i]&&t.url===w.url));
  }
  const newPages=await Promise.all(works.map((w,i)=>browser!.workspace.target(w.taskId,persistent[i])));
  const restored=[];
  for(const [i,w] of works.entries()){
   const p=newPages[i];await until('restore native exact page '+w.marker,()=>p.contents.getTitle()===w.marker+' page');
   const dom=await p.contents.executeJavaScript("document.getElementById('work').textContent");assert.equal(dom,w.marker);assert(!pageProof.some(x=>x.webContentsId===p.contents.id));restored.push({taskId:w.taskId,pageId:p.id,webContentsId:p.contents.id,url:p.contents.getURL(),dom});
  }
  ctrl[0].abort();const stoppedScope=await rejected('ended fixture run scope',()=>browser!.execute(scope(0),'snapshot',{page:persistent[0]}));
  const other:any=await browser.execute(scope(1),'snapshot',{page:persistent[1]});assert(JSON.stringify(other).includes(works[1].marker));
  record('BrowserService dispose/recreate: task tab metadata survives, three fresh engines load right local URLs; candidate ended-run scope rejected, another active Work unaffected',{restored,stoppedScope});
  // End workers and PTYs by exact owned handles only.
  await Promise.all(active.map(a=>a.instance.finish('synthetic workspace operation finished')));
  await until('all active work turns completed',()=>active.every(a=>f!.store.turn(a.turnId)?.status==='completed'));
  terminals.closeAll();
  await until('all private PTYs ended',()=>ptyIdentity.every(x=>!pty!.has(x.id)&&f!.processes.state(x.identity)==='stopped'),5000);
  report.samples.push(activeSample(f,'final before M14 close'));
  report.samples.push({electronRss:app.getAppMetrics().map(m=>({pid:m.pid,type:m.type,workingSetKiB:m.memory.workingSetSize})),label:'this isolated host Electron metrics only'});
  assert(requests.every(x=>ownedRoutes.has(x.path)));
  report.status='passed';
 }catch(e){report.status='failed';report.error=String((e as Error).stack??e);}
 finally{
  try{terminals?.closeAll();pty?.killAll();for(const tag of ['A','B','C']){files?.closeOwner('d15-window-work-'+tag);files?.closeOwner('d15-shot-work-'+tag);}
  if(files)await files.watcher.dispose({shutdown:true});broker?.dispose();
  if(browser)await browser.dispose();if(f)report.cleanup=await f.close();
  if(win&&!win.isDestroyed())win.destroy();await new Promise<void>(ok=>server.close(()=>ok()));
  }catch(e){report.cleanupError=String((e as Error).stack??e);report.status='failed';}
  report.totalMs=Math.round(performance.now()-start);save();
  console.log(JSON.stringify({status:report.status,error:report.error,cleanupError:report.cleanupError,totalMs:report.totalMs,checks:report.checks.length,metrics:report.metrics}));
  app.exit(report.status==='passed'?0:1);
 }
}).catch(e=>{report.status='failed';report.fatal=String(e.stack??e);save();app.exit(1);});
