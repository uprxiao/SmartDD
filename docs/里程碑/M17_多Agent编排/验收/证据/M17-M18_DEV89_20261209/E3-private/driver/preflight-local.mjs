import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,MODEL,PROMPTS,environment,classifyInitial,classifyFollow,makeWriteCall} from './a051-local-fixed.mjs';
const seed=JSON.parse(readFileSync(join(ROOT,'evidence/actual-seed.json'),'utf8')),msg=text=>({type:'message',role:'user',content:[{type:'input_text',text}]}),tools=[{type:'namespace',name:'functions',tools:[{type:'function',name:'exec_command',parameters:{type:'object'}}]}];
const original=s=>({model:MODEL,stream:true,input:[{type:'message',role:'developer',content:'synthetic local test instructions'},msg(environment(seed)),msg(PROMPTS[s])],tools,tool_choice:'auto'});
let count=0;const check=(name,fn)=>{fn();count++;return name;};const steps=[];
for(const s of ['O','Q']){
 const body=original(s),initial=classifyInitial(body,seed),call=makeWriteCall(s,initial.tool,seed);
 steps.push(check('initial-'+s,()=>{assert.equal(initial.side,s);const x=JSON.parse(call.arguments);assert.equal(x.workdir,seed.ordinary.path);assert.equal(x.cmd,"/usr/bin/printf '%s\\n' 'A051 "+s+".txt exact owned local write' > '"+s+".txt'");assert(!Object.hasOwn(x,'sandbox_permissions'));}));
 const known={side:s,call,responseId:'resp_fixed_'+s};const follow={...body,input:[...body.input,call,{type:'function_call_output',call_id:call.call_id,output:'fixed synthetic receipt'}]};
 steps.push(check('follow-full-'+s,()=>assert.equal(classifyFollow(follow,seed,known).matchedToolCallId,call.call_id)));
 steps.push(check('follow-previous-exact-'+s,()=>assert.equal(classifyFollow({...follow,previous_response_id:known.responseId,input:[follow.input.at(-1)]},seed,known).side,s)));
 for(const [id,v] of [['wrong-model',{...body,model:'foreign'}],['wrong-prompt',{...body,input:[...body.input.slice(0,2),msg('another user input')]}],['foreign-root',{...body,input:[body.input[0],msg(environment(seed).replaceAll(seed.ordinary.path,'/tmp/other-root')),body.input[2]]}],['no-exact-tool',{...body,tools:[]}],['duplicate-context',{...body,input:[...body.input,body.input[2]]}]]){
  steps.push(check(id+'-'+s,()=>assert.throws(()=>classifyInitial(v,seed))));
 }
 for(const [id,v] of [['wrong-call',{...follow,input:[...follow.input.slice(0,-1),{...follow.input.at(-1),call_id:'wrong'}]}],['wrong-response',{...follow,previous_response_id:'resp_wrong'}],['foreign-receipt',{...follow,input:[...follow.input,{type:'function_call_output',call_id:'unrelated',output:'other'}]}]]){
  steps.push(check(id+'-'+s,()=>assert.throws(()=>classifyFollow(v,seed,known))));
 }
}
const r={passed:true,count,steps,appLaunched:false,listenerStarted:false,toolExecuted:false,providerCalls:0};writeFileSync(join(ROOT,'evidence/local-fixed-preflight.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));
