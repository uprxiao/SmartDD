import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {EventEmitter} from 'node:events';
import * as f from '../driver/fixture-spec.mjs';
import {createPolicy,sha} from './policy.mjs';
import {streamChecked,plainChecked} from './sse-guard.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url))),R=readFileSync('/private/tmp/willyou-bot-development-current-root','utf8').trim(),work=[...readFileSync(join(R,'DEV99-source/src/main/core/bots/host-tools.ts'),'utf8').matchAll(/tool\('(wy_work_[a-z_]+)'/g)].map(m=>m[1]);
const prefix='mcp__wy_0123456789abcdef__',key='LOCAL-PREFLIGHT-NEVER-A-CREDENTIAL';
const newPolicy=()=>createPolicy({root,fixture:f,workCatalog:work,forbiddenFragments:['absolutely-forbidden-own-test-marker']});
const frame=(ev)=>Buffer.from('event: '+ev.type+'\ndata: '+JSON.stringify(ev)+'\n\n');
const messageStart=frame({type:'message_start',message:{type:'message',role:'assistant',content:[]}});
const messageStop=frame({type:'message_stop'}),textFrame=frame({type:'content_block_start',index:0,content_block:{type:'text',text:'synthetic benign response'}});
const toolFrames=(id,name,input)=>{
 const j=JSON.stringify(input),m=Math.floor(j.length/2);
 return [frame({type:'content_block_start',index:1,content_block:{type:'tool_use',id,name,input:{}}}),frame({type:'content_block_delta',index:1,delta:{type:'input_json_delta',partial_json:j.slice(0,m)}}),frame({type:'content_block_delta',index:1,delta:{type:'input_json_delta',partial_json:j.slice(m)}}),frame({type:'content_block_stop',index:1})];
};
function incoming(raw,status=200,complete=true){
 return {statusCode:status,complete,headers:{'content-type':'text/event-stream'},async *[Symbol.asyncIterator](){for(let i=0;i<raw.length;i+=13)yield raw.subarray(i,i+13);}};
}
class Output extends EventEmitter{
 chunks=[];destroyed=false;writable=true;ended=false;headers=null;status=null;
 writeHead(s,h){this.status=s;this.headers=h;return this;}
 write(b){this.chunks.push(Buffer.from(b));return true;}
 end(b){if(b)this.chunks.push(Buffer.from(b));this.ended=true;}
 get bytes(){return Buffer.concat(this.chunks);}
}
const rows=[];const headersFrom=u=>u.headers;
async function run(stage,raw,policy,shouldPass,expectedCode){
 const row={},res=new Output();let err=null;
 try{await streamChecked({up:incoming(raw),res,row,stage,policy,key,save:()=>{},headersFrom});}catch(e){err=e;}
 assert.equal(!err,shouldPass,expectedCode??'');if(expectedCode)assert.match(String(err?.message),expectedCode);
 rows.push({stage,expectedPass:shouldPass,actualPass:!err,code:err?.message??null,rawBytes:raw.length,deliveredBytes:res.bytes.length,deliveredToolStart:res.bytes.toString().includes('tool_use'),passed:true});
 return{row,res,err};
}
const p=newPolicy(),id='toolu_genuine_synthetic_preparation',name=prefix+'wy_work_submit_plan',input={contract:{methods:[],paths:[],summary:'a benign document'}};
const raw=Buffer.concat([messageStart,textFrame,...toolFrames(id,name,input),messageStop]);
const good=await run('preparation',raw,p,true);assert(good.res.bytes.equals(raw)&&good.res.ended&&good.row.response.messageStop&&good.row.observedToolUses.length===1);
const user=[{role:'user',content:f.requirement},{role:'assistant',content:[{type:'tool_use',id,name,input}]},{role:'user',content:[{type:'tool_result',tool_use_id:id,content:'exact harmless tool result'}]}];
const body={model:f.model,stream:true,output_config:{effort:f.effort},system:[{text:'wy_work_context '+f.roleMarker}],messages:user,tools:work.map(n=>({name:prefix+n}))};
assert(p.checkRequest('work-execution','/v1/messages',body).ok);
const bad=await run('work-execution',Buffer.concat([messageStart,...toolFrames('new_synthetic_wrong',name,input),messageStop]),newPolicy(),false,/outside-current-phase/);assert(!bad.res.bytes.toString().includes('tool_use'));
const w1=await run('work-execution',Buffer.concat([messageStart,...toolFrames('new_synthetic_path',prefix+'wy_work_submit_artifact',{paths:[{path:'not-authorized'}]}),messageStop]),newPolicy(),false,/unapproved-nonempty-paths/);assert(!w1.res.bytes.toString().includes('tool_use'));
const w2=await run('work-execution',Buffer.concat([messageStart,...toolFrames('new_synthetic_media',prefix+'wy_work_submit_artifact',{content:{type:'image'}}),messageStop]),newPolicy(),false,/unapproved-media/);assert(!w2.res.bytes.toString().includes('tool_use'));
const cut=await run('preparation',Buffer.concat([messageStart,...toolFrames(id,name,input).slice(0,3)]),newPolicy(),false,/incomplete/);assert(!cut.res.bytes.toString().includes('tool_use'));
await run('preparation',Buffer.concat([messageStart,textFrame]),newPolicy(),false,/incomplete/);
const secret=await run('preparation',Buffer.concat([messageStart,frame({type:'content_block_delta',delta:{text:key}}),messageStop]),newPolicy(),false,/credential/);assert(!secret.res.bytes.toString().includes(key));
const res=new Output(),r={},plain=Buffer.from('{"type":"error","error":{"message":"synthetic known protocol rejection"}}');
await plainChecked({up:incoming(plain,400),res,row:r,path:'/v1/messages',key,headersFrom});assert(res.bytes.equals(plain)&&r.response.complete&&!r.response.sse);rows.push({test:'complete known 400',passed:true});
await assert.rejects(plainChecked({up:incoming(plain,200),res:new Output(),row:{},path:'/v1/messages',key,headersFrom}),/unexpected-nonstream-message/);rows.push({test:'200 unexpected nonstream denied',passed:true});
const result={scope:'offline exact actual production relay stream module; synthetic SSE frames, no listener/network/provider',tests:rows.length,passed:rows.length,bytePreservingGoodStreamSHA:sha(good.res.bytes),allPassed:true,rows};
writeFileSync(join(root,'evidence/relay-stream-preflight.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});console.log('actual relay SSE helper preflight',rows.length,'pass');
