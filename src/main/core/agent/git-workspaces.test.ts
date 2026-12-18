import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { afterEach, expect, it } from 'vitest';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from './agent-store';
import { GitWorkspaces, runWorkspaceCommand } from './git-workspaces';
import {observeRegisteredWorkspaceRemoved,retainedObjectsStillExact,workspaceRetainsCommit} from './registered-workspace-cleanup';
const clean: (() => void)[] = []; afterEach(() => clean.splice(0).forEach(f => f()));
async function fixture() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'm14-git-'))), root = join(base, 'work'), home = join(base, 'home'); mkdirSync(root); mkdirSync(home);
  const db = new Database(':memory:'); db.pragma('foreign_keys=ON'); runBundledMigrations(db); const store = new AgentStore(db);
  clean.push(() => { db.close(); rmSync(base, { recursive: true, force: true }); });
  const g = async (...args: string[]) => { const r = await runWorkspaceCommand(root, 'git', args); if (r.code) throw Error(r.stderr); return r.stdout.trim(); };
  await g('init', '-q', '-b', 'main'); await g('config', 'user.name', 'Fixture'); await g('config', 'user.email', 'fixture@example.invalid'); writeFileSync(join(root, 'a.txt'), 'base\n'); await g('add', '-A'); await g('commit', '-qm', 'base');
  const task = (title: string) => store.createTask({ projectId: null, dirId: null, cwd: root, title, selection: { driverId: 'codex-app-server', profileId: 'fixture', tier: 'ask' } });
  const parent = task('parent'), child = task('child'), service = new GitWorkspaces({ store, home, recoverySafe: async () => true });
  const create = (title = 'child', cwd = root, childTaskId = child) => service.create({ parentTaskId: parent, childTaskId, cwd, title, projectName: '中文 Project name', projectId: 'abcdef-project' });
  return { base, root, home, db, store, parent, child, task, service, g, create };
}
it.each(['status','head','moved','repeated','git-error'] as const)('A053 rechecks only interrupted managed Git snapshot reads (%s)',async mode=>{
  const f=await fixture();
  const repo=(await f.service.detect(f.root))!;
  const head=await f.g('rev-parse','HEAD');
  writeFileSync(join(f.root,'pending.txt'),'uncommitted');
  const calls:string[]=[];
  const service=new GitWorkspaces({store:f.store,home:f.home,command:async(cwd,command,args,timeout,options)=>{
    expect(options?.strictLocalGit).toBe(true);
    const kind=args.includes('status')?'status':'head';
    if(kind==='status')expect(args).toContain('--no-optional-locks');
    else expect(args.slice(-2)).toEqual(['rev-parse','HEAD']);
    calls.push(kind);
    if(mode==='moved'&&calls.length===3)await f.g('commit','--allow-empty','-qm','changed');
    if((mode==='head'&&calls.length===1)||(mode!=='head'&&kind==='status'&&(calls.length===2||mode==='repeated')))
      return {code:mode==='git-error'?128:-1,stdout:'partial',stderr:''};
    return runWorkspaceCommand(cwd,command,args,timeout,options);
  }});
  const snapshot=service.sourceSnapshot(repo,true);
  if(mode==='head'||mode==='status')await expect(snapshot).resolves.toEqual({baseCommit:head,uncommittedFiles:1});
  else await expect(snapshot).rejects.toThrow(mode==='moved'?'当前 Git 提交已变化':mode==='git-error'?'返回码 128':'返回码 -1');
  expect(calls).toEqual(mode==='head'?['head','head','status']:mode==='git-error'?['head','status']:mode==='moved'?['head','status','head']:['head','status','head','status']);
});
it.each([true,false])('A053 refuses a replaced root and leaves ordinary reads single-shot (managed=%s)',async managed=>{
  const f=await fixture();
  const repo=(await f.service.detect(f.root))!;
  let calls=0;
  const service=new GitWorkspaces({store:f.store,home:f.home,command:async()=>{
    calls++;
    renameSync(f.root,join(f.base,'previous-root'));
    mkdirSync(f.root);
    return {code:-1,stdout:'',stderr:''};
  }});
  await expect(service.sourceSnapshot(repo,managed)).rejects.toThrow(managed?'主目录已变化':'返回码 -1');
  expect(calls).toBe(1);
});
it('serializes worktree creation across linked sources without blocking a different repository',async()=>{
  const f=await fixture(),other=await fixture(),linked=join(f.base,'linked');
  await f.g('worktree','add','-qb','linked',linked,'main');
  const firstId=f.child,linkedId=f.task('linked child'),otherId=f.task('other repository child');
  let firstEntered!:()=>void,linkedDetected!:()=>void,releaseFirst!:()=>void;
  const firstMutation=new Promise<void>(resolve=>{firstEntered=resolve;});
  let linkedDiscovery=new Promise<void>(resolve=>{linkedDetected=resolve;});
  const hold=new Promise<void>(resolve=>{releaseFirst=resolve;});
  const mutations:string[]=[];
  const service=new GitWorkspaces({store:f.store,home:f.home,command:async(cwd,command,args,timeout,options)=>{
    if(args[0]==='worktree'&&args[1]==='add'){
      const taskId=options?.taskId??'missing task';
      mutations.push(taskId);
      if(taskId===firstId){firstEntered();await hold;}
    }
    const response=await runWorkspaceCommand(cwd,command,args,timeout,options);
    if(cwd===linked&&args[0]==='rev-parse'&&args[1]==='--abbrev-ref')linkedDetected();
    return response;
  }});
  const create=(id:string,cwd:string)=>service.create({parentTaskId:f.parent,childTaskId:id,cwd,title:id,projectId:id,projectName:'git'});
  const first=create(firstId,f.root);
  const cancelledId=f.task('cancelled creation'),controller=new AbortController();
  let cancelled:Promise<unknown>|undefined;
  let second:ReturnType<typeof create>|undefined;
  let independent:ReturnType<typeof create>|undefined;
  try{
    await Promise.race([firstMutation,first.then(()=>{throw Error('first mutation did not reach the gate');})]);
    cancelled=service.create({parentTaskId:f.parent,childTaskId:cancelledId,cwd:linked,title:'cancelled',
      projectId:cancelledId,projectName:'git',signal:controller.signal}).catch(error=>error);
    await Promise.race([linkedDiscovery,cancelled.then(()=>{throw Error('cancelled checkout missed discovery');})]);
    await new Promise<void>(resolve=>setImmediate(resolve));
    controller.abort(Error('queued creation cancelled'));
    expect(await Promise.race([cancelled,new Promise(resolve=>setImmediate(()=>resolve('waiting')))])).toBe(controller.signal.reason);
    expect(service.workspace(cancelledId)).toBeUndefined();
    linkedDiscovery=new Promise<void>(resolve=>{linkedDetected=resolve;});
    second=create(linkedId,linked);
    independent=create(otherId,other.root);
    await Promise.all([Promise.race([linkedDiscovery,second.then(()=>{throw Error('linked source discovery did not run');})]),independent]);
    expect(mutations).toEqual([firstId,otherId]);
  }finally{
    releaseFirst();
    await Promise.allSettled([first,cancelled,second,independent]);
  }
  const landed=await Promise.all([first,second,independent]);
  expect(mutations).toEqual([firstId,otherId,linkedId]);
  expect(landed.map(workspace=>workspace?.workspace.state)).toEqual(['ready','ready','ready']);
});
it('A053 keeps a second linked integration out of read-tree until the first ref update finishes',async()=>{
  const f=await fixture(),linked=join(f.base,'linked'),base=await f.g('rev-parse','HEAD');
  await f.g('worktree','add','-qb','linked',linked,base);
  const prepare=async(label:string,cwd:string)=>{
    const parent=f.task('lead '+label),child=f.task('integrator '+label);
    const {workspace}=(await f.service.create({parentTaskId:parent,childTaskId:child,cwd,title:label,projectId:label,projectName:label}))!;
    f.db.prepare(`INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,target_json,access,request_key,delivery_state,created_at,updated_at)
      VALUES(?,?,?,?,'write',?,'running',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`).run(randomUUID(),parent,child,JSON.stringify({managed:true}),randomUUID());
    const file=label+'.txt';
    writeFileSync(join(cwd,file),label);
    await f.g('-C',cwd,'add',file);
    await f.g('-C',cwd,'commit','-qm',label);
    const after=await f.g('-C',cwd,'rev-parse','HEAD');
    return {workspace,file,input:{taskId:child,workspaceId:workspace.workspace_id,before:base,after,operationId:randomUUID(),authorize:()=>{}}};
  };
  const middle=join(f.base,'middle');
  await f.g('worktree','add','-qb','middle',middle,base);
  const a=await prepare('first',f.root),b=await prepare('second',linked),cancelled=await prepare('cancelled',middle);
  expect(a.workspace.repo_root).not.toBe(b.workspace.repo_root);
  let reached!:()=>void,resume!:()=>void;
  const atRef=new Promise<void>(resolve=>{reached=resolve;});
  const hold=new Promise<void>(resolve=>{resume=resolve;});
  const trace:string[]=[];
  const git=new GitWorkspaces({store:f.store,home:f.home,command:async(cwd,command,args,timeout,options)=>{
    const first=cwd===a.workspace.path;
    if(cwd===cancelled.workspace.path)trace.push('cancelled command');
    if(first&&args.includes('update-ref')){reached();await hold;}
    if(!first&&args.includes('merge-base'))trace.push('second ancestry check');
    if(!first&&args.includes('read-tree'))trace.push('second read-tree');
    const result=await runWorkspaceCommand(cwd,command,args,timeout,options);
    if(first&&args.includes('update-ref')&&result.code===0)trace.push('first ref updated');
    return result;
  }});
  const first=git.applyManagedFastForward(a.input);
  const controller=new AbortController(),reason=Error('queued integration cancelled');
  let cancellation:Promise<unknown>|undefined;
  let second:ReturnType<typeof git.applyManagedFastForward>|undefined;
  try{
    await Promise.race([atRef,first.then(()=>{throw Error('first integration missed update-ref');})]);
    cancellation=git.applyManagedFastForward({...cancelled.input,signal:controller.signal}).catch(error=>error);
    second=git.applyManagedFastForward(b.input);
    controller.abort(reason);
    // Cancellation must settle while the first update is still held. The
    // successor must continue to wait for that update, not the cancelled one.
    expect(await Promise.race([cancellation,new Promise(resolve=>setImmediate(()=>resolve('waiting')))])).toBe(reason);
    expect(await f.g('-C',b.workspace.path,'rev-parse','HEAD')).toBe(base);
    expect(trace).toEqual([]);
    expect(existsSync(join(b.workspace.path,b.file))).toBe(false);
  }finally{
    resume();
    await Promise.allSettled([first,cancellation,second]);
  }
  const [left,right]=await Promise.all([first,second]);
  expect(right?.common).toEqual(left.common);
  expect(trace).toEqual(['first ref updated','second ancestry check','second read-tree']);
  expect(await f.g('-C',cancelled.workspace.path,'rev-parse','HEAD')).toBe(base);
  expect(await f.g('-C',cancelled.workspace.path,'status','--porcelain')).toBe('');
  for(const [own,other] of [[a,b],[b,a]] as const){
    expect(await f.g('-C',own.workspace.path,'rev-parse','HEAD')).toBe(own.input.after);
    expect(await f.g('-C',own.workspace.path,'status','--porcelain')).toBe('');
    expect(existsSync(join(own.workspace.path,own.file))).toBe(true);
    expect(existsSync(join(own.workspace.path,other.file))).toBe(false);
  }
},30_000);
it('A047 only removes an explicitly confirmed clean synthetic registered checkout, retaining branch, commits and independent work',async()=>{
  const f=await fixture(),first=(await f.create('confirmed original'))!,second=(await f.create('independent original',f.root,f.task('other')))!;
  const a=first.workspace.path,b=second.workspace.path,gitAt=async(cwd:string,...args:string[])=>{
    const r=await runWorkspaceCommand(cwd,'git',args);expect(r.code,r.stderr).toBe(0);return r.stdout.trim();
  };
  writeFileSync(join(a,'.gitignore'),'fixture-generated\n');writeFileSync(join(a,'actual.txt'),'original sealed text\n');
  await gitAt(a,'add','-A');await gitAt(a,'commit','-qm','original private artifact');
  const expected=f.service.inspectConfirmedRemoval(first.workspace.workspace_id);
  expect(expected.head).toBe(await gitAt(a,'rev-parse','HEAD'));
  expect(workspaceRetainsCommit(expected,expected.base)).toBe(true);expect(workspaceRetainsCommit(expected,expected.head)).toBe(true);
  expect(observeRegisteredWorkspaceRemoved(expected)).toBe(false);
  await f.g('config','filter.fixture.required','true');
  expect(()=>f.service.inspectConfirmedRemoval(first.workspace.workspace_id)).toThrow('内容过滤辅助程序');
  await f.g('config','--unset','filter.fixture.required'); // benign config in this private test repository only
  writeFileSync(join(a,'fixture-generated'),'still retained until explicitly removed from the test fixture');
  expect(()=>f.service.inspectConfirmedRemoval(first.workspace.workspace_id)).toThrow('忽略文件');
  unlinkSync(join(a,'fixture-generated')); // only our own just-created synthetic file
  writeFileSync(join(f.root,'a.txt'),'uncommitted user sentinel in private test project\n');
  writeFileSync(join(f.root,'local-private-sentinel.txt'),'untracked independent test source\n');
  writeFileSync(join(b,'independent.txt'),'independent commits may advance\n');await gitAt(b,'add','independent.txt');await gitAt(b,'commit','-qm','independent private change');
  const mainHead=await f.g('rev-parse','HEAD'),otherHead=await gitAt(b,'rev-parse','HEAD');
  expect(f.service.inspectConfirmedRemoval(first.workspace.workspace_id)).toEqual(expected);
  let confirmation=0;
  await expect(f.service.removeConfirmedCheckout(expected,()=>{throw Error('user has not confirmed');})).rejects.toThrow('user has not confirmed');
  expect(existsSync(a)).toBe(true);expect(confirmation).toBe(0);
  await expect(f.service.removeConfirmedCheckout(expected,()=>{confirmation++;})).resolves.toMatchObject({removed:true,workspaceId:expected.workspaceId});
  expect(confirmation).toBe(1);expect(existsSync(a)).toBe(false);expect(observeRegisteredWorkspaceRemoved(expected)).toBe(true);
  expect(retainedObjectsStillExact(expected)).toBe(true);expect(await f.g('rev-parse',expected.branch)).toBe(expected.head);
  expect(await f.g('show',expected.head+':actual.txt')).toBe('original sealed text');
  expect(await f.g('rev-parse','HEAD')).toBe(mainHead);expect(await gitAt(b,'rev-parse','HEAD')).toBe(otherHead);
  expect(readFileSync(join(f.root,'a.txt'),'utf8')).toBe('uncommitted user sentinel in private test project\n');
  expect(readFileSync(join(f.root,'local-private-sentinel.txt'),'utf8')).toBe('untracked independent test source\n');
  expect(readFileSync(join(b,'independent.txt'),'utf8')).toBe('independent commits may advance\n');
  // The lower physical effect cannot invent the Work-level archive receipt.
  expect(f.service.workspace(f.child)?.state).toBe('ready');
},30000);
it('A66: maps a subdirectory, keeps dirty files on the original branch, uses lowercase unique branches and never pushes', async () => {
  const f = await fixture(); mkdirSync(join(f.root, 'packages/web'), { recursive: true }); writeFileSync(join(f.root, 'packages/web/app.txt'), 'app'); const before = await f.g('rev-parse', 'HEAD');
  const first = (await f.create('Add Feature', join(f.root, 'packages/web')))!;
  expect(first.cwd).toBe(join(first.workspace.path, 'packages/web')); expect(first.workspace.branch).toBe('main_willyou_add-feature'); expect(first.workspace.path).not.toMatch(/\s/);
  expect(await f.g('rev-parse', 'HEAD')).toBe(before);
  expect(first.workspace.base_commit).toBe(before);
  expect(existsSync(join(first.cwd,'app.txt'))).toBe(false);
  expect(f.db.prepare("SELECT * FROM agent_intents WHERE action='auto_commit'").all()).toEqual([]);
  const again = await f.create('Add Feature', f.root, f.task('another')); expect(again!.workspace.branch).toBe('main_willyou_add-feature-2');
});
it('A027/A103: rejects a same-path replacement of an already prepared native checkout', async () => {
  const f = await fixture(), created = (await f.create())!, path = created.workspace.path;
  const original = join(f.base, 'saved-original-checkout');
  renameSync(path, original);
  cpSync(original, path, { recursive: true });
  expect(statSync(path).ino).not.toBe(statSync(original).ino);
  const head = await runWorkspaceCommand(path, 'git', ['rev-parse', '--verify', 'HEAD']);
  expect(head.code).toBe(0);
  expect(head.stdout.trim()).toBe(created.workspace.base_commit);
  await expect(f.create()).rejects.toThrow('工作副本物理身份');
  rmSync(path, { recursive: true });
  renameSync(original, path);
  await expect(f.create()).resolves.toMatchObject({ workspace: { workspace_id: created.workspace.workspace_id } });
});
it('A66: recorded worktree intent is reconciled without recreating it; exact commit recovery requires matching the expected parent', async () => {
  const f = await fixture(); writeFileSync(join(f.root, 'dirty.txt'), 'dirty'); const created = (await f.create())!;
  const head = await f.g('rev-parse', 'HEAD');
  f.db.prepare("UPDATE agent_intents SET state='intended'").run(); f.db.prepare('DELETE FROM agent_commit_provenance').run(); f.db.prepare("UPDATE agent_workspaces SET state='preparing' WHERE child_task_id=?").run(f.child);
  await f.service.recoverIntents(); expect(await f.g('rev-parse', 'HEAD')).toBe(head); expect(f.service.workspace(f.child)?.state).toBe('ready'); expect(f.db.prepare('SELECT COUNT(*) AS n FROM agent_commit_provenance').get()).toEqual({ n: 0 });
  const intent = f.db.prepare("SELECT intent_id FROM agent_intents WHERE action='worktree_add'").get() as { intent_id: string };
  f.db.prepare("UPDATE agent_intents SET state='intended',target_ref=? WHERE intent_id=?").run('f'.repeat(40), intent.intent_id); await f.service.recoverIntents();
  expect(f.db.prepare('SELECT state FROM agent_intents WHERE intent_id=?').get(intent.intent_id)).toEqual({ state: 'needs_review' }); expect(created.workspace.path).toBe(f.service.workspace(f.child)?.path);
});
it('A67: unrelated same-title commits fail, ancestor merge and patch-equivalent cherry-pick pass, in-progress state is resolved through Git', async () => {
  const f = await fixture(), base = await f.g('rev-parse', 'HEAD');
  await f.g('checkout', '-qb', 'child'); writeFileSync(join(f.root, 'child.txt'), 'child\n'); await f.g('add', '-A'); await f.g('commit', '-qm', 'same title'); const child = await f.g('rev-parse', 'HEAD');
  await f.g('checkout', '-q', 'main'); writeFileSync(join(f.root, 'other.txt'), 'other\n'); await f.g('add', '-A'); await f.g('commit', '-qm', 'same title');
  const range = { branch: 'child', base, commits: [child], files: ['child.txt'] };
  expect((await f.service.checkMerge(f.root, range, 'main')).pass).toBe(false);
  await f.g('cherry-pick', child); expect((await f.service.checkMerge(f.root, range, 'main')).pass).toBe(true);
  const status = await f.g('rev-parse', '--git-path', 'MERGE_HEAD'); writeFileSync(join(f.root, status), child + '\n');
  expect((await f.service.checkMerge(f.root, range, 'main')).inProgress).toContain('MERGE_HEAD');
});
it('A67: a resolved -x pick proves provenance while unfinished linked-worktree cherry-pick and marker/branch errors fail closed', async () => {
  const f = await fixture(), base = await f.g('rev-parse', 'HEAD');
  await f.g('checkout', '-qb', 'child'); writeFileSync(join(f.root, 'a.txt'), 'child\n'); await f.g('commit', '-qam', 'child'); const h = await f.g('rev-parse', 'HEAD');
  await f.g('checkout', '-q', 'main'); writeFileSync(join(f.root, 'a.txt'), 'main\n'); await f.g('commit', '-qam', 'main');
  const linked = join(f.base, 'linked'); await f.g('worktree', 'add', '-b', 'linked', linked, 'main');
  await runWorkspaceCommand(linked, 'git', ['cherry-pick', '-x', h]); writeFileSync(join(linked, 'a.txt'), 'main\nchild\n'); await runWorkspaceCommand(linked, 'git', ['add', 'a.txt']);
  const range = { branch: 'child', base, commits: [h], files: ['a.txt'] };
  expect((await f.service.checkMerge(linked, range, 'linked')).inProgress).toContain('CHERRY_PICK_HEAD');
  const continued = await runWorkspaceCommand(linked, 'git', ['-c', 'core.editor=true', 'cherry-pick', '--continue']); expect(continued.code).toBe(0);
  expect((await f.service.checkMerge(linked, range, 'linked')).pass).toBe(true);
  writeFileSync(join(linked, 'a.txt'), '<<<<<<< HEAD\nmain\n>>>>>>> child\n'); expect((await f.service.checkMerge(linked, range, 'linked')).pass).toBe(false);
  expect((await f.service.checkMerge(linked, range, 'wrong')).branchOk).toBe(false);
});
it('A67: read-only verification uses saved commit identity and literal unicode/glob paths even when the branch later moved',async()=>{
 const f=await fixture(), base=await f.g('rev-parse','HEAD'),name='中文 [literal] 文件.txt';
 await f.g('checkout','-qb','child');writeFileSync(join(f.root,name),'child\n');await f.g('add','-A');await f.g('commit','-qm','child');
 const h=await f.g('rev-parse','HEAD');
 await f.g('checkout','-q','main');await f.g('cherry-pick',h);
 const range={branch:'child',base,head:h,commits:[h],files:['legacy quoted path']};
 await f.g('branch','-D','child');
 const before=await f.g('rev-parse','HEAD');
 expect(await f.service.checkMerge(f.root,range,'main',f.root)).toMatchObject({pass:true,checkedHead:before});
 writeFileSync(join(f.root,name),'<<<<<<< HEAD\nchild\n>>>>>>> conflict\n');
 expect(await f.service.checkMerge(f.root,range,'main',f.root)).toMatchObject({pass:false,conflictMarkers:expect.stringContaining('<<<<<<< HEAD')});
 expect(await f.g('rev-parse','HEAD')).toBe(before);
 expect(readFileSync(join(f.root,name),'utf8')).toContain('>>>>>>> conflict');
 expect(await f.service.checkMerge(f.root,range,'main',f.home)).toMatchObject({pass:false,error:expect.stringContaining('仓库已变化')});
});
it('A67: a moving parent HEAD invalidates verification of the earlier snapshot',async()=>{
 const f=await fixture(),base=await f.g('rev-parse','HEAD');
 await f.g('checkout','-qb','child');writeFileSync(join(f.root,'child.txt'),'child\n');await f.g('add','-A');await f.g('commit','-qm','child');
 const h=await f.g('rev-parse','HEAD');await f.g('checkout','-q','main');await f.g('cherry-pick',h);
 const start=await f.g('rev-parse','HEAD');
 let moved=false;
 const service=new GitWorkspaces({store:f.store,home:f.home,command:async(cwd,command,args,timeout,options)=>{
  if(!moved&&args[0]==='cherry'){
   moved=true;writeFileSync(join(f.root,'fixture-parent-change.txt'),'separate parent operation\n');
   await f.g('add','fixture-parent-change.txt');await f.g('commit','-qm','separate fixture operation');
  }
  return runWorkspaceCommand(cwd,command,args,timeout,options);
 }});
 expect(await service.checkMerge(f.root,{branch:'child',base,head:h,commits:[h],files:['child.txt']},'main',f.root)).toMatchObject({pass:false,checkedHead:start,error:expect.stringContaining('父分支已变化')});
 expect(moved).toBe(true);expect(await f.g('rev-parse','HEAD')).not.toBe(start);
 expect(await f.g('status','--porcelain')).toBe('');
});
it('A66: dependency selection honors mapped cwd then repository root; failed install is recorded and does not hide the worktree', async () => {
  const f = await fixture(); mkdirSync(join(f.root, 'packages/web'), { recursive: true }); writeFileSync(join(f.root, 'packages/web/package-lock.json'), '{}'); writeFileSync(join(f.root, 'pnpm-lock.yaml'), 'lockfileVersion: 9');
  await f.g('add','-A');await f.g('commit','-qm','dependency fixture');
  const calls: unknown[] = [];
  const service = new GitWorkspaces({ store: f.store, home: f.home, dependencyTimeoutMs: 50, command: async (cwd, command, args, timeout) => { if (command === 'git') return runWorkspaceCommand(cwd, command, args, timeout); calls.push({ cwd, command, args, timeout }); return { stdout: '', stderr: 'fixture install timeout', code: -1 }; } });
  const created = (await service.create({ parentTaskId: f.parent, childTaskId: f.child, cwd: join(f.root, 'packages/web'), projectName: 'test', projectId: 'abcdef', title: 'deps' }))!;
  expect(calls).toEqual([{ cwd: created.cwd, command: 'npm', args: ['ci'], timeout: 50 }]); expect(JSON.parse(created.workspace.deps_result!)).toMatchObject({ state: 'failed', code: -1 }); expect(created.workspace.state).toBe('ready');
});
it('A66: the actual installer materializes a local dependency inside the new worktree, with an isolated offline cache', async()=>{
 const f=await fixture(),names=['npm_config_cache','npm_config_offline','npm_config_audit','npm_config_fund','npm_config_update_notifier'] as const,old=Object.fromEntries(names.map(n=>[n,process.env[n]]));
 try{
  process.env.npm_config_cache=join(f.base,'npm-cache');process.env.npm_config_offline='true';process.env.npm_config_audit='false';process.env.npm_config_fund='false';process.env.npm_config_update_notifier='false';
  mkdirSync(join(f.root,'tiny'));writeFileSync(join(f.root,'tiny/package.json'),JSON.stringify({name:'tiny-fixture',version:'1.0.0',main:'index.js'}));writeFileSync(join(f.root,'tiny/index.js'),'module.exports="LOCAL_DEPENDENCY";\n');
  writeFileSync(join(f.root,'package.json'),JSON.stringify({name:'workspace-fixture',version:'1.0.0',dependencies:{'tiny-fixture':'file:./tiny'}}));
  const lock=await runWorkspaceCommand(f.root,'npm',['install','--package-lock-only','--ignore-scripts','--offline','--no-audit'],20_000);expect(lock.code,lock.stderr).toBe(0);
  await f.g('add','-A');await f.g('commit','-qm','local dependency fixture');
  const created=await f.service.create({parentTaskId:f.parent,childTaskId:f.child,cwd:f.root,title:'dependency fixture',projectId:'p',projectName:'project'});
  expect(JSON.parse(created!.workspace.deps_result!).state).toBe('installed');expect(readFileSync(join(created!.cwd,'node_modules/tiny-fixture/index.js'),'utf8')).toContain('LOCAL_DEPENDENCY');
 }finally{for(const name of names)if(old[name]===undefined)delete process.env[name];else process.env[name]=old[name];}
},30_000);

it.each([
  {scenario:'transient interruption',codes:[-1],checks:2,error:null},
  {scenario:'persistent interruption',codes:[-1,-1],checks:2,error:/祖先关系未核实.*-1/},
  {scenario:'Git failure',codes:[128],checks:1,error:/祖先关系未核实.*128/},
  {scenario:'unrelated history',codes:[],checks:1,error:/无法从原基线快进/},
  {scenario:'cancelled',codes:[-1],checks:1,error:/cancelled/},
  {scenario:'authorization withdrawn',codes:[-1],checks:1,error:/withdrawn/},
])('A037 ancestry check handles $scenario before any integration write',async({scenario,codes,checks,error})=>{
  const f=await fixture(),before=await f.g('rev-parse','HEAD'),{workspace}=(await f.create())!;
  f.db.prepare(`INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,target_json,access,request_key,delivery_state,created_at,updated_at)
    VALUES(?,?,?,?,'write',?,'running',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`).run(randomUUID(),f.parent,f.child,JSON.stringify({managed:true}),randomUUID());
  if(scenario==='unrelated history')await f.g('checkout','--orphan','other');
  for(const label of ['first','second']){
    writeFileSync(join(f.root,'a.txt'),label);
    await f.g('commit','-qam',label);
  }
  const after=await f.g('rev-parse','HEAD'),controller=new AbortController(),writes:string[]=[];
  let count=0;
  const service=new GitWorkspaces({store:f.store,home:f.home,command:async(cwd,command,args,timeout,options)=>{
    if(args.includes('merge-base')){
      expect(args.slice(-3)).toEqual(['--is-ancestor',before,after]);
      const code=codes[count++];
      if(scenario==='cancelled')controller.abort(Error('cancelled'));
      if(code!==undefined)return {code,stdout:'',stderr:'fixture error'};
    }
    for(const op of ['read-tree','update-ref'])if(args.includes(op))writes.push(op);
    return runWorkspaceCommand(cwd,command,args,timeout,options);
  }});
  const result=service.applyManagedFastForward({taskId:f.child,workspaceId:workspace.workspace_id,before,after,
    operationId:randomUUID(),signal:controller.signal,authorize:()=>{if(scenario==='authorization withdrawn')throw Error('withdrawn');}});
  if(error)await expect(result).rejects.toThrow(error);
  else await expect(result).resolves.toMatchObject({before,after});
  expect(count).toBe(checks);
  expect(writes).toEqual(error?[]:['read-tree','update-ref']);
  expect(await f.g('-C',workspace.path,'rev-parse','HEAD')).toBe(error?before:after);
  expect(readFileSync(join(workspace.path,'a.txt'),'utf8')).toBe(error?'base\n':'second');
});

it.each([
  {scenario:'interrupted once',reads:2,error:null},
  {scenario:'interrupted twice',reads:2,error:/候选快照.*-1/},
  {scenario:'Git failure',reads:1,error:/候选快照.*128/},
  {scenario:'truncated',reads:1,error:/候选快照/},
  {scenario:'gitlink',reads:1,error:/子模块/},
  {scenario:'cancelled',reads:1,error:/cancelled/},
  {scenario:'withdrawn',reads:1,error:/withdrawn/},
  {scenario:'changed checkout',reads:1,error:/工作副本|未提交/},
])('A053 snapshot read handles $scenario before integration writes',async({scenario,reads,error})=>{
  const f=await fixture(),before=await f.g('rev-parse','HEAD'),{workspace}=(await f.create())!;
  f.db.prepare(`INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,target_json,access,request_key,delivery_state,created_at,updated_at)
    VALUES(?,?,?,?,'write',?,'running',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`).run(randomUUID(),f.parent,f.child,JSON.stringify({managed:true}),randomUUID());
  writeFileSync(join(f.root,'a.txt'),'updated');
  await f.g('commit','-qam','candidate');
  const after=await f.g('rev-parse','HEAD'),controller=new AbortController(),writes:string[]=[];
  let count=0,authorized=0;
  const service=new GitWorkspaces({store:f.store,home:f.home,command:async(cwd,command,args,timeout,options)=>{
    if(args.includes('ls-tree')){
      expect(args.slice(-4)).toEqual(['ls-tree','-r','-z',after]);
      expect(options?.strictLocalGit).toBe(true);
      if(++count===1||scenario==='interrupted twice'){
        if(scenario==='cancelled')controller.abort(Error('cancelled'));
        if(scenario==='changed checkout')writeFileSync(join(workspace.path,'a.txt'),'local');
        if(scenario==='Git failure')return {code:128,stdout:'',stderr:'failed'};
        if(scenario==='truncated')return {code:0,stdout:'100644 blob '+after+'\ta.txt',stderr:''};
        if(scenario==='gitlink')return {code:0,stdout:'160000 commit '+after+'\tmodule\0',stderr:''};
        return {code:-1,stdout:'partial',stderr:'interrupted'};
      }
      expect(authorized).toBe(1);
    }
    for(const op of ['read-tree','update-ref'])if(args.includes(op))writes.push(op);
    return runWorkspaceCommand(cwd,command,args,timeout,options);
  }});
  const result=service.applyManagedFastForward({taskId:f.child,workspaceId:workspace.workspace_id,before,after,
    operationId:randomUUID(),signal:controller.signal,authorize:()=>{authorized++;if(scenario==='withdrawn')throw Error('withdrawn');}});
  if(error)await expect(result).rejects.toThrow(error);
  else await expect(result).resolves.toMatchObject({before,after});
  expect(count).toBe(reads);
  expect(writes).toEqual(error?[]:['read-tree','update-ref']);
  expect(await f.g('-C',workspace.path,'rev-parse','HEAD')).toBe(error?before:after);
  expect(readFileSync(join(workspace.path,'a.txt'),'utf8')).toBe(scenario==='changed checkout'?'local':error?'base\n':'updated');
});
