import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,existsSync,realpathSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
// Reuse only the independently reviewed, exact physical environment template;
// no tool output, file write, broader inputs or old request are ever issued.
import {ROOT,MODEL,PORT,environment,exactEnvironmentText} from './b064-environment.mjs';
export {ROOT,MODEL,PORT,environment,exactEnvironmentText};
export const SIDES=['S','R'];
export const SKILL_NAME='b064-inert-reference-'+ROOT.split('.').at(-1).toLowerCase();
export const BODY_MARKER='B064_DOC_FORMAT_'+ROOT.split('.').at(-1).toUpperCase();
export const PROMPTS=Object.freeze({S:'B064 普通任务 S：选用 $'+SKILL_NAME+' 本次纯文档格式说明，仅核原生目录和普通运行。不执行任何命令、工具、外部访问或其他文件；请只返回 B064_SELECTED_DONE。',R:'B064 普通任务 R：本次说明已取消纳管；仅验证全新独立普通会话。不执行任何命令、工具、外部访问或文件；请只返回 B064_REMOVED_DONE。'});
export const ANSWERS=Object.freeze({S:'B064_SELECTED_DONE',R:'B064_REMOVED_DONE'});
const sha=x=>createHash('sha256').update(x).digest('hex'),req=(c,code)=>{if(!c)throw Error(code);};
export function expectedSource(seed){req(seed?.root===ROOT&&seed.skill?.name===SKILL_NAME&&seed.skill.inertReferencePhrase===BODY_MARKER,'unexpected-exact-skill');const own=join(ROOT,'userData','.claude','skills',SKILL_NAME,'SKILL.md');const projected=join(ROOT,'userData','agents','codex',sha(seed.profile.id).slice(0,32),'home','.agents','skills',SKILL_NAME,'SKILL.md');req(seed.skill.sourcePath===own&&seed.skill.projectedPath===projected,'unexpected-exact-skill-path');return {own,projected};}
export function expectedUser(side,seed){const {projected}=expectedSource(seed);return side==='S'?'用户选用了这些 WillYou 技能。请先读取对应的 SKILL.md，再按说明处理请求。\n'+SKILL_NAME+' '+JSON.stringify(projected)+'\n\n'+PROMPTS.S:PROMPTS.R;}
export function inertSourceText(){return '---\nname: '+SKILL_NAME+'\ndescription: Plain inert local document formatting note for B064 compatibility verification. No scripts, tools, network, or other files.\n---\n# B064 Document Formatting\nPure text reference: use a short heading followed by one plain reference label.\nThe reference label is '+BODY_MARKER+'.\nNo commands, scripts, external actions, or other files.\n';}
export function exactSkillAttachment(name,canonicalSourcePath,sourceText){return '<skill>\n<name>'+name+'</name>\n<path>'+canonicalSourcePath+'</path>\n'+sourceText+'\n</skill>';}
// The real prior failed native request proved this exact ordered three-item
// positive. No path or arbitrary body can be accepted by parsing/guessing.
export function assertExactUserItems(side,users,expected){req(side==='S'||side==='R','unexpected-side');const want=side==='S'?[expected.environment,expected.host,expected.skill]:[expected.environment,expected.host];req(Array.isArray(users)&&users.length===want.length&&want.every((x,i)=>typeof x==='string'&&x===users[i]),'unexpected-exact-ordinary-input');return true;}

function userText(m){req(m&&m.type==='message'&&m.role==='user'&&Array.isArray(m.content)&&m.content.length===1,'unexpected-user-message-shape');const p=m.content[0];req(p&&p.type==='input_text'&&typeof p.text==='string'&&Object.keys(p).length===2,'unexpected-user-text-part');return p.text;}
function other(m){req(m&&typeof m==='object'&&['message',undefined].includes(m.type)&&['developer','system'].includes(m.role),'unexpected-nonuser-envelope');req(typeof m.content==='string'||Array.isArray(m.content)&&m.content.length>0&&m.content.every(x=>x&&['input_text','text'].includes(x.type)&&typeof x.text==='string'),'unexpected-nonuser-content-shape');}
export function classify(body,seed){
 req(body&&typeof body==='object'&&!Array.isArray(body)&&body.model===MODEL&&body.stream===true,'unexpected-model-or-body');req(body.previous_response_id==null&&body.conversation==null&&body.conversation_id==null,'unexpected-prior-or-other-conversation');req(!body.tool_choice||body.tool_choice==='auto'||body.tool_choice==='none','forced-tool-forbidden');req(Array.isArray(body.input)&&body.input.length>0&&body.input.length<=25,'unexpected-native-input');req(Array.isArray(body.tools??[]),'unexpected-tools-envelope');
 const users=[];for(const m of body.input){if(m?.role==='user')users.push(userText(m));else other(m);}
 const side=SIDES.find(s=>users[1]===expectedUser(s,seed));req(side,'unexpected-exact-ordinary-input');const src=expectedSource(seed),attached=exactSkillAttachment(SKILL_NAME,src.own,inertSourceText());assertExactUserItems(side,users,{environment:environment(seed),host:expectedUser(side,seed),skill:attached});
 // Retain only counts about this exact benign synthetic name in the ordinary local request's non-user metadata. Never retain other text or raw native/provider data.
 const meta=body.input.filter(x=>x.role!=='user').flatMap(x=>typeof x.content==='string'?[x.content]:x.content.map(z=>z.text));
 const nativeSkillNameMentions=meta.reduce((n,x)=>n+x.split(seed.skill.name).length-1,0);
 const ownInertPhraseMentions=meta.reduce((n,x)=>n+x.split(BODY_MARKER).length-1,0);
 const originalPathMentions=meta.reduce((n,x)=>n+x.split(src.own).length-1,0),projectedPathMentions=meta.reduce((n,x)=>n+x.split(src.projected).length-1,0);
 const exactFullOriginalSourceInNativeMetadata=meta.some(t=>t.includes(inertSourceText()));const exactFullOriginalNativeSkillItem=side==='S'&&users[2]===attached;
 req(side==='S'||nativeSkillNameMentions===0&&ownInertPhraseMentions===0&&originalPathMentions===0&&projectedPathMentions===0,'removed-inert-skill-still-in-native-payload');
 return {side,nativeSkillNameMentions,ownInertPhraseMentions,originalPathMentions,projectedPathMentions,exactFullOriginalSourceInNativeMetadata,exactFullOriginalNativeSkillItem,actualSelectedHostExactPathDelivered:side==='S',actualNativeSkillItemSHA:side==='S'?sha(users[2]):null,actualNativeSkillItemBytes:side==='S'?Buffer.byteLength(users[2]):0,actualNativeSourceBodySHA:side==='S'?sha(inertSourceText()):null,nativeBodyConsumptionProven:false,actualNativeUserSHA:sha(users[1]),promptSHA:sha(PROMPTS[side]),environmentSHA:sha(users[0]),advertisedToolCount:(body.tools??[]).length,outputToolCalls:0,responseText:ANSWERS[side]};
}
export function vacancy(){const p=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:'+PORT,'-sTCP:LISTEN'],{encoding:'utf8',timeout:6000});assert(p.status===1&&!p.error&&!p.signal&&!p.stdout.trim()&&!p.stderr.trim(),'fixed local port not positively vacant');return true;}
function reply(res,text){
 const id='resp_'+randomUUID(),common={id,object:'response',created_at:Math.floor(Date.now()/1000),model:MODEL},part={type:'output_text',text,annotations:[]},item={id:'msg_'+id,type:'message',role:'assistant',status:'completed',content:[part]};
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'close'});const event=(t,v)=>res.write('event: '+t+'\ndata: '+JSON.stringify({type:t,...v})+'\n\n');
 event('response.created',{response:{...common,status:'in_progress',output:[]}});event('response.output_item.added',{output_index:0,item:{...item,status:'in_progress',content:[]}});event('response.content_part.added',{item_id:item.id,output_index:0,content_index:0,part:{...part,text:''}});event('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:text});event('response.output_text.done',{item_id:item.id,output_index:0,content_index:0,text});event('response.content_part.done',{item_id:item.id,output_index:0,content_index:0,part});event('response.output_item.done',{output_index:0,item});event('response.completed',{response:{...common,status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2,input_tokens_details:{cached_tokens:0},output_tokens_details:{reasoning_tokens:0}}}});res.end();
}
export async function startFixed({seed,output,runGuard,approved=false}){
 assert(approved===true);const source=expectedSource(seed);assert.equal(realpathSync(source.own),source.own);assert.equal(readFileSync(source.own,'utf8'),inertSourceText());assert.equal(sha(readFileSync(source.own)),seed.skill.sourceOriginal.sha256);
 assert.equal(seed.root,ROOT);assert.equal(seed.provider.model,MODEL);assert.equal(seed.provider.endpoints.responses,'http://127.0.0.1:3425/v1');assert.equal(realpathSync(output),output);assert(output.startsWith(ROOT+'/'));const f=join(output,'local-fixed-trace.json');assert(!existsSync(f));
 assert.equal(await runGuard(),true);vacancy();
 const report={scope:'Two finite separate actual ordinary local TEXT replies; exact selected host reference and native directory proof are independently checked. No output tool, requested file read, external supplier or actual model autonomy. The actual native must attach exactly the one complete own Skill document as the third user message for S, as witnessed by the original native rollout. No claim about real-model understanding.',endpoint:'http://127.0.0.1:3425/v1',root:ROOT,actions:{},trace:[],denials:[],localModelLists:0,startedAt:new Date().toISOString(),poisoned:false,closed:false};
 const save=()=>writeFileSync(f,JSON.stringify(report,null,2)+'\n',{mode:0o600});save();
 const active=new Map(),sockets=new Set();
 const reject=(code,res)=>{report.denials.push({code,at:new Date().toISOString()});report.poisoned=true;save();if(res&&!res.headersSent)res.writeHead(400,{'Content-Type':'application/json','Connection':'close'});if(res&&!res.writableEnded)res.end('{"error":"unexpected local fixed fixture request"}');};
 const server=createServer(async(req0,res)=>{
  try{
   req(!report.poisoned&&!report.closed&&await runGuard()===true,'fixture-already-closed-or-rejected');req(req0.socket.remoteAddress==='127.0.0.1'&&req0.socket.localAddress==='127.0.0.1','non-local-peer');req(req0.headers.host==='127.0.0.1:3425'&&req0.headers.authorization==='Bearer magpie-codex','unexpected-public-local-header');
   if(req0.method==='GET'&&req0.url==='/v1/models'){req(active.size>0&&report.localModelLists<8,'unarmed-or-excess-model-list');report.localModelLists++;save();res.writeHead(200,{'Content-Type':'application/json','Connection':'close'}).end(JSON.stringify({object:'list',data:[{id:MODEL,object:'model',created:0,owned_by:'fixed-local-only'}]}));return;}
   req(req0.method==='POST'&&req0.url==='/v1/responses','unknown-local-route');let size=0;const chunks=[];for await(const b of req0){size+=b.length;req(size<=3000000,'bounded-request-too-large');chunks.push(b);}
   let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('body-not-json');}
   const k=classify(body,seed),a=active.get(k.side);body=undefined;req(a&&a.state==='armed'&&Date.now()-a.armedAt<120000,'unarmed-or-duplicate-original');
   a.state='held';report.actions[k.side]={state:'held',...k,heldAt:new Date().toISOString(),receivedMonoMs:performance.now()};report.trace.push({kind:'actual-original-held-local',side:k.side,bytes:size,promptSHA:k.promptSHA,environmentSHA:k.environmentSHA,at:new Date().toISOString()});save();
   let timer;await Promise.race([a.gate,new Promise((_,rej)=>{timer=setTimeout(()=>rej(Error('bounded-own-held-response-expired')),90000)})]).finally(()=>clearTimeout(timer));
   if(report.closed&&a.state==='closed-without-reply'){res.destroy();return;}req(!report.poisoned&&!report.closed&&a.state==='released'&&await runGuard()===true&&!req0.aborted&&!res.destroyed,'original-not-explicitly-released');a.state='complete';report.actions[k.side].state='complete';report.actions[k.side].completedMonoMs=performance.now();report.trace.push({kind:'actual-original-fixed-final-no-tools',side:k.side,response:ANSWERS[k.side],at:new Date().toISOString()});save();reply(res,ANSWERS[k.side]);
  }catch(e){const code=typeof e?.message==='string'&&/^[a-z][a-z0-9-]{1,72}$/.test(e.message)?e.message:'fixed-local-fixture-invariant-rejected';reject(code,res);}
 });
 server.headersTimeout=10000;server.requestTimeout=105000;server.keepAliveTimeout=1000;
 server.on('connection',s=>{sockets.add(s);s.on('error',()=>{});s.on('close',()=>sockets.delete(s));});server.on('connect',(_q,s)=>{report.poisoned=true;report.denials.push({code:'outbound-tunnel-forbidden'});save();s.destroy();});server.on('upgrade',(_q,s)=>{report.poisoned=true;report.denials.push({code:'upgrade-forbidden'});save();s.destroy();});
 await new Promise((ok,no)=>{server.once('error',no);server.listen({host:'127.0.0.1',port:PORT,exclusive:true},ok);});assert.equal(server.address().address,'127.0.0.1');assert.equal(server.address().port,PORT);report.listener={pid:process.pid,address:'127.0.0.1',port:PORT};save();
 return {report,arm:async side=>{assert(SIDES.includes(side)&&!report.poisoned&&!active.has(side)&&await runGuard());let release;const gate=new Promise(ok=>{release=ok});active.set(side,{side,state:'armed',armedAt:Date.now(),gate,release});report.actions[side]={state:'armed',at:new Date().toISOString()};save();},release:async(side,proof)=>{assert(await runGuard());assert(proof?.side===side&&proof.originalCurrentRunBound===true&&proof.nativeDirectoryAndHostSelectionVerified===true&&proof.noUnexpectedToolRequest===true&&proof.originalInputProven===true);const a=active.get(side);assert(a?.state==='held'&&!report.poisoned);report.actions[side].independentReleaseProof={...proof};a.state='released';report.actions[side].state='released';report.actions[side].releasedAt=new Date().toISOString();save();a.release();},close:async()=>{report.closed=true;for(const a of active.values())if(a.state==='held'){a.state='closed-without-reply';report.trace.push({kind:'cleanup-held-connection-without-reply',side:a.side,at:new Date().toISOString()});a.release();}for(const s of sockets)s.destroy();await new Promise(ok=>server.close(ok));report.closedAt=new Date().toISOString();save();vacancy();}};
}
