// DEV07-B-formal: private test fixture only, never included in production build.
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import Database from 'better-sqlite3';
import {runBundledMigrations} from '../../db/migrations';
import {BotConfigurationService,type BotAvatarDecoder} from './configuration-service';
import {BotTeamService} from './team-service';
import {OfficialBotMethods} from './official-methods';
import {installOfficialBotSeeds} from './official-seeds';
import {BotWorkService} from './work-service';
import {BotLaunchService,botExecutionCandidateSchema} from './launch-service';
import {BotMemoryService} from './memory-service';
import {botCanonicalDigest} from './content-store';
import {botLaunchCheckKeys} from '@shared/bot-work';
import type {BotConfigInput} from '@shared/bot-config';
export const sha=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');
export const formalRoot=process.env.WY_FORMAL_B_ROOT!;
if(!formalRoot.endsWith('/DEV08-B-formal'))throw Error('private fixture root missing');
const dbs:Database.Database[]=[],roots:string[]=[];
export function cleanupFormal(){for(const db of dbs.splice(0))if(db.open)db.close();for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});}
export function record(name:string,value:unknown){if(!/^[A-Za-z0-9-]+$/.test(name))throw Error('invalid evidence key'); const path=join(formalRoot,'evidence',name+'.json');writeFileSync(path,JSON.stringify(value,null,2)+'\n',{flag:'wx'});}
export type Team=ReturnType<BotTeamService['getTeam']>;
export type Member=Team['members'][number];
export type Template=ReturnType<BotConfigurationService['getTemplate']>;
export function fixture(options:{decodeAvatar?:BotAvatarDecoder;installMethods?:boolean;noProjects?:boolean}={}){
 const root=realpathSync(mkdtempSync(join(tmpdir(),'wy-formal-b-')));roots.push(root);
 const path=join(root,'test.sqlite');const db=new Database(path);dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const now=()=>1796652500123;const state={writable:true};
 if(!options.noProjects){
  for(const project of ['p-a','p-b','p-c','p-d']){
   const dir=join(root,project);mkdirSync(dir);mkdirSync(join(dir,'docs'));writeFileSync(join(dir,'docs/spec.md'),`# ${project} harmless independent document\n`);writeFileSync(join(dir,'docs/result.txt'),project+' result\n');
   db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(project,project,1,2);
   db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('d-'+project,project,dir,1,2);
  }
  db.exec("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-profile','Synthetic local configuration A','codex',1,2),('fixture-profile-2','Synthetic local configuration B','claude-code',1,2);");
 }
 const works=new BotWorkService(db,join(root,'work-content'),{now,monotonic:()=>1000000});
 const methods=new OfficialBotMethods(db,root);if(options.installMethods)methods.install();
 const bots=new BotConfigurationService(db,join(root,'config-content'),{now,decodeAvatar:options.decodeAvatar,officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(bots,now,()=>{if(!state.writable)throw Error('fixture project editing permission withdrawn');},works.clock);
 const memory=new BotMemoryService(db,join(root,'memory-content'));
 const configuration:BotConfigInput={name:'合同分析员',description:'阅读确认文档并报告',avatar:{kind:'initials',color:'#336699'},workTypeIds:[],roleKeys:['author'],model:{kind:'profile',profileId:'fixture-profile',model:'fixture-model-a',effort:'high'},skills:[],soul:'身份：核对合同事实',scope:'只读已确认材料',sop:'步骤：阅读、核对、交付'};
 const config=(over:Partial<BotConfigInput>={})=>({...configuration,...over});
 const makeTemplate=(over:Partial<BotConfigInput>={})=>bots.createTemplate({config:config(over)});
 const memberScope=(t:Team,m:Member)=>({projectId:t.projectId,teamId:t.id,instanceId:m.id});
 const memoryScope=(t:Team,m:Member)=>({projectId:t.projectId,teamId:t.id,owner:{kind:'private' as const,instanceId:m.id}});
 const makeTeam=(projectId:string,templates:Template[],name='合成独立项目团队')=>{const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));return teams.createTeam({projectId,name,source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});};
 const install=()=>{const packages=methods.install(),seed=installOfficialBotSeeds(bots,teams,key=>methods.officialId(key));return {packages,seed,teamTemplate:teams.getTeamTemplate({templateId:seed.teamTemplateId})};};
 const select=(projectId:string,tt:ReturnType<BotTeamService['getTeamTemplate']>,selected=tt.revision.config.slots.map(s=>s.slotId))=>teams.createTeam({projectId,name:tt.revision.config.name,source:{kind:'template',templateId:tt.id,revisionId:tt.revision.id,selectedSlotIds:selected,leadSlotId:tt.revision.config.leadSlotId}});
 const teamMember=(t:Team,key:string)=>{const m=t.members.find(m=>m.revision.config.roleKeys.includes(key));if(!m)throw Error('missing role '+key);return m;};
 const newWork=(t:Team)=>{const w=works.createDraft({projectId:t.projectId,teamId:t.id,origin:{kind:'group',groupId:t.groupId},clientRequestId:randomUUID(),directoryId:'d-'+t.projectId,requirement:{title:'合成合同校验',markdown:'# 独立业务资料\n只核已确认的合同内容。',workTypeId:null,acceptanceCriteria:[{id:'AC01',description:'已确认资料逐项验证'}],attachments:[]}});const scope={workId:w.id,teamId:t.id,projectId:t.projectId,origin:w.origin};const work=works.confirmRequirement({...scope,revisionId:w.requirement.id,contentDigest:w.requirement.digest});return {scope,work};};
 // Explicit synthetic adapter for SQLite configuration snapshot semantics only. No native
 // executable, model request, live ACL, actual plan or real Work execution is claimed.
 const launches=new BotLaunchService(works,teams,{inspect:()=>({executionFactsDigest:sha('formal-b synthetic snapshot proof'),checks:botLaunchCheckKeys.map(key=>({key,state:'verified',expected:'synthetic configuration only',actual:'synthetic fixture no native authority',evidence:[{id:'fixture-'+key,digest:sha(key)}]}))}),accept:()=>{}});
 const prepare=(t:Team,selectedRoles:object[]=[])=>{const {scope,work}=newWork(t);if(!work.confirmation)throw Error('missing confirmation');const input={...scope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation.id,selectedRoles,plan:{id:randomUUID(),digest:sha('synthetic candidate '+work.id)},previousRejectedReceiptId:null};const p=launches.prepareWork(input);return {scope,work,input,p};};
 const accept=(prep:ReturnType<typeof prepare>)=>launches.acceptWork({...prep.scope,clientRequestId:prep.p.clientRequestId,prepareId:prep.p.prepareId,intentDigest:prep.p.intentDigest});
 const snapshot=(runId:string)=>{const raw=db.prepare('SELECT snapshot_json,digest FROM bot_team_execution_snapshots WHERE work_run_id=?').get(runId) as {snapshot_json:string,digest:string};const data=botExecutionCandidateSchema.parse(JSON.parse(raw.snapshot_json));if(botCanonicalDigest(data)!==raw.digest)throw Error('snapshot digest mismatch');return {data,digest:raw.digest,raw:raw.snapshot_json};};
 const memberVersion=(x:ReturnType<typeof snapshot>,m:Member)=>x.data.team.allMemberBindings.find(z=>z.id===m.id)!;
 const count=(table:string)=>Number(db.prepare('SELECT count(*) FROM '+table).pluck().get());
 const reopen=()=>{const d=new Database(path);dbs.push(d);d.pragma('foreign_keys=ON');const applied=runBundledMigrations(d);if(applied.length)throw Error('expected no migration replay');const met=new OfficialBotMethods(d,root),bot=new BotConfigurationService(d,join(root,'config-content'),{now,decodeAvatar:options.decodeAvatar,officialMethodAvailable:id=>met.status(id)?.available===true});return {db:d,methods:met,bots:bot,teams:new BotTeamService(bot,now),memory:new BotMemoryService(d,join(root,'memory-content'))};};
 return {root,path,db,now,state,methods,bots,teams,works,memory,config,makeTemplate,makeTeam,memberScope,memoryScope,teamMember,install,select,newWork,prepare,accept,snapshot,memberVersion,reopen,count,launches};
}
