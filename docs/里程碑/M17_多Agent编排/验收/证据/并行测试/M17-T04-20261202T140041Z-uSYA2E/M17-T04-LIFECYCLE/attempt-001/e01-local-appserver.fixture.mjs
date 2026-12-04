// Offline, deterministic local JSONL protocol fixture. No network/model/tool execution.
// Each child must have a private fixture directory; approval only records a result.
import {appendFileSync, realpathSync} from 'node:fs';
import {join, sep} from 'node:path';
import {createInterface} from 'node:readline';
const root=realpathSync(process.env.M17_LOCAL_CASE_ROOT||'');
const privateRoot=realpathSync(process.env.M17_PROBE_PRIVATE_ROOT||'');
if(!root.startsWith(privateRoot+sep)||realpathSync(process.cwd())!==root)throw new Error('private fixture required');
const trace=join(root,'protocol.jsonl');
function log(obj){appendFileSync(trace,JSON.stringify(obj)+'\n')}
function send(obj){log({direction:'out',...obj});process.stdout.write(JSON.stringify({jsonrpc:'2.0',...obj})+'\n')}
let threadId='local-thread-'+process.pid,turn=0,pending=null;
const rl=createInterface({input:process.stdin});
rl.on('line',line=>{
  const msg=JSON.parse(line);log({direction:'in',...msg});
  const reply=result=>send({id:msg.id,result});
  if(msg.method==='initialize')reply({userAgent:'M17-offline-fixture'});
  else if(msg.method==='initialized')return;
  else if(msg.method==='account/read')reply({account:null});
  else if(msg.method==='model/list')reply({data:[{id:'fixture-model',model:'fixture-model',displayName:'Offline fixture',isDefault:true}]});
  else if(msg.method==='skills/list')reply({data:[]});
  else if(msg.method==='thread/start'||msg.method==='thread/resume'){
    if(msg.method==='thread/resume')threadId=msg.params.threadId;
    reply({thread:{id:threadId},model:'fixture-model'});
  }else if(msg.method==='turn/start'){
    const id='local-turn-'+(++turn);
    reply({turn:{id}});send({method:'turn/started',params:{threadId,turn:{id}}});
    pending={id,requestId:700+turn};
    send({id:pending.requestId,method:'item/commandExecution/requestApproval',params:{threadId,turnId:id,command:'echo offline-fixture',reason:'offline test approval; never executed'}});
  }else if(msg.method==='turn/interrupt'){
    reply({});
    if(pending){send({method:'turn/completed',params:{threadId,turn:{id:pending.id,status:'interrupted'}}});pending=null;}
  }else if(pending&&msg.id===pending.requestId&&!msg.method){
    const {id}=pending;pending=null;
    log({direction:'fixture',event:'approval-result',decision:msg.result??null,error:msg.error??null});
    send({method:'turn/completed',params:{threadId,turn:{id,status:'completed'}}});
  }else if(msg.id!==undefined&&msg.method)send({id:msg.id,error:{code:-32601,message:'fixture unsupported'}});
});
rl.on('close',()=>process.exit(0));
