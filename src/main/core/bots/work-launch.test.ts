import { randomUUID } from 'node:crypto';
import { mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import { afterEach,describe,expect,it } from 'vitest';
import { z } from 'zod';
import { runBundledMigrations,bundledMigrations,runMigrations } from '../../db/migrations';
import { AgentStore } from '../agent/agent-store';
import { AgentRunService } from '../agent/agent-run-service';
import { AgentTaskService } from '../agent/agent-task-service';
import { isPersistedWorkOwnedTask } from '../agent/managed-work-boundary';
import { registeredProjectCwd } from '../agent/wiring';
import { BotConfigurationService } from './configuration-service';
import { BotTeamService } from './team-service';
import { BotWorkService } from './work-service';
import { BotActorService } from './actor-service';
import { BotPreparationService } from './preparation-service';
import { BotLaunchService,botExecutionCandidateSchema,type BotPreflightAuthority } from './launch-service';
import { botCanonicalDigest } from './content-store';
import { createBotWorkController } from './work-controller';
import { botLaunchCheckKeys,type BotLaunchCheck,type BotWorkOriginScope } from '@shared/bot-work';
import type { BotConfigInput } from '@shared/bot-config';

const roots:string[]=[],connections:Database.Database[]=[];
afterEach(()=>{for(const db of connections.splice(0))if(db.open)db.close();for(const dir of roots.splice(0))rmSync(dir,{recursive:true,force:true});});
const start=1796649600000;
const empty={title:'确认文档目标',markdown:'# 确认稿\n范围 A\n验收 B',workTypeId:null,acceptanceCriteria:[{id:'AC-1',description:'确认目标可按明确标准核验'}],attachments:[]};
const upload={kind:'upload' as const,name:'spec.txt',mime:'text/plain',base64:Buffer.from('exact user attachment\n').toString('base64')};
function fixture({prior=false}:{prior?:boolean}={}){
  const root=mkdtempSync(join(tmpdir(),'wy-work-launch-'));roots.push(root);
  const dbPath=join(root,'state.sqlite'),db=new Database(dbPath);connections.push(db);db.pragma('foreign_keys=ON');
  if(prior)runMigrations(db,bundledMigrations().filter(m=>m.idx<46));else runBundledMigrations(db);
  const now={wall:start,mono:1000000,advance(ms:number){this.wall+=ms;this.mono+=ms;}};
  const directory=join(root,'p-a'),otherDirectory=join(root,'p-b');mkdirSync(directory);mkdirSync(otherDirectory);
  const rulesPath=join(root,'project-rules.md');writeFileSync(rulesPath,'# Original permitted project rules\n');
  db.prepare('INSERT INTO projects(id,name,rules_path,created_at,updated_at) VALUES(?,?,?,?,?)').run('p-a','A',rulesPath,1,2);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('p-b','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','Synthetic test','codex',1,2);");
  for(const [id,project,path] of [['d-a','p-a',directory],['d-b','p-b',otherDirectory]]){
    db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(id,project,path,1,2);
    db.prepare('INSERT INTO tasks(id,project_id,dir_id,cwd,runner,title,first_message,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)').run('task-'+id,project,id,path,'codex','Original task','Original text',1,2);
    db.prepare('INSERT INTO agent_tasks(task_id,selection_json,created_at,updated_at) VALUES(?,?,?,?)').run('task-'+id,'{}','2026-12-07','2026-12-07');
  }
  const options={now:()=>now.wall,monotonic:()=>now.mono};
  const works=new BotWorkService(db,join(root,'work-content'),options);
  const bots=new BotConfigurationService(db,join(root,'config-content'),{now:options.now});
  const teams=new BotTeamService(bots,options.now,undefined,works.clock);
  const config:BotConfigInput={name:'Lead',description:'Fixture only',avatar:{kind:'initials',color:'#556677'},workTypeIds:[],roleKeys:['lead'],
    model:{kind:'profile',profileId:'profile',model:'synthetic-fixture',effort:'high'},skills:[],soul:'明确已确认的目标',scope:'仅已授权资料',sop:'逐项查证'};
  const a=bots.createTemplate({config}),b=bots.createTemplate({config:{...config,name:'Author',roleKeys:['author']}}),c=bots.createTemplate({config:{...config,name:'Unused reviewer',roleKeys:['reviewer']}});
  const slots=[a,b,c].map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
  const makeTeam=(projectId:string)=>teams.createTeam({projectId,name:'Team',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const team=makeTeam('p-a'),other=makeTeam('p-b');
  if(!prior)db.exec('CREATE TABLE fixture_admissions (run_id TEXT PRIMARY KEY REFERENCES bot_work_runs(id), snapshot_id TEXT NOT NULL)');
  const proof={facts:'fixture-current-facts',state:'verified' as BotLaunchCheck['state'],key:'authorization' as BotLaunchCheck['key'],throwAccept:false};
  // Explicit synthetic host-proof adapter to exercise actual transactional code.
  // It is NEVER wired to production; no native model, ACL, plan or real Run is claimed.
  function authority(connection:Database.Database):BotPreflightAuthority{
    return {
      inspect:()=>({executionFactsDigest:botCanonicalDigest(proof.facts),
        checks:botLaunchCheckKeys.map(key=>({key,state:key===proof.key?proof.state:'verified',expected:'fixture assertion',actual:'synthetic host check',evidence:[{id:'fixture-proof-'+key,digest:botCanonicalDigest(key)}]}))}),
      accept:(_context,runId,snapshotId)=>{if(!connection.inTransaction)throw new Error('fixture must share transaction');
        connection.prepare('INSERT INTO fixture_admissions(run_id,snapshot_id) VALUES(?,?)').run(runId,snapshotId);
        if(proof.throwAccept)throw new Error('fixture rollback');},
    };
  }
  const launches=new BotLaunchService(works,teams,authority(db),1000);
  const group={kind:'group' as const,groupId:team.groupId},task={kind:'task' as const,taskId:'task-d-a'};
  const draftInput=(requestId:string=randomUUID(),entry:typeof group|typeof task=group,requirement={...empty,attachments:[upload]})=>
    ({projectId:team.projectId,teamId:team.id,origin:entry,clientRequestId:requestId,directoryId:'d-a',requirement});
  const newWork=(requestId:string=randomUUID(),entry:typeof group|typeof task=group)=>works.createDraft(draftInput(requestId,entry));
  const scope=(w:ReturnType<BotWorkService['createDraft']>):BotWorkOriginScope=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin});
  const confirm=(w:ReturnType<BotWorkService['createDraft']>)=>works.confirmRequirement({...scope(w),revisionId:w.requirement.id,contentDigest:w.requirement.digest});
  const launchInput=(w:ReturnType<BotWorkService['createDraft']>,requestId:string=randomUUID(),previousRejectedReceiptId:string|null=null)=>{
    if(!w.confirmation)throw new Error('fixture missing confirmation');
    return {...scope(w),clientRequestId:requestId,requirementRevisionId:w.requirement.id,requirementDigest:w.requirement.digest,confirmationId:w.confirmation.id,
      selectedRoles:[],plan:{id:randomUUID(),digest:botCanonicalDigest(['actual fixture candidate',w.id])},previousRejectedReceiptId};
  };
  const settle=(w:ReturnType<BotWorkService['createDraft']>,p:ReturnType<BotLaunchService['prepareWork']>)=>({...scope(w),clientRequestId:p.clientRequestId,prepareId:p.prepareId,intentDigest:p.intentDigest});
  const count=(table:'bot_works'|'bot_requirement_revisions'|'bot_work_confirmations'|'bot_work_runs'|'bot_team_execution_snapshots'|'bot_launch_preparations'|'bot_content_objects'|'bot_work_events'|'tasks'|'agent_tasks'|'capability_runs'|'agent_turns'|'fixture_admissions')=>Number(db.prepare('SELECT COUNT(*) FROM '+table).pluck().get());
  const snapshot=(runId:string)=>botExecutionCandidateSchema.parse(JSON.parse(z.string().parse(db.prepare('SELECT snapshot_json FROM bot_team_execution_snapshots WHERE work_run_id=?').pluck().get(runId))));
  const reopen=()=>{
    const connection=new Database(dbPath);connections.push(connection);connection.pragma('foreign_keys=ON');
    const service=new BotWorkService(connection,join(root,'work-content'),options);
    const configService=new BotConfigurationService(connection,join(root,'config-content'),{now:options.now});
    const teamService=new BotTeamService(configService,options.now,undefined,service.clock);
    return {connection,works:service,launches:new BotLaunchService(service,teamService,authority(connection),1000)};
  };
  return {root,db,now,dbPath,rulesPath,directory,works,bots,teams,team,other,group,task,proof,launches,draftInput,newWork,scope,confirm,launchInput,settle,count,snapshot,reopen};
}
describe('DEV-02 Work and original launch contract (actual SQLite/files; synthetic host proof where explicitly installed)',()=>{
  it('A002/B020: explicit new Work idempotency and isolation; ordinary tasks are not recreated',()=>{
    const f=fixture(),input=f.draftInput('same'),a=f.works.createDraft(input),replay=f.works.createDraft(input),b=f.newWork();
    expect(replay).toEqual(a);expect(b.id).not.toBe(a.id);expect(a.state).toBe('draft');expect(a.run).toBeNull();
    expect(f.works.listWorks({projectId:a.projectId,teamId:a.teamId})).toHaveLength(2);
    expect(()=>f.works.createDraft({...input,requirement:{...input.requirement,markdown:'different'}})).toThrow('其他意图');
    expect(()=>f.works.getWork({...f.scope(a),projectId:'p-b',teamId:f.other.id})).toThrow('作用域');
    expect(f.count('tasks')).toBe(2);expect(f.count('agent_tasks')).toBe(2);expect(f.count('capability_runs')).toBe(0);expect(f.count('agent_turns')).toBe(0);expect(f.count('bot_work_runs')).toBe(0);
  });
  it('A004/B025: source must be the actual existing M14 Task/project/directory; history keeps its identity',()=>{
    const f=fixture(),a=f.newWork('transfer',f.task);
    expect(a.origin).toEqual(f.task);expect(f.works.listWorks({projectId:a.projectId,teamId:a.teamId,origin:f.task})).toEqual([a]);
    expect(f.works.listWorks({projectId:a.projectId,teamId:a.teamId,origin:f.group})).toEqual([]);
    expect(()=>f.newWork('another',f.task)).toThrow('已有团队工作');
    expect(()=>f.works.createDraft({...f.draftInput('foreign',f.task),origin:{kind:'task',taskId:'task-d-b'}})).toThrow('归属');
    expect(()=>f.works.createDraft({...f.draftInput('wrong-dir',f.task),directoryId:'d-b'})).toThrow('目录');
    expect(()=>f.works.getWork({...f.scope(a),origin:f.group})).toThrow('原入口');
    const original=f.db.prepare("SELECT id,first_message FROM tasks WHERE id='task-d-a'").get();
    f.works.cancelDraft({...f.scope(a),expectedRevisionId:a.requirement.id});
    const next=f.newWork('explicit-new-work',f.task);expect(next.id).not.toBe(a.id);
    expect(f.db.prepare("SELECT id,first_message FROM tasks WHERE id='task-d-a'").get()).toEqual(original);
    expect(()=>f.db.prepare("DELETE FROM tasks WHERE id='task-d-a'").run()).toThrow('FOREIGN KEY');
    expect(f.count('tasks')).toBe(2);expect(f.count('capability_runs')).toBe(0);expect(f.count('agent_turns')).toBe(0);
  });
  it('A004/B025: the original read-only task links back to its Work during preparation',()=>{
    const f=fixture(),store=new AgentStore(f.db);
    const runs=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture',pid:1,startedAt:null}});
    const tasks=new AgentTaskService({store,runs,resolveLaunch:async()=>{throw Error('fixture does not open a native session');},profileDriver:()=> 'codex-app-server'});
    tasks.attachManagedWork({isWorkOwnedTask:id=>isPersistedWorkOwnedTask(f.db,id),isManagedTask:id=>isPersistedWorkOwnedTask(f.db,id),
      claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
    const cwd=registeredProjectCwd(f.db,'p-a','d-a');
    const {taskId}=tasks.create({projectId:'p-a',dirId:'d-a',cwd,title:'Original ordinary task',profileId:'profile',model:'synthetic-fixture',effort:'high',tier:'ask'});
    const original=store.acceptTurn({taskId,clientInputId:'original-ordinary-input',text:'Read-only original text',sourceKind:'user'}).turn;
    store.endTurn(original.turn_id,'completed');
    const originalHistory=store.turn(original.turn_id);
    const origin={kind:'task' as const,taskId},work=f.newWork('transition-preparation',origin),scope=f.scope(work);
    expect(tasks.snapshot(taskId).workReadOnly).toBeUndefined();

    const actors=new BotActorService(f.works,f.teams);
    const preparation=new BotPreparationService({store,tasks,works:f.works,teams:f.teams,actors},{inspect:()=>({
      ready:true,driverId:'codex-app-server',tier:'ask',proof:{id:'controlled-only',digest:botCanonicalDigest('preparation link fixture')},
    })});
    const taskCount=f.count('tasks');
    expect(preparation.start(scope)).toMatchObject({state:'queued',taskId});
    const duringPreparation=tasks.snapshot(taskId);
    expect(duringPreparation).toMatchObject({taskId,cwd,workReadOnly:true});
    expect(duringPreparation.workSourceTeamId).toBe(f.team.id);
    expect(duringPreparation.items.some(item=>item.type==='user_message'&&item.payload.text==='Read-only original text')).toBe(true);
    expect(store.turn(original.turn_id)).toEqual(originalHistory);
    expect(f.works.getWork(scope)).toMatchObject({state:'draft',origin,run:null});
    expect(f.count('tasks')).toBe(taskCount);
    expect(f.count('bot_work_runs')).toBe(0);
    expect(tasks.snapshot('task-d-b').workSourceTeamId).toBeUndefined();

    f.works.cancelDraft({...scope,expectedRevisionId:work.requirement.id});
    expect(tasks.snapshot(taskId).workSourceTeamId).toBeNull();
  });
  it('A003/B022: exact confirmation and immutable revision, preserve original uploaded attachment and old receipt',()=>{
    const f=fixture(),draft=f.newWork(),scope=f.scope(draft);
    expect(()=>f.works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:'a'.repeat(64)})).toThrow('摘要');
    const confirmed=f.confirm(draft);expect(f.confirm(draft)).toEqual(confirmed);expect(f.count('bot_work_confirmations')).toBe(1);
    const a=draft.requirement.attachments[0],read=f.works.readAttachment(scope,draft.requirement.id,a.content.id);
    expect(read.bytes.toString()).toBe('exact user attachment\n');
    const updated=f.works.reviseRequirement({...scope,expectedRevisionId:draft.requirement.id,requirement:{...empty,markdown:'新明确范围',attachments:[{kind:'retained',attachment:a}]}});
    expect(updated.state).toBe('draft');expect(updated.confirmation).toBeNull();expect(updated.requirement.number).toBe(2);expect(updated.requirement.attachments).toEqual([a]);
    expect(()=>f.confirm(draft)).toThrow('过时');
    expect(f.works.getRequirement({...scope,revisionId:draft.requirement.id})).toEqual(draft.requirement);
    expect(f.works.listRequirements(scope).map(r=>r.number)).toEqual([2,1]);
    const again=f.confirm(updated);expect(again.confirmation?.id).not.toBe(confirmed.confirmation?.id);expect(f.count('bot_work_confirmations')).toBe(2);
    expect(f.count('bot_work_runs')).toBe(0);
  });
  it('A043 binds independent verification files to the user-confirmed revision and protects ordinary attachment reads',()=>{
    const f=fixture(),ordinary=f.newWork();
    const protectedUpload={...upload,access:'verification-only' as const};
    const draft=f.works.createDraft(f.draftInput(randomUUID(),f.group,{...empty,attachments:[protectedUpload]}));
    expect(draft.requirement.digest).not.toBe(ordinary.requirement.digest);
    const confirmed=f.confirm(draft),scope=f.scope(confirmed),revisionId=confirmed.requirement.id;
    const attachment=confirmed.requirement.attachments[0],lookup={...scope,revisionId,attachmentId:attachment.content.id};
    expect(attachment.access).toBe('verification-only');
    expect(confirmed.confirmation).toMatchObject({revisionId,requirementDigest:confirmed.requirement.digest,actorRef:'local-user'});
    expect(()=>f.works.readAttachment(scope,revisionId,attachment.content.id)).toThrow();
    const preview=f.works.attachmentPreviewSource(lookup);
    expect(readFileSync(join(preview.root,preview.relativePath),'utf8')).toBe('exact user attachment\n');
    const reloaded=f.reopen().works.getWork(scope);
    expect(reloaded.requirement.attachments).toEqual([attachment]);
    expect(()=>f.works.reviseRequirement({...scope,expectedRevisionId:revisionId,requirement:{...empty,
      attachments:[{kind:'retained',attachment:{name:attachment.name,mime:attachment.mime,content:attachment.content}}]}})).toThrow('不属于该 Work 的历史修订');
    expect(()=>f.works.createDraft(f.draftInput(randomUUID(),f.group,{...empty,attachments:[protectedUpload,{...upload,name:'alias.txt'}]}))).toThrow('相同附件内容');
    expect(f.works.getWork(scope).confirmation).toEqual(confirmed.confirmation);
  });
  it('A043 only reads a manifest explicitly selected in the exact confirmed requirement',()=>{
    const f=fixture(),json=Buffer.from('{"schema":1,"recipes":[]}'),file={kind:'upload' as const,name:'verify.json',mime:'application/json',base64:json.toString('base64')};
    const ordinary=f.confirm(f.works.createDraft(f.draftInput(randomUUID(),f.group,{...empty,attachments:[file]})));
    expect(f.works.readConfirmedVerificationManifest(f.scope(ordinary))).toBeNull();
    const manifest={...file,access:'verification-recipe' as const};
    expect(()=>f.works.createDraft(f.draftInput(randomUUID(),f.group,{...empty,attachments:[manifest,{...manifest,name:'second.json'}]}))).toThrow('最多选一份');
    expect(()=>f.works.createDraft(f.draftInput(randomUUID(),f.group,{...empty,attachments:[{...manifest,mime:'text/plain'}]}))).toThrow('验证配方 JSON');
    const draft=f.works.createDraft(f.draftInput(randomUUID(),f.group,{...empty,attachments:[manifest]})),scope=f.scope(draft);
    expect(f.works.readConfirmedVerificationManifest(scope)).toBeNull();
    const confirmed=f.confirm(draft),stored=f.works.readConfirmedVerificationManifest(scope);
    expect(stored).toMatchObject({confirmationId:confirmed.confirmation?.id,requirementDigest:confirmed.requirement.digest,bytes:json});
    expect(()=>f.works.readAttachment(scope,confirmed.requirement.id,stored!.content.id)).toThrow();
    const changed=f.works.reviseRequirement({...scope,expectedRevisionId:confirmed.requirement.id,
      requirement:{...empty,attachments:[{...manifest,base64:Buffer.from('{"schema":2}').toString('base64')}]}});
    expect(changed.requirement.digest).not.toBe(confirmed.requirement.digest);
    expect(f.works.readConfirmedVerificationManifest(scope)).toBeNull();
  });
  it('B022/R34: attachment owner and original metadata are enforced, no-op cannot erase confirmation',()=>{
    const f=fixture(),a=f.confirm(f.newWork()),b=f.newWork();
    const current=a.requirement.attachments[0],foreign=b.requirement.attachments[0],input={...f.scope(a),expectedRevisionId:a.requirement.id};
    const oldCount=f.count('bot_content_objects');
    expect(()=>f.works.reviseRequirement({...input,requirement:{...empty,attachments:[{kind:'retained',attachment:foreign}]}})).toThrow('历史修订');
    expect(()=>f.works.reviseRequirement({...input,requirement:{...empty,attachments:[{kind:'retained',attachment:{...current,name:'relabeled.txt'}}]}})).toThrow('历史修订');
    expect(()=>f.works.reviseRequirement({...input,requirement:{...empty,attachments:[{...upload,name:'../outside'}]}})).toThrow();
    expect(f.works.reviseRequirement({...input,requirement:{...empty,attachments:[upload]}})).toEqual(a);
    expect(f.count('bot_content_objects')).toBe(oldCount);expect(f.count('bot_requirement_revisions')).toBe(2);
    const owner=botCanonicalDigest({kind:'work',id:a.id,projectId:a.projectId});
    writeFileSync(join(f.root,'work-content','objects',owner,current.content.id),'tampered');
    expect(()=>f.works.getWork(f.scope(a))).toThrow(/摘要|长度/);
    expect(()=>f.works.getWork(f.scope(b))).not.toThrow();
  });
  it('B034/A081: host resolves the exact sealed attachment of each revision, never the same name in a different version or Work',()=>{
    const f=fixture(),old=f.newWork(),scope=f.scope(old),oldAttachment=old.requirement.attachments[0];
    const updated=f.works.reviseRequirement({...scope,expectedRevisionId:old.requirement.id,requirement:{...empty,markdown:'新范围',attachments:[{...upload,base64:Buffer.from('different current attachment\n').toString('base64')}]}});
    const currentAttachment=updated.requirement.attachments[0],oldRequest={...scope,revisionId:old.requirement.id,attachmentId:oldAttachment.content.id},newRequest={...scope,revisionId:updated.requirement.id,attachmentId:currentAttachment.content.id};
    const a=f.works.attachmentPreviewSource(oldRequest),b=f.works.attachmentPreviewSource(newRequest);
    expect(a).toMatchObject({scope:{kind:'project',projectId:scope.projectId},name:upload.name,hash:oldAttachment.content.digest,bytes:oldAttachment.content.bytes});
    expect(b.name).toBe(a.name);expect(b.hash).not.toBe(a.hash);expect(b.relativePath).not.toBe(a.relativePath);
    expect(readFileSync(join(a.root,a.relativePath),'utf8')).toBe('exact user attachment\n');
    expect(readFileSync(join(b.root,b.relativePath),'utf8')).toBe('different current attachment\n');
    expect(()=>a.authorize()).not.toThrow();
    expect(()=>f.works.attachmentPreviewSource({...newRequest,attachmentId:oldAttachment.content.id})).toThrow('附件不属于指定需求版本');
    expect(()=>f.works.attachmentPreviewSource({...oldRequest,projectId:'p-b',teamId:f.other.id})).toThrow();
    expect(()=>f.works.attachmentPreviewSource({...oldRequest,origin:f.task})).toThrow();
    f.db.prepare('UPDATE projects SET archived_at=1 WHERE id=?').run(scope.projectId);
    expect(()=>a.authorize()).toThrow('撤权');expect(()=>f.works.attachmentPreviewSource(newRequest)).toThrow('撤权');
    f.db.prepare('UPDATE projects SET archived_at=NULL WHERE id=?').run(scope.projectId);
    expect(()=>a.authorize()).not.toThrow();
    writeFileSync(join(a.root,a.relativePath),Buffer.alloc(a.bytes,65));
    expect(()=>a.authorize()).toThrow('已变化');
    expect(()=>f.works.attachmentPreviewSource(oldRequest)).toThrow(/摘要/);expect(()=>f.works.attachmentPreviewSource(newRequest)).not.toThrow();
    expect(f.count('bot_work_runs')).toBe(0);
  });
  it('A002/B024: draft cancellation is historical and idempotent, not a formal Run',()=>{
    const f=fixture(),a=f.confirm(f.newWork()),input={...f.scope(a),expectedRevisionId:a.requirement.id};
    const cancelled=f.works.cancelDraft(input);
    expect(cancelled.state).toBe('cancelled');expect(cancelled.confirmation).toEqual(a.confirmation);
    expect(f.works.cancelDraft(input)).toEqual(cancelled);
    expect(()=>f.confirm(a)).toThrow('取消');
    expect(f.count('bot_work_runs')).toBe(0);expect(f.count('bot_work_events')).toBe(3);
    expect(f.works.listWorks({projectId:a.projectId,teamId:a.teamId})).toEqual([cancelled]);
  });
  it('R04: untrusted IPC cannot read, prepare or confirm; forged origin never reserves a key',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),c=createBotWorkController(f.works,f.launches,()=>false);
    expect(()=>c.get(f.scope(w))).toThrow('IPC sender');expect(()=>c.prepare(d)).toThrow('IPC sender');
    expect(()=>c.confirmRequirement({...f.scope(w),revisionId:w.requirement.id,contentDigest:w.requirement.digest})).toThrow('IPC sender');
    expect(()=>f.launches.prepareWork({...d,origin:{kind:'group',groupId:f.other.groupId}})).toThrow('原入口');
    expect(f.count('bot_launch_preparations')).toBe(0);
    expect(f.launches.prepareWork(d).state).toBe('prepared');
  });
  it('A006/A007/B023: default production adapter is fail-closed; exact rejected receipt is required for a new key',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),live=new BotLaunchService(f.works,f.teams);
    const p=live.prepareWork(d);expect(p.state).toBe('rejected');expect(p.receipt?.reason).toBe('preflight-blocked');expect(p.run).toBeNull();expect(p.checks.every(c=>c.state==='blocked')).toBe(true);
    expect(live.prepareWork(d)).toEqual(p);
    expect(()=>live.prepareWork({...d,clientRequestId:'new'})).toThrow('终结拒绝收据');
    const next=live.prepareWork({...d,clientRequestId:'new',previousRejectedReceiptId:p.receipt?.id});
    expect(next.state).toBe('rejected');expect(next.prepareId).not.toBe(p.prepareId);expect(f.count('bot_work_runs')).toBe(0);
    expect(live.listLaunchPreparations(f.scope(w)).map(p=>p.prepareId)).toEqual([next.prepareId,p.prepareId]);
  });
  it('A009/A016: selected role order is normalized; foreign/changed original keys and forged settlement cannot mutate it',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),a=f.team.members.find(m=>m.revision.config.roleKeys.includes('author')),b=f.team.members.find(m=>m.revision.config.roleKeys.includes('lead'));
    if(!a||!b)throw Error('fixture roles missing');
    const selectedRoles=[{roleKey:'lead',instanceId:b.id},{roleKey:'author',instanceId:a.id}],input={...d,selectedRoles};
    const p=f.launches.prepareWork(input);
    expect(f.launches.prepareWork({...input,selectedRoles:[...selectedRoles].reverse()})).toEqual(p);
    expect(()=>f.launches.prepareWork({...input,selectedRoles:[]})).toThrow('其他意图');
    expect(()=>f.launches.prepareWork({...input,clientRequestId:'unknown pending'})).toThrow('终结拒绝收据');
    expect(()=>f.launches.acceptWork({...f.settle(w,p),intentDigest:'0'.repeat(64)})).toThrow('意图摘要');
    const other=f.confirm(f.newWork());
    expect(()=>f.launches.getLaunchReceipt({...f.scope(other),clientRequestId:d.clientRequestId})).toThrow('其他 Work');
    expect(f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId})).toEqual(p);
    expect(f.count('bot_launch_preparations')).toBe(1);expect(f.count('bot_work_runs')).toBe(0);
  });
  it('R04: valid origin but missing exact user confirmation records rejection, no Run',()=>{
    const f=fixture(),w=f.newWork();
    const p=f.launches.prepareWork({...f.scope(w),clientRequestId:'forged-confirmation',requirementRevisionId:w.requirement.id,requirementDigest:w.requirement.digest,
      confirmationId:randomUUID(),selectedRoles:[],plan:{id:randomUUID(),digest:'a'.repeat(64)},previousRejectedReceiptId:null});
    expect(p.receipt?.reason).toBe('confirmation-mismatch');expect(p.run).toBeNull();expect(f.count('bot_work_runs')).toBe(0);
  });
  it('A011: names the disabled required reviewer in the original preflight rejection',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),input=f.launchInput(w);
    const author=f.team.members.find(m=>m.revision.config.roleKeys.includes('author'))!;
    const reviewer=f.team.members.find(m=>m.revision.config.roleKeys.includes('reviewer'))!;
    const scope={projectId:w.projectId,teamId:w.teamId};
    f.teams.updateMember({...scope,instanceId:author.id,expectedRevisionId:author.revision.id,config:author.revision.config,
      review:{kind:'required',reviewerInstanceId:reviewer.id}});
    const current=f.teams.getTeam(scope);
    f.teams.setMemberState({...scope,instanceId:reviewer.id,expectedTeamRevision:current.configRevision,state:'disabled'});
    const rejected=f.launches.prepareWork(input);
    const actual=rejected.settlementChecks?.find(check=>check.key==='independent-review')?.actual;
    expect(actual).toContain(reviewer.revision.config.name);
    expect(actual).toContain('未启用');
    expect(rejected.receipt).toMatchObject({reason:'configuration-unavailable',workRunId:null});
    expect(f.launches.acceptWork(f.settle(w,rejected))).toEqual(rejected);
    expect(f.count('bot_work_runs')).toBe(0);
    expect(f.count('fixture_admissions')).toBe(0);
  });
  it('A003/A013/A017: one transaction accepts one original WorkRun/snapshot/initial event; restart/query and accepted withdraw do not reissue',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),p=f.launches.prepareWork(d);
    expect(p.state).toBe('prepared');expect(f.count('bot_work_runs')).toBe(0);
    const accepted=f.launches.acceptWork(f.settle(w,p));expect(accepted.state).toBe('accepted');expect(accepted.run?.state).toBe('awaiting-continue');
    expect(f.count('bot_work_runs')).toBe(1);expect(f.count('fixture_admissions')).toBe(1);expect(f.count('bot_team_execution_snapshots')).toBe(1);
    const snapshot=f.snapshot(z.string().parse(accepted.run?.id));
    expect(snapshot.team.allMemberBindings.map(m=>m.id).sort()).toEqual(f.team.members.map(m=>m.id).sort());expect(snapshot.requirement.revisionId).toBe(w.requirement.id);expect(snapshot.plan).toEqual(d.plan);
    expect(f.launches.acceptWork(f.settle(w,p))).toEqual(accepted);expect(f.launches.withdrawPreparation(f.settle(w,p))).toEqual(accepted);
    const reopened=f.reopen();expect(reopened.launches.listLaunchPreparations(f.scope(w))).toEqual([accepted]);expect(reopened.works.getWork(f.scope(w)).state).toBe('accepted');
    expect(()=>f.launches.prepareWork({...d,clientRequestId:'another'})).toThrow('终结拒绝收据');
    expect(()=>f.works.cancelDraft({...f.scope(w),expectedRevisionId:w.requirement.id})).toThrow('运行停止');
    expect(f.count('tasks')).toBe(2);expect(f.count('capability_runs')).toBe(0);expect(f.count('agent_turns')).toBe(0);expect(f.count('bot_work_events')).toBe(4);
  });
  it('B019: projected Work member model and version come from the verified original snapshot after a later live edit and restart',()=>{
    const f=fixture(),old=f.confirm(f.newWork()),scope=f.scope(old),member=f.team.members[0];
    expect(f.launches.frozenMembers(scope)).toBeNull();
    const prepare=f.launches.prepareWork(f.launchInput(old)),accepted=f.launches.acceptWork(f.settle(old,prepare));
    const original=f.launches.frozenMembers(scope);
    expect(original?.members.find(m=>m.id===member.id)).toMatchObject({model:member.revision.config.model,revisionNumber:1,revisionId:member.revision.id});
    const updated=f.teams.updateMember({projectId:old.projectId,teamId:old.teamId,instanceId:member.id,expectedRevisionId:member.revision.id,review:member.revision.review,
      config:{...member.revision.config,model:{...member.revision.config.model,model:'new-live-model'}}});
    expect(updated.revision.number).toBe(2);
    expect(f.launches.frozenMembers(scope)).toEqual(original);
    expect(f.reopen().launches.frozenMembers(scope)).toEqual(original);
    const newer=f.confirm(f.newWork()),next=f.launches.prepareWork(f.launchInput(newer));
    expect(f.launches.acceptWork(f.settle(newer,next)).state).toBe('accepted');
    expect(f.launches.frozenMembers(f.scope(newer))?.members.find(m=>m.id===member.id)?.model.model).toBe('new-live-model');
    f.db.prepare('UPDATE bot_team_execution_snapshots SET digest=? WHERE id=?').run('9'.repeat(64),accepted.run?.snapshotId);
    expect(()=>f.launches.frozenMembers(scope)).toThrow(/摘要|快照/);
  });
  it('A009/B019: only a new Work adopts the explicitly upgraded author model and SOP across projects and restart',()=>{
    const f=fixture(),{projectId,id:teamId}=f.team;
    const author=f.team.members.find(m=>m.revision.config.roleKeys.includes('author'))!;
    const reviewer=f.team.members.find(m=>m.revision.config.roleKeys.includes('reviewer'))!;
    const peer=f.other.members.find(m=>m.templateId===author.templateId)!;
    const scope={projectId,teamId,instanceId:author.id};
    const review={kind:'required' as const,reviewerInstanceId:reviewer.id};
    const local=f.teams.updateMember({...scope,expectedRevisionId:author.revision.id,review,
      config:{...author.revision.config,sop:'项目独立旧版 SOP'}});
    const accept=()=>{
      const work=f.confirm(f.newWork()),prepared=f.launches.prepareWork(f.launchInput(work));
      const receipt=f.launches.acceptWork(f.settle(work,prepared));
      expect(receipt.state).toBe('accepted');
      return {scope:f.scope(work),runId:z.string().parse(receipt.run?.id)};
    };
    const old=accept(),original=f.snapshot(old.runId);
    const binding=(runId:string)=>f.snapshot(runId).team.allMemberBindings.find(m=>m.id===author.id)!;
    const oldAuthor=binding(old.runId);
    expect(oldAuthor).toMatchObject({review,templateVersion:1,revisionId:local.revision.id,config:{model:local.revision.config.model}});
    const template=f.bots.getTemplate({templateId:author.templateId});
    const nextModel={kind:'profile' as const,profileId:'profile',model:'next-author',effort:'high' as const};
    const next=f.bots.updateTemplate({templateId:template.id,expectedRevisionId:template.revision.id,
      config:{...template.revision.config,sop:'新版模板 SOP',model:nextModel}});
    const preview=f.teams.previewUpgrade(scope);
    expect(preview.differences.find(d=>d.field==='sop')).toMatchObject({localChanged:true,templateChanged:true});
    expect(f.teams.getMember(scope)).toMatchObject({updateGap:1,revision:local.revision});
    const upgrade={...scope,expectedRevisionId:preview.expectedRevisionId,targetTemplateRevisionId:preview.targetTemplateRevisionId,selectedFields:['model','sop']};
    const upgraded=f.teams.upgradeMember(upgrade);
    expect(upgraded).toMatchObject({id:author.id,sourceVersion:2,revision:{review,config:{model:nextModel,sop:'新版模板 SOP'}}});
    expect(()=>f.teams.upgradeMember(upgrade)).toThrow('成员版本已变化');
    expect(f.count('bot_work_runs')).toBe(1);
    expect(f.teams.getMember({projectId:f.other.projectId,teamId:f.other.id,instanceId:peer.id})).toMatchObject({revision:peer.revision,updateGap:1});
    const newer=accept(),current=binding(newer.runId);
    expect(current).toMatchObject({revisionId:upgraded.revision.id,templateRevisionId:next.revision.id,templateVersion:2,review,config:{model:nextModel}});
    expect(current.config.sop.digest).not.toBe(oldAuthor.config.sop.digest);
    expect(f.snapshot(old.runId)).toEqual(original);
    const restarted=f.reopen().launches;
    for(const [work,member] of [[old,oldAuthor],[newer,current]] as const){
      expect(restarted.frozenMembers(work.scope)?.members.find(m=>m.id===author.id))
        .toMatchObject({revisionId:member.revisionId,templateVersion:member.templateVersion,model:member.config.model,review});
    }
    expect(f.count('bot_work_runs')).toBe(2);
  });
  it('B027: projects the original typed quality rule revision, not a later project-team rule',()=>{
    const f=fixture(),team=f.team;
    const rule={id:randomUUID(),name:'原独立用例业务覆盖',enabled:true,when:[{kind:'template-kind',value:'test-cases'}],
      checks:[{key:'coverage-exact',kind:'coverage',memberId:team.members[1].id,dimensions:['业务覆盖','验收预期'],independentOf:['author'],predecessorKeys:[]}]};
    const configured=f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,
      rules:{ordinaryBugReview:{kind:'default-skip'},rules:[rule]}});
    const w=f.confirm(f.newWork()),scope=f.scope(w),p=f.launches.prepareWork(f.launchInput(w));
    expect(f.launches.acceptWork(f.settle(w,p)).state).toBe('accepted');
    const original=f.launches.frozenMembers(scope);
    expect(original).toMatchObject({executionDigest:configured.executionDigest,ruleRevision:configured.ruleRevision});
    const current=f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:configured.configRevision,expectedRuleRevisionId:configured.ruleRevision.id,
      rules:{ordinaryBugReview:{kind:'default-skip'},rules:[{...rule,name:'当前新规则不替换原合同'}]}});
    expect(current.ruleRevision.id).not.toBe(configured.ruleRevision.id);
    expect(f.reopen().launches.frozenMembers(scope)).toEqual(original);
    expect(()=>f.launches.frozenMembers({...scope,projectId:'p-b',teamId:f.other.id})).toThrow(/作用域|身份/);
  });
  it('R04: only actual required evidence can authorize, pending confirmation can settle against unchanged execution facts',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w);
    f.proof.state='needs-confirmation';const p=f.launches.prepareWork(d);expect(p.state).toBe('prepared');
    expect(f.launches.acceptWork(f.settle(w,p))).toEqual(p);expect(f.count('bot_work_runs')).toBe(0);
    f.proof.state='verified';const accepted=f.launches.acceptWork(f.settle(w,p));expect(accepted.state).toBe('accepted');
    expect(accepted.checks.find(c=>c.key==='authorization')?.state).toBe('needs-confirmation'); // original historical checks
    expect(f.snapshot(z.string().parse(accepted.run?.id)).proof.checks.find(c=>c.key==='authorization')?.state).toBe('verified');
    const n=f.confirm(f.newWork());f.proof.state='not-required';
    const bad=f.launches.prepareWork(f.launchInput(n));expect(bad.state).toBe('rejected');expect(bad.receipt?.reason).toBe('preflight-blocked');
    expect(f.count('bot_work_runs')).toBe(1);
  });
  it('A010/A011: all member execution config, including unused member and real project rule bytes, participate in drift',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),p=f.launches.prepareWork(d);
    const unused=f.team.members.find(m=>m.revision.config.roleKeys.includes('reviewer'));if(!unused)throw Error('missing fixture member');
    f.teams.updateMember({projectId:w.projectId,teamId:w.teamId,instanceId:unused.id,expectedRevisionId:unused.revision.id,review:unused.revision.review,
      config:{...unused.revision.config,soul:unused.revision.config.soul+'\n新角色正文'}});
    const rejected=f.launches.acceptWork(f.settle(w,p));expect(rejected.receipt?.reason).toBe('configuration-drift');expect(f.count('bot_work_runs')).toBe(0);
    const next=f.launches.prepareWork({...d,clientRequestId:'new-after-known',previousRejectedReceiptId:rejected.receipt?.id});
    expect(next.state).toBe('prepared');writeFileSync(f.rulesPath,'# Edited rule actual bytes\n');
    expect(f.launches.acceptWork(f.settle(w,next)).receipt?.reason).toBe('configuration-drift');expect(f.count('bot_work_runs')).toBe(0);
  });
  it('A012: display-only changes and unrelated team do not cause execution drift; snapshot retains exact prepared version',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),p=f.launches.prepareWork(d);
    const member=f.team.members[0],other=f.other.members[0];
    f.teams.updateMember({projectId:w.projectId,teamId:w.teamId,instanceId:member.id,expectedRevisionId:member.revision.id,review:member.revision.review,
      config:{...member.revision.config,name:'New display',description:'Only display',avatar:{kind:'initials',color:'#abcdef'}}});
    f.teams.updateMember({projectId:other.projectId,teamId:other.teamId,instanceId:other.id,expectedRevisionId:other.revision.id,review:other.revision.review,config:{...other.revision.config,soul:'另一个无关团队'}});
    const accepted=f.launches.acceptWork(f.settle(w,p));expect(accepted.state).toBe('accepted');
    expect(f.snapshot(z.string().parse(accepted.run?.id)).team.allMemberBindings.find(m=>m.id===member.id)?.revisionId).toBe(member.revision.id);
  });
  it('R03/R04: actual host proof drift or revocation does not become authorization from model name',()=>{
    const f=fixture(),a=f.confirm(f.newWork()),p=f.launches.prepareWork(f.launchInput(a));
    f.proof.facts='new actual host facts';expect(f.launches.acceptWork(f.settle(a,p)).receipt?.reason).toBe('configuration-drift');
    const b=f.confirm(f.newWork()),q=f.launches.prepareWork(f.launchInput(b));f.proof.state='blocked';
    expect(f.launches.acceptWork(f.settle(b,q)).receipt?.reason).toBe('preflight-blocked');expect(f.count('bot_work_runs')).toBe(0);
  });
  it.each(['same-prepare','get','list','withdraw','accept'] as const)('A015: common exact deadline in %s; expired never changes reason',(entry)=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),p=f.launches.prepareWork(d);
    f.now.advance(999);expect(f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId})?.state).toBe('prepared');
    f.now.advance(1);
    const result=entry==='same-prepare'?f.launches.prepareWork(d):entry==='get'?f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId}):entry==='list'?f.launches.listLaunchPreparations(f.scope(w))[0]:entry==='withdraw'?f.launches.withdrawPreparation(f.settle(w,p)):f.launches.acceptWork(f.settle(w,p));
    expect(result?.receipt?.reason).toBe('expired');expect(result?.run).toBeNull();
    expect(f.launches.withdrawPreparation(f.settle(w,p))).toEqual(result);expect(f.count('bot_work_runs')).toBe(0);
  });
  it('A015/A016: an expired original discovered by a forbidden fresh key persists its exact rejection, then permits acknowledged retry',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),p=f.launches.prepareWork(d);f.now.advance(1200);
    expect(()=>f.launches.prepareWork({...d,clientRequestId:'unknown-new'})).toThrow('终结拒绝收据');
    expect(f.db.prepare('SELECT state FROM bot_launch_preparations WHERE id=?').pluck().get(p.prepareId)).toBe('rejected');
    const original=f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId});
    expect(original?.receipt?.reason).toBe('expired');
    expect(f.launches.prepareWork({...d,clientRequestId:'acknowledged-new',previousRejectedReceiptId:original?.receipt?.id}).state).toBe('prepared');
  });
  it('A015: restart uses persisted clock/uptime; wall rollback or invalid clock cannot accept',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),p=f.launches.prepareWork(d);
    f.now.wall-=1;f.now.mono+=800;
    const reopened=f.reopen(),result=reopened.launches.acceptWork(f.settle(w,p));
    expect(result.receipt?.reason).toBe('clock-unverified');expect(result.run).toBeNull();
    f.now.wall=start+2000;f.now.mono+=400;
    expect(reopened.launches.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId})?.receipt).toEqual(result.receipt);
    const second=reopened.launches.prepareWork({...d,clientRequestId:'next',previousRejectedReceiptId:result.receipt?.id});expect(second.state).toBe('prepared');
    f.now.wall+=20;f.now.mono+=1010;
    expect(reopened.launches.acceptWork(f.settle(w,second)).receipt?.reason).toBe('expired');expect(f.count('bot_work_runs')).toBe(0);
  });
  it('A015: invalid sampling and boot change cannot grant original request, terminal history survives a fresh checkpoint',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),p=f.launches.prepareWork(d);
    f.now.mono=1;f.now.wall+=100;
    const result=f.reopen().launches.acceptWork(f.settle(w,p));expect(result.receipt?.reason).toBe('clock-unverified');
    f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId});
    const q=f.launches.prepareWork({...d,clientRequestId:'boot-fresh',previousRejectedReceiptId:result.receipt?.id});expect(q.state).toBe('prepared');
    f.now.wall=NaN;
    const rejected=f.launches.acceptWork(f.settle(w,q));expect(rejected.receipt?.reason).toBe('clock-unverified');expect(f.count('bot_work_runs')).toBe(0);
    expect(f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId})?.receipt).toEqual(result.receipt);
  });
  it('A014/A016: separate SQLite connections see only one terminal outcome; withdraw-first cannot revive and accept-first cannot cancel',()=>{
    const f=fixture(),a=f.confirm(f.newWork()),p=f.launches.prepareWork(f.launchInput(a)),other=f.reopen();
    const withdrawn=other.launches.withdrawPreparation(f.settle(a,p));expect(withdrawn.receipt?.reason).toBe('withdrawn');
    expect(f.launches.acceptWork(f.settle(a,p))).toEqual(withdrawn);
    const b=f.confirm(f.newWork()),q=f.launches.prepareWork(f.launchInput(b)),accepted=other.launches.acceptWork(f.settle(b,q));
    expect(accepted.state).toBe('accepted');expect(f.launches.withdrawPreparation(f.settle(b,q))).toEqual(accepted);expect(f.count('bot_work_runs')).toBe(1);
  });
  it('B022/B024: changing confirmed requirement or cancelling draft settles pending request in same transaction',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),p=f.launches.prepareWork(d);
    const revised=f.works.reviseRequirement({...f.scope(w),expectedRevisionId:w.requirement.id,requirement:{...empty,markdown:'改变确认规则'}});
    expect(revised.state).toBe('draft');expect(f.launches.acceptWork(f.settle(w,p)).receipt?.reason).toBe('requirement-changed');
    const confirmed=f.confirm(revised),r=f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId});
    const next=f.launches.prepareWork(f.launchInput(confirmed,'new-spec-request',r?.receipt?.id??null));
    expect(next.state).toBe('prepared');
    f.works.cancelDraft({...f.scope(confirmed),expectedRevisionId:confirmed.requirement.id});
    expect(f.launches.acceptWork(f.settle(confirmed,next)).receipt?.reason).toBe('draft-cancelled');expect(f.count('bot_work_runs')).toBe(0);
  });
  it('B012/B023: archive rejects pending preparation but preserves history; actual unclosed WorkRun prevents archive',()=>{
    const f=fixture(),a=f.confirm(f.newWork()),p=f.launches.prepareWork(f.launchInput(a));
    const archived=f.teams.setTeamArchived({projectId:a.projectId,teamId:a.teamId,expectedTeamRevision:f.team.configRevision,archived:true});
    expect(f.launches.acceptWork(f.settle(a,p)).receipt?.reason).toBe('team-archived');
    expect(f.works.getWork(f.scope(a)).state).toBe('confirmed');
    const reopened=f.teams.setTeamArchived({projectId:a.projectId,teamId:a.teamId,expectedTeamRevision:archived.configRevision,archived:false});
    const b=f.confirm(f.newWork()),q=f.launches.prepareWork(f.launchInput(b));
    expect(f.launches.acceptWork(f.settle(b,q)).state).toBe('accepted');
    expect(()=>f.teams.setTeamArchived({projectId:b.projectId,teamId:b.teamId,expectedTeamRevision:reopened.configRevision,archived:true})).toThrow('未安全收口');
  });
  it('R04/R09: failed atomic admission cannot leave snapshot/Run/event, original request can be resolved exactly once',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),p=f.launches.prepareWork(d);
    f.proof.throwAccept=true;expect(()=>f.launches.acceptWork(f.settle(w,p))).toThrow('fixture rollback');
    for(const table of ['bot_work_runs','bot_team_execution_snapshots','fixture_admissions'] as const)expect(f.count(table)).toBe(0);
    expect(f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId})).toEqual(p);expect(f.works.getWork(f.scope(w)).state).toBe('confirmed');
    f.proof.throwAccept=false;expect(f.launches.acceptWork(f.settle(w,p)).state).toBe('accepted');expect(f.count('bot_work_runs')).toBe(1);expect(f.count('fixture_admissions')).toBe(1);
  });
  it('R04: terminal original read does not revalidate deleted directory, but changed original content or snapshot cannot be presented as accepted',()=>{
    const f=fixture(),w=f.confirm(f.newWork()),d=f.launchInput(w),p=f.launches.prepareWork(d),accepted=f.launches.acceptWork(f.settle(w,p));
    rmSync(f.directory,{recursive:true,force:true});expect(f.launches.acceptWork(f.settle(w,p))).toEqual(accepted);
    f.db.prepare("UPDATE bot_team_execution_snapshots SET digest=? WHERE id=?").run('a'.repeat(64),accepted.run?.snapshotId);
    expect(()=>f.launches.getLaunchReceipt({...f.scope(w),clientRequestId:d.clientRequestId})).toThrow('快照');
  });
  it('R34: file operations that cannot commit metadata cannot expose a ghost work or new revision',()=>{
    const f=fixture();f.db.exec("CREATE TRIGGER fixture_reject_work BEFORE INSERT ON bot_requirement_revisions BEGIN SELECT RAISE(ABORT,'fixture transaction failure'); END");
    const n=f.count('bot_content_objects');
    expect(()=>f.newWork()).toThrow('fixture transaction failure');expect(f.count('bot_works')).toBe(0);expect(f.count('bot_content_objects')).toBe(n);
    expect(f.db.prepare("SELECT count(*) FROM bot_content_operations WHERE owner_kind='work' AND state='aborted'").pluck().get()).toBe(2);
    f.db.exec('DROP TRIGGER fixture_reject_work');const w=f.newWork();expect(w.requirement.number).toBe(1);
  });
  it('0046 additive/replay: existing config and M14 task history unchanged; actual SQL rejects contradictory receipt state',()=>{
    const f=fixture({prior:true});const before=f.db.prepare('SELECT * FROM bot_teams ORDER BY id').all(),tasks=f.db.prepare('SELECT * FROM tasks ORDER BY id').all();
    expect(runBundledMigrations(f.db)).toEqual(['0046_bot_work_launch','0047_bot_dynamic_plan','0048_bot_work_execution','0049_bot_admission_budget','0050_bot_memory','0051_bot_group_messages','0052_bot_group_conversations','0053_bot_member_queue_order','0054_bot_native_profile_probes','0055_business_host_epochs']);expect(f.db.prepare('SELECT * FROM bot_teams ORDER BY id').all()).toEqual(before);
    expect(f.db.prepare('SELECT * FROM tasks ORDER BY id').all()).toEqual(tasks);expect(runBundledMigrations(f.db)).toEqual([]);
    const w=f.confirm(f.newWork()),p=f.launches.prepareWork(f.launchInput(w));
    expect(()=>f.db.prepare("UPDATE bot_launch_preparations SET state='accepted' WHERE id=?").run(p.prepareId)).toThrow('CHECK');
    const old=f.db.prepare('SELECT * FROM bot_works').all();
    const migration=bundledMigrations().find(m=>m.idx===46);if(!migration)throw Error('missing migration');
    f.db.prepare('DELETE FROM __drizzle_migrations WHERE created_at>=?').run(migration.when);
    expect(runBundledMigrations(f.db)).toEqual(['0046_bot_work_launch','0047_bot_dynamic_plan','0048_bot_work_execution','0049_bot_admission_budget','0050_bot_memory','0051_bot_group_messages','0052_bot_group_conversations','0053_bot_member_queue_order','0054_bot_native_profile_probes','0055_business_host_epochs']);expect(f.db.prepare('SELECT * FROM bot_works').all()).toEqual(old);
  });
});

describe('DEV-06 actual preparation identity (no real model)',()=>{
  async function setup(){
    const f=fixture(),{AgentStore}=await import('../agent/agent-store'),{AgentRunService}=await import('../agent/agent-run-service'),
      {AgentTaskService}=await import('../agent/agent-task-service'),{BotActorService}=await import('./actor-service'),{BotPreparationService}=await import('./preparation-service'),{BotGroupService}=await import('./group-service');
    const store=new AgentStore(f.db),runs=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'fixture',pid:process.pid,startedAt:null}});
    const tasks=new AgentTaskService({store,runs,resolveLaunch:async()=>{throw Error('No actual native model in this fixture');},profileDriver:()=> 'codex-app-server'});
    const actors=new BotActorService(f.works,f.teams,()=>false);
    tasks.attachManagedWork({isManagedTask:id=>actors.isManagedTask(id),isWorkOwnedTask:id=>actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});
    const host={store,tasks,works:f.works,teams:f.teams,actors},plain=new BotPreparationService(host),synthetic=new BotPreparationService(host,{inspect:()=>({ready:true,driverId:'codex-app-server',tier:'ask',proof:{id:'synthetic-only',digest:botCanonicalDigest('synthetic')}})});
    const groups=new BotGroupService(f.works,f.teams,store,plain,()=>f.now.wall),syntheticGroups=new BotGroupService(f.works,f.teams,store,synthetic,()=>f.now.wall);
    return {...f,store,tasks,actors,plain,synthetic,groups,syntheticGroups};
  }
  it('without actual readiness never creates a ghost preparation task, native turn or Run',async()=>{
    const f=await setup(),w=f.confirm(f.newWork()),scope=f.scope(w),before=f.count('agent_tasks');
    expect(f.plain.status(scope).state).toBe('blocked');
    expect(f.plain.start(scope)).toMatchObject({state:'blocked',taskId:null});
    expect(f.count('agent_tasks')).toBe(before);expect(f.count('agent_turns')).toBe(0);expect(f.count('bot_work_runs')).toBe(0);
  });
  it('with explicit synthetic proof records one real M14 pending task in the original scope, duplicate input does not create another',async()=>{
    const f=await setup(),w=f.confirm(f.newWork()),scope=f.scope(w),before=f.count('agent_tasks');
    const a=f.synthetic.start(scope),b=f.synthetic.start(scope);expect(a).toMatchObject({state:'queued'});expect(b.taskId).toBe(a.taskId);
    expect(f.count('agent_tasks')).toBe(before+1);expect(f.count('agent_turns')).toBe(1);
    expect(f.count('capability_runs')).toBe(0);expect(f.count('bot_work_runs')).toBe(0);
    expect(f.actors.hostBindingForTask(a.taskId!)?.binding).toMatchObject({phase:'preparation',work_id:w.id});
    const prompt=JSON.parse(f.store.inputForTurn(f.store.turns(a.taskId!)[0].turn_id)!.input_ref).text;
    expect(prompt).toMatch(/本轮.*wy_work_submit_plan.*结构化候选/);
    expect(prompt).toContain('不得开展正式实现');
    await new Promise(resolve=>setTimeout(resolve,0)); // only flush local scheduler; it has no admission
    expect(f.count('capability_runs')).toBe(0);
  });
  it('keeps the original draft preparation input after confirmation, without replaying it as a new planning turn',async()=>{
    const f=await setup(),draft=f.newWork(),first=f.synthetic.start(f.scope(draft));
    const task=first.taskId!,turn=f.store.turns(task)[0];
    const input=f.store.inputForTurn(turn.turn_id)!.input_ref;
    expect(JSON.parse(input).text).not.toContain('wy_work_submit_plan');
    const confirmed=f.confirm(draft);
    expect(f.synthetic.start(f.scope(confirmed)).taskId).toBe(task);
    expect(f.store.turns(task).map(t=>t.turn_id)).toEqual([turn.turn_id]);
    expect(f.store.inputForTurn(turn.turn_id)!.input_ref).toBe(input);
    expect(f.count('bot_work_runs')).toBe(0);
  });
  it('shows the failed original preparation without reissuing it; a distinct Work reply addresses the same task and original display-equivalent role',async()=>{
    const f=await setup(),w=f.confirm(f.newWork()),scope=f.scope(w),started=f.synthetic.start(scope);
    const task=started.taskId!,original=f.store.turns(task)[0],lead=f.team.members.find(m=>m.id===f.team.leadInstanceId)!;
    expect(f.synthetic.status(scope).originalTurn).toMatchObject({id:original.turn_id,status:'accepted'});
    f.store.endTurn(original.turn_id,'failed','API Error: stream interrupted');
    expect(f.synthetic.status(scope).originalTurn).toEqual({id:original.turn_id,status:'failed',errorCode:'stream-interrupted'});
    expect(f.synthetic.start(scope).taskId).toBe(task);
    expect(f.store.turns(task)).toHaveLength(1);
    const edited=f.teams.updateMember({projectId:w.projectId,teamId:w.teamId,instanceId:lead.id,expectedRevisionId:lead.revision.id,
      config:{...lead.revision.config,name:'display rename only'},review:lead.revision.review});
    expect(edited.revision.id).not.toBe(lead.revision.id);
    const request={projectId:w.projectId,teamId:w.teamId,groupId:f.team.groupId,kind:'reply',workId:w.id,requestId:randomUUID(),text:'请从原确认稿继续，不重复原操作。'};
    const reply=await f.syntheticGroups.send(request);
    expect(reply).toMatchObject({kind:'reply',state:'queued',taskId:task,recipient:{id:lead.id,revisionId:lead.revision.id}});
    expect(reply.turnId).not.toBe(original.turn_id);
    expect(await f.syntheticGroups.send(request)).toEqual(reply);
    expect(f.store.turns(task).map(t=>t.status)).toEqual(['failed','accepted']);
    expect(f.synthetic.status(scope).originalTurn).toMatchObject({id:reply.turnId,status:'accepted'});
    f.store.endTurn(reply.turnId!,'unknown','synthetic provider diagnostic should not be copied into Work status');
    expect(f.synthetic.status(scope).originalTurn).toEqual({id:reply.turnId,status:'unknown',errorCode:'original-executor-error'});
    expect(f.db.prepare('SELECT error_code FROM agent_turns WHERE turn_id=?').pluck().get(reply.turnId)).toBe('synthetic provider diagnostic should not be copied into Work status');
    expect(f.count('bot_work_runs')).toBe(0);
  });
  it('A002/B020: ordinary/ambiguous group messages are original receipts only, never implicitly create Work or native tasks',async()=>{
    const f=await setup(),scope={projectId:f.team.projectId,teamId:f.team.id,groupId:f.team.groupId},requestId=randomUUID();
    const before=f.count('agent_tasks'),input={...scope,requestId,kind:'question',text:'暂时不要修改，先说明情况。'};
    const a=await f.groups.send(input);expect(a).toMatchObject({state:'blocked',workId:null,taskId:null,turnId:null,reply:null,recipient:{id:f.team.leadInstanceId}});
    expect(await f.groups.send(input)).toEqual(a);expect(f.groups.receipt({...scope,requestId})).toEqual(a);
    await expect(f.groups.send({...input,text:'changed original'})).rejects.toThrow('其他意图');
    expect(()=>f.groups.receipt({projectId:'p-b',teamId:f.other.id,groupId:f.team.groupId,requestId})).toThrow('长期群');
    expect(f.groups.receipt({projectId:'p-b',teamId:f.other.id,groupId:f.other.groupId,requestId})).toBeNull();
    expect(f.groups.list(scope).items).toHaveLength(1);expect(f.count('bot_works')).toBe(0);expect(f.count('agent_tasks')).toBe(before);expect(f.count('agent_turns')).toBe(0);
  });
  it('A002/B020/B021: explicit short goal creates one exact draft and attachment atomically, no repeated form/confirmation or fake run',async()=>{
    const f=await setup(),scope={projectId:f.team.projectId,teamId:f.team.id,groupId:f.team.groupId},base={...scope,requestId:randomUUID(),kind:'goal',text:'核对制度文档\n只做摘要',directoryId:'d-a',attachments:[upload]};
    const before=f.count('agent_tasks'),receipt=await f.groups.send(base),second=await f.groups.send({...base,requestId:randomUUID(),text:'独立新目标'});
    expect(receipt).toMatchObject({kind:'goal',text:base.text,state:'blocked',taskId:null,reply:null});
    expect(second.workId).not.toBe(receipt.workId);
    expect(await f.groups.send(base)).toEqual(receipt);
    const works=f.works.listWorks({projectId:scope.projectId,teamId:scope.teamId}),first=works.find(w=>w.id===receipt.workId)!;
    expect(works).toHaveLength(2);expect(first).toMatchObject({state:'draft',run:null,confirmation:null,requirement:{id:receipt.initialRevisionId,title:'核对制度文档',markdown:base.text,acceptanceCriteria:[]}});
    expect(first.requirement.attachments).toHaveLength(1);expect(f.works.readAttachment(f.scope(first),first.requirement.id,first.requirement.attachments[0].content.id).bytes.toString()).toBe('exact user attachment\n');
    expect(()=>f.confirm(first)).toThrow('验收条件');
    expect(f.groups.list({...scope,workId:receipt.workId}).items.map(m=>m.id)).toEqual([receipt.id]);
    const reply=await f.groups.send({...scope,requestId:randomUUID(),kind:'reply',workId:first.id,text:'只补充现行范围，不开工'});
    expect(reply.state).toBe('blocked');expect(f.works.getWork(f.scope(first))).toEqual(first);expect(f.groups.list({...scope,workId:first.id}).items.map(m=>m.id)).toEqual([receipt.id,reply.id]);
    const reopened=f.reopen();expect(reopened.works.listWorks({projectId:scope.projectId,teamId:scope.teamId})).toEqual(works);
    expect(f.count('bot_work_runs')).toBe(0);expect(f.count('agent_tasks')).toBe(before);expect(f.count('agent_turns')).toBe(0);
    f.works.cancelDraft({...f.scope(first),expectedRevisionId:first.requirement.id});expect(f.groups.receipt({...scope,requestId:base.requestId})?.workId).toBe(first.id);
  });
  it('A002/B020: failed group message insert rolls back the same new Work and leaves no orphan accepted content or receipt',async()=>{
    const f=await setup(),scope={projectId:f.team.projectId,teamId:f.team.id,groupId:f.team.groupId},input={...scope,requestId:randomUUID(),kind:'goal',text:'transaction fixture only',directoryId:'d-a',attachments:[upload]};
    const before=f.count('bot_content_objects');
    f.db.exec("CREATE TRIGGER fixture_group_fail BEFORE INSERT ON bot_group_messages BEGIN SELECT RAISE(ABORT,'fixture message insert failure'); END");
    await expect(f.groups.send(input)).rejects.toThrow('fixture message insert failure');
    expect(f.count('bot_works')).toBe(0);expect(f.count('bot_requirement_revisions')).toBe(0);expect(f.count('bot_content_objects')).toBe(before);expect(f.groups.receipt({...scope,requestId:input.requestId})).toBeNull();
    f.db.exec('DROP TRIGGER fixture_group_fail');const restored=await f.groups.send(input);expect(restored.workId).toBeTruthy();expect(f.count('bot_works')).toBe(1);
  });
  it('actual local group receipt reuses the same M14 preparation identity and keeps member task out of ordinary lists (synthetic readiness only)',async()=>{
    const f=await setup(),scope={projectId:f.team.projectId,teamId:f.team.id,groupId:f.team.groupId},request={...scope,requestId:randomUUID(),kind:'goal',text:'sample goal',directoryId:'d-a',attachments:[]};
    const sent=await f.syntheticGroups.send(request);
    expect(sent).toMatchObject({state:'queued',reply:null});
    expect(await f.syntheticGroups.send(request)).toEqual(sent);
    const reply=await f.syntheticGroups.send({...scope,requestId:randomUUID(),kind:'reply',workId:sent.workId,text:'补充原工作消息'});
    expect(reply.state).toBe('queued');expect(reply.taskId).toBe(sent.taskId);expect(reply.turnId).not.toBe(sent.turnId);expect(reply.reply).toBeNull();
    const actual=f.store.inputForTurn(reply.turnId!);expect(JSON.parse(actual!.input_ref).text).toBe(reply.text);expect(actual?.source_kind).toBe('user');
    expect(f.tasks.list().find(t=>t.taskId===sent.taskId)?.managedHidden).toBe(true);expect(f.tasks.list().find(t=>t.taskId==='task-d-a')?.managedHidden).toBeUndefined();
    expect(f.count('agent_turns')).toBe(2);expect(f.count('capability_runs')).toBe(0);expect(f.count('bot_work_runs')).toBe(0);
    await new Promise(resolve=>setTimeout(resolve,0));expect(f.count('capability_runs')).toBe(0);
  });
});
