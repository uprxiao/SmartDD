import {it,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {mkdirSync,realpathSync,writeFileSync,existsSync} from 'node:fs';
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
import type {BotConfigInput} from '@shared/bot-config';

it('A015 precondition ONLY: actual service produces original expired terminal history to read via packaged UI; no native, account, execution or real authority',async()=>{
 const root=realpathSync(process.env.WY_A015_ROOT!),data=realpathSync(join(root,'userData')),exe=realpathSync(process.env.WY_A015_HELPER!);
 expect(root.startsWith('/private/tmp/willyou-bot-development.')).toBe(true);expect(root.endsWith('/DEV17-E-A015-root')).toBe(true);expect(data).toBe(process.env.SMARTDD_USER_DATA);expect(exe.includes('/DEV17-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity')).toBe(true);
 const client=await openManagedDatabase(join(data,'smartdd.db'),{processes:new MacProcessIdentityReader(exe)}),db=client.sqlite;
 const before=Date.now()-3000;const now={wall:before,mono:Math.round(uptime()*1000)-3000};const time=()=>now.wall;
 const projectId=randomUUID(),directoryId=randomUUID(),profileId=randomUUID(),projectRoot=join(root,'own-project');mkdirSync(projectRoot,{mode:0o700});writeFileSync(join(projectRoot,'README.md'),'# isolated original A015 project fixture only\n');
 let taskId:string|undefined,runId:string|undefined,turnId:string|undefined,store:AgentStore|undefined,finished=false;
 try{
  expect(db.prepare('SELECT count(*) FROM bot_works').pluck().get()).toBe(0);
  db.prepare('INSERT INTO projects (id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'A015 独立到期历史项目',before,before);
  db.prepare('INSERT INTO project_dirs (id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,projectRoot,before,before);
  // Test-only dormant reference with no account/credential. It is NOT an offered/executable Profile or a production authority.
  db.prepare('INSERT INTO ai_profiles (id,name,runner,created_at,updated_at) VALUES(?,?,?,?,?)').run(profileId,'A015 fixture reference (do not execute)','codex',before,before);
  const works=new BotWorkService(db,join(data,'bot-work-content'),{now:time,monotonic:()=>now.mono}),bots=new BotConfigurationService(db,join(data,'bot-content'),{now:time}),teams=new BotTeamService(bots,time,undefined,works.clock);
  const shared:BotConfigInput={name:'A015 准备历史负责人',description:'Synthetic non-executing setup for UI history only',avatar:{kind:'initials',color:'#557766'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId,model:'a015-unavailable-fixture-target',effort:'high'},skills:[],soul:'仅用于检查到期历史的隔离样例。',scope:'不得执行本地或外部任务。',sop:'只读原终态记录。'};
  const lead=bots.createTemplate({config:shared}),author=bots.createTemplate({config:{...shared,name:'A015 历史样例执行成员',roleKeys:['author']}}),slots=[lead,author].map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));const team=teams.createTeam({projectId,name:'A015 原请求历史团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  const leader=team.members.find(m=>m.revision.config.roleKeys.includes('lead'))!,worker=team.members.find(m=>m.revision.config.roleKeys.includes('author'))!;
  const draft=works.createDraft({projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId,requirement:{title:'A015 原到期工作',markdown:'# 原到期历史界面测试\n不执行真实任务。',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'查询准确原到期收据'}],attachments:[]}});
  const scope={workId:draft.id,projectId,teamId:team.id},originScope={...scope,origin:draft.origin},work=works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
  store=new AgentStore(db);let current=true;const actors=new BotActorService(works,teams,()=>current,time),plans=new BotPlanService(works,teams,actors,time);
  // No native process started. Only the current fixture process identity to exercise the service setup;
  // all original preparation actor rows are terminal before the packaged App is opened.
  taskId=store.createTask({projectId,dirId:directoryId,cwd:projectRoot,title:'A015 non-executed fixture plan actor',selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
  const stateRoot=join(root,'fixture-native-state');mkdirSync(stateRoot,{mode:0o700});const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:stateRoot,cwd_identity:projectRoot});store.confirmNative(bindingId,'fixture-not-native-'+taskId);
  runId=randomUUID();const generation=store.nextGeneration(bindingId);store.insertRun({runId,taskId,projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'a015-fixture-only',pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});store.attachRunProcess(runId,taskId,process.pid,null);
  const input=store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Fixture only, no native turn',sourceKind:'system'});turnId=input.turn.turn_id;store.dispatchTurn(turnId,runId);store.startTurn(turnId,'a015-synthetic-precondition-turn');actors.register({...scope,instanceId:leader.id,instanceRevisionId:leader.revision.id,taskId,context:{phase:'preparation'}});
  const source={taskId,runId,turnId};const planDoc={requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'历史夹具阶段'}],entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:worker.id,roleKey:'author',goal:'隔离历史查询样例，禁止执行',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'a015-controlled-fixture-only',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'原到期收据'}],failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'A015 precondition only',baseRevisionId:null,revisionReason:null};
  const plan=plans.submitPlan(source,{workId:work.id,clientRequestId:randomUUID(),document:planDoc});expect(plan.state).toBe('validated');expect(plan.digest).toBeTruthy();
  const launch=new BotLaunchService(works,teams,{inspect:context=>{const check=plans.checkForLaunch(context);return {executionFactsDigest:botCanonicalDigest('A015 fixture only'),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?check:{key,state:'verified',expected:'A015 historical fixture (not actual runtime)',actual:'A015 controlled setup—NO Native qualification',evidence:[{id:'a015-fixture-'+key,digest:botCanonicalDigest(key)}]})};},accept:()=>{throw Error('Fixture must never accept, dispatch or start a Work');}},1000);
  const p=launch.prepareWork({...originScope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest!},previousRejectedReceiptId:null});expect(p.state).toBe('prepared');
  now.wall+=999;now.mono+=999;expect(launch.getLaunchReceipt({...originScope,clientRequestId:p.clientRequestId})?.state).toBe('prepared');now.wall++;now.mono++;
  const expired=launch.getLaunchReceipt({...originScope,clientRequestId:p.clientRequestId})!;expect(expired.state).toBe('rejected');expect(expired.receipt?.reason).toBe('expired');expect(expired.run).toBeNull();expect(expired.settlementChecks).toBeNull();expect(launch.listLaunchPreparations(originScope)).toEqual([expired]);
  store.endTurn(turnId,'completed');store.finishRun(runId,taskId,'stopped',null);current=false;finished=true;
  const counts={workRuns:db.prepare('SELECT count(*) FROM bot_work_runs').pluck().get(),activeNative:db.prepare("SELECT count(*) FROM capability_runs WHERE ended_at IS NULL").pluck().get(),openAgentTurns:db.prepare("SELECT count(*) FROM agent_turns WHERE status IN ('dispatching','started')").pluck().get(),secrets:db.prepare('SELECT count(*) FROM app_secrets').pluck().get()};expect(counts).toEqual({workRuns:0,activeNative:0,openAgentTurns:0,secrets:0});
  writeFileSync(join(root,'fixture-result.json'),JSON.stringify({scope:'controlled A015 U/I precondition for E read-only history; NO external/native/permission execution',projectId,directoryId,teamId:team.id,groupId:team.groupId,workId:work.id,workTitle:work.requirement.title,origin:work.origin,plan:{id:plan.id,digest:plan.digest},original:expired,preDeadline:p,counts,terminatedPrecondition:{taskId,runId,turnId,fixtureProcess:process.pid},physicalData:data},null,2)+'\n',{mode:0o600});
 }finally{if(!finished&&store&&runId&&taskId){if(turnId)store.endTurn(turnId,'canceled','FIXTURE_CLEANUP');store.finishRun(runId,taskId,'stopped','FIXTURE_CLEANUP');}client.close();}
});
