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
import {BotContentStore,botCanonicalDigest} from './content-store';
import {BotArtifactRepository} from './artifact-repository';
import {BotAttemptService} from './attempt-service';
import {BotEvidenceService} from './evidence-service';
import {BotQualityService} from './quality-service';
import {BotAdmissionService} from './admission-service';
import {BotBudgetService} from './budget-service';
import {M14ManagedTurnBudget} from './m14-budget-authority';
import {BotWorkControl} from './work-control';
import {DirectoryQueue} from '../agent/directory-queue';
import {AgentStore} from '../agent/agent-store';
import {botLaunchCheckKeys} from '@shared/bot-work';
import type {BotConfigInput} from '@shared/bot-config';

it('A066 new independent confirmed inert plans, no budget configuration or launch/Run yet; actual UI will test hard/count',async()=>{
 const root=realpathSync(process.env.WY_A066_ROOT!),data=realpathSync(join(root,'userData')),exe=realpathSync(process.env.WY_A066_HELPER!);
 expect(root).toMatch(/^\/private\/tmp\/willyou-bot-development\.[^/]+\/DEV53-A066-offline\.[A-Za-z0-9]+$/);
 expect(data).toBe(process.env.SMARTDD_USER_DATA);
 expect(existsSync(join(data,'smartdd.db'))).toBe(false);
 expect(createHash('sha256').update(readFileSync(exe)).digest('hex')).toBe('5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
 const client=await openManagedDatabase(join(data,'smartdd.db'),{processes:new MacProcessIdentityReader(exe)}),db=client.sqlite;
 const now=Date.now,mono=()=>Math.floor(uptime()*1000),ttlMs=2*60*60*1000,profileId=randomUUID();
 const works=new BotWorkService(db,join(data,'bot-work-content'),{now,monotonic:mono}),bots=new BotConfigurationService(db,join(data,'bot-content'),{now}),teams=new BotTeamService(bots,now,undefined,works.clock),store=new AgentStore(db);
 const active=new Set<string>(),actors=new BotActorService(works,teams,actor=>active.has(actor.runId),now),plans=new BotPlanService(works,teams,actors,now);
 const content=new BotContentStore(db,join(data,'bot-work-content')),artifacts=new BotArtifactRepository(db,content,plans),attempts=new BotAttemptService(works,actors,plans,content,artifacts),
       evidence=new BotEvidenceService(attempts,artifacts),quality=new BotQualityService(attempts,artifacts,evidence,actors,plans),
       budget=new BotBudgetService(works,new M14ManagedTurnBudget(store)),admissions=new BotAdmissionService(store,new DirectoryQueue(store),actors,plans,attempts,quality,budget,'A066-offline-no-resource-authority');
 const actorPreconditions:{label:string;taskId:string;runId:string;turnId:string;bindingId:string;terminal:boolean}[]=[];
 let allowCRunForTerminalFixture:string|null=null;
 const acceptedControlled:{workId:string;runId:string;snapshotId:string}[]=[];
 const count=(sql:string,...args:unknown[])=>Number(db.prepare(sql).pluck().get(...args));
 // Production launch/plan/actor services used only to construct prior prepared data.
 // No live native qualification is installed; these proofs are conspicuously inert
 // controlled fixture input, and are NEVER presented as actual qualification.
 const launch=new BotLaunchService(works,teams,{
  inspect:context=>{const plan=plans.checkForLaunch(context);expect(plan.state).toBe('verified');return {executionFactsDigest:botCanonicalDigest({fixture:'A066 controlled prior history (not live profile)',work:context.work.workId}),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?plan:
    {key,state:'verified',expected:'Controlled prepared-history fixture only (NOT live qualification)',actual:'A066 preparation fixture; no supplier/native/ACL proof',evidence:[{id:'a066-inert-precondition-'+key,digest:botCanonicalDigest(['a066-inert-precondition',key])}]})};},
  accept:(context,runId,snapshotId)=>{if(allowCRunForTerminalFixture!==context.work.workId)throw Error('Only C inert frozen-history precondition may create a run; no execution');plans.sealForRun(context,runId);acceptedControlled.push({workId:context.work.workId,runId,snapshotId});}
 },ttlMs);
 function stopSource(source:typeof actorPreconditions[number]){if(!source.terminal){store.endTurn(source.turnId,'completed');store.finishRun(source.runId,source.taskId,'stopped',null);active.delete(source.runId);source.terminal=true;}}
 const viewTeam=(p:{projectId:string;team:{id:string}})=>teams.getTeam({projectId:p.projectId,teamId:p.team.id});
 try{
  expect(count('SELECT count(*) FROM bot_works')).toBe(0);expect(count('SELECT count(*) FROM app_secrets')).toBe(0);
  db.prepare('INSERT INTO ai_profiles (id,name,runner,created_at,updated_at) VALUES(?,?,?,?,?)').run(profileId,'A066 dormant fixture profile — no provider or qualification','codex',now(),now());
  const cfg:BotConfigInput={name:'A066 合成负责人',description:'仅用于隔离配置历史校验',avatar:{kind:'initials',color:'#557766'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId,model:'a066-nonexistent-offline-fixture-target',effort:'high'},skills:[],soul:'只读合成历史确认信息。禁止执行外部或本地任务。',scope:'无项目访问；仅显示历史。',sop:'无执行；只留原准备和终结回执。'};
  const tLead=bots.createTemplate({config:cfg}),tUsed=bots.createTemplate({config:{...cfg,name:'A066 合成作者',roleKeys:['author']}}),tUnused=bots.createTemplate({config:{...cfg,name:'A066 未引用观察员',roleKeys:['observer']}}),
        templateOld=[tLead,tUsed,tUnused];
  const makeProject=(label:string,name:string)=>{
    const projectId=randomUUID(),directoryId=randomUUID(),projectRoot=join(root,'project-'+label);mkdirSync(projectRoot,{mode:0o700});writeFileSync(join(projectRoot,'README.md'),'# '+label+' isolated inert configuration fixture only. No project tasks.\n',{mode:0o600});
    db.prepare('INSERT INTO projects (id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,name,now(),now());
    db.prepare('INSERT INTO project_dirs (id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,projectRoot,now(),now());
    const slots=templateOld.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id})),team=teams.createTeam({projectId,name:name+' 团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}}),
      leader=team.members.find(m=>m.revision.config.roleKeys.includes('lead'))!,worker=team.members.find(m=>m.revision.config.roleKeys.includes('author'))!,spare=team.members.find(m=>m.revision.config.roleKeys.includes('observer'))!;
    expect(new Set([leader.id,worker.id,spare.id]).size).toBe(3);expect(team.blockingDiagnostics).toEqual([]);
    return {label,name,projectId,directoryId,projectRoot,team,leader,worker,spare};
  };
  const p1=makeProject('P1','A066 P1 私有配置项目'),p2=makeProject('P2','A066 P2 无关私有项目');
  expect(p1.team.id).not.toBe(p2.team.id);expect(p1.spare.id).not.toBe(p2.spare.id);
  function planned(label:string,title:string,p:typeof p1){
   const {projectId,directoryId,projectRoot,team,leader,worker,spare}=p;
   const draft=works.createDraft({projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId,requirement:{title,markdown:'# '+title+'\n仅检查隔离的原历史预检收据，不执行任务。',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'同团队配置冻结和原回执；无实际发行'}],attachments:[]}});
   const scope={workId:draft.id,projectId,teamId:team.id},originScope={...scope,origin:draft.origin},work=works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
   const taskId=store.createTask({projectId,dirId:directoryId,cwd:projectRoot,title:'A066 '+label+' 惰性历史计划来源',selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
   const stateRoot=join(root,'fixture-inert-source',label);mkdirSync(stateRoot,{mode:0o700,recursive:true});
   const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:stateRoot,cwd_identity:projectRoot});
   // This is a controlled local historical actor row used only while seeding plan
   // provenance, NOT a live API call/real native identity. All rows end before App.
   store.confirmNative(bindingId,'a066-controlled-not-native-'+taskId);
   const runId=randomUUID(),generation=store.nextGeneration(bindingId);store.insertRun({runId,taskId,projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'a066-controlled-terminal-only',pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});store.attachRunProcess(runId,taskId,process.pid,null);
   const q=store.acceptTurn({taskId,clientInputId:randomUUID(),text:'A066 controlled plan precondition, no native turn.',sourceKind:'system'}),turnId=q.turn.turn_id;store.dispatchTurn(turnId,runId);store.startTurn(turnId,'a066-controlled-turn-'+label);active.add(runId);
   const source={label,taskId,runId,turnId,bindingId,terminal:false};actorPreconditions.push(source);
   actors.register({...scope,instanceId:leader.id,instanceRevisionId:leader.revision.id,taskId,context:{phase:'preparation'}});
   const planDoc={requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'原配置历史核验'}],entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:worker.id,roleKey:'author',goal:'惰性合成历史配置校验占位；禁止执行',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'a066-inert-fixture-only',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'准确摘要；不执行'}],failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'惰性独立测试前置',baseRevisionId:null,revisionReason:null};
   const plan=plans.submitPlan({taskId,runId,turnId},{workId:work.id,clientRequestId:randomUUID(),document:planDoc});expect(plan.state).toBe('validated');expect(plan.digest).toBeTruthy();
   expect(JSON.stringify(plan.document).includes(spare.id)).toBe(false);
   const request=(previousRejectedReceiptId:string|null)=>({...originScope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest!},previousRejectedReceiptId});
   const prepare=(previousRejectedReceiptId:string|null=null)=>{const original=request(previousRejectedReceiptId),result=launch.prepareWork(original);expect(result.state).toBe('prepared');return {original,result};};
   const settle=(result:ReturnType<BotLaunchService['prepareWork']>)=>({...originScope,clientRequestId:result.clientRequestId,prepareId:result.prepareId,intentDigest:result.intentDigest});
   return {label,title,p,originScope,work,plan,source,prepare,settle,unusedMemberId:spare.id,usedMemberId:worker.id};
  }
  const A=planned('A','A066 A 硬金额预检对照',p1);stopSource(A.source);
  const B=planned('B','A066 B 宿主回合次数对照',p2);stopSource(B.source);
  const cases=[A,B].map(c=>({label:c.label,title:c.title,scope:c.originScope,workId:c.work.id,plan:{id:c.plan.id,digest:c.plan.digest,configDigest:c.plan.configDigest},unusedMemberId:c.unusedMemberId,usedMemberId:c.usedMemberId,history:launch.listLaunchPreparations(c.originScope),budgetBaseline:budget.getForUser(c.originScope)}));
  expect(cases.every(c=>c.history.length===0)).toBe(true);
  expect(cases.every(c=>c.budgetBaseline.policy.policy.maxManagedTurns===null&&c.budgetBaseline.policy.policy.hardMoneyLimit===null&&c.budgetBaseline.policy.policy.estimateLimit===null&&c.budgetBaseline.operations.length===0)).toBe(true);
  const projections=[p1,p2].map(p=>({label:p.label,name:p.name,projectId:p.projectId,teamId:p.team.id,teamName:p.team.name,groupId:p.team.groupId,directoryId:p.directoryId,projectRoot:p.projectRoot,leaderId:p.leader.id,workerId:p.worker.id,spareId:p.spare.id,initialTeam:viewTeam(p)}));
  const counts={workRuns:count('SELECT count(*) FROM bot_work_runs'),nonTerminalWorkRuns:count('SELECT count(*) FROM bot_work_runs WHERE ended_at IS NULL'),pendingNodesInNonterminalRun:count("SELECT count(*) FROM bot_plan_nodes n JOIN bot_work_runs r ON r.id=n.work_run_id WHERE r.ended_at IS NULL AND n.state='pending'"),
    allAgentTasks:count('SELECT count(*) FROM agent_tasks'),allCapabilityRuns:count('SELECT count(*) FROM capability_runs'),activeNative:count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL'),openAgentTurns:count("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','started','unknown')"),attempts:count('SELECT count(*) FROM bot_execution_attempts'),delegations:count('SELECT count(*) FROM agent_delegations'),admissions:count('SELECT count(*) FROM bot_admissions'),budgetOperations:count('SELECT count(*) FROM bot_budget_operations'),queueRows:count('SELECT count(*) FROM agent_directory_queue'),secrets:count('SELECT count(*) FROM app_secrets'),profileCount:count('SELECT count(*) FROM ai_profiles'),prepRows:count('SELECT count(*) FROM bot_launch_preparations'),allWorks:count('SELECT count(*) FROM bot_works'),planNodes:count('SELECT count(*) FROM bot_plan_nodes'),budgetRevisions:count('SELECT count(*) FROM bot_budget_revisions')};
  expect(counts).toEqual({workRuns:0,nonTerminalWorkRuns:0,pendingNodesInNonterminalRun:0,allAgentTasks:2,allCapabilityRuns:2,activeNative:0,openAgentTurns:0,attempts:0,delegations:0,admissions:0,budgetOperations:0,queueRows:0,secrets:0,profileCount:1,prepRows:0,allWorks:2,planNodes:0,budgetRevisions:0});
  expect(acceptedControlled).toEqual([]);expect(actorPreconditions.every(s=>s.terminal)).toBe(true);
  const st=statSync(data,{bigint:true});
  writeFileSync(join(root,'fixture-result.json'),JSON.stringify({schema:1,kind:'Current DEV49 production services; two confirmed inert plans only, no UI/qualification proof; budget policy and preflight will be actual UI',physicalData:data,dataIdentity:{dev:String(st.dev),ino:String(st.ino)},createdAt:now(),projects:projections,cases,countBaseline:counts,profileId,profileBoundary:'new dormant private profile, no provider credential or qualification',actorPreconditions,expected:{hard:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:{currency:'USD',maxMicros:1000000}},count:{maxManagedTurns:1,estimateLimit:null,hardMoneyLimit:null}},noProviderOrNativeExecution:true},null,2)+'\n',{mode:0o600});
 }finally{allowCRunForTerminalFixture=null;for(const source of actorPreconditions)stopSource(source);client.close();}
},60000);
