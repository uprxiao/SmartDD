// Separate credential-bearing process. DO NOT run App/driver inside this environment.
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {realpathSync,readFileSync,writeFileSync,appendFileSync,existsSync,statSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const prep=realpathSync(dirname(fileURLToPath(import.meta.url))),root=realpathSync(join(prep,'run'));
assert(prep==='/private/tmp/willyou-b003-b010-prep-fr11O2'&&root===join(prep,'run')&&(statSync(root).mode&0o077)===0);
assert(process.env.WY_DRAFT_BRIDGE_APPROVED==='B003B010-DEV34-actual','Explicit approved separate actual bridge invocation');
const runId=process.env.WY_DRAFT_BRIDGE_APPROVED;
const key=process.env.RJMODEL_API_KEY;
assert(typeof key==='string'&&key.length>=8,'Approved Model Hub credential not present in separate bridge environment');
delete process.env.RJMODEL_API_KEY;
for(const name of Object.keys(process.env))if(/(?:API.?KEY|TOKEN|SECRET|CREDENTIAL|PASSWORD)/i.test(name))delete process.env[name];
const publicToken='wy-public-synthetic-b003-b010-draft';
const model='claude-opus-5-5',path='/v1/messages',upstream='https://rjmodel.rjupc.com/v1/messages';
const sha=v=>createHash('sha256').update(v).digest('hex');
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,sorted(x)])):v;
const digest=v=>sha(JSON.stringify(sorted(v)));
const stages=JSON.parse(readFileSync(join(prep,'prompts.json'),'utf8')).stages.map(s=>({...s,descriptionSha256:sha(s.prompt)}));
const readyPath=join(root,'bridge-ready.json'),receipts=join(root,'bridge-receipts.jsonl'),attempts=join(root,'bridge-attempts.jsonl'),probeReceipts=join(root,'bridge-setup-receipts.jsonl'),rejects=join(root,'bridge-rejections.jsonl'),closedPath=join(root,'bridge-closed.json');
// Exact successor only for the known pre-App SQLite observer failure.
// Prior endpoint and single real connectivity receipt are retained. Never
// rerun the provider setup or any original draft, no generic resume path.
const red=join(root,'preflight-red');
const pin=(path,expected)=>{assert.equal(sha(readFileSync(path)),expected);return JSON.parse(readFileSync(path,'utf8'));};
const oldReady=pin(join(red,'original-ready.json'),'8f80886529494d36da5f28410375bad4ca087823e267308230dd419e283c037b');
const oldClosed=pin(join(red,'original-closed.json'),'4825c1c1da3fa59b37ff4a6ba334a9ef3d78c8f92a54f0b75e545a962d9b99c3');
const oldFailure=pin(join(red,'evidence-B003B010-DEV34-actual/result.json'),'d321d593a93a78ba4d845e3b731f9169f533205791634ca8f397c44a96b2257f');
assert(oldClosed.listenerClosed&&oldClosed.setupOutbound===1&&oldClosed.draftOutbound===0&&oldClosed.inFlight===0&&!oldClosed.blocked);
assert(oldFailure.failure.phase==='preflight'&&oldFailure.paidIntents.length===0&&oldFailure.launches.length===0&&oldFailure.failure.error.includes('unable to open database file'));
assert.equal(sha(readFileSync(attempts)),'72e3ecab621b341278f9f72bfdae49359a442e306a2987864fa54d386eb0c378');
assert.equal(sha(readFileSync(probeReceipts)),'b655c7900819df341e96edd01021ea051a85cc1e37b2b3921af45a5e67112680');
assert.equal(statSync(receipts).size,0);assert.equal(statSync(rejects).size,0);
assert(!existsSync(readyPath)&&!existsSync(closedPath)&&!existsSync(join(root,'evidence-'+runId)));
assert.equal(oldReady.endpoint,'http://127.0.0.1:65393');
let probeIssued=1,draftIssued=0,inFlight=0,blocked=false,closing=false;
const append=(p,o)=>appendFileSync(p,JSON.stringify(o)+'\n',{mode:0o600});
const write=(p,o)=>writeFileSync(p,JSON.stringify(o,null,2)+'\n',{mode:0o600});
const safeError=e=>String(e?.code??'bridge-error').slice(0,100);
const reply=(res,status,text='Rejected by exact isolated acceptance bridge')=>{if(!res.headersSent)res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify({error:{message:text}}));else res.end();};
const sameKeys=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&JSON.stringify(Object.keys(x).sort())===JSON.stringify([...keys].sort());
const server=http.createServer(async(req,res)=>{
  let attempt;
  try {
    assert(!closing&&!blocked,'bridge not accepting another original request');
    assert.equal(req.method,'POST');assert.equal(req.url,path);
    assert(req.socket.remoteAddress==='127.0.0.1'&&req.headers.authorization==='Bearer '+publicToken&&!req.headers['x-api-key']);
    assert.equal(req.headers['anthropic-version'],'2023-06-01');
    const chunks=[];let bytes=0;for await(const c of req){bytes+=c.length;if(bytes>180*1024){req.destroy();throw Error('request-byte-bound');}chunks.push(c);}
    const body=Buffer.concat(chunks);const b=JSON.parse(body.toString('utf8'));
    assert.equal(b.model,model);assert.equal(b.max_tokens,4096);
    let phase,stage,index,descriptionSha256,catalogDigest;
    if(b.stream===true){
      assert(probeIssued===0&&draftIssued===0&&inFlight===0,'Only one authorised initial connection probe');
      assert(sameKeys(b,['model','max_tokens','stream','thinking','messages','tools','tool_choice']));
      assert.deepEqual(b.thinking,{type:'adaptive',display:'updates'});
      assert.deepEqual(b.messages,[{role:'user',content:'Call the wy_ping tool exactly once.'}]);
      assert.deepEqual(b.tools,[{name:'wy_ping',description:'Synthetic connectivity check.',input_schema:{type:'object',properties:{},additionalProperties:false}}]);
      assert.deepEqual(b.tool_choice,{type:'auto'});
      assert(typeof req.headers['anthropic-beta']==='string'&&/^[a-z0-9,-]+$/i.test(req.headers['anthropic-beta']));
      phase='setup-connectivity';index=0;probeIssued++;
    }else{
      assert(b.stream===false&&probeIssued===1&&inFlight===0&&draftIssued<3,'Only exactly three separately approved non-streaming drafts');
      assert(sameKeys(b,['model','system','messages','max_tokens','stream']));
      assert(typeof b.system==='string'&&b.system.startsWith('只为用户明确给出的合法普通软件/产品或内容工作生成可核对配置草稿。')&&Buffer.byteLength(b.system)<16*1024);
      assert(Array.isArray(b.messages)&&b.messages.length===1&&sameKeys(b.messages[0],['role','content'])&&b.messages[0].role==='user');
      const input=JSON.parse(b.messages[0].content);stage=stages[draftIssued];assert(stage);
      assert(sameKeys(input,stage.kind==='team'?['description','availableTemplates']:['description']));
      assert.equal(input.description,stage.prompt);descriptionSha256=sha(input.description);assert.equal(descriptionSha256,stage.descriptionSha256);
      if(stage.kind==='team'){
        // Only names and IDs from the dedicated synthetic template directory;
        // no arbitrary project documents, chat history, file contents or keys.
        assert(Array.isArray(input.availableTemplates)&&input.availableTemplates.length>=6&&input.availableTemplates.length<=16);
        for(const t of input.availableTemplates){
          assert(sameKeys(t,['id','revisionId','name','description','roleKeys'])&&/^[a-f0-9-]{36}$/.test(t.id)&&/^[a-f0-9-]{36}$/.test(t.revisionId));
          assert(typeof t.name==='string'&&(['研发经理','产品经理','主架构师','独立架构师','研发工程师','测试工程师（QA）','前端工程师','后端工程师','全栈工程师','合成研发经理独立副本 B003','合成纸箱目录检查员乙'].includes(t.name)||t.name.startsWith('合成')));
          assert(typeof t.description==='string'&&t.description.length<=2000&&Array.isArray(t.roleKeys)&&t.roleKeys.every(r=>typeof r==='string'&&r.length<=120));
        }
        catalogDigest=digest(input.availableTemplates);
      }
      index=draftIssued+1;phase=stage.phase;
      const intentPath=join(root,'evidence-'+runId,'intent-'+index+'.json');
      assert(existsSync(intentPath)&&realpathSync(intentPath)===intentPath,'Actual UI generation intent must exist before original outbound request');
      const intent=JSON.parse(readFileSync(intentPath,'utf8'));assert.equal(intent.phase,phase);assert.equal(intent.requestIndex,index);assert.equal(intent.model,model);assert.equal(intent.descriptionSha256,descriptionSha256);
      assert.equal(intent.state,'one-ui-click-armed');draftIssued++;
    }
    attempt={phase,requestIndex:index,model,stream:b.stream,descriptionSha256,catalogDigest,requestSha256:sha(body),maxTokens:4096,upstreamAttempted:true,retryCount:0,startedAt:new Date().toISOString()};
    append(attempts,attempt);inFlight++;
    const cap=b.stream?2*1024*1024:512*1024;
    const response=await new Promise((resolve,reject)=>{
      const headers={'content-type':'application/json','accept':b.stream?'text/event-stream':'application/json','authorization':'Bearer '+key,'content-length':String(body.length),'anthropic-version':'2023-06-01'};
      if(b.stream)headers['anthropic-beta']=req.headers['anthropic-beta'];
      const r=https.request(upstream,{method:'POST',headers,timeout:60000},up=>{
        let n=0;const chunks=[];
        up.on('data',v=>{n+=v.length;if(n>cap){r.destroy(Error('response-byte-bound'));return;}chunks.push(v);});
        up.on('aborted',()=>reject(Error('upstream-aborted')));up.on('error',reject);
        up.on('end',()=>resolve({status:up.statusCode,media:String(up.headers['content-type']??''),body:Buffer.concat(chunks),complete:up.complete===true}));
      });
      r.on('timeout',()=>r.destroy(Error('upstream-timeout')));r.on('error',reject);r.end(body);
    });
    const meta={...attempt,status:response.status,responseSha256:sha(response.body),responseBytes:response.body.length,complete:response.complete,finishedAt:new Date().toISOString()};
    if(!response.complete||response.status<200||response.status>=300){blocked=true;}
    if(b.stream){
      // Keep actual receipt metadata only; production consumes exact original SSE.
      meta.actualMedia=response.media.split(';')[0];
      meta.endedSse=response.body.toString('utf8').endsWith('\n\n');
      append(probeReceipts,meta);
    }else{
      try{
        const raw=JSON.parse(response.body.toString('utf8'));meta.stopReason=raw.stop_reason;meta.actualModel=raw.model;meta.responseId=typeof raw.id==='string'?raw.id:undefined;
        assert(meta.stopReason==='end_turn'&&meta.actualModel===model&&Array.isArray(raw.content)&&raw.content.every(p=>p.type==='text'&&typeof p.text==='string'));
        const text=raw.content.map(p=>p.text).join('').trim(),candidate=JSON.parse(text.match(/^\x60\x60\x60(?:json)?\s*\n([\s\S]*?)\n\x60\x60\x60$/i)?.[1]??text);
        meta.draftCandidateRawDigest=digest(candidate);
      }catch{meta.completeDraft=false;blocked=true;}
      append(receipts,meta);
    }
    // Forward exact original bytes; no model response patching, conversion or retry.
    if(!res.destroyed)res.writeHead(response.status,{'content-type':response.media||'application/octet-stream','content-length':String(response.body.length)}).end(response.body);
    console.log(JSON.stringify({phase,requestIndex:index,status:response.status,complete:response.complete,bodyBytes:response.body.length,blocked}));
  } catch(e){
    if(attempt){blocked=true;const meta={...attempt,complete:false,unknown:true,errorCategory:safeError(e),finishedAt:new Date().toISOString()};append(attempt.stream?probeReceipts:receipts,meta);}
    else append(rejects,{at:new Date().toISOString(),reason:'not-exact-authorised-operation',method:req.method,bodyForwarded:false});
    reply(res,403);
  } finally {if(attempt)inFlight--;}
});
server.on('clientError',(_err,socket)=>socket.destroy());
server.listen(65393,'127.0.0.1');await once(server,'listening');
const endpoint='http://127.0.0.1:'+server.address().port;
write(readyPath,{schema:1,runId,publicTokenOnly:true,nonStreaming:true,maxCalls:3,model,path,endpoint,approvedPromptSha256:stages.map(s=>s.descriptionSha256),setupConnectivity:{maximumRealCalls:1,knownFixedProtocol:true,retainedPriorActualReceipt:true},successorFromClosedPid:oldClosed.pid,pid:process.pid});
console.log(JSON.stringify({state:'ready',endpoint,pid:process.pid,maximumConnectivity:1,maximumDraft:3}));
async function close(reason){if(closing)return;closing=true;clearInterval(timer);await new Promise(r=>server.close(r));write(closedPath,{schema:1,runId,reason,pid:process.pid,setupOutbound:probeIssued,setupOutboundThisSuccessor:0,draftOutbound:draftIssued,inFlight,blocked,listenerClosed:!server.listening,finishedAt:new Date().toISOString()});console.log(JSON.stringify({state:'closed',setupOutbound:probeIssued,draftOutbound:draftIssued,blocked,listenerClosed:!server.listening}));}
const timer=setInterval(()=>{if(existsSync(join(root,'bridge-stop'))||existsSync(join(root,'evidence-'+runId,'driver-finished.json'))||existsSync(join(root,'setup-stopped')))void close('bounded-own-run-finished-or-stopped');},250);
process.once('SIGTERM',()=>void close('owner-term'));
process.once('SIGINT',()=>void close('owner-int'));
