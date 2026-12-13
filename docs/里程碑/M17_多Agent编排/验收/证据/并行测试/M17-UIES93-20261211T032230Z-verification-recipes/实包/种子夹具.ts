import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore,sha256} from '../agent/agent-store';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotWorkService} from './work-service';
import {BotActorService} from './actor-service';
import {BotPlanService} from './plan-service';
import {SoftwareVerificationManifest} from './software-verification-manifest';
import {botPlanDocumentSchema} from '@shared/bot-plan';
import type {BotConfigInput} from '@shared/bot-config';

it('seeds a confirmed F2 recipe and checked draft plan before real packaged preflight',()=>{
  const root=process.env.WY_APP_ROOT!;
  expect(root).toBe('/private/tmp/willyou-verification-recipes.nzhbNL8d/app');
  const f2='/private/tmp/willyou-a043-a044-recipes.5OOrb6Q9/inputs',mapping='/private/tmp/willyou-f2-approved-bindings.2XBMx04R';
  const json=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
  const userData=join(root,'userData'),cwd=join(root,'project'),db=new Database(join(userData,'smartdd.db'));
  try{
    db.pragma('foreign_keys=ON');runBundledMigrations(db);
    const projectId=randomUUID(),directoryId=randomUUID(),now=Date.now();
    db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(projectId,'A043 F2 配方隔离验收',now,now);
    db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,cwd,now,now);
    db.exec("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('fixture-f2-profile','Offline F2 fixture','codex',1,2)");
    const config=new BotConfigurationService(db,join(userData,'bot-content'));
    const works=new BotWorkService(db,join(userData,'bot-work-content'),{monotonic:()=>1_000_000});
    const teams=new BotTeamService(config,Date.now,undefined,works.clock);
    const roles=json(join(mapping,'evidence','validated-fixture-plan.json')) as {
      document:unknown;roles:Record<string,{id:string;roleKey:string}>;
    };
    const base:BotConfigInput={name:'F2 lead',description:'Isolated preflight fixture',avatar:{kind:'initials',color:'#556677'},workTypeIds:[],roleKeys:['lead'],
      model:{kind:'profile',profileId:'fixture-f2-profile',model:'sample',effort:'high'},skills:[],soul:'读取需求',scope:'批准输入',sop:'按计划执行'};
    const names=[['lead','lead'],...Object.entries(roles.roles).map(([key,v])=>[key,v.roleKey])];
    const slots=names.map(([name,roleKey])=>{
      const template=config.createTemplate({config:{...base,name,roleKeys:[roleKey]}});
      return {slotId:randomUUID(),templateId:template.id,templateRevisionId:template.revision.id};
    });
    let team=teams.createTeam({projectId,name:'F2 隔离团队',source:{kind:'custom',leadSlotId:slots[0].slotId,slots}});
    const member=(name:string)=>{const found=team.members.find(m=>m.revision.config.name===name);if(!found)throw Error('Missing '+name);return found;};
    for(const name of ['dev-1','dev-2']){
      const dev=member(name);teams.updateMember({projectId,teamId:team.id,instanceId:dev.id,expectedRevisionId:dev.revision.id,
        config:dev.revision.config,review:{kind:'required',reviewerInstanceId:member('reviewer').id}});
    }
    team=teams.getTeam({projectId,teamId:team.id});
    const manifest=readFileSync(join(mapping,'input','recipe-manifests','valid-original-f2.json'));
    const attachments=json(join(f2,'qa-private','actual-attachment-uploads.json')).map((a:object)=>({...a,access:'verification-only'}));
    attachments.push({kind:'upload',access:'verification-recipe',name:'F2-verification.json',mime:'application/json',base64:manifest.toString('base64')});
    const origin={kind:'group' as const,groupId:team.groupId};
    const draft=works.createDraft({projectId,teamId:team.id,origin,clientRequestId:'seed-recipe-f2',directoryId,
      requirement:{...json(join(f2,'author-public','requirement.json')),attachments}});
    const scope={projectId,teamId:team.id,origin,workId:draft.id};
    const work=works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
    const store=new AgentStore(db);
    const actors=new BotActorService(works,teams,()=>true);
    const plans=new BotPlanService(works,teams,actors);
    const lead=member('lead');
    const taskId=store.createTask({projectId,dirId:directoryId,cwd,title:'Offline preparation fixture',selection:{driverId:'codex-app-server',
      profileId:'fixture-f2-profile',model:'sample',effort:'high',tier:'ask'}});
    actors.register({projectId,teamId:team.id,workId:work.id,instanceId:lead.id,instanceRevisionId:lead.revision.id,taskId,context:{phase:'preparation'}});
    const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'fixture-f2-profile',continuation_hash:sha256(taskId),state_root:root,cwd_identity:cwd});
    store.confirmNative(bindingId,'offline-fixture-preparation');
    const runId=randomUUID(),generation=store.nextGeneration(bindingId);
    store.insertRun({runId,taskId,projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'offline-fixture',pid:process.pid,startedAt:null},launchPlanHash:sha256(taskId)});
    store.attachRunProcess(runId,taskId,process.pid,null);
    const {turn}=store.acceptTurn({taskId,clientInputId:'seed-preparation',text:'Controlled original plan candidate',sourceKind:'system'});
    store.dispatchTurn(turn.turn_id,runId);store.startTurn(turn.turn_id,'fixture-original-turn');
    const document=botPlanDocumentSchema.parse(roles.document);
    const ownerByOld=new Map(Object.entries(roles.roles).map(([name,o])=>[o.id,member(name).id]));
    for(const e of document.entries){
      for(const node of e.kind==='task'?[e]:e.tickets)node.ownerInstanceId=ownerByOld.get(node.ownerInstanceId)!;
    }
    for(const check of document.checks)if(check.binding.kind==='member-review')check.binding.authorInstanceId=ownerByOld.get(check.binding.authorInstanceId)!;
    document.requirement={revisionId:work.requirement.id,digest:work.requirement.digest};
    for(const e of document.entries)
      for(const node of e.kind==='task'?[e]:e.tickets)
        for(const input of node.inputs)if(input.kind==='requirement'){input.revisionId=work.requirement.id;input.digest=work.requirement.digest;}
    const plan=plans.submitPlan({taskId,runId,turnId:turn.turn_id},{workId:work.id,clientRequestId:'fixture-original-f2-plan',document});
    expect(plan.diagnostics).toEqual([]);expect(plan.state).toBe('validated');
    const input={...scope,clientRequestId:'readonly-seed-proof',requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,
      confirmationId:work.confirmation!.id,plan:{id:plan.id,digest:plan.digest!},selectedRoles:[],previousRejectedReceiptId:null};
    const context={input,work:works.confirmedForLaunch(scope),configuration:teams.configuredTeamSnapshot({projectId,teamId:team.id}),
      directory:{registeredId:directoryId,registered:null,actual:null},rules:null};
    const proof=new SoftwareVerificationManifest(works,()=>{throw Error('Fixture is Python only');}).bind(context,plan.document!);
    expect(proof?.approvals).toHaveLength(6);
    store.endTurn(turn.turn_id,'completed');store.finishRun(runId,taskId,'stopped',null);
    writeFileSync(join(root,'seed.json'),JSON.stringify({...scope,title:work.requirement.title,confirmation:work.confirmation,
      plan:input.plan,recipeSource:proof!.source,expectedApprovals:proof!.approvals.length,attachments:work.requirement.attachments},null,2)+'\n',{mode:0o600});
  }finally{db.close();}
});
