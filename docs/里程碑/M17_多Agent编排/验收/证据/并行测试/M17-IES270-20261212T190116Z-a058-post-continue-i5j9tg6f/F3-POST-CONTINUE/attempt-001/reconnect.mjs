import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,statSync,writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';

async function connect(url){
 const ws=new WebSocket(url);
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('owned test inspector connection expired')),4000);
  ws.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});
  ws.addEventListener('error',()=>{clearTimeout(timer);reject(Error('owned test inspector could not connect'));},{once:true});
 });
 let seq=0;
 const waiting=new Map(),rendererErrors=[];
 ws.addEventListener('message',event=>{
  const message=JSON.parse(event.data);
  const pending=waiting.get(message.id);
  if(pending){
   if(message.error)pending.reject(Error(message.error.message));
   else pending.resolve(message.result);
   return;
  }
  if(message.method==='Runtime.exceptionThrown')rendererErrors.push(message.params.exceptionDetails.text);
 });
 const send=async(method,params={},limit=10000)=>{
  assert.equal(ws.readyState,WebSocket.OPEN);
  const id=++seq,pending=Promise.withResolvers();
  const timer=setTimeout(()=>pending.reject(Error('owned test inspector request expired: '+method)),limit);
  waiting.set(id,pending);ws.send(JSON.stringify({id,method,params}));
  try{return await pending.promise;}finally{clearTimeout(timer);waiting.delete(id);}
 };
 return {send,rendererErrors,close:()=>ws.close()};
}
async function readableTargets(port){
 const response=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(3000)});
 assert(response.ok);
 const entries=await response.json();
 assert(Array.isArray(entries));
 return entries;
}
async function evaluated(connection,expression,limit){
 const response=await connection.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},limit);
 if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description??response.exceptionDetails.text);
 return response.result.value;
}
export async function connectIes270({traceFile,executable,identityTool,dataPath,dbFile,trusted,asarDigest}){
 const trace=JSON.parse(readFileSync(traceFile));
 const {identity,exact,target,switchPort,dataIdentity}=trace.owned;
 assert(trace.caseId==='M17-A058'&&trace.finishedAt&&trace.steps.some(s=>s.name==='same-db-new-pid-original-reader-and-writer-not-reissued'));
 assert.equal(identity.pid,85481);
 assert.equal(switchPort,64261);
 assert(trace.build.asarSha256===asarDigest&&exact.packaged&&exact.exe===executable&&exact.userData===dataPath&&exact.url===trusted);
 assert.equal(exact.pid,identity.pid);
 const currentOwner=()=>JSON.parse(execFileSync(identityTool,[String(identity.pid)],{encoding:'utf8',timeout:3000}));
 assert.deepEqual(currentOwner(),identity);
 const info=statSync(dbFile);
 assert.deepEqual({device:info.dev,inode:info.ino},dataIdentity);
 const listening=execFileSync('/usr/sbin/lsof',['-a','-p',String(identity.pid),'-iTCP','-sTCP:LISTEN','-nP','-Fn'],{encoding:'utf8',timeout:3000});
 const ports=listening.split('\n').flatMap(line=>/^n127\.0\.0\.1:(\d+)$/.exec(line)?.slice(1)??[]).map(Number);
 assert.equal(ports.length,2);
 assert(ports.includes(switchPort));
 const mainPort=ports.find(p=>p!==switchPort);
 assert.equal(mainPort,64266);
 const page=(await readableTargets(switchPort)).find(item=>item.type==='page'&&item.id===target);
 assert(page?.url===trusted&&page.webSocketDebuggerUrl==='ws://127.0.0.1:'+switchPort+'/devtools/page/'+target);
 const main=(await readableTargets(mainPort)).filter(item=>item.type==='node');
 assert.equal(main.length,1);
 assert(main[0].webSocketDebuggerUrl?.startsWith('ws://127.0.0.1:'+mainPort+'/'));
 const renderConnection=await connect(page.webSocketDebuggerUrl);
 const mainConnection=await connect(main[0].webSocketDebuggerUrl);
 const rawEval=(expression,limit)=>evaluated(renderConnection,expression,limit);
 await renderConnection.send('Runtime.enable');
 assert.equal((await renderConnection.send('Target.getTargetInfo')).targetInfo.targetId,target);
 return {
  processId:identity.pid,inspectorPort:mainPort,
  rendererErrors:renderConnection.rendererErrors,
  reconnected:true,
  evaluate:rawEval,
  cdp:renderConnection.send,
  invoke:(name,...args)=>rawEval('window.electronAPI.invoke('+JSON.stringify(name)+',...'+JSON.stringify(args)+')',70000),
  mainEvaluate:(expression)=>evaluated(mainConnection,expression,10000),
  waitFor:async (expression,limit=10000)=>{
   const end=Date.now()+limit;
   while(Date.now()<end){if(await rawEval(expression,Math.max(1,end-Date.now())))return;await delay(120);}
   throw Error('owned test layout not ready');
  },
  screenshot:async path=>{
   const {data}=await renderConnection.send('Page.captureScreenshot',{format:'png'});
   writeFileSync(path,Buffer.from(data,'base64'),{mode:0o600});
  },
  waitForExit:async limit=>{
   const until=Date.now()+limit;
   while(Date.now()<until){
    const observed=currentOwner();
    if(observed.state==='stopped')return {pid:identity.pid,stopped:true,originalChildExitStatusUnavailable:true};
    assert.deepEqual(observed,identity);
    await delay(150);
   }
   throw Error('Original test App has not finished normal exit');
  },
  logs:()=>'<reconnected to the original isolated owner; original launch logs are separate>',
  close:async()=>{renderConnection.close();mainConnection.close();},
 };
}
