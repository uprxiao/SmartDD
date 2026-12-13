import {createHash,randomUUID} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {it,expect} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';

it('A005 actual App UI fixture: no runtime approval; one inert offering, explicit real binary',()=>{
  const root=realpathSync(process.env.WILLYOU_A005_SOLO_ROOT!);
  expect(root).toMatch(/^\/private\/tmp\/willyou-a095-receipt-ui\.[A-Za-z0-9]{8}$/);
  const evidence=join(root,'evidence'),path=join(root,'userData','smartdd.db');
  expect(existsSync(path)).toBe(false);
  const executable=realpathSync(readFileSync(join(evidence,'local-cli-path.txt'),'utf8').trim());
  const version=readFileSync(join(evidence,'local-cli-version.txt'),'utf8').trim().match(/^([0-9]+\.[0-9]+\.[0-9]+) \(Claude Code\)$/)?.[1];
  expect(version).toMatch(/^2\./);
  const providerId=randomUUID(),profileId=randomUUID(),toolId='tool-claude',epoch=Date.now();
  const endpoint='http://127.0.0.1:1', model='a005-private-doc-untested';
  const profileName='A005 仅配置 Claude 文档目标';
  const sqlite=new Database(path);
  try{
    sqlite.pragma('foreign_keys=ON');
    runBundledMigrations(sqlite);
    sqlite.prepare("INSERT INTO ai_tools(id,kind,executable,custom_path,version,installed,login,created_at,updated_at) VALUES(?, 'claude', ?, ?, ?, 1, 'none', ?, ?)")
      .run(toolId,executable,executable,version,epoch,epoch);
    sqlite.prepare('INSERT INTO ai_providers(id,name,endpoints,models,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(
      providerId,'A005 no network fixture',JSON.stringify({anthropic:endpoint}),
      JSON.stringify([{id:model,name:'A005 已登记未检测模型',availability:{claude:'untested',codex:'untested'}}]),epoch,epoch);
    sqlite.prepare("INSERT INTO ai_profiles(id,name,runner,executable,created_at,updated_at) VALUES(?, ?, 'claude', ?, ?, ?)")
      .run(profileId,profileName,executable,epoch,epoch);
    sqlite.prepare("INSERT INTO ai_run_configs(profile_id,tool_id,source,provider_id,models,default_model,home_visible,sort_order) VALUES(?, ?, 'provider', ?, ?, ?, 0, 0)")
      .run(profileId,toolId,providerId,JSON.stringify([model]),model);
    for(const t of ['app_secrets','bot_native_profile_probes','projects','bot_teams','bot_works','agent_tasks','bot_work_runs','capability_runs','agent_turns']){
      expect(sqlite.prepare('SELECT count(*) FROM '+t).pluck().get()).toBe(0);
    }
    expect(sqlite.prepare('SELECT count(*) FROM ai_providers WHERE secret_ref IS NOT NULL OR key_hint IS NOT NULL').pluck().get()).toBe(0);
    expect(sqlite.pragma('integrity_check',{simple:true})).toBe('ok');expect(sqlite.pragma('foreign_key_check')).toEqual([]);
    sqlite.pragma('wal_checkpoint(TRUNCATE)');
  }finally{sqlite.close();}
  const result={purpose:'Private no-credential metadata precondition only. Actual project, Bot, Team, role selection and draft are created via packaged UI.',
    root, profileId,providerId,profileName,model,toolId,version,endpoint,effort:'high',dbSha256:createHash('sha256').update(readFileSync(path)).digest('hex')};
  writeFileSync(join(evidence,'seed.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
});
