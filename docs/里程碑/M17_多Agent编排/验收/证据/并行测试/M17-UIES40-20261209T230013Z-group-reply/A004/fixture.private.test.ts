import {createHash,randomUUID} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {it,expect} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import type {BotConfigInput} from '@shared/bot-config';

it('A004 isolated original task input and independent ordinary control, no Work pre-seeded',()=>{
  const root=realpathSync(process.env.WILLYOU_A004_ROOT!);
  expect(root).toBe('/private/tmp/willyou-a004-original-reply.2EPgh83Y');
  const data=join(root,'userData'),evidence=join(root,'evidence'),project=join(root,'project');
  const path=join(data,'smartdd.db');
  expect(existsSync(path)).toBe(false);
  const executable=realpathSync(readFileSync(join(evidence,'local-cli-path.txt'),'utf8').trim());
  const version=readFileSync(join(evidence,'local-cli-version.txt'),'utf8').trim().match(/^([0-9]+\.[0-9]+\.[0-9]+) \(Claude Code\)$/)?.[1];
  expect(version).toBe('2.1.316');
  const providerId=randomUUID(),profileId=randomUUID(),toolId='tool-claude',now=Date.now();
  const projectId=randomUUID(),directoryId=randomUUID();
  const endpoint='http://127.0.0.1:1',model='a004-unverified-offering',effort='high';
  const profileName='A004 仅配置无凭据的负责人目标';
  const teamName='A004 原任务协作团队',projectName='A004 仅本地原任务转交';
  const db=new Database(path);
  let output:Record<string,unknown>;
  try{
    db.pragma('foreign_keys=ON');runBundledMigrations(db);
    db.prepare("INSERT INTO ai_tools(id,kind,executable,custom_path,version,installed,login,created_at,updated_at) VALUES(?, 'claude', ?, ?, ?, 1, 'none', ?, ?)")
      .run(toolId,executable,executable,version,now,now);
    db.prepare('INSERT INTO ai_providers(id,name,endpoints,models,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(
      providerId,'A004 isolated non-network metadata',JSON.stringify({anthropic:endpoint}),
      JSON.stringify([{id:model,name:'A004 仅登记的未检测 offering',availability:{claude:'untested',codex:'untested'}}]),now,now);
    db.prepare("INSERT INTO ai_profiles(id,name,runner,executable,created_at,updated_at) VALUES(?, ?, 'claude', ?, ?, ?)")
      .run(profileId,profileName,executable,now,now);
    db.prepare("INSERT INTO ai_run_configs(profile_id,tool_id,source,provider_id,models,default_model,home_visible,sort_order) VALUES(?, ?, 'provider', ?, ?, ?, 0, 0)")
      .run(profileId,toolId,providerId,JSON.stringify([model]),model);
    db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,projectName,now,now);
    db.prepare('INSERT INTO project_dirs(id,project_id,path,is_default,created_at,updated_at) VALUES(?,?,?,1,?,?)').run(directoryId,projectId,project,now,now);

    const configs=new BotConfigurationService(db,join(data,'bot-content'));
    const teams=new BotTeamService(configs);
    const target={kind:'profile' as const,profileId,model,effort};
    const config:BotConfigInput={name:'A004 隔离领办负责人',description:'负责确认原 Task 的业务范围和资料；只有实际资格允许时才准备。',avatar:{kind:'initials',color:'#446688'},
      workTypeIds:[],roleKeys:['lead'],model:target,skills:[],soul:'保留原任务与历史身份。',scope:'只核已获准的本地资料，绝不写项目源码。',sop:'整理已确认范围后等待真实宿主准入。'};
    const template=configs.createTemplate({config}),slotId=randomUUID();
    const team=teams.createTeam({projectId,name:teamName,source:{kind:'custom',leadSlotId:slotId,slots:[{slotId,templateId:template.id,templateRevisionId:template.revision.id}]}});
    expect(team.members).toHaveLength(1);
    expect(team.leadInstanceId).toBe(team.members[0].id);

    const store=new AgentStore(db);
    function task(title:string,originalText:string){
      const taskId=store.createTask({projectId,dirId:directoryId,cwd:project,title,selection:{driverId:'claude-sdk',profileId,model,effort,tier:'ask'}});
      const userKey=randomUUID();
      const {turn}=store.acceptTurn({taskId,clientInputId:userKey,text:originalText,sourceKind:'user'});
      store.endTurn(turn.turn_id,'completed');
      expect(store.turn(turn.turn_id)).toMatchObject({status:'completed',started_at:null,run_id:null});
      const item=db.prepare("SELECT item_id,ordinal,revision,payload_ref FROM agent_items WHERE task_id=? AND turn_id=? AND type='user_message'")
        .get(taskId,turn.turn_id) as {item_id:string;ordinal:number;revision:number;payload_ref:string};
      expect(JSON.parse(item.payload_ref)).toEqual({text:originalText,sourceKind:'user'});
      return {taskId,title,originalText,turnId:turn.turn_id,userKey,itemId:item.item_id,ordinal:item.ordinal,revision:item.revision};
    }
    const source=task('A004 原普通任务 T','A004 原 T 用户输入：保留一份只属于原任务的书架说明。');
    const control=task('A004 另一普通任务 O','A004 原 O 用户输入：独立工作对照，不属于原 T。');
    expect(db.prepare('SELECT count(*) FROM agent_tasks').pluck().get()).toBe(2);
    expect(db.prepare('SELECT count(*) FROM agent_turns').pluck().get()).toBe(2);
    expect(db.prepare('SELECT count(*) FROM agent_items WHERE type=?').pluck().get('user_message')).toBe(2);
    for(const t of ['app_secrets','bot_works','bot_native_profile_probes','bot_work_runs','capability_runs','bot_work_actor_bindings','bot_execution_attempts']){
      expect(db.prepare('SELECT count(*) FROM '+t).pluck().get()).toBe(0);
    }
    expect(db.prepare('SELECT count(*) FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL').pluck().get()).toBe(0);
    expect(db.pragma('quick_check',{simple:true})).toBe('ok');
    expect(db.pragma('foreign_key_check')).toEqual([]);
    db.pragma('wal_checkpoint(TRUNCATE)');
    output={scope:'Existing ordinary Task and controlled completed-before-issue original inputs prepared with actual AgentStore. No execution or Work/action seeded.',
      root,data,project,projectId,projectName,directoryId,teamId:team.id,teamName,groupId:team.groupId,
      lead:team.leadInstanceId,leadRevision:team.members[0].revision.id,target,source,control,providerId,toolId,endpoint};
  }finally{db.close();}
  writeFileSync(join(evidence,'seed.json'),JSON.stringify({...output!,dbSha256:createHash('sha256').update(readFileSync(path)).digest('hex')},null,2)+'\n',{flag:'wx',mode:0o600});
});
