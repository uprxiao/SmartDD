import {it,expect} from 'vitest';
import {join} from 'node:path';
import {readFileSync,writeFileSync,realpathSync,statSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {randomUUID} from 'node:crypto';
import {openManagedDatabase} from './managed-client';
import {bundledMigrations,planMigrations} from './migrations';
import {SecretsStore} from '../secrets';
import {AgentService} from '../core/ai/agent-service';
import {AgentToolService} from '../core/ai/agent-tools';
import {ProviderService} from '../core/ai/provider-service';
import {migrateAgentProfiles} from '../core/ai/agent-migration';
import {nativeExecutableIdentity} from '../core/ai/runner-detect';
import {applicationChildEnvironment} from '../launch-env';
import {MacProcessIdentityReader} from '../core/applications/process-identity';
import {BotConfigurationService} from '../core/bots/configuration-service';
import {botConfigInputSchema} from '@shared/bot-config';
import {verifiedPresetProtocol} from '@shared/ai-provider-presets';

it('B002 offline physical database + actual installed tool detection + production saved untested public local reference; no UI mutation, key, provider request or native grant',async()=>{
 const root=realpathSync(process.env.WY_B002_ROOT!),data=realpathSync(join(root,'userData')),home=realpathSync(join(root,'home')),cli=realpathSync(join(root,'cli-home')),dbFile=join(data,'smartdd.db');
 expect(root.startsWith('/private/tmp/willyou-bot-development.')).toBe(true);
 expect(data).toBe(process.env.SMARTDD_USER_DATA);expect(home).toBe(process.env.HOME);expect(cli).toBe(process.env.SMARTDD_CLI_HOME);
 expect(realpathSync(process.env.ZDOTDIR!)).toBe(cli);
 const child=applicationChildEnvironment(process.env);expect(child.HOME).toBe(cli);
 expect(Object.keys(child).filter(k=>/(^|_)(API_KEY|AUTH_TOKEN|ACCESS_TOKEN|PASSWORD|SECRET|OPENAI_API_KEY|ANTHROPIC_API_KEY)(_|$)/.test(k))).toEqual([]);
 const helper=realpathSync(process.env.WY_B002_PROCESS_HELPER!);
 expect(helper.includes('/DEV15-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity')).toBe(true);
 const exe=realpathSync(process.env.WY_B002_CODEX_EXECUTABLE!);
 // No secure storage workaround: no ciphertext/secret can be read or written.
 // If a production path ever asks the guard to encrypt/decrypt, fail closed.
 let cryptCalls=0,networkCalls=0;
 const cipher={isAvailable:()=>false,encrypt:(_s:string):Buffer=>{cryptCalls++;throw Error('No secure storage authorization in offline reference fixture');},decrypt:(_b:Buffer):string=>{cryptCalls++;throw Error('No secure storage authorization in offline reference fixture');}};
 const deniedFetch:typeof fetch=async()=>{networkCalls++;throw Error('No provider/network request authorized for B002 reference configuration');};
 let client=await openManagedDatabase(dbFile,{processes:new MacProcessIdentityReader(helper)});
 let originalId:string,providerId:string,toolData:any,providerData:any,profileData:any,referenceData:any,gateBefore:any,migrated:any;
 try{
  expect(planMigrations(client.sqlite,bundledMigrations()).pending).toHaveLength(0);
  expect(client.sqlite.prepare('SELECT count(*) FROM __drizzle_migrations').pluck().get()).toBe(bundledMigrations().length);
  migrateAgentProfiles(client.db);
  const secrets=new SecretsStore(client.db,cipher),agents=new AgentService(client.db,secrets);
  expect(agents.configs()).toEqual([]);expect(agents.providers()).toEqual([]);expect(client.sqlite.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);
  const tools=new AgentToolService(agents,{env:()=>child,probeLoginStatus:false});
  const detected=await tools.customPath('codex',exe);
  expect(detected.error).toBeNull();
  expect(detected.tool).toMatchObject({kind:'codex',installed:true,login:'none'});
  expect(realpathSync(detected.tool.executable)).toBe(exe);expect(nativeExecutableIdentity(detected.tool.executable)).toBeTruthy();
  expect(detected.tool.version).toMatch(/^\d+\.\d+\.\d+/);
  const providers=new ProviderService(client.db,secrets,agents,{fetch:deniedFetch});
  // Production offline Save (not Connect/Refresh/Probe). Exact canonical
  // public-local preset allows selecting an untested, manually declared ID.
  // No real Magpie running service is contacted or asserted to exist.
  const model='b002-reference-fixture-only',endpoints={responses:'http://127.0.0.1:3425/v1'};
  expect(verifiedPresetProtocol('magpie',endpoints,'codex')).toBe(true);
  const pv=providers.save({name:'B002 离线引用夹具（不要运行）',preset:'magpie',endpoints,authType:'bearer',key:null,
    models:[{id:model,name:'B002 reference-only synthetic model',catalogSource:'manual',availability:{claude:'untested',codex:'untested'}}]});
  expect(pv.models).toHaveLength(1);expect(pv.models[0]).toMatchObject({id:model,catalogSource:'manual',availability:{claude:'untested',codex:'untested'}});
  expect(pv.models[0].checks).toBeUndefined();expect(pv.refreshedAt).toBeNull();
  providerId=pv.id;
  const rawP=client.sqlite.prepare('SELECT secret_ref,key_hint,refreshed_at,models FROM ai_providers WHERE id=?').get(pv.id) as any;
  expect(rawP).toMatchObject({secret_ref:null,key_hint:null,refreshed_at:null});
  expect(JSON.parse(rawP.models)[0].checks).toBeUndefined();
  const profile=agents.saveConfig({name:'B002 离线引用（未探测、不执行）',toolId:detected.tool.id,source:'provider',providerId:pv.id,models:[model],defaultModel:model,homeVisible:true});
  expect(profile).toMatchObject({kind:'codex',source:'provider',available:true,loggedOut:false,models:[model],defaultModel:model});
  originalId=profile.id;toolData=detected.tool;providerData={...pv,storedSecretRef:rawP.secret_ref,hasKeySemantics:'canonical public local preset flag, no stored credential'};profileData=profile;
  const config=botConfigInputSchema.parse({name:'B002 reference precondition only (never persisted)',description:'ordinary fixture',avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:[],soul:'Read ordinary fixture only.',scope:'No execution.',sop:'Save target reference only.',model:{kind:'profile',profileId:originalId,model,effort:null},skills:[]});
  const cfg=new BotConfigurationService(client.sqlite,join(data,'bot-content'));
  expect(()=>cfg.validateReferences(config)).not.toThrow();
  expect(cfg.referenceIssues(config)).toEqual([{kind:'model-unverified',profileId:originalId,model}]);
  expect(()=>cfg.validateReferences({...config,model:{kind:'profile',profileId:randomUUID(),model,effort:null}})).toThrow('所选 Agent 配置不存在');
  referenceData={model:config.model,referenceIssues:cfg.referenceIssues(config),templateCreated:false,credentialsPersisted:false,modelQualification:'unverified; reference legal, no provider probe/native grant'};
  for(const table of ['bot_templates','bot_work_runs','agent_runs','app_secrets'])expect(client.sqlite.prepare('SELECT count(*) FROM '+table).pluck().get()).toBe(0);
  expect(client.sqlite.pragma('foreign_key_check')).toEqual([]);
  const gate=statSync(join(data,'.database-access.sqlite')),st=statSync(data);
  gateBefore={root:{path:data,dev:st.dev,ino:st.ino},gate:{dev:gate.dev,ino:gate.ino}};
  migrated=client.sqlite.prepare('SELECT count(*) FROM __drizzle_migrations').pluck().get();
  expect(cryptCalls).toBe(0);expect(networkCalls).toBe(0);
 }finally{client.close();}
 // Reopen exact physical root via the same production managed gate; no copy,
 // no changing identity, and no synthetic database-access or migration code.
 client=await openManagedDatabase(dbFile,{processes:new MacProcessIdentityReader(helper)});
 try{
  const agents=new AgentService(client.db,new SecretsStore(client.db,cipher));
  migrateAgentProfiles(client.db);
  expect(agents.configs().find(p=>p.id===originalId!)).toEqual(profileData);
  expect(agents.providers().find(p=>p.id===providerId!)?.models[0].availability).toEqual({claude:'untested',codex:'untested'});
  expect(agents.tools().find(t=>t.id===toolData.id)).toMatchObject({installed:true,login:'none',version:toolData.version,executable:toolData.executable});
  expect(planMigrations(client.sqlite,bundledMigrations()).pending).toHaveLength(0);
  for(const table of ['bot_templates','bot_work_runs','agent_runs','app_secrets'])expect(client.sqlite.prepare('SELECT count(*) FROM '+table).pluck().get()).toBe(0);
  expect(client.sqlite.pragma('foreign_key_check')).toEqual([]);
  const gate=statSync(join(data,'.database-access.sqlite')),st=statSync(data);
  expect({root:{path:data,dev:st.dev,ino:st.ino},gate:{dev:gate.dev,ino:gate.ino}}).toEqual(gateBefore);
  expect(cryptCalls).toBe(0);expect(networkCalls).toBe(0);
 }finally{client.close();}
 const sha=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex');
 const profileEvidence={root,home,cliHome:cli,userData:data,dbFile,profile:profileData,provider:providerData,reference:referenceData,tool:toolData,installedExecutableSha256:sha(exe),installedExecutableIdentity:nativeExecutableIdentity(exe),
   processIdentityHelperSha256:sha(helper),migrationCount:migrated,gateIdentity:gateBefore,gateSha256:sha(join(data,'.database-access.sqlite')),dbSha256:sha(dbFile),reopenedSamePhysical:true,noTemplateCreated:true,noProviderNetworkRequests:networkCalls,noCipherCalls:cryptCalls,
   noProfileAccountOrKey:true,nativeQualification:false,modelUseNotAuthorized:true,scope:'B002 choose and save reference only; never refresh provider, generate draft, dispatch or run'};
 writeFileSync(join(root,'evidence','profile-precondition.json'),JSON.stringify(profileEvidence,null,2)+'\n');
 console.info('B002-PRECONDITION',JSON.stringify(profileEvidence));
},30000);
