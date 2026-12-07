import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach,beforeEach,expect,it } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import * as schema from '../../db/schema';
import { CapabilityRegistryService, type CapabilityScanContext } from './capability-registry';
import { discoverCapabilities } from './discovery';
import { SkillProjectionService, type SkillProjectionInput } from './skill-projection';
import { capabilityScanContexts } from './scan-contexts';
let root:string,sqlite:Database.Database,registry:CapabilityRegistryService,projection:SkillProjectionService,contexts:CapabilityScanContext[],input:SkillProjectionInput;
const file=(path:string,content:string)=>{mkdirSync(dirname(path),{recursive:true});writeFileSync(path,content);return path;};
const skill=(name:string,project=false)=>file(join(root,project?'project':'home', '.claude/skills',name,'SKILL.md'),`---\nname: ${name}\ndescription: public fixture\n---\nVERSION1`);
const git=(cwd:string,...args:string[])=>{const r=spawnSync('git',['-C',cwd,...args],{encoding:'utf8',env:{PATH:process.env.PATH,HOME:root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}});if(r.status!==0)throw Error(r.stderr);return r.stdout.trim();};
beforeEach(()=>{root=realpathSync(mkdtempSync(join(tmpdir(),'m13-project-')));sqlite=new Database(':memory:');runBundledMigrations(sqlite);const db=drizzle(sqlite,{schema});mkdirSync(join(root,'project'),{recursive:true});contexts=[{runner:'claude',home:join(root,'home'),stateRoot:join(root,'home/.claude'),cwd:join(root,'project'),projectRoot:join(root,'project'),path:''}];registry=new CapabilityRegistryService(db,()=>contexts,()=>Date.now(),{revoke:id=>projection.revoke(id),afterScan:()=>projection.reconcileSources()});projection=new SkillProjectionService(db,registry);input={runner:'codex',home:join(root,'home'),stateRoot:join(root,'home/.codex'),cwd:join(root,'project'),runRoot:join(root,'runs/a'),nativeLogin:false};});
afterEach(()=>{sqlite.close();rmSync(root,{recursive:true,force:true});});
it('M16 A43 unassociated scope at the same physical cwd selects only adopted user skills instead of project skills',()=>{
  const global=skill('global-fixture'),project=skill('project-fixture',true);registry.scan();registry.adoptAll();
  const scoped=projection.prepare({...input,runner:'claude',globalOnly:true,runRoot:join(root,'runs/standalone')});
  expect(scoped.references.map(r=>r.name)).toEqual(['global-fixture']);expect(realpathSync(scoped.references[0].path)).toBe(global);
  const related=projection.prepare({...input,runner:'claude',runRoot:join(root,'runs/project')});
  expect(related.references.map(r=>r.name).sort()).toEqual(['global-fixture','project-fixture']);expect(realpathSync(related.references.find(r=>r.name==='project-fixture')!.path)).toBe(project);
});
it('discovers Antigravity Skills and keeps the adopted project Skill scoped across executors', () => {
  const home = join(root, 'home');
  const project = join(root, 'project');
  const other = join(root, 'other');
  const agyUser = file(join(home, '.gemini/config/skills/agy-personal/SKILL.md'), '---\nname: agy-personal\ndescription: Personal fixture\n---\n');
  const agyProject = file(join(project, '.agent/skills/agy-project/SKILL.md'), '---\nname: agy-project\ndescription: Project fixture\n---\n');
  const claudeUser = skill('shared-claude');
  contexts = capabilityScanContexts(home, {}, [], [project, other]);

  expect(registry.scan().items).toEqual(expect.arrayContaining([
    expect.objectContaining({ runner: 'antigravity', sourcePath: agyUser, projectRoot: null, status: 'new' }),
    expect.objectContaining({ runner: 'antigravity', sourcePath: agyProject, projectRoot: project, status: 'new' }),
  ]));
  registry.adoptAll();
  const agy = { ...input, runner: 'antigravity', stateRoot: join(root, 'agy-private') };
  const first = projection.prepare(agy);
  const second = projection.prepare({ ...agy, cwd: other, runRoot: join(root, 'runs/b') });
  expect(first.privateRoots.map(item => item.name).sort()).toEqual(['agy-personal', 'agy-project', 'shared-claude']);
  expect(second.privateRoots.map(item => item.name).sort()).toEqual(['agy-personal', 'shared-claude']);
  expect(realpathSync(join(first.privateRoots.find(item => item.name === 'agy-project')!.path, 'SKILL.md'))).toBe(agyProject);
  expect(second.privateRoots.every(item => item.path.startsWith(join(root, 'runs/b') + '/'))).toBe(true);
  expect(registry.selected(other).map(item => item.sourcePath)).toEqual(expect.arrayContaining([agyUser, claudeUser]));
  expect(registry.selected(other).some(item => item.sourcePath === agyProject)).toBe(false);
  expect(projection.prepare(input).configured).toHaveLength(3);
});
it('projects a user Skill into Codex without copying and cancellation removes only its owned link',()=>{
  const source=skill('echo');registry.scan();const id=registry.adoptAll().items[0].id;
  expect(projection.prepare(input)).toMatchObject({configured:[id],issues:[]});const target=join(root,'home/.agents/skills/echo/SKILL.md');expect(realpathSync(target)).toBe(realpathSync(source));
  writeFileSync(source,readFileSync(source,'utf8').replace('VERSION1','VERSION2'));expect(readFileSync(target,'utf8')).toContain('VERSION2');
  registry.setManaged(id,false);expect(existsSync(dirname(target))).toBe(false);expect(readFileSync(source,'utf8')).toContain('VERSION2');
});
it('cleans dangling owned links at next scan and keeps the managed source as missing',()=>{
  const source=skill('gone');registry.scan();registry.adoptAll();projection.prepare(input);rmSync(dirname(source),{recursive:true});
  expect(registry.scan().items[0].status).toBe('missing');expect(existsSync(join(root,'home/.agents/skills/gone'))).toBe(false);
});
it('keeps native launch discovery usable after a projected Skill source vanishes before the next registry scan',()=>{
  const removedSource=skill('a-removed');
  skill('b-current');
  registry.scan();
  registry.adoptAll();
  const stateRoot=join(root,'managed-claude');
  expect(projection.prepare({...input,runner:'claude',stateRoot}).configured).toHaveLength(2);
  rmSync(dirname(removedSource),{recursive:true});

  const details={userSkillConfig:[],plugins:[],issues:[]};
  const found=discoverCapabilities({...contexts[0],stateRoot,details});
  expect(details.issues).toEqual([]);
  expect(found.filter(item=>item.kind==='skill').map(item=>item.name)).toEqual(['b-current']);
  expect(lstatSync(join(stateRoot,'skills/a-removed')).isSymbolicLink()).toBe(true);
});
it('removes an old persistent target when the source CLI disables its Skill, retaining its original file and config',()=>{
  const source=file(join(root,'home/.agents/skills/from-codex/SKILL.md'),'---\nname: from-codex\ndescription: source\n---\n');
  contexts=[{...contexts[0],runner:'codex',stateRoot:join(root,'home/.codex')}];registry.scan();registry.adoptAll();const targetRoot=join(root,'managed-claude');
  expect(projection.prepare({...input,runner:'claude',stateRoot:targetRoot}).configured).toHaveLength(1);expect(existsSync(join(targetRoot,'skills/from-codex/SKILL.md'))).toBe(true);
  const text='[skills]\nconfig=[{path='+JSON.stringify(dirname(source))+',enabled=false}]\n';const config=file(join(root,'home/.codex/config.toml'),text);
  expect(registry.scan().items[0]).toMatchObject({managed:true,status:'invalid',issues:expect.arrayContaining(['source_disabled'])});expect(existsSync(join(targetRoot,'skills/from-codex'))).toBe(false);
  expect(readFileSync(config,'utf8')).toBe(text);expect(readFileSync(source,'utf8')).toContain('description: source');
});
it('does not overwrite or delete a replaced user target, even after cancellation',()=>{
  skill('echo');registry.scan();const id=registry.adoptAll().items[0].id;projection.prepare(input);const target=join(root,'home/.agents/skills/echo');rmSync(target);file(join(target,'USER.md'),'MY_DATA');
  expect(()=>registry.setManaged(id,false)).toThrow(/用户内容/);expect(readFileSync(join(target,'USER.md'),'utf8')).toBe('MY_DATA');expect(registry.list().items[0].managed).toBe(true);
});
it('native-login Claude uses a namespaced per-run plugin and never writes its native directory',()=>{
  file(join(root,'home/.agents/skills/echo/SKILL.md'),'---\nname: echo\ndescription: Codex source\n---\n');contexts.push({...contexts[0],runner:'codex',stateRoot:join(root,'home/.codex')});registry.scan();registry.adoptAll();const result=projection.prepare({...input,runner:'claude',stateRoot:join(root,'home/.claude'),nativeLogin:true});
  expect(result.args).toEqual(['--plugin-dir',join(root,'runs/a/willyou-run')]);expect(JSON.parse(readFileSync(join(root,'runs/a/willyou-run/.claude-plugin/plugin.json'),'utf8')).name).toBe('willyou-run');
  expect(existsSync(join(root,'home/.claude/skills/.willyou-managed.json'))).toBe(false);
});
it('separates simultaneous Claude project plugins and revocation leaves already prepared run intact',()=>{
  skill('project-skill',true);registry.scan();const id=registry.adoptAll().items[0].id;
  const a=projection.prepare({...input,runner:'claude'}),b=projection.prepare({...input,runner:'claude',cwd:join(root,'other'),runRoot:join(root,'runs/b')});expect(a.configured).toEqual([id]);expect(b.configured).toEqual([]);
  registry.setManaged(id,false);expect(existsSync(join(root,'runs/a/willyou-run/skills/project-skill/SKILL.md'))).toBe(true);expect(projection.prepare({...input,runner:'claude',runRoot:join(root,'runs/c')}).configured).toEqual([]);
});
it('uses the real Git exclude path, preserves unrelated lines, and removes only its concrete link entry',()=>{
  git(join(root,'project'),'init','--quiet');skill('local',true);registry.scan();const id=registry.adoptAll().items[0].id;file(join(root,'project/.git/info/exclude'),'# USER\nuser-private\n');
  expect(projection.prepare(input).configured).toEqual([id]);const path=join(root,'project/.git/info/exclude');expect(readFileSync(path,'utf8')).toContain('/.agents/skills/local\n');expect(git(join(root,'project'),'status','--porcelain')).not.toContain('.agents');
  registry.setManaged(id,false);expect(readFileSync(path,'utf8')).toBe('# USER\nuser-private\n');
});
it('checks all Codex loading roots and refuses a tracked target',()=>{
  skill('echo');registry.scan();registry.adoptAll();file(join(root,'home/.codex/skills/echo/SKILL.md'),'USER');expect(projection.prepare(input).issues[0].reason).toContain('其他 Codex');expect(existsSync(join(root,'home/.agents/skills/echo'))).toBe(false);
  rmSync(join(root,'home/.codex'),{recursive:true});git(join(root,'project'),'init','--quiet');skill('tracked',true);registry.scan();registry.adoptAll();
  file(join(root,'project/.agents/skills/tracked/SKILL.md'),'TRACKED');git(join(root,'project'),'add','.agents/skills/tracked/SKILL.md');
  expect(projection.prepare(input).issues.some(x=>x.reason.includes('Git 跟踪'))).toBe(true);expect(readFileSync(join(root,'project/.agents/skills/tracked/SKILL.md'),'utf8')).toBe('TRACKED');
});
it('supports a real worktree exclude location and warns about non-Git project visibility',()=>{
  const repo=join(root,'project');git(repo,'init','--quiet');git(repo,'-c','user.name=qa','-c','user.email=qa@example.invalid','commit','--quiet','--allow-empty','-m','synthetic');
  const worktree=join(root,'worktree');git(repo,'worktree','add','--quiet','--detach',worktree);
  file(join(worktree,'.claude/skills/local/SKILL.md'),'---\nname: local\ndescription: worktree\n---\n');contexts=[{...contexts[0],cwd:worktree,projectRoot:worktree}];registry.scan();const id=registry.adoptAll().items.find(x=>x.name==='local')!.id;
  expect(projection.prepare({...input,cwd:worktree}).configured).toEqual([id]);const exclude=git(worktree,'rev-parse','--git-path','info/exclude');expect(readFileSync(exclude,'utf8')).toContain('/.agents/skills/local');registry.setManaged(id,false);expect(readFileSync(exclude,'utf8')).not.toContain('WillYou managed');
  const plain=join(root,'plain');file(join(plain,'.claude/skills/plain/SKILL.md'),'---\nname: plain\ndescription: nonGit\n---\n');contexts=[{...contexts[0],cwd:plain,projectRoot:plain}];registry.scan();registry.adoptAll();const result=projection.prepare({...input,cwd:plain});expect(result.configured).toHaveLength(1);expect(result.issues[0].reason).toContain('不是 Git');
});

it('reuses each native collection tree and keeps package-relative references for isolated target sessions',()=>{
  const claudeRoot=join(root,'native-claude-bundle'),codexRoot=join(root,'home/.codex/skills/native-codex-bundle');
  file(join(root,'home/.claude/plugins/installed_plugins.json'),JSON.stringify({version:2,plugins:{'bundle@local':[{installPath:claudeRoot,version:'1',scope:'user'}]}}));
  for(const [base,variant] of [[claudeRoot,'Claude'],[codexRoot,'Codex']]){
    file(join(base,'plugin.json'),JSON.stringify({name:'collection',version:'1'}));
    file(join(base,'docs/shared.md'),variant);
    for(const name of ['one','two'])file(join(base,'skills',name,'SKILL.md'),`---\nname: ${name}\ndescription: collection fixture\n---\nRead ../../docs/shared.md`);
  }
  contexts.push({...contexts[0],runner:'codex',stateRoot:join(root,'home/.codex')});
  const rows=registry.scan().items,claude=rows.find(x=>x.runner==='claude')!.collection!,codex=rows.find(x=>x.runner==='codex')!.collection!;
  registry.adoptCollection(claude.groupId,{claude:claude.sourceId,codex:codex.sourceId,antigravity:codex.sourceId});
  const native=projection.prepare({...input,nativeLogin:true});
  expect(native.references).toHaveLength(2);expect(native.issues).toEqual([]);
  expect(native.references.every(x=>x.path.startsWith(codexRoot))).toBe(true);expect(existsSync(join(root,'home/.agents/skills/one'))).toBe(false);
  const c=projection.prepare({...input,runner:'claude',nativeLogin:true,nativeUserSkills:true,stateRoot:join(root,'home/.claude')});
  expect(c.references.every(x=>x.path.startsWith(claudeRoot))).toBe(true);expect(c.args).toEqual([]);
  const ag=projection.prepare({...input,runner:'antigravity',stateRoot:join(root,'agy-private'),runRoot:join(root,'runs/agy')});
  expect(ag.references).toHaveLength(2);expect(ag.issues).toEqual([]);
  expect(readFileSync(join(dirname(ag.references[0].path),'../../docs/shared.md'),'utf8')).toBe('Codex');
  expect(readFileSync(join(claudeRoot,'docs/shared.md'),'utf8')).toBe('Claude');
  const collisionHome=join(root,'collision-home');
  const collision=file(join(collisionHome,'.agents/skills/two/SKILL.md'),'USER ORIGINAL');
  const collisionResult=projection.prepare({...input,home:collisionHome,stateRoot:join(collisionHome,'.codex'),runRoot:join(root,'runs/collision')});
  expect(collisionResult.references).toEqual([]);expect(collisionResult.issues).not.toEqual([]);expect(existsSync(join(collisionHome,'.agents/skills/one'))).toBe(false);
  expect(readFileSync(collision,'utf8')).toBe('USER ORIGINAL');
  const managedHome=join(root,'isolated-codex-home');
  const managed=projection.prepare({...input,home:managedHome,stateRoot:join(managedHome,'.codex'),runRoot:join(root,'runs/managed')});
  expect(managed.references).toHaveLength(2);expect(existsSync(join(managedHome,'.agents/skills/one'))).toBe(true);
  rmSync(join(codexRoot,'skills/two'),{recursive:true});registry.scan();
  expect(existsSync(join(managedHome,'.agents/skills/one'))).toBe(false);
  expect(registry.selected(input.cwd,'codex')).toEqual([]);
  registry.adoptCollection(claude.groupId,{claude:null,codex:null,antigravity:null});
  expect(registry.selected(input.cwd,'codex')).toEqual([]);expect(existsSync(join(codexRoot,'skills/one/SKILL.md'))).toBe(true);
});
