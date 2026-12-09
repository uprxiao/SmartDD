// Private copy of frozen plan-service.test.ts helper, only multi-stage fixture/output exports. No process or real native invocation.

if (!process.env.WY_FORMAL_B_ROOT?.endsWith('/DEV10-B-replay')) throw Error('private fixture only');
import { randomUUID } from 'node:crypto';
import { chmodSync,mkdirSync,mkdtempSync,rmSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import Database from 'better-sqlite3';
import { afterEach,describe,expect,it } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from '../agent/agent-store';
import { BotConfigurationService } from './configuration-service';
import { BotTeamService } from './team-service';
import { BotWorkService } from './work-service';
import { BotActorService } from './actor-service';
import { BotPlanService } from './plan-service';
import { OfficialBotMethods } from './official-methods';
import {installOfficialBotSeeds} from './official-seeds';
import { BotLaunchService } from './launch-service';
import { BotContentStore,botCanonicalDigest } from './content-store';
import { BotArtifactRepository } from './artifact-repository';
import { BotArtifactService } from './artifact-service';
import { BotAttemptService } from './attempt-service';
import { BotEvidenceService } from './evidence-service';
import { BotQualityService } from './quality-service';
import { BotResultService } from './result-service';
import { BotBudgetService } from './budget-service';
import { BotAdmissionService,type AdmissionResourceAuthority } from './admission-service';
import { M14BotResourceAuthority } from './m14-resource-authority';
import { BotWorkControl } from './work-control';
import { DirectoryQueue,directoryIdentity } from '../agent/directory-queue';
import type { BotBudgetUsageProof,BotAdmissionProof } from '@shared/bot-admission';
import { markdownTemplate } from './work-markdown';
import { verifyChangeKind,ordinaryBugReviewApplicability,consecutiveReviewFailures } from './quality-engine';
import { botArtifactRefSchema,botEvidenceProofSchema,type BotArtifactRef,type BotEvidenceProof,type BotActualResultProof } from '@shared/bot-execution';
import type { BotPlanActor } from '@shared/bot-plan';
import { botLaunchCheckKeys } from '@shared/bot-work';
import type { BotConfigInput } from '@shared/bot-config';
import { botPlanDocumentSchema } from '@shared/bot-plan';
import type { z } from 'zod';

const dbs:Database.Database[]=[],roots:string[]=[];
afterEach(()=>{for(const db of dbs.splice(0))if(db.open)db.close();for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
const timestamp=1796652000000;
type PlanInput=z.input<typeof botPlanDocumentSchema>;
type TaskInput=z.input<typeof import('@shared/bot-plan').botPlanTaskSchema>;
type Member=ReturnType<BotTeamService['getTeam']>['members'][number];
const md={kind:'generic' as const,version:1 as const};
const output=(key='out',artifactType='document',template:TaskInput['outputs'][number]['template']=md,purpose:TaskInput['outputs'][number]['purpose']='deliverable')=>({key,artifactType,template,purpose});
export function officialPlanFixture({unconfirmed=false,bug=false,selectedRoles,alternateReview=false}:{unconfirmed?:boolean;bug?:boolean;selectedRoles?:string[];alternateReview?:boolean}={}){
  const root=mkdtempSync(join(tmpdir(),'wy-plan-'));roots.push(root);
  const dir=join(root,'project');mkdirSync(dir);const db=new Database(join(root,'state.sqlite'));dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','A',1,2),('other','B',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','Synthetic fixture','codex',1,2),('wrong-profile','Other synthetic','codex',1,2);");
  db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('dir','project',dir,1,2);
  const methodStore=new OfficialBotMethods(db,root);methodStore.install();
  const time=()=>timestamp,works=new BotWorkService(db,join(root,'work-content'),{now:time,monotonic:()=>1000000});
  const bots=new BotConfigurationService(db,join(root,'config-content'),{now:time,officialMethodAvailable:id=>methodStore?.status(id)?.available===true});
  const teams=new BotTeamService(bots,time,undefined,works.clock);
  const seed=installOfficialBotSeeds(bots,teams,key=>methodStore.officialId(key)),teamTemplate=teams.getTeamTemplate({templateId:seed.teamTemplateId}),cfg=teamTemplate.revision.config;
  function make(projectId:string){
    const chosen=cfg.slots.filter(s=>!selectedRoles||selectedRoles.includes(bots.getTemplateRevision({templateId:s.templateId,revisionId:s.templateRevisionId}).revision.config.roleKeys[0]));
    let t=teams.createTeam({projectId,name:'Official isolated '+projectId,source:{kind:'template',templateId:teamTemplate.id,revisionId:teamTemplate.revision.id,selectedSlotIds:chosen.map(s=>s.slotId),leadSlotId:cfg.leadSlotId}});
    // Explicit synthetic profile bindings for DB actor identity only; no actual model or grant.
    for(const m of t.members){
      const rec=m.revision.config.model;if(rec.kind!=='recommendation')throw Error('official missing target');
      const profileId='fixture-'+m.id;db.prepare('INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES(?,?,?,?,?)').run(profileId,'synthetic '+rec.driver,rec.driver,1,2);
      teams.updateMember({projectId,teamId:t.id,instanceId:m.id,expectedRevisionId:m.revision.id,config:{...m.revision.config,model:{kind:'profile',profileId,model:rec.model,effort:rec.effort}},review:m.revision.review});
      t=teams.getTeam({projectId,teamId:t.id});
    }
    if(alternateReview){
      const reviewer=t.members.find(m=>m.revision.config.roleKeys.includes('spec'))!;
      t=teams.saveRules({projectId,teamId:t.id,expectedTeamRevision:t.configRevision,expectedRuleRevisionId:t.ruleRevision.id,rules:{...t.ruleRevision.rules,ordinaryBugReview:{kind:'required',reviewerInstanceId:reviewer.id}}});
    }
    return t;
  }
  const team=make('project'),other=make('other');
  const member=(role:string)=>team.members.find(m=>m.revision.config.roleKeys.includes(role))!;
  const leader=member('lead'),author=member('developer'),reviewer=member('spec'),tester=member('tester'),primary=member('architect'),product=member('product');
  const draft=works.createDraft({projectId:'project',teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:'new actual goal',directoryId:'dir',
    requirement:{title:'Structured acceptance',markdown:'# Goal\nA: fixed behavior.\nAcceptance: clear evidence.',workTypeId:bug?bots.listWorkTypes().find(t=>t.name==='普通 Bug 修复')!.id:null,
      acceptanceCriteria:[{id:'AC1',description:'准确目标'},{id:'AC2',description:'可检查的结果'}],attachments:[]}});
  const scope={workId:draft.id,projectId:draft.projectId,teamId:draft.teamId};
  const originScope={...scope,origin:draft.origin};
  const work=unconfirmed?draft:works.confirmRequirement({...originScope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
  const store=new AgentStore(db);
  const current={active:true};
  // Actual M14 SQLite interfaces and explicit synthetic current-native proof;
  // no CLI/model is launched and no real ACL is claimed by this fixture.
  const actors=new BotActorService(works,teams,()=>current.active,time),plans=new BotPlanService(works,teams,actors,time,methodStore);
  function live(member:Member,profileId=(member.revision.config.model as any).profileId,parentTaskId?:string){
    const model=member.revision.config.model;if(model.kind!=='profile')throw Error('missing synthetic model fixture');
    const recommendation=bots.getTemplate({templateId:member.templateId}).revision.config.model;
    const driverId=recommendation.kind==='recommendation'&&recommendation.driver==='claude'?'claude-sdk':recommendation.kind==='recommendation'&&recommendation.driver==='antigravity'?'antigravity-acp':'codex-app-server';
    const taskId=store.createTask({projectId:'project',dirId:'dir',cwd:dir,title:'Synthetic M14 actor '+member.id,...(parentTaskId?{parentTaskId}:{}),selection:{driverId,profileId,tier:'ask',model:model.model,effort:model.effort??undefined}});
    const bindingId=store.createBinding({task_id:taskId,driver_id:driverId,profile_id:profileId,continuation_hash:botCanonicalDigest(taskId),state_root:join(root,'fixture-state'),cwd_identity:dir});
    store.confirmNative(bindingId,'fixture-session-'+taskId);
    const runId=randomUUID(),generation=store.nextGeneration(bindingId);
    store.insertRun({runId,taskId,projectId:'project',driverId,bindingId,generation,owner:{instanceId:'fixture-only',pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
    store.attachRunProcess(runId,taskId,1234,null); // synthetic fixture row, no OS process control
    const accepted=store.acceptTurn({taskId,clientInputId:'plan-input',text:'Create a governed work plan',sourceKind:'system'});
    store.dispatchTurn(accepted.turn.turn_id,runId);store.startTurn(accepted.turn.turn_id,'fixture-native-turn');
    return {taskId,runId,turnId:accepted.turn.turn_id,bindingId};
  }
  const actor=live(leader);
  const binding=actors.register({...scope,instanceId:leader.id,instanceRevisionId:leader.revision.id,taskId:actor.taskId,context:{phase:'preparation'}});
  const source={taskId:actor.taskId,runId:actor.runId,turnId:actor.turnId};
  const requirementInput={kind:'requirement' as const,revisionId:work.requirement.id,digest:work.requirement.digest};
  const task=(id:string,member:Member=author,override:Partial<TaskInput>={}):TaskInput=>({
    kind:'task',id,stageId:'phase',ownerInstanceId:member.id,roleKey:member.revision.config.roleKeys[0],goal:'Deliver actual governed result',
    dependsOn:[],acceptanceCriteriaIds:['AC1','AC2'],inputs:[requirementInput],outputs:[output()],
    access:{mode:'write',policyRef:'fixture-only-policy-reference',workspace:'private-work-documents',paths:[]},
    methods:[],validation:[{key:'check',criterionIds:['AC1','AC2'],expected:'actual evidence is checked'}],
    failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'},...override,
  });
  const ticket=(id:string,member:Member=author,override:Partial<TaskInput>={})=>{
    const {kind,stageId,...rest}=task(id,member,override);return rest;
  };
  const doc=(entries:PlanInput['entries']=[task('one')],override:Partial<PlanInput>={}):PlanInput=>({
    requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'实际工作'}],entries,checks:[],
    delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'实际确认的工作',baseRevisionId:null,revisionReason:null,...override,
  });
  const submit=(document:unknown,clientRequestId:string=randomUUID())=>plans.submitPlan(source,{workId:work.id,clientRequestId,document});
  const replicaLaunch=new BotLaunchService(works,teams,{
    inspect:context=>{
      const plan=plans.checkForLaunch(context);
      return {executionFactsDigest:botCanonicalDigest('synthetic remaining preflight facts'),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?plan:
        {key,state:'verified',expected:'synthetic adapter',actual:'fixture proof only',evidence:[{id:'fixture-'+key,digest:botCanonicalDigest(key)}]})};
    },
    accept:(context,runId)=>plans.sealForRun(context,runId),
  });
  function launchInput(plan:ReturnType<BotPlanService['submitPlan']>){
    if(!plan.digest||!work.confirmation)throw Error('fixture confirmation/plan absent');
    return {...originScope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,
      confirmationId:work.confirmation.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest},previousRejectedReceiptId:null};
  }
  function accept(plan:ReturnType<BotPlanService['submitPlan']>){
    const prepared=replicaLaunch.prepareWork(launchInput(plan));expect(prepared.state).toBe('prepared');
    return replicaLaunch.acceptWork({...originScope,clientRequestId:prepared.clientRequestId,intentDigest:prepared.intentDigest,prepareId:prepared.prepareId});
  }
  const count=(table:'bot_plan_revisions'|'bot_plan_nodes'|'bot_work_runs'|'bot_work_actor_bindings'|'agent_tasks')=>Number(db.prepare('SELECT count(*) FROM '+table).pluck().get());
  return {methodStore,root,dir,db,works,bots,teams,team,other,leader,author,reviewer,tester,primary,product,seed,teamTemplate,scope,originScope,work,store,current,actors,plans,source,actor,binding,live,task,ticket,doc,submit,replicaLaunch,launchInput,accept,count,requirementInput};
}

export type O=ReturnType<typeof officialPlanFixture>;
export const ref=(itemId:string,outputKey='out')=>({node:{itemId},outputKey});
export const inputOf=(id:string,artifactType:string,key='out')=>({kind:'output' as const,source:ref(id,key),artifactType,versionPolicy:'current' as const});
export const out=(kind:TaskInput['outputs'][number]['template']['kind'],purpose:TaskInput['outputs'][number]['purpose']='deliverable',key='out')=>output(key,kind,{kind,version:1},purpose);
export const rule=(g:O,name:string)=>g.teams.getTeam({projectId:g.team.projectId,teamId:g.team.id}).ruleRevision.rules.rules.find(r=>r.name===name)!;
export const ruleCheck=(g:O,ruleName:string,target:string,reviewer:string)=>{const r=rule(g,ruleName);return {binding:{kind:'team-rule' as const,ruleId:r.id,checkKey:r.checks[0].key},target:ref(target),reviewer:{itemId:reviewer},dimensions:r.checks[0].dimensions};};
export function checkTask(g:O,id:string,member:Member,target:string,artifactType:string,depends:string[]=[target],reportKind:'review'|'test-report'='review',extraInputs:TaskInput['inputs']=[]){
 return g.task(id,member,{dependsOn:depends.map(itemId=>({itemId})),acceptanceCriteriaIds:[],inputs:[inputOf(target,artifactType),...extraInputs],outputs:[out(reportKind,reportKind==='review'?'review-evidence':'test-evidence','report')],validation:[{key:'check',criterionIds:[],expected:'Actual exact independent proof'}],access:{mode:'enforced-read-only',policyRef:'local fixture private document scope',workspace:'private-work-documents',paths:[]}});
}
export function softwarePlan(g:O,{design=true,cases=true,coverage=true,review=true,qa=true,waitReview=true,waitCoverage=true,bugPolicy=false}:{design?:boolean;cases?:boolean;coverage?:boolean;review?:boolean;qa?:boolean;waitReview?:boolean;waitCoverage?:boolean;bugPolicy?:boolean}={}){
 const entries:TaskInput[]=[],checks:PlanInput['checks']=[];
 if(cases){
  entries.push(g.task('cases',g.tester,{outputs:[out('test-cases')]}));
  if(coverage){entries.push(checkTask(g,'coverage',g.product,'cases','test-cases'));checks.push(ruleCheck(g,'QA 用例业务覆盖','cases','coverage'));}
 }
 if(design){
  entries.push(g.task('design',g.primary,{outputs:[out('design')]}));
  entries.push(checkTask(g,'design-review',g.reviewer,'design','design'));
  checks.push({binding:{kind:'member-review',authorInstanceId:g.primary.id},target:ref('design'),reviewer:{itemId:'design-review'},dimensions:['完整技术范围','真实实验依据']});
 }
 entries.push(g.task('implementation',g.author,{dependsOn:design?[{itemId:'design-review'}]:[],inputs:design?[g.requirementInput,inputOf('design-review','review','report')]:[g.requirementInput],outputs:[out('implementation')],access:{mode:'write',policyRef:'fixture isolated workspace',workspace:'isolated-worktree',paths:[{path:'docs/spec.md',operation:'write'}]}}));
 if(review){
  entries.push(checkTask(g,'implementation-review',g.reviewer,'implementation','implementation'));
  checks.push(ruleCheck(g,'实现独立评审','implementation','implementation-review'));
  if(bugPolicy)checks.push({binding:{kind:'ordinary-bug-review',reviewerInstanceId:g.reviewer.id},target:ref('implementation'),reviewer:{itemId:'implementation-review'},dimensions:['技术/工程','业务/规格']});
 }
 if(qa){
  const predecessors=['implementation',...(review&&waitReview?['implementation-review']:[]),...(cases?['cases']:[]),...(cases&&coverage&&waitCoverage?['coverage']:[])];
  entries.push(checkTask(g,'qa-run',g.tester,'implementation','implementation',predecessors,'test-report',cases?[inputOf('cases','test-cases')]:[]));
  checks.push(ruleCheck(g,'当前实现实际测试','implementation','qa-run'));
 }
 return g.doc(entries,{checks,delivery:[ref('implementation')]});
}
export function activateOfficial(f:O,document:PlanInput){
 const checked=f.submit(document);
  expect(checked.state).toBe('validated');
  const run=f.accept(checked),runId=String(run.run?.id);
  expect(run.state).toBe('accepted');
  // Explicit synthetic continuation/drain/admission inputs for this host
  // U/I unit. No real driver, process, account or ACL is asserted.
  f.db.prepare("UPDATE bot_work_runs SET state='running' WHERE id=?").run(runId);
  const content=new BotContentStore(f.db,join(f.root,'work-content'),()=>timestamp);
  const repo=new BotArtifactRepository(f.db,content,f.plans);
  const authority={dispatch:true,actions:true,drain:true,retained:true,reattempt:true};
  const attempts=new BotAttemptService(f.works,f.actors,f.plans,content,repo,{
    authorizeDispatch:()=>authority.dispatch,authorizeAction:()=>authority.actions,verifyTerminal:(_attempt,turn)=>authority.drain&&['completed','failed','canceled','interrupted'].includes(turn.status),
    authorizeReattempt:()=>authority.reattempt,verifyReattemptReceipt:(old,next,actual)=>old.delegation_id===actual.delegationId&&old.agent_task_id===actual.childTaskId&&next.previous_attempt_id===old.id,
  },()=>timestamp,f.store);
  const gitProofs=new Map<string,any>();
  const artifacts=new BotArtifactService(attempts,repo,{verifyGit:(_actor,_attempt,candidate)=>{const proof=gitProofs.get(candidate.workspaceId);if(!proof)throw Error('fixture original Git proof missing');return proof;}},()=>timestamp);
  const proofs=new Map<string,BotEvidenceProof>();
  const evidence=new BotEvidenceService(attempts,repo,{
    resolve:(_actor,_attempt,operationRef)=>{const p=proofs.get(operationRef);if(!p)throw Error('no fixture original');return p;},
    verifyRetained:(_source,_attempt,proof)=>authority.retained&&[...proofs.values()].some(p=>botCanonicalDigest(p)===botCanonicalDigest(proof)),
  },()=>timestamp);
  const quality=new BotQualityService(attempts,repo,evidence,f.actors,f.plans,()=>timestamp);
  const resultState={state:'unknown' as 'unknown'|'received',complete:false,allowConsume:true,retained:true};
  const results=new BotResultService(f.works,attempts,{
    resolve:(_attempt,key)=>({key,originalDigest:botCanonicalDigest(key),receiptRef:'fixture-original-result',status:resultState.state,
      fullOutput:resultState.state==='unknown'?null:{ref:'fixture-complete-output',digest:botCanonicalDigest('fixture result'),complete:resultState.complete},observedAt:timestamp}),
    verifyRetained:()=>resultState.retained,verifyConsumer:()=>resultState.allowConsume,
  },()=>timestamp);
  const input=(nodeKey:string,instruction='Execute the exact authorized contract')=>{
    const node=f.plans.hostNode(runId,nodeKey).node;
    return {workRunId:runId,node:node.contract.ref,contractDigest:node.row.contract_digest,instruction};
  };
  const reserve=(nodeKey:string,instruction?:string)=>attempts.reserve(f.source,input(nodeKey,instruction));
  type Child={taskId:string;runId:string;turnId:string;bindingId:string;delegationId:string;agentAttemptId:string;ordinal:number};
  function childFor(attemptId:string,member:Member,previous?:Child):Child{
    const row=attempts.row(attemptId),issued=attempts.beginDispatch(f.source,attemptId);
    expect(issued.mayIssueNative).toBe(true);expect(attempts.beginDispatch(f.source,attemptId).mayIssueNative).toBe(false);
    let child:Child;
    if(previous){
      const accepted=f.store.acceptTurn({taskId:previous.taskId,clientInputId:'fixture-rework-'+randomUUID(),text:'Current authorized rework',sourceKind:'delegation'});
      f.store.dispatchTurn(accepted.turn.turn_id,previous.runId);f.store.startTurn(accepted.turn.turn_id,'fixture-native-'+randomUUID());
      child={...previous,turnId:accepted.turn.turn_id,agentAttemptId:randomUUID(),ordinal:previous.ordinal+1};
      expect(row.previous_attempt_id).not.toBeNull();
    }else{
      const live=f.live(member,(member.revision.config.model as any).profileId,f.actor.taskId);
      child={...live,delegationId:randomUUID(),agentAttemptId:randomUUID(),ordinal:1};
      f.db.prepare("INSERT INTO agent_delegations(delegation_id,parent_task_id,child_task_id,parent_run_id,target_json,access,request_key,delivery_state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
        .run(child.delegationId,f.actor.taskId,child.taskId,f.actor.runId,'{}','write',row.request_key,'running','2026-12-07','2026-12-07');
    }
    f.db.prepare('INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,child_turn_id,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(child.agentAttemptId,child.delegationId,child.ordinal,previous?'rework':'initial',previous?JSON.stringify({requestKey:row.request_key,sourceTaskId:row.source_task_id,parentRunId:row.source_run_id,parentTurnId:row.source_turn_id}):'{}',child.turnId,'2026-12-07');
    const reconciled=attempts.reconcileDelegation(attemptId);
    expect(reconciled.state).toBe('dispatched');expect(reconciled.actual.taskId).toBe(child.taskId);expect(reconciled.actual.attemptId).toBe(child.agentAttemptId);
    return child;
  }
  function source(child:Child):BotPlanActor{return {taskId:child.taskId,runId:child.runId,turnId:child.turnId};}
  const sections=(kind:Parameters<typeof markdownTemplate>[0])=>Object.fromEntries(markdownTemplate(kind).sections.map(([key])=>[key,'Actual fixture text for '+key+'\n']));
  function publish(attemptId:string,child:Child,key='out',kind:'generic'|'review'='generic'){
    return artifacts.submit(source(child),{attemptId,clientRequestId:'original-output',outputKey:key,sections:sections(kind),gitCandidate:null});
  }
  function record(attemptId:string,child:Child,observations:BotEvidenceProof['observations'],ref:string=randomUUID(),{complete=true}:{complete?:boolean}={}){
    const proof:BotEvidenceProof={originalOperationId:'fixture-operation-'+ref,originalDigest:botCanonicalDigest(ref),observedAt:timestamp,
      fullOutput:{ref:'fixture-full-'+ref,digest:botCanonicalDigest(observations),complete},observations};
    proofs.set(ref,proof);return evidence.register(source(child),{attemptId,operationRef:ref});
  }
  const validation=(attemptId:string,child:Child,target:BotArtifactRef|null=null)=>record(attemptId,child,[{kind:'validation',key:'check',status:'pass',target,changeFact:null,detail:'actual structured fixture validation'}]);
  function finish(attemptId:string,child:Child){
    f.store.endTurn(child.turnId,'completed');attempts.settleTerminal(attemptId);
    return quality.refreshNode(runId,attempts.row(attemptId).node_key);
  }
  function submitCheck(attemptId:string,child:Child,check:any,target:BotArtifactRef,report:BotArtifactRef,verdicts:('PASS'|'FAIL'|'BLOCKED')[],kind:'review-observation'|'actual-test'='review-observation'){
    const fact=record(attemptId,child,check.dimensions.map((name:string,i:number)=>({kind,key:name,status:verdicts[i]==='PASS'?'pass':verdicts[i]==='FAIL'?'fail':'blocked',target,changeFact:null,detail:'synthetic explicit observation for '+name})));
    const input={attemptId,clientRequestId:randomUUID(),target,binding:check.binding,report,dimensions:check.dimensions.map((name:string,i:number)=>({name,verdict:verdicts[i],evidenceIds:[fact.id],findings:verdicts[i]==='FAIL'?[{id:'FAIL-'+i,location:'exact current ordinary fixture',description:'Known failed criterion '+name}]:[]}))};
    return {receipt:quality.submitReview(source(child),input),input,fact};
  }
  function publishKind(attemptId:string,child:Child,kind:Parameters<typeof markdownTemplate>[0],key='out',marker='ordinary local evidence',gitCandidate:any=null){
    return artifacts.submit(source(child),{attemptId,clientRequestId:'original-output',outputKey:key,sections:Object.fromEntries(markdownTemplate(kind).sections.map(([k])=>[k,marker+' · '+k])),gitCandidate});
  }
  return {...f,runId,checked,content,repo,attempts,artifacts,evidence,quality,results,proofs,authority,resultState,input,reserve,childFor,source,sections,publish,record,validation,finish,submitCheck,publishKind,gitProofs};

}
