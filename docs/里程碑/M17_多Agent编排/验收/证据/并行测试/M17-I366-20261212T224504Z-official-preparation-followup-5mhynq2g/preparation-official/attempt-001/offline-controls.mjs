import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {correctNative,nativeTurnSql,rowsToEvents,verifyJob,verifyPeerExchange,verifySummary,workEventsSql} from './actual-preparation.mjs';
import {assertCandidatePack} from './candidate-binding.mjs';
import {sameWorkReply,summarize} from './peer-scenario.mjs';

const id=randomUUID;
const hash=text=>createHash('sha256').update(text).digest('hex');
export async function verifyOffline(root,source){
  for(const input of ['/private/tmp/willyou-ordered-base-build.4czt_dhr',join(root,'wrong'),join(root,'..','outside')])
    assert.throws(()=>assertCandidatePack('--verify-package','f'.repeat(64),input),/reserved/);
  assert.throws(()=>assertCandidatePack('--offline','f'.repeat(64)));
  const ctx={work:{id:id(),requirement:{id:id(),digest:hash('fixture exact')}},
    profileId:id(),leadTask:id(),lead:{id:id(),rev:id()},pm:{id:id(),rev:id(),role:'product',template:'requirements',name:'产品经理'},
    peer:{id:id(),rev:id(),role:'architect',template:'prototype',name:'主架构师'},views:[]};
  const auth=(member,taskId,turnId=id())=>({taskId,runId:id(),turnId,memberId:member.id,memberRevisionId:member.rev,bindingId:id()});
  const lead=auth(ctx.lead,ctx.leadTask);
  const create=(member)=>{
    const source=auth(member,id()),requestId=id(),versionId=id(),rendered='只显示给当前拥有者。保留 7 天。';
    const material={source,workId:ctx.work.id,requestId,handoffDigest:hash(member.name),versionId,content:{digest:hash(rendered)}};
    const job={source:lead,turnId:source.turnId,workId:ctx.work.id,memberId:member.id,memberRevisionId:member.rev,roleKey:member.role,
      template:member.template,requirementRevisionId:ctx.work.requirement.id,requirementDigest:ctx.work.requirement.digest,requestId,
      handoff:{digest:material.handoffDigest},qualification:hash('verified'),taskId:source.taskId};
    const view={requestId,taskId:source.taskId,memberName:member.name,requirementRevisionId:ctx.work.requirement.id,template:member.template,
      state:'submitted',result:{versionId,digest:material.content.digest,markdown:rendered}};
    const claim={workId:ctx.work.id,taskId:job.taskId,memberId:member.id,revisionId:member.rev,methods:[]};
    return {job,material,view,directory:{cause:job.taskId,data:{claim,claimDigest:hash('registered directory')}}};
  };
  const p=create(ctx.pm),r=create(ctx.peer);
  ctx.views=[p.view,r.view];
  ctx.events={directories:[p.directory,r.directory]};
  const fact=(s,kind,key)=>({task:s.taskId,turn:s.turnId,run:s.runId,nativeTurn:id(),status:'completed',sourceKind:kind,inputKey:key,
    driver:'codex-app-server',profile:ctx.profileId,admission:id(),admissionState:'released',member:s.memberId,work:ctx.work.id,workRun:null,resourceKind:'private-documents'});
  const all=new Map([[nativeTurnSql(ctx.leadTask,lead.turnId),[fact(lead,'user','new real reply fixture')]],
    [nativeTurnSql(p.job.taskId,p.job.turnId),[fact(p.material.source,'system','preparation-materials:'+p.job.requestId)]],
    [nativeTurnSql(r.job.taskId,r.job.turnId),[fact(r.material.source,'system','preparation-materials:'+r.job.requestId)]]]);
  const read=query=>all.get(query)??[];
  const validate=item=>verifyJob({data:item.job,cause:item.job.requestId},{data:item.material,cause:item.job.requestId},
    ctx,item===p?ctx.pm:ctx.peer,read,false);
  const P=validate(p),R=validate(r);
  const note=(kind,source,target,material=null)=>({kind,requestId:id(),source:source.material.source,sourceRequestId:source.job.requestId,
    targetRequestId:target.job.requestId,workId:ctx.work.id,notificationTurnId:id(),material,text:'专业环节真实说明的受控样例'});
  const question=note('question',p,r),answer=note('answer',r,p),handoff=note('handoff',p,r,{versionId:p.material.versionId,digest:p.material.content.digest});
  answer.source={...answer.source,turnId:question.notificationTurnId,runId:id()};
  answer.replyTo=question.requestId;
  const record=(n,item,s)=>all.set(nativeTurnSql(item.job.taskId,n.notificationTurnId),
    [fact(s,'notification','preparation-note:'+n.requestId)]);
  record(question,r,answer.source);
  record(answer,p,auth(ctx.pm,p.job.taskId,answer.notificationTurnId));
  record(handoff,r,auth(ctx.peer,r.job.taskId,handoff.notificationTurnId));
  const exchange={notes:[question,answer,handoff].map(data=>({data}))};
  const yes=verifyPeerExchange(exchange,P,R,ctx,read);
  assert.equal(yes.handoff.material.versionId,p.material.versionId);
  for(const mutate of [
    e=>{e.notes[1].data.replyTo=id();},
    e=>{e.notes[2].data.material.versionId=id();},
    e=>{e.notes[2].data.targetRequestId=p.job.requestId;},
    e=>{e.notes[0].data.source.memberId=ctx.lead.id;},
    e=>{e.notes[1].data.source.runId=id();},
  ]){
    const wrong=structuredClone(exchange);mutate(wrong);assert.throws(()=>verifyPeerExchange(wrong,P,R,ctx,read));
  }
  const beforeWork={...ctx.work,requirement:{...ctx.work.requirement,title:'提醒',number:1,attachments:[{name:'原附件'}]}},
    ready={...beforeWork,state:'draft',confirmation:null,run:null,requirement:{...beforeWork.requirement,
      id:id(),number:2,digest:hash('summary'),acceptanceCriteria:[{description:'第八天看不到旧提醒的已读记录。'}],markdown:'原所有者可见，保留 7 天。'}};
  const materials=[p.material,r.material].map(m=>({versionId:m.versionId,digest:m.content.digest}));
  for(const v of ctx.views)v.summaryRevisions=[ready.requirement.id];
  const row={cause:ready.requirement.id,data:{previousRevisionId:beforeWork.requirement.id,digest:ready.requirement.digest,preparation:{source:lead,materials}}};
  verifySummary(row,ready,beforeWork,[P,R],ctx,read);
  for(const wrong of [{...ready,confirmation:id()},{...ready,run:{id:id()}},
    {...ready,requirement:{...ready.requirement,attachments:[]}}]){
    assert.throws(()=>verifySummary(row,wrong,beforeWork,[P,R],ctx,read));
  }
  assert.throws(()=>verifySummary(row,ready,beforeWork,[P],ctx,read));
  const deny={...all.get(nativeTurnSql(P.job.taskId,P.job.turnId))[0],workRun:id()};
  assert.throws(()=>correctNative(deny,{taskId:P.job.taskId,turnId:P.job.turnId,kind:'system',key:'preparation-materials:'+P.job.requestId,
    profileId:ctx.profileId,memberId:ctx.pm.id,workId:ctx.work.id}));
  assert.throws(()=>workEventsSql('outside'));
  assert.throws(()=>nativeTurnSql(id(),'outside'));
  assert.throws(()=>rowsToEvents([{seq:2,kind:'requirement-revised',data:'{}'},{seq:1,kind:'requirement-revised',data:'{}'}]));
  for(const [rel,terms] of [
    ['src/main/core/bots/preparation-materials.ts',['preparation-materials-assigned','preparation-materials-submitted','preparation-note-sent','尚有待答复的专业补问']],
    ['src/main/core/bots/host-tools.ts',['wy_work_prepare_materials','wy_work_prepare_confirmation','wy_work_preparation_note','wy_work_submit_materials']],
    ['src/renderer/features/bots/work-group.tsx',['preparationMaterials(scope)','查看准备会话','原件摘要','需求确认稿']],
    ['src/main/index.ts',["'bot-private-leads'"]],
  ]){
    const text=readFileSync(join(source,rel),'utf8');
    assert(terms.every(t=>text.includes(t)),rel);
  }
  assert(sameWorkReply(true).includes('handoff')&&!sameWorkReply(false).includes('handoff'));
  assert(summarize.includes('待确认稿'));
  const rows=JSON.parse(readFileSync(join(source,'drizzle/meta/_journal.json'),'utf8')).entries;
  const schema=rows.map(x=>readFileSync(join(source,'drizzle',x.tag+'.sql'),'utf8')).join('\n');
  const env={PATH:'/usr/bin:/bin',HOME:join(root,'offline-home'),TMPDIR:join(root,'offline-tmp')};
  execFileSync('/usr/bin/sqlite3',['-bail',':memory:'],{input:schema+'\n'+workEventsSql(ctx.work.id)+';\n'+nativeTurnSql(p.job.taskId,p.job.turnId)+';',
    encoding:'utf8',env,timeout:6000});
  return {candidateManifestMatched:true,sqliteMigrations:rows.length,readonlyQueryControls:2,
    preciseAssignmentsPositive:2,peerQuestionAnswerAndHandoffPositive:1,peerNegativeControls:5,unconfirmedSummaryPositive:1,summaryNegatives:4,
    guardedInvalidSqlAndReceiptControls:4,oldOrOutsidePackageRootDenials:3,possiblePmOnlyBranch:true};
}
