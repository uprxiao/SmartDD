import {it,expect} from 'vitest';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,realpathSync,writeFileSync,readFileSync,statSync} from 'node:fs';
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

it('DEV51 A016 isolated original receipt and lost response UI precondition: actual service prepares exact persisted original histories, controlled qualification; no real native process or credential',async()=>{
 const root=realpathSync(process.env.WY_HISTORY_A_ROOT!),data=realpathSync(join(root,'userData')),exe=realpathSync(process.env.WY_HISTORY_A_HELPER!);
 expect(root.startsWith('/private/tmp/willyou-bot-development.')).toBe(true);expect(root.endsWith('/DEV51-A016-offline')).toBe(true);expect(data).toBe(process.env.SMARTDD_USER_DATA);
 expect(createHash('sha256').update(readFileSync(exe)).digest('hex')).toBe('5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
 const client=await openManagedDatabase(join(data,'smartdd.db'),{processes:new MacProcessIdentityReader(exe)}),db=client.sqlite;
 const now=Date.now,mono=()=>Math.floor(uptime()*1000),ttlMs=2*60*60*1000,profileId=randomUUID();
 const works=new BotWorkService(db,join(data,'bot-work-content'),{now,monotonic:mono}),bots=new BotConfigurationService(db,join(data,'bot-content'),{now}),teams=new BotTeamService(bots,now,undefined,works.clock),store=new AgentStore(db);
 const active=new Set<string>(),actors=new BotActorService(works,teams,actor=>active.has(actor.runId),now),plans=new BotPlanService(works,teams,actors,now);
 const nativePreconditions:{label:string;taskId:string;runId:string;turnId:string;bindingId:string;terminal:boolean}[]=[];
 let mayAccept=false;const acceptedControlled:{workId:string;runId:string;snapshotId:string}[]=[];
 const launch=(blocked=false)=>new BotLaunchService(works,teams,{
  inspect:context=>{const actualPlan=plans.checkForLaunch(context);return {executionFactsDigest:botCanonicalDigest({fixture:'DEV51 original receipt UI only',work:context.work.workId,blocked}),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?actualPlan:
    blocked&&key==='enforced-access'?{key,state:'blocked',expected:'原实际ACL需要真实原生资格',actual:'Controlled fixture rejection; no real runtime/ACL proof',evidence:[]}:
    {key,state:'verified',expected:'Only controlled precondition, not an actual supplier',actual:'DEV45 controlled setup—NO real native qualification',evidence:[{id:'history-fixture-'+key,digest:botCanonicalDigest(key)}]})};},
  accept:(context,runId,snapshotId)=>{if(!mayAccept)throw Error('Only B historical precondition may create its frozen ledger');plans.sealForRun(context,runId);acceptedControlled.push({workId:context.work.workId,runId,snapshotId});},
 },ttlMs);
 const valid=launch(),hard=launch(true);
 function stopSource(source:typeof nativePreconditions[number]){if(!source.terminal){store.endTurn(source.turnId,'completed');store.finishRun(source.runId,source.taskId,'stopped',null);active.delete(source.runId);source.terminal=true;}}
 try{
  expect(db.prepare('SELECT count(*) FROM bot_works').pluck().get()).toBe(0);
  db.prepare('INSERT INTO ai_profiles (id,name,runner,created_at,updated_at) VALUES(?,?,?,?,?)').run(profileId,'DEV45 dormant fixture reference — do not execute','codex',now(),now());
  const cfg:BotConfigInput={name:'历史预检负责人（隔离）',description:'Controlled non-executing history fixture',avatar:{kind:'initials',color:'#557766'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId,model:'history-unavailable-fixture-target',effort:'high'},skills:[],soul:'仅检查隔离的历史预检和原收据。',scope:'不得执行外部或本地任务。',sop:'仅展示原准备/终结回执。'};
  const leadTemplate=bots.createTemplate({config:cfg}),authorTemplate=bots.createTemplate({config:{...cfg,name:'历史预检成员（隔离）',roleKeys:['author']}});
  const makeProject=(label:string,name:string)=>{
    const projectId=randomUUID(),directoryId=randomUUID(),projectRoot=join(root,'project-'+label);mkdirSync(projectRoot,{mode:0o700});writeFileSync(join(projectRoot,'README.md'),'# owned local history fixture '+label+' only\n');
    db.prepare('INSERT INTO projects (id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,name,now(),now());
    db.prepare('INSERT INTO project_dirs (id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,projectRoot,now(),now());
    const slots=[leadTemplate,authorTemplate].map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
    const team=teams.createTeam({projectId,name:name+' 团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
    const leader=team.members.find(m=>m.revision.config.roleKeys.includes('lead'))!,worker=team.members.find(m=>m.revision.config.roleKeys.includes('author'))!;
    return {label,name,projectId,directoryId,projectRoot,team,leader,worker};
  };
  const p1=makeProject('P1','历史预检 P1 独立项目'),p2=makeProject('P2','历史预检 P2 独立项目');
  function planned(label:string,title:string,p:typeof p1){
   const {projectId,directoryId,projectRoot,team,leader,worker}=p;
   const draft=works.createDraft({projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId,requirement:{title,markdown:'# '+title+'\n仅检查实际历史收据，不执行任务。',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'原准备、原终结收据和精确作用域'}],attachments:[]}});
   const scope={workId:draft.id,projectId,teamId:team.id},originScope={...scope,origin:draft.origin},work=works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
   const taskId=store.createTask({projectId,dirId:directoryId,cwd:projectRoot,title:'History '+label+' dormant fixture plan actor',selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
   const stateRoot=join(root,'fixture-native-state',label);mkdirSync(stateRoot,{mode:0o700});
   const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:stateRoot,cwd_identity:projectRoot});
   store.confirmNative(bindingId,'history-fixture-not-native-'+taskId);
   const runId=randomUUID(),generation=store.nextGeneration(bindingId);store.insertRun({runId,taskId,projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'history-fixture-terminal-only',pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});store.attachRunProcess(runId,taskId,process.pid,null);
   const q=store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Controlled fixture only, no native turn',sourceKind:'system'}),turnId=q.turn.turn_id;store.dispatchTurn(turnId,runId);store.startTurn(turnId,'history-fixture-turn-'+label);active.add(runId);
   const source={label,taskId,runId,turnId,bindingId,terminal:false};nativePreconditions.push(source);
   actors.register({...scope,instanceId:leader.id,instanceRevisionId:leader.revision.id,taskId,context:{phase:'preparation'}});
   const planDoc={requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'隔离历史查询阶段'}],entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:worker.id,roleKey:'author',goal:'只读历史预检夹具，禁止执行',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'history-controlled-fixture-only',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'精确原收据'}],failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'可核独立历史预检前置',baseRevisionId:null,revisionReason:null};
   const plan=plans.submitPlan({taskId,runId,turnId},{workId:work.id,clientRequestId:randomUUID(),document:planDoc});expect(plan.state).toBe('validated');expect(plan.digest).toBeTruthy();
   const request=(previousRejectedReceiptId:string|null)=>({...originScope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest!},previousRejectedReceiptId});
   const prepare=(previousRejectedReceiptId:string|null=null,service=valid)=>{const original=request(previousRejectedReceiptId),result=service.prepareWork(original);return {original,result};};
   const settle=(result:ReturnType<BotLaunchService['prepareWork']>)=>({...originScope,clientRequestId:result.clientRequestId,prepareId:result.prepareId,intentDigest:result.intentDigest});
   const withdraw=(prepared:ReturnType<typeof prepare>)=>{const result=valid.withdrawPreparation(settle(prepared.result));expect(result.state).toBe('rejected');expect(result.receipt?.reason).toBe('withdrawn');expect(result.prepareId).toBe(prepared.result.prepareId);return {original:prepared.original,result};};
   return {label,title,p,originScope,work,plan,source,prepare,request,withdraw,settle};
  }
  // A: original current prepared, will be withdrawn by a real App control.
  const A=planned('A','A 当前准备待撤回',p1),a=A.prepare();expect(a.result.state).toBe('prepared');stopSource(A.source);
  // B: a prior rejection AND the one actual original accepted ledger for E
  // display. No post-accept listener, resource claim, dispatch or provider.
  const B=planned('B','B 原已受理历史',p1),bOld=B.withdraw(B.prepare()),bPrep=B.prepare(bOld.result.receipt!.id);expect(bPrep.result.state).toBe('prepared');
  mayAccept=true;const bAccepted=valid.acceptWork(B.settle(bPrep.result));mayAccept=false;expect(bAccepted.state).toBe('accepted');expect(bAccepted.run?.state).toBe('awaiting-continue');
  const bWithdraw=valid.withdrawPreparation(B.settle(bPrep.result));expect(bWithdraw).toEqual(bAccepted);stopSource(B.source);
  // C: two actual distinct rejected originals, latest only may authorize a new
  // request. A separate hard block is fixture authority, not a live provider.
  const C=planned('C','C 两份原拒绝历史',p1),cOld=C.withdraw(C.prepare()),cLatest=C.prepare(cOld.result.receipt!.id,hard);expect(cLatest.result.state).toBe('rejected');expect(cLatest.result.receipt?.reason).toBe('preflight-blocked');expect(cLatest.result.settlementChecks?.some(x=>x.state==='blocked')).toBe(true);stopSource(C.source);
  // D: older rejection plus a true currently unterminal prepared original. A
  // new key while unresolved is denied; no client response loss is invented.
  const D=planned('D','D 原未终结待核',p1),dOld=D.withdraw(D.prepare()),dCurrent=D.prepare(dOld.result.receipt!.id);expect(dCurrent.result.state).toBe('prepared');
  const attemptedNew=D.request(dOld.result.receipt!.id);expect(()=>valid.prepareWork(attemptedNew)).toThrow('原准备的终结拒绝收据');expect(valid.getLaunchReceipt({...D.originScope,clientRequestId:attemptedNew.clientRequestId})).toBeNull();
  expect(valid.getLaunchReceipt({...D.originScope,clientRequestId:dCurrent.result.clientRequestId})).toEqual(dCurrent.result);stopSource(D.source);
  // E: an independent real second project/team/group/confirmed work, no
  // shared credentials or old request keys; positive read-only client scope.
  const E=planned('E','E P2 独立工作无旧历史',p2);stopSource(E.source);
  expect(valid.listLaunchPreparations(E.originScope)).toEqual([]);
  expect(valid.getLaunchReceipt({...E.originScope,clientRequestId:a.result.clientRequestId})).toBeNull();
  expect(()=>valid.getLaunchReceipt({...A.originScope,projectId:p2.projectId,teamId:p2.team.id,origin:{kind:'group',groupId:p2.team.groupId},clientRequestId:a.result.clientRequestId})).toThrow();
  const cases=[{label:'A',w:A,records:[a]},{label:'B',w:B,records:[bOld,{original:bPrep.original,result:bAccepted}]},{label:'C',w:C,records:[cOld,cLatest]},{label:'D',w:D,records:[dOld,dCurrent]},{label:'E',w:E,records:[]}].map(({label,w,records})=>({label,title:w.title,scope:w.originScope,workId:w.work.id,plan:{id:w.plan.id,digest:w.plan.digest},records,history:valid.listLaunchPreparations(w.originScope)}));
  for(const c of cases)expect(c.history.map(h=>h.clientRequestId)).toEqual([...c.records].reverse().map(r=>r.result.clientRequestId));
  const count=(sql:string)=>Number(db.prepare(sql).pluck().get());
  const counts={workRuns:count('SELECT count(*) FROM bot_work_runs'),allAgentTasks:count('SELECT count(*) FROM agent_tasks'),allCapabilityRuns:count('SELECT count(*) FROM capability_runs'),activeNative:count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL'),openAgentTurns:count("SELECT count(*) FROM agent_turns WHERE status IN ('dispatching','started')"),attempts:count('SELECT count(*) FROM bot_execution_attempts'),delegations:count('SELECT count(*) FROM agent_delegations'),secrets:count('SELECT count(*) FROM app_secrets'),prepRows:count('SELECT count(*) FROM bot_launch_preparations'),allWorks:count('SELECT count(*) FROM bot_works'),planNodes:count('SELECT count(*) FROM bot_plan_nodes')};
  expect(counts).toEqual({workRuns:1,allAgentTasks:5,allCapabilityRuns:5,activeNative:0,openAgentTurns:0,attempts:0,delegations:0,secrets:0,prepRows:7,allWorks:5,planNodes:1});
  expect(acceptedControlled).toHaveLength(1);expect(acceptedControlled[0].workId).toBe(B.work.id);expect(nativePreconditions.every(s=>s.terminal)).toBe(true);
  const projects=[p1,p2].map(p=>({label:p.label,name:p.name,projectId:p.projectId,teamId:p.team.id,teamName:p.team.name,groupId:p.team.groupId,directoryId:p.directoryId,projectRoot:p.projectRoot,leaderId:p.leader.id,workerId:p.worker.id}));
  const pathStat=statSync(data,{bigint:true});
  writeFileSync(join(root,'fixture-result.json'),JSON.stringify({schema:1,scope:'UI E preconditions through actual production service; synthetic qualification only to seed history, NO Native supplier/execution/ACL or account',physicalData:data,dataIdentity:{dev:String(pathStat.dev),ino:String(pathStat.ino)},createdAt:now(),ttlMs,ttlNote:'test-only longer precondition window, not production 15m or A015 timing claim',projects,cases,counts,profileId,acceptedControlled,bWithdrawSameReceipt:bWithdraw,untouchedUnterminal:{original:dCurrent.result,attemptedDifferentClientKey:attemptedNew.clientRequestId,actualDeniedNoNewRow:true},nativePreconditions},null,2)+'\n',{mode:0o600});
 }finally{mayAccept=false;for(const source of nativePreconditions)stopSource(source);client.close();}
},60000);
