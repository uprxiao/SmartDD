import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {realpathSync,writeFileSync,existsSync,readFileSync} from 'node:fs';
import {join,relative,isAbsolute} from 'node:path';
import {it,expect} from 'vitest';
import Database from 'better-sqlite3';
import {AgentStore} from '../agent/agent-store';
import {BotWorkService} from './work-service';
const own=process.env.WY_B033_ROOT!;
if(!own.endsWith('/DEV17-E-B033-A079')||!own.startsWith('/private/tmp/willyou-bot-development.'))throw Error('private fixture only');
const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null'};
const sha=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
function git(cwd:string,args:string[]){const r=relative(own,realpathSync(cwd));assert(!isAbsolute(r)&&r!=='..'&&!r.startsWith('../'));return execFileSync('/usr/bin/git',args,{cwd,env,encoding:'utf8',timeout:15000}).trim();}
it('preserve rejected attempt to create Work from delegated child; use legitimate separate ordinary Task rooted at real already-made worktree for exact original link fixture',()=>{
 const data=join(own,'files-data'),home=join(own,'app-home'),main=join(data,'repo-main');assert(existsSync(join(data,'smartdd.db'))&&!existsSync(join(own,'prepared.json')));
 const original=JSON.parse(readFileSync(join(own,'fixture-result.json'),'utf8'));expect(original.numFailedTests).toBe(1);expect(original.testResults[0].assertionResults[0].failureMessages[0]).toContain('原任务已是委派或受管成员');
 const db=new Database(join(data,'smartdd.db'));try{
 db.pragma('foreign_keys=ON');const works=new BotWorkService(db,join(data,'bot-work-content'));const store=new AgentStore(db,{artifactDir:join(data,'agent-artifacts')});
 const projectId=(db.prepare("SELECT id FROM projects WHERE name='B033 Git 私有工作副本项目'").pluck().get()) as string,
 emptyProjectId=(db.prepare("SELECT id FROM projects WHERE name='A079 未配置新项目'").pluck().get()) as string;
 const t=db.prepare("SELECT id,name,group_id FROM bot_teams WHERE project_id=?").get(projectId) as {id:string,name:string,group_id:string};
 const workspace=db.prepare("SELECT * FROM agent_workspaces WHERE state='ready'").get() as {workspace_id:string,task_id:string,child_task_id:string,kind:string,repo_root:string,path:string,branch:string,base_commit:string,state:string,deps_result:string};
 expect(workspace.kind).toBe('git_worktree');expect(workspace.repo_root).toBe(main);expect(JSON.parse(workspace.deps_result).state).toBe('skipped');
 const wt=realpathSync(workspace.path),registered=git(main,['worktree','list','--porcelain']),base=git(main,['rev-parse','HEAD']);
 expect(registered).toContain('worktree '+wt);expect(registered).toContain('branch refs/heads/'+workspace.branch);expect(git(wt,['rev-parse','--show-toplevel'])).toBe(wt);expect(git(wt,['rev-parse','HEAD'])).toBe(base);expect(base).toBe(workspace.base_commit);
 expect(git(main,['remote'])).toBe('');expect(git(main,['status','--porcelain'])).toBe('');expect(git(wt,['status','--porcelain'])).toContain('M docs/spec.md');
 expect(db.prepare('SELECT count(*) FROM bot_works WHERE source_task_id=?').pluck().get(workspace.child_task_id)).toBe(0);
 const prior=db.prepare('SELECT id,directory_id FROM bot_works WHERE entry_kind=\'group\'').get() as {id:string,directory_id:string},dirId=prior.directory_id;
 const A=works.getWork({projectId,teamId:t.id,workId:prior.id,origin:{kind:'group',groupId:t.group_id}});expect(A.state).toBe('confirmed');
 // A user can have an existing ordinary Task in a registered worktree path.
 // This is a separate legitimate task with no delegation or Bot actor binding.
 // Never change the original delegated child or bypass its protected source guard.
 const wtDir=randomUUID(),at=Date.now();
 db.prepare('INSERT INTO project_dirs(id,project_id,path,label,is_default,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(wtDir,projectId,wt,'真实已登记Git工作副本',0,at,at);
 const task=store.createTask({projectId,dirId:wtDir,cwd:wt,title:'B033 独立普通任务 · 真实 Git 副本',selection:{driverId:'codex-app-server',profileId:'unconfigured-test-only',tier:'ask'}});
 const origin={kind:'task' as const,taskId:task};
 const w=works.createDraft({projectId,teamId:t.id,origin,directoryId:wtDir,clientRequestId:randomUUID(),requirement:{title:'B033 真Git工作副本原确认稿',markdown:'# 实际 Git 原确认稿\n\n[原 Git 文档 CHILD](docs/spec.md)\n\n[不存在 Git 文档 CHILD](docs/missing.md)',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'只查独立工作副本资料'}],attachments:[]}});
 const C=works.confirmRequirement({projectId,teamId:t.id,workId:w.id,origin,revisionId:w.requirement.id,contentDigest:w.requirement.digest});
 expect(C.state).toBe('confirmed');expect(C.run).toBeNull();expect(A.run).toBeNull();
 const wrap=(c:any,marker:string,taskId:string|null,dirId:string)=>({projectId,teamId:t.id,groupId:t.group_id,teamName:t.name,dirId,taskId,marker,work:c});
 const tables=['tasks','agent_tasks','agent_workspaces','agent_intents','bot_works','bot_work_runs','capability_runs','agent_turns','agent_requests','bot_admissions','bot_group_question_admissions','ai_profiles','ai_providers','app_secrets','application_connections','application_invocations','plugin_ui_reads','plugin_write_approvals'];
 const counts=Object.fromEntries(tables.map(n=>[n,Number(db.prepare('SELECT count(*) FROM '+n).pluck().get())]));
 expect(counts.tasks).toBe(3);expect(counts.agent_tasks).toBe(3);expect(counts.bot_works).toBe(2);expect(counts.agent_workspaces).toBe(1);expect(counts.agent_intents).toBe(1);expect(Object.entries(counts).filter(([n])=>!['tasks','agent_tasks','bot_works','agent_workspaces','agent_intents'].includes(n)).every(([,n])=>n===0)).toBe(true);expect(db.pragma('foreign_key_check')).toEqual([]);
 const evidence={userData:realpathSync(data),home,projectId,emptyProjectId,dirId,wtDir,teamName:t.name,main,wt,parent:workspace.task_id,child:workspace.child_task_id,ordinaryWorktreeTask:task,workspace,base,registered,works:[wrap(A,'MAIN',null,dirId),wrap(C,'CHILD',task,wtDir)],counts,physicalHashes:{[join(main,'docs/spec.md')]:sha(join(main,'docs/spec.md')),[join(wt,'docs/spec.md')]:sha(join(wt,'docs/spec.md'))},rootStatus:git(main,['status','--porcelain']),childStatus:git(wt,['status','--porcelain']),intent:db.prepare("SELECT action,target_ref,head_before,expected_parent,state,result_json FROM agent_intents WHERE action='worktree_add'").get(),boundary:'Actual earlier GitWorkspaces.create ready metadata+real native worktree preserved, earlier attempted delegated-child Work properly rejected. Existing ordinary independent Task in explicitly registered actual Git worktree source, not actual managed child handoff/WorkRun. No assessed UI clicks, no external provider or remote.'};
 expect(new Set(Object.values(evidence.physicalHashes)).size).toBe(2);writeFileSync(join(own,'prepared.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
 }finally{db.close();}
});
