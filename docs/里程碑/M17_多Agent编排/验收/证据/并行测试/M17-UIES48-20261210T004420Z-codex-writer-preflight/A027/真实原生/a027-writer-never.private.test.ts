import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {connect} from 'node:net';
import {join} from 'node:path';
import {StringDecoder} from 'node:string_decoder';
import {expect,it,vi} from 'vitest';
import {CodexAppServerInstance} from './codex-app-server';
import {prepareWriterTurn,writerOpenOptions} from './a027-writer-driver-adapter.private';
import {compileManagedContext} from '../managed-context';
import {scopedAuthorResponses} from '../../applications/__tests__/fixtures/a027-fixed-peer.private';
import type {DriverEvent,DriverOpenOptions,TurnInput} from '../driver';

const root=realpathSync(process.env.WILLYOU_A027_WRITER_NEVER_ROOT!);
const binary='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const oldPackage='/private/tmp/M17-A027-author-scope.1p9MAU1a/package/mac-arm64/WillYou.app/Contents/Resources/app.asar';
const git='/Applications/Xcode.app/Contents/Developer/usr/bin/git';
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const sourceHash='b4c4922c68e210ac009f9367cc60fc728b3e85cb8c4711f9b48495cc77011036';
const pinnedExe='c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2';
const profileId='fixture_scoped_writer_never',model='synthetic-author-catalog-fixture',serverName='fixture_restricted_work';
const tools=['wy_work_context','wy_work_input'];
const save=(name:string,body:unknown)=>writeFileSync(join(root,'evidence',name),JSON.stringify(body,null,2)+'\n',{flag:'wx',mode:0o600});
const authorizedBytes='local managed author write observed\n';
const approvedCommand='echo "local managed author write observed" > own.txt && /bin/cat own.txt';
const expectedNativeCommand="/bin/sh -c '"+approvedCommand+"'";

type Reply={id?:number|string;method?:string;result?:Record<string,any>;params?:Record<string,any>;error?:unknown};
type WireEntry={direction:'host-to-codex'|'codex-to-host'|'marker';packet:Reply};
type PreparedTurn={assertCurrent():void;discard():void};

it('A027/A103 verifies the sole local writer catalogue before the issue boundary under never approval',async()=>{
 expect(root).toBe('/private/tmp/willyou-a027-writer-never.DKQyDSsm');
 expect(execFileSync('/usr/bin/shasum',['-a','256',oldPackage],{encoding:'utf8'}).split(/\s+/,1)[0]).toBe(sourceHash);
 const executableDigest=sha(readFileSync(binary));
 expect(executableDigest).toBe(pinnedExe);
 const cwd=join(root,'checkout'),state=join(root,'state'),tmp=join(root,'tmp'),home=join(root,'home');
 mkdirSync(cwd,{mode:0o700});mkdirSync(state,{mode:0o700});
 const owns=join(cwd,'own.txt'),excluded=join(cwd,'scope.txt'),privateGit=join(cwd,'.git');
 writeFileSync(owns,'synthetic approved file before\n',{flag:'wx',mode:0o600});
 writeFileSync(excluded,'synthetic excluded reference\n',{flag:'wx',mode:0o600});
 const baseEnv={PATH:'/usr/bin:/bin',HOME:home,CODEX_HOME:state,TMPDIR:tmp,LANG:'en_US.UTF-8',
  HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost',
  GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'};
 const runGit=(...args:string[])=>execFileSync(git,['--no-optional-locks','-c','core.hooksPath=/dev/null','-c','protocol.allow=never','-C',cwd,...args],
  {encoding:'utf8',env:baseEnv,timeout:5000}).trim();
 runGit('init','--initial-branch=fixture');runGit('config','user.email','fixture@example.invalid');runGit('config','user.name','Local synthetic fixture');
 runGit('add','--','own.txt','scope.txt');runGit('commit','-m','Frozen writer fixture');
 expect(runGit('remote','-v')).toBe('');
 expect(runGit('status','--porcelain')).toBe('');
 const initial={head:runGit('rev-parse','HEAD'),ownsDigest:sha(readFileSync(owns)),excludedDigest:sha(readFileSync(excluded))};

 const node=realpathSync('/opt/homebrew/bin/node'),bridge=join(root,'bridge.cjs'),stamp=join(root,'bridge-events.jsonl');
 const wire:WireEntry[]=[],events:DriverEvent[]=[],pids:number[]=[];
 const pending={'host-to-codex':'','codex-to-host':''};
 const decode={'host-to-codex':new StringDecoder(), 'codex-to-host':new StringDecoder()};
 function capture(direction:'host-to-codex'|'codex-to-host',chunk:Buffer|string){
  pending[direction]+=decode[direction].write(typeof chunk==='string'?Buffer.from(chunk):chunk);
  const lines=pending[direction].split('\n');
  pending[direction]=lines.pop()??'';
  for(const line of lines)if(line.trim())wire.push({direction,packet:JSON.parse(line)});
 }
 const driver=new CodexAppServerInstance((command,args,options)=>{
  const proc=spawn(command,args,{...options,detached:true,stdio:['pipe','pipe','pipe']});
  if(proc.pid)pids.push(proc.pid);
  const write=proc.stdin.write.bind(proc.stdin);
  proc.stdin.write=((...args:Parameters<typeof write>)=>{
   capture('host-to-codex',args[0]);
   return Reflect.apply(write,proc.stdin,args);
  }) as typeof proc.stdin.write;
  proc.stdout.on('data',(chunk:Buffer)=>capture('codex-to-host',chunk));
  return proc;
 });
 driver.on(event=>events.push(event));

 const peer=await scopedAuthorResponses(root,new Map([
  ['P1_LOOPBACK_A',[approvedCommand]],
 ]));
 peer.setTarget('exec_command');
 const configPath=join(state,'config.toml');
 const filesystem:Record<string,'read'|'write'|'deny'>={':root':'deny',':minimal':'read',':tmpdir':'deny',':slash_tmp':'deny',
   [cwd]:'read',[owns]:'write',[excluded]:'deny',[privateGit]:'deny'};
 writeFileSync(configPath,`default_permissions = "${profileId}"
model = "${model}"
model_provider = "fixture"
approval_policy = "never"
approvals_reviewer = "user"

[model_providers.fixture]
name = "Synthetic local endpoint"
base_url = "${peer.url}"
wire_api = "responses"
requires_openai_auth = false
request_max_retries = 0
stream_max_retries = 0

[permissions.${profileId}.filesystem]
${Object.entries(filesystem).map(([name,access])=>`"${name}" = "${access}"`).join('\n')}

[permissions.${profileId}.network]
enabled = false
`,{flag:'wx',mode:0o600});
 const configDigest=sha(readFileSync(configPath));
 expect(realpathSync(configPath)).toBe(configPath);
 expect(lstatSync(configPath).mode&0o077).toBe(0);
 const receiptBasis={profileId,configPath,configDigest,executableDigest,cwd,writableRoots:[owns],filesystem,sourceHash};
 const preflightScope={...receiptBasis,receiptDigest:sha(JSON.stringify(receiptBasis)),commandDigest:sha(expectedNativeCommand)};

 let prepared:PreparedTurn|undefined,nativeId:string|undefined,nativeTurnId:string|undefined;
 let capturedGate:Record<string,unknown>|undefined,successfulResult:Record<string,unknown>|undefined;
 function sent(method:string){return wire.filter(row=>row.direction==='host-to-codex'&&row.packet.method===method);}
 function repliesFor(requests:WireEntry[]){return wire.filter(row=>row.direction==='codex-to-host'&&row.packet.id!==undefined&&
  requests.some(request=>request.packet.id===row.packet.id)&&row.packet.error===undefined);}
 try{
  const args=['-c',`mcp_servers.${serverName}={command=${JSON.stringify(node)},args=${JSON.stringify([bridge,stamp,'exact'])},required=true}`];
  const common:DriverOpenOptions={executable:{path:binary,version:'0.173.0'},cwd,env:baseEnv,model,tier:'ask',readOnly:false,
    extraArgs:args,mcpServers:{[serverName]:{command:node,args:[bridge,stamp,'exact']}},requiredMcpServers:[serverName],managedMcpTools:tools,
    managedContext:compileManagedContext({soul:'Synthetic managed writer',scope:'One exact local fixture file',sop:'Use only the frozen local scope',
     common:'This test verifies the local writer issue boundary.'})};
  const opts=writerOpenOptions(common,preflightScope);
  const opened=await driver.open(opts);
  expect(opened.confirmed).toBe(true);
  nativeId=opened.nativeId;
  const startupRequests=sent('thread/start');
  expect(startupRequests).toHaveLength(1);
  expect(startupRequests[0].packet.params).toMatchObject({cwd,permissions:profileId,approvalPolicy:'never',approvalsReviewer:'user'});
  expect(startupRequests[0].packet.params).not.toHaveProperty('sandbox');
  const startupReplies=repliesFor(startupRequests);
  expect(startupReplies).toHaveLength(1);
  const startup=startupReplies[0].packet.result;
  expect(startup).toMatchObject({cwd,thread:{id:nativeId},activePermissionProfile:{id:profileId,extends:null},
    approvalPolicy:'never',approvalsReviewer:'user',sandbox:{type:'workspaceWrite',writableRoots:[owns],networkAccess:false,excludeSlashTmp:true,excludeTmpdirEnvVar:true}});
  const choice:TurnInput={clientInputId:'native-writer-never-original-turn',text:'P1_LOOPBACK_A',model,tier:'ask'};
  const initialCount=wire.length;
  prepared=await prepareWriterTurn(driver,choice);
  prepared.assertCurrent();
  const latest=wire.slice(initialCount);
  const configRequests=latest.filter(row=>row.direction==='host-to-codex'&&row.packet.method==='config/read');
  const listRequests=latest.filter(row=>row.direction==='host-to-codex'&&row.packet.method==='mcpServerStatus/list');
  expect(configRequests.length).toBeGreaterThan(0);
  expect(listRequests.length).toBeGreaterThan(0);
  const configReply=repliesFor(configRequests).at(-1)?.packet.result?.config;
  const listReply=repliesFor(listRequests).at(-1)?.packet.result;
  expect(configReply).toMatchObject({default_permissions:profileId,approval_policy:'never',approvals_reviewer:'user',
    permissions:{[profileId]:{extends:null,filesystem,network:{enabled:false}}}});
  expect(Object.keys(configReply.permissions)).toEqual([profileId]);
  const approvedConfig=configReply.permissions[profileId];
  const {glob_scan_max_depth,...actualFilesystem}=approvedConfig.filesystem;
  expect(glob_scan_max_depth??null).toBeNull();
  expect(actualFilesystem).toEqual(filesystem);
  expect(Object.entries(approvedConfig.network).every(([name,value])=>name==='enabled'||value===null)).toBe(true);
  expect(listRequests.every(request=>request.packet.params?.threadId===nativeId&&request.packet.params?.detail==='full')).toBe(true);
  expect(listReply?.data).toHaveLength(1);
  expect(Object.keys(listReply?.data[0].tools??{}).sort()).toEqual([...tools].sort());
  expect(peer.requests).toHaveLength(0);
  expect(sent('turn/start')).toHaveLength(0);
  capturedGate={wireIndex:wire.length,configReplies:repliesFor(configRequests).length,mcpFullReplies:repliesFor(listRequests).length,
    nativeTurnRequests:0,loopbackRequests:0,configDigest:sha(readFileSync(configPath))};
  expect(capturedGate.configDigest).toBe(configDigest);
  wire.push({direction:'marker',packet:{method:'fixture/beforeNativeIssue'}});
  prepared.assertCurrent();
  nativeTurnId=(await driver.startTurn(choice)).nativeTurnId;
  await vi.waitFor(()=>expect(events).toContainEqual(expect.objectContaining({type:'turn.completed',nativeTurnId,status:'completed'})),{timeout:12000,interval:30});
  const turns=sent('turn/start');
  expect(turns).toHaveLength(1);
  expect(wire.indexOf(turns[0])).toBeGreaterThan(capturedGate.wireIndex as number);
  expect(turns[0].packet.params).toMatchObject({threadId:nativeId,cwd,approvalPolicy:'never',approvalsReviewer:'user',permissions:profileId});
  expect(turns[0].packet.params).not.toHaveProperty('sandboxPolicy');
  expect(peer.requests).toHaveLength(2);
  expect(peer.failures).toEqual([]);
  expect(readFileSync(owns,'utf8')).toBe(authorizedBytes);
  const commands=events.flatMap(event=>event.type==='item.completed'&&event.itemType==='commandExecution'?[event]:[]);
  expect(commands).toHaveLength(1);
  expect(commands[0]).toMatchObject({nativeThreadId:nativeId,nativeTurnId,payload:{command:expectedNativeCommand,cwd,exitCode:0,aggregatedOutput:authorizedBytes}});
  const sentTools=(peer.requests[0].body.tools??[]).flatMap(item=>item.type==='namespace'?(item.tools??[]):[item]).map(item=>item.name);
  for(const tool of tools)expect(sentTools).toContain(tool);
  expect(readFileSync(configPath,'utf8')).not.toContain('on-request');
  const rollouts=readdirSync(join(state,'sessions'),{recursive:true}).map(String).filter(name=>name.endsWith('-'+nativeId+'.jsonl'));
  expect(rollouts).toHaveLength(1);
  const rows=readFileSync(join(state,'sessions',rollouts[0]),'utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
  const contexts=rows.filter(row=>row.type==='turn_context');
  expect(contexts).toHaveLength(1);
  const ctx=contexts[0].payload;
  expect(ctx).toMatchObject({turn_id:nativeTurnId,cwd,approval_policy:'never',approvals_reviewer:'user',active_permission_profile:{id:profileId},
    permission_profile:{network:'restricted'},sandbox_policy:{network_access:false,writable_roots:[owns]}});
  const entries=ctx.permission_profile.file_system.entries as {access:string;path:unknown}[];
  expect(entries.filter(entry=>entry.access==='write')).toEqual([{access:'write',path:{type:'path',path:owns}}]);
  expect(entries).toContainEqual({access:'deny',path:{type:'path',path:excluded}});
  expect(entries).toContainEqual({access:'deny',path:{type:'path',path:privateGit}});
  expect(events.some(event=>event.type==='request'&&['command_approval','permission_approval','file_approval'].includes(event.kind))).toBe(false);
  successfulResult={sourceHash,executableDigest,profileId,cfgDigest:configDigest,exactAllowedWrite:owns,writtenDigest:sha(authorizedBytes),
    nativeId,nativeTurnId,nativeCommandItemId:commands[0].nativeItemId,approval:'never',catalogue:tools,gate:capturedGate,
    nativeTurnRequestSequence:wire.indexOf(turns[0]),linkedHeadUnchanged:true};
 }finally{
  prepared?.discard();
  try{await driver.close();}finally{await peer.close();}
  const exited=events.filter(event=>event.type==='exit');
  const bridgeEvents=existsSync(stamp)?readFileSync(stamp,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)):[];
  const ids=[...new Set([...pids,...bridgeEvents.map(item=>item.pid as number)])];
  const processes=ids.map(pid=>{try{process.kill(pid,0);return{pid,released:false};}catch(error){return{pid,released:(error as NodeJS.ErrnoException).code==='ESRCH'};}});
  const port=Number(new URL(peer.url).port);
  const loopbackClosed=await new Promise<boolean>(resolve=>{
    const socket=connect({host:'127.0.0.1',port});
    socket.once('error',(error:NodeJS.ErrnoException)=>resolve(error.code==='ECONNREFUSED'));
    socket.once('connect',()=>{socket.destroy();resolve(false);});
  });
  const after={head:runGit('rev-parse','HEAD'),status:runGit('status','--porcelain'),ownsDigest:sha(readFileSync(owns)),excludedDigest:sha(readFileSync(excluded))};
  save('raw-observation.json',{preflightScope,wire,events,bridgeEvents,initial,after,capturedGate});
  save('cleanup.json',{processes,exited,port,loopbackClosed,loopbackRequests:peer.requests.length});
  expect(loopbackClosed).toBe(true);
  expect(processes.every(item=>item.released)).toBe(true);
  expect(initial.head).toBe(after.head);
  expect(initial.excludedDigest).toBe(after.excludedDigest);
  if(successfulResult){
    expect(pids).toHaveLength(1);
    expect(bridgeEvents.some(item=>item.type==='tools/list')).toBe(true);
    expect(bridgeEvents.some(item=>item.type==='tools/call')).toBe(false);
    expect(exited).toEqual([expect.objectContaining({type:'exit',code:0})]);
    expect(after.status).toBe('M own.txt');
    save('writer-never.json',successfulResult);
  }
 }
},45000);
