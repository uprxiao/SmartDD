import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,lstatSync,realpathSync,writeFileSync,readFileSync,unlinkSync,mkdirSync} from 'node:fs';
import {join,basename,dirname} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import {it} from 'vitest';
import * as schema from '../../db/schema';
import {runBundledMigrations} from '../../db/migrations';
import {SecretsStore} from '../../secrets';
import {AgentService} from '../ai/agent-service';
import {AgentToolService} from '../ai/agent-tools';
import {ProviderService} from '../ai/provider-service';
import {ProjectService} from '../projects/project-service';
import {CapabilityService} from '../capabilities/capability-service';
import {createAgentWorkspace} from '../agent/wiring';
import {BotConfigurationService} from './configuration-service';

const root=process.env.WY_DEV110_CATALOG_DATA!,scope=process.env.WY_DEV110_CODEX_SCOPE!,output=process.env.WY_DEV110_CATALOG_RESULT!;
const owns=(p:string,dir:boolean)=>{const t=lstatSync(p);assert(!t.isSymbolicLink()&&(dir?t.isDirectory():t.isFile())&&t.uid===process.getuid?.()&&(t.mode&0o077)===0);assert.equal(realpathSync(p),p);};
const sha=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
it('actual scoped CLI login metadata, production standalone catalog and real Bot revision persistence, no turn or qualification',async()=>{
  assert.equal(process.env.WY_DEV110_AUTH_INTENT,'user-approved-independent-codex-directory-only');
  assert.match(scope,/^\/private\/tmp\/willyou-dev109-codex-login\.[A-Za-z0-9]+$/);
  assert.match(root,/^\/private\/tmp\/willyou-dev110-model-catalog\.[A-Za-z0-9]+\/catalog-private-data$/);
  assert.equal(dirname(output),join(dirname(root),'catalog-evidence'));
  for(const p of [scope,root,join(scope,'home'),join(scope,'state'),join(scope,'work'),join(scope,'tmp')])owns(p,true);
  const auth=join(scope,'state','auth.json');owns(auth,false); // Identity metadata only — no read, copy, hash or log of authentication content.
  assert.equal(readFileSync(join(scope,'post-status.exit'),'utf8').trim(),'0');
  assert.equal(readFileSync(join(scope,'post-status.txt'),'utf8').trim(),'Logged in using ChatGPT');
  const config=join(scope,'state','config.toml');assert(!existsSync(config),'Do not overwrite an existing isolated account config');
  const configText='cli_auth_credentials_store = "file"\n';
  writeFileSync(config,configText,{flag:'wx',mode:0o600});owns(config,false);
  const cfgStat=lstatSync(config);
  const home=join(scope,'home'),state=join(scope,'state'),tmp=join(scope,'tmp');
  const env={PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',HOME:home,ZDOTDIR:home,CODEX_HOME:state,TMPDIR:tmp,SHELL:'/bin/zsh',
    XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data')};
  assert.equal(process.env.HOME,home);assert.equal(process.env.ZDOTDIR,home);assert.equal(process.env.CODEX_HOME,state);
  const exe=realpathSync('/Users/liubu/.local/bin/codex');assert(exe.startsWith('/Users/liubu/.local/')&&basename(exe)==='codex.js');
  const dbFile=join(root,'catalog.db');assert(!existsSync(dbFile));const sqlite=new Database(dbFile);
  const record:any={schema:1,intent:'Real approved independent subscription + actual production local I. Explicit direct Codex-only login probe for this private service test. No app guard change, model turns, project data, or native qualification.',root,scope,exe,startedAt:Date.now(),actualProbes:[],counts:{},modelRequests:0};
  let ws:ReturnType<typeof createAgentWorkspace>|undefined;
  let failure:unknown;
  try{
    sqlite.pragma('foreign_keys=ON');runBundledMigrations(sqlite);const db=drizzle(sqlite,{schema});
    const secrets=new SecretsStore(db,{isAvailable:()=>false,encrypt:()=>{throw Error('no credential writes allowed')},decrypt:()=>{throw Error('no credential reads allowed')}});
    const agents=new AgentService(db,secrets),providers=new ProviderService(db,secrets,agents),projects=new ProjectService(db,secrets);
    const capabilities=new CapabilityService({db,projects,secrets,userData:root});
    const tools=new AgentToolService(agents,{
      env:()=>({...env}),
      // No production App startup override is enabled. This actual integration worker owns only the approved private login account.
      discover:async(kind,requested)=>{assert(kind==='codex'||kind==='claude');
        if(kind==='codex'){assert(requested===null||requested===exe);return {runner:kind,command:'codex',path:exe,version:'0.173.0',error:null};}
        return {runner:kind,command:kind,path:null,version:null,error:'outside approved test scope'};},
      antigravityProbe:async()=>({state:'unsupported',realpath:null,version:null,reason:'outside approved test scope'} as any),
      executable:async(path)=>{assert.equal(path,exe);return true;},
      probe:async(path,args,base)=>{
        assert.equal(path,exe);assert.deepEqual(base,env);assert.deepEqual(args,args[0]==='--version'?['--version']:['login','status']);
        const fixed=args[0]==='--version'?args:['-c','cli_auth_credentials_store="file"','login','status'];
        const r=spawnSync(path,fixed,{env,cwd:join(scope,'work'),encoding:'utf8',timeout:10000,maxBuffer:256*1024});
        record.actualProbes.push({kind:args[0]==='--version'?'version':'login-status',status:r.status,resultSha256:sha(r.stdout+r.stderr)});
        return {code:r.status,stdout:r.stdout,stderr:r.stderr,timedOut:r.error?.name==='ETIMEDOUT'};
      },
    });
    await tools.refresh();
    const codex=agents.tools().find(t=>t.kind==='codex')!;
    assert(codex.installed&&codex.executable===exe&&codex.version==='0.173.0'&&codex.login==='subscription');
    assert(agents.tools().filter(t=>t.kind!=='codex').every(t=>t.login==='none'));
    record.tool={id:codex.id,kind:codex.kind,version:codex.version,login:codex.login,actual: true};
    const profile=agents.saveConfig({name:'DEV110 隔离订阅真实配置 I',toolId:codex.id,source:'login',homeVisible:false});
    assert(profile.available&&profile.models.length===0&&profile.defaultModel===null&&!profile.loggedOut);
    record.profile={id:profile.id,source:profile.source,available:profile.available,storedModels:profile.models,defaultModel:profile.defaultModel};
    // The actual production workspace is used only for its account-scoped no-turn catalog route.
    ws=createAgentWorkspace({sqlite,agents,providers,capabilities,agentTools:tools,userData:root,baseEnv:()=>({...env}),
      processes:{read:()=>null,state:()=> 'unknown',ownedGroup:()=>({state:'unknown',processes:[]})} as any,
      host:{instanceId:randomUUID(),pid:process.pid,startedAt:null},emitEvent:()=>{},emitLive:()=>{}});
    let catalog=await ws.modelCatalog({kind:'standalone'},profile.id,'wait');
    const deadline=Date.now()+18000;
    while(catalog.status==='loading'||catalog.status==='refreshing'){
      assert(Date.now()<deadline,'current native directory never resolved');
      await new Promise(r=>setTimeout(r,200));catalog=await ws.modelCatalog({kind:'standalone'},profile.id);
    }
    assert.equal(catalog.status,'ready');
    const offers=['gpt-6.2-sol','gpt-6.1-sol'].map(id=>catalog.models.find(m=>m.id===id));
    assert(offers[0]?.efforts.includes('high'),'exact confirmed first role model + high required');
    const cache=sqlite.prepare("SELECT value FROM app_settings WHERE key GLOB 'codexModelScope.v1.*'").all() as {value:string}[];
    assert(cache.length>=1&&cache.every(x=>/^[a-f0-9]{64}$/.test(JSON.parse(x.value))));
    record.catalog={status:catalog.status,modelCount:catalog.models.length,selectedOfferings:offers.filter(Boolean).map(m=>({id:m!.id,efforts:m!.efforts})),actualAccountDigestBound:cache.length>=1,rawAccountNeverReturned:true};
    const bots=new BotConfigurationService(sqlite,join(root,'bot-content'));
    const v1=bots.createTemplate({config:{name:'DEV110 独立配置目录 Bot',description:'仅本地配置验收',avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:['author'],soul:'公开合成角色',scope:'委派前置',sop:'只验目录与引用',model:{kind:'profile',profileId:profile.id,model:'gpt-6.2-sol',effort:'high'},skills:[]}});
    assert.equal(v1.revision.config.model.model,'gpt-6.2-sol');
    assert(v1.referenceIssues.some(x=>x.kind==='model-unverified'),'actual directory does not confer native qualification');
    const next=offers[1]?.efforts.includes('high')?'gpt-6.1-sol':'gpt-6.2-sol';
    const nextEffort=next==='gpt-6.2-sol'?(offers[0]!.efforts.find(x=>x!=='high')??'high'):'high';
    assert(next!==v1.revision.config.model.model||nextEffort!==v1.revision.config.model.effort);
    const v2=bots.updateTemplate({templateId:v1.id,expectedRevisionId:v1.revision.id,config:{...v1.revision.config,model:{kind:'profile',profileId:profile.id,model:next,effort:nextEffort}}});
    assert.equal(v2.revision.number,2);
    const old=bots.getTemplateRevision({templateId:v1.id,revisionId:v1.revision.id});assert.deepEqual(old.revision.config.model,v1.revision.config.model);
    record.bot={v1:{id:v1.revision.id,model:v1.revision.config.model},v2:{id:v2.revision.id,model:v2.revision.config.model},historyPreserved:true,nativeQualificationNotProven:true};
    for(const table of ['app_secrets','ai_providers','tasks','agent_tasks','agent_turns','bot_works','bot_work_runs','bot_execution_attempts','bot_native_profile_probes','bot_admissions','bot_budget_operations']){
      const n=(sqlite.prepare('SELECT count(*) n FROM '+table).get() as {n:number}).n;assert.equal(n,0,table);record.counts[table]=n;
    }
    record.success=true;
  }catch(e){failure=e;record.success=false;record.errorHash=sha(String(e));throw e;}
  finally{
    if(ws)await ws.closeAll();
    record.integrity=(sqlite.pragma('quick_check') as any[])[0];record.foreignKeyViolations=(sqlite.pragma('foreign_key_check') as unknown[]).length;
    sqlite.close();record.databaseClosed=true;
    owns(config,false);
    const afterCfg=lstatSync(config);
    if(afterCfg.ino===cfgStat.ino&&afterCfg.dev===cfgStat.dev&&readFileSync(config,'utf8')===configText){unlinkSync(config);record.temporaryFileStoreConfigRestoredAbsent=true;}
    else {record.temporaryFileStoreConfigRestoredAbsent=false;if(!failure)throw Error('owned temporary config changed; not removed');}
    record.endedAt=Date.now();writeFileSync(output,JSON.stringify(record,null,2)+'\n',{mode:0o600});
  }
},60000);
