import Database from 'better-sqlite3';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {runBundledMigrations} from '../../db/migrations';
import {providerModelSchema,type RunConfigView,type ProviderView} from '@shared/ai-agents';
import {BotConfigurationService} from './configuration-service';
import {BotDraftService} from './draft-service';
const cleanup:()=>void=()=>{for(const f of fixtures.splice(0))f();};const fixtures:Array<()=>void>=[];afterEach(cleanup);
const profile:RunConfigView={id:'fixture-profile',name:'Fixture text author',toolId:'fixture-tool',kind:'claude',source:'provider',providerId:'fixture-provider',models:['fixture-model'],defaultModel:'fixture-model',homeVisible:true,isDefault:true,loggedOut:false,nameCustomized:true,order:0,available:true,legacyReason:null};
const provider:ProviderView={id:'fixture-provider',name:'Fixture provider',preset:null,endpoints:{anthropic:'https://fixture.invalid/v1'},authType:'api-key',hasKey:true,identityRevision:1,
 models:[providerModelSchema.parse({id:'fixture-model',name:'Fixture model',availability:{claude:'available'}})],recommended:{},refreshedAt:null};
const candidate={name:'记录整理员',description:'合法普通内部文档',soul:'确认身份',scope:'仅指定内容',sop:'阅读并整理，明确限制',roleKeys:['writer']};
function fixture(fetchImpl:typeof fetch,config=profile){
  const root=mkdtempSync(join(tmpdir(),'wy-ai-draft-')),db=new Database(':memory:');runBundledMigrations(db);db.pragma('foreign_keys=ON');
  db.prepare("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-profile','fixture','claude',1,2)").run();
  const bots=new BotConfigurationService(db,join(root,'config')),assertCurrent=vi.fn();
  const service=new BotDraftService({configs:()=>[config],providers:()=>[provider]},{runtimeConnection:()=>({target:{endpoints:provider.endpoints,key:'SYNTHETIC_TEST_KEY',authType:'api-key' as const},assertCurrent})},bots,{fetch:fetchImpl});
  fixtures.push(()=>{service.close();db.close();rmSync(root,{recursive:true,force:true});});return {root,db,bots,service,assertCurrent};
}
const response=(value:unknown,model='fixture-model',finish='end_turn')=>new Response(JSON.stringify({model,stop_reason:finish,content:[{type:'text',text:JSON.stringify(value)}]}),{status:200,headers:{'content-type':'application/json'}});
const request=()=>({requestId:randomUUID(),kind:'bot' as const,profileId:profile.id,model:'fixture-model',prompt:'内部文档整理，不接触任何外部系统'});
describe('B003 AI draft is explicit pure text, original identity and confirmed save (synthetic provider transport only)',()=>{
  it('DEV40b supplies the exact candidate JSON schema and reports invalid fields without echoing model data',async()=>{
    const privateMarker='SYNTHETIC_INVALID_VALUE_NOT_FOR_DISPLAY';
    const transport=vi.fn(async(_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
      const {system}=JSON.parse(init!.body as string);
      const contract=JSON.parse(system.split('必须符合以下 JSON Schema：')[1]);
      expect(contract).toMatchObject({additionalProperties:false,properties:{soul:{type:'string'},scope:{type:'string'},sop:{type:'string'},roleKeys:{type:'array'}}});
      expect(new Set(contract.required)).toEqual(new Set(['name','description','soul','scope','sop','roleKeys']));
      return response({...candidate,soul:{text:privateMarker},unapprovedField:privateMarker});
    });
    const f=fixture(transport as typeof fetch),d=request();
    let error='';try{await f.service.generate(17,d);}catch(e){error=String(e);}
    expect(error).toContain('实际 AI 草稿结构未核证');expect(error).toContain('soul');expect(error).toContain('额外字段');
    expect(error).not.toContain(privateMarker);expect(error).not.toContain('unapprovedField');
    await expect(f.service.generate(17,d)).rejects.toThrow('实际 AI 草稿结构未核证');expect(transport).toHaveBeenCalledTimes(1);
    expect(f.bots.listTemplates()).toHaveLength(0);expect(f.db.prepare('SELECT count(*) FROM tasks').pluck().get()).toBe(0);
  });
  it('DEV40b sends the team candidate schema without allowing unknown template or lead identity',async()=>{
    const mock=vi.fn(async(_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
      const {system}=JSON.parse(init!.body as string);
      const contract=JSON.parse(system.split('必须符合以下 JSON Schema：')[1]);
      expect(contract).toMatchObject({additionalProperties:false,properties:{templateIds:{type:'array'},missingRoles:{type:'array'}}});
      expect(new Set(contract.required)).toEqual(new Set(['name','description','templateIds','leadTemplateId','missingRoles']));
      return response({name:'独立文本团队',description:'无对应合成模板',templateIds:[],leadTemplateId:null,missingRoles:['编辑']});
    });
    const f=fixture(mock as typeof fetch);const draft=await f.service.generate(3,{...request(),kind:'team'});
    expect(draft).toMatchObject({kind:'team',picked:[],candidate:{leadTemplateId:null}});expect(f.bots.listTemplates()).toHaveLength(0);
    expect(mock).toHaveBeenCalledTimes(1);
  });
  it('DEV40 accepts the final JSON with separate Claude thinking and never stores or exposes the thinking block',async()=>{
    const hidden='SYNTHETIC_REASONING_ONLY';
    const transport=vi.fn(async()=>new Response(JSON.stringify({model:'fixture-model',stop_reason:'end_turn',content:[
      {type:'thinking',thinking:hidden,signature:'synthetic-opaque-signature'},{type:'text',text:JSON.stringify(candidate)},
    ]}),{status:200,headers:{'content-type':'application/json'}}));
    const f=fixture(transport as typeof fetch),d=request();const preview=await f.service.generate(17,d);
    expect(preview.candidate).toEqual(candidate);expect(JSON.stringify(preview)).not.toContain(hidden);
    expect(await f.service.generate(17,d)).toEqual(preview);expect(transport).toHaveBeenCalledTimes(1);
    expect(f.service.cancel(17,d.requestId)).toEqual({state:'cancelled'});expect(()=>f.service.source(17,d.requestId)).toThrow('来源');
    expect(f.bots.listTemplates()).toHaveLength(0);expect(f.db.prepare('SELECT count(*) FROM tasks').pluck().get()).toBe(0);
  });
  it('sends one exact selected text-only provider model request, never saves until a separate local user save with original source',async()=>{
    const transport=vi.fn(async(_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
      const body=JSON.parse(init!.body as string);expect(body.model).toBe('fixture-model');expect(body.stream).toBe(false);expect(body.tools).toBeUndefined();
      expect(body.messages[0].content).toContain('内部文档整理');expect(body.messages[0].content).not.toContain('SYNTHETIC_TEST_KEY');return response(candidate);
    });
    const f=fixture(transport as typeof fetch),d=request();const preview=await f.service.generate(17,d);
    expect(await f.service.generate(17,d)).toEqual(preview);expect(transport).toHaveBeenCalledTimes(1);
    expect(()=>f.service.generate(17,{...d,prompt:'different intent'})).toThrow('意图');
    expect(()=>f.service.source(22,d.requestId)).toThrow('来源');
    expect(f.bots.listTemplates()).toHaveLength(0);expect(f.db.prepare('SELECT count(*) FROM tasks').pluck().get()).toBe(0);
    const config={...candidate,avatar:{kind:'initials',color:'#123456'},workTypeIds:[],model:{kind:'profile',profileId:profile.id,model:'fixture-model',effort:null},skills:[]};
    expect(()=>f.bots.createTemplate({config,draftReceiptId:d.requestId})).toThrow('来源');
    const saved=f.bots.createTemplate({config,draftReceiptId:d.requestId},f.service.source(17,d.requestId));
    expect(saved.origin).toMatchObject({kind:'local',draftSource:{requestId:d.requestId,model:'fixture-model',profileId:profile.id}});
  });
  it('cancellation, profile mismatch and wrong actual response model cannot produce or save a draft; no automatic retry',async()=>{
    const t=vi.fn(async()=>response(candidate,'unexpected-model')),f=fixture(t as typeof fetch);
    await expect(f.service.generate(1,{...request(),model:'other'})).rejects.toThrow('Profile');expect(t).not.toHaveBeenCalled();
    const original=request();await expect(f.service.generate(1,original)).rejects.toThrow('未核证');expect(t).toHaveBeenCalledTimes(1);
    const valid=fixture(vi.fn(async()=>response(candidate)) as typeof fetch),d=request();await valid.service.generate(1,d);valid.service.cancel(1,d.requestId);
    expect(()=>valid.service.source(1,d.requestId)).toThrow('来源');
    expect(()=>valid.service.generate(1,d)).toThrow('已取消');expect(valid.bots.listTemplates()).toHaveLength(0);
    expect(valid.db.prepare('SELECT count(*) FROM bot_templates').pluck().get()).toBe(0);
  });
  it('B010 team draft only references actual current template revisions and neither creates new templates nor team; fabricated ID is refused',async()=>{
    const candidateTeam={name:'独立内容团队',description:'只核现有文本',templateIds:[] as string[],leadTemplateId:null as string|null,missingRoles:['实际模板目录无此角色']};
    const call=vi.fn(async()=>response(candidateTeam));const f=fixture(call as typeof fetch),d={...request(),kind:'team'};
    const result=await f.service.generate(1,d);expect(result).toMatchObject({kind:'team',candidate:candidateTeam,picked:[]});
    expect(f.db.prepare('SELECT count(*) FROM bot_teams').pluck().get()).toBe(0);
    const fake=randomUUID();candidateTeam.templateIds=[fake];candidateTeam.leadTemplateId=fake;
    await expect(f.service.generate(1,{...d,requestId:randomUUID()})).rejects.toThrow('不存在的模板');
    expect(f.bots.listTemplates()).toHaveLength(0);
  });
});
