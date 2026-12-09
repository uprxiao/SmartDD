// Private copy of frozen production admission test fixtures, explicit synthetic preflight/native authority only.
if (!process.env.WY_FORMAL_B_ROOT?.endsWith('/DEV09-B-formal')) throw Error('private fixture only');
import {randomUUID} from 'node:crypto';
import {expect} from 'vitest';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {executionFixture} from './formal-b-dev09-admission-execution-fixture';
import {BotTeamService} from './team-service';
import {BotBudgetService} from './budget-service';
import {BotAdmissionService} from './admission-service';
import {M14BotResourceAuthority} from './m14-resource-authority';
import {BotWorkControl} from './work-control';
import {DirectoryQueue,directoryIdentity} from '../agent/directory-queue';
import {botCanonicalDigest} from './content-store';
import type {BotBudgetUsageProof,BotAdmissionProof} from '@shared/bot-admission';
type Member=ReturnType<BotTeamService['getTeam']>['members'][number];
const timestamp=1796652000000;
export function admissionFixture(){
  const f=executionFixture({withReview:false});
  // End the explicitly synthetic preparation leader in the existing M14
  // store, so ordinary actual resource conflicts are introduced only by the
  // specific test fixture.
  f.store.endTurn(f.actor.turnId,'completed');f.store.finishRun(f.actor.runId,f.actor.taskId,'stopped',null);
  const secondDir=join(f.root,'second-dir');mkdirSync(secondDir);
  f.db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('second-dir','project',secondDir,1,2);
  const otherDir=join(f.root,'other-dir');mkdirSync(otherDir);
  f.db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('other-dir','other',otherDir,1,2);
  const queue=new DirectoryQueue(f.store),owner='fixture-current-host';
  const policies=new Map<string,{kind:BotAdmissionProof['kind'];ready:boolean}>();
  const manual:{taskId:string;projectId:string|null;initialCwd:string;currentCwdVerified:boolean}[]=[];
  const flags={drain:true,hard:false,estimateMicros:40,hardMicros:50,continue:true,cancel:true,delivery:true};
  const actualUsage=new Map<string,BotBudgetUsageProof>();
  const budget=new BotBudgetService(f.works,{
    quote:()=>({currency:'USD',estimateMicros:flags.estimateMicros,hardMaximumMicros:flags.hardMicros,hardEnforcement:flags.hard?{id:'fixture-hard-proof',digest:'a'.repeat(64)}:null,source:'synthetic actual quote'}),
    verifyHardEnforcement:()=>flags.hard,
    usage:(_op,receiptId)=>{const receipt=actualUsage.get(receiptId);if(!receipt)throw Error('missing original fixture receipt');return receipt;},
  },()=>timestamp);
  const resource=new M14BotResourceAuthority(f.store,queue,{
    inspect:(input,observed)=>{
      const p=policies.get(input.taskId);if(!p?.ready)return {ready:false,reason:'fixture-native-policy-unready'};
      const identity=directoryIdentity(observed.cwd,p.kind==='shared-write'?observed.projectRoots:[observed.cwd]).identity;
      return {ready:true,proof:{kind:p.kind,id:'fixture-policy-'+input.taskId,digest:botCanonicalDigest([input.taskId,p.kind]),allowedIdentity:identity,immutableInputs:p.kind==='private-documents'||p.kind==='proven-read'}};
    },
    drain:(_input,_proof,_runId,receiptId)=>({originalReceiptId:receiptId,originalDigest:botCanonicalDigest(receiptId),actualQueueReleased:flags.drain,nativeSafe:flags.drain,
      descendantsSafe:flags.drain,businessSafe:flags.drain,admissionFrozen:flags.drain}),
  },()=>manual);
  const admissions=new BotAdmissionService(f.store,queue,f.actors,f.plans,f.attempts,f.quality,budget,owner,resource,()=>timestamp);
  const control=new BotWorkControl(f.works,f.plans,admissions,f.quality,{
    canContinue:()=>flags.continue?{ready:true,proof:{receiptId:'continue-fixture',digest:'c'.repeat(64)}}:{ready:false,reason:'current proof blocked'},
    verifyCancellation:()=>flags.cancel?{receiptId:'cancel-fixture',digest:'d'.repeat(64)}:null,
    verifyDelivery:()=>flags.delivery?{receiptId:'delivery-fixture',digest:'e'.repeat(64)}:null,
  },()=>timestamp);
  const makeWork=(directoryId='dir',title='Independent actual work',team=f.team)=>f.works.createDraft({projectId:team.projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},directoryId,clientRequestId:randomUUID(),
    requirement:{title,markdown:'Confirmed fixture goal',workTypeId:null,acceptanceCriteria:[{id:'AC1',description:'核验普通资料'},{id:'AC2',description:'独立结果'}],attachments:[]}});
    const makeAccepted=(directoryId='dir',title='Accepted isolated Work',team=f.team,leader=team.members.find(m=>m.id===team.leadInstanceId)!)=>{
    const current=makeWork(directoryId,title,team),wd=f.works.getWork({workId:current.id,projectId:current.projectId,teamId:current.teamId,origin:current.origin});
    // Actual prep/plan APIs; native session/start/turn rows are explicitly synthetic.
    const scoped={projectId:wd.projectId,teamId:wd.teamId,workId:wd.id,origin:wd.origin};
    const work=f.works.confirmRequirement({...scoped,revisionId:wd.requirement.id,contentDigest:wd.requirement.digest});
    const cwd=directoryId==='other-dir'?otherDir:directoryId==='second-dir'?secondDir:f.dir;
    const taskId=f.store.createTask({projectId:work.projectId,dirId:work.directoryId,cwd,title:'Original prep '+title,selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask',model:'sample',effort:'high'}});
    const bindingId=f.store.createBinding({task_id:taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(taskId),state_root:join(f.root,'state'),cwd_identity:cwd});
    f.store.confirmNative(bindingId,'fixture-session-'+taskId);
    const prepRunId=randomUUID();f.store.insertRun({runId:prepRunId,taskId,projectId:work.projectId,driverId:'codex-app-server',bindingId,generation:f.store.nextGeneration(bindingId),owner:{instanceId:'fixture-only',pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(taskId)});
    f.store.attachRunProcess(prepRunId,taskId,2345,null);
    const prepTurn=f.store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Prepare authorized work plan',sourceKind:'system'}).turn;
    f.store.dispatchTurn(prepTurn.turn_id,prepRunId);f.store.startTurn(prepTurn.turn_id,'fixture-native');
    f.actors.register({projectId:work.projectId,teamId:work.teamId,workId:work.id,instanceId:leader.id,instanceRevisionId:leader.revision.id,taskId,context:{phase:'preparation'}});
    const input={kind:'requirement' as const,revisionId:work.requirement.id,digest:work.requirement.digest};
    const document=f.doc([f.task('one',leader,{inputs:[input]})],{requirement:{revisionId:input.revisionId,digest:input.digest}});
    const plan=f.plans.submitPlan({taskId,runId:prepRunId,turnId:prepTurn.turn_id},{workId:work.id,clientRequestId:randomUUID(),document});
    expect(plan.state).toBe('validated');
    const prepared=f.replicaLaunch.prepareWork({...scoped,clientRequestId:randomUUID(),requirementRevisionId:work.requirement.id,requirementDigest:work.requirement.digest,confirmationId:work.confirmation!.id,selectedRoles:[],plan:{id:plan.id,digest:plan.digest!},previousRejectedReceiptId:null});
    expect(prepared.state).toBe('prepared');
    const accepted=f.replicaLaunch.acceptWork({...scoped,clientRequestId:prepared.clientRequestId,intentDigest:prepared.intentDigest,prepareId:prepared.prepareId});
    expect(accepted.state).toBe('accepted');const runId=accepted.run!.id;
    f.db.prepare("UPDATE bot_work_runs SET state='running' WHERE id=?").run(runId);
    f.store.endTurn(prepTurn.turn_id,'completed');f.store.finishRun(prepRunId,taskId,'stopped',null);
    return {work,runId,taskId,bindingId,cwd,member:leader};
  };
  const scope=(w:ReturnType<typeof makeWork>)=>({projectId:w.projectId,teamId:w.teamId,workId:w.id,origin:w.origin});
  const pending=(w:ReturnType<typeof makeWork>,member:Member,kind:BotAdmissionProof['kind']='private-documents')=>{
    const dir=w.directoryId==='other-dir'?otherDir:w.directoryId==='second-dir'?secondDir:f.dir;
    const taskId=f.store.createTask({projectId:w.projectId,dirId:w.directoryId,cwd:dir,title:'Real stored pending actor',selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask',model:'sample',effort:'high'}});
    f.actors.register({projectId:w.projectId,teamId:w.teamId,workId:w.id,instanceId:member.id,instanceRevisionId:member.revision.id,taskId,context:{phase:'preparation'}});
    // register() accepts only the work scope, not an origin self-assertion
    const turn=f.store.acceptTurn({taskId,clientInputId:randomUUID(),text:'Original actual pending input',sourceKind:'system'}).turn;
    policies.set(taskId,{kind,ready:true});
    return {taskId,turnId:turn.turn_id,workId:w.id,memberId:member.id,cwd:dir,projectId:w.projectId};
  };
  const pendingAccepted=(accepted:ReturnType<typeof makeAccepted>)=>{
    const turn=f.store.acceptTurn({taskId:accepted.taskId,clientInputId:randomUUID(),text:'Continue exact original '+accepted.work.requirement.title,sourceKind:'system'}).turn;
    policies.set(accepted.taskId,{kind:'private-documents',ready:true});
    return {taskId:accepted.taskId,turnId:turn.turn_id,workId:accepted.work.id,memberId:accepted.member.id,cwd:accepted.cwd,projectId:accepted.work.projectId,bindingId:accepted.bindingId};
  };
  const pendingOriginalLeader=()=>{
    const turn=f.store.acceptTurn({taskId:f.actor.taskId,clientInputId:randomUUID(),text:'Continue exact accepted coordinator work',sourceKind:'system'}).turn;
    policies.set(f.actor.taskId,{kind:'private-documents',ready:true});
    return {taskId:f.actor.taskId,turnId:turn.turn_id,workId:f.work.id,memberId:f.leader.id,cwd:f.dir,projectId:'project'};
  };
  const claim=(p:ReturnType<typeof pending>)=>admissions.tryClaim(p.taskId,p.turnId);
  function issue(p:ReturnType<typeof pending>){
    const existing=p.taskId===f.actor.taskId?f.actor.bindingId:(p as any).bindingId;const binding=existing??f.store.createBinding({task_id:p.taskId,driver_id:'codex-app-server',profile_id:'profile',continuation_hash:botCanonicalDigest(p.taskId),state_root:join(f.root,'state'),cwd_identity:p.cwd});
    if(!existing)f.store.confirmNative(binding,'fixture-actual-binding-'+p.taskId);
    const runId=randomUUID();f.store.insertRun({runId,taskId:p.taskId,projectId:p.projectId,driverId:'codex-app-server',bindingId:binding,generation:f.store.nextGeneration(binding),owner:{instanceId:owner,pid:1,startedAt:null},launchPlanHash:botCanonicalDigest(p.taskId)});
    f.store.attachRunProcess(runId,p.taskId,2345,null);
    admissions.beforeNativeIssue(p.taskId,p.turnId,runId,{model:'sample',effort:'high',tier:'ask'});
    f.store.dispatchTurn(p.turnId,runId);f.store.startTurn(p.turnId,'fixture-native-turn');
    return runId;
  }
  const usage=(receiptId:string,outcome:BotBudgetUsageProof['outcome'],amount:number|null=null)=>{
    const proof:BotBudgetUsageProof={originalReceiptId:receiptId,originalDigest:botCanonicalDigest(receiptId),outcome,
      tokens:null,estimateMicros:amount,chargedMicros:amount,currency:amount===null?null:'USD',source:'fixture original actual usage'};
    actualUsage.set(receiptId,proof);
  };
  return {...f,queue,owner,policies,manual,flags,budget,resource,admissions,control,makeWork,scope,pending,pendingOriginalLeader,makeAccepted,pendingAccepted,claim,issue,usage,otherDir};
}
