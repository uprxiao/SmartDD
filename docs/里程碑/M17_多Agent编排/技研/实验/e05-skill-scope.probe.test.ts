// E05: real host Registry/Projection/discovery on disposable synthetic Skills.
// The immutable materialization helper is a candidate experiment, not production code.
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {expect,it} from 'vitest';
import {runBundledMigrations} from '@main/db/migrations';
import * as schema from '@main/db/schema';
import {CapabilityRegistryService,type CapabilityScanContext} from '@main/core/capabilities/capability-registry';
import {SkillProjectionService,type SkillProjectionInput} from '@main/core/capabilities/skill-projection';
import {discoverCapabilities} from '@main/core/capabilities/discovery';

const file=(path:string,content:string)=>{mkdirSync(dirname(path),{recursive:true});writeFileSync(path,content);return path};
const skill=(root:string,name:string)=>file(join(root,'.claude/skills',name,'SKILL.md'),`---\nname: ${name}\ndescription: ordinary technical fixture\n---\nVERSION1\n`);
const hash=(x:Buffer|string)=>createHash('sha256').update(x).digest('hex');
const git=(cwd:string,...args:string[])=>execFileSync('/usr/bin/git',['-C',cwd,...args],{encoding:'utf8',env:{PATH:'/usr/bin:/bin',HOME:cwd,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}}).trim();
function fixture(){
  if(!process.env.M17_PROBE_PRIVATE_ROOT||!realpathSync(tmpdir()).startsWith(realpathSync(process.env.M17_PROBE_PRIVATE_ROOT)+'/'))throw new Error('private root required');
  const root=realpathSync(mkdtempSync(join(tmpdir(),'e05-scope-'))),home=join(root,'home'),project=join(root,'project');
  mkdirSync(home);mkdirSync(project);
  const db=new Database(':memory:');runBundledMigrations(db);const orm=drizzle(db,{schema});
  const stateRoot=join(home,'.claude'),contexts:CapabilityScanContext[]=[{runner:'claude',home,stateRoot,cwd:project,projectRoot:project,path:''}];
  const sources={common:skill(home,'demo-role'),a:skill(home,'demo-node-a'),b:skill(home,'demo-node-b'),policy:skill(project,'demo-project-rule')};
  let projection:SkillProjectionService;
  const registry=new CapabilityRegistryService(orm,()=>contexts,()=>Date.now(),{revoke:id=>projection.revoke(id),afterScan:()=>projection.reconcileSources()});
  projection=new SkillProjectionService(orm,registry);registry.scan();registry.adoptAll();
  const prep=(runner:SkillProjectionInput['runner'],run:string,extra:Partial<SkillProjectionInput>={})=>projection.prepare({runner,home,stateRoot:join(root,'state',runner),cwd:project,runRoot:join(root,'runs',run),nativeLogin:false,...extra});
  const cleanup=()=>{db.close();rmSync(root,{recursive:true,force:true})};
  return {root,home,project,db,registry,projection,prep,sources,cleanup};
}
const sortedNames=(r:ReturnType<SkillProjectionService['prepare']>)=>r.references.map(x=>x.name).sort();
it('E05-P01 existing project-scoped selection is the same set for different run roots; adapter locations differ',()=>{
  const f=fixture();
  try{
    const a=f.prep('codex','a'),b=f.prep('codex','b');
    const expected=['demo-node-a','demo-node-b','demo-project-rule','demo-role'];
    expect(sortedNames(a)).toEqual(expected);expect(sortedNames(b)).toEqual(expected);
    expect(a.references).toEqual(b.references);
    expect(a.privateRoots).toEqual([]);expect(b.privateRoots).toEqual([]);
    const globalA=a.references.find(x=>x.name==='demo-node-a')!.path;
    expect(readFileSync(globalA,'utf8')).toContain('VERSION1');
    writeFileSync(f.sources.a,readFileSync(f.sources.a,'utf8').replace('VERSION1','VERSION2'));
    expect(readFileSync(globalA,'utf8')).toContain('VERSION2');
    const ca=f.prep('claude','claude-a'),cb=f.prep('claude','claude-b');
    expect(sortedNames(ca)).toEqual(expected);expect(sortedNames(cb)).toEqual(expected);
    expect(ca.references.find(x=>x.name==='demo-role')!.path).toBe(cb.references.find(x=>x.name==='demo-role')!.path);
    expect(ca.references.find(x=>x.name==='demo-project-rule')!.path).not.toBe(cb.references.find(x=>x.name==='demo-project-rule')!.path);
    const aa=f.prep('antigravity','agy-a'),ab=f.prep('antigravity','agy-b');
    expect(sortedNames(aa)).toEqual(expected);expect(sortedNames(ab)).toEqual(expected);
    expect(aa.privateRoots).toHaveLength(4);expect(ab.privateRoots).toHaveLength(4);
    expect(aa.privateRoots.every(x=>x.path.includes('agy-a'))).toBe(true);
    expect(ab.privateRoots.every(x=>x.path.includes('agy-b'))).toBe(true);
    console.info('E05-P01 actual host facts',JSON.stringify({sameScopeNames:expected,codexSharedReferences:true,codexFrozenBytes:false,claudeManagedGlobalShared:true,claudeProjectPrivate:true,antigravityRunPrivate:true,nodeAllowlist:'not implemented'}));
  }finally{f.cleanup()}
});
it('E05-P02 an actual Git worktree has a different scope from the registered original project',()=>{
  const f=fixture();
  try{
    git(f.project,'init','-q','-b','main');git(f.project,'add','-A');git(f.project,'-c','user.name=fixture','-c','user.email=fixture@example.invalid','commit','-qm','base');
    const worktree=join(f.root,'worktree');git(f.project,'worktree','add','-q','--detach',worktree);
    expect(existsSync(join(worktree,'.claude/skills/demo-project-rule/SKILL.md'))).toBe(true);
    const original=f.registry.selected(f.project).map(x=>x.name).sort(),detached=f.registry.selected(worktree).map(x=>x.name).sort();
    expect(original).toContain('demo-project-rule');expect(detached).not.toContain('demo-project-rule');
    expect(detached).toEqual(['demo-node-a','demo-node-b','demo-role']);
    console.info('E05-P02 git scope facts',JSON.stringify({originSelected:original,worktreeSelected:detached,trackedNativeProjectRuleExists:true,originCommit:git(f.project,'rev-parse','HEAD'),worktreeCommit:git(worktree,'rev-parse','HEAD')}));
    git(f.project,'worktree','remove',worktree);
  }finally{f.cleanup()}
});
function bundleDigest(path:string){
  const entries=readdirSync(path,{recursive:true,encoding:'utf8'}).sort().filter(n=>statSync(join(path,n)).isFile());
  return hash(JSON.stringify(entries.map(n=>[n,hash(readFileSync(join(path,n)))])));
}
it('E05-P03 candidate explicit manifest + private frozen copies separates designated Skills and preserves bytes',()=>{
  const f=fixture();
  try{
    file(join(dirname(f.sources.a),'reference.md'),'ordinary reference A');
    const selected=f.registry.selected(f.project),id=(name:string)=>selected.find(x=>x.name===name)!.id;
    const mandatory=id('demo-project-rule'),common=id('demo-role'),aId=id('demo-node-a'),bId=id('demo-node-b');
    const byId=(ids:string[],attempt:string)=>{
      const current=f.registry.selected(f.project);
      const requested=[...new Set([...ids,mandatory])];
      const items=requested.map(key=>{const item=current.find(x=>x.id===key&&x.kind==='skill');if(!item)throw new Error('required Skill no longer available');return item});
      const home=join(f.root,'candidate',attempt,'home'),root=join(home,'.agents/skills');
      const manifest=items.map(item=>{
        const dest=join(root,item.name);mkdirSync(dirname(dest),{recursive:true});
        cpSync(dirname(item.sourcePath),dest,{recursive:true,errorOnExist:true,force:false});
        return {id:item.id,name:item.name,sha256:bundleDigest(dest),directory:dest};
      });
      return {home,manifest};
    };
    const a=byId([common,aId],'a'),b=byId([common,bId],'b');
    const names=(home:string)=>discoverCapabilities({runner:'codex',home,stateRoot:join(home,'.codex'),cwd:f.project,projectRoot:f.project,path:''}).filter(x=>x.kind==='skill'&&x.name.startsWith('demo-')).map(x=>x.name).sort();
    expect(names(a.home)).toEqual(['demo-node-a','demo-project-rule','demo-role']);
    expect(names(b.home)).toEqual(['demo-node-b','demo-project-rule','demo-role']);
    const fixed=a.manifest.find(x=>x.id===aId)!;
    writeFileSync(f.sources.a,readFileSync(f.sources.a,'utf8').replace('VERSION1','VERSION2'));
    writeFileSync(join(dirname(f.sources.a),'reference.md'),'new reference');
    expect(bundleDigest(fixed.directory)).toBe(fixed.sha256);
    expect(readFileSync(join(fixed.directory,'SKILL.md'),'utf8')).toContain('VERSION1');
    // Native project directory remains part of normal discovery; selected references are not an exclusive security boundary.
    file(join(f.project,'.agents/skills/demo-native-extra/SKILL.md'),'---\nname: demo-native-extra\ndescription: ordinary extra project skill\n---\n');
    expect(names(a.home)).toContain('demo-native-extra');expect(names(b.home)).toContain('demo-native-extra');
    f.registry.setEnabled(mandatory,false);
    expect(()=>byId([common,bId],'new')).toThrow(/required Skill/);
    expect(bundleDigest(fixed.directory)).toBe(fixed.sha256);
    console.info('E05-P03 candidate facts',JSON.stringify({a:a.manifest.map(({id,name,sha256})=>({id,name,sha256})),b:b.manifest.map(({id,name,sha256})=>({id,name,sha256})),sourceChanged:true,frozenBytesStable:true,mandatoryMissingBlocksNew:true,ordinaryNativeExtraVisible:true,exclusiveIsolation:false}));
  }finally{f.cleanup()}
});
