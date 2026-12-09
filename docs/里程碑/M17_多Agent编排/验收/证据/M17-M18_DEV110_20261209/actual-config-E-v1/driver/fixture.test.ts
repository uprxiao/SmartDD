import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,realpathSync,writeFileSync,readFileSync,statSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {openDbClient} from '../../db/client';
import {runBundledMigrations} from '../../db/migrations';
import {SecretsStore} from '../../secrets';
import {AgentService} from '../ai/agent-service';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {OfficialBotMethods} from './official-methods';
import {installOfficialBotDistribution} from './official-seeds';
import {providerModelOptions} from '@shared/agent-model-choice';
import type {BotConfigInput} from '@shared/bot-config';
import type {ProviderInput} from '@shared/ai-agents';

const sha=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');
const original='dev110-original-slate', fallback='dev110-fallback-honey', selected='dev110-explicit-moss', pending='dev110-pending-cloud';
const names={profileA:'DEV110 合成配置 A · Slate',profileB:'DEV110 合成配置 B · Moss',template:'DEV110 独立配置目标观察'};
function localRoot(){
  const r=realpathSync(process.env.WY_DEV110_CONFIG_ROOT!);
  expect(r).toBe(process.env.WY_DEV110_CONFIG_ROOT);
  expect(r).toMatch(/^\/private\/tmp\/willyou-dev110-b006-config\.[A-Za-z0-9]+$/);
  const f=lstatSync(r);expect(f.isDirectory()&&!f.isSymbolicLink()&&(f.mode&0o077)===0).toBe(true);
  expect(process.env.HOME).toBe(join(r,'seed-home'));
  expect(process.env.TMPDIR).toBe(join(r,'seed-tmp'));
  return r;
}
const model=(id:string,name:string,efforts:string[],availability:'available'|'untested'='available')=>({
  id,name,offline:false,availability:{claude:'untested' as const,codex:availability},
  codex:{reasoningLevels:efforts,defaultReasoning:efforts[0],inputModalities:['text' as const],supportVerbosity:false},
});
it('DEV110 B006/B007 synthetic configuration-only initial state, actual local services, no account or native qualification',()=>{
  const root=localRoot(),data=join(root,'userData'),database=join(data,'smartdd.db');
  expect(existsSync(data)).toBe(false);mkdirSync(data,{mode:0o700});
  expect(realpathSync(data)).toBe(data);
  const client=openDbClient(database),db=client.sqlite;
  const cipherCalls={available:0,encrypt:0,decrypt:0};
  const cipher={isAvailable:()=>{cipherCalls.available++;return false;},encrypt:()=>{cipherCalls.encrypt++;throw Error('No test secret write authority');},decrypt:()=>{cipherCalls.decrypt++;throw Error('No test secret read authority');}};
  let complete=false;let result:any={};
  try{
    runBundledMigrations(db);
    const secrets=new SecretsStore(client.db,cipher);
    const agents=new AgentService(client.db,secrets);
    // Known actual installed tool metadata is a setup fact only. login stays none.
    // No CLI is started by this fixture; current App must independently detect it.
    const toolPath='/Users/liubu/.local/bin/codex';
    expect(lstatSync(toolPath).isSymbolicLink()||lstatSync(toolPath).isFile()).toBe(true);
    const toolReal=realpathSync(toolPath);expect(statSync(toolReal).isFile()).toBe(true);
    agents.recordTool({id:'tool-codex',kind:'codex',executable:toolPath,customPath:null,installed:true,version:'0.173.0',login:'none'});
    const provider=(name:string,models:ProviderInput['models'],recommended:string):ProviderInput=>({
      name,preset:'magpie',endpoints:{responses:'http://127.0.0.1:3425/v1'},authType:'bearer',
      models,recommended:{codex:recommended},
    });
    // The public keyless local preset is product-defined. The offering rows are
    // controlled synthetic metadata, *not* evidence of a real upstream test.
    // No endpoint/listener/ProviderService request is made.
    const pa=agents.saveProvider(provider('DEV110 配置 A · 合成元数据',[model(original,'Slate 原目标',['low','high'])],original));
    const pb=agents.saveProvider(provider('DEV110 配置 B · 合成元数据',[model(fallback,'Honey 默认对照',['medium']),
      model(selected,'Moss 明确新目标',['low','medium']),model(pending,'Cloud 待核对照',['low'],'untested')],fallback));
    expect(pa.hasKey&&pb.hasKey).toBe(true);expect(pa.keyHint).toBeNull();expect(pb.keyHint).toBeNull();
    const a=agents.saveConfig({name:names.profileA,toolId:'tool-codex',source:'provider',providerId:pa.id,models:[original],defaultModel:original,homeVisible:true,isDefault:true,nameCustomized:true});
    const b=agents.saveConfig({name:names.profileB,toolId:'tool-codex',source:'provider',providerId:pb.id,models:[fallback,selected,pending],defaultModel:fallback,homeVisible:true,isDefault:false,nameCustomized:true});
    expect(a.available&&b.available&&a.isDefault&&!b.isDefault).toBe(true);
    expect(a.models).toEqual([original]);expect(b.models).toEqual([fallback,selected,pending]);expect(b.defaultModel).toBe(fallback);
    expect(providerModelOptions(pa,a).find(x=>x.id===original)?.efforts).toEqual(['low','high']);
    expect(providerModelOptions(pb,b).find(x=>x.id===selected)?.efforts).toEqual(['low','medium']);
    const methods=new OfficialBotMethods(db,data),bots=new BotConfigurationService(db,join(data,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
    const teams=new BotTeamService(bots);
    const distribution=installOfficialBotDistribution(bots,teams,methods);
    expect(distribution.templateIds).toHaveLength(6);
    const config:BotConfigInput={
      name:names.template,description:'独立合成配置目录验收初态；不会执行模型或项目任务。',
      avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:['fixture-reviewer'],
      soul:'仅用于观察合成配置。',scope:'只读观察本轮模型目标与档位；无项目或执行授权。',sop:'只验证配置版本与目标保持，不调用工具、模型或网络。',
      model:{kind:'profile',profileId:a.id,model:original,effort:'high'},skills:[],
    };
    const t=bots.createTemplate({config});
    expect(t.origin.kind).toBe('local');expect(t.revision.number).toBe(1);expect(t.revision.config).toEqual(config);
    expect(bots.getTemplate({templateId:t.id})).toEqual(t);
    expect(bots.listTemplateHistory({templateId:t.id}).map(r=>r.id)).toEqual([t.revision.id]);
    const count=(name:string)=>Number(db.prepare('SELECT count(*) FROM '+name).pluck().get());
    const zeroNames=['app_secrets','bot_native_profile_probes','bot_works','bot_work_runs','bot_execution_attempts','bot_admissions','bot_launch_preparations','bot_budget_operations','tasks','agent_tasks','agent_turns','capability_runs','agent_delegations'];
    const counts=Object.fromEntries([...zeroNames,'ai_providers','ai_profiles','ai_run_configs','ai_tools','bot_templates','bot_team_templates'].map(n=>[n,count(n)]));
    for(const n of zeroNames)expect(counts[n],n).toBe(0);
    expect(counts.ai_providers).toBe(2);expect(counts.ai_profiles).toBe(2);expect(counts.ai_run_configs).toBe(2);
    expect(counts.bot_templates).toBe(7);expect(counts.bot_team_templates).toBe(1);
    expect(db.prepare('SELECT count(*) n FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL').get()).toEqual({n:0});
    expect(db.prepare("SELECT count(*) n FROM ai_run_configs WHERE source<>'provider'").get()).toEqual({n:0});
    expect(db.prepare("SELECT count(*) n FROM ai_tools WHERE login<>'none'").get()).toEqual({n:0});
    expect(cipherCalls).toEqual({available:0,encrypt:0,decrypt:0});
    expect(db.pragma('quick_check',{simple:true})).toBe('ok');expect(db.pragma('foreign_key_check')).toEqual([]);
    result={kind:'non-accepted configuration seed, controlled metadata, not real provider/native proof',root,data,database,
      pid:process.pid,tool:{id:'tool-codex',path:toolPath,realpath:toolReal,version:'0.173.0',login:'none',actualAppMustRedetect:true},
      names,models:{original,fallback,selected,pending,originalEffort:'high',selectedEffort:'medium'},
      providers:[pa,pb],profiles:[a,b],template:{id:t.id,initialRevisionId:t.revision.id,digest:t.revision.digest,config:t.revision.config,origin:t.origin},
      officialTemplateIds:distribution.templateIds,counts,cipherCalls,actualCalls:0,credentialFilesRead:0,providerRequests:0,managedQualification:false,
      originalAppActionsExecuted:0,expectedModel:{kind:'profile',profileId:b.id,model:selected,effort:'medium'}};
    complete=true;
  }finally{
    client.close();
    if(existsSync(database)){
      const stat=statSync(database,{bigint:true});
      const closed={root,data,database,pid:process.pid,complete,closed:true,sha256:sha(readFileSync(database)),
        dev:String(stat.dev),ino:String(stat.ino),size:String(stat.size),sidecars:['-wal','-shm','-journal'].filter(s=>existsSync(database+s)),cipherCalls};
      writeFileSync(join(root,'evidence','fixture-closure.json'),JSON.stringify(closed,null,2)+'\n',{mode:0o600});
    }
    if(complete)writeFileSync(join(root,'evidence','fixture-result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});
  }
});
