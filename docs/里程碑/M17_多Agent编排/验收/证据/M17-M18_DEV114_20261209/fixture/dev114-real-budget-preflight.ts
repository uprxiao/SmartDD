import {randomUUID} from 'node:crypto';
import {mkdirSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {expect} from 'vitest';
import type {AgentService} from '../ai/agent-service';
import type {RunConfigView} from '@shared/ai-agents';
import type {AgentStore} from './agent-store';
import type {AgentRunService} from './agent-run-service';
import {BotConfigurationService} from '../bots/configuration-service';
import {BotTeamService} from '../bots/team-service';
import {BotWorkService} from '../bots/work-service';
import {BotActorService} from '../bots/actor-service';
import {BotPlanService} from '../bots/plan-service';
import {OfficialBotMethods} from '../bots/official-methods';
import {BotPrivateLeadWorkspace,documentWorkPolicyId} from '../bots/private-lead-workspace';
import {BotPrivateWorkspaceService} from '../bots/private-workspace';
import {BotBudgetService} from '../bots/budget-service';
import {M14ManagedTurnBudget} from '../bots/m14-budget-authority';
import {BotContentStore,botCanonicalDigest} from '../bots/content-store';
import {BotArtifactRepository} from '../bots/artifact-repository';
import {BotAttemptService} from '../bots/attempt-service';
import {NativeDocumentWorkRuntime} from '../bots/native-document-work';
import {NativeProfileQualificationService} from '../bots/native-profile-qualification';
import {DocumentEvidenceAuthority} from '../bots/document-evidence-authority';
import {BotNativeQualification,observeBotProfile} from '../bots/native-qualification';
import {BotLaunchService} from '../bots/launch-service';
import {ResourceStore} from '../applications/resource-store';
import type {ProcessIdentityReader} from '../applications/process-identity';

// Independent negative preflight only. Candidate/actor are explicit controlled
// preparatory test data; the actual Provider/Profile and prior client receipt are
// from the original native positive. No synthetic role qualification is created.
export async function verifyHardAmountRefused(i:{root:string;agents:AgentService;store:AgentStore;runs:AgentRunService;profile:RunConfigView;model:string;effort:'high';profileDigest:string;processes:ProcessIdentityReader;hostContract:string}){
 const {agents,store,runs,profile,processes}=i,db=store.sqlite,root=join(i.root,'negative-budget');mkdirSync(root,{mode:0o700});const dir=join(root,'project');mkdirSync(dir,{mode:0o700});
 const projectId='synthetic-project',directoryId='budget-directory',now=()=>Date.now();
 const target={kind:'profile' as const,profileId:profile.id,model:i.model,effort:i.effort};
 const observed=observeBotProfile(agents,target);expect(observed.ready).toBe(true);expect(observed.digest).toBe(i.profileDigest);
 db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run(directoryId,projectId,dir,1,2);
 const methods=new OfficialBotMethods(db,root),works=new BotWorkService(db,join(root,'work-content'));
 const cfg=new BotConfigurationService(db,join(root,'config-content'),{officialMethodAvailable:id=>methods.status(id)?.available===true}),teams=new BotTeamService(cfg,now,undefined,works.clock);
 const tpl=cfg.createTemplate({config:{name:'Synthetic hard-limit lead',description:'Local negative budget preflight only',avatar:{kind:'initials',color:'#cccccc'},workTypeIds:[],roleKeys:['lead'],
  model:target,skills:[],soul:'Only local synthetic data',scope:'Read exact synthetic text',sop:'No issuance from negative preflight'}});
 const slotId=randomUUID(),team=teams.createTeam({projectId,name:'Local negative budget',source:{kind:'custom',slots:[{slotId,templateId:tpl.id,templateRevisionId:tpl.revision.id}],leadSlotId:slotId}}),lead=team.members[0];
 const draft=works.createDraft({projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:randomUUID(),directoryId,
  requirement:{title:'Hard amount negative probe',markdown:'Only this synthetic document.',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'Exact synthetic label'}],attachments:[]}});
 const scope={projectId,teamId:team.id,workId:draft.id,origin:draft.origin},work=works.confirmRequirement({...scope,revisionId:draft.requirement.id,contentDigest:draft.requirement.digest});
 const leads=new BotPrivateLeadWorkspace(join(root,'private-leads'),store),actors=new BotActorService(works,teams,()=>true,now),plans=new BotPlanService(works,teams,actors,now,methods);
 const taskId=store.tx(()=>{
  const id=randomUUID(),claim=leads.prepare({workId:work.id,taskId:id,memberId:lead.id,revisionId:lead.revision.id},[]);
  return store.createTask({taskId:id,projectId,dirId:null,cwd:claim.path,title:'Controlled preparatory candidate data only',selection:{driverId:'claude-sdk',profileId:profile.id,model:i.model,effort:i.effort,tier:'ask',carryExtensions:false}});
 });
 const binding=store.createBinding({task_id:taskId,driver_id:'claude-sdk',profile_id:profile.id,continuation_hash:botCanonicalDigest(taskId),state_root:join(root,'controlled-no-native'),cwd_identity:dir});
 store.confirmNative(binding,'controlled-preparation-only-'+taskId);
 const runId=randomUUID(),gen=store.nextGeneration(binding);store.insertRun({runId,taskId,projectId,driverId:'claude-sdk',bindingId:binding,generation:gen,owner:{instanceId:'controlled-preparation-not-OS',pid:process.pid,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
 // This is an explicitly controlled preparatory database carrier, never an OS
 // process to dispatch or signal; it is not the real earlier SDK witness.
 store.attachRunProcess(runId,taskId,424242,null);
 const turn=store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Synthetic candidate preparation',sourceKind:'system'}).turn;store.dispatchTurn(turn.turn_id,runId);store.startTurn(turn.turn_id,'controlled-native-turn');
 actors.register({projectId,teamId:team.id,workId:work.id,instanceId:lead.id,instanceRevisionId:lead.revision.id,taskId,context:{phase:'preparation'}});
 const plan=plans.submitPlan({taskId,runId,turnId:turn.turn_id},{workId:work.id,clientRequestId:randomUUID(),document:{requirement:{revisionId:work.requirement.id,digest:work.requirement.digest},stages:[{id:'phase',title:'Synthetic document'}],
  entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:lead.id,roleKey:'lead',goal:'Deliver synthetic label',dependsOn:[],acceptanceCriteriaIds:['AC1'],
  inputs:[{kind:'requirement',revisionId:work.requirement.id,digest:work.requirement.digest}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],
  access:{mode:'write',policyRef:documentWorkPolicyId,workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC1'],expected:'exact label'}],failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'block'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'Local controlled candidate',baseRevisionId:null,revisionReason:null}});
 expect(plan.state).toBe('validated');expect(work.confirmation).toBeTruthy();expect(plan.digest).toBeTruthy();
 const budget=new BotBudgetService(works,new M14ManagedTurnBudget(store)),policy=budget.savePolicy({...scope,expectedRevisionId:null,policy:{maxManagedTurns:null,estimateLimit:null,hardMoneyLimit:{currency:'USD',maxMicros:1000000}},reason:'Exact user-requested synthetic hard USD1; do not dispatch'});
 const content=new BotContentStore(db,join(root,'artifacts')),artifacts=new BotArtifactRepository(db,content,plans),attempts=new BotAttemptService(works,actors,plans,content,artifacts);
 mkdirSync(join(root,'resources'),{mode:0o700});
 const profileService=new NativeProfileQualificationService({store,runs,agents,resolve:async()=>{throw Error('negative preflight never invokes a qualification resolver');},probeRoot:join(root,'no-probe'),groupRoot:join(root,'no-group'),resources:new ResourceStore(db,join(root,'resources'),undefined,{processes}),hostContract:i.hostContract});
 const native=new NativeDocumentWorkRuntime({store,runs,works,teams,actors,plans,attempts,methods,budget,profiles:profileService,privateLeads:leads,privateWorkspaces:new BotPrivateWorkspaceService(join(root,'private-attempts'),db,attempts,plans),businessBusy:()=>false,documentEvidence:new DocumentEvidenceAuthority({attempts,plans,actors,artifacts})});
 const qualified=new BotNativeQualification({agents,methods,plans,budget,registry:{list:()=>({items:[],skillAgents:[],autoManage:false,newCount:0})}},native);
 const launch=new BotLaunchService(works,teams,qualified.launch);
 const count=(table:string)=>Number(db.prepare('SELECT count(*) FROM '+table).pluck().get());
 const counts=()=>Object.fromEntries(['agent_tasks','capability_runs','agent_turns','bot_work_runs','bot_execution_attempts','bot_admissions','bot_budget_operations','bot_native_profile_probes'].map(t=>[t,count(t)]));
 const baseline=counts(),input={...scope,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest!},previousRejectedReceiptId:null},
  receipt=launch.prepareWork(input),settled=launch.acceptWork({...scope,clientRequestId:receipt.clientRequestId,intentDigest:receipt.intentDigest,prepareId:receipt.prepareId});
 const budgetCheck=receipt.checks.find(c=>c.key==='budget');expect(budgetCheck).toMatchObject({state:'blocked',actual:expect.stringContaining('硬金额')});
 expect(receipt.state).toBe('rejected');expect(receipt.run).toBeNull();expect(settled.state).toBe('rejected');expect(settled.receipt).toEqual(receipt.receipt);expect(settled.run).toBeNull();
 expect(counts()).toEqual(baseline);expect(budget.summary(work.id)).toEqual(policy);
 const result={actualConfiguredProfileId:profile.id,profileDigest:observed.digest,providerRevision:agents.providers().find(p=>p.id===profile.providerId)?.identityRevision,
  preparationCandidateControlled:true,actualNativeQualificationIssued:false,qualificationState:profileService.status(target).state,
  workId:work.id,planId:plan.id,prepareId:receipt.prepareId,requestId:receipt.clientRequestId,prepareState:receipt.state,acceptState:settled.state,receiptSame:true,budgetCheck,actualBudgetPolicy:policy.policy.policy,
  budgetSummary:{usedManagedTurns:policy.usedManagedTurns,reservedManagedTurns:policy.reservedManagedTurns,unknownOperations:policy.unknownOperations},executionFactsDigest:(receipt as any).executionFactsDigest??null,
  before:baseline,after:counts(),noNativeBudgetOrWorkIssuance:true};
 await profileService.close();store.endTurn(turn.turn_id,'completed');store.finishRun(runId,taskId,'stopped',null);
 return result;
}
