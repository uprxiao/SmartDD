import {randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {it,expect} from 'vitest';
import {openDbClient} from '../../db/client';
import {runBundledMigrations} from '../../db/migrations';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {OfficialBotMethods} from './official-methods';
import {installOfficialBotDistribution} from './official-seeds';

it('A005 independent fixture: register a new project and a single official recommended leader',()=>{
  const root=realpathSync(process.env.WY_A005_ROOT!);
  expect(root).toMatch(/^\/private\/tmp\/willyou-m17-full-cd4lle9o\/a005-[A-Za-z0-9]+$/);
  expect(root).toBe(process.env.WY_A005_ROOT);
  expect(statSync(root).mode&0o077).toBe(0);
  const userData=join(root,'userData'),directory=join(root,'briefing-project');
  expect(existsSync(userData)).toBe(false);
  mkdirSync(userData,{mode:0o700});
  mkdirSync(directory,{mode:0o700});
  writeFileSync(join(directory,'briefing.md'),'# 离线验收项目\n当前记录分为已完成与待确认。\n',{mode:0o600});
  const client=openDbClient(join(userData,'smartdd.db'));
  try{
    const db=client.sqlite;
    runBundledMigrations(db);
    const methods=new OfficialBotMethods(db,userData);
    const bots=new BotConfigurationService(db,join(userData,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
    const teams=new BotTeamService(bots);
    const official=installOfficialBotDistribution(bots,teams,methods);
    const leader=bots.listTemplates().find(t=>official.templateIds.includes(t.id)&&t.revision.config.roleKeys.includes('lead'));
    expect(leader?.revision.config.model.kind).toBe('recommendation');
    const projectId=randomUUID(),directoryId=randomUUID(),slotId=randomUUID(),time=Date.now(),projectName='A005 离线分流验收';
    db.prepare('INSERT INTO projects (id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,projectName,time,time);
    db.prepare('INSERT INTO project_dirs (id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,directory,time,time);
    const team=teams.createTeam({projectId,name:'A005 单负责人团队',source:{kind:'custom',slots:[{slotId,templateId:leader!.id,templateRevisionId:leader!.revision.id}],leadSlotId:slotId}});
    expect(team.members).toHaveLength(1);
    expect(team.members[0].revision.config.model.kind).toBe('recommendation');
    for(const table of ['bot_works','bot_work_runs','ai_run_configs','ai_providers','app_secrets','agent_tasks','bot_group_messages']){
      expect(db.prepare('SELECT COUNT(*) FROM '+table).pluck().get()).toBe(0);
    }
    const st=statSync(userData,{bigint:true});
    writeFileSync(join(root,'fixture.json'),JSON.stringify({
      projectId,directoryId,projectName,teamId:team.id,teamName:team.name,groupId:team.groupId,memberId:team.leadInstanceId,
      userData,identity:{dev:String(st.dev),ino:String(st.ino)},model:team.members[0].revision.config.model,
    },null,2)+'\n',{mode:0o600});
  }finally{client.close();}
});
