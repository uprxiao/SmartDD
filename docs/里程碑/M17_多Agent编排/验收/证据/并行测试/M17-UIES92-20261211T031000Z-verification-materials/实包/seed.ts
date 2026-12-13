import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotWorkService} from './work-service';
import type {BotConfigInput} from '@shared/bot-config';
import {botCreateWorkSchema} from '@shared/bot-work';

it('prepares exact F2 staged files and an unconfirmed Work for the packaged requirement UI',()=>{
  const root=process.env.WY_APP_FIXTURE!;
  expect(root).toBe('/private/tmp/willyou-verification-materials.5qOyUXSq/app');
  const inputs=process.env.WY_F2_INPUTS!;
  expect(inputs).toBe('/private/tmp/willyou-a043-a044-recipes.5OOrb6Q9/inputs');
  const userData=join(root,'userData'),db=new Database(join(userData,'smartdd.db'));
  try{
    db.pragma('foreign_keys=ON');runBundledMigrations(db);
    const projectId=randomUUID(),directoryId=randomUUID(),now=Date.now();
    db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'A043 F2 隔离材料验收',now,now);
    db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,join(root,'project'),now,now);
    db.exec("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-offline-profile','Fixture offline','codex',1,2)");
    const config=new BotConfigurationService(db,join(userData,'bot-content'));
    const works=new BotWorkService(db,join(userData,'bot-work-content'));
    const teams=new BotTeamService(config,Date.now,undefined,works.clock);
    const base:BotConfigInput={name:'F2 隔离负责人',description:'Material UI seed',avatar:{kind:'initials',color:'#556677'},workTypeIds:[],roleKeys:['lead'],
      model:{kind:'profile',profileId:'fixture-offline-profile',model:'sample',effort:'high'},skills:[],soul:'读取需求',scope:'公开材料',sop:'按实际范围准备工作'};
    const lead=config.createTemplate({config:base});
    const slotId=randomUUID(),team=teams.createTeam({projectId,name:'F2 隔离团队',source:{kind:'custom',leadSlotId:slotId,slots:[{slotId,templateId:lead.id,templateRevisionId:lead.revision.id}]}});
    const readJson=(...path:string[])=>JSON.parse(readFileSync(join(inputs,...path),'utf8'));
    const privateFiles:Array<{name:string;mime:string;base64:string;kind:'upload'}>=readJson('qa-private','actual-attachment-uploads.json');
    expect(privateFiles).toHaveLength(9);
    const publicSpec={kind:'upload',name:'F2-公开规格.md',mime:'text/markdown',base64:readFileSync(join(inputs,'author-public','spec.md')).toString('base64')};
    const origin={kind:'group',groupId:team.groupId};
    const requirement={...readJson('author-public','requirement.json'),attachments:[publicSpec,...privateFiles.map(v=>({...v,access:'verification-only'}))]};
    const draft=works.createDraft(botCreateWorkSchema.parse({projectId,teamId:team.id,origin,clientRequestId:'f2-material-ui-private-fixture',directoryId,requirement}));
    expect(draft.state).toBe('draft');expect(draft.requirement.acceptanceCriteria).toHaveLength(28);
    expect(draft.requirement.attachments.filter(v=>v.access)).toHaveLength(9);
    writeFileSync(join(root,'seed.json'),JSON.stringify({projectId,teamId:team.id,workId:draft.id,origin,revisionId:draft.requirement.id,
      digest:draft.requirement.digest,title:draft.requirement.title,attachments:draft.requirement.attachments,criteria:draft.requirement.acceptanceCriteria.map(c=>c.id)},null,2)+'\n',{mode:0o600});
  }finally{db.close();}
});
