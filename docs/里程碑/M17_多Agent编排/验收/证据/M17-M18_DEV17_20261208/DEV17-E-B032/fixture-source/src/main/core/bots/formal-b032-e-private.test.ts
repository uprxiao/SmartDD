import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,realpathSync,writeFileSync,existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {it,expect} from 'vitest';
import Database from 'better-sqlite3';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotWorkService} from './work-service';
import {OfficialBotMethods} from './official-methods';
import {installOfficialBotSeeds} from './official-seeds';
const own=process.env.WY_B032_ROOT!;
if(!own.endsWith('/DEV17-E-B032')||!own.startsWith('/private/tmp/willyou-bot-development.'))throw Error('private fixture only');
const sha=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
it('prepare exact independent physical roots, two actual idle ordinary tasks and three confirmed stored Work links for DEV17 E; no assessed UI interaction',()=>{
 const data=join(own,'files-data');assert(!existsSync(data));mkdirSync(data,{mode:0o700});
 const db=new Database(join(data,'smartdd.db'));try{
 db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const works=new BotWorkService(db,join(data,'bot-work-content'));const methods=new OfficialBotMethods(db,data);methods.install();
 const bots=new BotConfigurationService(db,join(data,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(bots,Date.now,undefined,works.clock);installOfficialBotSeeds(bots,teams,key=>methods.officialId(key));
 const role=bots.listTemplates().find(x=>x.revision.config.name==='研发经理')!;const store=new AgentStore(db,{artifactDir:join(data,'agent-artifacts')});
 const physicalFileHashes:Record<string,string>={};const roots=['root-A','root-B-alternate','root-C-other','root-D-workcopy'].map(p=>join(data,p));
 const longName='long-original-fixture-name-'+ 'abcdefghijklmnopqrstuvwxyz0123456789'.repeat(4)+'-nested-file.md';
 for(const [i,r] of roots.entries()){
  mkdirSync(join(r,'docs','nested'),{recursive:true});
  const spec=['B032 ROOT A BASE','B032 ROOT B DIFFERENT ALTERNATE','B033 ROOT C INDEPENDENT PROJECT','B033 ROOT D TASK WORKCOPY'][i];
  const files={'docs/spec.md':'# '+spec+'\nActual distinct source fixture '+i+'\n','docs/nested/child.txt':'nested unique child '+i,['docs/'+longName]:'# long fixture name '+i+'\n','a.txt':'ordinary root '+i,'z.json':'{"privateFixture":'+i+'}\n'};
  for(const [rel,body] of Object.entries(files)){const p=join(r,rel);writeFileSync(p,body);physicalFileHashes[p]=sha(p);}
 }
 const projectA=randomUUID(),projectC=randomUUID(),dirA=randomUUID(),dirB=randomUUID(),dirC=randomUUID(),at=Date.now();
 for(const [id,name] of [[projectA,'B032 私有同根项目'],[projectC,'B033 独立项目']])db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(id,name,at,at);
 for(const [id,project,root,label,def] of [[dirA,projectA,roots[0],'Root A exact',1],[dirB,projectA,roots[1],'Root B alternate',0],[dirC,projectC,roots[2],'Root C other',1]] as const)db.prepare('INSERT INTO project_dirs(id,project_id,path,label,is_default,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id,project,root,label,def,at,at);
 const newTeam=(projectId:string,name:string)=>{const slotId=randomUUID();return teams.createTeam({projectId,name,source:{kind:'custom',slots:[{slotId,templateId:role.id,templateRevisionId:role.revision.id}],leadSlotId:slotId}});};
 const ta=newTeam(projectA,'B032 同根团队'),tc=newTeam(projectC,'B033 独立团队');
 const ordinaryTask=store.createTask({projectId:projectA,dirId:dirA,cwd:roots[0],title:'B032 普通 M14 同根任务',selection:{driverId:'codex-app-server',profileId:'unconfigured-test-only',tier:'ask'}});
 const copyTask=store.createTask({projectId:projectA,dirId:dirA,cwd:roots[3],title:'B033 普通已有副本任务',selection:{driverId:'codex-app-server',profileId:'unconfigured-test-only',tier:'ask'}});
 const make=(projectId:string,team:any,dirId:string,title:string,marker:string,taskId?:string)=>{
   const origin=taskId?{kind:'task' as const,taskId}:{kind:'group' as const,groupId:team.groupId};
   const w=works.createDraft({projectId,teamId:team.id,origin,directoryId:dirId,clientRequestId:randomUUID(),requirement:{title,markdown:'# 精确来源确认稿\n\n[原确认文档 '+marker+'](docs/spec.md)\n\n[不存在原文档 '+marker+'](docs/missing.md)',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'只查本人独立验收资料'}],attachments:[]}});
   const c=works.confirmRequirement({projectId,teamId:team.id,workId:w.id,origin,revisionId:w.requirement.id,contentDigest:w.requirement.digest});expect(c.state).toBe('confirmed');expect(c.run).toBeNull();
   return {projectId,teamId:team.id,groupId:team.groupId,teamName:team.name,dirId,taskId:taskId??null,work:c,marker};
 };
 const a=make(projectA,ta,dirA,'B033 原确认稿 A','A'),c=make(projectC,tc,dirC,'B033 独立确认稿 C','C'),copy=make(projectA,ta,dirA,'B033 已属原任务副本确认稿 D','D',copyTask);
 const tables=['tasks','agent_tasks','bot_works','bot_work_runs','capability_runs','agent_turns','agent_requests','bot_admissions','bot_group_question_admissions','ai_profiles','ai_providers','app_secrets'];
 const counts=Object.fromEntries(tables.map(t=>[t,db.prepare('SELECT count(*) FROM '+t).pluck().get()]));expect(counts.tasks).toBe(2);expect(counts.agent_tasks).toBe(2);expect(counts.bot_works).toBe(3);expect(Object.entries(counts).filter(([t])=>!['tasks','agent_tasks','bot_works'].includes(t)).every(([,n])=>n===0)).toBe(true);expect(db.pragma('foreign_key_check')).toEqual([]);
 const evidence={userData:realpathSync(data),projectId:projectA,teamName:ta.name,rootA:roots[0],rootB:roots[1],rootC:roots[2],rootD:roots[3],dirA,dirB,dirC,ordinaryTask,copyTask,longName,scope:{projectId:projectA,teamId:ta.id,groupId:ta.groupId},works:[a,c,copy],physicalFileHashes,counts,safety:{liveRuns:0,pendingRequests:0,activeAdmissions:0},boundary:'Actual persisted SQLite and production services prepared local test data only. No actual UI interaction, model/native provider, run/session, terminal, browser, or network. Original physical private root from start, never copy DB gate.'};
 writeFileSync(join(own,'prepared.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
 }finally{db.close();}
});
