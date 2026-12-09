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
export const workStatus=r=>r.botFirst&&runStatus(r).startsWith('已完成')?'已交付':r.userAccepted?'已验收':runStatus(r).startsWith('已完成')?'待你验收':runStatus(r);
export const needsAttention=r=>!r.userAccepted&&(workStatus(r).includes('你')||runNeedsAttention(r));
export function workProgress(run){
 const nodes=allNodes(run),done=nodes.filter(n=>n.state==='passed').length;
 if(run.definition.botFirstV12){const tasks=nodes.filter(n=>workerKinds.has(n.kind)),gates=nodes.filter(n=>n.kind==='quality');return (runStatus(run).startsWith('已完成')?'合成已交付 · ':'')+'专业任务 '+tasks.filter(n=>n.state==='passed').length+'/'+tasks.length+' · 宿主适用门 '+gates.filter(n=>n.state==='passed').length+'/'+gates.length+'（非实际 QA 用例数）';}
 if(run.botFirst&&runStatus(run).startsWith('已完成'))return '团队已验收并交付 · '+done+'/'+nodes.length+' 项';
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
 if(event.kind==='clarification')return [msg(event.who==='user'?'user':'manager',event.who==='product'?run.configuration.members.find(m=>m.roleIds.includes('product'))?.id:run.managerId,event.text,{attachments:event.attachments,action:event.who==='user'?undefined:'查看负责人会话',managerSession:event.who!=='user'})];
 if(event.kind==='launch')return [msg('manager',run.managerId,'已受理目标，形成带依赖、分工和验收条件的本次计划；将按已通过预检的策略推进。')];
 if(event.kind==='note')return [msg('user',null,event.text)];
 if(event.kind==='manager-note')return [msg('manager',run.managerId,event.text)];
 if(event.kind==='review-exhausted')return [msg('manager',run.managerId,event.text,{action:'查看尝试'})];
 if(event.kind==='start'&&node&&actor){
  const h=attempt?.handoff;const sender=h?.senderId??run.managerId;
  return [msg('dispatch',sender,'@'+name(run,actor)+' 请处理「'+node.name+'」。'+(node.instructions??''),{key:base.key+':dispatch',handoff:h}),msg('ack',actor,'收到，开始处理「'+node.name+'」。',{key:base.key+':ack',action:'查看执行过程'})]
 }
 if(event.kind==='passed'&&node&&run.definition.botFirstV11&&node.id.startsWith('dual-check-')){
 const producer=findNode(run,node.id.slice('dual-check-'.length)),rev=findNode(run,'dual-review-'+producer?.id),a=memberFor(run,producer),b=memberFor(run,rev);
 return [msg('delivery',a,'@'+name(run,run.managerId)+' '+producer.name+' 已由 '+name(run,b)+' 独立复核当前版本并通过，正式交付。',{handoff:{type:producer.result?.artifactType,version:producer.result?.artifactVersion},nodeId:producer.id,attemptId:currentAttempt(producer)?.id,action:'查看成果'})];
 }
 if(event.kind==='passed'&&node&&actor&&workerKinds.has(node.kind))return [msg('delivery',actor,node.kind==='review'?'@'+name(run,memberFor(run,findNode(run,node.targetProducerId))??run.managerId)+' 当前版本独立复核通过，结论已登记。':run.definition.botFirstV11&&findNode(run,'dual-review-'+node.id)?'已提交「'+node.name+'」当前版本，等待指定 Bot 独立复核。':'已完成「'+node.name+'」，提交当前版本成果和证据。',{handoff:event.handoff,action:'查看成果'})];
 if(event.kind==='failed'&&node&&actor){
 const p=node.targetProducerId&&findNode(run,node.targetProducerId);const recipient=p?memberFor(run,p):run.managerId;
 return [msg('review',actor,'@'+name(run,recipient)+' '+(node.kind==='review'?'本轮独立评审未通过，'+(event.feedback?.reason??'请按评审标准补充并重新提交。'):'本次工作未通过，请根据失败记录处理。')+'（合成）',{action:'查看尝试'})]
 }
 if(event.kind==='rework'&&node&&run.definition.botFirstV11)return [msg('rework',actor,'收到复核反馈，我将按问题清单修改「'+node.name+'」并重新提交给指定复核 Bot。旧成果不作为当前通过依据。',{action:'查看记录'})];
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

// D11 product presentation: phase progress is aggregated from actual tasks and their hard checks.
export function workPlanPhases(nodes){
 const categories=[
 ['alignment','需求确认与交接',n=>n.id==='scope'||n.id==='repro'||/clarify|align|brief/.test(n.id)],
 ['design','技术方案与准备',n=>n.id==='design'||n.id==='test-plan'||['design-review','design-gate','coverage','coverage-gate'].includes(n.id)||n.id.includes('dual-review-design')||n.id.includes('dual-check-design')],
 ['development','功能实现',n=>n.id==='work'||['implementation-review','implementation-gate','document','document-review','document-gate','query'].includes(n.id)||n.phaseId==='development'||n.id.includes('slice-')||n.id.includes('dual-review-work')||n.id.includes('dual-check-work')||n.kind==='group'||n.id==='tiny-change'],
 ['integration','成果集成',n=>n.kind==='integrate'||n.id.includes('dual-review-integrate')||n.id.includes('dual-check-integrate')],
 ['validation','测试与验收',n=>n.kind==='review'||n.kind==='quality'||n.roleId==='tester'||n.id.includes('test')],
 ['delivery','交付汇报',n=>n.kind==='delivery'||n.id.includes('deliver')],
 ];
 const groups=categories.map(([id,name])=>({id,name,nodes:[]}));
 const other={id:'other',name:'专业工作',nodes:[]};
 for(const n of nodes){const i=categories.findIndex(([, ,matches])=>matches(n));(i<0?other:groups[i]).nodes.push(n)}
 return [...groups.filter(x=>x.id!=='delivery'),other,groups.find(x=>x.id==='delivery')].filter(x=>x.nodes.length);
}
export function planPhaseState(phase){
 const nodes=phase.nodes;
 if(nodes.every(n=>n.state==='passed'))return '已完成';
 if(nodes.some(n=>['failed','unknown','waiting'].includes(n.state)))return '待处理';
 if(nodes.some(n=>['running','queued','stale','passed'].includes(n.state)))return '进行中';
 return '未开始';
}
