import {it,expect} from 'vitest';
import {randomUUID,createHash} from 'node:crypto';
import {existsSync,mkdirSync,realpathSync,writeFileSync,readFileSync,statSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import type {BotPlanDocument} from '@shared/bot-plan';
import {uptime} from 'node:os';
import {openDbClient} from '../../db/client';
import {runBundledMigrations} from '../../db/migrations';
import {AiProfileService} from '../ai/ai-profile-service';
import {SecretsStore} from '../../secrets';
import {migrateAgentProfiles} from '../ai/agent-migration';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {OfficialBotMethods} from './official-methods';
import {installOfficialBotDistribution} from './official-seeds';
import {BotWorkService} from './work-service';
import {BotActorService} from './actor-service';
import {BotPlanService} from './plan-service';
import {botCanonicalDigest} from './content-store';
import {AgentStore} from '../agent/agent-store';
import type {BotConfigInput} from '@shared/bot-config';

const rootOf=()=>{const r=realpathSync(process.env.WY_A011_ROOT!);
 expect(r).toMatch(/^\/private\/tmp\/willyou-a011-matrix\.[A-Za-z0-9]+$/);
 expect(r).toBe(process.env.WY_A011_ROOT);
 expect(lstatSync(r).mode&0o077).toBe(0);return r;};
const sha=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');
it('A011 isolated confirmed requirements and dormant plans without any issued preflight',()=>{
  const root=rootOf(),data=join(root,'userData');expect(existsSync(data)).toBe(false);mkdirSync(data,{mode:0o700});
  expect(realpathSync(data)).toBe(data);expect(process.env.SMARTDD_USER_DATA).toBe(data);
  const client=openDbClient(join(data,'smartdd.db')),db=client.sqlite;runBundledMigrations(db);
  const active=new Set<string>(),sources:{taskId:string;runId:string;turnId:string;bindingId:string;label:string;terminal:boolean}[]=[];
  const now=Date.now,mono=()=>Math.floor(uptime()*1000),profileId=randomUUID();
  const works=new BotWorkService(db,join(data,'bot-work-content'),{now,monotonic:mono}),methods=new OfficialBotMethods(db,data),
    bots=new BotConfigurationService(db,join(data,'bot-content'),{now,officialMethodAvailable:id=>methods.status(id)?.available===true}),
    teams=new BotTeamService(bots,now,undefined,works.clock),store=new AgentStore(db),
    actors=new BotActorService(works,teams,actor=>active.has(actor.runId),now),plans=new BotPlanService(works,teams,actors,now,methods);
  const count=(q:string)=>Number(db.prepare(q).pluck().get());
  const stopSource=(s:typeof sources[number])=>{if(!s.terminal){store.endTurn(s.turnId,'completed');store.finishRun(s.runId,s.taskId,'stopped',null);active.delete(s.runId);s.terminal=true;}};
  try{
    expect(count('SELECT count(*) FROM bot_works')).toBe(0);
    const cipher={isAvailable:()=>false,encrypt:()=>{throw Error('Test has no secret write authority');},decrypt:()=>{throw Error('Test has no secret read authority');}};
    const secrets=new SecretsStore(client.db,cipher);
    // Intentionally unlaunchable legacy reference (non-standard benign arg is only historical metadata).
    db.prepare('INSERT INTO ai_profiles (id,name,runner,args,created_at,updated_at) VALUES(?,?,?,?,?,?)').run(profileId,'A011 合成历史 Profile · 不可执行','codex',JSON.stringify(['fixture-dormant-no-execution']),now(),now());
    const legacy=new AiProfileService(client.db,secrets);legacy.setDefault(profileId);
    const migrated=migrateAgentProfiles(client.db);expect(migrated.legacy).toEqual([profileId]);expect(count('SELECT count(*) FROM ai_tools WHERE installed=1')).toBe(0);
    expect(legacy.defaultProfileId()).toBe(profileId);
    const installed=installOfficialBotDistribution(bots,teams,methods);expect(installed.templateIds).toHaveLength(6);
    const cfg:BotConfigInput={name:'A011 历史负责人（隔离）',description:'合成不执行的预检历史',avatar:{kind:'initials',color:'#557766'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId,model:'fixture-unavailable-model',effort:'high'},skills:[],soul:'仅核对本独立项目的合成预检历史。',scope:'没有任何原生发行、真实模型、项目执行、外部服务权限。',sop:'保留原准备与原终结回执；不得执行任务。'};
    const methodId=methods.officialId('grilling'),method=methods.status(methodId);
    expect(method?.available).toBe(true);
    const methodPackage=methods.read(methodId,method!.packageDigest,false);
    const methodFile=join(methodPackage.root,'CHECKS.md');
    const leadTemplate=bots.createTemplate({config:cfg});
    const workerTemplate=bots.createTemplate({config:{...cfg,name:'A011 历史成员（隔离）',roleKeys:['author'],skills:[]}});
    const methodTemplate=bots.createTemplate({config:{...cfg,name:'A011 绑定现行方法的成员',roleKeys:['author'],skills:[{kind:'catalog',capabilityId:methodId}]}});
    const reviewerTemplate=bots.createTemplate({config:{...cfg,name:'A011 必要独立复核员',roleKeys:['reviewer'],skills:[]}});
    const projects:{label:string,name:string,projectId:string,directoryId:string,projectRoot:string,teamId:string,teamName:string,groupId:string,leaderId:string,workerId:string,workerRevisionId:string,workerSop:string,teamExecutionDigest:string,teamConfigRevision:number}[]=[];
    const stage=(label:string,title:string)=>{
      const projectId=randomUUID(),directoryId=randomUUID(),projectRoot=join(root,'project-'+label),name='A011 '+label+' 独立项目';mkdirSync(projectRoot,{mode:0o700});writeFileSync(join(projectRoot,'README.md'),'# Isolated A011 '+label+' non-executing fixture\n',{mode:0o600});
      db.prepare('INSERT INTO projects (id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,name,now(),now());
      db.prepare('INSERT INTO project_dirs (id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,projectRoot,now(),now());
      const slots=[leadTemplate,label==='S'?methodTemplate:workerTemplate,...(label==='B'?[reviewerTemplate]:[])].map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
      const team=teams.createTeam({projectId,name:name+' 团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
      const leader=team.members.find(m=>m.revision.config.roleKeys.includes('lead'))!,worker=team.members.find(m=>m.revision.config.roleKeys.includes('author'))!;
      const reviewer=team.members.find(m=>m.revision.config.roleKeys.includes('reviewer'));
      if(reviewer)teams.updateMember({projectId,teamId:team.id,instanceId:worker.id,expectedRevisionId:worker.revision.id,
        config:worker.revision.config,review:{kind:'required',reviewerInstanceId:reviewer.id}});
      projects.push({label,name,projectId,directoryId,projectRoot,teamId:team.id,teamName:team.name,groupId:team.groupId,leaderId:leader.id,workerId:worker.id,workerRevisionId:worker.revision.id,workerSop:worker.revision.config.sop,teamExecutionDigest:team.executionDigest,teamConfigRevision:team.configRevision});
      const draft=works.createDraft({projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId,requirement:{title,markdown:'# '+title+'\n只观察独立合成预检历史，不执行任务。',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'原准备及原终结收据保持精确关联'}],attachments:[]}});
      const scope={workId:draft.id,projectId,teamId:team.id},originScope={...scope,origin:draft.origin},work=works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
      const taskId=store.createTask({projectId,dirId:directoryId,cwd:projectRoot,title:'A011 '+label+' dormant synthetic plan source',selection:{driverId:'codex-app-server',profileId,tier:'ask'}});
      const stateRoot=join(root,'synthetic-carrier-'+label);mkdirSync(stateRoot,{mode:0o700});
      const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:stateRoot,cwd_identity:projectRoot});
      store.confirmNative(bindingId,'b023-synthetic-never-native-'+taskId);
      const runId=randomUUID(),generation=store.nextGeneration(bindingId);store.insertRun({runId,taskId,projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'b023-synthetic-carrier-only',pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
      store.attachRunProcess(runId,taskId,process.pid,null);
      const q=store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Synthetic dormant precondition only, no native turn',sourceKind:'system'}),turnId=q.turn.turn_id;
      store.dispatchTurn(turnId,runId);store.startTurn(turnId,'b023-synthetic-turn-'+label);
      active.add(runId);const source={label,taskId,runId,turnId,bindingId,terminal:false};sources.push(source);
      actors.register({...scope,instanceId:leader.id,instanceRevisionId:leader.revision.id,taskId,context:{phase:'preparation'}});
      const planDoc:BotPlanDocument={requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'隔离预检阶段'}],entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:worker.id,roleKey:'author',goal:'只读核对独立预检夹具，禁止实际执行',dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'精确原收据'}],failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'仅合法独立预检前置',baseRevisionId:null,revisionReason:null};
      const author=planDoc.entries[0];
      if(author.kind!=='task')throw Error('Owned fixture author is missing');
      if(label==='S')author.methods=[{capabilityId:methodId,packageDigest:method!.packageDigest,reason:'需要冻结的完整方法及其检查清单'}];
      if(label==='P')author.access={mode:'enforced-read-only',policyRef:'a011-canonical-read-only-request',workspace:'shared-directory',paths:[{path:'README.md',operation:'read'}]};
      if(reviewer){
        planDoc.entries.push({...author,id:'review',ownerInstanceId:reviewer.id,roleKey:'reviewer',dependsOn:[{itemId:'one'}],acceptanceCriteriaIds:[],
          inputs:[{kind:'output',source:{node:{itemId:'one'},outputKey:'out'},artifactType:'document',versionPolicy:'current'}],
          outputs:[{key:'report',artifactType:'review-report',template:{kind:'review',version:1},purpose:'review-evidence'}],
          validation:[{key:'role-review',criterionIds:[],expected:'由受准独立复核员给出结构化结果'}]});
        planDoc.checks.push({binding:{kind:'member-review',authorInstanceId:worker.id},target:{node:{itemId:'one'},outputKey:'out'},reviewer:{itemId:'review'},dimensions:['业务']});
      }
      const plan=plans.submitPlan({taskId,runId,turnId},{workId:work.id,clientRequestId:randomUUID(),document:planDoc});expect(plan.diagnostics,JSON.stringify(plan.diagnostics)).toEqual([]);expect(plan.state).toBe('validated');expect(plan.digest).toBeTruthy();
      stopSource(source);
      let reviewerState:null|{id:string;name:string;before:string;after:string}=null;
      if(reviewer){
        const current=teams.getTeam({projectId,teamId:team.id});
        const disabled=teams.setMemberState({projectId,teamId:team.id,instanceId:reviewer.id,expectedTeamRevision:current.configRevision,state:'disabled'}).members.find(m=>m.id===reviewer.id);
        expect(disabled?.state).toBe('disabled');
        reviewerState={id:reviewer.id,name:reviewer.revision.config.name,before:reviewer.state,after:disabled!.state};
      }
      return {label,title,scope:originScope,workId:work.id,plan:{id:plan.id,digest:plan.digest},reviewerState};
    };
    const cases=[
      stage('R','A011 登记目录暂不可用'),
      stage('H','A011 缺实际硬金额证明'),
      stage('S','A011 完整必要方法缺少检查清单'),
      stage('B','A011 计划中必要复核员停用'),
      stage('P','A011 申请原生强制只读'),
    ];
    const counts={workRuns:count('SELECT count(*) FROM bot_work_runs'),allAgentTasks:count('SELECT count(*) FROM agent_tasks'),allCapabilityRuns:count('SELECT count(*) FROM capability_runs'),activeNative:count('SELECT count(*) FROM capability_runs WHERE ended_at IS NULL'),openAgentTurns:count("SELECT count(*) FROM agent_turns WHERE status IN ('dispatching','started')"),attempts:count('SELECT count(*) FROM bot_execution_attempts'),delegations:count('SELECT count(*) FROM agent_delegations'),secrets:count('SELECT count(*) FROM app_secrets'),providers:count('SELECT count(*) FROM ai_providers'),nativeProbes:count('SELECT count(*) FROM bot_native_profile_probes'),admissions:count('SELECT count(*) FROM bot_admissions'),budgetOps:count('SELECT count(*) FROM bot_budget_operations'),prepRows:count('SELECT count(*) FROM bot_launch_preparations'),allWorks:count('SELECT count(*) FROM bot_works'),planNodes:count('SELECT count(*) FROM bot_plan_nodes')};
    expect(counts).toEqual({workRuns:0,allAgentTasks:5,allCapabilityRuns:5,activeNative:0,openAgentTurns:0,attempts:0,delegations:0,secrets:0,providers:0,nativeProbes:0,admissions:0,budgetOps:0,prepRows:0,allWorks:5,planNodes:0});
    expect(sources.every(x=>x.terminal)).toBe(true);expect(db.pragma('foreign_key_check')).toEqual([]);expect(db.pragma('quick_check',{simple:true})).toBe('ok');
    const pathStat=statSync(data,{bigint:true});
    writeFileSync(join(root,'fixture-result.json'),JSON.stringify({
      scope:'Synthetic dormant plans, confirmed requirements and unlaunchable historical model. No preflight or budget setup.',
      physicalData:data,dataIdentity:{dev:String(pathStat.dev),ino:String(pathStat.ino)},profileId,projects,cases,counts,method:{id:methodId,root:methodPackage.root,file:methodFile,digest:sha(readFileSync(methodFile))},
    },null,2)+'\n',{mode:0o600});
  }finally{for(const s of sources)stopSource(s);client.close();}
},60000);
