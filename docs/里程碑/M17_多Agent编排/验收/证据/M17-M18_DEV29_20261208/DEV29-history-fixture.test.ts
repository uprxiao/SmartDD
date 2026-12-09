import {it,expect} from 'vitest';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,realpathSync,writeFileSync,readFileSync,statSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {uptime} from 'node:os';
import {openManagedDatabase} from '../../db/managed-client';
import {MacProcessIdentityReader} from '../applications/process-identity';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotWorkService} from './work-service';
import {BotActorService} from './actor-service';
import {BotPlanService} from './plan-service';
import {BotLaunchService} from './launch-service';
import {botCanonicalDigest} from './content-store';
import {AgentStore} from '../agent/agent-store';
import {botLaunchCheckKeys} from '@shared/bot-work';

it('DEV29 historical prerequisite: actual earlier host persists one accepted Work with controlled no-provider source; never issue native request',async()=>{
 const root=realpathSync(process.env.WY29_SUITE!),data=realpathSync(join(root,'green-data')),helper=realpathSync(process.env.WY29_OLD_HELPER!);
 expect(root.startsWith('/private/tmp/willyou-bot-development.')&&root.endsWith('/DEV29-upgrade-E')).toBe(true);
 expect(data).toBe(process.env.SMARTDD_USER_DATA);
 const input=JSON.parse(readFileSync(join(root,'green-base.json'),'utf8'));
 const evidence=JSON.parse(readFileSync(join(root,'..','DEV29-previous-postbuild.json'),'utf8'));
 expect(createHash('sha256').update(readFileSync(helper)).digest('hex')).toBe(evidence.binaries['Resources/native/willyou-process-identity']);
 expect(existsSync(join(root,'green-history.json'))).toBe(false);
 const client=await openManagedDatabase(join(data,'smartdd.db'),{processes:new MacProcessIdentityReader(helper)}),db=client.sqlite;
 const now=Date.now,mono=()=>Math.floor(uptime()*1000),works=new BotWorkService(db,join(data,'bot-work-content'),{now,monotonic:mono}),bots=new BotConfigurationService(db,join(data,'bot-content'),{now}),teams=new BotTeamService(bots,now,undefined,works.clock),store=new AgentStore(db);
 const active=new Set<string>(),actors=new BotActorService(works,teams,s=>active.has(s.runId),now),plans=new BotPlanService(works,teams,actors,now);
 const profileId=randomUUID();
 let source:{taskId:string;runId:string;turnId:string;bindingId:string}|undefined,mayAccept=false;
 const count=(table:string)=>Number(db.prepare('SELECT count(*) FROM '+table).pluck().get());
 const scopeTeam={projectId:input.owned.p1.projectId,teamId:input.owned.team1.id},p=input.owned.p1;
 const controlled=new BotLaunchService(works,teams,{
   inspect:context=>{const actual=plans.checkForLaunch(context);return {executionFactsDigest:botCanonicalDigest({fixture:'DEV29 old history prerequisite ONLY, no provider',id:context.work.workId}),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?actual:{key,state:'verified',expected:'controlled history-only prerequisite',actual:'synthetic qualification ONLY; never production admission',evidence:[{id:'DEV29-OLD-fixture-'+key,digest:botCanonicalDigest(key)}]})};},
   accept:(context,runId)=>{if(!mayAccept)throw Error('fixture may accept only the one historical precondition');plans.sealForRun(context,runId);},
 },30*60*1000);
 try{
  expect(count('bot_work_runs')).toBe(0);expect(count('capability_runs')).toBe(0);expect(count('ai_profiles')).toBe(0);
  // A dormant local foreign key is required by the old actual actor service;
  // it has no provider, secret, executable or account and is never launched.
  db.prepare('INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES(?,?,?,?,?)').run(profileId,'DEV29 dormant isolated fixture reference, no model use','codex',now(),now());
  const copied=input.owned.copy.revision.config;
  const localBot=bots.createTemplate({config:{...copied,name:'本轮用户自建 Bot 模板',roleKeys:['local-fixture'],model:{kind:'profile',profileId,model:'DEV29-never-run',effort:'high'},skills:[],sop:'本轮自建本地内容不由官方覆盖。'}});
  let team=teams.getTeam(scopeTeam),lead=team.members.find(m=>m.id===input.owned.memberIds.lead)!;
  teams.updateMember({...scopeTeam,instanceId:lead.id,expectedRevisionId:lead.revision.id,config:{...lead.revision.config,model:{kind:'profile',profileId,model:'DEV29-never-run',effort:'high'}},review:lead.revision.review});
  team=teams.getTeam(scopeTeam);lead=team.members.find(m=>m.id===input.owned.memberIds.lead)!;
  const a=team.members.find(m=>m.id===input.owned.memberIds.A)!,b=team.members.find(m=>m.id===input.owned.memberIds.B)!;
  expect(a.revision.review).toEqual({kind:'required',reviewerInstanceId:b.id});expect(a.revision.config.skills.every(s=>s.kind==='recommendation')).toBe(true);
  expect(lead.revision.config.model).toMatchObject({kind:'profile',profileId});
  const draft=works.createDraft({...scopeTeam,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:p.directoryId,requirement:{title:'原已冻结历史工作（隔离准备夹具）',markdown:'旧真实配置保持。仅生成升级前置状态，不执行任何模型。',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'原冻结配置不被自动升级覆写'}],attachments:[]}});
  const scope={...scopeTeam,workId:draft.id,origin:draft.origin};
  const work=works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
  const taskId=store.createTask({projectId:p.projectId,dirId:p.directoryId,cwd:p.projectRoot,title:'DEV29 controlled historical preparation, never run',selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
  const stateRoot=join(root,'private-old-fixture-state');mkdirSync(stateRoot,{mode:0o700});
  const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:stateRoot,cwd_identity:p.projectRoot});
  store.confirmNative(bindingId,'DEV29-not-native-'+taskId);
  const runId=randomUUID(),generation=store.nextGeneration(bindingId);
  store.insertRun({runId,taskId,projectId:p.projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'DEV29-fixture-only',pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
  store.attachRunProcess(runId,taskId,process.pid,null);
  const turn=store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Controlled migration fixture only; no real native input',sourceKind:'system'}),turnId=turn.turn.turn_id;
  store.dispatchTurn(turnId,runId);store.startTurn(turnId,'DEV29-controlled-turn');active.add(runId);source={taskId,runId,turnId,bindingId};
  actors.register({...scopeTeam,workId:work.id,instanceId:lead.id,instanceRevisionId:lead.revision.id,taskId,context:{phase:'preparation'}});
  const requirement={kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest};
  const task={kind:'task',id:'old',stageId:'phase',ownerInstanceId:a.id,roleKey:'architect',goal:'旧本地配置核对，仅历史合同不执行',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[requirement],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'DEV29-only-private-fixture',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'冻结配置不自动更新'}],failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'}};
  const review={kind:'task',id:'review',stageId:'phase',ownerInstanceId:b.id,roleKey:'spec',goal:'原独立复核关系只作为历史合同',dependsOn:[{itemId:'old'}],acceptanceCriteriaIds:[],inputs:[{kind:'output',source:{node:{itemId:'old'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],access:{mode:'write',policyRef:'DEV29-only-private-fixture',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'review',criterionIds:[],expected:'冻结关系保持'}],failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'}};
  const doc={requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'旧历史阶段'}],entries:[task,review],checks:[{binding:{kind:'member-review',authorInstanceId:a.id},target:{node:{itemId:'old'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['技术','业务']}],delivery:[{node:{itemId:'old'},outputKey:'out'}],purpose:'仅生成旧应用升级前置记录，不得执行任何模型',baseRevisionId:null,revisionReason:null};
  const plan=plans.submitPlan({taskId,runId,turnId},{workId:work.id,clientRequestId:randomUUID(),document:doc});
  expect(plan.diagnostics).toEqual([]);expect(plan.state).toBe('validated');expect(plan.digest).toBeTruthy();
  mayAccept=true;const prep=controlled.prepareWork({...scope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest!},previousRejectedReceiptId:null});expect(prep.state).toBe('prepared');
  const receipt=controlled.acceptWork({...scope,clientRequestId:prep.clientRequestId,prepareId:prep.prepareId,intentDigest:prep.intentDigest});mayAccept=false;
  expect(receipt.state).toBe('accepted');expect(receipt.run?.state).toBe('awaiting-continue');
  const snapshot=db.prepare('SELECT * FROM bot_team_execution_snapshots WHERE id=?').get(receipt.run!.snapshotId);
  expect(snapshot).toBeTruthy();
  store.endTurn(turnId,'completed');store.finishRun(runId,taskId,'stopped',null);active.delete(runId);
  expect(Number(db.prepare('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL').pluck().get())).toBe(0);
  expect(count('bot_work_runs')).toBe(1);expect(count('capability_runs')).toBe(1);expect(count('app_secrets')).toBe(0);expect(count('ai_providers')).toBe(0);expect(db.pragma('foreign_key_check')).toEqual([]);
  input.owned.team1=teams.getTeam(scopeTeam);input.owned.localBot=localBot;
  const history={boundary:'Earlier exact host, actual SQLite and bytes; explicit controlled accepted OLD history fixture only. No native process or provider, source row terminal, no execution. User fixture references are inert.',scope,receipt,snapshot,plan:{id:plan.id,digest:plan.digest},source:{...source,terminal:true},profileId,localBotId:localBot.id};
  writeFileSync(join(root,'green-base-with-history.json'),JSON.stringify(input,null,2)+'\n',{mode:0o600});
  writeFileSync(join(root,'green-history.json'),JSON.stringify(history,null,2)+'\n',{mode:0o600});
 }finally{
  mayAccept=false;
  if(source&&active.has(source.runId)){store.endTurn(source.turnId,'completed');store.finishRun(source.runId,source.taskId,'stopped',null);}
  client.close();
 }
},90000);
