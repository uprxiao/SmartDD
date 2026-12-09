import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,realpathSync,writeFileSync,existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {it,expect} from 'vitest';
import {openManagedDatabase} from '../../db/managed-client';
import {MacProcessIdentityReader} from '../applications/process-identity';
import {AgentStore} from '../agent/agent-store';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotWorkService} from './work-service';
import {OfficialBotMethods} from './official-methods';
import {installOfficialBotSeeds} from './official-seeds';
const own=realpathSync(process.env.WY_B035_ROOT!),origin=process.env.WY_B035_ORIGIN!;
if(!own.endsWith('/DEV26-E-B035-B036-B')||!own.startsWith('/private/tmp/willyou-bot-development.')||!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('private test fixture only');
it('prepare ordinary actual idle task records and unaccepted Work/requirement bodies with exact local synthetic links; no browser opening or native dispatch',async()=>{
 const data=join(own,'browser-data');assert(!existsSync(data));mkdirSync(data,{mode:0o700});
 const helper=realpathSync(join(own,'..','DEV26-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity'));assert.equal(createHash('sha256').update(readFileSync(helper)).digest('hex'),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
 const client=await openManagedDatabase(join(data,'smartdd.db'),{processes:new MacProcessIdentityReader(helper)});const db=client.sqlite;try{
 const works=new BotWorkService(db,join(data,'bot-work-content'));const methods=new OfficialBotMethods(db,data);methods.install();
 const bots=new BotConfigurationService(db,join(data,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});const teams=new BotTeamService(bots,Date.now,undefined,works.clock);
 const seeds=installOfficialBotSeeds(bots,teams,key=>methods.officialId(key));
 const role=bots.listTemplates().find(x=>x.revision.config.name==='研发经理')!;expect(role.origin.kind).toBe('official');
 const store=new AgentStore(db,{artifactDir:join(data,'agent-artifacts')});
 const scopes=[] as any[];
 for(const marker of ['A','B']){
  const projectId=randomUUID(),dirId=randomUUID(),root=join(data,'project-'+marker),at=Date.now();mkdirSync(root,{mode:0o700});
  writeFileSync(join(root,'README.md'),'# fixture '+marker+'\nB036-PHYSICAL-PROJECT-'+marker+'-MARKER\n');
  const name='B035 本地项目 '+marker;db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,name,at,at);
  db.prepare('INSERT INTO project_dirs(id,project_id,path,label,is_default,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(dirId,projectId,root,'B035 '+marker,1,at,at);
  const slotId=randomUUID(),team=teams.createTeam({projectId,name:'B035 私有群 '+marker,source:{kind:'custom',slots:[{slotId,templateId:role.id,templateRevisionId:role.revision.id}],leadSlotId:slotId}});
  const taskId=store.createTask({projectId,dirId,cwd:root,title:'B035 普通已有任务 '+marker,selection:{driverId:'codex-app-server',profileId:'unconfigured-fixture-no-provider',tier:'ask'}});
  const url=origin+'/scope-'+marker.toLowerCase()+'/prototype',common=origin+'/same/prototype';
  const work=works.createDraft({projectId,teamId:team.id,origin:{kind:'task',taskId},directoryId:dirId,clientRequestId:randomUUID(),requirement:{title:'B035 原任务 Work '+marker,markdown:'# 原始任务网页证据 '+marker+'\n\n[原型网页 '+marker+']('+url+')\n\n[完全相同URL网页 '+marker+']('+common+')',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'只观察原项目实际浏览器'}],attachments:[]}});
  const noOwner=marker==='A'?works.createDraft({projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},directoryId:dirId,clientRequestId:randomUUID(),requirement:{title:'B035 无 owner 草案',markdown:'# 未接受的草案\n\n[合法本地项目原型]('+origin+'/draft/prototype)',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'无可证owner时明确受阻'}],attachments:[]}}):null;
  expect(work.run).toBeNull();expect(work.state).toBe('draft');if(noOwner){expect(noOwner.run).toBeNull();expect(noOwner.state).toBe('draft');}
  scopes.push({marker,projectId,dirId,root:realpathSync(root),name,teamId:team.id,teamName:team.name,groupId:team.groupId,taskId,taskTitle:'B035 普通已有任务 '+marker,work,noOwner,url,common});
 }
 const tables=['tasks','agent_tasks','bot_works','bot_work_runs','capability_runs','agent_turns','agent_requests','bot_admissions','bot_group_question_admissions','ai_profiles','ai_providers','app_secrets'];
 const counts=Object.fromEntries(tables.map(t=>[t,db.prepare('SELECT count(*) FROM '+t).pluck().get()]));expect(counts.tasks).toBe(2);expect(counts.agent_tasks).toBe(2);expect(counts.bot_works).toBe(3);expect(Object.entries(counts).filter(([t])=>!['tasks','agent_tasks','bot_works'].includes(t)).every(([,n])=>n===0)).toBe(true);expect(db.pragma('foreign_key_check')).toEqual([]);
 writeFileSync(join(own,'prepared.json'),JSON.stringify({data:realpathSync(data),scopes,counts,seeds,origin,boundary:'only actual production SQLite AgentStore and BotConfig/Team/Work/requirements used to prepare idle records. No actual browser, run/turn, auth, provider or evaluated UI action was preperformed. Official source and DB path final from beginning.'},null,2)+'\n',{flag:'wx'});
 }finally{client.close();}
 expect(!existsSync(join(data,'smartdd.db-wal'))&&!existsSync(join(data,'smartdd.db-shm'))).toBe(true);expect(existsSync(join(data,'.database-access.sqlite'))).toBe(true);
},30000);
