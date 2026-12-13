import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {createInterface} from 'node:readline';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {basename,dirname,join,relative} from 'node:path';
import assert from 'node:assert/strict';

const root=join(dirname(import.meta.filename),'paged-items');
await mkdir(root,{mode:0o700});
const binary='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const source='/private/tmp/willyou-codex-cold-gate.66fRHChK/physical-0IXHBM';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(hash(await readFile(binary)),'c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
const originalRoot=join(source,'codex','sessions');
const files=(await readdir(originalRoot,{recursive:true})).filter(file=>file.endsWith('.jsonl'));
assert.equal(files.length,1);
const [file]=files;
const exact=await readFile(join(originalRoot,file),'utf8');
const [meta]=exact.split('\n');
const originalThread=JSON.parse(meta).payload.id;
const originalTurn=exact.trimEnd().split('\n').map(l=>JSON.parse(l)).find(r=>r.type==='event_msg' && r.payload.type==='task_started').payload.turn_id;
assert.ok(originalTurn);
assert.ok(basename(file).endsWith(originalThread+'.jsonl'));
const facts={binarySha256:hash(await readFile(binary)),originalHistorySha256:hash(exact),originalThread,originalTurn,scenarios:[],providerRequests:0};
const server=createServer((_req,res)=>{facts.providerRequests++;res.writeHead(403).end();});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const endpoint='http://127.0.0.1:'+server.address().port+'/v1';
const config=(await readFile(join(source,'codex','config.toml'),'utf8')).replace(/http:\/\/127\.0\.0\.1:\d+\/v1/g,endpoint);
assert.ok(config.includes(endpoint));
function brief(reply) {
  if(reply.error)return {code:reply.error.code,message:reply.error.message};
  const {thread,model,reasoningEffort}=reply.result;
  return {threadId:thread.id,turns:Array.isArray(thread.turns)?thread.turns.map(t=>({id:t.id,status:t.status,itemTypes:t.items?.map(i=>i.type)??[]})):null,model,reasoningEffort};
}
async function scenario(name,body,action) {
  const dir=join(root,name),home=join(dir,'home'),state=join(dir,'state'),cwd=join(dir,'cwd');
  for(const p of [home,state,cwd])await mkdir(p,{recursive:true,mode:0o700});
  await writeFile(join(state,'config.toml'),config,{mode:0o600,flag:'wx'});
  if(body!==undefined){
    const target=join(state,'sessions',file);
    assert.ok(!relative(state,target).startsWith('..'));
    await mkdir(dirname(target),{recursive:true,mode:0o700});
    await writeFile(target,body,{mode:0o600,flag:'wx'});
  }
  const child=spawn(binary,['app-server','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'],{cwd,env:{HOME:home,CODEX_HOME:state,TMPDIR:dir,PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8',RUST_LOG:'error'},stdio:['pipe','pipe','pipe']});
  const exit=once(child,'exit');
  const stderr=[];
  child.stderr.on('data',value=>stderr.push(value));
  let next=0;
  const pending=new Map();
  const rl=createInterface({input:child.stdout});
  rl.on('line',line=>{const j=JSON.parse(line);pending.get(j.id)?.(j);});
  const send=msg=>child.stdin.write(JSON.stringify(msg)+'\n');
  async function rpc(method,params) {
    const id=++next;
    let handle;
    try {
      return await Promise.race([new Promise(resolve=>{pending.set(id,resolve);send({jsonrpc:'2.0',id,method,params});}),
        new Promise((_,reject)=>{handle=setTimeout(()=>reject(Error(method+' timed out')),8000);})]);
    }finally{clearTimeout(handle);pending.delete(id);}
  }
  const observation={name,pid:child.pid,inputHistorySha256:body===undefined?null:hash(body)};
  try{
    const init=await rpc('initialize',{clientInfo:{name:'willyou_private_acceptance',title:'WillYou acceptance',version:'1.0.0'},capabilities:{experimentalApi:true}});
    assert.ok(init.result,JSON.stringify(init.error));
    send({jsonrpc:'2.0',method:'initialized'});
    Object.assign(observation,await action(rpc,cwd));
  }finally{
    child.stdin.end();
    const guard=setTimeout(()=>child.kill('SIGTERM'),4500);
    const [code,signal]=await exit;
    clearTimeout(guard);
    rl.close();
    observation.exit={code,signal};
    observation.stderrSha256=hash(Buffer.concat(stderr));
    observation.sessions=(await readdir(join(state,'sessions'),{recursive:true}).catch(error=>{if(error.code==='ENOENT')return [];throw error;})).filter(p=>p.endsWith('.jsonl')).length;
    facts.scenarios.push(observation);
  }
  assert.deepEqual(observation.exit,{code:0,signal:null});
}
const options={approvalPolicy:'never',sandbox:'read-only',model:'gpt-6.2-sol',config:{model_reasoning_effort:'high'}};
async function resume(rpc,cwd,threadId){
  const handshake=brief(await rpc('thread/resume',{threadId,cwd,excludeTurns:true,...options}));
  const history=brief(await rpc('thread/read',{threadId,includeTurns:true}));
  const pagination=await rpc('thread/turns/list',{threadId,limit:3,sortDirection:'desc',itemsView:'summary'});
  return {handshake,history,pagination:pagination.error??{keys:Object.keys(pagination.result),turns:pagination.result.data?.map(t=>({id:t.id,view:t.itemsView,items:t.items.map(i=>({type:i.type,hasContent:Array.isArray(i.content)&&i.content.length>0}))})),nextCursor:pagination.result.nextCursor!==null}};
}
try {
  let idleId;
  await scenario('idle-first',undefined,async(rpc,cwd)=>{
    const handshake=brief(await rpc('thread/start',{cwd,...options}));
    idleId=handshake.threadId;
    assert.ok(idleId);
    const history=brief(await rpc('thread/read',{threadId:idleId,includeTurns:true}));
    return {handshake,history};
  });
  const idleRoot=join(root,'idle-first','state','sessions');
  const idlePaths=(await readdir(idleRoot,{recursive:true})).filter(p=>p.endsWith('.jsonl'));
  assert.equal(idlePaths.length,1);
  const idleBody=await readFile(join(idleRoot,idlePaths[0]),'utf8');
  const idlePath=join(root,'idle-cold','state','sessions',idlePaths[0]);
  await mkdir(dirname(idlePath),{recursive:true,mode:0o700});
  await writeFile(idlePath,idleBody,{mode:0o600,flag:'wx'});
  facts.idleHistoryTypes=idleBody.trimEnd().split('\n').map(x=>JSON.parse(x).type);
  await scenario('idle-cold',undefined,(rpc,cwd)=>resume(rpc,cwd,idleId));
  await scenario('known-complete',exact,(rpc,cwd)=>resume(rpc,cwd,originalThread));
  await scenario('history-meta-only',meta+'\n',(rpc,cwd)=>resume(rpc,cwd,originalThread));
  assert.equal(facts.providerRequests,0);
}finally{
  await new Promise(resolve=>server.close(resolve));
  await writeFile(join(root,'probe-result.json'),JSON.stringify(facts,null,2)+'\n',{mode:0o600});
}
