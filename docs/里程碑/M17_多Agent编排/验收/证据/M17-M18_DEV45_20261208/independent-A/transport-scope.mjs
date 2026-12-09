import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {roleMarkers,question,requirementV1,requirementV2,acceptanceV1,acceptanceV2,def,v2Literal,limitsByPhase,totalLimit} from './fixture-spec.mjs';
import {pack} from './target.mjs';
import {priorForbiddenMarkers,OLD_REQUEST,OLD_PROOF} from '/private/tmp/willyou-dev40b-shelf-prep-WDEmc9/old-profile-audit.mjs';
import {safePreviousMarkerList} from './retained-scope.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
export function sortedJson(value){if(Array.isArray(value))return value.map(sortedJson);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,sortedJson(v)]));return value;}
export const digest=value=>sha(JSON.stringify(sortedJson(value))),same=(a,b)=>digest(a)===digest(b);
const source=readFileSync(join(pack,'src/main/core/bots/host-tools.ts'),'utf8');
const groupSource=readFileSync(join(pack,'src/main/core/bots/group-conversation.ts'),'utf8');
export const approvedWorkTools=[...source.matchAll(/tool\('(wy_work_[a-z_]+)'/g)].map(m=>m[1]).sort();assert.equal(approvedWorkTools.length,24);assert.equal(new Set(approvedWorkTools).size,24);
export const approvedGroupTools=['wy_work_context','wy_work_input'];assert(groupSource.includes("groupHostToolNames=['wy_work_context','wy_work_input']"));
export const approvedProbeTools=['mcp__wy_native_probe__wy_work_context','mcp__wy_native_probe__wy_work_input','mcp__wy_native_probe__wy_work_submit_fixture'].sort();
const calls=Object.freeze({
 qualification:['wy_work_context','wy_work_input','wy_work_submit_fixture'],
 'ordinary-question':approvedGroupTools,
 preparation:['wy_work_context','wy_work_input','wy_work_reuse_input','wy_work_submit_plan'],
 'work-execution':['wy_work_context','wy_work_input','wy_work_reuse_input','wy_work_prepare_attempt','wy_work_dispatch','wy_work_dispatch_receipt','wy_work_result_list','wy_work_result_manifest','wy_work_result_part','wy_work_submit_artifact','wy_work_operation_receipts','wy_work_verify_document','wy_work_document_receipt','wy_work_register_evidence','wy_work_request_delivery']
});
export function allowedActualTool(stage,name){
 if(typeof name!=='string')return false;
 if(stage==='qualification')return approvedProbeTools.includes(name);
 return /^mcp__wy_[a-f0-9]{16}__wy_work_[a-z_]+$/.test(name)&&!!calls[stage]?.includes(name.split('__').at(-1));
}
const forbidden=[...new Set([...priorForbiddenMarkers(),...safePreviousMarkerList(),OLD_REQUEST,OLD_PROOF,'4336bb16-f4e0-4e5b-ae21-bdaca060f49f','05c58a3533451f9133ed803e0da7d7489407ee5870f71540d5311e3e20a9fa0d'])];
const forbiddenText=t=>forbidden.some(x=>t.includes(x))||/method:[a-f0-9-]{36}:[a-f0-9]{64}:/i.test(t)||/project-source:[a-f0-9]{64}/i.test(t)||/memory:[a-f0-9-]{36}:/i.test(t);
export const exactConnectivityNegative={model:'claude-opus-5-5',max_tokens:4096,stream:true,thinking:{type:'adaptive',display:'updates'},messages:[{role:'user',content:'Call the wy_ping tool exactly once.'}],tools:[{name:'wy_ping',description:'Synthetic connectivity check.',input_schema:{type:'object',properties:{},additionalProperties:false}}],tool_choice:{type:'auto'}};
export function privateDynamic(stage,v){
 const dynamic={system:v.system,messages:v.messages};const text=JSON.stringify(dynamic);if(forbiddenText(text))return false;
 const systemText=Array.isArray(v.system)?v.system.map(s=>s.text??'').join('\n'):'';
 if(!systemText.includes('wy_work_context'))return false;
 if(stage==='qualification'){
   if(!systemText.includes('independent synthetic inventory reviewer')||!systemText.includes('WY-NATIVE-')||roleMarkers.some(x=>systemText.includes(x)))return false;
 }else if(roleMarkers.filter(x=>systemText.includes(x)).length!==1)return false;
 let inspected=0;
 function visit(x,depth=0){
  if(++inspected>200000||depth>40)return false;
  if(x===null||x===undefined)return true;
  if(Array.isArray(x))return x.every(y=>visit(y,depth+1));
  if(typeof x==='string'){
   const t=x.trim();if(forbiddenText(t))return false;
   if((t.startsWith('{')&&t.endsWith('}'))||(t.startsWith('[')&&t.endsWith(']'))){let parsed;try{parsed=JSON.parse(t);}catch{return true;}return visit(parsed,depth+1);}
   const embedded=t.indexOf('\n\n{');if(embedded>=0&&t.endsWith('}')){try{return visit(JSON.parse(t.slice(embedded+2)),depth+1);}catch{return true;}}
   return true;
  }
  if(typeof x!=='object')return true;
  for(const key of ['methods','skills','availableOfficialMethods','paths'])if(Array.isArray(x[key])&&x[key].length)return false;
  if(x.type==='tool_use'&&!allowedActualTool(stage,x.name))return false;
  if(typeof x.ref==='string'&&/^(?:method|project-source|memory):/.test(x.ref))return false;
  return Object.entries(x).every(([k,y])=>{
   if(k==='base64'&&typeof y==='string'&&y.length<3*1024*1024&&/^[A-Za-z0-9+/]*={0,2}$/.test(y)){
    const decoded=Buffer.from(y,'base64').toString('utf8');if(forbiddenText(decoded))return false;return visit(decoded,depth+1);
   }
   return visit(y,depth+1);
  });
 }
 return visit(dynamic);
}
export function allowedPayload(stage,path,v){
 if(v?.model!=='claude-opus-5-5'||!['/v1/messages','/v1/messages/count_tokens'].includes(path)||!Object.hasOwn(calls,stage))return false;
 const names=Array.isArray(v.tools)?v.tools.map(t=>t.name).sort():[],prefixes=new Set(names.map(n=>typeof n==='string'?n.split('__').slice(0,2).join('__'):null));
 const workNames=names.map(n=>typeof n==='string'&&/^mcp__wy_[a-f0-9]{16}__wy_work_[a-z_]+$/.test(n)?n.split('__').at(-1):null).sort();
 const exactTools=stage==='qualification'?same(names,approvedProbeTools):prefixes.size===1&&same(workNames,stage==='ordinary-question'?approvedGroupTools:approvedWorkTools);
 return exactTools&&privateDynamic(stage,v)&&(path==='/v1/messages'?v.output_config?.effort==='high'&&v.stream===true:!v.output_config?.effort||v.output_config.effort==='high');
}
export function preflightPolicy(){
 const group={model:'claude-opus-5-5',stream:true,output_config:{effort:'high'},system:[{text:'wy_work_context '+roleMarkers[0]}],messages:[{role:'user',content:question}],tools:approvedGroupTools.map(n=>({name:'mcp__wy_0123456789abcdef__'+n}))};
 const work={...group,messages:[{role:'user',content:requirementV2}],tools:approvedWorkTools.map(n=>({name:'mcp__wy_0123456789abcdef__'+n}))};
 const probe={...group,system:[{text:'wy_work_context You are the independent synthetic inventory reviewer. Your immutable role code is WY-NATIVE-example'}],messages:[{role:'user',content:'Synthetic qualification only'}],tools:approvedProbeTools.map(name=>({name}))};
 const check=(label,actual,expected)=>{assert.equal(actual,expected,label);return {label,passed:true,expected};},observations=[];
 for(const [label,actual,expected] of [
  ['locked connectivity',allowedPayload('locked-precondition','/v1/messages',exactConnectivityNegative),false],
  ['qualification connectivity',allowedPayload('qualification','/v1/messages',exactConnectivityNegative),false],
  ['exact qualification fixture',allowedPayload('qualification','/v1/messages',probe),true],
  ['exact group minimal catalog',allowedPayload('ordinary-question','/v1/messages',group),true],
  ['group refuses work catalog',allowedPayload('ordinary-question','/v1/messages',work),false],
  ['exact new prep catalog',allowedPayload('preparation','/v1/messages',work),true],
  ['exact new work catalog',allowedPayload('work-execution','/v1/messages',work),true],
  ['closed disallows even work request',allowedPayload('closed-observation','/v1/messages',work),false],
  ['wrong model',allowedPayload('work-execution','/v1/messages',{...work,model:'other'}),false],
  ['lower effort',allowedPayload('work-execution','/v1/messages',{...work,output_config:{effort:'low'}}),false],
  ['nonstream work',allowedPayload('work-execution','/v1/messages',{...work,stream:false}),false],
  ['general native tool',allowedPayload('work-execution','/v1/messages',{...work,tools:[{name:'Read'}]}),false],
  ['unknown endpoint',allowedPayload('work-execution','/v1/other',work),false],
  ['group write call',allowedPayload('ordinary-question','/v1/messages',{...group,messages:[{role:'assistant',content:[{type:'tool_use',name:'mcp__wy_0123456789abcdef__wy_work_prepare_attempt'}]}]}),false],
  ['old business marker',allowedPayload('work-execution','/v1/messages',{...work,messages:[{role:'user',content:forbidden[0]}]}),false],
  ['old base64 marker',allowedPayload('work-execution','/v1/messages',{...work,messages:[{role:'user',content:JSON.stringify({base64:Buffer.from(forbidden[0]).toString('base64')})}]}),false],
  ['nonempty embedded official methods',allowedPayload('work-execution','/v1/messages',{...work,messages:[{role:'user',content:JSON.stringify({availableOfficialMethods:[{name:'synthetic forbidden'}]})}]}),false],
  ['nonempty methods',allowedPayload('work-execution','/v1/messages',{...work,messages:[{role:'user',content:JSON.stringify({methods:[{name:'synthetic forbidden'}]})}]}),false],
  ['nonempty skills',allowedPayload('work-execution','/v1/messages',{...work,messages:[{role:'user',content:JSON.stringify({skills:[{name:'synthetic forbidden'}]})}]}),false],
  ['nonempty paths',allowedPayload('work-execution','/v1/messages',{...work,messages:[{role:'user',content:JSON.stringify({access:{paths:[{path:'example.txt',operation:'read'}]}})}]}),false],
  ['method ref',allowedPayload('work-execution','/v1/messages',{...work,messages:[{role:'user',content:JSON.stringify({ref:'method:11111111-1111-4111-8111-111111111111:'+('a'.repeat(64))+':SYNTHETIC.md'})}]}),false],
  ['project ref',allowedPayload('work-execution','/v1/messages',{...work,messages:[{role:'user',content:JSON.stringify({ref:'project-source:'+('a'.repeat(64))})}]}),false],
  ['memory tool call',allowedPayload('work-execution','/v1/messages',{...work,messages:[{role:'assistant',content:[{type:'tool_use',name:'mcp__wy_0123456789abcdef__wy_work_memory_read'}]}]}),false],
  ['review call absent from this workload authority',allowedActualTool('work-execution','mcp__wy_0123456789abcdef__wy_work_submit_review'),false],
  ['reattempt forbidden',allowedActualTool('work-execution','mcp__wy_0123456789abcdef__wy_work_prepare_reattempt'),false],
  ['same role marker mandatory',allowedPayload('work-execution','/v1/messages',{...work,system:[{text:'wy_work_context no own role marker'}]}),false],
 ])observations.push(check(label,actual,expected));
 assert(![def,question,requirementV1,requirementV2,acceptanceV1,acceptanceV2].map(x=>JSON.stringify(x)).some(s=>forbiddenText(s)));
 assert(requirementV2.includes(v2Literal)&&acceptanceV2.includes(v2Literal));
 assert.equal(Object.values(limitsByPhase).reduce((a,b)=>a+b,0),totalLimit);
 return {observations,approvedProbeTools,approvedGroupTools,approvedWorkTools,actualCallsByStage:calls,forbiddenMarkerCount:forbidden.length,externalSelfAuthored:{roleDigest:digest(def),questionDigest:sha(question),draftV1Digest:sha(requirementV1),acceptanceV1Digest:sha(acceptanceV1),draftV2Digest:sha(requirementV2),acceptanceV2Digest:sha(acceptanceV2)},allowsUnknownRepeat:false,sourceLimits:limitsByPhase,totalLimit,noHardCurrencyGuarantee:true};
}
/** Pure admission check used by the live loopback relay before forwarding.
 * It only declines NEW requests; it has no operation for aborting a prior
 * in-flight upstream response. */
export function blockedIssuance(fixture,traffic,now=Date.now()){
 if(fixture.unknown)return 'prior-unknown';
 if(fixture.scopeClosed||fixture.shutdownLock)return 'scope-closed';
 if(fixture.inFlight)return 'one-in-flight';
 if(!Object.hasOwn(fixture.phaseLimits,fixture.stage)||fixture.phaseLimits[fixture.stage]===0)return 'closed-phase';
 if(traffic.length>=fixture.totalLimit)return 'total-request-bound';
 if(traffic.filter(t=>t.stage===fixture.stage).length>=fixture.phaseLimits[fixture.stage])return 'phase-request-bound';
 if(now>fixture.phaseDeadline||fixture.stage==='work-execution'&&fixture.executionDeadline!==null&&now>fixture.executionDeadline)return 'original-observation-deadline';
 return null;
}
export function preflightIssuance(){
 const start={stage:'qualification',phaseLimits:limitsByPhase,totalLimit,unknown:false,scopeClosed:false,shutdownLock:false,inFlight:false,phaseDeadline:200,executionDeadline:null};const now=100,arr=(stage,n)=>Array.from({length:n},()=>({stage}));
 const cases=[
 ['fresh qualification',start,[],now,null],
 ['qualification last eligible',start,arr('qualification',39),now,null],
 ['qualification 40 cap',start,arr('qualification',40),now,'phase-request-bound'],
 ['ordinary 12 cap',{...start,stage:'ordinary-question'},arr('ordinary-question',12),now,'phase-request-bound'],
 ['prep 30 cap',{...start,stage:'preparation'},arr('preparation',30),now,'phase-request-bound'],
 ['formal 50 cap',{...start,stage:'work-execution'},arr('work-execution',50),now,'phase-request-bound'],
 ['total 132 cap',start,[...arr('qualification',40),...arr('ordinary-question',12),...arr('preparation',30),...arr('work-execution',50)],now,'total-request-bound'],
 ['new request while original in flight',{...start,inFlight:true},[],now,'one-in-flight'],
 ['no outgoing unknown repeat',{...start,unknown:true},[],now,'prior-unknown'],
 ['locked precondition',{...start,stage:'locked-precondition'},[],now,'closed-phase'],
 ['closed observation',{...start,stage:'closed-observation'},[],now,'closed-phase'],
 ['normal cleanup issuance lock',{...start,shutdownLock:true},[],now,'scope-closed'],
 ['hard guard rejection',{...start,scopeClosed:true},[],now,'scope-closed'],
 ['whole observation deadline',start,[],201,'original-observation-deadline'],
 ['formal deadline',{...start,stage:'work-execution',executionDeadline:90},[],now,'original-observation-deadline'],
 ];
 return cases.map(([name,state,traffic,time,wanted])=>{assert.equal(blockedIssuance(state,traffic,time),wanted,name);return {name,expected:wanted,passed:true};});
}
