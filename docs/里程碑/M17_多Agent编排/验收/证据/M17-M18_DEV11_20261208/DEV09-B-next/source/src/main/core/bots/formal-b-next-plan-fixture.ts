// Test-only copy of earlier private host fixture; no native driver or granted authority.
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {afterEach,describe,expect,it} from 'vitest';
import {fixture,cleanupFormal,record,sha,type Team,type Member} from './formal-b-fixture';
import {AgentStore} from '../agent/agent-store';
import {BotActorService} from './actor-service';
import {BotPlanService} from './plan-service';
import {BotLaunchService} from './launch-service';
import {BotContentStore,botCanonicalDigest} from './content-store';
import {BotArtifactRepository} from './artifact-repository';
import {BotAttemptService} from './attempt-service';
import {BotContextRuntime} from './context-runtime';
import {botLaunchCheckKeys} from '@shared/bot-work';
import {botPlanDocumentSchema,type BotPlanTask,type BotPlanQualityCheck,type BotPlanDocument} from '@shared/bot-plan';
import {validateBotPlan} from './plan-validation';
import type {z} from 'zod';
type F=ReturnType<typeof fixture>;
export function host(f:F){
 const store=new AgentStore(f.db),actual=new Set<string>();const actors=new BotActorService(f.works,f.teams,a=>actual.has(a.taskId+'|'+a.runId+'|'+a.turnId),f.now),plans=new BotPlanService(f.works,f.teams,actors,f.now,f.methods);
 const content=new BotContentStore(f.db,join(f.root,'formal-generated-artifacts'),f.now),repo=new BotArtifactRepository(f.db,content,plans),attempts=new BotAttemptService(f.works,actors,plans,content,repo,undefined,f.now);
 const runtime=new BotContextRuntime({store,actors,teams:f.teams,works:f.works,plans,attempts,artifacts:repo,runs:null as never,admissions:null as never,officialMethods:f.methods});
 const launches=new BotLaunchService(f.works,f.teams,{inspect:context=>({executionFactsDigest:sha('synthetic remaining configured proofs'),checks:botLaunchCheckKeys.map(key=>key==='goal-and-plan'?plans.checkForLaunch(context):{key,state:'verified',expected:'synthetic fixture',actual:'no native/ACL/model proof',evidence:[{id:'synthetic-'+key,digest:sha(key)}]})}),accept:(context,run)=>plans.sealForRun(context,run)});
 const live=(team:Team,existing?:ReturnType<F['newWork']>)=>{
  const {scope,work}=existing??f.newWork(team),leader=f.teams.getTeam({projectId:team.projectId,teamId:team.id}).members.find(m=>m.id===team.leadInstanceId)!;const model=leader.revision.config.model;if(model.kind!=='profile')throw Error('fixture leader requires synthetic profile');
  const taskId=store.createTask({projectId:team.projectId,dirId:'d-'+team.projectId,cwd:join(f.root,team.projectId),title:'Fixture persisted preparation actor',selection:{driverId:'codex-app-server',profileId:model.profileId,model:model.model,effort:model.effort??undefined,tier:'ask'}});
  const bindingId=store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:model.profileId,continuation_hash:sha(taskId),state_root:join(f.root,'synthetic-native-state'),cwd_identity:join(f.root,team.projectId)});store.confirmNative(bindingId,'fixture-session-'+taskId);const runId=randomUUID(),generation=store.nextGeneration(bindingId);store.insertRun({runId,taskId,projectId:team.projectId,driverId:'codex-app-server',bindingId,generation,owner:{instanceId:'private-fixture',pid:process.pid,startedAt:null},launchPlanHash:sha(taskId)});
  store.attachRunProcess(runId,taskId,50000,null); // synthetic DB pid marker, never used for OS signals/processes
  const turn=store.acceptTurn({taskId,clientInputId:'fixture-current-plan',text:'合成业务单项计划输入',sourceKind:'system'});store.dispatchTurn(turn.turn.turn_id,runId);store.startTurn(turn.turn.turn_id,'fixture-native-turn-'+taskId);const source={taskId,runId,turnId:turn.turn.turn_id};actual.add(source.taskId+'|'+source.runId+'|'+source.turnId);
  const binding=actors.register({projectId:team.projectId,teamId:team.id,workId:work.id,instanceId:leader.id,instanceRevisionId:leader.revision.id,taskId,context:{phase:'preparation'}}),identity=runtime.identity(source);return {scope,work,leader,source,binding,identity};
 };
 const doc=(w:ReturnType<typeof live>['work'],member:Member)=>botPlanDocumentSchema.parse({requirement:{revisionId:w.requirement.id,digest:w.requirement.digest},stages:[{id:'phase',title:'实际普通资料工作'}],entries:[{kind:'task',id:'one',stageId:'phase',ownerInstanceId:member.id,roleKey:member.revision.config.roleKeys[0],goal:'核对普通测试数据',dependsOn:[],acceptanceCriteriaIds:['AC01'],inputs:[{kind:'requirement',revisionId:w.requirement.id,digest:w.requirement.digest}],outputs:[{key:'out',artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],access:{mode:'write',policyRef:'synthetic-authority',workspace:'private-work-documents',paths:[]},methods:[],validation:[{key:'check',criterionIds:['AC01'],expected:'实际材料校验'}],failurePolicy:{automaticTransientRetry:1,onBusinessFailure:'rework'}}],checks:[],delivery:[{node:{itemId:'one'},outputKey:'out'}],purpose:'合成已确认业务',baseRevisionId:null,revisionReason:null});
 const submit=(a:ReturnType<typeof live>,d:unknown)=>plans.submitPlan(a.source,{workId:a.work.id,clientRequestId:randomUUID(),document:d});
 const launch=(a:ReturnType<typeof live>,p:ReturnType<typeof submit>,selectedRoles:object[]=[],previous:string|null=null)=>launches.prepareWork({...a.scope,clientRequestId:randomUUID(),requirementRevisionId:a.work.requirement.id,requirementDigest:a.work.requirement.digest,confirmationId:a.work.confirmation!.id,selectedRoles,plan:{id:p.id,digest:p.digest},previousRejectedReceiptId:previous});
 const accept=(a:ReturnType<typeof live>,p:ReturnType<typeof launch>)=>launches.acceptWork({...a.scope,clientRequestId:p.clientRequestId,prepareId:p.prepareId,intentDigest:p.intentDigest});
 const directory=(a:ReturnType<typeof live>)=>{const d=runtime.current(a.identity),bytes=runtime.readInput(a.identity,'role-directory');expect(sha(bytes.bytes)).toBe(bytes.digest);expect(d.inputs.find(x=>x.ref==='role-directory')?.digest).toBe(bytes.digest);return {ref:d.ref,docDigest:d.digest,roleDigest:bytes.digest,roles:JSON.parse(bytes.bytes.toString('utf8')) as any[]};};
 const revoke=(a:ReturnType<typeof live>)=>actual.delete(a.source.taskId+'|'+a.source.runId+'|'+a.source.turnId);
 return {store,actors,plans,runtime,launches,live,doc,submit,launch,accept,directory,revoke};
}
