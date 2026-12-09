import assert from 'node:assert/strict';
import {join} from 'node:path';import {readFileSync,writeFileSync} from 'node:fs';
import {ROOT,MODEL,PROMPTS,environment,classify} from './a051-local-text-only.mjs';
const seed=JSON.parse(readFileSync(join(ROOT,'evidence/actual-seed.json'),'utf8')),msg=text=>({type:'message',role:'user',content:[{type:'input_text',text}]}),steps=[];
for(const side of ['O','Q']){
 const b={model:MODEL,stream:true,input:[{type:'message',role:'developer',content:'known synthetic local developer fixture'},msg(environment(seed)),msg(PROMPTS[side])],tools:[],tool_choice:'auto'};
 assert.equal(classify(b,seed).side,side);assert.equal(classify(b,seed).outputToolCalls,0);steps.push('exact-'+side);
 for(const [k,v] of [['wrong-model',{...b,model:'wrong'}],['wrong-root',{...b,input:[b.input[0],msg(environment(seed).replaceAll(seed.ordinary.path,'/tmp/foreign')),b.input[2]]}],['wrong-user',{...b,input:[...b.input.slice(0,2),msg('wrong')]}],['duplicate-context',{...b,input:[b.input[0],b.input[1],b.input[1],b.input[2]]}],['wrong-prior',{...b,previous_response_id:'foreign'}],['tool-output',{...b,input:[...b.input,{type:'function_call_output',call_id:'foreign',output:'foreign'}]}]]){assert.throws(()=>classify(v,seed));steps.push(k+'-'+side);}
}
const r={passed:true,steps,count:steps.length,appLaunched:false,listenerStarted:false,providerCalls:0,toolsExecuted:0};writeFileSync(join(ROOT,'evidence/text-only-preflight.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));
