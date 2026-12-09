import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {it,expect,vi} from 'vitest';
import {openDbClient} from '@main/db/client';
import {runBundledMigrations} from '@main/db/migrations';
import {ProjectService} from '@main/core/projects/project-service';
import {SecretsStore} from '@main/secrets';
import {AgentStore} from '@main/core/agent/agent-store';
import {FileSourceResolver} from '@main/core/files/sources';
import {FileRootsService} from '@main/core/files/roots';
import {FileRecoveryStore} from '@main/core/files/recovery-store';
import {FileService} from '@main/core/files/file-service';
import {NativeFileBroker} from '@main/core/files/native-broker';
import {BrowserService,type BrowserScope} from '@main/core/browser/service';
import {AgentManualTerminals} from '@main/core/agent/manual-terminal';
import {PtyManager} from '@main/pty-manager';
import {panelKey,panelsFor} from '@renderer/features/agent-tasks/workspace-panels-store';
vi.mock('@renderer/core/navigation',()=>({navigation:{filePanelOpen:true,toggleFilePanel:vi.fn()}}));
vi.mock('@renderer/features/browser/open-presentation',()=>({invalidateBrowserPresentation:vi.fn()}));
vi.mock('electron',()=>({app:{userAgentFallback:'WillYou/0.1 Electron/42 Chrome/148'},session:{},nativeImage:{},shell:{}}));
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const output='/tmp/d14-workspace/evidence/result.json';
it('D14 actual two-project Work/Attempt bridge: files, browser persistence, real user PTYs, and owner-scoped historical memory',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'d14-workspace-')));
 const dirs=Object.fromEntries(['P','Q','A','B','C','snapshot','userdata'].map(k=>[k,join(base,k)]));
 for(const path of Object.values(dirs))mkdirSync(path);
 const path='artifact.md';
 const V1='A approved memory and historical artifact V1 中文\n',V2='A modified live V2 中文\n',B1='B unrelated private result 中文\n';
 writeFileSync(join(dirs.A,path),V1);writeFileSync(join(dirs.B,path),B1);writeFileSync(join(dirs.P,path),'P project fallback forbidden\n');writeFileSync(join(dirs.Q,path),'Q project fallback forbidden\n');writeFileSync(join(dirs.snapshot,path),V1);
 const db=openDbClient(join(base,'fixture.sqlite'));const migrations=runBundledMigrations(db.sqlite);
 const projects=new ProjectService(db.db,new SecretsStore(db.db,{isAvailable:()=>false,encrypt:()=>{throw Error('no secret')},decrypt:()=>{throw Error('no secret')}}));
 const p=projects.createProject({name:'D14 fixture P',aliases:[],description:'',rulesPath:null},[{label:'P root',path:dirs.P}]);
 const q=projects.createProject({name:'D14 fixture Q',aliases:[],description:'',rulesPath:null},[{label:'Q root',path:dirs.Q}]);
 const agent=new AgentStore(db.sqlite),selection={driverId:'codex-app-server' as const,profileId:'isolated-fixture',tier:'ask'};
 const ta=agent.createTask({projectId:p.id,dirId:null,cwd:dirs.A,title:'A actual task',selection});
 const tb=agent.createTask({projectId:q.id,dirId:null,cwd:dirs.B,title:'B actual task',selection});
 const tc=agent.createTask({projectId:p.id,dirId:null,cwd:dirs.C,title:'C same-team actual reviewer task',selection});
 // Research-only candidate directory/identity mapping, deliberately distinct from group/work/attempt identity.
 db.sqlite.exec('CREATE TABLE fixture_attempt(work TEXT PRIMARY KEY,attempt TEXT NOT NULL UNIQUE,bot TEXT NOT NULL,team TEXT NOT NULL,project TEXT NOT NULL,cwd TEXT NOT NULL,task_id TEXT NOT NULL REFERENCES tasks(id),active INTEGER NOT NULL); CREATE TABLE fixture_memory(id TEXT PRIMARY KEY,kind TEXT,owner TEXT,source_task TEXT,version INTEGER,digest TEXT,root TEXT,path TEXT)');
 const put=db.sqlite.prepare('INSERT INTO fixture_attempt VALUES(?,?,?,?,?,?,?,1)');
 put.run('work-A','attempt-A','bot-A','team-P',p.id,dirs.A,ta);put.run('work-B','attempt-B','bot-B','team-Q',q.id,dirs.B,tb);put.run('work-C','attempt-C','bot-C','team-P',p.id,dirs.C,tc);
 const memory=db.sqlite.prepare('INSERT INTO fixture_memory VALUES(?,?,?,?,?,?,?,?)');
 memory.run('memo-bot-A','bot','bot-A',ta,1,sha(V1),dirs.snapshot,path);
 memory.run('memo-team-P','team','team-P',ta,1,sha(V1),dirs.snapshot,path);
 const broker=new NativeFileBroker(process.env.SMARTDD_FILES_NATIVE_PATH!);const resolver=new FileSourceResolver(db.db);const roots=new FileRootsService(resolver,broker);const files=new FileService(roots,broker,new FileRecoveryStore(broker,dirs.userdata,resolver));
 const taskProject=(id:string)=>agent.task(id)?.project_id??null;
 const configureBrowser=()=>new BrowserService({sqlite:db.sqlite,userData:dirs.userdata,helper:{executable:'/must-not-run',sha256:'0'.repeat(64)},taskProject,taskOwnerExists:id=>!!agent.task(id),taskDirectory:id=>agent.task(id)?.cwd??null});
 let browser=configureBrowser();
 const shell=new PtyManager(),priorShell=process.env.SHELL;process.env.SHELL='/bin/sh';
 const terminal=new AgentManualTerminals({ptys:shell,taskProject,taskCwd:id=>{const task=agent.task(id);if(!task||!existsSync(task.cwd))throw Error('missing actual cwd');return task.cwd},baseEnv:()=>({HOME:base,PATH:'/usr/bin:/bin',SHELL:'/bin/sh',ENV:'/dev/null'})});
 const ownerA='window-A',ownerB='window-B',ownerC='window-C',observations:any[]=[];
 const controllers=new Map<string,AbortController>();
 function row(work:string,attempt:string){
   const r=db.sqlite.prepare('SELECT * FROM fixture_attempt WHERE work=? AND attempt=?').get(work,attempt) as any;
   if(!r?.active)throw Error('unknown/inactive Work or Attempt');
   const t=agent.task(r.task_id);
   if(!t||t.project_id!==r.project||t.cwd!==r.cwd)throw Error('task identity changed');
   if(!existsSync(r.cwd))throw Error('exact task root unavailable; no fallback');
   return r;
 }
 const a=()=>row('work-A','attempt-A'), b=()=>row('work-B','attempt-B'), c=()=>row('work-C','attempt-C');
 const fileScope=(r:any)=>({kind:'task' as const,taskId:r.task_id});
 async function open(r:any,owner:string){
   r=row(r.work,r.attempt);
   const scope=fileScope(r),s=resolver.sources(scope).find(x=>x.kind==='task-cwd'&&x.id===r.task_id&&x.path===r.cwd);
   if(!s)throw Error('exact root unavailable');
   const opened=await files.openScope(owner,scope);
   const root=opened.roots.find(x=>x.source==='task-cwd'&&x.sourceId===r.task_id&&x.path===r.cwd);
   if(!root)throw Error('exact root unavailable');
   return files.open(owner,{lease:root.lease,generation:root.generation,relativePath:path});
 }
 const read=async(owner:string,ref:any)=>Buffer.from((await files.read(owner,ref)).base64,'base64').toString();
 function scope(work:string,attempt:string):BrowserScope{
   const r=row(work,attempt);let ctl=controllers.get(attempt);if(!ctl){ctl=new AbortController();controllers.set(attempt,ctl)}
   return {projectId:r.project,taskId:r.task_id,runId:attempt,requestId:randomUUID(),operationId:randomUUID(),signal:ctl.signal,runSignal:ctl.signal,assertActive:()=>{ctl!.signal.throwIfAborted();row(work,attempt)}};
 }
 async function pwd(id:string,expected:string){
   const marker='D14_PWD_'+randomUUID();let transcript='';
   const done=new Promise<string>((resolve,reject)=>{
      const timer=setTimeout(()=>{shell.off('data',onData);reject(Error('manual shell pwd did not return'))},5000);
      function onData(actual:string,text:string){if(actual!==id)return;transcript+=text;if(transcript.includes(marker+':'+expected)){clearTimeout(timer);shell.off('data',onData);resolve(marker+':'+expected)}}
      shell.on('data',onData);
   });
   shell.write(id,`printf '%s:%s\\n' '${marker}' "$PWD"\r`);return done;
 }
 async function memo(r:any,id:string,owner:string){
   r=row(r.work,r.attempt);
   const m=db.sqlite.prepare('SELECT * FROM fixture_memory WHERE id=?').get(id) as any;
   if(!m||!(m.kind==='bot'?r.bot===m.owner:m.kind==='team'&&r.team===m.owner))throw Error('memory owner denied');
   if(agent.task(m.source_task)?.project_id!==r.project)throw Error('memory source project denied');
   if(sha(readFileSync(join(m.root,m.path)))!==m.digest)throw Error('historical digest mismatch');
   return files.openTaskAttachment(owner,r.task_id,{root:m.root,relativePath:m.path,mimeType:'text/markdown'});
 }
 const count=(table:string)=>(db.sqlite.prepare('SELECT count(*) as n FROM '+table).get() as any).n;
 const panelStorage=new Map<string,string>();vi.stubGlobal('localStorage',{getItem:(key:string)=>panelStorage.get(key)??null,setItem:(key:string,value:string)=>panelStorage.set(key,value)});
 const startCounts={task:count('tasks'),run:count('capability_runs'),turn:count('agent_turns'),binding:count('agent_bindings')};
 function record(name:string,details:unknown){observations.push({name,details});writeFileSync(output,JSON.stringify({boundary:'Actual production services/SQLite/native files/real local interactive PTYs; candidate Work/Attempt/Memory/ACL glue only, Electron module mocked + UI navigation/presentation callbacks mocked, real renderer Panels store; BrowserWorkspace persisted blank tabs and BrowserService tab list real; no network/browser engine or native views, no Agent or model launch. ACL service boundary is not OS sandbox.',migrations:migrations.length,passed:observations.length,observations},null,2)+'\n')}
 try{
   expect(ta).not.toBe(tb);expect(p.id).not.toBe(q.id);expect(a().task_id).toBe(ta);expect(b().task_id).toBe(tb);expect(()=>row('team-P','attempt-A')).toThrow('unknown');expect(()=>row('work-A','attempt-B')).toThrow('unknown');
   const panelA=panelsFor(fileScope(a())),panelB=panelsFor(fileScope(b()));
   expect(panelKey(fileScope(a()))).toBe('task:'+ta);expect(panelKey(fileScope(b()))).toBe('task:'+tb);
   panelA.open('browser');panelA.open('terminal');panelB.open('browser');
   expect(panelA.active).toBe('terminal');expect(panelB.active).toBe('browser');
   panelA.close('terminal');panelA.close('browser');
   expect(panelA.tabs).toEqual(['files']);expect(panelB.tabs).toEqual(['files','browser']);
   panelA.open('terminal');expect(panelsFor(fileScope(a())).active).toBe('terminal');expect(panelsFor(fileScope(b())).active).toBe('browser');
   expect(JSON.parse(panelStorage.get('willyou-workspace-panels:task:'+ta)!).active).toBe('terminal');
   expect(JSON.parse(panelStorage.get('willyou-workspace-panels:task:'+tb)!).active).toBe('browser');
   record('actual renderer workspace panel store keyed only by real task scopes; independent selection/close/reopen/preferences',{panelAKey:panelKey(fileScope(a())),panelBKey:panelKey(fileScope(b())),panelA:[...panelA.tabs],panelB:[...panelB.tabs]});
   const fa=await open(a(),ownerA),fb=await open(b(),ownerB);
   expect(await read(ownerA,fa.ref)).toBe(V1);expect(await read(ownerB,fb.ref)).toBe(B1);expect(fa.documentKey).not.toBe(fb.documentKey);
   record('actual durable current Work/Attempt→actual distinct AgentTask/project/cwd→real native documents',{taskIds:[ta,tb],projects:[p.id,q.id],hashes:[fa.revision.hash,fb.revision.hash],wrongWorkAttempt:'denied'});
   const ba=browser.workspace.create(a().task_id),bb=browser.workspace.create(b().task_id);
   const aid=ba.activeId!,bid=bb.activeId!;expect(aid).not.toBe(bid);expect(ba.projectId).toBe(p.id);expect(bb.projectId).toBe(q.id);
   expect(await browser.execute(scope('work-A','attempt-A'),'tab list',{})).toMatchObject({tabs:[{pageId:aid}]});
   expect(await browser.execute(scope('work-B','attempt-B'),'tab list',{})).toMatchObject({tabs:[{pageId:bid}]});
   await expect(browser.execute(scope('work-A','attempt-A'),'tab list',{task:tb})).rejects.toMatchObject({code:'SCOPE_DENIED'});
   expect(ba.tabs[0].profileId).not.toBe(bb.tabs[0].profileId);
   record('actual BrowserScope reads the corresponding persisted tabs; cross-project authority denied',{aid,bid,profileA:ba.tabs[0].profileId,profileB:bb.tabs[0].profileId});
   const pa=terminal.open(a().task_id).ptyId,pb=terminal.open(b().task_id).ptyId;expect(pa).not.toBe(pb);expect(terminal.open(ta).ptyId).toBe(pa);
   expect(terminal.project(ta)).toBe(p.id);expect(terminal.project(tb)).toBe(q.id);
   const aProof=await pwd(pa,dirs.A),bProof=await pwd(pb,dirs.B);
   expect(shell.nativePid(pa)).not.toBe(shell.nativePid(pb));
   record('real user PTYs run in exact task cwd, independent and repeat open reuses',{pa,pb,aProof,bProof,nativePids:[shell.nativePid(pa),shell.nativePid(pb)]});
   // Closing the selected work's panes leaves its neighbor intact.
   files.closeScope(ownerA,fileScope(a()));await expect(read(ownerA,fa.ref)).rejects.toBeDefined();expect(await read(ownerB,fb.ref)).toBe(B1);
   await browser.workspace.close(ta,aid);expect(browser.workspace.snapshot(tb).tabs.map(t=>t.id)).toEqual([bid]);expect(browser.workspace.snapshot(ta).tabs).toEqual([]);
   terminal.close(ta);expect(terminal.activePty(ta)).toBeNull();expect(terminal.activePty(tb)).toBe(pb);
   const fr=await open(a(),ownerA),br=browser.workspace.reopen(ta),pr=terminal.open(ta).ptyId;
   expect(await read(ownerA,fr.ref)).toBe(V1);expect(br.activeId).not.toBe(aid);expect(pr).not.toBe(pa);await pwd(pr,dirs.A);
   await browser.dispose();browser=configureBrowser();
   expect(browser.workspace.snapshot(ta).activeId).toBe(br.activeId);expect(browser.workspace.snapshot(tb).activeId).toBe(bid);
   expect(await browser.execute(scope('work-A','attempt-A'),'tab list',{})).toMatchObject({tabs:[{pageId:br.activeId}]});
   record('selected file/browser/terminal close and reopen without neighbor damage, persisted browser recreation',{reopenTab:br.activeId,reopenPty:pr,neighborTab:bid,neighborPty:pb});
   writeFileSync(join(dirs.A,path),V2);const live=await open(a(),ownerA);expect(await read(ownerA,live.ref)).toBe(V2);
   const privateMemo=await memo(a(),'memo-bot-A',ownerA),teamMemo=await memo(a(),'memo-team-P',ownerA);
   expect(privateMemo.revision.hash).toBe(sha(V1));expect(await read(ownerA,teamMemo.ref)).toBe(V1);expect(privateMemo.sourceReadOnly).toBe(true);expect(privateMemo.writable).toBe(false);
   await expect(files.save(ownerA,{ref:privateMemo.ref,opId:randomUUID(),bufferVersion:1,baseHash:privateMemo.revision.hash,base64:Buffer.from('not saved').toString('base64')})).rejects.toMatchObject({code:'PERMISSION'});
   await expect(memo(b(),'memo-bot-A',ownerB)).rejects.toThrow('memory owner denied');await expect(memo(b(),'memo-team-P',ownerB)).rejects.toThrow('memory owner denied');
   expect(sha(readFileSync(join(dirs.snapshot,path)))).toBe(sha(V1));expect(live.revision.hash).not.toBe(privateMemo.revision.hash);
   record('candidate private/team memory owner+source binding, real immutable-by-capability historical document',{old:privateMemo.revision.hash,current:live.revision.hash,privateAndTeamGrantedToA:true,B:'denied',save:'PERMISSION'});
   await expect(memo(c(),'memo-bot-A',ownerC)).rejects.toThrow('memory owner denied');
   const cachedC=c();const sharedForC=await memo(cachedC,'memo-team-P',ownerC);expect(await read(ownerC,sharedForC.ref)).toBe(V1);
   expect(sharedForC.sourceReadOnly).toBe(true);
   db.sqlite.prepare('UPDATE fixture_attempt SET active=0 WHERE work=?').run('work-C');files.closeScope(ownerC,fileScope({task_id:tc}));
   await expect(read(ownerC,sharedForC.ref)).rejects.toBeDefined();expect(()=>c()).toThrow('unknown/inactive');await expect(memo(cachedC,'memo-team-P',ownerC)).rejects.toThrow('unknown/inactive');
   expect(await read(ownerA,teamMemo.ref)).toBe(V1);
   record('same-team independent third member reads approved team memory, not private memory; its revocation does not revoke A',{taskC:tc,teamSharedHash:sharedForC.revision.hash,privateDenied:true,revokedReadDenied:true,AStillReadable:true});
   // Candidate host revocation invalidates declared scope; old file handles closed, future grants blocked.
   const cachedA=a();const oldScope=scope('work-A','attempt-A');db.sqlite.prepare('UPDATE fixture_attempt SET active=0 WHERE work=?').run('work-A');controllers.get('attempt-A')!.abort(Error('authority withdrawn'));
   files.closeScope(ownerA,fileScope({task_id:ta}));terminal.close(ta);
   await expect(read(ownerA,teamMemo.ref)).rejects.toBeDefined();await expect(browser.execute(oldScope,'tab list',{})).rejects.toBeDefined();
   expect(()=>a()).toThrow('unknown/inactive');await expect(memo(cachedA,'memo-team-P',ownerA)).rejects.toThrow('unknown/inactive');await expect(open(cachedA,ownerA)).rejects.toThrow('unknown/inactive');expect(terminal.activePty(ta)).toBeNull();expect(terminal.activePty(tb)).toBe(pb);expect(await read(ownerB,fb.ref)).toBe(B1);
   record('candidate revocation closes A handles and refuses further A operations; actual B untouched',{file:'old ref invalidated',browser:'run scope canceled',pty:'closed',B:'live'});
   db.sqlite.prepare('UPDATE fixture_attempt SET active=1 WHERE work=?').run('work-A');controllers.delete('attempt-A');rmSync(dirs.A,{recursive:true});
   expect(()=>a()).toThrow('exact task root unavailable; no fallback');expect(()=>scope('work-A','attempt-A')).toThrow('exact task root unavailable');expect(()=>terminal.open(ta)).toThrow('missing actual cwd');
   const unavailable=await files.openScope(ownerA,{kind:'task',taskId:ta});
   expect(unavailable.roots.some(root=>root.source==='task-cwd'&&root.sourceId===ta)).toBe(false);
   expect(unavailable.roots.some(root=>root.path===dirs.P)).toBe(true);
   expect(unavailable.unavailable.some(root=>root.source==='task-cwd'&&root.sourceId===ta)).toBe(true);
   expect(await read(ownerB,fb.ref)).toBe(B1);
   record('actual native scope reports unavailable task root distinct from available registered project root; candidate blocks fallback',{rootMissing:!existsSync(dirs.A),projectFallbackExists:existsSync(join(dirs.P,path)),B:'unaffected'});
   mkdirSync(dirs.A);writeFileSync(join(dirs.A,path),V2);const restored=await open(a(),ownerA);expect(await read(ownerA,restored.ref)).toBe(V2);
   expect(await browser.execute(scope('work-A','attempt-A'),'tab list',{})).toMatchObject({tabs:[{pageId:br.activeId}]});
   const newPty=terminal.open(ta).ptyId;await pwd(newPty,dirs.A);
   const endCounts={task:count('tasks'),run:count('capability_runs'),turn:count('agent_turns'),binding:count('agent_bindings')};
   expect(endCounts).toEqual(startCounts);expect(db.sqlite.pragma('integrity_check',{simple:true})).toBe('ok');
   // Physical maintenance/tamper detection is separate from in-app read-only. No OS sandbox claim.
   writeFileSync(join(dirs.snapshot,path),'fixture changed outside service');
   await expect(memo(a(),'memo-bot-A',ownerA)).rejects.toThrow('historical digest mismatch');
   writeFileSync(join(dirs.snapshot,path),V1);
   const recoveredHistorical=await memo(a(),'memo-bot-A',ownerA);expect(recoveredHistorical.revision.hash).toBe(sha(V1));
   record('candidate verifies historical digest on every mint; an externally changed snapshot is blocked until restored',{changed:'blocked',restoredHash:recoveredHistorical.revision.hash,physicalIsolation:false});
   record('host explicit recovery uses same actual task, opens fresh lease/PTy, tab persists, no Agent launch or run/turn/binding created',{restoredHash:restored.revision.hash,newPty,startCounts,endCounts,integrity:'ok'});
 }finally{vi.unstubAllGlobals();for(const ctl of controllers.values())ctl.abort();terminal.closeAll();if(priorShell===undefined)delete process.env.SHELL;else process.env.SHELL=priorShell;await browser.dispose();files.closeOwner(ownerA);files.closeOwner(ownerB);files.closeOwner(ownerC);await files.watcher.dispose();broker.dispose();db.close();rmSync(base,{recursive:true,force:true});}
},30000);
