import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createProbePolicy,roleInstructions,exactPage,probeTools,expectedConnectivity,sha,model,effort} from './qualification-policy.mjs';
const root=path.join(path.dirname(new URL(import.meta.url).pathname),'policy-fixture'),cwd=path.join(root,'userData','bot-native-probes','probe-fiX123','work'),scope={cwd,stateRoot:path.join(root,'userData','agents','claude','a'.repeat(32)),nativeMemoryEmpty:true,deviceId:'a'.repeat(64)};
const role='WY-NATIVE-12345678-1234-1234-1234-123456789abc',session='23456789-1234-1234-1234-123456789abc';
const mk=()=>({model,max_tokens:128000,stream:true,thinking:{type:'adaptive',display:'updates'},output_config:{effort},system:[{type:'text',text:'x-anthropic-billing-header: cc_version=2.1.334.166; cc_entrypoint=sdk-ts;'},{type:'text',text:'Synthetic native base\n'+'Only own empty path '+scope.stateRoot+'/projects/'+cwd.replace(/[^A-Za-z0-9_-]/g,'-')+'/memory/\n'+roleInstructions(role),cache_control:{type:'ephemeral'}}],messages:[{role:'user',content:exactPage(1,false)},{role:'system',output_config:{effort},content:[{type:'text',text:'Synthetic environment '+cwd,cache_control:{type:'ephemeral'}}]}],
 tools:probeTools.map(name=>({name,description:'Synthetic host tool',input_schema:{type:'object',properties:{},additionalProperties:false}})),metadata:{user_id:JSON.stringify({device_id:scope.deviceId,account_uuid:'',session_id:session})}});
const pre=createProbePolicy({root,mode:'preflight'}),positive=pre.checkRequest('qualification','/v1/messages',mk(),scope);assert(positive.ok);
const contract={systemDigest:positive.systemDigest,toolsDigest:positive.toolsDigest,nativeSystemDigests:positive.nativeSystems.map(x=>x.digest),firstPageDigest:sha(exactPage(1,false))};
const cases=[];function check(name,modify,want){const p=createProbePolicy({root,mode:'live',approved:contract,forbiddenFragments:['PRIVATE-PROTECTED-FRAGMENT-DO-NOT-SEND']}),b=mk();if(modify)modify(b);const r=p.checkRequest('qualification','/v1/messages',b,scope);assert.equal(r.ok,want,name+' '+r.code);cases.push({name,allowed:r.ok,code:r.code??null});}
check('original exact synthetic native envelope',null,true);
check('genuine SDK omitted nested per-turn control',b=>{delete b.messages[1].output_config;},true);
check('different billing version suffix only',b=>{b.system[0].text=b.system[0].text.replace('.166;','.fff;');},true);
check('foreign generated path does not get normalized',b=>b.system[1].text=b.system[1].text.replace('/memory/','/nonfixture/'),false);
check('arbitrary state directory does not get normalized',b=>b.system[1].text=b.system[1].text.replace(scope.stateRoot,scope.stateRoot.replace(/a{32}$/,'b'.repeat(32))),false);
check('wrong model',b=>b.model='wrong-model',false);
check('wrong effort',b=>b.output_config.effort='low',false);
check('wrong nested effort',b=>b.messages[1].output_config.effort='low',false);
check('extra system key',b=>b.messages[1].granted=true,false);
check('different system text',b=>b.messages[1].content[0].text+=' changed',false);
check('wrong synthetic cwd',b=>b.messages[1].content[0].text='Synthetic environment /private/tmp/foreign',false);
check('wrong role payload',b=>b.system[1].text=b.system[1].text.replace('No real work','Expand work'),false);
check('extra tool',b=>b.tools.push({name:'Bash',input_schema:{type:'object',properties:{},additionalProperties:false}}),false);
check('changed declared probe schema',b=>b.tools[0].input_schema.properties={wrong:{type:'string'}},false);
check('private user path',b=>b.messages.push({role:'user',content:'/Users/liubu/private/file'}),false);
check('forbidden protected text',b=>b.messages.push({role:'user',content:'PRIVATE-PROTECTED-FRAGMENT-DO-NOT-SEND'}),false);
check('foreign credential account marker',b=>{const m=JSON.parse(b.metadata.user_id);m.account_uuid='foreign';b.metadata.user_id=JSON.stringify(m)},false);
check('unmatched device',b=>{const m=JSON.parse(b.metadata.user_id);m.device_id='b'.repeat(64);b.metadata.user_id=JSON.stringify(m)},false);
check('wrong user corpus',b=>b.messages[0].content=exactPage(1,false)+'altered',false);
check('non-fixture user before first known input',b=>b.messages.push({role:'user',content:'not a synthetic callback'}),false);
check('input media item',b=>b.messages.push({role:'user',content:[{type:'image',source:{data:'synthetic'}}]}),false);
const p=createProbePolicy({root,mode:'live',approved:contract});assert(p.checkRequest('connectivity','/v1/messages',expectedConnectivity()).ok);
assert(!p.checkRequest('connectivity','/v1/messages',{...expectedConnectivity(),model:'wrong'}).ok);assert(p.checkRequest('qualification','/v1/messages',mk(),scope).ok);
for(const [name,input,ok] of [[probeTools[0],{},true],[probeTools[1],{ref:'count-v1',offset:0},true],[probeTools[2],{contract_ref:'inventory-v1',role_code:role,delta:1,verdict:'mismatch'},true],[probeTools[2],{contract_ref:'inventory-v1',role_code:'other',delta:1,verdict:'mismatch'},false],[probeTools[0],{other:1},false],['Bash',{},false]]){
 const x=p.recordObservedTool('qualification',{id:'test_'+cases.length,name,input});assert.equal(x.ok,ok);cases.push({name:'bounded synthetic tool '+name+' '+ok,allowed:x.ok});}
const next=mk();next.messages.push({role:'user',content:exactPage(2,false)});assert(p.checkRequest('qualification','/v1/messages',next,scope).ok);
const skip=mk();skip.messages.push({role:'user',content:exactPage(4,true)});assert(!p.checkRequest('qualification','/v1/messages',skip,scope).ok);
const unknown=mk();unknown.messages.push({role:'assistant',content:[{type:'tool_use',id:'unknown',name:probeTools[0],input:{}}]});assert(!p.checkRequest('qualification','/v1/messages',unknown,scope).ok);
cases.push({name:'monotonic actual synthetic inventory, unknown historical tool rejected',allowed:true});
const later=mk();later.messages[1].content=later.messages[1].content[0].text;later.messages.push({role:'user',content:exactPage(2,false)});
let newp=createProbePolicy({root,mode:'live',approved:contract});assert(!newp.checkRequest('qualification','/v1/messages',later,scope).ok);
assert(newp.checkRequest('qualification','/v1/messages',mk(),scope).ok);assert(newp.checkRequest('qualification','/v1/messages',later,scope).ok);
const prevWithout=structuredClone(later);delete prevWithout.messages[1].output_config;assert(newp.checkRequest('qualification','/v1/messages',prevWithout,scope).ok);
const prevChanged=structuredClone(later);prevChanged.messages[1].content+=' changed';assert(!newp.checkRequest('qualification','/v1/messages',prevChanged,scope).ok);
const prevWrong=structuredClone(later);prevWrong.messages[1].output_config={effort:'low'};assert(!newp.checkRequest('qualification','/v1/messages',prevWrong,scope).ok);
cases.push({name:'native historical scalar first denied; same exact previously admitted text with present/absent identical control allowed; changed content and mismatched control denied',allowed:true});
const output={schema:1,scopedNoExternal:true,tests:cases,allPassed:true,limits:'This is an offline predicate fixture, not actual SDK or native qualification.'};
fs.writeFileSync(path.join(path.dirname(new URL(import.meta.url).pathname),'policy-test.json'),JSON.stringify(output,null,2)+'\n');console.log(cases.length,'offline actual predicate decisions passed');
