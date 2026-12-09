import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { readFileSync,writeFileSync,mkdirSync,realpathSync,mkdtempSync,rmSync,readdirSync,lstatSync } from 'node:fs';
import { join,dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { expect,it } from 'vitest';
import { runBundledMigrations } from '@main/db/migrations';
import * as schema from '@main/db/schema';
import { SecretsStore } from '@main/secrets';
import { ProjectService } from '@main/core/projects/project-service';
import { treeHash,sha256,type BundledSkill } from '@main/core/capabilities/assets';
import { CapabilityService } from '@main/core/capabilities/capability-service';
import { CapabilityRegistryService } from '@main/core/capabilities/capability-registry';
import { SkillProjectionService } from '@main/core/capabilities/skill-projection';
import { readOwnedTree } from '@main/core/capabilities/files';
const evidence='/tmp/d15-root/evidence';
const manifest=JSON.parse(readFileSync(join(evidence,'catalog.json'),'utf8'));
it('D15 actual existing installation + Registry projection of complete curated candidate method packages with support/notice/license bytes',()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'d15-cat-'))),location=join(root,'data.db'),cwd=join(root,'project'),data=join(root,'data');mkdirSync(cwd);let sql=new Database(location), services:CapabilityService[]=[];const facts:any[]=[];
 const rec=(scenario:string,detail:any)=>facts.push({scenario,detail});
 try{
  runBundledMigrations(sql);
  const bundles:BundledSkill[]=manifest.packages.map((r:any)=>{
   const files=Object.fromEntries(Object.entries(r.files).map(([path,expected])=>{const body=readFileSync(join(evidence,r.path,path),'utf8');expect(sha256(body)).toBe(expected);return[path,body];}));
   expect(files['SKILL.md']).toContain(r.nativeName);expect(files['CHECKS.md']).toContain(r.supportMarker);expect(files['NOTICE.json']).toBeTruthy();if(r.sourceFileCount)expect(files['LICENSE']).toContain('MIT License');
   return{id:r.stableId,name:r.nativeName,description:'D15 research candidate complete small adaptation',source:r.source??'fixed source '+r.sourceSHA,version:r.version,files,hash:treeHash(files)};
  });
  const setup=(items:BundledSkill[])=>{const db=drizzle(sql,{schema}),secrets=new SecretsStore(db,{isAvailable:()=>false,encrypt:()=>{throw Error('no secrets')},decrypt:()=>{throw Error('no secrets')}}),projects=new ProjectService(db,secrets),svc=new CapabilityService({db,projects,secrets,userData:data,bundles:items});services.push(svc);return{db,projects,svc};};
  const pkg=(id:string,hash:string)=>join(data,'capabilities/packages',id,hash), {projects,svc}=setup(bundles);projects.createProject({name:'synthetic D15',aliases:[],description:'',rulesPath:null},[{label:'root',path:cwd}]);
  expect(svc.list()).toHaveLength(27);expect(svc.list().every(r=>r.versions.length===1&&r.current.active)).toBe(true);for(const b of bundles)expect(treeHash(readOwnedTree(pkg(b.id,b.hash)))).toBe(b.hash);
  expect(setup(bundles).svc.list().every(r=>r.versions.length===1)).toBe(true);rec('all 27 curated full packages actual install and reuse',{count:bundles.length,files:bundles.reduce((n,b)=>n+Object.keys(b.files).length,0),packages:bundles.map(b=>({id:b.id,hash:b.hash,files:Object.keys(b.files)}))});
  const map=(name:string)=>bundles.find(b=>b.id==='d15-'+name)!;
  const regular=[map('implement'),map('tdd'),map('principle-boundary-discipline')],conditional=map('principle-fix-root-causes');
  const stage=(label:string,selection:BundledSkill[],runner:'codex'|'claude'|'antigravity')=>{
   const sr=join(root,label),sourceHome=join(sr,'source'),targetHome=join(sr,'target'),scope=join(sr,'cwd');mkdirSync(scope,{recursive:true});
   for(const b of selection){const files=readOwnedTree(pkg(b.id,b.hash));expect(treeHash(files)).toBe(b.hash);for(const[p,body] of Object.entries(files)){const f=join(sourceHome,'.claude/skills',b.name,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,body);}}
   const small=new Database(':memory:');try{runBundledMigrations(small);const db=drizzle(small,{schema});const registry=new CapabilityRegistryService(db,()=>[{runner:'claude',home:sourceHome,stateRoot:join(sourceHome,'.claude'),cwd:scope,projectRoot:scope,path:''}]);registry.scan();registry.adoptAll();expect(registry.selected(scope).filter(x=>x.kind==='skill').map(x=>x.name).sort()).toEqual(selection.map(b=>b.name).sort());
   const projection=new SkillProjectionService(db,registry).prepare({runner,home:targetHome,stateRoot:join(targetHome,runner==='codex'?'.codex':runner==='claude'?'.claude':'.gemini'),cwd:scope,runRoot:sr,nativeLogin:runner==='claude'});expect(projection.issues).toEqual([]);expect(projection.references.map(x=>x.name).sort()).toEqual(selection.map(b=>b.name).sort());
   for(const ref of projection.references){const b=selection.find(v=>v.name===ref.name)!;const p=dirname(realpathSync(ref.path));const names=readdirSync(p).sort();expect(names).toEqual(Object.keys(b.files).sort());const actual=Object.fromEntries(names.map(n=>{expect(lstatSync(join(p,n)).isFile()).toBe(true);return[n,readFileSync(join(p,n),'utf8')];}));expect(treeHash(actual)).toBe(b.hash);expect(readFileSync(join(p,'CHECKS.md'),'utf8')).toEqual(b.files['CHECKS.md']);}return projection.references.map(x=>x.name).sort();}finally{small.close();}
  };
  svc.setGlobalEnabled(conditional.id,false);const allow=(requested:BundledSkill[])=>requested.map(b=>{const entry=svc.list().find(x=>x.id===b.id);if(!entry?.enabled)throw Error('not eligible');return b;});expect(()=>allow([...regular,conditional])).toThrow('not eligible');const codex=stage('codex',allow(regular),'codex');svc.setGlobalEnabled(conditional.id,true);const claude=stage('claude',allow([...regular,conditional]),'claude'),agy=stage('agy',allow([map('research'),map('how')]),'antigravity');rec('actual real adapter placements include full support tree, explicit selection/conditions',{codex,claude,agy});
  const a=map('tdd');const next={...a,version:'0.1.1-research',files:{...a.files,'CHECKS.md':a.files['CHECKS.md']+'\nD15 test version support footnote.\n'}};next.hash=treeHash(next.files);const newer=setup(bundles.map(b=>b.id===a.id?next:b)).svc;expect(newer.list().find(x=>x.id===a.id)).toMatchObject({updateAvailable:true,current:{hash:a.hash}});newer.upgrade(a.id);expect(newer.list().find(x=>x.id===a.id)).toMatchObject({updateAvailable:false,current:{hash:next.hash}});expect(stage('history',[a],'codex')).toEqual([a.name]);expect(stage('updated',[next],'codex')).toEqual([next.name]);const f=join(pkg(a.id,a.hash),'CHECKS.md'),orig=readFileSync(f,'utf8');writeFileSync(f,orig+'\nchanged');expect(()=>stage('corrupt',[a],'codex')).toThrow();writeFileSync(f,orig);rec('explicit upgrade and support-only drift guard',{old:a.hash,new:next.hash,mainUnchanged:a.files['SKILL.md']===next.files['SKILL.md']});
  for(const s of services)s.dispose();services=[];sql.close();sql=new Database(location);const after=setup(bundles.map(b=>b.id===a.id?next:b)).svc;expect(after.list().find(x=>x.id===a.id)?.versions).toHaveLength(2);expect(after.list().find(x=>x.id===a.id)?.current.hash).toBe(next.hash);expect(sql.pragma('integrity_check',{simple:true})).toBe('ok');rec('database reopen preserved current and old',{packageCount:27,versionCount:28,integrity:'ok'});
  writeFileSync(join(evidence,'catalog-install-results.json'),JSON.stringify({scope:'production CapabilityService and Registry/Projection, candidate explicit glue and curated package content; actual files + license + support; no official release or original scripts; model separate',facts},null,2)+'\n');
 }finally{for(const s of services)s.dispose();sql.close();rmSync(root,{recursive:true,force:true});}
});
