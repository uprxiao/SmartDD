
import {GitWorkspaces as PhysicalGitWorkspaces,runWorkspaceCommand as physicalCommand} from '../agent/git-workspaces';
import {openSync as pgOpen,fsyncSync as pgSync,closeSync as pgClose,lstatSync as pgStat} from 'node:fs';
import {createHash as pgHash} from 'node:crypto';
const pgSha=(v:Buffer)=>pgHash('sha256').update(v).digest('hex');
const pgGit=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0'}}).trim();
function pgWrite(path:string,body:unknown){writeFileSync(path,JSON.stringify(body,null,2),{flag:'wx'});const fd=pgOpen(path,'r');try{pgSync(fd);}finally{pgClose(fd);}}
const pgFacts=(repo:string,tree:string,base:string)=>({sourceHead:pgGit(repo,'rev-parse','HEAD'),sourceStatus:pgGit(repo,'status','--porcelain=v1'),head:pgGit(tree,'rev-parse','HEAD'),status:pgGit(tree,'status','--porcelain=v1'),branch:pgGit(tree,'rev-parse','--abbrev-ref','HEAD'),commits:pgGit(tree,'rev-list','--reverse',base+'..HEAD').split('\n').filter(Boolean),fileSha:pgSha(readFileSync(join(tree,'local.txt')))});
it('A061 actual old managed Git commit cut barrier on registered physical worktree',async()=>{
 const mode=process.env.WY_GIT_CUT!;expect(['before','after']).toContain(mode);
 const f=executionFixture({gitFlow:true}),r=f.reserve('one'),child=f.childFor(r.id,f.author),home=join(f.root,'host-home');mkdirSync(home);
 pgGit(f.dir,'init','--initial-branch=main');pgGit(f.dir,'config','user.name','Private fixture');pgGit(f.dir,'config','user.email','fixture@example.invalid');writeFileSync(join(f.dir,'local.txt'),'baseline\n');pgGit(f.dir,'add','local.txt');pgGit(f.dir,'commit','-m','base');const base=pgGit(f.dir,'rev-parse','HEAD');
 let tree:string|undefined;
 const service=new PhysicalGitWorkspaces({store:f.store,home,recoverySafe:async()=>true,command:async(cwd,command,args,timeout,options)=>{
  if(tree&&cwd===tree&&command==='git'&&args[0]==='commit'){
   const result=mode==='after'?await physicalCommand(cwd,command,args,timeout,options):null;if(result)expect(result.code).toBe(0);
   const intent=f.db.prepare("SELECT * FROM agent_intents WHERE task_id=? AND action='child_result_commit'").get(child.taskId) as any;expect(intent.state).toBe('intended');expect(intent.target_ref).toBe(tree);
   const facts=pgFacts(f.dir,tree,base);expect(facts.sourceHead).toBe(base);expect(facts.fileSha).toBe(pgSha(Buffer.from('original unsealed managed output\n')));
   expect(facts.commits.length).toBe(mode==='after'?1:0);expect(facts.status).toBe(mode==='after'?'':'M  local.txt');
   expect(f.db.prepare('SELECT COUNT(*) FROM agent_commit_provenance WHERE intent_id=?').pluck().get(intent.intent_id)).toBe(0);
   const originalPath=join(f.root,'state.sqlite'),p=pgStat(originalPath,{bigint:true});
   pgWrite(process.env.WY_A061_MARKER!,{mode,pid:process.pid,ppid:process.ppid,exe:process.execPath,dbPath:originalPath,root:f.root,physical:{device:String(p.dev),inode:String(p.ino)},repo:f.dir,tree,home,base,taskId:child.taskId,attemptId:child.agentAttemptId,workAttempt:r.id,workRunId:f.runId,intent,facts,originalGitActualCommandCompleted:mode==='after',actualGitChildReturned:result?.code??null,hostServiceReturnNotYetDelivered:true,qualification:'actual Git & registered Work/actor/attempt DB with controlled role/native precondition only'});
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,30000);throw Error('parent did not kill exact owned worker');
  }
  return physicalCommand(cwd,command,args,timeout,options);
 }});
 const created=await service.create({parentTaskId:f.actor.taskId,childTaskId:child.taskId,projectId:f.scope.projectId,projectName:'Fixture',title:'managed-author',cwd:f.dir});expect(created).toBeTruthy();tree=created!.cwd;f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
 expect(f.actors.isManagedTask(child.taskId)).toBe(true);writeFileSync(join(tree,'local.txt'),'original unsealed managed output\n');await service.finalize(child.taskId,child.agentAttemptId,'old managed child');throw Error('expected actual commit barrier not reached');
},45000);
it('A061 exact old managed Git intent recovered without making any new Git effect',async()=>{
 const old=JSON.parse(readFileSync(process.env.WY_A061_MARKER!,'utf8')),resultPath=process.env.WY_A061_SUCCESSOR!,p=pgStat(old.dbPath,{bigint:true});expect(old.pid).not.toBe(process.pid);expect({device:String(p.dev),inode:String(p.ino)}).toEqual(old.physical);
 const db=new Database(old.dbPath);dbs.push(db);db.pragma('foreign_keys=ON');const store=new AgentStore(db);expect(pgFacts(old.repo,old.tree,old.base)).toEqual(old.facts);
 expect(db.prepare('SELECT 1 FROM bot_work_actor_bindings WHERE task_id=?').pluck().get(old.taskId)).toBe(1);
 expect(db.prepare('SELECT * FROM agent_intents WHERE intent_id=?').get(old.intent.intent_id)).toEqual(old.intent);
 const actualWrites:{cwd:string;args:readonly string[]}[]=[];
 const service=new PhysicalGitWorkspaces({store,home:old.home,recoverySafe:async()=>true,command:async(cwd,command,args,timeout,options)=>{if(command==='git'&&['add','commit'].includes(args[0]))actualWrites.push({cwd,args:[...args]});return physicalCommand(cwd,command,args,timeout,options);}});
 const counts=()=>Object.fromEntries(['bot_work_runs','bot_execution_attempts','agent_tasks','agent_turns','agent_delegation_attempts'].map(t=>[t,Number(db.prepare('SELECT count(*) FROM '+t).pluck().get())]));const beforeCounts=counts();
 await service.recoverIntents();const intent=db.prepare('SELECT * FROM agent_intents WHERE intent_id=?').get(old.intent.intent_id) as any,after=pgFacts(old.repo,old.tree,old.base),provenance=db.prepare('SELECT * FROM agent_commit_provenance WHERE intent_id=?').all(old.intent.intent_id);
 // Record physical facts before asserting; a legacy reissue can be independently inspected and is retained as a real product red.
 pgWrite(resultPath,{previousPid:old.pid,successorPid:process.pid,mode:old.mode,physical:old.physical,oldFacts:old.facts,after,actualWrites,intent,provenance,beforeCounts,afterCounts:counts(),syntheticNative:true});
 expect(actualWrites).toEqual([]);expect(after).toEqual(old.facts);expect(counts()).toEqual(beforeCounts);
 expect(db.prepare("SELECT count(*) FROM agent_intents WHERE task_id=? AND action='child_result_commit'").pluck().get(old.taskId)).toBe(1);
 if(old.mode==='before'){
  expect(intent.state).toBe('needs_review');expect(JSON.parse(intent.result_json).error).toContain('受管');expect(provenance).toEqual([]);
  await expect(service.finalize(old.taskId,old.attemptId,'would reissue old')).rejects.toThrow(/待核|受管/);
  expect(pgFacts(old.repo,old.tree,old.base)).toEqual(old.facts);expect(actualWrites).toEqual([]);
 }else{
  expect(old.mode).toBe('after');expect(intent.state).toBe('done');expect(provenance).toHaveLength(1);expect(provenance[0]).toMatchObject({commit_sha:old.facts.head,intent_id:old.intent.intent_id,attempt_id:old.attemptId});
  expect(await service.finalize(old.taskId,old.attemptId,'recognized old')).toMatchObject({head:old.facts.head,base:old.base,commits:old.facts.commits,files:['local.txt']});
  expect(actualWrites).toEqual([]);expect(pgFacts(old.repo,old.tree,old.base)).toEqual(old.facts);
 }
 await service.recoverIntents();expect(actualWrites).toEqual([]);expect(pgFacts(old.repo,old.tree,old.base)).toEqual(old.facts);
},20000);
