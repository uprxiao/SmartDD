import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { readFileSync,writeFileSync,mkdirSync,realpathSync,mkdtempSync,rmSync,existsSync } from 'node:fs';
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
const evidence='/tmp/d14-root/evidence',repo='/Users/liubu/hx/4.uprxiao/SmartDD';
const manifest=JSON.parse(readFileSync(join(evidence,'catalog.json'),'utf8'));
it('D14 actual standard Skill installer, byte-pinned candidate catalog with real Registry and selectively scoped projection',()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'catalog-'))), location=join(root,'data.db'), cwd=join(root,'project'), data=join(root,'data');mkdirSync(cwd);let sql=new Database(location);let services:CapabilityService[]=[];let observations:any[]=[];
 const record=(test:string,detail:any)=>observations.push({test,detail});
 try{
  runBundledMigrations(sql);
  const bundles:BundledSkill[]=manifest.packages.map((r:any)=>{
   const body=readFileSync(join(repo,r.roleEvidencePath),'utf8');expect(sha256(body)).toBe(r.adapterSHA256);expect(body).toContain(r.sourceEntrySHA256);
   const files={'SKILL.md':body,'NOTICE.json':JSON.stringify({method:r.method,source:r.source,commit:r.sourceCommit,sourcePackage:r.sourcePackagePath,sourceEntrySHA256:r.sourceEntrySHA256,scope:r.distribution})+'\n'};
   return {id:r.id,name:r.name,description:'D14 isolated packaging candidate',source:r.source,version:r.version,files,hash:treeHash(files)};
  });
  const setup=(current:BundledSkill[])=>{const db=drizzle(sql,{schema});const secrets=new SecretsStore(db,{isAvailable:()=>false,encrypt:()=>{throw Error('no secrets')},decrypt:()=>{throw Error('no secrets')}});const projects=new ProjectService(db,secrets);const svc=new CapabilityService({db,projects,secrets,userData:data,bundles:current});services.push(svc);return {db,projects,svc};};
  const pkg=(id:string,hash:string)=>join(data,'capabilities/packages',id,hash);
  let {db,projects,svc}=setup(bundles);const project=projects.createProject({name:'ordinary research fixture',aliases:[],description:'',rulesPath:null},[{label:'root',path:cwd}]);
  expect(svc.list()).toHaveLength(26);expect(svc.list().every(r=>r.versions.length===1&&r.current.active)).toBe(true);expect(bundles.every(b=>treeHash(readOwnedTree(pkg(b.id,b.hash)))===b.hash)).toBe(true);
  expect(setup(bundles).svc.list().every(r=>r.versions.length===1)).toBe(true);
  record('actual installer all 26 byte-identities and idempotent reopen',bundles.map(b=>({id:b.id,nativeName:b.name,hash:b.hash})));
  const a=bundles.find(b=>b.id==='research-to-spec')!, c=bundles.find(b=>b.id==='research-how')!;
  // Test bridge is explicit per-attempt. Real Registry scans the scoped staged files;
  // the production installer does not itself expose its entire catalog as Bot frozen references.
  const stage=(label:string,chosen:BundledSkill[])=>{
   const sr=join(root,label),home=join(sr,'source-home'),target=join(sr,'native-home'),scope=join(sr,'cwd');mkdirSync(scope,{recursive:true});
   for(const b of chosen){const files=readOwnedTree(pkg(b.id,b.hash));expect(treeHash(files)).toBe(b.hash);for(const [p,body] of Object.entries(files)){const f=join(home,'.claude/skills',b.name,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,body);}}
   const small=new Database(':memory:');try{runBundledMigrations(small);const sdb=drizzle(small,{schema});const registry=new CapabilityRegistryService(sdb,()=>[{runner:'claude',home,stateRoot:join(home,'.claude'),cwd:scope,projectRoot:scope,path:''}]);registry.scan();registry.adoptAll();
    expect(registry.selected(scope).filter(x=>x.kind==='skill').map(x=>x.name).sort()).toEqual(chosen.map(b=>b.name).sort());
    const projection=new SkillProjectionService(sdb,registry).prepare({runner:'codex',home:target,stateRoot:join(target,'.codex'),cwd:scope,runRoot:sr,nativeLogin:false});expect(projection.issues).toEqual([]);expect(projection.references.map(x=>x.name).sort()).toEqual(chosen.map(b=>b.name).sort());
    for(const ref of projection.references){const b=chosen.find(v=>v.name===ref.name)!;expect(sha256(readFileSync(realpathSync(ref.path)))).toBe(sha256(b.files['SKILL.md']));}
    return projection.references.map(x=>x.name).sort();
   }finally{small.close();}
  };
  svc.setGlobalEnabled(c.id,false);expect(svc.list().find(x=>x.id===c.id)?.enabled).toBe(false);
  const select=(requested:BundledSkill[])=>requested.map(b=>{const entry=svc.list().find(x=>x.id===b.id);if(!entry?.enabled)throw Error('not eligible');return b;});
  expect(()=>select([a,c])).toThrow('not eligible');expect(stage('normal',select([a]))).toEqual([a.name]);svc.setGlobalEnabled(c.id,true);expect(stage('explicit',select([a,c]))).toEqual([a.name,c.name].sort());
  record('actual Registry and projection, candidate selection disabled and conditional exclusion',{default:[a.name],conditional:[a.name,c.name],globalDisabledDenied:true});
  const nextBundle={...a,version:'0.0.2-research',files:{...a.files,'NOTICE.json':a.files['NOTICE.json']+'\n'}};nextBundle.hash=treeHash(nextBundle.files);
  const next=setup(bundles.map(b=>b.id===a.id?nextBundle:b)).svc;expect(next.list().find(b=>b.id===a.id)).toMatchObject({updateAvailable:true,current:{hash:a.hash}});next.upgrade(a.id);expect(next.list().find(b=>b.id===a.id)).toMatchObject({updateAvailable:false,current:{hash:nextBundle.hash}});expect(stage('old-after-upgrade',[a])).toEqual([a.name]);expect(stage('new-after-upgrade',[nextBundle])).toEqual([a.name]);
  // Corrupt only owned isolated historical bytes; candidate preflight refuses drift.
  const leaf=join(pkg(a.id,a.hash),'SKILL.md');const before=readFileSync(leaf,'utf8');writeFileSync(leaf,before+'\nchanged');expect(()=>stage('damaged',[a])).toThrow();writeFileSync(leaf,before);
  record('explicit upgrade preserves old immutable content; candidate integrity rejects altered bytes',{old:a.hash,current:nextBundle.hash});
  for(const v of services)v.dispose();services=[];sql.close();sql=new Database(location);({svc}=setup(bundles.map(b=>b.id===a.id?nextBundle:b)));expect(svc.list().find(b=>b.id===a.id)?.versions).toHaveLength(2);expect(svc.list().find(b=>b.id===a.id)?.current.hash).toBe(nextBundle.hash);expect(sql.pragma('integrity_check',{simple:true})).toBe('ok');record('disk reopen and active/version history',{count:26,versionRows:27,integrity:'ok'});
  writeFileSync(join(evidence,'package-results.json'),JSON.stringify({observations,scope:'production CapabilityService install/upgrade/list, production Registry/projection; per-attempt selection and library source bridge candidate, exact D13 test adapter bodies only, no bundled production change or license clearance'},null,2)+'\n');
 }finally{for(const v of services)v.dispose();sql.close();rmSync(root,{recursive:true,force:true});}
});
