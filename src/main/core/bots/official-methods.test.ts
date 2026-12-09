import {chmodSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import {afterEach,describe,expect,it} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import * as schema from '../../db/schema';
import {CapabilityRegistryService} from '../capabilities/capability-registry';
import {SkillProjectionService} from '../capabilities/skill-projection';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {installOfficialBotDistribution,installOfficialBotSeeds} from './official-seeds';
import {OfficialBotMethods} from './official-methods';

const roots:string[]=[],dbs:Database.Database[]=[];
afterEach(()=>{for(const db of dbs.splice(0))if(db.open)db.close();for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function fixture(){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'wy-methods-')));roots.push(root);
  const db=new Database(':memory:');dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  const methods=new OfficialBotMethods(db,root),bots=new BotConfigurationService(db,join(root,'config'),{officialMethodAvailable:id=>methods.status(id)?.available===true}),teams=new BotTeamService(bots);
  const drizzleDb=drizzle(db,{schema}),home=join(root,'fixture-home'),project=join(root,'fixture-project');mkdirSync(home);mkdirSync(project);
  const registry=new CapabilityRegistryService(drizzleDb,()=>[{runner:'codex',home,stateRoot:join(home,'.codex'),cwd:project,path:''}],Date.now,{botMethod:id=>methods.status(id)});
  return {root,db,drizzleDb,methods,bots,teams,registry,home,project};
}
describe('Full official product method packages and registry identity (no model/native loading in fixture)',()=>{
  it('materializes 27 exact packages, licenses and stable complete current IDs for all six seeds; remains idempotent without new tasks or project state',()=>{
    const f=fixture(),a=f.methods.install();expect(a).toHaveLength(27);expect(a.every(v=>v.available)).toBe(true);
    const seed=installOfficialBotDistribution(f.bots,f.teams,f.methods),official=f.bots.listTemplates();
    expect(official).toHaveLength(6);expect(f.teams.listTeamTemplates()).toHaveLength(1);
    const attached=new Set(official.flatMap(t=>t.revision.config.skills.map(s=>s.kind==='catalog'?s.capabilityId:null)));
    expect(attached).toEqual(new Set(a.map(m=>m.id)));
    for(const m of a){
      const v=f.methods.status(m.id)!;
      expect(v).toMatchObject({available:true,packageDigest:m.packageDigest,version:'1.0.0'});
      const p=f.methods.read(m.id,m.packageDigest,false);
      expect(p.files.map(f=>f.name)).toEqual(Object.keys(v.files).sort());
      expect(p.files.every(f=>f.sha256===v.files[f.name])).toBe(true);
      expect(p.files.find(f=>f.name==='SKILL.md')?.bytes.toString()).not.toContain('D15-SUPPORT-');
      if(v.sourceCommit)expect(p.files.find(f=>f.name==='LICENSE')?.bytes.toString()).toContain('MIT License');
    }
    const visible=f.registry.list().items.filter(x=>x.sourceScope==='bot-method');
    expect(visible).toHaveLength(27);expect(visible.every(x=>x.managed&&x.present&&x.loaded==='unverified'&&x.botMethod?.available)).toBe(true);
    expect(f.methods.install()).toEqual(a);
    expect(installOfficialBotDistribution(f.bots,f.teams,f.methods)).toEqual(seed);
    expect(f.bots.listTemplates().every(t=>t.revision.number===1&&t.referenceIssues.some(i=>i.kind==='skill-version-unverified'))).toBe(true);
    expect(f.db.prepare('SELECT count(*) FROM projects').pluck().get()).toBe(0);
    expect(f.db.prepare('SELECT count(*) FROM tasks').pluck().get()).toBe(0);
    expect(f.db.prepare('SELECT count(*) FROM ai_profiles').pluck().get()).toBe(0);
  });
  it('ordinary M13 discovery and projection do not enable, hide, override, or conflict with independent same-name user skills',()=>{
    const f=fixture(),installed=f.methods.install(),id=f.methods.officialId('grilling');
    expect(f.registry.selected(f.project,'codex')).toEqual([]);
    const path=join(f.home,'.agents','skills','grilling','SKILL.md');mkdirSync(join(path,'..'),{recursive:true});writeFileSync(path,'---\nname: grilling\ndescription: Private unrelated user method\n---\nUser bytes.\n');
    f.registry.scan();f.registry.adoptAll();
    const current=f.registry.list().items;
    expect(current.filter(v=>v.sourceScope==='bot-method')).toHaveLength(installed.length);
    const mine=current.find(v=>v.sourceScope==='user'&&v.name==='grilling')!;
    expect(mine.status).toBe('managed');expect(f.registry.selected(f.project,'codex').map(x=>x.id)).toEqual([mine.id]);
    expect(()=>f.registry.setManaged(id,false)).toThrow('宿主管理');
    expect(()=>f.registry.setEnabled(id,false)).toThrow('Bot 配置');
    const projected=new SkillProjectionService(f.drizzleDb,f.registry).prepare({runner:'codex',home:f.home,stateRoot:join(f.home,'.codex'),cwd:f.project,runRoot:join(f.root,'ordinary-run'),nativeLogin:false});
    expect(projected.configured).toEqual([mine.id]);
    expect(readFileSync(path,'utf8')).toContain('User bytes.');
    expect(f.registry.scan().items.filter(v=>v.sourceScope==='bot-method'&&v.present)).toHaveLength(27);
  });
  it('detects a changed or linked support file or extra executable, refuses silent replacement, keeps the original source and does not mark native loading verified',()=>{
    const f=fixture();f.methods.install();const a=f.methods.officialId('code-review'),b=f.methods.officialId('tdd'),c=f.methods.officialId('how');
    const av=f.methods.status(a)!,bv=f.methods.status(b)!,cv=f.methods.status(c)!;
    const aroot=f.methods.read(a,av.packageDigest,false).root,broot=f.methods.read(b,bv.packageDigest,false).root,croot=f.methods.read(c,cv.packageDigest,false).root;
    const checks=join(aroot,'CHECKS.md');chmodSync(checks,0o600);writeFileSync(checks,'modified support');const own=join(f.root,'foreign.txt');writeFileSync(own,'unrelated');
    rmSync(join(broot,'CHECKS.md'));symlinkSync(own,join(broot,'CHECKS.md'));writeFileSync(join(croot,'extra.sh'),'unapproved'); // inert fixture, never executed
    expect(f.methods.status(a)?.available).toBe(false);expect(f.methods.status(b)?.available).toBe(false);expect(f.methods.status(c)?.available).toBe(false);
    expect(()=>f.methods.read(a,av.packageDigest,true)).toThrow();
    expect(()=>f.methods.read(b,bv.packageDigest,true)).toThrow();
    expect(()=>f.methods.read(c,cv.packageDigest,true)).toThrow();
    expect(f.registry.list().items.find(r=>r.id===a)).toMatchObject({present:false,status:'invalid',loaded:'unverified'});
    expect(f.methods.install().filter(v=>v.available)).toHaveLength(24);
    expect(readFileSync(checks,'utf8')).toBe('modified support');expect(readFileSync(own,'utf8')).toBe('unrelated');
    expect(()=>f.methods.read(f.methods.officialId('grilling'),'a'.repeat(64),false)).toThrow('版本不符');
  });
  it('upgrades only the official recommendation seed to actual registered references; old immutable template and copied configuration remain unchanged',()=>{
    const f=fixture();const oldSeed=installOfficialBotSeeds(f.bots,f.teams),old=f.bots.getTemplate({templateId:oldSeed.templateIds[0]});
    const copy=f.bots.copyTemplate({templateId:old.id,revisionId:old.revision.id,config:{...old.revision.config,name:'Own manager'}});
    expect(copy.revision.config.skills.every(s=>s.kind==='recommendation')).toBe(true);
    installOfficialBotDistribution(f.bots,f.teams,f.methods);
    const revised=f.bots.getTemplate({templateId:old.id});expect(revised.revision.number).toBe(2);
    expect(revised.revision.config.skills.every(s=>s.kind==='catalog')).toBe(true);
    expect(f.bots.getTemplateRevision({templateId:old.id,revisionId:old.revision.id})).toEqual(old);
    expect(f.bots.getTemplate({templateId:copy.id})).toEqual(copy);
  });
  it('B068 later role SQL failure rolls back every official head and team pointer; recovery uses the same IDs without ghost versions',()=>{
    const f=fixture(),seed=installOfficialBotSeeds(f.bots,f.teams),old=f.bots.listTemplates(),team=f.teams.getTeamTemplate({templateId:seed.teamTemplateId});
    f.db.exec("CREATE TRIGGER fixture_official_batch_fail BEFORE INSERT ON bot_template_revisions WHEN NEW.template_id='"+old[1].id+"' AND NEW.revision_no=2 BEGIN SELECT RAISE(ABORT,'fixture second role failure'); END");
    expect(()=>installOfficialBotDistribution(f.bots,f.teams,f.methods)).toThrow('fixture second role failure');
    expect(f.bots.listTemplates()).toEqual(old);expect(f.teams.getTeamTemplate({templateId:team.id})).toEqual(team);
    expect(f.db.prepare("SELECT count(*) FROM bot_template_revisions WHERE revision_no>1").pluck().get()).toBe(0);
    expect(f.db.prepare("SELECT count(*) FROM bot_content_operations WHERE state='aborted'").pluck().get()).toBe(6);
    f.db.exec('DROP TRIGGER fixture_official_batch_fail');
    const recovered=installOfficialBotDistribution(f.bots,f.teams,f.methods);
    expect(recovered.templateIds).toEqual(seed.templateIds);expect(f.bots.listTemplates().every(m=>m.revision.number===2)).toBe(true);
    expect(f.teams.getTeamTemplate({templateId:team.id}).revision.number).toBe(2);
  });
  it('B068 late team failure cannot publish any new official Registry rows separately from upgraded role/team heads',()=>{
    const f=fixture(),old=installOfficialBotSeeds(f.bots,f.teams),roles=f.bots.listTemplates(),team=f.teams.getTeamTemplate({templateId:old.teamTemplateId});
    const original=roles.find(t=>t.id===old.templateIds[0])!;
    const copy=f.bots.copyTemplate({templateId:original.id,revisionId:original.revision.id,config:{...original.revision.config,name:'Independent local copy'}});
    const before=f.db.prepare("SELECT * FROM capability_registry WHERE source_scope='bot-method' ORDER BY id").all();
    f.db.exec("CREATE TRIGGER fail_seed_team BEFORE INSERT ON bot_team_template_revisions WHEN NEW.revision_no=2 BEGIN SELECT RAISE(ABORT,'fixture late team failure'); END");
    expect(()=>installOfficialBotDistribution(f.bots,f.teams,f.methods)).toThrow('fixture late team failure');
    expect(f.db.prepare("SELECT * FROM capability_registry WHERE source_scope='bot-method' ORDER BY id").all()).toEqual(before);
    expect(f.bots.listTemplates().filter(t=>t.origin.kind==='official')).toEqual(roles);
    expect(f.teams.getTeamTemplate({templateId:team.id})).toEqual(team);
    expect(f.bots.getTemplate({templateId:copy.id})).toEqual(copy);
    expect(f.db.pragma('foreign_key_check')).toEqual([]);
    expect(f.bots.content.unsettled()).toEqual([]);
    f.db.exec('DROP TRIGGER fail_seed_team');
    const recovered=installOfficialBotDistribution(f.bots,f.teams,f.methods);
    expect(recovered.templateIds).toEqual(old.templateIds);
    expect(f.bots.listTemplates().filter(t=>t.origin.kind==='official').every(t=>t.revision.number===2)).toBe(true);
    expect(f.bots.getTemplate({templateId:copy.id})).toEqual(copy);
    expect(f.teams.getTeamTemplate({templateId:team.id}).revision.number).toBe(2);
    expect(f.registry.list().items.filter(t=>t.sourceScope==='bot-method'&&t.present)).toHaveLength(27);
    expect(installOfficialBotDistribution(f.bots,f.teams,f.methods)).toEqual(recovered);
  });
  it('B068 failed distribution upgrade preserves the previous registered method version, path and exact old bytes',()=>{
    const f=fixture(),old=installOfficialBotSeeds(f.bots,f.teams);
    f.methods.install();
    const id=f.methods.officialId('grilling'),now=f.methods.status(id)!,pkg=f.methods.read(id,now.packageDigest,false);
    // Controlled historical package fixture, not a claim that this version shipped.
    const sha=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
    const bytes=pkg.files.map(file=>({name:file.name,bytes:file.name==='NOTICE.json'?Buffer.from(JSON.stringify({...JSON.parse(file.bytes.toString('utf8')),version:'0.9.0'})):file.bytes}));
    const digest=sha(JSON.stringify(Object.fromEntries(bytes.map(file=>[file.name,sha(file.bytes)]))));
    const priorRoot=join(pkg.root,'..',digest);mkdirSync(priorRoot,{mode:0o700});
    for(const file of bytes)writeFileSync(join(priorRoot,file.name),file.bytes,{mode:0o400});
    f.db.prepare("UPDATE capability_registry SET source_path=?,version='0.9.0' WHERE id=?").run(join(priorRoot,'SKILL.md'),id);
    const before=f.db.prepare("SELECT * FROM capability_registry WHERE source_scope='bot-method' ORDER BY id").all();
    f.db.exec("CREATE TRIGGER fail_seed_role BEFORE INSERT ON bot_template_revisions WHEN NEW.revision_no=2 BEGIN SELECT RAISE(ABORT,'fixture seed role failure'); END");
    expect(()=>installOfficialBotDistribution(f.bots,f.teams,f.methods)).toThrow('fixture seed role failure');
    expect(f.db.prepare("SELECT * FROM capability_registry WHERE source_scope='bot-method' ORDER BY id").all()).toEqual(before);
    expect(f.methods.read(id,digest,true).files.map(file=>[file.name,file.sha256])).toEqual(bytes.map(file=>[file.name,sha(file.bytes)]));
    expect(f.methods.status(id)?.available).toBe(false);
    expect(f.bots.getTemplate({templateId:old.templateIds[0]}).revision.number).toBe(1);
    f.db.exec('DROP TRIGGER fail_seed_role');
    installOfficialBotDistribution(f.bots,f.teams,f.methods);
    expect(f.methods.status(id)).toMatchObject({available:true,version:'1.0.0',packageDigest:now.packageDigest});
    expect(f.methods.read(id,digest,true).files.map(file=>[file.name,file.sha256])).toEqual(bytes.map(file=>[file.name,sha(file.bytes)]));
    expect(f.db.pragma('foreign_key_check')).toEqual([]);
  });
  it('B068 missing required candidate bytes block the complete upgrade without replacing prior registration, then recover only exact original bytes',()=>{
    const f=fixture(),old=installOfficialBotSeeds(f.bots,f.teams),roles=f.bots.listTemplates(),team=f.teams.getTeamTemplate({templateId:old.teamTemplateId});
    const id=f.methods.officialId('grilling');f.methods.install();
    const current=f.methods.status(id)!,target=join(f.methods.read(id,current.packageDigest,false).root,'CHECKS.md');
    const original=readFileSync(target);chmodSync(target,0o600);writeFileSync(target,'independent corrupted v2 candidate');
    const before=f.db.prepare("SELECT * FROM capability_registry WHERE source_scope='bot-method' ORDER BY id").all();
    expect(()=>installOfficialBotDistribution(f.bots,f.teams,f.methods)).toThrow('官方方法升级缺完整包');
    expect(f.db.prepare("SELECT * FROM capability_registry WHERE source_scope='bot-method' ORDER BY id").all()).toEqual(before);
    expect(f.bots.listTemplates()).toEqual(roles);expect(f.teams.getTeamTemplate({templateId:team.id})).toEqual(team);
    expect(f.methods.status(id)?.available).toBe(false);
    expect(readFileSync(target,'utf8')).toBe('independent corrupted v2 candidate');
    writeFileSync(target,original);chmodSync(target,0o400);
    installOfficialBotDistribution(f.bots,f.teams,f.methods);
    expect(f.bots.listTemplates().every(t=>t.revision.number===2)).toBe(true);
    expect(f.methods.status(id)?.available).toBe(true);
  });
  it('B066 unchanged generation explicitly disables a damaged method without overwriting bytes or advancing template/team versions',()=>{
    const f=fixture(),seed=installOfficialBotDistribution(f.bots,f.teams,f.methods),prior=f.bots.listTemplates();
    const id=f.methods.officialId('grilling'),info=f.methods.status(id)!;
    const target=join(f.methods.read(id,info.packageDigest,false).root,'CHECKS.md'),original=readFileSync(target);
    chmodSync(target,0o600);writeFileSync(target,'independent damage to current version');
    expect(installOfficialBotDistribution(f.bots,f.teams,f.methods)).toEqual(seed);
    expect(f.bots.listTemplates().map(t=>t.revision.id)).toEqual(prior.map(t=>t.revision.id));
    expect(f.teams.getTeamTemplate({templateId:seed.teamTemplateId}).revision.number).toBe(1);
    expect(f.registry.list().items.find(m=>m.id===id)).toMatchObject({present:false,status:'invalid'});
    expect(readFileSync(target,'utf8')).toBe('independent damage to current version');
    writeFileSync(target,original);chmodSync(target,0o400);
    expect(f.methods.status(id)?.available).toBe(false); // no silent readiness before complete re-registration
    expect(installOfficialBotDistribution(f.bots,f.teams,f.methods)).toEqual(seed);
    expect(f.methods.status(id)?.available).toBe(true);
    expect(f.registry.list().items.find(m=>m.id===id)).toMatchObject({present:true,status:'managed'});
    expect(f.bots.listTemplates()).toEqual(prior);
  });

});
