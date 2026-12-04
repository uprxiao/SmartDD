import { it,expect } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { cpSync, mkdirSync, readFileSync, writeFileSync, realpathSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { runBundledMigrations } from '@main/db/migrations';
import * as schema from '@main/db/schema';
import { CapabilityRegistryService,type CapabilityScanContext } from '@main/core/capabilities/capability-registry';
const privateRoot=resolve(import.meta.dirname);
const sha=(x:Buffer)=>createHash('sha256').update(x).digest('hex');
it('T19 existing Registry scans exact new local fixture Skills and gates disabled source',()=>{
 const rt=join(privateRoot,'registry-runtime'),home=join(rt,'discovery-home'),project=join(rt,'project');
 expect(realpathSync(privateRoot).startsWith('/private/tmp/m17-m18-targeted-')).toBe(true);
 expect(rt.startsWith(privateRoot+'/')).toBe(true);
 mkdirSync(join(home,'.claude','skills'),{recursive:true});mkdirSync(project);
 expect(process.env.HOME?.startsWith(rt+'/')).toBe(true);expect(process.env.RJMODEL_API_KEY).toBeUndefined();expect(process.env.OPENAI_API_KEY).toBeUndefined();
 const binding=JSON.parse(readFileSync(join(privateRoot,'skill-bindings.json'),'utf8'));
 for(const name of Object.keys(binding))cpSync(join(privateRoot,'skills',name),join(home,'.claude','skills',name),{recursive:true});
 const db=new Database(':memory:');
 try{
  runBundledMigrations(db);const orm=drizzle(db,{schema});
  const context:CapabilityScanContext={runner:'claude',home,stateRoot:join(home,'.claude'),cwd:project,projectRoot:project,path:''};
  const registry=new CapabilityRegistryService(orm,()=>[context],()=>Date.now());
  const discovered=registry.scan();registry.adoptAll();
  const selected=registry.selected(project).filter(x=>x.kind==='skill'&&x.name in binding);
  const byName=Object.fromEntries(selected.map(x=>[x.name,{id:x.id,sha256:sha(readFileSync(x.sourcePath)),enabled:x.enabled,managed:x.managed,present:x.present,sourceScope:x.sourceScope}]));
  expect(Object.keys(byName).sort()).toEqual(Object.keys(binding).sort());
  for(const n of Object.keys(byName)){expect(byName[n].sha256).toEqual(binding[n].sha256);expect(byName[n].managed).toBe(true);expect(byName[n].enabled).toBe(true)}
  const removed=selected.find(x=>x.name==='m17-flow-citations')!;
  registry.setEnabled(removed.id,false);
  const afterDisable=registry.selected(project).filter(x=>x.kind==='skill'&&x.name in binding).map(x=>x.name);
  expect(afterDisable).not.toContain('m17-flow-citations');expect(afterDisable.length).toBe(3);
  registry.setEnabled(removed.id,true);
  const afterEnable=registry.selected(project).filter(x=>x.kind==='skill'&&x.name in binding).map(x=>x.name);
  expect(afterEnable.sort()).toEqual(Object.keys(binding).sort());
  const migrationCount=(db.prepare('SELECT count(*) AS n FROM __drizzle_migrations').get() as any).n;
  writeFileSync(join(privateRoot,'evidence','registry-result.json'),JSON.stringify({status:'passed-existing-registry-isolated',scope:'actual existing CapabilityRegistryService+production bundled migrations in ephemeral memory DB; local fixture copy only; no production Registry→M17 engine/native integration verified',migrationCount,selected:byName,disabledNames:afterDisable,reEnabledNames:afterEnable,exactNativeFixtureHashesMatched:true,modelsIssued:0,formalPassed:0},null,2)+'\n');
 } finally {db.close()}
});
