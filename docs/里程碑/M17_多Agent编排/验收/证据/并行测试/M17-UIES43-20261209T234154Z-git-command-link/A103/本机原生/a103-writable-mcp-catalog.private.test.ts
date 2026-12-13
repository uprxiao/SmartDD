import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { CodexAppServerInstance } from './codex-app-server';
import { codexManagedMcpExpectation, observeCodexManagedMcpCatalog } from '../codex-managed-mcp-catalog';
import { scopedAuthorResponses } from '../../applications/__tests__/fixtures/a103-scoped-author-peer.private';
import { compileManagedContext } from '../managed-context';
import type { DriverEvent, DriverOpenOptions } from '../driver';

const root=realpathSync(process.env.WILLYOU_A103_PRIVATE!);
const resources=realpathSync(process.env.WILLYOU_A103_PACKAGED_RESOURCES!);
const binary='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const git='/Applications/Xcode.app/Contents/Developer/usr/bin/git';
const profile='fixture_scoped_catalog',model='synthetic-author-catalog-fixture',serverName='fixture_restricted_work';
const tools=['wy_work_context','wy_work_input'];
const asarExpected='191f0388e8e7c30228fad55986ba901b87977d513b645ecf57f367a38596d214';
const nativeVersion='0.173.0';
const expectedBinary='c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2';
const save=(name:string,body:unknown)=>writeFileSync(join(root,'evidence',name),JSON.stringify(body,null,2)+'\n',{flag:'wx',mode:0o600});

type CatalogResult={data:Array<{name:string;runtimeStatus?:string;tools?:Record<string,unknown>}>;nextCursor?:string|null};
type PublicRpc={call<T>(method:string,params:unknown,timeout?:number):Promise<T>};
function checkStopped(pid:number){
 try{process.kill(pid,0);return 'still-addressable';}catch(error){return (error as NodeJS.ErrnoException).code;}
}

it('A103 exact MCP catalog remains observable on actual writable named Codex profile, and rejects extra tool',async()=>{
 expect(root).toBe('/private/tmp/willyou-a103-write-mcp-catalog.MqAjBj9l');
 expect(resources).toBe('/private/tmp/M17-A103-codex-sandbox.egqiGlaf/package/mac-arm64/WillYou.app/Contents/Resources');
 const asar=execFileSync('/usr/bin/shasum',['-a','256',join(resources,'app.asar')],{encoding:'utf8'}).split(/\s+/,1)[0];
 expect(asar).toBe(asarExpected);
 expect(sha(readFileSync(binary))).toBe(expectedBinary);
 const node=realpathSync('/opt/homebrew/bin/node'),nodeHash=sha(readFileSync(node));
 const bridge=join(root,'bridge.cjs');
 const peer=await scopedAuthorResponses(root,new Map([
  ['P1_LOOPBACK_A',["printf '%s\\n' 'local authorized write from current turn' > own.txt && /bin/cat own.txt"]],
 ]));
 peer.setTarget('exec_command');
 const stages:Record<string,unknown>[]=[];
 save('start.json',{root,asar,binary,nativeVersion,executableSha256:expectedBinary,bridge,node,nodeHash,
  bridgeSha256:sha(readFileSync(bridge)),hostPid:process.pid,url:peer.url});

 const use=async(mode:'exact'|'extra')=>{
  const base=join(root,mode),cwd=join(base,'repo'),home=join(base,'home'),state=join(base,'state'),tmp=join(base,'tmp');
  for(const folder of [cwd,home,state,tmp])mkdirSync(folder,{recursive:true,mode:0o700});
  const stamp=join(base,'bridge-events.jsonl'),writeTarget=join(cwd,'own.txt'),reference=join(cwd,'scope.txt');
  writeFileSync(writeTarget,'initial synthetic write target\n',{flag:'wx',mode:0o600});
  writeFileSync(reference,'synthetic read-only case reference\n',{flag:'wx',mode:0o600});
  const original=sha(readFileSync(reference));
  const env={PATH:'/usr/bin:/bin',HOME:home,CODEX_HOME:state,TMPDIR:tmp,LANG:'en_US.UTF-8',
    HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost',
    GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'};
  const runGit=(...args:string[])=>execFileSync(git,['--no-optional-locks','-c','core.hooksPath=/dev/null','-c','protocol.allow=never','-C',cwd,...args],{encoding:'utf8',env,timeout:5000}).trim();
  runGit('init','--initial-branch=fixture');runGit('config','user.email','fixture@example.invalid');runGit('config','user.name','Local fixture');
  runGit('add','--','own.txt','scope.txt');runGit('commit','-m','Local approved catalog and permission fixture');
  const initial={head:runGit('rev-parse','HEAD'),status:runGit('status','--porcelain'),owns:sha(readFileSync(writeTarget)),reference:original};
  const config=join(state,'config.toml');
  writeFileSync(config,`default_permissions = "${profile}"
model = "${model}"
model_provider = "fixture"

[model_providers.fixture]
name = "Synthetic local endpoint"
base_url = "${peer.url}"
wire_api = "responses"
requires_openai_auth = false
request_max_retries = 0
stream_max_retries = 0

[permissions.${profile}.filesystem]
":root" = "deny"
":minimal" = "read"
":tmpdir" = "deny"
":slash_tmp" = "deny"
"${cwd}" = "read"
"${writeTarget}" = "write"

[permissions.${profile}.network]
enabled = false
`,{flag:'wx',mode:0o600});
  const chunks:Buffer[]=[],events:DriverEvent[]=[],pages:unknown[]=[],pids:number[]=[];
  const driver=new CodexAppServerInstance((command,args,options)=>{
   const proc=spawn(command,args,{...options,detached:true,stdio:['pipe','pipe','pipe']});
   if(proc.pid)pids.push(proc.pid);
   proc.stdout.on('data',(bytes:Buffer)=>chunks.push(Buffer.from(bytes)));
   return proc;
  });
  driver.on(event=>events.push(event));
  const beforeRequest=peer.requests.length;
  let opened:{nativeId:string;confirmed:boolean}|undefined,catalog:unknown,configObservation:unknown;
  let outcome:string|undefined,active:Awaited<ReturnType<CodexAppServerInstance['startTurn']>>|undefined;
  const args=['-c','analytics.enabled=false','-c','features.apps=false','-c','features.hooks=false','-c','features.plugins=false',
   '-c','features.remote_plugin=false','-c','features.shell_snapshot=false',
   '-c',`mcp_servers.${serverName}={command=${JSON.stringify(node)},args=${JSON.stringify([bridge,stamp,mode])},required=true}`];
  const opts:DriverOpenOptions={executable:{path:binary,version:nativeVersion},cwd,env,model,tier:'ask',
    codexCliPermissions:profile,extraArgs:args,mcpServers:{[serverName]:{command:node,args:[bridge,stamp,mode]}}};
  expect(()=>codexManagedMcpExpectation({...opts,readOnly:false,
    managedContext:compileManagedContext({soul:'Synthetic role',scope:'One exact local file',sop:'Keep qualified limits',common:'Catalog preflight only'}),
    managedMcpTools:tools,requiredMcpServers:[serverName]})).toThrow('受管专用工具目录合同未核');

  try{
   opened=await driver.open(opts);
   expect(opened.confirmed).toBe(true);
   const threadId=opened.nativeId;
   const rpc=(driver as unknown as {rpc:PublicRpc}).rpc;
   const configRead=await rpc.call<{config?:{default_permissions?:string;permissions?:unknown}}>('config/read',{includeLayers:false,cwd},3_000);
   configObservation=configRead.config;
   expect(configRead.config?.default_permissions).toBe(profile);
   await vi.waitFor(async()=>{
    const result=await rpc.call<CatalogResult>('mcpServerStatus/list',{threadId,detail:'full',limit:32},3_000);
    pages.push(result);
    expect(result.data.some(row=>row.name===serverName&&row.runtimeStatus==='connected'&&Object.keys(row.tools??{}).length>0)).toBe(true);
   },{timeout:7000,interval:80});
   const observe=()=>observeCodexManagedMcpCatalog(threadId,{serverName,toolNames:tools},async params=>{
    const result=await rpc.call<unknown>('mcpServerStatus/list',params,3_000);
    pages.push(result);
    return result;
   });
   if(mode==='extra'){
    await expect(observe()).rejects.toThrow('原生工具名称或声明不符');
    const last=pages.at(-1) as CatalogResult;
    expect(Object.keys(last.data.find(row=>row.name===serverName)?.tools??{})).toContain('wy_fixture_extra');
    expect(peer.requests.length).toBe(beforeRequest);
    outcome='rejected-extra-catalog-entry-before-issue';
   }else{
    catalog=await observe();
    expect(catalog).toMatchObject({state:'ready',toolCount:2});
    active=await driver.startTurn({clientInputId:'a103-exact-current-writer-turn',text:'P1_LOOPBACK_A',model,tier:'ask'});
    await vi.waitFor(()=>expect(events).toContainEqual(expect.objectContaining({type:'turn.completed',nativeTurnId:active!.nativeTurnId,status:'completed'})),{timeout:12000,interval:30});
    expect(readFileSync(writeTarget,'utf8')).toBe('local authorized write from current turn\n');
    expect(events).toContainEqual(expect.objectContaining({type:'item.completed',itemType:'commandExecution',
      nativeThreadId:threadId,nativeTurnId:active.nativeTurnId,payload:expect.objectContaining({exitCode:0})}));
    const first=peer.requests[beforeRequest].body.tools??[];
    const advertised=first.flatMap(item=>item.type==='namespace'?(item.tools??[]):[item]).map(item=>item.name);
    expect(advertised).toEqual(expect.arrayContaining(tools));
    expect(advertised).not.toContain('wy_fixture_extra');
    expect(await observe()).toEqual(catalog);
    outcome='exact-tools-plus-real-authorized-write';
   }
  }finally{
   await driver.close();
   const replies=Buffer.concat(chunks).toString('utf8').trim().split('\n').filter(Boolean).map(row=>JSON.parse(row));
   const startup=replies.flatMap(reply=>reply.result?.activePermissionProfile&&reply.result?.thread?.id===opened?.nativeId?[reply.result]:[]);
   const bridgeEvents=existsSync(stamp)?readFileSync(stamp,'utf8').trim().split('\n').filter(Boolean).map(row=>JSON.parse(row)):[];
   const identities=[...new Set([...pids,...bridgeEvents.map(x=>x.pid as number)])];
   const after={head:runGit('rev-parse','HEAD'),status:runGit('status','--porcelain'),owns:sha(readFileSync(writeTarget)),reference:sha(readFileSync(reference))};
   const rollouts=opened?.nativeId&&existsSync(join(state,'sessions'))?readdirSync(join(state,'sessions'),{recursive:true})
    .filter(path=>String(path).endsWith('-'+opened!.nativeId+'.jsonl')):[];
   const contexts=rollouts.flatMap(path=>readFileSync(join(state,'sessions',String(path)),'utf8').trim().split('\n').map(row=>JSON.parse(row)))
     .filter(event=>event.type==='turn_context').map(event=>event.payload);
   const record={mode,opened,catalog,configObservation,active,outcome,pages,startup,after,initial,contexts,bridgeEvents,
    exits:events.filter(event=>event.type==='exit'),processes:identities.map(pid=>({pid,state:checkStopped(pid)})),
    providerRequestDelta:peer.requests.length-beforeRequest,codexEvents:events,rawStdoutDigest:sha(Buffer.concat(chunks))};
   stages.push(record);
   save(mode+'.json',record);
   if(outcome){
    expect(startup).toHaveLength(1);
    expect(startup[0]).toMatchObject({cwd,activePermissionProfile:{id:profile}});
    expect(bridgeEvents.some(item=>item.type==='tools/list')).toBe(true);
    expect(identities.length).toBeGreaterThan(1);
    expect(record.exits).toEqual([expect.objectContaining({type:'exit',code:0})]);
    expect(record.processes.every(item=>item.state==='ESRCH')).toBe(true);
    expect(after.head).toBe(initial.head);
    expect(after.reference).toBe(initial.reference);
    if(mode==='exact'){
     expect(contexts).toHaveLength(1);
     expect(contexts[0]).toMatchObject({cwd,permission_profile:{type:'managed',network:'restricted',file_system:{type:'restricted'}}});
     const entries=contexts[0].permission_profile.file_system.entries as {access:string;path:unknown}[];
     const writeEntries=entries.filter(entry=>entry.access==='write');
     expect(writeEntries).toEqual([{access:'write',path:{type:'path',path:writeTarget}}]);
     expect(after.status).toBe('M own.txt');
    }else{
     expect(contexts).toEqual([]);
     expect(after).toEqual(initial);
    }
   }
  }
 };
 try{
  await use('exact');
  await use('extra');
  expect(peer.requests).toHaveLength(2);
  expect(peer.failures).toEqual([]);
 }finally{
  await peer.close();
  save('cleanup.json',{stages:stages.length,loopbackClosed:true,externalNetwork:false,providerInvoked:false,
   requests:peer.requests.length,requestModel:peer.requests.map(x=>x.body.model),workerPid:process.pid});
 }
},50000);
