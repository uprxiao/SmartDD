import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdirSync,existsSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
const root=realpathSync(dirname(process.argv[1]));assert.equal(root,'/private/tmp/wy110-prototype-p.hL7KBK');
const profile=join(root,'probe-profile');assert(!existsSync(profile));mkdirSync(profile,{mode:0o700});
const res={schema:1,events:[],requests:[],commands:[],originalDriverRed:'Page.navigate timeout; no static HTTP request; browser exit2 teardown',scope:'independent minimal same security loopback navigation, no product or external data'};
const p=join(root,'evidence/probe-loopback.json'),save=()=>writeFileSync(p,JSON.stringify(res,null,2)+'\n');
const pause=ms=>new Promise(r=>setTimeout(r,ms)),ps=pid=>{try{return execFileSync('/bin/ps',['-p',String(pid),'-o','pid=,lstart=,comm='],{encoding:'utf8'}).trim()}catch{return null}};
const server=createServer((req,r)=>{res.requests.push({at:Date.now(),url:req.url,agent:req.headers['user-agent']?.startsWith('Mozilla')?'Chrome':'Node self-check'});save();r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end('<html><body><h1>DEV110 independent local probe</h1></body></html>');});
let child,exitPromise,session,sock,owner;
async function connect(url,cb){const ws=new WebSocket(url);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});let i=0,pending=new Map();const api={ws,send:(m,params={})=>new Promise((r,j)=>{const id=++i;res.commands.push({at:Date.now(),id,m,phase:'send'});save();const t=setTimeout(()=>{pending.delete(id);j(Error(m+' timeout'));},7000);pending.set(id,{r,j,t,m});ws.send(JSON.stringify({id,method:m,params}));})};
 ws.addEventListener('message',ev=>{const q=JSON.parse(ev.data);if(q.id){const x=pending.get(q.id);if(!x)return;clearTimeout(x.t);pending.delete(q.id);res.commands.push({at:Date.now(),id:q.id,m:x.m,phase:q.error?'error':'received',error:q.error??null});save();if(q.error)x.j(Error(JSON.stringify(q.error)));else x.r(q.result);}else if(cb)cb(q,api);});return api;}
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;res.base=base;
 const sanity=await fetch(base+'/self-check');assert.equal(sanity.status,200);assert((await sanity.text()).includes('DEV110 independent local probe'));res.nodeLocal200=true;save();
 const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';const flags=['--headless=new','--disable-gpu','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-client-side-phishing-detection','--disable-domain-reliability','--no-pings','--metrics-recording-only','--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1;localhost','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','about:blank'];
 child=spawn(chrome,flags,{cwd:root,env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin',HOME:join(root,'home'),TMPDIR:join(root,'tmp'),XDG_CACHE_HOME:join(root,'cache'),LANG:'en_US.UTF-8',TZ:'Asia/Singapore'},stdio:['ignore','pipe','pipe']});let err='';child.stderr.on('data',b=>err+=String(b));exitPromise=new Promise(r=>child.once('exit',(code,signal)=>{res.exit={code,signal};writeFileSync(join(root,'evidence/probe-chrome-stderr.txt'),err.slice(0,30000));r(res.exit);save();}));
 for(let n=0;n<70&&!existsSync(join(profile,'DevToolsActivePort'));n++)await pause(100);assert(existsSync(join(profile,'DevToolsActivePort')));
 owner=ps(child.pid);assert(owner);res.pid=child.pid;res.owner=owner;res.flags=flags;save();const [port,bPath]=readFileSync(join(profile,'DevToolsActivePort'),'utf8').trim().split('\n');
 const ver=await (await fetch('http://127.0.0.1:'+port+'/json/version')).json();assert.equal(new URL(ver.webSocketDebuggerUrl).pathname,bPath);
 const t=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'&&x.url==='about:blank');assert(t);
 sock=await connect(ver.webSocketDebuggerUrl);session=await connect(t.webSocketDebuggerUrl,(e,a)=>{const m=e.method,v=e.params??{};if(m.startsWith('Fetch.')||m.startsWith('Network.')||m.startsWith('Page.')){
  const details={method:m,at:Date.now(),url:v.request?.url??v.response?.url??v.frame?.url,details:v.errorText??v.blockedReason??null};res.events.push(details);save();
  if(m==='Fetch.requestPaused'){const ok=new URL(v.request.url).origin===base;const action=ok?'Fetch.continueRequest':'Fetch.failRequest',params=ok?{requestId:v.requestId}:{requestId:v.requestId,errorReason:'BlockedByClient'};a.send(action,params).catch(err=>{res.continueError=String(err);save();});}
 }});
 await session.send('Page.enable');await session.send('Runtime.enable');await session.send('Network.enable');await session.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
 const nav=await session.send('Page.navigate',{url:base+'/chrome-probe'});res.nav=nav;
 const r=await session.send('Runtime.evaluate',{expression:'document.body?.innerText',returnByValue:true});res.text=r.result?.value;assert.equal(res.text,'DEV110 independent local probe');
 assert(res.requests.some(x=>x.url==='/chrome-probe'&&x.agent==='Chrome'));res.pass=true;save();
}catch(e){res.error=String(e);res.stack=e.stack;save();}
finally{
 try{if(session)await session.send('Fetch.disable');}catch{}
 try{if(sock&&child.exitCode===null)await sock.send('Browser.close');}catch(e){res.closeError=String(e);}
 if(child){let status=await Promise.race([exitPromise,pause(6500).then(()=>null)]);if(!status&&owner&&ps(child.pid)===owner){res.fallback='only exact owned child SIGTERM';child.kill('SIGTERM');status=await Promise.race([exitPromise,pause(5000).then(()=>null)]);}res.pidAbsent=ps(child.pid)===null;}
 try{session?.ws.close();sock?.ws.close()}catch{}
 await new Promise(r=>server.close(r));res.serverClosed=true;save();console.log(JSON.stringify({pass:res.pass??false,error:res.error,requests:res.requests,events:res.events.filter(x=>x.method==='Fetch.requestPaused'||x.method==='Network.loadingFailed'),commands:res.commands.filter(x=>['Page.navigate','Fetch.continueRequest'].includes(x.m)),exit:res.exit},null,2));if(!res.pass)process.exitCode=1;
}
