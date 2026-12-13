import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const id=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const roles=['author','author','lead','product','reviewer'];
const sort=values=>[...values].sort();
const stable=value=>assert(id.test(value), 'Expected an actual opaque UUID for original scope');

function scopedMember(team,slot,role,model){
  const matches=team.members.filter(member=>member.sourceSlotId===slot.slotId);
  assert.equal(matches.length,1);
  const [member]=matches;
  for(const value of [member.id,member.teamId,member.projectId,member.revision.id,slot.templateId,slot.templateRevisionId])stable(value);
  assert.deepEqual([member.teamId,member.projectId,member.state],[team.id,team.projectId,'active']);
  assert.deepEqual([member.templateId,member.revision.sourceTemplateRevisionId],[slot.templateId,slot.templateRevisionId]);
  assert.deepEqual(member.revision.config.roleKeys,[role]);
  assert.deepEqual(member.revision.config.model,model);
  return member;
}
export function verifyC1Teams(p1,p2,slots,model){
  for(const team of [p1,p2])for(const value of [team.id,team.projectId,team.groupId,team.ruleRevision.id])stable(value);
  assert.notEqual(p1.projectId,p2.projectId);
  assert.notEqual(p1.id,p2.id);
  assert.notEqual(p1.groupId,p2.groupId);
  assert.deepEqual(sort(p1.members.flatMap(m=>m.revision.config.roleKeys)),roles);
  assert.deepEqual(sort(p2.members.flatMap(m=>m.revision.config.roleKeys)),['author','lead']);
  const A=scopedMember(p1,slots.A,'author',model),A2=scopedMember(p1,slots.A2,'author',model);
  const B=scopedMember(p1,slots.B,'reviewer',model),L=scopedMember(p1,slots.L,'lead',model);
  const PM=scopedMember(p1,slots.PM,'product',model),A3=scopedMember(p2,slots.A3,'author',model);
  const L2=scopedMember(p2,slots.L2,'lead',model);
  const members=[A,A2,B,L,PM,A3,L2];
  for(const field of ['id','sourceSlotId'])assert.equal(new Set(members.map(member=>member[field])).size,members.length);
  assert.equal(new Set(members.map(member=>member.revision.id)).size,members.length);
  assert.equal(new Set([A,A2,A3].map(member=>member.templateId)).size,1);
  assert.equal(new Set([A,A2,A3].map(member=>member.revision.sourceTemplateRevisionId)).size,1);
  assert.equal(new Set([A,A2,A3].map(member=>member.revision.config.name)).size,1);
  assert.deepEqual(A.revision.review,{kind:'required',reviewerInstanceId:B.id});
  for(const member of [A2,B,PM,L,A3,L2])assert.deepEqual(member.revision.review,{kind:'none'});
  assert.deepEqual([p1.leadInstanceId,p2.leadInstanceId],[L.id,L2.id]);
  assert.deepEqual(p1.ruleRevision.rules.roleDefaults,[{roleKey:'author',instanceId:A.id}]);
  assert.deepEqual(p1.ruleRevision.rules.rules,[]);
  assert.deepEqual(p2.ruleRevision.rules.rules,[]);
  return {A,A2,A3,B,L,L2,PM};
}

export function compareOrdinaryBaseline(before,after){
  for(const key of ['taskId','projectId','directoryId','cwd','editable','selection','nativeTurns','allItems','workRows','workflowOwned','ordinaryList'])
    assert.deepEqual(after[key],before[key],key);
  assert.equal(after.editable,true);
  assert.equal(after.workflowOwned,false);
  assert.deepEqual(after.workRows,[]);
  assert.equal(after.ordinaryList.length,1);
  return true;
}

export function c1OfflineControls(){
  const model={kind:'profile',profileId:randomUUID(),model:'synthetic-local-test',effort:'high'};
  const slot=(source)=>({slotId:randomUUID(),templateId:source?.templateId??randomUUID(),templateRevisionId:source?.templateRevisionId??randomUUID()});
  const A=slot(),slots={A,A2:slot(A),A3:slot(A),B:slot(),L:slot(),L2:slot(),PM:slot()};
  function team(lanes,keys){
    const projectId=randomUUID(),id=randomUUID(),members=lanes.map((lane,i)=>{
      const s=slots[lane],role=keys[i];
      return {id:randomUUID(),sourceSlotId:s.slotId,projectId,teamId:id,templateId:s.templateId,state:'active',
        revision:{id:randomUUID(),sourceTemplateRevisionId:s.templateRevisionId,
          config:{model,roleKeys:[role],name:role},review:{kind:'none'}}};
    });
    return {id,projectId,groupId:randomUUID(),leadInstanceId:members[lanes.indexOf('L')>=0?lanes.indexOf('L'):lanes.indexOf('L2')].id,
      ruleRevision:{id:randomUUID(),rules:{rules:[]}},members};
  }
  const p1=team(['A','A2','B','L','PM'],['author','author','reviewer','lead','product']);
  const p2=team(['A3','L2'],['author','lead']);
  p1.members[0].revision.review={kind:'required',reviewerInstanceId:p1.members[2].id};
  p1.ruleRevision.rules.roleDefaults=[{roleKey:'author',instanceId:p1.members[0].id}];
  verifyC1Teams(p1,p2,slots,model);
  const controls={
    wrongTemplateVersion:(x,y)=>{y.members[0].revision.sourceTemplateRevisionId=randomUUID();},
    p2AliasesP1:(x,y)=>{y.projectId=x.projectId;},
    sameInstance:(x,y)=>{y.members[0].id=x.members[0].id;},
    reviewerAlsoReviewed:x=>{x.members[2].revision.review={kind:'required',reviewerInstanceId:x.members[4].id};},
    a2Selected:x=>{x.ruleRevision.rules.roleDefaults[0].instanceId=x.members[1].id;},
    wrongReviewer:x=>{x.members[0].revision.review.reviewerInstanceId=x.members[1].id;}
  };
  for(const [label,mutate] of Object.entries(controls)){
    const x=structuredClone(p1),y=structuredClone(p2);mutate(x,y);
    assert.throws(()=>verifyC1Teams(x,y,slots,model),undefined,label);
  }
  const initial={taskId:randomUUID(),editable:true,workflowOwned:false,projectId:p2.projectId,directoryId:randomUUID(),cwd:'/synthetic/p2',
    selection:model,nativeTurns:['original'],allItems:['document'],ordinaryList:[randomUUID()],workRows:[]};
  compareOrdinaryBaseline(initial,structuredClone(initial));
  for(const extra of [{editable:false},{workflowOwned:true},{nativeTurns:[]},{allItems:['other']},{workRows:['new']}])
    assert.throws(()=>compareOrdinaryBaseline(initial,{...initial,...extra}));
  return {sameTemplatePositive:1,roleAndScopeNegatives:Object.keys(controls),ordinaryPreservationPositive:1,ordinaryNegatives:5};
}
