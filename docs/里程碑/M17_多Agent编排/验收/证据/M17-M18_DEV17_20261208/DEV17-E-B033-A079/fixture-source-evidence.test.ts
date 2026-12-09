import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,realpathSync,writeFileSync,existsSync,readFileSync} from 'node:fs';
import {join,relative,isAbsolute} from 'node:path';
import {it,expect} from 'vitest';
import Database from 'better-sqlite3';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore} from '../agent/agent-store';
import {GitWorkspaces,runWorkspaceCommand} from '../agent/git-workspaces';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotWorkService} from './work-service';
import {OfficialBotMethods} from './official-methods';
import {installOfficialBotSeeds} from './official-seeds';
const own=process.env.WY_B033_ROOT!;
if(!own.endsWith('/DEV17-E-B033-A079')||!own.startsWith('/private/tmp/willyou-bot-development.'))throw Error('private fixture only');
const sha=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null'};
function within(root:string,p:string){const r=relative(root,p);return !isAbsolute(r)&&r!=='..'&&!r.startsWith('../');}
function git(cwd:string,args:string[]){assert(within(own,realpathSync(cwd)));return execFileSync('/usr/bin/git',args,{cwd,env,encoding:'utf8',timeout:15000}).trim();}
it('prepare actual physical GitWorkspaces.create ready child worktree and exact original confirmed requirements for DEV17 E, no assessed click and no external Git or provider',async()=>{
 const data=join(own,'files-data'),home=join(own,'app-home'),main=join(data,'repo-main'),hooks=join(own,'empty-git-hooks');
 assert(!existsSync(data)&&existsSync(home));mkdirSync(data,{mode:0o700});mkdirSync(join(main,'docs'),{recursive:true});mkdirSync(hooks);
 git(main,['init','-b','main']);git(main,['config','user.name','Formal Local QA']);git(main,['config','user.email','formal-local@example.invalid']);git(main,['config','core.hooksPath',hooks]);
 writeFileSync(join(main,'docs/spec.md'),'# B033 REAL GIT MAIN ORIGINAL\n');git(main,['add','--','docs/spec.md']);git(main,['commit','-m','private fixture original document']);const base=git(main,['rev-parse','HEAD']);
 expect(git(main,['remote'])).toBe('');
 const db=new Database(join(data,'smartdd.db'));try{
 db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const works=new BotWorkService(db,join(data,'bot-work-content'));const methods=new OfficialBotMethods(db,data);methods.install();
 const bots=new BotConfigurationService(db,join(data,'bot-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true});
 const teams=new BotTeamService(bots,Date.now,undefined,works.clock);installOfficialBotSeeds(bots,teams,key=>methods.officialId(key));
 const role=bots.listTemplates().find(x=>x.revision.config.name==='研发经理')!,store=new AgentStore(db,{artifactDir:join(data,'agent-artifacts')});
 const projectId=randomUUID(),emptyProjectId=randomUUID(),dirId=randomUUID(),at=Date.now();
 for(const [id,name] of [[projectId,'B033 Git 私有工作副本项目'],[emptyProjectId,'A079 未配置新项目']])db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(id,name,at,at);
 db.prepare('INSERT INTO project_dirs(id,project_id,path,label,is_default,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(dirId,projectId,main,'真实私有Git主目录',1,at,at);
 const slotId=randomUUID(),team=teams.createTeam({projectId,name:'B033 Git 原确认团队',source:{kind:'custom',slots:[{slotId,templateId:role.id,templateRevisionId:role.revision.id}],leadSlotId:slotId}});
 const selection={driverId:'codex-app-server' as const,profileId:'unconfigured-test-only',tier:'ask' as const};
 const parent=store.createTask({projectId,dirId,cwd:main,title:'B033 普通已有父Task',selection});
 const child=store.createTask({projectId,dirId,cwd:main,title:'B033 已归属实际 Git 子Task',parentTaskId:parent,selection});
 const commands:unknown[]=[];
 const workspace=new GitWorkspaces({store,home,command:async(cwd,command,args,ms,options)=>{
  assert(command==='git'&&within(own,realpathSync(cwd)));assert(['rev-parse','show-ref','check-ref-format','worktree'].includes(args[0]));
  if(args[0]==='worktree'){assert(args[1]==='add'&&args[2]==='-b'&&within(join(home,'.willyou/worktrees'),args[4])&&args[5]===base);}
  const result=await runWorkspaceCommand(cwd,'/usr/bin/git',args,ms,options);commands.push({cwd,args,result});return result;
 }});
 const prepared=await workspace.create({parentTaskId:parent,childTaskId:child,projectId,projectName:'B033-Git-fixture',title:'B033-child',cwd:main,expectedBranch:'main',expectedRoot:main,baseCommit:base});
 expect(prepared?.workspace.state).toBe('ready');assert(prepared&&prepared.cwd===prepared.workspace.path&&within(join(home,'.willyou/worktrees'),prepared.cwd));
 const wt=realpathSync(prepared.cwd);expect(git(wt,['rev-parse','--show-toplevel'])).toBe(wt);expect(git(wt,['rev-parse','HEAD'])).toBe(base);
 const registered=git(main,['worktree','list','--porcelain']);expect(registered).toContain('worktree '+wt);expect(registered).toContain('branch refs/heads/'+prepared.workspace.branch);
 expect(JSON.parse(prepared.workspace.deps_result!).state).toBe('skipped');
 writeFileSync(join(wt,'docs/spec.md'),'# B033 REAL GIT CHILD DIFFERENT\nPrivate child working file.\n');
 expect(git(main,['status','--porcelain'])).toBe('');expect(git(wt,['status','--porcelain'])).toContain('M docs/spec.md');
 const make=(title:string,marker:string,taskId?:string)=>{
 const origin=taskId?{kind:'task' as const,taskId}:{kind:'group' as const,groupId:team.groupId};
 const w=works.createDraft({projectId,teamId:team.id,origin,directoryId:dirId,clientRequestId:randomUUID(),requirement:{title,markdown:'# 实际 Git 原确认稿\n\n[原 Git 文档 '+marker+'](docs/spec.md)\n\n[不存在 Git 文档 '+marker+'](docs/missing.md)',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'只查独立工作副本资料'}],attachments:[]}});
 const c=works.confirmRequirement({projectId,teamId:team.id,workId:w.id,origin,revisionId:w.requirement.id,contentDigest:w.requirement.digest});expect(c.state).toBe('confirmed');expect(c.run).toBeNull();
 return {projectId,teamId:team.id,groupId:team.groupId,teamName:team.name,dirId,taskId:taskId??null,marker,work:c};
 };
 const a=make('B033 真Git主根原确认稿','MAIN'),c=make('B033 真Git工作副本原确认稿','CHILD',child);
 const tables=['tasks','agent_tasks','agent_workspaces','agent_intents','bot_works','bot_work_runs','capability_runs','agent_turns','agent_requests','bot_admissions','bot_group_question_admissions','ai_profiles','ai_providers','app_secrets','application_connections','application_invocations','plugin_ui_reads','plugin_write_approvals'];
 const counts=Object.fromEntries(tables.map(t=>[t,Number(db.prepare('SELECT count(*) FROM '+t).pluck().get())]));
 expect(counts.tasks).toBe(2);expect(counts.agent_tasks).toBe(2);expect(counts.bot_works).toBe(2);expect(counts.agent_workspaces).toBe(1);expect(counts.agent_intents).toBe(1);expect(Object.entries(counts).filter(([n])=>!['tasks','agent_tasks','bot_works','agent_workspaces','agent_intents'].includes(n)).every(([,n])=>n===0)).toBe(true);expect(db.pragma('foreign_key_check')).toEqual([]);
 const evidence={userData:realpathSync(data),home,projectId,emptyProjectId,dirId,teamName:team.name,main,wt,parent,child,workspace:prepared.workspace,base,registered,commands,works:[a,c],counts,physicalHashes:{[join(main,'docs/spec.md')]:sha(join(main,'docs/spec.md')),[join(wt,'docs/spec.md')]:sha(join(wt,'docs/spec.md'))},rootStatus:git(main,['status','--porcelain']),childStatus:git(wt,['status','--porcelain']),boundary:'Private local Git init/commit and actual production GitWorkspaces.create ready metadata+real worktree only to prepare prior independent Work/Sources. No lockfiles, install skipped, no remotes/push/model/external invocation; no tested UI clicks, no direct fake ready row.'};
 expect(new Set(Object.values(evidence.physicalHashes)).size).toBe(2);
 writeFileSync(join(own,'prepared.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
 }finally{db.close();}
});
