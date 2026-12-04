// D09 synthetic projection only. Group chat and work log are derived from one authoritative Run.
import {allNodes,findNode,executionFor,runStatus,runNeedsAttention,currentAttempt,addNote} from './m17-model.mjs';
import {workerKinds} from './m17-fixtures.mjs';
export const groupIntent=text=>{
 const t=text.trim();
 if(!t)return 'clarify';
 // Synthetic conservative intent recognition; a conversation, negative instruction or ambiguous
 // request does not authorize execution. No natural-language classifier claim in the prototype.
 if(/^(?:先|暂时|暂且|现在|目前)?(?:不要|别|不必|无需|停止|暂停|暂缓|先缓|取消|不执行|不开始|先讨论|只讨论|仅讨论|只是讨论)/.test(t)||/先不要执行|暂时不要执行|我再确认|还没确认|等我确认后/.test(t))return 'clarify';
 if(/[？?]$|^(你好|在吗|你是谁|有哪些成员|进度如何|现在.*进度|现在.*进展|怎么样|谢谢)/.test(t))return 'chat';
 if(/^\d+$/.test(t)||t.length<3||/^(帮我)?(优化|处理|修改|看看|做一下)(一下|这个|那个)?[。！!]*$/.test(t)||/^(刚才|之前|那个|这个)(?!.*[工作任务])/.test(t))return 'clarify';
 return /优化|修复|新增|实现|完成|重构|整理|编写|撰写|生成|总结|查询|统计|查看|梳理|分析|设计|调研|测试|评审|验证|修改|调整|更改|将|把|创建|制作|准备|更新|处理|开发|审校/.test(t)?'work':'clarify';
};
export function linkedWorks(projectId,teamId,tasks,runs){
 return tasks.filter(t=>t.projectId===projectId&&t.runId&&runs.some(r=>r.id===t.runId&&r.teamId===teamId)).map(t=>({...t,run:runs.find(r=>r.id===t.runId)}))
}
export const workStatus=r=>r.userAccepted?'已验收':runStatus(r).startsWith('已完成')?'待你验收':runStatus(r);
export const needsAttention=r=>!r.userAccepted&&(workStatus(r).includes('你')||runNeedsAttention(r));
export function workProgress(run){
 const nodes=allNodes(run),done=nodes.filter(n=>n.state==='passed').length;
 if(run.userAccepted)return '已验收 · '+done+'/'+nodes.length+' 项';
 if(run.mode==='固定工作流')return run.nodes.filter(n=>n.state==='passed').length+'/'+run.nodes.length+' 阶段';
 const active=nodes.find(n=>n.state==='waiting')??nodes.find(n=>n.state==='unknown')??nodes.find(n=>n.state==='failed')??nodes.find(n=>n.state==='running');
 return (active?active.name+' · '+({waiting:'待确认',unknown:'待核实',failed:'待处理',running:'执行中'}[active.state]??'')+' · ':'')+done+'/'+nodes.length+' 项（当前计划）';
}
const name=(run,id)=>run.configuration.members.find(m=>m.id===id)?.name??'负责人';
const memberFor=(run,node)=>node&&executionFor(run,node)?.binding?.memberId;
export function groupEventMessages(run,event,index=0){
 const node=findNode(run,event.nodeId)||run.archivedTickets?.find(t=>t.id===event.nodeId),actor=memberFor(run,node),attempt=node?.attempts?.find(a=>a.id===event.attemptId);
 const base={workId:run.taskId,runId:run.id,nodeId:node?.id,attemptId:event.attemptId,at:event.at??0,key:run.id+':'+index};
 const msg=(type,memberId,text,more={})=>({...base,type,memberId,text,...more});
 if(event.kind==='launch')return [msg('manager',run.managerId,'已受理目标，形成带依赖、分工和验收条件的本次计划；将按已通过预检的策略推进。')];
 if(event.kind==='note')return [msg('user',null,event.text)];
 if(event.kind==='manager-note')return [msg('manager',run.managerId,event.text)];
 if(event.kind==='start'&&node&&actor){
  const h=attempt?.handoff;const sender=h?.senderId??run.managerId;
  return [msg('dispatch',sender,'@'+name(run,actor)+' 请处理「'+node.name+'」。'+(node.instructions??''),{key:base.key+':dispatch',handoff:h}),msg('ack',actor,'收到，开始处理「'+node.name+'」。',{key:base.key+':ack',action:'查看执行过程'})]
 }
 if(event.kind==='passed'&&node&&actor&&workerKinds.has(node.kind))return [msg('delivery',actor,node.kind==='review'?'独立复核通过，结论已登记。':'已完成「'+node.name+'」，提交当前版本成果和证据。',{handoff:event.handoff,action:'查看成果'})];
 if(event.kind==='failed'&&node&&actor){
 const p=node.targetProducerId&&findNode(run,node.targetProducerId);const recipient=p?memberFor(run,p):run.managerId;
 return [msg('review',actor,'@'+name(run,recipient)+' '+(node.kind==='review'?'本轮独立评审未通过，'+(event.feedback?.reason??'请按评审标准补充并重新提交。'):'本次工作未通过，请根据失败记录处理。')+'（合成）',{action:'查看尝试'})]
 }
 if(event.kind==='rework'&&node)return [msg('rework',run.managerId,'@'+name(run,actor)+' 根据本次反馈返工「'+node.name+'」，旧证据已失效，完成后重新核验。',{action:'查看记录'})];
 if(['question','plan','unknown','reconcile','pause','resume','stop','retry'].includes(event.kind))return [msg('system',null,event.text,{action:node?'查看详情':undefined})];
 if(event.kind==='passed'&&node)return [msg('system',null,node.name+' · '+event.text,{handoff:event.handoff,action:'查看证据'})];
 return [];
}
// Each attempt has its own sample output, never a live tool result or a copied unrelated M14 fixture.
export function syntheticWorkLog(node,attempt){
 if(!attempt?.sessionId)return {entries:[],lines:[]};
 const completed=['passed','failed'].includes(attempt.status),base=attempt.id;
 const entries=[{id:base+'-input',kind:'read',path:'冻结输入 · '+(attempt.inputArtifactRefs?.map(x=>x.artifactType).join('、')||'本次目标'),output:(attempt.inputRefs??[]).join('\n')},{id:base+'-method',kind:'tool',name:attempt.skillPlan?.primary??'项目约定方法'}];
 if(completed){
 entries.push({id:base+'-verify',kind:'command',cmd:'[演示] validate-artifact --current-version',output:'合成校验记录：'+(attempt.result?.status==='passed'?'当前产物登记通过':'未通过；需检查当前证据')+'\n未实际调用工具。',exit:attempt.status==='passed'?0:1});
 if(attempt.result?.artifactVersion)entries.push({id:base+'-artifact',kind:'read',path:attempt.result.artifactType??node.name,output:'合成产物引用：'+attempt.result.artifactVersion});
 }
 return {entries,lines:completed?[attempt.status==='passed'?'已提交当前合成结果。':'合成本次结果未通过。']:[]};
}

export function addGroupNote(input,text){
 const run=addNote(input,text);
 if(run===input)return input;
 run.events.push({at:Date.now(),kind:'manager-note',nodeId:null,text:'收到，已把补充说明关联到本项工作。若需要改变冻结范围或权限，将按决策与返工规则处理。'});
 return run;
}
