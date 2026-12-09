import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { runBundledMigrations, runMigrations, bundledMigrations } from '../../db/migrations';
import { BotConfigurationService } from './configuration-service';
import { BotContentStore } from './content-store';
import type { BotConfigInput } from '@shared/bot-config';

const roots:string[]=[];const connections:Database.Database[]=[];
afterEach(()=>{
  for (const db of connections.splice(0)) if(db.open)db.close();
  for (const root of roots.splice(0)) rmSync(root,{recursive:true,force:true});
});
const now=1796648000123;
function fixture(file=false){
  const root=mkdtempSync(join(tmpdir(),'wy-bot-config-'));roots.push(root);
  const db=new Database(file?join(root,'database.sqlite'):':memory:');connections.push(db);
  db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.prepare("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile-a','Real fixture config','codex',1,2)").run();
  db.prepare("INSERT INTO capability_registry(id,kind,name,runner,source_path,source_scope,source_label,validity,issues,managed,enabled,present,discovered_at,scanned_at) VALUES ('skill-a','skill','Fixture method','codex',?, 'global','fixture','valid','[]',1,1,1,1,1)").run(join(root,'skill'));
  const contentRoot=join(root,'bot-content');
  const service=new BotConfigurationService(db,contentRoot,{now:()=>now});
  const type=service.createWorkType({name:'Analysis'});
  const config:BotConfigInput={
    name:'分析员',description:'阅读受准材料并交付摘要',workTypeIds:[type.id],roleKeys:['author'],
    model:{kind:'profile',profileId:'profile-a',model:'fixture-model',effort:'high'},
    skills:[{kind:'catalog',capabilityId:'skill-a'}],avatar:{kind:'initials',color:'#aBcDeF'},
    soul:'# 我的身份\n以实际证据为准。',scope:'只分析确认的文档。',sop:'读取 -> 对照 -> 交付。',
  };
  return {root,db,contentRoot,service,type,config};
}
const rowCount=(db:Database.Database,table:'bot_templates'|'bot_template_revisions'|'bot_content_objects'|'bot_content_operations'|'bot_work_types')=>
  db.prepare('SELECT COUNT(*) AS n FROM '+table).pluck().get();

describe('M18 DEV-01a persistent Bot configuration',()=>{
  it('B002/B005: validates complete config, stable type identities and normalized duplicate names without leaking project or credential fields',()=>{
    const f=fixture();
    expect(()=>f.service.createWorkType({name:' ＡＮＡＬＹＳＩＳ '})).toThrow('已存在');
    expect(f.service.listWorkTypes()).toEqual([f.type]);
    for(const config of [
      {...f.config,sop:'   '},
      {...f.config,workTypeIds:[f.type.id,f.type.id]},
      {...f.config,workTypeIds:[randomUUID()]},
      {...f.config,reviewerInstanceId:randomUUID()},
      {...f.config,credentials:'synthetic forbidden field'},
      {...f.config,model:{kind:'profile',profileId:'missing',model:'x',effort:'high'}},
      {...f.config,skills:[{kind:'catalog',capabilityId:'not-registered'}]},
      {...f.config,model:{kind:'recommendation',driver:'codex',model:'unknown',effort:'high'}},
    ])expect(()=>f.service.createTemplate({config})).toThrow();
    expect(rowCount(f.db,'bot_templates')).toBe(0);expect(rowCount(f.db,'bot_content_operations')).toBe(0);
    const view=f.service.createTemplate({config:f.config});
    expect(view).toMatchObject({origin:{kind:'local'},state:'active',revision:{number:1,savedAt:now,config:{...f.config,avatar:{kind:'initials',color:'#abcdef'}}}});
    expect(view.referenceIssues).toEqual([{kind:'model-unverified',profileId:'profile-a',model:'fixture-model'},{kind:'skill-version-unverified',capabilityId:'skill-a'}]);
    expect(rowCount(f.db,'bot_content_objects')).toBe(3);
    const data=f.db.prepare('SELECT config_json FROM bot_template_revisions').pluck().get();
    expect(typeof data).toBe('string');expect(data).not.toContain(f.config.soul);
    expect(f.service.getTemplate({templateId:view.id})).toEqual(view);
    expect(f.db.pragma('foreign_key_check')).toEqual([]);
  });

  it('B014/B015: exact same-second versions, historical bytes, no-op and stale CAS; reopening preserves all versions',()=>{
    const f=fixture(true);
    const first=f.service.createTemplate({config:f.config});
    const v2=f.service.updateTemplate({templateId:first.id,expectedRevisionId:first.revision.id,config:{...f.config,sop:'步骤第二版'}});
    const noOp=f.service.updateTemplate({templateId:v2.id,expectedRevisionId:v2.revision.id,config:v2.revision.config});
    expect(noOp).toEqual(v2);expect(rowCount(f.db,'bot_template_revisions')).toBe(2);
    expect(()=>f.service.updateTemplate({templateId:first.id,expectedRevisionId:first.revision.id,config:{...f.config,sop:'旧窗口'} })).toThrow('发生变化');
    const v3=f.service.updateTemplate({templateId:v2.id,expectedRevisionId:v2.revision.id,config:{...f.config,sop:'步骤第三版'}});
    expect(v3.revision.id).not.toBe(v2.revision.id);expect(v3.revision.number).toBe(3);
    f.db.close();
    const reopened=new Database(join(f.root,'database.sqlite'));connections.push(reopened);reopened.pragma('foreign_keys=ON');
    expect(runBundledMigrations(reopened)).toEqual([]);
    const restored=new BotConfigurationService(reopened,f.contentRoot,{now:()=>now});
    const versions=restored.listTemplateHistory({templateId:first.id});
    expect(versions.map(x=>[x.number,x.savedAt,x.config.sop])).toEqual([[3,now,'步骤第三版'],[2,now,'步骤第二版'],[1,now,f.config.sop]]);
    expect(restored.getTemplate({templateId:first.id}).revision.id).toBe(v3.revision.id);
  });

  it('B003/B012: exact historical copy has independent ID, bodies and provenance; archive retains history and rejects stale state',()=>{
    const f=fixture(),first=f.service.createTemplate({config:f.config});
    const second=f.service.updateTemplate({templateId:first.id,expectedRevisionId:first.revision.id,config:{...f.config,name:'更新原件'}});
    const copy=f.service.copyTemplate({templateId:first.id,revisionId:first.revision.id,config:{...f.config,name:'复制旧版本'}});
    expect(copy.id).not.toBe(first.id);
    expect(copy.origin).toEqual({kind:'copied',sourceTemplateId:first.id,sourceRevisionId:first.revision.id});
    expect(copy.revision.number).toBe(1);
    expect(()=>f.service.getTemplateRevision({templateId:copy.id,revisionId:first.revision.id})).toThrow('归属不符');
    const archived=f.service.setArchived({templateId:first.id,expectedRevisionId:second.revision.id,expectedState:'active',archived:true});
    expect(archived.state).toBe('archived');
    expect(f.service.listTemplates().map(v=>v.id)).toEqual([copy.id]);
    expect(f.service.listTemplates({includeArchived:true})).toHaveLength(2);
    expect(()=>f.service.setArchived({templateId:first.id,expectedRevisionId:second.revision.id,expectedState:'active',archived:false})).toThrow('状态发生变化');
    expect(()=>f.service.updateTemplate({templateId:first.id,expectedRevisionId:second.revision.id,config:f.config})).toThrow('归档');
    expect(f.service.listTemplateHistory({templateId:first.id})).toHaveLength(2);
    expect(f.service.getTemplate({templateId:copy.id})).toEqual(copy);
  });

  it('B006: removed/disabled real references stay explicit missing or unverified, never imply authorization',()=>{
    const f=fixture();const first=f.service.createTemplate({config:f.config});
    f.db.prepare("UPDATE capability_registry SET enabled=0 WHERE id='skill-a'").run();
    f.db.prepare("DELETE FROM ai_profiles WHERE id='profile-a'").run();
    expect(f.service.getTemplate({templateId:first.id}).referenceIssues).toEqual([
      {kind:'profile-missing',profileId:'profile-a'},{kind:'skill-unavailable',capabilityId:'skill-a'},
    ]);
    const renamed=f.service.updateTemplate({templateId:first.id,expectedRevisionId:first.revision.id,config:{...f.config,name:'旧引用保留'}});
    expect(renamed.referenceIssues).toHaveLength(2);
    expect(()=>f.service.updateTemplate({templateId:renamed.id,expectedRevisionId:renamed.revision.id,config:{...f.config,skills:[{kind:'catalog',capabilityId:'fabricated'}]}})).toThrow('Skill 不存在');
    expect(f.service.getTemplate({templateId:first.id}).revision.id).toBe(renamed.revision.id);
  });

  it('B015/B019: a failed DB commit after native file preparation leaves prior pointer/objects intact and records abort',()=>{
    const f=fixture();const first=f.service.createTemplate({config:f.config});
    f.db.exec("CREATE TRIGGER fixture_fail_bot_revision BEFORE INSERT ON bot_template_revisions BEGIN SELECT RAISE(ABORT,'fixture transaction refusal'); END;");
    expect(()=>f.service.updateTemplate({templateId:first.id,expectedRevisionId:first.revision.id,config:{...f.config,sop:'未被接受的新版本'}})).toThrow('fixture transaction refusal');
    expect(f.service.getTemplate({templateId:first.id})).toEqual(first);
    expect(rowCount(f.db,'bot_template_revisions')).toBe(1);
    expect(rowCount(f.db,'bot_content_objects')).toBe(3);
    expect(f.db.prepare('SELECT state FROM bot_content_operations ORDER BY rowid').pluck().all()).toEqual(['committed','aborted']);
    expect(f.service.content.unsettled()).toEqual([]);
    expect(f.db.pragma('foreign_key_check')).toEqual([]);
  });

  it('B015/B061: missing/changed bytes and invalid private root fail closed, never advance pointers',()=>{
    const f=fixture();const first=f.service.createTemplate({config:f.config});
    const row=f.db.prepare("SELECT id FROM bot_content_objects WHERE owner_id=? AND content_kind='sop'").pluck().get(first.id);
    const dirs=readdirSync(join(f.contentRoot,'objects'));
    expect(dirs).toHaveLength(1);
    const file=join(f.contentRoot,'objects',dirs[0],String(row));
    const old=readFileSync(file);
    writeFileSync(file,Buffer.alloc(old.length,65));
    expect(()=>f.service.getTemplate({templateId:first.id})).toThrow('摘要不符');
    writeFileSync(file,old);
    expect(f.service.getTemplate({templateId:first.id})).toEqual(first);
    const other=join(f.root,'other');mkdirSync(other);const linked=join(f.root,'linked-root');symlinkSync(other,linked);
    const invalid=new BotConfigurationService(f.db,linked,{now:()=>now});
    expect(()=>invalid.createTemplate({config:f.config})).toThrow('目录身份无效');
    expect(readdirSync(other)).toEqual([]);
    expect(rowCount(f.db,'bot_templates')).toBe(1);
  });

  it('B004: rejects non-image content and unavailable decode before creating any revision',()=>{
    const f=fixture();
    const bad={...f.config,avatar:{kind:'image',mime:'image/png',base64:Buffer.from('not an image').toString('base64')}};
    const service=new BotConfigurationService(f.db,f.contentRoot,{now:()=>now,decodeAvatar:()=>({width:1,height:1})});
    expect(()=>service.createTemplate({config:bad})).toThrow('格式无效');
    expect(rowCount(f.db,'bot_content_operations')).toBe(0);
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ZxkAAAAASUVORK5CYII=','base64');
    expect(()=>f.service.createTemplate({config:{...f.config,avatar:{kind:'image',mime:'image/png',base64:png.toString('base64')}}})).toThrow('解码器不可用');
    expect(rowCount(f.db,'bot_template_revisions')).toBe(0);
  });

  it('BOT-19: prepared bytes are not readable before committed metadata and exact owner/operation verification',()=>{
    const f=fixture(),store=f.service.content;
    const owner={kind:'instance',id:randomUUID(),projectId:'p-one'} as const;
    const bytes=Buffer.from('harmless private method source');
    const prep=store.prepare(owner,[{kind:'sop',bytes}]),object=prep.objects[0].ref;
    expect(()=>store.read(owner,'sop',object)).toThrow('未处于有效提交状态');
    expect(store.unsettled()).toMatchObject([{id:prep.operationId,project_id:'p-one',state:'prepared'}]);
    expect(()=>store.register(prep)).toThrow('版本事务');
    f.db.transaction(()=>store.register(prep))();
    expect(store.read(owner,'sop',object)).toEqual(bytes);
    expect(store.unsettled()).toEqual([]);
    expect(()=>store.read({...owner,projectId:'p-other'},'sop',object)).toThrow('归属或版本不符');
    expect(()=>store.read({...owner,id:randomUUID()},'sop',object)).toThrow('归属或版本不符');
    expect(()=>store.read(owner,'scope',object)).toThrow('归属或版本不符');
    expect(object.digest).toBe(createHash('sha256').update(bytes).digest('hex'));
  });

  it('B064: new migration preserves production-shaped 0043 project/Agent/Registry data and rolls back aborted migration receipt',()=>{
    const db=new Database(':memory:');connections.push(db);db.pragma('foreign_keys=ON');
    const migrations=bundledMigrations(),firstBot=migrations.findIndex(entry=>entry.tag==='0044_bot_templates'),prefix=migrations.slice(0,firstBot);
    expect(prefix.at(-1)?.tag).toBe('0043_skill_collection_targets');
    runMigrations(db,prefix);
    db.prepare("INSERT INTO projects(id,name,created_at,updated_at) VALUES ('p','Old project',1,2)").run();
    db.prepare("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES ('old','Old Agent','codex',1,2)").run();
    const old=db.prepare('SELECT * FROM projects WHERE id=?').get('p');
    expect(()=>runMigrations(db,migrations,{recordCommit:()=>{throw new Error('fixture migration rollback');}})).toThrow('fixture migration rollback');
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name='bot_templates'").get()).toBeUndefined();
    expect(db.prepare('SELECT * FROM projects WHERE id=?').get('p')).toEqual(old);
    expect(runBundledMigrations(db)).toEqual(['0044_bot_templates','0045_bot_teams','0046_bot_work_launch','0047_bot_dynamic_plan','0048_bot_work_execution','0049_bot_admission_budget','0050_bot_memory','0051_bot_group_messages','0052_bot_group_conversations','0053_bot_member_queue_order']);
    expect(db.prepare('SELECT * FROM projects WHERE id=?').get('p')).toEqual(old);
    expect(db.prepare('SELECT id FROM ai_profiles WHERE id=?').get('old')).toEqual({id:'old'});
    expect(runBundledMigrations(db)).toEqual([]);
    expect(db.pragma('foreign_key_check')).toEqual([]);
  });
});


it('DEV17 independently actual WebP original native decoder through real Bot configuration create/version/invalid and old PNG/JPEG raster-inspect unchanged',async()=>{
  const {execFileSync}=await import('node:child_process'),{resolve,dirname}=await import('node:path'),{makeBotAvatarDecoder}=await import('./avatar-decoder');
  const out=join(dirname(process.env.WILLYOU_TEST_CACHE_DIR!),'actual-helper-and-receipts');mkdirSync(out,{recursive:true});
  const root=resolve(dirname(process.env.WILLYOU_TEST_CACHE_DIR!),'..'),inputs=join(root,'original-b004-inputs'),manifest=JSON.parse(readFileSync(join(inputs,'manifest.json'),'utf8')),
    exe=join(out,'willyou-files'),source=resolve('native/files/broker.mm'),sha=(x:Buffer)=>createHash('sha256').update(x).digest('hex');
  const args=['clang++','-std=c++17','-fobjc-arc','-O1','-Wno-deprecated-declarations','-framework','Foundation','-framework','AppKit','-framework','ImageIO','-framework','CoreGraphics','-framework','CoreText',source,'-o',exe];
  writeFileSync(join(out,'compile-command.json'),JSON.stringify({argv:['xcrun',...args],sourceSha256:sha(readFileSync(source)),nativeActualSource:true},null,2));
  execFileSync('xcrun',args,{stdio:'pipe',timeout:120000});
  const original=readFileSync(join(inputs,'B004-valid-3.webp')),originalHash=sha(original);expect(originalHash).toBe('8c15c8896f86faff2a21e195517bced6bc77002ea6ac57629b902d0b8b75210e');
  const native=new Map<string,unknown>(),inspect=(operation:string,mime:string,data:Buffer)=>JSON.parse(execFileSync(exe,[],{input:JSON.stringify({operation,mime,base64:data.toString('base64')}),encoding:'utf8',stdio:['pipe','pipe','pipe'],timeout:5000,maxBuffer:64*1024}));
  for(const [name,mime] of [['B004-valid-1.png','image/png'],['B004-valid-2.jpg','image/jpeg']] as const){
    const bytes=readFileSync(join(inputs,name));expect(sha(bytes)).toBe(manifest[name].sha256);
    const result=inspect('raster-inspect',mime,bytes);expect(result).toEqual({result:{width:manifest[name].size[0],height:manifest[name].size[1]}});
    native.set(name,{sha256:sha(bytes),response:result});expect(()=>inspect('avatar-webp-inspect',mime,bytes)).toThrow();
  }
  expect(()=>inspect('raster-inspect','image/webp',original)).toThrow();
  expect(()=>inspect('raster-preview','image/webp',original)).toThrow();
  const ready=inspect('avatar-webp-inspect','image/webp',original);expect(ready).toEqual({result:{width:64,height:64}});
  let primaryCalls=0;const decode=makeBotAvatarDecoder(()=>{primaryCalls++;return null;},exe);
  expect(decode(original)).toEqual({width:64,height:64});expect(primaryCalls).toBe(0); // WebP-only actual route; primary nativeImage old result retained elsewhere.
  const f=fixture(true),service=new BotConfigurationService(f.db,f.contentRoot,{now:()=>now,decodeAvatar:decode});
  const first=service.createTemplate({config:f.config});
  const webp={kind:'image' as const,mime:'image/webp' as const,base64:original.toString('base64')};
  const updated=service.updateTemplate({templateId:first.id,expectedRevisionId:first.revision.id,config:{...first.revision.config,avatar:webp}});
  expect(updated.id).toBe(first.id);expect(updated.revision.number).toBe(2);expect(updated.revision.config.avatar).toEqual(webp);
  const raw=JSON.parse(String(f.db.prepare('SELECT config_json FROM bot_template_revisions WHERE id=?').pluck().get(updated.revision.id)));
  expect(raw.avatar).toMatchObject({kind:'image',mime:'image/webp',content:{digest:originalHash}});
  expect(service.content.read({kind:'template',id:updated.id,projectId:null},'avatar',raw.avatar.content)).toEqual(original);
  const before={templates:rowCount(f.db,'bot_templates'),revisions:rowCount(f.db,'bot_template_revisions'),objects:rowCount(f.db,'bot_content_objects'),operations:rowCount(f.db,'bot_content_operations')};
  const badOriginal=readFileSync(join(inputs,'B004-invalid-nonimage.png')),truncated=original.subarray(0,original.length-1);
  for(const invalid of [{kind:'image' as const,mime:'image/png' as const,base64:badOriginal.toString('base64')},{...webp,base64:truncated.toString('base64')},{...webp,mime:'image/jpeg' as const}]){
    expect(()=>service.updateTemplate({templateId:first.id,expectedRevisionId:updated.revision.id,config:{...updated.revision.config,avatar:invalid}})).toThrow('头像');
    expect(service.getTemplate({templateId:first.id})).toEqual(updated);
    expect({templates:rowCount(f.db,'bot_templates'),revisions:rowCount(f.db,'bot_template_revisions'),objects:rowCount(f.db,'bot_content_objects'),operations:rowCount(f.db,'bot_content_operations')}).toEqual(before);
  }
  // Current and original history are real persistent SQLite/content facts.
  f.db.close();const db=new Database(join(f.root,'database.sqlite'));connections.push(db);db.pragma('foreign_keys=ON');expect(runBundledMigrations(db)).toEqual([]);
  const reopened=new BotConfigurationService(db,f.contentRoot,{now:()=>now,decodeAvatar:decode});
  expect(reopened.getTemplate({templateId:first.id})).toEqual(updated);
  expect(reopened.listTemplateHistory({templateId:first.id}).map(x=>[x.number,x.config.avatar])).toEqual([[2,webp],[1,first.revision.config.avatar]]);
  expect(reopened.content.read({kind:'template',id:updated.id,projectId:null},'avatar',raw.avatar.content)).toEqual(original);
  expect(db.pragma('foreign_key_check')).toEqual([]);expect(sha(readFileSync(join(inputs,'B004-valid-3.webp')))).toBe(originalHash);
  const data={nativeSourceSha256:sha(readFileSync(source)),compiledActualHelperSha256:sha(readFileSync(exe)),webp:{sha256:originalHash,bytes:original.length,dimensions:ready,actualStorageRef:raw.avatar.content},oldRaster:Object.fromEntries(native),templateId:first.id,firstRevision:first.revision.id,secondRevision:updated.revision.id,actualCountsAfterInvalid:before,originalBytesPreserved:true,physicalReopen:true,actualAppUI:false,actualSystemChooser:false,semanticNote:'Native helper and SQL/file persistence; original primary nativeImage behavior was observed in E and not simulated as pass here.'};
  writeFileSync(join(out,'actual-service-evidence.json'),JSON.stringify(data,null,2));console.info('DEV17-B004-actual-service',JSON.stringify(data));
},120000);


it('DEV17-B004 independent strict byte-only input contract rejects path-shaped invalid values without touching own sibling sample or creating revision',async()=>{
 const {dirname,resolve}=await import('node:path'),{createRequire,syncBuiltinESMExports}=await import('node:module'),{makeBotAvatarDecoder}=await import('./avatar-decoder');
 const output=resolve(dirname(process.env.WILLYOU_TEST_CACHE_DIR!)),evidenceRoot=resolve(output,'..'),helper=join(evidenceRoot,'actual-configuration-integration/actual-helper-and-receipts/willyou-files'),sha=(v:Buffer)=>createHash('sha256').update(v).digest('hex');
 expect(sha(readFileSync(helper))).toBe('7c8b8402cfe8ad85968bf4359aacaa3a89e3a9612954880b2be8fd78e9a40a65');
 const f=fixture(true),sibling=mkdtempSync(join(tmpdir(),'wy-b004-own-sibling-'));roots.push(sibling);
 expect(dirname(sibling)).toBe(dirname(f.root));expect(sibling).not.toBe(f.root);
 const sample=join(sibling,'synthetic-sibling-avatar-contract.txt'),marker='Owned isolated sibling sample '+randomUUID(),original=Buffer.from(marker,'utf8');
 writeFileSync(sample,original);
 const require=createRequire(import.meta.url),fs=require('node:fs') as typeof import('node:fs'),prior=fs.statSync(sample),beforeHash=sha(readFileSync(sample));
 const bytes=readFileSync(join(evidenceRoot,'original-B004-valid-3.webp'));expect(sha(bytes)).toBe('8c15c8896f86faff2a21e195517bced6bc77002ea6ac57629b902d0b8b75210e');
 const decode=makeBotAvatarDecoder(()=>null,helper);let decoderCalls=0;
 const service=new BotConfigurationService(f.db,f.contentRoot,{now:()=>now,decodeAvatar:value=>{decoderCalls++;return decode(value);}}),
  avatar={kind:'image' as const,mime:'image/webp' as const,base64:bytes.toString('base64')},first=service.createTemplate({config:{...f.config,avatar}});
 expect(first.revision.number).toBe(1);expect(decoderCalls).toBe(1);
 const tables=['bot_templates','bot_template_revisions','bot_content_objects','bot_content_operations','bot_work_events'] as const,
  snapshot=()=>Object.fromEntries(tables.map(t=>[t,f.db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()]));
 const initial=snapshot(),clearView=service.getTemplate({templateId:first.id}),callsBefore=decoderCalls,observed:string[]=[],errors:{label:string;message:string}[]=[];
 // Transparent pass-through instrumentation on actual synchronous filesystem
 // APIs used by the production synchronous service. It never grants access or
 // changes return values; positive control establishes it sees our own sample.
 const functions=['readFileSync','openSync','writeFileSync','appendFileSync','unlinkSync','renameSync'] as const,methods=fs as unknown as Record<string,(...args:unknown[])=>unknown>,
  originals=new Map<string,(...args:unknown[])=>unknown>();
 try{
  for(const name of functions){const real=methods[name];originals.set(name,real);methods[name]=function(...args:unknown[]){if(args.slice(0,name==='renameSync'?2:1).some(arg=>arg===sample))observed.push(name);return Reflect.apply(real,fs,args);};}
  syncBuiltinESMExports();
  // Positive control through actual imported fs binding, then discard only
  // positive control record before ordinary malformed-input validation.
  expect(readFileSync(sample)).toEqual(original);expect(observed).toContain('readFileSync');observed.length=0;
  const malformed=[
   {label:'unsupported path property',avatar:{...avatar,path:sample}},
   {label:'path instead of mandatory byte field',avatar:{kind:'image',mime:'image/webp',path:sample}},
   {label:'path string in byte encoding field',avatar:{...avatar,base64:sample}},
  ];
  for(const bad of malformed){
   let error:unknown;try{service.updateTemplate({templateId:first.id,expectedRevisionId:first.revision.id,config:{...first.revision.config,avatar:bad.avatar}});}catch(e){error=e;}
   expect(error).toBeInstanceOf(Error);const message=(error as Error).message;expect(message).not.toContain(marker);expect(message).not.toContain(sample);
   errors.push({label:bad.label,message});
   expect(service.getTemplate({templateId:first.id})).toEqual(clearView);
   expect(snapshot()).toEqual(initial);expect(decoderCalls).toBe(callsBefore);
  }
  expect(observed).toEqual([]);
 }finally{
  for(const [name,original] of originals)methods[name]=original;
  syncBuiltinESMExports();
 }
 const after=fs.statSync(sample);expect(readFileSync(sample)).toEqual(original);expect(sha(readFileSync(sample))).toBe(beforeHash);
 expect([after.dev,after.ino,after.size,after.mtimeMs]).toEqual([prior.dev,prior.ino,prior.size,prior.mtimeMs]);
 expect(JSON.stringify({snapshot:snapshot(),view:service.getTemplate({templateId:first.id})})).not.toContain(marker);
 expect(f.db.pragma('foreign_key_check')).toEqual([]);
 const data={siblingOwnFixture:true,ownSampleShaBefore:beforeHash,ownSampleShaAfter:sha(readFileSync(sample)),identityUnchanged:true,
  actualFsPassThroughPositiveControl:true,observedSampleFsOperationsDuringInvalidRequests:observed,actualDecoderCallsBeforeAndAfter:[callsBefore,decoderCalls],
  invalidRequests:errors,exactCurrentTemplateId:first.id,exactCurrentRevisionId:first.revision.id,revisionCount:rowCount(f.db,'bot_template_revisions'),objects:rowCount(f.db,'bot_content_objects'),operations:rowCount(f.db,'bot_content_operations'),
  noNewEventsOrResponseMarker:true,scope:'actual synchronous Node filesystem methods under transparent observation, exact strict byte-only service input; not generalized OS audit, no actual external/daily file access'};
 mkdirSync(join(output,'actual-contract-evidence'),{recursive:true});writeFileSync(join(output,'actual-contract-evidence','path-input-result.json'),JSON.stringify(data,null,2));console.info('DEV17-B004-PATH-CONTRACT',JSON.stringify(data));
});
