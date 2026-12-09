// Explicitly called only by the coordinator AFTER exact isolated App/port preflight.
// Import has no network/listener side effect. Only harmless fixed HTML for this one local fixture.
// No credentials, proxying, external resources, arbitrary route contents, or command handling.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {existsSync,writeFileSync} from 'node:fs';
import {PAGES,SIDES,ROOT,ownDirectory} from './a082-contract.mjs';
const html=(p)=>'<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,"><title>'+p.title+'</title></head><body><main id="a082-local-marker"><h1>'+p.marker+'</h1><p>独立合成测试原件；无脚本、外部资源、登录或真实业务。</p></main></body></html>';
export function classifyA082StaticGet({method,url,headers,remoteAddress},armedSide){
 if(!armedSide||!SIDES.includes(armedSide))return {ok:false,reason:'not-exact-armed-stage'};
 const good=PAGES[armedSide];
 if(method!=='GET'||url!==good.path)return {ok:false,reason:'unexpected-exact-local-route-or-method'};
 if(remoteAddress!=='127.0.0.1'||headers?.host!=='127.0.0.1:48682')return {ok:false,reason:'not-exact-ipv4-loopback'};
 if(headers?.authorization||headers?.cookie||headers?.['proxy-authorization']||headers?.upgrade||headers?.['transfer-encoding']||Number(headers?.['content-length']||0)!==0)return {ok:false,reason:'unexpected-auth-or-body'};
 return {ok:true,side:armedSide,page:good};
}
export async function startA082StaticPages({output,runGuard}){
 ownDirectory(output);assert(output.startsWith(ROOT+'/'));assert(typeof runGuard==='function');assert.equal(await runGuard(),true);
 const file=join(output,'a082-static-http.json');assert(!existsSync(file));
 const report={kind:'A082 exact local test HTML only',binding:'127.0.0.1:48682',phase:0,armed:null,requests:[],unexpected:[],startedAt:new Date().toISOString(),closed:false};
 const save=()=>writeFileSync(file,JSON.stringify(report,null,2)+'\n',{mode:0o600});
 const sockets=new Set();let busy=false;
 const server=createServer((req,res)=>{
   const armed=report.armed,check=classifyA082StaticGet({method:req.method,url:req.url,headers:req.headers,remoteAddress:req.socket.remoteAddress},armed?.side);
   if(!check.ok||busy||report.unexpected.length||Date.now()-(armed?.atMs??0)>25000){
     report.unexpected.push({at:new Date().toISOString(),reason:check.ok?'expired-or-duplicate-or-already-stopped':check.reason});report.armed=null;save();
     res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Connection':'close'});res.end('Not an exact fixture request');return;
   }
   busy=true;const side=check.side,p=PAGES[side];
   const row={side,path:p.path,remote:'127.0.0.1',method:'GET',at:new Date().toISOString(),finished:false};report.requests.push(row);report.armed=null;save();
   res.on('finish',()=>{row.finished=true;busy=false;report.phase++;save();});
   res.on('close',()=>{if(!row.finished){busy=false;report.unexpected.push({reason:'actual-fixture-response-did-not-finish',at:new Date().toISOString()});save();}});
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Connection':'close'});res.end(html(p));
 });
 server.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));});
 await new Promise((ok,no)=>{server.once('error',no);server.listen({host:'127.0.0.1',port:48682,exclusive:true},()=>{server.off('error',no);ok();});});
 assert.equal(server.address()?.address,'127.0.0.1');assert.equal(server.address()?.port,48682);save();
 return {
   assertBeforeOpen:async(side)=>{assert.equal(await runGuard(),true);assert(!report.closed&&!busy&&!report.armed&&!report.unexpected.length&&SIDES[report.phase]===side);report.armed={side,atMs:Date.now(),guardChecked:true};save();return true;},
   assertOne:side=>{const rows=report.requests.filter(r=>r.side===side);assert.equal(rows.length,1);assert(rows[0].finished&&!report.unexpected.length&&!busy);return {...rows[0]};},
   snapshot:()=>JSON.parse(JSON.stringify(report)),
   close:async()=>{if(report.closed)return;report.armed=null;for(const s of sockets)s.destroy();await new Promise((ok,no)=>server.close(e=>e?no(e):ok()));report.closed=true;report.endedAt=new Date().toISOString();save();},
 };
}
