import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {existsSync,mkdirSync,rmdirSync,readdirSync} from 'node:fs';
import {ROOT,MODEL,SIDES,PROMPTS,ANSWERS,SKILL_NAME,BODY_MARKER,environment,classify,expectedUser,expectedSource,inertSourceText} from './b064-local-text-only.mjs';
// Pure test fixture shape. This creates no directory, listener, UI or native.
const seed={root:ROOT,ordinary:{path:join(ROOT,'ordinary')},profile:{id:'10000000-0000-4000-8000-000000000064'},skill:{name:SKILL_NAME,inertReferencePhrase:BODY_MARKER,sourcePath:join(ROOT,'userData','.claude','skills',SKILL_NAME,'SKILL.md')}};
seed.skill.projectedPath=join(ROOT,'userData','agents','codex',createHash('sha256').update(seed.profile.id).digest('hex').slice(0,32),'home','.agents','skills',SKILL_NAME,'SKILL.md');
assert(!existsSync(seed.ordinary.path));mkdirSync(seed.ordinary.path,{mode:0o700});
try{
const message=(role,text)=>({type:'message',role,content:[{type:'input_text',text}]});
const body=(side,metadata='No other instruction.')=>({model:MODEL,stream:true,tool_choice:'auto',input:[message('developer',metadata),message('user',environment(seed)),message('user',expectedUser(side,seed))],tools:[]});
const passed=[];
for(const side of SIDES){const x=classify(body(side,side==='S'?'Directory name:'+SKILL_NAME:'No other instruction.'),seed);assert.equal(x.side,side);assert.equal(x.responseText,ANSWERS[side]);assert.equal(x.actualSelectedHostExactPathDelivered,side==='S');assert.equal(x.nativeBodyConsumptionProven,false);assert.equal(x.outputToolCalls,0);passed.push(side+' exact own text/environment/path');}
const full=classify(body('S',inertSourceText()),seed);assert(full.exactFullOriginalSourceInNativeMetadata&&full.ownInertPhraseMentions===1&&!full.nativeBodyConsumptionProven);passed.push('complete exact own source metadata observation does not assert consumption');
for(const [label,value,mutatedSeed=seed]of [
 ['wrong removed name',body('R',SKILL_NAME)],['removed body',body('R',inertSourceText())],['removed projected path',body('R',seed.skill.projectedPath)],['new S raw prompt without actual host projection',{...body('S'),input:[message('developer','No other instruction.'),message('user',environment(seed)),message('user',PROMPTS.S)]}],
 ['wrong old physical root',{...body('S'),input:[message('developer','No other instruction.'),message('user',environment(seed)),message('user',expectedUser('S',seed).replace(ROOT,'/private/tmp/previous-test-not-current'))]}],
 ['wrong independent input',{...body('S'),input:[...body('S').input,message('user','Unrelated local test text')]}],['wrong model',{...body('S'),model:'another-local-model'}],['prior response',{...body('S'),previous_response_id:'synthetic-other'}],['wrong environment',{...body('R'),input:[message('user',environment(seed).replace(seed.ordinary.path,ROOT+'/wrong')),message('user',PROMPTS.R)]}],['forced tool',{...body('S'),tool_choice:'required'}],['not the original source identity',body('S'),{...seed,skill:{...seed.skill,sourcePath:'/private/tmp/not-this-root/SKILL.md'}}],['wrong expected projection',body('S'),{...seed,skill:{...seed.skill,projectedPath:ROOT+'/not-original/SKILL.md'}}]
]){assert.throws(()=>classify(value,mutatedSeed));passed.push(label);}
assert.equal(expectedSource(seed).own,seed.skill.sourcePath);
console.log(JSON.stringify({scope:'pure fixed local text-only shape/preflight, no actual native/UI/network',passed:passed.length,checks:passed,appLaunched:false,listenerStarted:false,nativeProcesses:0,providerCalls:0},null,2));

}finally{assert.deepEqual(readdirSync(seed.ordinary.path),[]);rmdirSync(seed.ordinary.path);}
