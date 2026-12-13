import {createHash,randomUUID} from 'node:crypto'
import {existsSync,readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import Database from 'better-sqlite3'
import {it,expect} from 'vitest'
import {runBundledMigrations} from '../../db/migrations'
import {BotConfigurationService} from './configuration-service'
import {BotTeamService} from './team-service'
import type {BotConfigInput} from '@shared/bot-config'

it('A002 isolated project and group exist before real UI creates or cancels either draft',()=>{
  const root=realpathSync(process.env.WILLYOU_A002_ROOT!)
  expect(root).toBe('/private/tmp/willyou-a002-group-drafts.wXjuTH9L')
  const path=join(root,'userData','smartdd.db'),project=realpathSync(join(root,'project'))
  expect(existsSync(path)).toBe(false)
  const projectId=randomUUID(),directoryId=randomUUID(),teamName='A002 隔离项目群',projectName='A002 未确认的研发草案',now=Date.now()
  const db=new Database(path)
  let output:Record<string,unknown>
  try{
    db.pragma('foreign_keys=ON')
    runBundledMigrations(db)
    db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,projectName,now,now)
    db.prepare('INSERT INTO project_dirs(id,project_id,path,is_default,created_at,updated_at) VALUES(?,?,?,1,?,?)').run(directoryId,projectId,project,now,now)
    const profileId=randomUUID(), providerId=randomUUID(), toolId='tool-claude'
    const executable=realpathSync(readFileSync(join(root,'evidence','local-cli-path.txt'),'utf8').trim())
    const version=readFileSync(join(root,'evidence','local-cli-version.txt'),'utf8').trim().match(/^([0-9]+[.][0-9]+[.][0-9]+) [(]Claude Code[)]$/)?.[1]
    expect(version).toBe('2.1.316')
    db.prepare("INSERT INTO ai_tools(id,kind,executable,custom_path,version,installed,login,created_at,updated_at) VALUES(?, 'claude', ?, ?, ?, 1, 'none', ?, ?)")
      .run(toolId,executable,executable,version,now,now)
    db.prepare('INSERT INTO ai_providers(id,name,endpoints,models,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(
      providerId,'A002 synthetic dead-loopback metadata',JSON.stringify({anthropic:'http://127.0.0.1:1'}),
      JSON.stringify([{id:'a002-no-execution',name:'A002 synthetic unknown offering',availability:{claude:'untested',codex:'untested'}}]),now,now)
    db.prepare("INSERT INTO ai_profiles(id,name,runner,executable,created_at,updated_at) VALUES(?, ?, 'claude', ?, ?, ?)")
      .run(profileId,'A002 local synthetic profile',executable,now,now)
    db.prepare("INSERT INTO ai_run_configs(profile_id,tool_id,source,provider_id,models,default_model,home_visible,sort_order) VALUES(?, ?, 'provider', ?, ?, ?, 0, 0)")
      .run(profileId,toolId,providerId,JSON.stringify(['a002-no-execution']),'a002-no-execution')
    const cfg=new BotConfigurationService(db,join(root,'userData','bot-content'))
    const teams=new BotTeamService(cfg)
    const lead:BotConfigInput={name:'A002 未绑定的隔离负责人',description:'仅用于实际界面核未确认草案，不含任何执行方式。',
      avatar:{kind:'initials',color:'#446688'},workTypeIds:[],roleKeys:['lead'],
      model:{kind:'profile',profileId,model:'a002-no-execution',effort:null},skills:[],
      soul:'区分两个独立草案。',scope:'仅保留合成需求范围。',sop:'未确认时保持草案，无正式运行。'}
    const template=cfg.createTemplate({config:lead}),slotId=randomUUID()
    const team=teams.createTeam({projectId,name:teamName,source:{kind:'custom',leadSlotId:slotId,slots:[{slotId,templateId:template.id,templateRevisionId:template.revision.id}]}})
    expect(team.members).toHaveLength(1)
    expect(team.members[0].revision.config.model).toEqual(lead.model)
    for(const table of ['app_secrets','agent_tasks','bot_works','bot_work_runs','bot_group_messages'])
      expect(db.prepare('SELECT count(*) FROM '+table).pluck().get()).toBe(0)
    expect(db.pragma('quick_check',{simple:true})).toBe('ok')
    expect(db.pragma('foreign_key_check')).toEqual([])
    db.pragma('wal_checkpoint(TRUNCATE)')
    output={root,project,projectId,directoryId,projectName,teamId:team.id,teamName,groupId:team.groupId,leadId:team.leadInstanceId,profileId,providerId}
  }finally{db.close()}
  writeFileSync(join(root,'evidence','seed.json'),JSON.stringify({...output!,dbSha256:createHash('sha256').update(readFileSync(path)).digest('hex')},null,2)+'\n',{flag:'wx',mode:0o600})
})
