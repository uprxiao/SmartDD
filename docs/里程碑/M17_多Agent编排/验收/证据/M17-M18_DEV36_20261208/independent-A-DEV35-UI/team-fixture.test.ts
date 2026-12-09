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
import {BotMemoryService} from './memory-service';
import {botCanonicalDigest} from './content-store';
import {AgentStore} from '../agent/agent-store';
import {botLaunchCheckKeys} from '@shared/bot-work';
import type {BotConfigInput} from '@shared/bot-config';

const hash=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
const newSOP='DEV24 本轮真实界面编辑：只读核对申请书精确版本，独立成员不继承。';
const newModel='owned-team-fixture-target-v2-not-available';
const typeName='隔离本地文档核对类型';
it('DEV35 B016 default A / actual disabled E preconditions: real managed DB and services, controlled qualification only for original accepted record; all native-source fixture rows terminal, no provider',async()=>{
 const root=realpathSync(process.env.WY_TEAM_A_ROOT!),data=realpathSync(join(root,'userData')),exe=realpathSync(process.env.WY_TEAM_A_HELPER!);
 const phase=process.env.WY_TEAM_A_PHASE;
 expect(root).toBe('/private/tmp/willyou-dev35-cdp-prep-1FXtPv/run-team');
 expect(data).toBe(process.env.SMARTDD_USER_DATA);expect(phase).toBe('base');
 expect(hash(exe)).toBe('5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
 const prior=phase==='after-edit'?JSON.parse(readFileSync(join(root,'fixture-base.json'),'utf8')):null;
 if(prior){const d=statSync(data,{bigint:true}),s=statSync(join(data,'smartdd.db'),{bigint:true});expect({dev:String(d.dev),ino:String(d.ino)}).toEqual(prior.dataIdentity);expect({dev:String(s.dev),ino:String(s.ino)}).toEqual(prior.dbIdentity);}
 const client=await openManagedDatabase(join(data,'smartdd.db'),{processes:new MacProcessIdentityReader(exe)}),db=client.sqlite;
 const now=Date.now,mono=()=>Math.floor(uptime()*1000),profileId:string=prior?.profileId??randomUUID();
 const works=new BotWorkService(db,join(data,'bot-work-content'),{now,monotonic:mono}),bots=new BotConfigurationService(db,join(data,'bot-content'),{now}),teams=new BotTeamService(bots,now,undefined,works.clock),store=new AgentStore(db);
 const memory=new BotMemoryService(db,join(data,'bot-memory-content'));
 const active=new Set<string>(),actors=new BotActorService(works,teams,actor=>active.has(actor.runId),now),plans=new BotPlanService(works,teams,actors,now);
 let mayAccept=false;
 const controlled=new BotLaunchService(works,teams,{
    inspect:context=>{const actualPlan=plans.checkForLaunch(context);return {executionFactsDigest:botCanonicalDigest({fixture:'DEV35 historical controlled precondition ONLY',work:context.work.workId}),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?actualPlan:{key,state:'verified',expected:'Only controlled host precondition, not actual supplier',actual:'DEV35 controlled proof for old historical record ONLY—NO Native qualification',evidence:[{id:'team-fixture-'+key,digest:botCanonicalDigest(key)}]})};},
    accept:(context,runId)=>{if(!mayAccept)throw Error('Only original historical OLD may be accepted under controlled fixture');plans.sealForRun(context,runId);},
 },2*60*60*1000);
 const nativePreconditions:{label:string;taskId:string;runId:string;turnId:string;bindingId:string;terminal:boolean}[]=[];
 function stopSource(source:typeof nativePreconditions[number]){if(!source.terminal){store.endTurn(source.turnId,'completed');store.finishRun(source.runId,source.taskId,'stopped',null);active.delete(source.runId);source.terminal=true;}}
 const count=(s:string)=>Number(db.prepare(s).pluck().get());
 const counts=()=>({workRuns:count('SELECT count(*) FROM bot_work_runs'),allAgentTasks:count('SELECT count(*) FROM agent_tasks'),allCapabilityRuns:count('SELECT count(*) FROM capability_runs'),activeNative:count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL'),openAgentTurns:count("SELECT count(*) FROM agent_turns WHERE status IN ('accepted','dispatching','dispatched','running','started')"),attempts:count('SELECT count(*) FROM bot_execution_attempts'),delegations:count('SELECT count(*) FROM agent_delegations'),secrets:count('SELECT count(*) FROM app_secrets'),prepRows:count('SELECT count(*) FROM bot_launch_preparations'),allWorks:count('SELECT count(*) FROM bot_works'),teams:count('SELECT count(*) FROM bot_teams'),instances:count('SELECT count(*) FROM bot_instances')});
 const q=(sql:string,...a:unknown[])=>db.prepare(sql).all(...a);
 const identity=(p:string)=>{const s=statSync(p,{bigint:true});return {dev:String(s.dev),ino:String(s.ino)};};
 function physicalContent(scope:string,ownerId:string){
  const rows=q('SELECT id,digest,bytes FROM bot_content_objects WHERE owner_kind=? AND owner_id=? ORDER BY id',scope,ownerId) as {id:string;digest:string;bytes:number}[];
  // For the owned memory fixture, use exact registered logical rows and content service output, not a guessed path.
  return rows;
 }
 try{
  let P1:{label:string;projectId:string;directoryId:string;projectRoot:string;name:string},P2:typeof P1;
  let teamId:string;let memberIds:{L:string;A:string;A2:string;B:string};let templates:{L:string;A:string;B:string};let typeId:string;let mem:any;
  if(!prior){
   expect(count('SELECT count(*) FROM bot_works')).toBe(0);
   db.prepare('INSERT INTO ai_profiles (id,name,runner,created_at,updated_at) VALUES(?,?,?,?,?)').run(profileId,'DEV24 dormant fixture reference — never run','codex',now(),now());
   const cfg:BotConfigInput={name:'',description:'Controlled own local team fixture; no execution',avatar:{kind:'initials',color:'#537B71'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId,model:'owned-team-fixture-target-v1-not-available',effort:'high'},skills:[],soul:'仅隔离资料和成员配置，不执行外部操作。',scope:'仅查看本轮普通合成项目原记录。',sop:'模板原工作规范 V1：保留精确本地记录。'};
   const L=bots.createTemplate({config:{...cfg,name:'本轮团队负责人 L',roleKeys:['lead']}}),A=bots.createTemplate({config:{...cfg,name:'本轮同模板作者',roleKeys:['author']}}),B=bots.createTemplate({config:{...cfg,name:'本轮指定独立复核 B',roleKeys:['reviewer']}});
   templates={L:L.id,A:A.id,B:B.id};typeId=bots.createWorkType({name:typeName}).id;
   const makeProject=(label:string,name:string)=>{
    const projectId=randomUUID(),directoryId=randomUUID(),projectRoot=join(root,'project-'+label);mkdirSync(projectRoot,{mode:0o700});writeFileSync(join(projectRoot,'README.md'),'# own local team fixture '+label+' only\n');
    db.prepare('INSERT INTO projects (id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,name,now(),now());
    db.prepare('INSERT INTO project_dirs (id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,projectRoot,now(),now());
    return {label,name,projectId,directoryId,projectRoot};
   };
   P1=makeProject('P1','本轮源 P1 独立项目');P2=makeProject('P2','本轮目标 P2 空团队项目');
   const slots=[L,A,A,B].map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
   const initial=teams.createTeam({projectId:P1.projectId,name:'本轮源独立团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
   teamId=initial.id;const m=(i:number)=>initial.members.find(v=>v.sourceSlotId===slots[i].slotId)!;
   memberIds={L:m(0).id,A:m(1).id,A2:m(2).id,B:m(3).id};
   // Distinct reviewer binding and local SOP are real service-persisted, not produced by the GUI under test.
   teams.updateMember({projectId:P1.projectId,teamId,instanceId:memberIds.A,expectedRevisionId:m(1).revision.id,config:{...m(1).revision.config,sop:'P1 当前本地 SOP：先记旧准确材料，独立复核 B。'},review:{kind:'required',reviewerInstanceId:memberIds.B}});
   const t=teams.getTeam({projectId:P1.projectId,teamId});
   teams.saveRules({projectId:P1.projectId,teamId,expectedTeamRevision:t.configRevision,expectedRuleRevisionId:t.ruleRevision.id,rules:{...t.ruleRevision.rules,roleDefaults:[{roleKey:'author',instanceId:memberIds.A}]}});
   const msA={projectId:P1.projectId,teamId,owner:{kind:'private' as const,instanceId:memberIds.A}};
   const msB={projectId:P1.projectId,teamId,owner:{kind:'private' as const,instanceId:memberIds.B}};
   const msT={projectId:P1.projectId,teamId,owner:{kind:'team' as const}};
   mem=[
    {scope:msA,value:memory.create({...msA,clientRequestId:randomUUID(),memory:{title:'A 私有原记忆不得复制',category:'experience',markdown:'A 本轮自建专属合成说明，不得作为其他项目旧记忆。'}})},
    {scope:msB,value:memory.create({...msB,clientRequestId:randomUUID(),memory:{title:'B 私有原记忆不得复制',category:'experience',markdown:'B 仅本轮自建专属合成说明。'}})},
    {scope:msT,value:memory.create({...msT,clientRequestId:randomUUID(),memory:{title:'P1 团队原记忆不得复制',category:'experience',markdown:'P1 独立自建本地合成团队记忆。'}})},
   ];
   expect(teams.listTeams({projectId:P2.projectId})).toEqual([]);
  }else{
   P1=prior.P1;P2=prior.P2;teamId=prior.teamId;memberIds=prior.memberIds;templates=prior.templates;typeId=prior.typeId;mem=prior.memories;
   const t=teams.getTeam({projectId:P1.projectId,teamId}),m=t.members.find(v=>v.id===memberIds.A)!;const old=prior.team.members.find((v:any)=>v.id===memberIds.A);
   // This phase prepares additional candidate plans through actual service AFTER
   // the real UI changed the member. It never performs the edit itself.
   expect(m.revision.number).toBe(old.revision.number+1);expect(m.revision.id).not.toBe(old.revision.id);expect(m.revision.config.sop).toBe(newSOP);expect(m.revision.config.model.model).toBe(newModel);expect(m.revision.config.workTypeIds).toContain(typeId);
   expect(t.members.find(v=>v.id===memberIds.A2)).toEqual(prior.team.members.find((v:any)=>v.id===memberIds.A2));
   expect(t.members.find(v=>v.id===memberIds.B)?.state).toBe('active');
   expect(t.ruleRevision).toEqual(prior.team.ruleRevision);expect(bots.getTemplate({templateId:templates.A})).toEqual(prior.authorTemplate);
   expect(q('SELECT * FROM bot_team_execution_snapshots WHERE id=?',prior.old.snapshot.id)[0]).toEqual(prior.old.snapshot);
   expect(count('SELECT count(*) FROM bot_work_runs')).toBe(1);
  }
  const scopeTeam={projectId:P1.projectId,teamId},team=teams.getTeam(scopeTeam),m=(k:keyof typeof memberIds)=>team.members.find(v=>v.id===memberIds[k])!;
  expect(m('A').revision.review).toEqual({kind:'required',reviewerInstanceId:memberIds.B});
  expect(m('A2').revision.review).toEqual({kind:'none'});expect(m('A').templateId).toBe(m('A2').templateId);
  expect(team.ruleRevision.rules.roleDefaults).toEqual([{roleKey:'author',instanceId:memberIds.A}]);expect(team.blockingDiagnostics).toEqual([]);
  function planned(label:string,title:string,which:'A'|'A2',explicit:boolean,acceptOld=false){
   const worker=m(which),reviewer=m('B'),leader=m('L');
   const draft=works.createDraft({projectId:P1.projectId,teamId,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId:P1.directoryId,requirement:{title,markdown:'# '+title+'\n仅检查本地配置及原准备诊断，不执行任务。',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'保留本轮独立成员及原配置'}],attachments:[]}});
   const ws={workId:draft.id,projectId:P1.projectId,teamId},originScope={...ws,origin:draft.origin},work=works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
   const taskId=store.createTask({projectId:P1.projectId,dirId:P1.directoryId,cwd:P1.projectRoot,title:'Controlled '+label+' dormant team preparation actor',selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
   const stateRoot=join(root,'fixture-native-state',label);mkdirSync(stateRoot,{recursive:true,mode:0o700});
   const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:stateRoot,cwd_identity:P1.projectRoot});store.confirmNative(bindingId,'team-test-not-native-'+taskId);
   const runId=randomUUID(),generation=store.nextGeneration(bindingId);store.insertRun({runId,taskId,projectId:P1.projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'team-test-terminal-fixture-only',pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});store.attachRunProcess(runId,taskId,process.pid,null);
   const turn=store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Controlled precondition only; no real Native turn',sourceKind:'system'}),turnId=turn.turn.turn_id;store.dispatchTurn(turnId,runId);store.startTurn(turnId,'team-test-turn-'+label);active.add(runId);
   const source={label,taskId,runId,turnId,bindingId,terminal:false};nativePreconditions.push(source);
   actors.register({...ws,instanceId:leader.id,instanceRevisionId:leader.revision.id,taskId,context:{phase:'preparation'}});
   const requirement={kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest};
   const authorTask={kind:'task',id:'one',stageId:'phase',ownerInstanceId:worker.id,roleKey:'author',goal:'独立待核资料小票不执行',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[requirement],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'only-owned-fixture',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'合法成员原配置'}],failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'},...(explicit?{selection:{kind:'explicit',reason:'明确选择同模板独立第二位'}}:{})};
   const checkRequired=which==='A';
   const reviewTask={kind:'task',id:'review',stageId:'phase',ownerInstanceId:reviewer.id,roleKey:'reviewer',goal:'待核独立复核合同',dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],access:{mode:'write',policyRef:'only-owned-fixture',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'review',criterionIds:[],expected:'独立输入原合同'}],failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'}};
   const planDoc={requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'本轮隔离核对阶段'}],entries:checkRequired?[authorTask,reviewTask]:[authorTask],checks:checkRequired?[{binding:{kind:'member-review',authorInstanceId:worker.id},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['技术','业务']}]:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'仅准备隔离合法原数据；禁止实际运行模型',baseRevisionId:null,revisionReason:null};
   const plan=plans.submitPlan({taskId,runId,turnId},{workId:work.id,clientRequestId:randomUUID(),document:planDoc});expect(plan.diagnostics).toEqual([]);expect(plan.state).toBe('validated');expect(plan.digest).toBeTruthy();
   const original={...originScope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,selectedRoles:explicit?[{roleKey:'author',instanceId:worker.id}]:[],plan:{id:plan.id,digest:plan.digest!},previousRejectedReceiptId:null};
   let old:any=null;
   if(acceptOld){
    expect(label==='OLD'&&!prior).toBe(true);mayAccept=true;
    const prep=controlled.prepareWork(original);expect(prep.state).toBe('prepared');
    const value=controlled.acceptWork({...originScope,clientRequestId:prep.clientRequestId,prepareId:prep.prepareId,intentDigest:prep.intentDigest});mayAccept=false;expect(value.state).toBe('accepted');expect(value.run?.state).toBe('awaiting-continue');
    const snapshot=q('SELECT * FROM bot_team_execution_snapshots WHERE id=?',value.run!.snapshotId)[0];
    old={receipt:value,snapshot,work:works.getWork(originScope),plan:plans.getCurrentPlan(ws)};
   }else{
    // Check initial genuine graph and exact candidate without creating any
    // prep/Run. Actual launch UI actions must be performed by packaged App.
    const current=plans.getCurrentPlan(ws);expect(current.candidate?.id).toBe(plan.id);expect(controlled.listLaunchPreparations(originScope)).toEqual([]);
   }
   stopSource(source);
   return {label,title,workId:work.id,scope:originScope,plan:{id:plan.id,digest:plan.digest,document:plan.document},ownerId:worker.id,ownerRevisionId:worker.revision.id,selectedRoles:original.selectedRoles,old};
  }
  const cases:any[]=[];
  if(!prior)cases.push(planned('OLD','历史已冻结工作 · 原 A→B', 'A',false,true));
  const suffix=prior?'1':'0';
  cases.push(planned('D'+suffix,'默认候选 A · 本轮'+suffix,'A',false),planned('E'+suffix,'显式候选 A2 · 本轮'+suffix,'A2',true),planned('R'+suffix,'必要具体 B 未来预检 · 本轮'+suffix,'A',false));
  const observed=counts();expect(observed.workRuns).toBe(1);expect(observed.activeNative).toBe(0);expect(observed.openAgentTurns).toBe(0);expect(observed.attempts).toBe(0);expect(observed.delegations).toBe(0);expect(observed.secrets).toBe(0);expect(observed.prepRows).toBe(1);
  expect(nativePreconditions.every(s=>s.terminal)).toBe(true);expect(db.pragma('foreign_key_check')).toEqual([]);
  for(const item of mem)expect(memory.list(item.scope)).toContainEqual(item.value);
  const old=prior?.old??cases[0].old;const paths=mem.map((item:any)=>({scope:item.scope,value:item.value,objects:physicalContent(item.scope.owner.kind==='private'?'memory-private':'memory-team',item.scope.owner.kind==='private'?item.scope.owner.instanceId:teamId)}));
  const out={schema:1,privateOnly:true,noRealNative:true,noProvider:true,allNativeRowsTerminal:nativePreconditions.every(s=>s.terminal),userData:data,home:realpathSync(join(root,'home')),phase,scope:'Real local Bot service/SQLite and immutable original host receipt; only OLD uses controlled synthetic qualification, no actual Native provider or user credential. Every synthetic source row terminal. Future candidate graphs expressly controlled fixture.',physicalData:data,dataIdentity:identity(data),dbIdentity:identity(join(data,'smartdd.db')),P1,P2,teamId,team,memberIds,templates,authorTemplate:bots.getTemplate({templateId:templates.A}),typeId,newSOP,newModel,typeName,profileId,old,cases,nativePreconditions,counts:observed,memories:mem,memoryObjects:paths};
  const path=join(root,'fixture.json');expect(existsSync(path)).toBe(false);writeFileSync(path,JSON.stringify(out,null,2)+'\n',{mode:0o600});
 }finally{mayAccept=false;for(const source of nativePreconditions)stopSource(source);client.close();}
},90000);
