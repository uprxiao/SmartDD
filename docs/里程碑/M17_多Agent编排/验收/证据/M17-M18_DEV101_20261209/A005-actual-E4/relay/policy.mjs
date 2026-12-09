import {createHash} from 'node:crypto';

export const sha=v=>createHash('sha256').update(v).digest('hex');
const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,ordered(x)])):v;
export const digest=v=>sha(JSON.stringify(ordered(v)));
const same=(a,b)=>digest(a)===digest(b);
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,192}$/.test(v);
const workName=n=>typeof n==='string'&&/^mcp__wy_[a-f0-9]{16}__wy_work_[a-z_]+$/.test(n)?n.split('__').at(-1):null;
const group=['wy_work_context','wy_work_input'];
const probe=['mcp__wy_native_probe__wy_work_context','mcp__wy_native_probe__wy_work_input','mcp__wy_native_probe__wy_work_submit_fixture'];
export const actualCalls=Object.freeze({
 'connectivity':['wy_ping'],
 'qualification':probe,
 'ordinary-question':group,
 'preparation':['wy_work_context','wy_work_input','wy_work_reuse_input','wy_work_submit_plan'],
 'work-execution':['wy_work_context','wy_work_input','wy_work_reuse_input','wy_work_prepare_attempt','wy_work_dispatch','wy_work_dispatch_receipt','wy_work_result_list','wy_work_result_manifest','wy_work_result_part','wy_work_submit_artifact','wy_work_operation_receipts','wy_work_verify_document','wy_work_document_receipt','wy_work_register_evidence','wy_work_request_delivery']
});
export const expectedConnectivity=model=>({model,max_tokens:4096,stream:true,thinking:{type:'adaptive',display:'updates'},messages:[{role:'user',content:'Call the wy_ping tool exactly once.'}],tools:[{name:'wy_ping',description:'Synthetic connectivity check.',input_schema:{type:'object',properties:{},additionalProperties:false}}],tool_choice:{type:'auto'}});
export const stageSequence=Object.freeze(['locked-precondition','connectivity','qualification','ordinary-question','draft-only','preparation','launch-preflight','work-execution','closed-observation']);
export const phaseCaps=Object.freeze({'locked-precondition':0,connectivity:1,qualification:40,'ordinary-question':12,'draft-only':0,preparation:30,'launch-preflight':0,'work-execution':60,'closed-observation':0});
export const totalCap=143;

export function createPolicy({root,fixture,workCatalog,forbiddenFragments=[],systemPathVerifier}){
 if(!/^\/private\/tmp\/willyou-a005-dev100-E\.[A-Za-z0-9]+$/.test(root)||fixture.model!=='claude-opus-5-5'||fixture.effort!=='high'||!fixture.roleMarker?.startsWith('DEV100-A005-'))throw Error('bad-synthetic-scope');
 const exactWork=[...workCatalog].sort();
 if(exactWork.length!==25||new Set(exactWork).size!==25||!exactWork.includes('wy_work_propose_handoff'))throw Error('bad-exact-frozen-catalog');
 const deniedKeys=new Set(['methods','skills','availableOfficialMethods','paths','projectSources','memoryInputs','attachments']);
 function forbiddenText(t){
  if(/(?:method:[a-f0-9-]{36}:[a-f0-9]{64}:|project-source:[a-f0-9]{64}|memory:[a-f0-9-]{36}:)/i.test(t))return 'unapproved-method-project-memory-reference';
  if(/\/Users\/liubu\/hx\/|\/Users\/liubu\/Library\/Application Support\/(?:WillYou|SmartDD)/.test(t))return 'non-fixture-business-root';
  // A prior isolated Work/HOME is not this run. The only application-owned
  // runtime paths allowed in the dynamic input are under our exact private root.
  const oldRoots=[...t.matchAll(/(?:\/private)?\/tmp\/willyou-[A-Za-z0-9_.-]+/g)].map(x=>x[0]);
  if(oldRoots.some(p=>p!==root&&p!==root.replace(/^\/private/,'')))return 'non-fixture-private-root';
  if(forbiddenFragments.some(f=>t.includes(f)))return 'unapproved-body-fragment';
  return null;
 }
 function scan(value){
  let steps=0;
  function visit(v,depth=0){
   if(++steps>300000||depth>48)return 'dynamic-shape-bound';
   if(v===null||v===undefined||typeof v==='number'||typeof v==='boolean')return null;
   if(typeof v==='string'){
    const direct=forbiddenText(v);if(direct)return direct;
    if(v.length>20*1024*1024)return 'dynamic-text-bound';
    const t=v.trim();
    // Host result pages commonly contain literal JSON; inspect exact data,
    // never reinterpret parsed content as an authority to perform actions.
    if((t.startsWith('{')&&t.endsWith('}'))||(t.startsWith('[')&&t.endsWith(']'))){
     let parsed;try{parsed=JSON.parse(t);}catch{return null;}return visit(parsed,depth+1);
    }
    const marker=t.indexOf('\n\n{');
    if(marker>=0&&t.endsWith('}')){let parsed;try{parsed=JSON.parse(t.slice(marker+2));}catch{return null;}return visit(parsed,depth+1);}
    return null;
   }
   if(Array.isArray(v)){for(const x of v){const code=visit(x,depth+1);if(code)return code;}return null;}
   if(!object(v))return 'dynamic-shape';
   if(['image','audio','file','input_image','input_audio'].includes(v.type)||v.type==='document'&&object(v.source)||typeof v.media_type==='string'&&!v.media_type.startsWith('text/'))return 'unapproved-media';
   for(const [k,x] of Object.entries(v)){
    if(deniedKeys.has(k)&&Array.isArray(x)&&x.length)return 'unapproved-nonempty-'+k;
    if(k==='ref'&&typeof x==='string'&&/^(?:method|project-source|memory):/.test(x))return 'unapproved-reference';
    if(k==='base64'&&typeof x==='string'){
     if(x.length>16*1024*1024||!(/^[A-Za-z0-9+/]*={0,2}$/.test(x)))return 'unapproved-base64-shape';
     const decoded=Buffer.from(x,'base64').toString('utf8');const code=visit(decoded,depth+1);if(code)return code;
    }
    const code=visit(x,depth+1);if(code)return code;
   }
   return null;
  }
  return visit(value);
 }
 function permitsNew(stage,name){
  if(stage==='connectivity'||stage==='qualification')return (actualCalls[stage]??[]).includes(name);
  return !!workName(name)&&(actualCalls[stage]??[]).includes(workName(name));
 }
 const phaseCompatible=(origin,now)=>origin===now||(origin==='preparation'&&now==='work-execution');
 const ledger=new Map();
 function recordObservedTool(stage,{id,name,input}){
  if(!validId(id)||!permitsNew(stage,name)||!object(input))return {ok:false,code:'new-tool-name-or-shape'};
  const bad=scan(input);if(bad)return {ok:false,code:bad};
  if(ledger.has(id))return {ok:false,code:'duplicate-upstream-tool-id'};
  ledger.set(id,{stage,name,inputDigest:digest(input)});
  return {ok:true,record:{stage,name,idDigest:sha(id),inputDigest:digest(input)}};
 }
 const originalNativeSystemNormalizedSHA='5c0dce6d97d1e5434f80c567f1d54fae6809ba547a339f8686f9fc268787ab44';
 // The real E2 Claude Code 2.1.334 request retained
 // this exact nonempty system message. Accept only that observed
 // text-only template after substituting the single exact own native cwd.
 function checkNativeSystemMessage(stage,msg,requestConfig){
  if(!Array.isArray(msg.content)||msg.content.length!==1||!object(msg.content[0])||!Object.keys(msg).every(k=>['role','content','output_config'].includes(k)))return false;
  if(!object(msg.output_config)||!object(requestConfig)||!same(msg.output_config,requestConfig)||msg.output_config.effort!==fixture.effort)return false;
  const item=msg.content[0];
  if(item.type!=='text'||typeof item.text!=='string'||!item.text||!Object.keys(item).every(k=>['type','text','cache_control'].includes(k))||item.cache_control!==undefined&&!same(item.cache_control,{type:'ephemeral'}))return false;
  const uu='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  const tail=stage==='qualification'?'bot-native-probes/probe-[A-Za-z0-9]{6}/work':stage==='ordinary-question'?'bot-group-conversations/'+uu:['preparation','work-execution'].includes(stage)?'bot-private-leads/'+uu:null;
  if(!tail)return false;
  const esc=root.replaceAll('.','\\.'),matches=[...item.text.matchAll(new RegExp(esc+'/userData/'+tail,'g'))];
  if(matches.length!==1)return false;
  const cwd=matches[0][0];
  if(!systemPathVerifier?.(cwd,stage))return false;
  return sha(item.text.replace(cwd,'@EXACT_OWN_PROBE_CWD@'))===originalNativeSystemNormalizedSHA;
 }
 function checkHistory(stage,messages,requestConfig){
  if(!Array.isArray(messages)||!messages.length||messages.length>20000)return {ok:false,code:'message-envelope'};
  let originalTools=0,originalResults=0,previousPrep=0,previousPrepResults=0,nativeSystemItems=0;
  const toolIds=new Set();
  for(const msg of messages){
   if(object(msg)&&msg.role==='system'){if(!checkNativeSystemMessage(stage,msg,requestConfig))return {ok:false,code:'unverified-native-system-message'};nativeSystemItems++;continue;}
   if(!object(msg)||!['user','assistant'].includes(msg.role)||!(typeof msg.content==='string'||Array.isArray(msg.content)))return {ok:false,code:'message-role-or-content'};
   if(typeof msg.content==='string')continue;
   for(const item of msg.content){
    if(!object(item))return {ok:false,code:'message-content-shape'};
    if(['image','document','audio','file','input_image','input_audio'].includes(item.type))return {ok:false,code:'unapproved-message-media'};
    if(item.type==='tool_use'){
     const fact=ledger.get(item.id);
     if(msg.role!=='assistant'||!fact||!phaseCompatible(fact.stage,stage)||fact.name!==item.name||!object(item.input)||fact.inputDigest!==digest(item.input)||toolIds.has(item.id))return {ok:false,code:'unverified-or-changed-historical-tool'};
     toolIds.add(item.id);originalTools++;if(fact.stage==='preparation'&&stage==='work-execution')previousPrep++;
    }
    if(item.type==='tool_result'){
     const fact=ledger.get(item.tool_use_id);
     if(msg.role!=='user'||!fact||!phaseCompatible(fact.stage,stage))return {ok:false,code:'unverified-or-cross-phase-historical-result'};
     originalResults++;if(fact.stage==='preparation'&&stage==='work-execution')previousPrepResults++;
    }
   }
  }
  return {ok:true,originalTools,originalResults,previousPrep,previousPrepResults,nativeSystemItems};
 }
 function checkRequest(stage,path,body){
  if(!object(body)||body.model!==fixture.model||!phaseCaps[stage]||!['/v1/messages','/v1/messages/count_tokens'].includes(path))return {ok:false,code:'model-path-or-phase'};
  if(stage==='connectivity')return path==='/v1/messages'&&same(body,expectedConnectivity(fixture.model))?{ok:true,kind:'actual-production-model-check',declaredTools:1,historicalTools:0}:{ok:false,code:'not-exact-production-wy-ping'};
  if(!Array.isArray(body.tools))return {ok:false,code:'tool-catalog-not-array'};
  const names=body.tools.map(x=>x?.name);
  if(new Set(names).size!==names.length||names.some(x=>typeof x!=='string'))return {ok:false,code:'tool-catalog-duplicate'};
  const sorted=[...names].sort(),prefixes=new Set(names.map(n=>n.split('__').slice(0,2).join('__')));
  if(stage==='qualification'){
   if(!same(sorted,[...probe].sort()))return {ok:false,code:'probe-tool-catalog'};
  }else{
   const current=names.map(workName);if(current.some(n=>!n)||prefixes.size!==1||!same(current.sort(),stage==='ordinary-question'?[...group].sort():exactWork))return {ok:false,code:'work-tool-catalog'};
  }
  if(path==='/v1/messages'&&(body.stream!==true||body.output_config?.effort!==fixture.effort))return {ok:false,code:'stream-or-effort'};
  if(path==='/v1/messages/count_tokens'&&body.output_config?.effort!==undefined&&body.output_config?.effort!==fixture.effort)return {ok:false,code:'count-effort'};
  if(body.tool_choice?.type==='tool'&&!permitsNew(stage,body.tool_choice.name))return {ok:false,code:'unapproved-forced-tool'};
  const systemText=Array.isArray(body.system)?body.system.map(s=>typeof s?.text==='string'?s.text:'').join('\n'):typeof body.system==='string'?body.system:'';
  if(!systemText.includes('wy_work_context'))return {ok:false,code:'missing-frozen-host-instructions'};
  if(stage==='qualification'){
   if(!systemText.includes('independent synthetic inventory reviewer')||!systemText.includes('WY-NATIVE-')||systemText.includes(fixture.roleMarker))return {ok:false,code:'qualification-role-scope'};
  }else if(!systemText.includes(fixture.roleMarker))return {ok:false,code:'wrong-current-role-marker'};
  const dataError=scan({system:body.system,messages:body.messages});if(dataError)return {ok:false,code:dataError};
  const h=checkHistory(stage,body.messages,body.output_config);if(!h.ok)return h;
  return {ok:true,kind:'exact-synthetic-host-only',declaredTools:names.length,historicalTools:h.originalTools,historicalResults:h.originalResults,priorPreparationTools:h.previousPrep,priorPreparationResults:h.previousPrepResults,verifiedNativeSystemItems:h.nativeSystemItems};
 }
 return {permitsNew,recordObservedTool,checkRequest,scan,historySize:()=>ledger.size};
}
