import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,MODEL,SIDES,PROMPTS,ANSWERS,environment,classify} from './b064-local-text-only.mjs';
// Pure classification only; never call startFixed or vacancy, launch App/CLI, or open a port.
const seed=JSON.parse(readFileSync(join(ROOT,'evidence/actual-seed.json'),'utf8'));
const message=(role,text)=>({type:'message',role,content:[{type:'input_text',text}]});
const body=(side,withInert=false)=>({model:MODEL,stream:true,tool_choice:'auto',input:[message('developer',withInert?'Available benign note: '+seed.skill.name:'No additional inert note.'),message('user',environment(seed)),message('user',PROMPTS[side])],tools:[]});
const pass=[];
for(const side of SIDES){const x=classify(body(side,side==='S'),seed);assert.equal(x.side,side);assert.equal(x.responseText,ANSWERS[side]);assert.equal(x.nativeSkillNameMentions,side==='S'?1:0);assert.equal(x.outputToolCalls,0);pass.push(side+' exact fixed user/environment, separate inert metadata count');}
for(const [label,make] of [
 ['removed actual metadata still mentions original inert note',()=>body('R',true)],
 ['no second unknown user prompt',()=>({...body('S'),input:[...body('S').input,message('user','Unrelated local test text') ]})],
 ['no other selected model',()=>({...body('S'),model:'another-local-model'})],
 ['no prior session response id',()=>({...body('S'),previous_response_id:'synthetic-other'})],
 ['no wrong native own path',()=>({...body('R'),input:[message('user',environment(seed).replace(seed.ordinary.path,ROOT+'/wrong')),message('user',PROMPTS.R)]})],
 ['no forced tool route',()=>({...body('S'),tool_choice:'required'})]
]){assert.throws(()=>classify(make(),seed));pass.push(label);}
console.log(JSON.stringify({scope:'pure in-memory fixed local contract; no app, CLI, listener or provider',passed:pass.length,pass,executedListener:false,actualProviderCalls:0},null,2));
