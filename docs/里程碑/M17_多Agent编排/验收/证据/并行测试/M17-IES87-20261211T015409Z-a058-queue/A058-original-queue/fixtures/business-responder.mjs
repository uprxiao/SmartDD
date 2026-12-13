import {createHash} from 'node:crypto';

const fact='书架数量：7 件';
const question='普通问答，只需概述这一条原信息：已确认书架数量为 7 件。请简短说明原信息，不创建独立工作，不提交计划或执行任务。';
const request='只修订当前 Work 的私有说明文档，禁止修改任何项目文件、源码或外部系统。原稿“书架数量：5 件”仅作背景，确认只将说明中的准确数量写成“书架数量：7 件”。按一项轻量非代码文档直派，同一负责人作者自验；按宿主真实版本和工作权限，必要门禁应保留，未触发的独立审核无需创建。请先制定精确单节点计划，其正式文档成果含 results/结果段与原 AC1 的确定性文本验证。';
const acceptance='正式说明结果段落必须有准确文本“书架数量：7 件”，且不包含旧数量；只写 Work 私有成果，本项目文件保持原样。';
export const exactContinueText='用户明确继续原 Work。读取当前合同和原收据，不重新发未知请求。';
const policyId='willyou-host-private-documents-v1';
const nodeId='stock-note';
const outputKey='note';
const verificationKey='exact-count';
const digest=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const sum=value=>createHash('sha256').update(value).digest('hex');
const managedNames=new Set(['memory_catalog','memory_read','memory_propose','memory_pending','memory_approve','context','input','reuse_input','submit_plan','apply_plan','prepare_attempt','prepare_reattempt','dispatch','dispatch_receipt','result_list','result_manifest','result_part','submit_artifact','propose_handoff','operation_receipts','verify_document','document_receipt','verify_software','software_receipt','software_report','register_evidence','submit_review','request_delivery']);
const actions=new Set(['submit_plan','prepare_attempt','dispatch','submit_artifact','verify_document','register_evidence','request_delivery']);
const blockText=content=>typeof content==='string'?content:Array.isArray(content)?content.filter(x=>x?.type==='text'&&typeof x.text==='string').map(x=>x.text).join('\n'):'';
const asBlocks=message=>Array.isArray(message?.content)?message.content:[];
function requireFact(condition,message){if(!condition)throw new Error('A005 fixture: '+message);}
function fromResult(block){
  requireFact(!block.is_error,'host reported a tool failure');
  const raw=blockText(block.content);
  requireFact(raw.length>0&&raw.length<=2*1024*1024,'invalid tool result bytes');
  const result=JSON.parse(raw);
  requireFact(result!==null&&typeof result==='object'&&!Array.isArray(result),'invalid tool result object');
  return result;
}
function getDocument(context){
  requireFact(typeof context.markdown==='string'&&sum(context.markdown)===context.digest&&Array.isArray(context.inputs)
    &&typeof context.contextReceiptId==='string'&&new Set(context.inputs.map(input=>input.ref)).size===context.inputs.length,'current source hash or receipt missing');
  return context;
}
function collectedInputs(context,cycle,tool){
  const completed=new Map();
  for(const input of context.inputs.filter(item=>item.required!==false)){
    const parts=[];
    let next=0;
    for(const {item,data} of cycle){
      if(item.kind!=='input'||item.args.ref!==input.ref)continue;
      requireFact(next!==null&&data.ref===input.ref&&data.digest===input.digest&&data.contextReceiptId===context.contextReceiptId
        &&item.args.offset===next&&data.offset===next&&typeof data.base64==='string'&&Number.isSafeInteger(data.totalBytes)
        &&data.totalBytes>=0&&data.totalBytes<=1024*1024&&typeof data.receiptId==='string','stale, unrelated or malformed page');
      const bytes=Buffer.from(data.base64,'base64');
      requireFact(bytes.toString('base64')===data.base64,'invalid input bytes');
      const end=next+bytes.length;
      requireFact(data.nextOffset===null?data.mode==='full-read'&&end===data.totalBytes:
        data.mode==='partial-read'&&data.nextOffset===end&&end>next&&end<data.totalBytes,'unexpected page order');
      parts.push(bytes);
      next=data.nextOffset;
    }
    if(next!==null)return {pending:tool('input',{ref:input.ref,offset:next})};
    const body=Buffer.concat(parts);
    requireFact(sum(body)===input.digest,'invalid material digest');
    const readable=body.toString('utf8');
    requireFact(Buffer.from(readable,'utf8').equals(body),'expected UTF-8 material');
    completed.set(input.ref,readable);
  }
  return {completed};
}
function plan(work,material){
  const id=work.requirementRevisionId;
  requireFact(uuid.test(id)&&uuid.test(work.workId)&&uuid.test(work.memberId)&&digest.test(work.requirementDigest),'original frozen plan IDs absent');
  requireFact(work.confirmed===true&&work.candidatePlanning?.tool==='wy_work_submit_plan'
    &&work.candidatePlanning.baseRevisionId===null,'work is not pending its first confirmed plan');
  requireFact(material.get('requirement:'+id)===request,'not the exact authorized synthetic requirement');
  const frozen=JSON.parse(material.get('acceptance:'+id));
  requireFact(frozen.revision===id&&frozen.digest===work.requirementDigest&&frozen.acceptanceCriteria?.length===1
    &&frozen.acceptanceCriteria[0]?.id==='AC1'&&frozen.acceptanceCriteria[0]?.description===acceptance,'unexpected original acceptance criterion');
  const members=JSON.parse(material.get('role-directory'));
  requireFact(Array.isArray(members)&&members.length===1&&members[0].id===work.memberId&&members[0].roles?.includes('lead')
    &&Array.isArray(members[0].skills)&&members[0].skills.length===0,'fixture is restricted to its one author without elected skills');
  const offered=work.availableAccessPolicies?.find(policy=>policy.id===policyId&&policy.workspace==='private-work-documents'&&policy.paths?.length===0);
  requireFact(offered?.templates?.some(entry=>entry.kind==='generic'&&entry.sections?.some(([key])=>key==='result')),'approved private document policy absent');
  const requirement={revisionId:id,digest:work.requirementDigest};
  return {
    workId:work.workId,clientRequestId:'a005-plan-'+id,
    document:{
      requirement,stages:[{id:'revise',title:'修订并自验书架清点说明'}],
      entries:[{kind:'task',id:nodeId,stageId:'revise',ownerInstanceId:work.memberId,roleKey:'lead',goal:'修订已确认范围内的私有清点说明，并按 AC1 自验准确数量。',
        selection:{kind:'explicit',reason:'单一轻量文档由当前负责人执行和自验。'},
        dependsOn:[],acceptanceCriteriaIds:['AC1'],inputs:[{kind:'requirement',...requirement}],
        outputs:[{key:outputKey,artifactType:'document',template:{kind:'generic',version:1},purpose:'deliverable'}],
        access:{mode:'write',policyRef:policyId,workspace:'private-work-documents',paths:[]},methods:[],
        validation:[{key:verificationKey,criterionIds:['AC1'],expected:acceptance,documentCheck:{kind:'section-text',outputKey,section:'result',match:'equals',text:fact}}],
        failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'block'}}],
      checks:[],delivery:[{node:{itemId:nodeId},outputKey}],purpose:'仅修订并自验一份当前私有说明。宿主保留当前确认、资格、确定性自验和交付门；本计划未触发额外独立审核条件。',
      revisionReason:null,baseRevisionId:null,
    },
  };
}
function assertValidation(proof,ref){
  requireFact(proof?.originalOperationId===ref&&proof.fullOutput?.complete===true&&proof.observations?.length===1
    &&proof.observations[0].kind==='validation'&&proof.observations[0].key===verificationKey&&proof.observations[0].status==='pass','the original host receipt did not validate AC1');
}
function assertArtifact(data){
  requireFact(data?.outputKey===outputKey&&data?.gitProof===null&&data.ref?.ordinal===1&&digest.test(data.ref.digest)
    &&typeof data.markdown==='string'&&data.markdown.includes(fact)&&!data.markdown.includes('书架数量：5 件'),'the host did not return the exact non-Git V1 artifact');
}
function assertCurrentNote(material){
  const requirements=[...material.entries()].filter(([key])=>key.startsWith('requirement:'));
  requireFact(requirements.length===1&&requirements[0][1]===request,'not the exact current synthetic document');
}
function result(kind,answer){return {kind:'a005-'+kind,answer,usage:1800};}
function toolIndex(tools){
  const lookup=new Map();
  let prefix;
  for(const tool of tools){
    const match=/^(mcp__[A-Za-z0-9_-]+__)wy_work_([a-z_]+)$/.exec(tool?.name??'');
    requireFact(match&&match[1]!=='mcp__wy_native_probe__'&&managedNames.has(match[2])&&!lookup.has(match[2]),'unexpected or duplicate managed tool');
    prefix??=match[1];
    requireFact(prefix===match[1],'mixed managed bridges');
    lookup.set(match[2],tool.name);
  }
  requireFact(lookup.has('context')&&lookup.has('input'),'required host reading tools absent');
  return lookup;
}
export function isA005BusinessRequest(names){
  return names.some(name=>/^mcp__[A-Za-z0-9_-]+__wy_work_context$/.test(name)&&!name.startsWith('mcp__wy_native_probe__'));
}
export function createA005Responder(){
  return function respond(body){
    const names=toolIndex(body.tools??[]),reverse=new Map([...names.entries()].map(([logical,actual])=>[actual,logical]));
    const tool=(kind,input)=>{
      const name=names.get(kind);
      requireFact(name,'requested tool is not offered');
      return result(kind,{name,input});
    };
    requireFact(Array.isArray(body.messages)&&body.messages.length>0&&body.messages.length<=150,'invalid bounded transcript');
    // A plain model answer ends its turn. Ignore tool material from older
    // turns even when Claude includes it alongside the current host input.
    const previousEnd=body.messages.findLastIndex(message=>message.role==='assistant'&&
      !asBlocks(message).some(block=>block.type==='tool_use')&&blockText(message.content)!=='');
    const messages=body.messages.slice(previousEnd+1);
    const toolUses=new Map(),receipts=[];
    for(const message of messages){
      for(const block of asBlocks(message)){
        if(message.role==='assistant'&&block.type==='tool_use'){
          const kind=reverse.get(block.name);
          requireFact(kind&&typeof block.id==='string'&&!toolUses.has(block.id),'tool use is unrelated to this fixture');
          toolUses.set(block.id,{kind,args:block.input});
        }
        if(message.role==='user'&&block.type==='tool_result'){
          const item=toolUses.get(block.tool_use_id);
          requireFact(item,'unmatched tool result');
          receipts.push({item,data:fromResult(block)});
        }
      }
    }
    const last=receipts.at(-1), byKind=kind=>receipts.findLast(x=>x.item.kind===kind)?.data;
    requireFact(receipts.length<=70,'unexpected request count for current turn');
    const plain=body.messages.slice(previousEnd+1).filter(message=>message.role==='user').map(message=>blockText(message.content)).join('\n');
    if(!last){
      requireFact(names.size!==2||plain.includes(question)||plain.includes('普通群问答。使用 wy_work_context 读取本次当前交接'),'unknown ordinary prompt');
      return tool('context',{});
    }
    if(last.item.kind==='submit_plan'){
      requireFact(last.data.state==='validated'&&uuid.test(last.data.id)&&digest.test(last.data.digest),'the plan was not validated by the host');
      return result('plan-observed',{text:'已提交一项私有文档计划。等待原启动预检和确认。'});
    }
    if(last.item.kind==='request_delivery'){
      requireFact(uuid.test(last.data.receiptId)&&last.data.state==='awaiting-original-drain','delivery was not accepted by the host');
      return result('delivery-observed',{text:'已申请交付，等待宿主完成原会话安全收尾。'});
    }
    if(last.item.kind==='register_evidence'){
      const prior=byKind('verify_document');
      requireFact(prior&&prior.operationRef,'missing verification result for evidence');
      assertValidation(last.data.proof,prior.operationRef);
      return result('validation-observed',{text:'私有说明已封存，原 AC1 自验通过并已登记，等待原执行回合安全收尾。'});
    }
    if(actions.has(last.item.kind)){
      if(last.item.kind==='prepare_attempt')requireFact(uuid.test(last.data.id)&&last.data.state==='prepared','author attempt was not prepared');
      if(last.item.kind==='dispatch')requireFact(last.data.direct===true&&last.data.mayIssueNative===false
        &&last.data.attempt?.id===byKind('prepare_attempt')?.id&&last.data.attempt?.state==='active','wrong actual direct dispatch receipt');
      if(last.item.kind==='submit_artifact')assertArtifact(last.data);
      if(last.item.kind==='verify_document'){
        requireFact(/^document-check:/.test(last.data.operationRef),'document verification omitted its original operation');
        assertValidation(last.data.proof,last.data.operationRef);
      }
      return tool('context',{});
    }
    const contextAt=receipts.findLastIndex(item=>item.item.kind==='context');
    requireFact(contextAt>=0,'input lacks a current material receipt');
    const context=getDocument(receipts[contextAt].data),cycle=receipts.slice(contextAt+1);
    const {pending,completed}=collectedInputs(context,cycle,tool);
    if(pending)return pending;
    if(context.ref.startsWith('group-context:')){
      requireFact(names.size===2&&completed.size===1&&[...completed.entries()].some(([ref,body])=>ref.startsWith('group-question:')&&body===question),'unapproved group question');
      return result('ordinary-reply',{text:'已确认书架数量为 7 件。'});
    }
    requireFact(context.markdown.startsWith('# 当前绑定业务资料（只读）\n\n'),'unrelated host context');
    const envelope=JSON.parse(context.markdown.slice(context.markdown.indexOf('\n\n')+2));
    requireFact(envelope.schema==='willyou-managed-context/v1'&&envelope.ref===context.ref,'unexpected host context version');
    const work=envelope.metadata;
    requireFact(work&&typeof work==='object','managed work metadata absent');
    if(work.phase==='preparation')return tool('submit_plan',plan(work,completed));
    requireFact(work.phase==='accepted'&&uuid.test(work.memberId)&&uuid.test(work.workRunId),'not the accepted synthetic document work');
    assertCurrentNote(completed);
    if(plain.split('\n').some(line=>line.trim()===exactContinueText)){
      requireFact(!work.attemptId,'continue bookkeeping must not own a new direct attempt');
      const runtime=JSON.parse(completed.get('current-runtime-state'));
      requireFact(runtime.nodes?.length===1&&runtime.nodes[0].ref?.itemId===nodeId&&
        runtime.nodes[0].task?.ownerInstanceId===work.memberId&&Array.isArray(runtime.attempts)&&runtime.attempts.length<=1,
        'continue bookkeeping cannot change the original plan or attempt');
      return result('continue-observed',{text:'已查阅原 Work 合同和当前回执。原排队请求按宿主顺序继续，不重复提交。'});
    }
    if(work.attemptId){
      requireFact(uuid.test(work.attemptId)&&work.nodeKey===null&&byKind('dispatch')?.attempt?.id===work.attemptId
        &&work.outputs?.length===1&&work.outputs[0].key===outputKey&&work.outputs[0].template?.kind==='generic'
        &&work.validation?.length===1&&work.validation[0].key===verificationKey&&work.validation[0].documentCheck?.text===fact,'unexpected role or changed direct attempt contract');
      const artifact=byKind('submit_artifact'),verified=byKind('verify_document');
      if(verified){
        requireFact(artifact?.ref?.versionId===work.outputs[0].current?.versionId,'retained validation target differs from current V1');
        return tool('register_evidence',{attemptId:work.attemptId,operationRef:verified.operationRef});
      }
      if(artifact){
        requireFact(artifact.ref.versionId===work.outputs[0].current?.versionId&&artifact.ref.digest===work.outputs[0].current?.digest,'retained artifact version differs from current V1');
        return tool('verify_document',{attemptId:work.attemptId,clientRequestId:'a005-verify-'+work.attemptId,kind:'validation',validationKey:verificationKey});
      }
      requireFact(work.outputs[0].current===null,'unexpected previous artifact');
      return tool('submit_artifact',{attemptId:work.attemptId,clientRequestId:'a005-artifact-'+work.attemptId,outputKey,gitCandidate:null,
        sections:{goal:'修订已经确认的私有书架清点说明。',result:fact,evidence:'依据当前已完整读取的原需求和 AC1；当前冻结成果将由宿主确定性校验。',limits:'仅交付这份私有文档，保持项目文件原状。'}});
    }
    const runtime=JSON.parse(completed.get('current-runtime-state'));
    const [node]=runtime.nodes??[];
    requireFact(runtime.nodes?.length===1&&node.ref?.itemId===nodeId&&node.task?.ownerInstanceId===work.memberId&&Array.isArray(runtime.attempts),'current sealed single-node plan absent');
    const [attempt]=runtime.attempts;
    if(runtime.attempts.length===0){
      requireFact(node.state==='pending','not an initial claimable document node');
      return tool('prepare_attempt',{node:node.ref,instruction:'按当前确认范围修订私有说明，精确写入已确认数量，调用宿主验证并登记 AC1，再结束原执行回合。'});
    }
    requireFact(runtime.attempts.length===1&&attempt.nodeKey===nodeId&&uuid.test(attempt.id),'unexpected original attempt set');
    if(attempt.state==='prepared'){
      requireFact(byKind('prepare_attempt')?.id===attempt.id,'only the original preparation may dispatch');
      return tool('dispatch',{attemptId:attempt.id});
    }
    requireFact(attempt.state==='completed'&&plain.includes('宿主原直接文档完成通知')&&plain.includes(attempt.id),
      'delivery requires the original completed attempt notification');
    return tool('request_delivery',{clientRequestId:'a005-delivery-'+attempt.id,summary:'同一负责人已修订私有清点说明，书架数量：7 件，原 AC1 确定性自验已登记。请按当前冻结成果及原回合收尾合同核验交付。'});
  };
}
