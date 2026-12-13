import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export const question='只核对这一条普通群问题：本次代号是「青灯七」吗？请原样说出代号。暂时没有新工作，也无需修改任何文件。';
export const first={title:'I366 W1 项目提醒卡片需求澄清',text:'I366 W1 项目提醒卡片需求澄清\n希望以后增加一个项目提醒卡片。先核参考资料，再向我问一个仍需决定的业务问题。此时只做需求澄清，验收条件待讨论，不启动研发或修改项目。'};
export const second={title:'I366 W2 独立标签说明需求澄清',text:'I366 W2 独立标签说明需求澄清\n这是另一个独立目标：为项目标签提供说明。请先回复一个需澄清的业务边界，保持未确认。不要修改项目或启动正式研发。'};
export const clarification='W1 补充：提醒只有项目拥有者可见，是否保留已读记录仍待我决定。请先理解该范围并提出必要的业务问题。验收和最终确认还未完成。';
export const dialogText='取消此未受理 Work？原需求和历史会保留。';

export function assertDialogPrompt(prompt,trusted,actualOwner,expectedOwner){
  assert.equal(prompt?.type,'confirm');assert.equal(prompt.message,dialogText);assert.equal(prompt.url,trusted);
  assert.deepEqual(actualOwner,expectedOwner);
}
export function assertMessageOwner(item,lead,{kind,text,workId=null}){
  assert.equal(item.kind,kind);assert.equal(item.text,text);assert.equal(item.workId,workId);
  assert.deepEqual([item.recipient.id,item.recipient.revisionId,item.recipient.name],[lead.id,lead.revision.id,'研发经理']);
  assert(item.id&&item.requestId&&item.taskId&&item.turnId);
  assert.equal(item.turnState,'completed');
  assert(item.reply?.itemId&&item.reply.text.trim());
}
export function assertIndependentWorkRecords({qb,w1,w2,m1,m2,manager,groupId,directoryId,attach}){
  for(const item of [qb,m1,m2])assert(item.id&&item.taskId&&item.turnId);
  assert.equal(new Set([qb.taskId,m1.taskId,m2.taskId]).size,3);
  assert.equal(new Set([qb.turnId,m1.turnId,m2.turnId]).size,3);
  assert.equal(new Set([qb.requestId,m1.requestId,m2.requestId]).size,3);
  assert.notEqual(w1.id,w2.id);
  assertMessageOwner(qb,manager,{kind:'question',text:question});
  assertMessageOwner(m1,manager,{kind:'goal',text:first.text,workId:w1.id});
  assertMessageOwner(m2,manager,{kind:'goal',text:second.text,workId:w2.id});
  for(const [record,item,goal] of [[w1,m1,first],[w2,m2,second]]){
    assert.deepEqual(record.origin,{kind:'group',groupId});
    assert.equal(record.directoryId,directoryId);
    assert.equal(record.state,'draft');
    assert.equal(record.confirmation,null);
    assert.equal(record.run,null);
    assert.deepEqual([record.requirement.id,record.requirement.title,record.requirement.markdown],
      [item.initialRevisionId,goal.title,goal.text]);
    assert.deepEqual(record.requirement.acceptanceCriteria,[]);
  }
  assert.deepEqual(w1.requirement.attachments.map(a=>[a.name,a.content.digest]),[[attach.name,attach.sha]]);
  assert.deepEqual(w2.requirement.attachments,[]);
  return true;
}
export function offlineLeadControls(){
  const ids=()=>randomUUID();
  const manager={id:ids(),revision:{id:ids()}},groupId=ids(),directoryId=ids();
  const mk=(kind,text,workId)=>({kind,text,workId,id:ids(),requestId:ids(),taskId:ids(),turnId:ids(),initialRevisionId:ids(),turnState:'completed',
    recipient:{id:manager.id,revisionId:manager.revision.id,name:'研发经理'},reply:{itemId:ids(),text:'真实输入的合成离线对照'}});
  const w=(item,goal,attachments=[])=>({id:item.workId,origin:{kind:'group',groupId},directoryId,state:'draft',confirmation:null,run:null,
    requirement:{id:item.initialRevisionId,title:goal.title,markdown:goal.text,acceptanceCriteria:[],attachments}});
  const qb=mk('question',question,null),m1=mk('goal',first.text,ids()),m2=mk('goal',second.text,ids());
  const attach={name:'w1-reference.md',sha:'a'.repeat(64)};
  const good={manager,groupId,directoryId,qb,m1,m2,w1:w(m1,first,[{name:attach.name,content:{digest:attach.sha}}]),w2:w(m2,second),attach};
  assertIndependentWorkRecords(good);
  const bad=[
    v=>v.qb.workId=v.w1.id,v=>v.m2.taskId=v.m1.taskId,v=>v.m2.turnId=v.m1.turnId,
    v=>v.m1.recipient.id=ids(),v=>v.m1.recipient.revisionId=ids(),v=>v.w1.requirement.attachments[0].content.digest='b'.repeat(64),
    v=>v.w2.run={id:ids()},v=>v.w2.confirmation={},v=>v.w2.directoryId=ids(),v=>v.m1.turnState='unknown',
  ];
  for(const change of bad){const x=structuredClone(good);change(x);assert.throws(()=>assertIndependentWorkRecords(x));}
  const own={pid:32867,target:ids()},expected={type:'confirm',message:dialogText,url:'file:///private/synthetic'};
  assertDialogPrompt(expected,expected.url,own,own);
  for(const candidate of [{...expected,type:'prompt'},{...expected,url:'file:///other'},{...expected,message:'other'}])
    assert.throws(()=>assertDialogPrompt(candidate,expected.url,own,own));
  assert.throws(()=>assertDialogPrompt(expected,expected.url,own,{...own,pid:1234}));
  return {completeScenarios:1,negativeScenarios:bad.length,dialogAllow:1,dialogDenied:4};
}
