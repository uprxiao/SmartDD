import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import * as schema from '../../db/schema';
import {SecretsStore} from '../../secrets';
import {AgentService} from '../ai/agent-service';
import {ProviderService} from '../ai/provider-service';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {OfficialBotMethods} from './official-methods';
import {installOfficialBotDistribution} from './official-seeds';
import {BotDraftService} from './draft-service';
const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const publicToken='wy-dev40-public-text-draft-only',marker=Buffer.from('WY-DEV40-PUBLIC-FIXTURE-CIPHER');
const fields={bot:['name','description','soul','scope','sop','roleKeys'],team:['name','description','templateIds','leadTemplateId','missingRoles']};

it('DEV40c actual explicit new pure-text draft I: separate local save or absent-role team cancel',async()=>{
 const root=realpathSync(process.env.WY_DEV40_ROOT!);expect(root).toMatch(/^\/private\/tmp\/willyou-bot-development\.[^/]+\/DEV40d-team-synthetic-I$/);
 const live=process.env.WY_DEV40_MODE==='actual';expect(live||process.env.WY_DEV40_MODE==='offline').toBe(true);const contract=JSON.parse(readFileSync(join(root,'case-contract.json'),'utf8'));const kind=contract.kind as 'bot'|'team';expect(['bot','team']).toContain(kind);
 expect(sha(readFileSync(join(root,'../DEV40b-source-manifest.json')))).toBe(contract.sourceManifestSha256);expect(contract.providerLimit).toBe(1);
 const meta=JSON.parse(readFileSync(join(root,'previous-verified-metadata.json'),'utf8'));const offline=live?JSON.parse(readFileSync(join(root,'offline-i-result.json'),'utf8')):null;
 const endpoint=live?JSON.parse(readFileSync(join(root,'bridge-ready.json'),'utf8')).endpoint:'http://127.0.0.1:1';expect(endpoint).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
 const data=join(root,'private-fixture-data');if(!live){expect(existsSync(data)).toBe(false);mkdirSync(data,{mode:0o700});}else expect(existsSync(join(data,'smartdd.db'))&&offline.steps.includes('offline no-save/cancel')).toBe(true);
 const db=new Database(join(data,'smartdd.db'));if(!live)runBundledMigrations(db);db.pragma('foreign_keys=ON');const orm=drizzle(db,{schema});const insert=(table:string,row:Record<string,unknown>)=>{const keys=Object.keys(row);db.prepare('INSERT INTO '+table+'('+keys.join(',')+') VALUES('+keys.map(()=>'?').join(',')+')').run(...Object.values(row));};
 const publicRef='provider:'+meta.provider.id+':key';const secret=new SecretsStore(orm,{isAvailable:()=>true,encrypt:value=>{expect(value).toBe(publicToken);return marker;},decrypt:value=>{expect(value.equals(marker)).toBe(true);return publicToken;}});
 if(!live){insert('ai_tools',meta.tool);insert('ai_profiles',meta.profile);insert('ai_providers',{...meta.provider,endpoints:JSON.stringify({anthropic:endpoint}),secret_ref:publicRef,key_hint:'public'});insert('ai_run_configs',meta.runConfig);secret.set(publicRef,publicToken);}
 else{expect(db.prepare('SELECT count(*) FROM ai_providers WHERE id=? AND endpoints=?').pluck().get(meta.provider.id,JSON.stringify({anthropic:'http://127.0.0.1:1'}))).toBe(1);db.prepare('UPDATE ai_providers SET endpoints=? WHERE id=?').run(JSON.stringify({anthropic:endpoint}),meta.provider.id);}
 const agents=new AgentService(orm,secret),providers=new ProviderService(orm,secret,agents),methodStore=new OfficialBotMethods(db,data),bots=new BotConfigurationService(db,join(data,'bot-content'),{officialMethodAvailable:id=>methodStore.status(id)?.available===true}),teams=new BotTeamService(bots);
 if(!live){expect(contract.catalogPolicy).toBe('PURE_SYNTHETIC_ONLY');for(const sample of contract.syntheticTemplates)bots.createTemplate({config:{...sample,avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],model:{kind:'profile',profileId:meta.profile.id,model:contract.model,effort:null},skills:[],soul:'只处理本轮合成文字',scope:'不访问任何外部系统',sop:'核对示例文字并标注缺项'}});}
 const snapshot=()=>Object.fromEntries(['bot_templates','bot_template_revisions','bot_team_templates','bot_team_template_revisions','bot_teams','bot_instances','bot_works','bot_work_runs','bot_execution_attempts','tasks','capability_runs','app_secrets'].map(t=>[t,db.prepare('SELECT count(*) FROM '+t).pluck().get()]));
 const currentTemplates=()=>bots.listTemplates().map(t=>({id:t.id,revisionId:t.revision.id,digest:t.revision.digest}));const before=snapshot(),templatesBefore=currentTemplates();expect(templatesBefore).toHaveLength(2);expect(bots.listTemplates().every(x=>x.origin.kind==='local')).toBe(true);expect(db.prepare("SELECT count(*) FROM bot_team_templates").pluck().get()).toBe(0);expect(before).toMatchObject({bot_teams:0,bot_instances:0,bot_works:0,bot_work_runs:0,bot_execution_attempts:0,tasks:0,capability_runs:0});if(live){expect(before).toEqual(offline.before);expect(templatesBefore).toEqual(offline.templatesBefore);}
 const profile=agents.configs().find(p=>p.id===meta.profile.id)!;expect(profile).toMatchObject({available:true,source:'provider',providerId:meta.provider.id,kind:'claude',models:[contract.model]});
 const r={schema:1,mode:live?'actual-I':'offline-shape-only',case:contract.case,kind,requestId:randomUUID(),actualProviderIssued:false,expectedBodySha256:'',catalogSha256:null as string|null,profile:{id:profile.id,providerId:meta.provider.id,model:contract.model},before,templatesBefore,steps:[] as string[],error:null as string|null,after:null as any};expect(contract.priorRequestIds).not.toContain(r.requestId);const save=()=>writeFileSync(join(root,live?'actual-i-result.json':'offline-i-result.json'),JSON.stringify(r,null,2)+'\n',{mode:0o600});save();
 let localCount=0;const adapter=async(url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
  expect(String(url)).toBe(endpoint+'/v1/messages');expect(init!.method).toBe('POST');const body=JSON.parse(String(init!.body));expect(Object.keys(body).sort()).toEqual(['max_tokens','messages','model','stream','system']);expect(body.model).toBe(contract.model);expect(body.max_tokens).toBe(4096);expect(body.stream).toBe(false);expect((init!.headers as Record<string,string>).Authorization).toBe('Bearer '+publicToken);const parsed=JSON.parse(body.messages[0].content);expect(parsed.description).toBe(contract.prompt);expect(Object.keys(parsed).sort()).toEqual(kind==='bot'?['description']:['availableTemplates','description']);const schema=JSON.parse(body.system.split('必须符合以下 JSON Schema：')[1]);expect(schema.additionalProperties).toBe(false);expect(new Set(schema.required)).toEqual(new Set(fields[kind]));r.expectedBodySha256=sha(String(init!.body));if(kind==='team'){expect(parsed.availableTemplates).toEqual(bots.listTemplates().map(t=>({id:t.id,revisionId:t.revision.id,name:t.revision.config.name,description:t.revision.config.description,roleKeys:t.revision.config.roleKeys})));expect(parsed.availableTemplates.map(({name,description,roleKeys})=>({name,description,roleKeys})).sort((a,b)=>a.name.localeCompare(b.name))).toEqual([...contract.syntheticTemplates].sort((a,b)=>a.name.localeCompare(b.name)));r.catalogSha256=sha(JSON.stringify(parsed.availableTemplates));}
  expect(++localCount).toBe(1);if(live){expect(r.expectedBodySha256).toBe(offline.expectedBodySha256);expect(r.catalogSha256).toBe(offline.catalogSha256);r.actualProviderIssued=true;r.steps.push('exact current no-tool request shape');save();return fetch(url,init);}
  const candidate=kind==='bot'?{name:'合成邮票清单编辑',description:'合成纯文本资料校对',soul:'仅核对合成资料',scope:'不访问其他系统',sop:'核对清单与记录缺项',roleKeys:['editor']}:{name:'合成纸质资料团队',description:'仅纸质资料核对',templateIds:[],leadTemplateId:null,missingRoles:contract.expectedMissing};r.steps.push('exact current no-tool request shape');save();return new Response(JSON.stringify({model:contract.model,stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(candidate)}]}),{status:200,headers:{'content-type':'application/json'}});
 };
 const service=new BotDraftService(agents,providers,bots,{fetch:adapter as typeof fetch});const owner=91,d={requestId:r.requestId,kind,profileId:profile.id,model:contract.model,prompt:contract.prompt};
 try{
  const actual=await service.generate(owner,d);expect(actual.kind).toBe(kind);expect(actual.source).toMatchObject({requestId:r.requestId,profileId:profile.id,providerId:meta.provider.id,model:contract.model});expect(snapshot()).toEqual(before);expect(await service.generate(owner,d)).toEqual(actual);expect(localCount).toBe(1);r.steps.push('structured original preview; no implicit save and same receipt');(r as any).source=actual.source;(r as any).name=actual.candidate.name;save();
  if(!live){expect(service.cancel(owner,d.requestId)).toEqual({state:'cancelled'});expect(snapshot()).toEqual(before);r.steps.push('offline no-save/cancel');}
  else if(kind==='bot'){
   if(actual.kind!=='bot')throw Error('Actual kind mismatch');expect(actual.candidate.roleKeys).toEqual(['editor']);
   const approved={...actual.candidate,avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],model:{kind:'profile',profileId:profile.id,model:contract.model,effort:null},skills:[]};expect(()=>bots.createTemplate({config:approved,draftReceiptId:d.requestId})).toThrow('来源');
   const saved=bots.createTemplate({config:approved,draftReceiptId:d.requestId},service.source(owner,d.requestId));expect(saved.origin).toMatchObject({kind:'local',draftSource:actual.source});expect(saved.revision.number).toBe(1);expect(templatesBefore.map(t=>currentTemplates().find(v=>v.id===t.id))).toEqual(templatesBefore);expect(snapshot()).toEqual({...before,bot_templates:7,bot_template_revisions:7});(r as any).saved={id:saved.id,revisionId:saved.revision.id,draftSource:actual.source,roleKeys:saved.revision.config.roleKeys,noSkills:saved.revision.config.skills.length===0};r.steps.push('explicit separate local save of original candidate only');
  }else{
   if(actual.kind!=='team')throw Error('Actual kind mismatch');expect(actual.candidate.templateIds).toEqual([]);expect(actual.candidate.leadTemplateId).toBeNull();expect(actual.picked).toEqual([]);for(const name of contract.expectedMissing)expect(actual.candidate.missingRoles).toContain(name);
   (r as any).candidateSummary={templateCount:0,lead:null,missingRoles:actual.candidate.missingRoles};expect(service.cancel(owner,d.requestId)).toEqual({state:'cancelled'});expect(snapshot()).toEqual(before);expect(currentTemplates()).toEqual(templatesBefore);r.steps.push('missing role list only; cancel no team/instance/Work/permission');
  }
  r.after=snapshot();save();
 }catch(error){r.error='actual-'+(error instanceof Error?error.constructor.name:'unknown');if(error instanceof Error&&/^实际 AI 草稿结构未核证：[a-zA-Z、额外字段草稿结构]+；未保存任何配置$/.test(error.message))(r as any).safeFieldDiagnostic=error.message;r.after=snapshot();save();throw Error('Original operation stopped; do not retry.');}
 finally{service.close();db.close();}
 if(live&&kind==='bot'&&!r.error){const reopened=new Database(join(data,'smartdd.db'),{readonly:true});try{const service2=new BotConfigurationService(reopened,join(data,'bot-content'));const stored=service2.getTemplate({templateId:(r as any).saved.id});expect(stored.origin).toMatchObject({kind:'local',draftSource:(r as any).source});expect(stored.revision.id).toBe((r as any).saved.revisionId);(r as any).reopenedOriginalDraftSource=true;save();}finally{reopened.close();}}
},85000);
