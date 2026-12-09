import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {realpathSync,lstatSync,existsSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
const root=realpathSync(process.argv[2]||''),out=process.argv[3],mode=process.argv[4];
assert(/^\/private\/tmp\/willyou-dev109-codex-login\.[A-Za-z0-9]+$/.test(root));
assert(/^\/private\/tmp\/willyou-dev111-subscription-bound\.[A-Za-z0-9]+\/account-shape\.json$/.test(out));
const home=join(root,'home'),state=join(root,'state'),work=join(root,'work'),tmp=join(root,'tmp');
for(const p of [root,home,state,work,tmp])assert(realpathSync(p)===p&&!lstatSync(p).isSymbolicLink()&&!(lstatSync(p).mode&0o077));
const auth=join(state,'auth.json');assert(lstatSync(auth).isFile()&&!lstatSync(auth).isSymbolicLink()); // metadata only
assert(!existsSync(join(state,'config.toml'))&&readdirSync(work).length===0);
assert.equal(readFileSync(join(root,'post-status.txt'),'utf8').trim(),'Logged in using ChatGPT');
const exe=realpathSync('/Users/liubu/.local/bin/codex');assert(exe==='/Users/liubu/.local/lib/node_modules/@openai/codex/bin/codex.js');
if(mode==='--plan'){console.log(JSON.stringify({root,exe,onlyAccountReadRefreshTokenFalse:true,turns:0,rawMetadataNotOutput:true}));process.exit(0);}
assert(mode==='--actual-once'&&process.env.WY_DEV111_INTENT==='approved-private-account-shape-only'&&!existsSync(out));
const env={PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',HOME:home,ZDOTDIR:home,CODEX_HOME:state,TMPDIR:tmp,XDG_CONFIG_HOME:join(home,'config'),XDG_DATA_HOME:join(home,'data')};
const child=spawn(exe,['app-server','-c','cli_auth_credentials_store="file"','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'],{cwd:work,env,stdio:['pipe','pipe','pipe']});
const res={schema:1,kind:'actual off-turn account response shape; no credential read, no raw account fields',pid:child.pid,notificationsCount:0,requestsIssued:0,turns:0,osExit:null};
const exited=new Promise(r=>child.once('exit',(code,signal)=>{res.osExit={code,signal};r();}));child.stderr.on('data',()=>{});
const rl=createInterface({input:child.stdout});let seq=0;const pending=new Map();
rl.on('line',line=>{try{const m=JSON.parse(line);if(m.id!==undefined&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);p(m);}else if(m.id!==undefined){child.stdin.write(JSON.stringify({id:m.id,error:{code:-32601,message:'Account shape probe only'}})+'\n');}else if(m.method)res.notificationsCount++;}catch{}});
const call=(method,params)=>new Promise((r,j)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);j(Error('bounded RPC timeout'));},12000);pending.set(id,m=>{clearTimeout(timer);if(m.error)j(Error('native RPC rejected'));else r(m.result);});res.requestsIssued++;child.stdin.write(JSON.stringify({id,method,params})+'\n');});
try{
 await call('initialize',{clientInfo:{name:'willyou',version:'1'},capabilities:{experimentalApi:true}});
 child.stdin.write(JSON.stringify({method:'initialized'})+'\n');
 const a=await call('account/read',{refreshToken:false});
 assert(a&&typeof a==='object');
 const acc=a.account;
 res.shape={responseFields:Object.keys(a).sort(),accountType:acc?.type??null,accountFields:acc?Object.keys(acc).sort():[],userIdPresent:typeof a.userId==='string'&&a.userId.length>0,workspaceNamePresent:typeof acc?.workspaceName==='string'&&acc.workspaceName.length>0,emailPresent:typeof acc?.email==='string'&&acc.email.length>0,planTypePresent:typeof acc?.planType==='string'&&acc.planType.length>0,requiresOpenaiAuth:typeof a.requiresOpenaiAuth==='boolean'?a.requiresOpenaiAuth:null,accountIdPresent:typeof acc?.accountId==='string'&&acc.accountId.length>0};
 res.success=true;
}catch{res.success=false;}
finally{
 child.stdin.end();const timeout=setTimeout(()=>{if(!res.osExit)child.kill('SIGTERM');},3000);const hard=setTimeout(()=>{if(!res.osExit)child.kill('SIGKILL');},7000);
 await exited;clearTimeout(timeout);clearTimeout(hard);rl.close();res.configRemainsAbsent=!existsSync(join(state,'config.toml'));writeFileSync(out,JSON.stringify(res,null,2)+'\n',{mode:0o600});
}
console.log(JSON.stringify(res));if(!res.success||res.osExit?.code!==0)process.exitCode=1;
