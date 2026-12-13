import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,realpathSync} from 'node:fs';
import {dirname,join} from 'node:path';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const digest=/^[a-f0-9]{64}$/;
const q=id=>{assert(uuid.test(id),id);return "'"+id+"'";};
const one=(xs,label)=>(assert.equal(xs.length,1,label),xs[0]);
const sha=text=>createHash('sha256').update(text).digest('hex');
export function workEventsSql(workId){
  return `SELECT seq,causation_id AS cause,kind,payload_json AS data FROM bot_work_events
    WHERE work_id=${q(workId)} AND work_run_id IS NULL AND authority='host'
    AND kind IN ('preparation-materials-assigned','preparation-materials-submitted','preparation-note-sent',
      'preparation-private-workspace-created','requirement-revised') ORDER BY seq`;
}
export function nativeTurnSql(taskId,turnId){
  return `SELECT t.task_id AS task,t.turn_id AS turn,t.run_id AS run,t.native_turn_id AS nativeTurn,
    t.status,t.source_kind AS sourceKind,t.client_input_id AS inputKey,c.driver_id AS driver,b.profile_id AS profile,
    a.id AS admission,a.state AS admissionState,a.member_id AS member,a.work_id AS work,a.work_run_id AS workRun,
    json_extract(a.resource_proof_json,'$.kind') AS resourceKind
    FROM agent_turns t LEFT JOIN capability_runs c ON c.run_id=t.run_id AND c.task_id=t.task_id
    LEFT JOIN agent_bindings b ON b.binding_id=c.binding_id
    LEFT JOIN bot_admissions a ON a.task_id=t.task_id AND a.turn_id=t.turn_id AND a.run_id=t.run_id
    WHERE t.task_id=${q(taskId)} AND t.turn_id=${q(turnId)}`;
}
const kinds={jobs:'preparation-materials-assigned',materials:'preparation-materials-submitted',notes:'preparation-note-sent',
  directories:'preparation-private-workspace-created',summaries:'requirement-revised'};
export function rowsToEvents(rows){
  let before=0;
  for(const row of rows){assert(row.seq>before);before=row.seq;}
  return Object.fromEntries(Object.entries(kinds).map(([key,name])=>[key,rows.filter(r=>r.kind===name).map(r=>({...r,data:JSON.parse(r.data)}))]));
}
function actorSource(source,actor,task){
  assert.deepEqual([source.memberId,source.memberRevisionId,source.taskId],[actor.id,actor.rev,task]);
  assert(uuid.test(source.bindingId)&&uuid.test(source.turnId)&&uuid.test(source.runId));
}
export const correctNative=(fact,expect)=>{
  assert.deepEqual([fact.task,fact.turn,fact.sourceKind,fact.inputKey,fact.status,fact.driver,fact.profile,fact.member,fact.work,fact.workRun,fact.resourceKind,fact.admissionState],
    [expect.taskId,expect.turnId,expect.kind,expect.key,'completed','codex-app-server',expect.profileId,expect.memberId,expect.workId,null,
      'private-documents','released']);
  for(const id of [fact.run,fact.nativeTurn,fact.admission])assert(uuid.test(id));
  return fact;
};
function sourcePreparation(fact,source,workId,profileId){
  assert.deepEqual([fact.task,fact.turn,fact.run,fact.member,fact.work,fact.workRun,fact.profile,fact.driver,fact.admissionState,fact.resourceKind],
    [source.taskId,source.turnId,source.runId,source.memberId,workId,null,profileId,'codex-app-server','released','private-documents']);
  assert.equal(fact.status,'completed');
  assert(uuid.test(fact.nativeTurn));
  return fact;
}
const readActual=(read,task,turn)=>one(read(nativeTurnSql(task,turn)),'exact original actual native turn');
export function verifyJob(job,receipt,ctx,member,read,checkPhysical){
  const assigned=job.data,material=receipt.data,view=one(ctx.views.filter(x=>x.requestId===assigned.requestId),'exact preparation renderer view');
  assert.deepEqual([assigned.workId,assigned.memberId,assigned.memberRevisionId,assigned.roleKey,assigned.template,assigned.requirementRevisionId,assigned.requirementDigest,job.cause],
    [ctx.work.id,member.id,member.rev,member.role,member.template,ctx.work.requirement.id,ctx.work.requirement.digest,assigned.requestId]);
  actorSource(assigned.source,ctx.lead,ctx.leadTask);
  assert.notEqual(assigned.taskId,ctx.leadTask);
  assert(digest.test(assigned.handoff.digest)&&digest.test(assigned.qualification)&&uuid.test(assigned.taskId));
  assert.deepEqual([receipt.cause,material.workId,material.requestId,material.handoffDigest],
    [assigned.requestId,ctx.work.id,assigned.requestId,assigned.handoff.digest]);
  actorSource(material.source,member,assigned.taskId);
  assert.equal(material.source.turnId,assigned.turnId);
  assert(uuid.test(material.versionId)&&digest.test(material.content.digest));
  assert.deepEqual([view.taskId,view.memberName,view.template,view.requirementRevisionId,view.state,view.result.versionId,view.result.digest],
    [assigned.taskId,member.name,member.template,ctx.work.requirement.id,'submitted',material.versionId,material.content.digest]);
  assert.equal(sha(view.result.markdown),material.content.digest);
  assert.match(view.result.markdown,/CARD-PREP-REFERENCE-LANTERN-17|已读|拥有者/);
  const original=correctNative(readActual(read,assigned.taskId,assigned.turnId),{taskId:assigned.taskId,turnId:assigned.turnId,kind:'system',
    key:'preparation-materials:'+assigned.requestId,profileId:ctx.profileId,memberId:member.id,workId:ctx.work.id});
  assert.equal(original.run,material.source.runId);
  assert.equal(original.turn,material.source.turnId);
  const authority=sourcePreparation(readActual(read,assigned.source.taskId,assigned.source.turnId),assigned.source,ctx.work.id,ctx.profileId);
  const directory=one(ctx.events.directories.filter(entry=>entry.cause===assigned.taskId),'actual private preparation directory');
  const claim=directory.data.claim;
  assert.deepEqual([claim.workId,claim.taskId,claim.memberId,claim.revisionId],[ctx.work.id,assigned.taskId,member.id,member.rev]);
  assert(!Object.hasOwn(claim,'source')&&claim.methods.every(x=>digest.test(x.packageDigest)));
  assert(digest.test(directory.data.claimDigest));
  if(checkPhysical){
    const home=join(ctx.userData,'bot-private-leads');
    assert.equal(claim.path,join(home,assigned.taskId));
    assert.equal(realpathSync(claim.path),claim.path);
    assert.equal(dirname(claim.path),home);
    const st=lstatSync(claim.path,{bigint:true});
    assert(st.isDirectory()&&!st.isSymbolicLink()&&(st.mode&0o777n)===0o700n);
    assert.deepEqual([String(st.dev),String(st.ino)],[claim.device,claim.inode]);
  }
  return {job:assigned,material,view,original,authority,directory:claim};
}
export function verifyPeerExchange(events,pm,peer,ctx,read){
  const all=events.notes;
  const questions=all.filter(x=>x.data.kind==='question'&&x.data.sourceRequestId===pm.job.requestId&&x.data.targetRequestId===peer.job.requestId);
  const question=one(questions,'one direct PM-to-peer question').data;
  const answer=one(all.filter(x=>x.data.kind==='answer'&&x.data.replyTo===question.requestId),'one direct reverse response').data;
  const handoff=one(all.filter(x=>x.data.kind==='handoff'&&x.data.sourceRequestId===pm.job.requestId&&x.data.targetRequestId===peer.job.requestId),'one exact PM material handoff').data;
  for(const note of [question,handoff]){
    actorSource(note.source,ctx.pm,pm.job.taskId);
    assert.deepEqual([note.workId,note.source.turnId,note.source.bindingId],[ctx.work.id,pm.job.turnId,pm.material.source.bindingId]);
  }
  actorSource(answer.source,ctx.peer,peer.job.taskId);
  assert.deepEqual([answer.workId,answer.sourceRequestId,answer.targetRequestId],
    [ctx.work.id,peer.job.requestId,pm.job.requestId]);
  assert([peer.job.turnId,question.notificationTurnId].includes(answer.source.turnId));
  assert.deepEqual(handoff.material,{versionId:pm.material.versionId,digest:pm.material.content.digest});
  for(const n of [question,answer,handoff])assert(n.text.length>4&&uuid.test(n.requestId));
  const actual=[];
  for(const [note,target] of [[question,peer.job],[handoff,peer.job],[answer,pm.job]]){
    actual.push(correctNative(readActual(read,target.taskId,note.notificationTurnId),{
      taskId:target.taskId,turnId:note.notificationTurnId,kind:'notification',key:'preparation-note:'+note.requestId,
      profileId:ctx.profileId,memberId:target.memberId,workId:ctx.work.id}));
  }
  sourcePreparation(readActual(read,answer.source.taskId,answer.source.turnId),answer.source,ctx.work.id,ctx.profileId);
  return {question,answer,handoff,actual};
}
export function verifySummary(row,current,initial,preparations,ctx,read){
  const event=row.data,summary=event.preparation;
  assert.equal(row.cause,current.requirement.id);
  assert.deepEqual([event.previousRevisionId,event.digest],[initial.requirement.id,current.requirement.digest]);
  assert.deepEqual([current.state,current.confirmation,current.run],['draft',null,null]);
  assert.equal(current.requirement.number,initial.requirement.number+1);
  assert.equal(current.requirement.title,initial.requirement.title);
  assert.deepEqual(current.requirement.attachments,initial.requirement.attachments);
  assert(current.requirement.acceptanceCriteria.length&&current.requirement.acceptanceCriteria.every(x=>x.description.trim().length>4));
  assert.match(current.requirement.markdown,/7\s*天|七天/);
  actorSource(summary.source,ctx.lead,ctx.leadTask);
  const order=xs=>xs.sort((a,b)=>a.versionId.localeCompare(b.versionId));
  assert.deepEqual(order([...summary.materials]),order(preparations.map(x=>({versionId:x.material.versionId,digest:x.material.content.digest}))));
  assert(preparations.every(x=>x.view.summaryRevisions.includes(current.requirement.id)));
  const leader=sourcePreparation(readActual(read,summary.source.taskId,summary.source.turnId),summary.source,ctx.work.id,ctx.profileId);
  return {summary,leader};
}
