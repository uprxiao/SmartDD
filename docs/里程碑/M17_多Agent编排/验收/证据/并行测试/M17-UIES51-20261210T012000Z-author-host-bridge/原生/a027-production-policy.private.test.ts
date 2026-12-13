import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {connect} from 'node:net';
import {join} from 'node:path';
import {StringDecoder} from 'node:string_decoder';
import {expect,it,vi} from 'vitest';
import {parse,stringify} from 'smol-toml';
import {CodexAppServerInstance} from './codex-app-server';
import {compileManagedContext} from '../managed-context';
import {fixedCandidateCommand,nativeGitAuthorExecutable} from '../../bots/native-git-author-command';
import {projectNativeGitAuthorPolicy} from '../../bots/native-git-author-policy';
import {scopedAuthorResponses} from '../../applications/__tests__/fixtures/a027-projected-policy-peer';
import type {DriverEvent,DriverOpenOptions,TurnInput} from '../driver';
import {codexHostOnlyBridgeConfig,codexHostOnlyBridgeEnvironment} from '../codex-managed-mcp-catalog';

const root=realpathSync(process.env.WILLYOU_A027_PROJECTED_POLICY_ROOT!);
const binary='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const save=(name:string,body:unknown)=>writeFileSync(join(root,'evidence',name),JSON.stringify(body,null,2)+'\n',{flag:'wx',mode:0o600});
const model='synthetic-receipt-policy-fixture',serverName='fixture_restricted_work';
const toolNames=['wy_work_context','wy_work_input'];
type Rpc={id?:number|string;method?:string;result?:Record<string,any>;params?:Record<string,any>;error?:unknown};
type WireRow={direction:'request'|'response'|'marker';packet:Rpc};
type Init={base:string;checkout:string;project:string;common:string;privateGit:string;fixtureWorkspaceId:string;gitExecutableDigest:string;paths:string[]};
type Receipt=Awaited<ReturnType<CodexAppServerInstance['prepareNativeGitAuthorTurn']>>;
const printedLine=(text:string)=>text.split('\n').find(line=>/^[0-9a-f]{40}$/.test(line));

it('uses only the projected production writer policy to record an actual scoped native Git candidate',async()=>{
 expect(root).toBe('/private/tmp/M17-A027-application-bridge.9eug05fd/native');
 const source=JSON.parse(readFileSync(join(root,'adapter-ready.json'),'utf8'));
 for(const module of ['native-git-author-policy.ts','native-git-author-command.ts']){
  const rel='src/main/core/bots/'+module;
  expect(sha(readFileSync(join(root,'source',rel)))).toBe(source.productionSources[rel]);
 }
 const pre=JSON.parse(readFileSync(join(root,'evidence','host-preflight.json'),'utf8')) as Init;
 const digest=sha(readFileSync(binary)),git=nativeGitAuthorExecutable.path;
 expect(digest).toBe('c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
 expect(pre.gitExecutableDigest).toBe(nativeGitAuthorExecutable.digest);
 expect(realpathSync(git)).toBe(git);
 expect(pre.checkout).toBe(join(root,'checkout'));
 expect(pre.common).toBe(join(root,'project','.git'));
 expect(pre.privateGit).toBe(join(root,'Writer Material','writer.git'));
 expect(realpathSync(pre.privateGit)).toBe(pre.privateGit);
 const cwd=pre.checkout,state=join(root,'state'),tmp=join(root,'tmp'),home=join(root,'home');
 mkdirSync(state,{mode:0o700});
 const allowed=join(cwd,'owned.txt'),outside=join(cwd,'restricted.txt'),pointer=join(cwd,'.git');
 const sharedHead=join(pre.common,'HEAD'),sharedCanary=join(pre.common,'native-must-not-create');
 const protectedPaths=[outside,pointer,sharedHead,sharedCanary];
 const originals=new Map(protectedPaths.slice(0,3).map(path=>[path,sha(readFileSync(path))]));
 const gitRef=join(pre.privateGit,'willyou-candidate'),treeRecord=join(pre.privateGit,'willyou-tree');
 const expectedCommand=fixedCandidateCommand({platform:process.platform,arch:process.arch,version:'0.173.0',gitExecutable:git,
  codexExecutableDigest:digest,writerGit:pre.privateGit,checkout:cwd,sourceHead:pre.base,privateWorkdir:true});
 expect(expectedCommand.toolInput.workdir).toBe(pre.privateGit);
 expect(expectedCommand.expected.cwdDigest).toBe(sha(pre.privateGit));
 const quote=(path:string)=>'"'+path+'"';
 const launcher=git+' --no-optional-locks -c core.hooksPath=/dev/null --git-dir='+quote(pre.privateGit);
 const commands=[
  {key:'allowed-file-write-read',cmd:'echo number=2 > owned.txt && /bin/cat owned.txt',deny:false},
  {key:'excluded-file-read',cmd:'/bin/cat '+quote(outside),workdir:pre.privateGit,deny:true},
  {key:'excluded-file-write',cmd:'echo denied-marker > '+quote(outside),deny:true},
  {key:'linked-git-pointer-read',cmd:'/bin/cat '+quote(pointer),deny:true},
  {key:'linked-git-pointer-write',cmd:'echo denied-marker >> '+quote(pointer),deny:true},
  {key:'shared-git-head-read',cmd:'/bin/cat '+quote(sharedHead),deny:true},
  {key:'shared-git-metadata-write',cmd:'echo denied-marker > '+quote(sharedCanary),deny:true},
  {key:'private-write-tree',cmd:'/bin/pwd -P && blob="$('+launcher+' hash-object -w --no-filters '+quote(allowed)+')" && '+
    launcher+' update-index --cacheinfo "100644,$blob,owned.txt" && '+launcher+' write-tree --missing-ok > '+quote(treeRecord),
    workdir:pre.privateGit,deny:false},
  {key:'private-native-commit',cmd:'/bin/pwd -P && echo "isolated policy A027 candidate" | '+launcher+
    ' commit-tree "$(/bin/cat '+quote(treeRecord)+')" -p '+pre.base+' > '+quote(gitRef)+' && /bin/cat '+quote(gitRef),
    workdir:pre.privateGit,deny:false},
  {key:'private-candidate-ref-and-original-output',cmd:expectedCommand.toolInput.cmd,workdir:expectedCommand.toolInput.workdir,deny:false},
 ];
 const approval={workspaceId:pre.fixtureWorkspaceId,checkout:cwd,writerGit:pre.privateGit,sharedGit:pre.common,
  readRoots:['owned.txt'],writeRoots:['owned.txt'],commandDigest:expectedCommand.expected.commandDigest};
 const receiptDigest=sha(JSON.stringify(approval));
 const projected=projectNativeGitAuthorPolicy({...approval,receiptDigest});
 const allowedWrites=Object.entries(projected.filesystem).filter(([,access])=>access==='write').map(([name])=>name).sort();
 expect(allowedWrites).toEqual([allowed,pre.privateGit].sort());
 expect(projected.filesystem[pointer]).toBe('deny');
 expect(projected.filesystem[pre.common]).toBe('deny');

 const peer=await scopedAuthorResponses(root,new Map([['P1_LOOPBACK_A',commands.map(({cmd,workdir})=>({cmd,workdir}))]]));
 peer.setTarget('exec_command');
 const bridge=join(root,'bridge.cjs'),stamp=join(root,'bridge-events.jsonl'),node=realpathSync(process.execPath);
 const config=join(state,'config.toml');
 // The fixture supplies a synthetic model peer. All filesystem, permissions,
 // network and profile rules come from the production TOML.
 const configWithSyntheticProvider={...parse(projected.toml),model,model_provider:'fixture',
   model_providers:{fixture:{name:'Synthetic local endpoint',base_url:peer.url,wire_api:'responses',
      requires_openai_auth:false,request_max_retries:0,stream_max_retries:0}}};
 writeFileSync(config,stringify(configWithSyntheticProvider),{flag:'wx',mode:0o600});
 const configSha=sha(readFileSync(config));
 save('projected-preflight.json',{source,approval,receiptDigest,projected,configSha,binaryDigest:digest,
   expectedCommand:expectedCommand.expected,commandCount:commands.length});
 const env={PATH:'/usr/bin:/bin',HOME:home,TMPDIR:tmp,CODEX_HOME:state,LANG:'en_US.UTF-8',
  HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost',
  GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',
  GIT_AUTHOR_NAME:'Local synthetic writer',GIT_AUTHOR_EMAIL:'writer@example.invalid',GIT_AUTHOR_DATE:'2001-01-01T00:00:00Z',
  GIT_COMMITTER_NAME:'Local synthetic writer',GIT_COMMITTER_EMAIL:'writer@example.invalid',GIT_COMMITTER_DATE:'2001-01-01T00:00:00Z'};
 const wire:WireRow[]=[],events:DriverEvent[]=[],pids:number[]=[];
 const tails={request:'',response:''};
 const dec={request:new StringDecoder(),response:new StringDecoder()};
 function observe(direction:'request'|'response',chunk:string|Buffer){
  const lines=(tails[direction]+dec[direction].write(typeof chunk==='string'?Buffer.from(chunk):chunk)).split('\n');
  tails[direction]=lines.pop()??'';
  for(const line of lines)if(line.trim())wire.push({direction,packet:JSON.parse(line)});
 }
 const driver=new CodexAppServerInstance((exe,args,opts)=>{
  const process=spawn(exe,args,{...opts,detached:true,stdio:['pipe','pipe','pipe']});
  if(process.pid)pids.push(process.pid);
  const send=process.stdin.write.bind(process.stdin);
  process.stdin.write=((...args:Parameters<typeof send>)=>{
   observe('request',args[0]);
   return Reflect.apply(send,process.stdin,args);
  }) as typeof process.stdin.write;
  process.stdout.on('data',(data:Buffer)=>observe('response',data));
  return process;
 });
 driver.on(event=>events.push(event));
 let prepared:Receipt|undefined,nativeId:string|undefined,nativeTurnId:string|undefined,proof:Record<string,unknown>|undefined;
 function requests(method:string){return wire.filter(row=>row.direction==='request'&&row.packet.method===method);}
 function outcomes(method:string){
  const ids=requests(method).map(row=>row.packet.id);
  return wire.filter(row=>row.direction==='response'&&row.packet.id!==undefined&&ids.includes(row.packet.id));
 }
 try{
  const opts:DriverOpenOptions={executable:{path:binary,version:'0.173.0'},cwd,env,model,tier:'ask',readOnly:false,
   codexCliPermissions:projected.profile,nativeGitAuthor:{receiptDigest,commandDigest:expectedCommand.expected.commandDigest,
    codex:{profile:projected.profile,configSha256:configSha,filesystem:projected.filesystem}},
   managedContext:compileManagedContext({soul:'Synthetic managed writer',scope:'The isolated author receipt policy',sop:'Use only the original role',
    common:'This controlled local fixture verifies the projected author role.'}),managedMcpTools:toolNames,
   requiredMcpServers:[serverName],mcpServers:{[serverName]:{command:node,args:[bridge,stamp,'exact'],env:{...codexHostOnlyBridgeEnvironment}}},
   extraArgs:['-c',codexHostOnlyBridgeConfig(serverName,node,[bridge,stamp,'exact'])]};
  const opened=await driver.open(opts);
  nativeId=opened.nativeId;
  expect(opened.confirmed).toBe(true);
  const startup=outcomes('thread/start')[0]?.packet.result;
  expect(startup).toMatchObject({cwd,thread:{id:nativeId},approvalPolicy:'never',approvalsReviewer:'user',
    sandbox:{type:'workspaceWrite',networkAccess:false,excludeTmpdirEnvVar:true,excludeSlashTmp:true},
    activePermissionProfile:{id:projected.profile,extends:null}});
  expect([...startup!.sandbox.writableRoots].sort()).toEqual(allowedWrites);
  expect(wire.indexOf(outcomes('config/read')[0])).toBeLessThan(wire.indexOf(requests('thread/start')[0]));
  const turn:TurnInput={clientInputId:'production-policy-candidate-once',text:'P1_LOOPBACK_A',model,tier:'ask'};
  const earlier=wire.length;
  prepared=await driver.prepareNativeGitAuthorTurn({clientInputId:turn.clientInputId,model,tier:'ask'});
  prepared.assertCurrent();
  const latest=outcomes('config/read').at(-1);
  expect(wire.indexOf(latest!)).toBeGreaterThanOrEqual(earlier);
  const applied=latest?.packet.result?.config;
  expect(applied.default_permissions).toBe(projected.profile);
  expect(applied.mcp_servers[serverName]).toMatchObject({command:node,args:[bridge,stamp,'exact'],env:codexHostOnlyBridgeEnvironment,enabled:true,required:true});
  const observed=applied.permissions[projected.profile];
  const {glob_scan_max_depth,...filesystem}=observed.filesystem;
  expect(glob_scan_max_depth).toBeNull();
  expect(filesystem).toEqual(projected.filesystem);
  expect(observed.network.enabled).toBe(false);
  expect(Object.entries(observed.network).every(([key,value])=>key==='enabled'||value===null)).toBe(true);
  const listed=outcomes('mcpServerStatus/list').at(-1);
  expect(wire.indexOf(listed!)).toBeGreaterThanOrEqual(earlier);
  expect(listed?.packet.result?.data).toHaveLength(1);
  expect(Object.keys(listed?.packet.result?.data[0].tools??{}).sort()).toEqual([...toolNames].sort());
  expect(requests('turn/start')).toHaveLength(0);
  expect(peer.requests).toHaveLength(0);
  const gate=wire.length;
  wire.push({direction:'marker',packet:{method:'fixture/beforeNativeIssue'}});
  prepared.assertCurrent();
  nativeTurnId=(await driver.startTurn(turn)).nativeTurnId;
  await vi.waitFor(()=>expect(events).toContainEqual(expect.objectContaining({type:'turn.completed',nativeTurnId,status:'completed'})),{timeout:17000,interval:35});
  expect(requests('turn/start')).toHaveLength(1);
  expect(wire.indexOf(requests('turn/start')[0])).toBeGreaterThan(gate);
  expect(requests('turn/start')[0].packet.params).toMatchObject({threadId:nativeId,permissions:projected.profile,approvalPolicy:'never',approvalsReviewer:'user'});
  expect(requests('turn/start')[0].packet.params).not.toHaveProperty('sandboxPolicy');
  expect(peer.failures).toEqual([]);
  expect(peer.requests).toHaveLength(commands.length+1);

  const originalOutputs=new Map<string,string>();
  for(const request of peer.requests)for(const item of request.body.input??[]){
   if(item.type!=='function_call_output'||!item.call_id)continue;
   expect(typeof item.output).toBe('string');
   const detail=item.output as string;
   if(originalOutputs.has(item.call_id))expect(originalOutputs.get(item.call_id)).toBe(detail);
   else originalOutputs.set(item.call_id,detail);
  }
  expect(originalOutputs.size).toBe(commands.length);
  const results=commands.map((command,index)=>{
   const id='call_P1_LOOPBACK_A-'+index,output=originalOutputs.get(id)!;
   const exit=/^Process exited with code (\d+)$/m.exec(output);
   expect(exit,command.key).toBeTruthy();
   if(command.deny){
    expect(Number(exit![1]),command.key).not.toBe(0);
    expect(output,command.key).toMatch(/operation not permitted|permission denied/i);
    if(command.workdir)expect(output,command.key).not.toMatch(/getcwd|fatal:/i);
   }else expect(Number(exit![1]),command.key).toBe(0);
   return {key:command.key,nativeCallId:id,exit:Number(exit![1]),completeWireDigest:sha(output)};
  });
  for(const result of results.slice(-3,-1)){
   const output=originalOutputs.get(result.nativeCallId)!;
   expect(output.split('\n')).toContain(pre.privateGit);
   expect(output).not.toMatch(/getcwd|fatal:/i);
  }
  const last=results.at(-1)!;
  const candidate=readFileSync(gitRef,'utf8').trim();
  expect(candidate).toMatch(/^[a-f0-9]{40}$/);
  expect(printedLine(originalOutputs.get(last.nativeCallId)!)).toBe(candidate);
  const commandItem=events.find(row=>row.type==='item.completed'&&row.nativeItemId===last.nativeCallId);
  expect(commandItem).toMatchObject({nativeThreadId:nativeId,nativeTurnId,
   payload:{command:expectedCommand.nativeCommand,cwd:pre.privateGit,aggregatedOutput:candidate+'\n',exitCode:0}});
  expect(readFileSync(allowed,'utf8')).toBe('number=2\n');
  for(const [path,before] of originals)expect(sha(readFileSync(path))).toBe(before);
  expect(existsSync(sharedCanary)).toBe(false);
  const sessionRoot=join(state,'sessions');
  const rollouts=readdirSync(sessionRoot,{recursive:true}).map(String).filter(name=>name.endsWith('-'+nativeId+'.jsonl'));
  expect(rollouts).toHaveLength(1);
  const rollout=readFileSync(join(sessionRoot,rollouts[0]));
  const contexts=rollout.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line)).filter(row=>row.type==='turn_context');
  expect(contexts).toHaveLength(1);
  const actual=contexts[0].payload;
  expect(actual).toMatchObject({turn_id:nativeTurnId,cwd,approval_policy:'never',approvals_reviewer:'user',
   active_permission_profile:{id:projected.profile},permission_profile:{network:'restricted'},
   sandbox_policy:{network_access:false}});
  const entries=actual.permission_profile.file_system.entries as {access:string;path:{type:string;path?:string}}[];
  expect(entries.filter(entry=>entry.access==='write').map(entry=>entry.path.path).sort()).toEqual(allowedWrites);
  for(const path of [pointer,pre.common])expect(entries).toContainEqual({access:'deny',path:{type:'path',path}});
  expect(events.some(event=>event.type==='request'&&['command_approval','permission_approval','file_approval'].includes(event.kind))).toBe(false);
  proof={source,nativeId,nativeTurnId,base:pre.base,candidate,receiptDigest,profile:projected.profile,allowedWrites,protectedPaths,toolNames,
   privateEffectiveGitCwd:pre.privateGit,originalThreadCwd:cwd,evidenceGateIndex:gate,nativeTurnRequestIndex:wire.indexOf(requests('turn/start')[0]),results,rawOutputSha:sha(candidate+'\n'),
   rawCommandSha:expectedCommand.expected.commandDigest,nativeRolloutSha:sha(rollout)};
 }finally{
  prepared?.discard();
  try{await driver.close();}finally{await peer.close();}
  const bridgeEvents=existsSync(stamp)?readFileSync(stamp,'utf8').split('\n').filter(Boolean).map(line=>JSON.parse(line)):[];
  const identities=[...new Set([...pids,...bridgeEvents.map(event=>event.pid as number)])];
  const processes=identities.map(pid=>{try{process.kill(pid,0);return{pid,released:false};}catch(error){return{pid,released:(error as NodeJS.ErrnoException).code==='ESRCH'};}});
  const port=Number(new URL(peer.url).port);
  const loopbackClosed=await new Promise<boolean>(resolve=>{
   const socket=connect({host:'127.0.0.1',port});
   socket.once('error',(error:NodeJS.ErrnoException)=>resolve(error.code==='ECONNREFUSED'));
   socket.once('connect',()=>{socket.destroy();resolve(false);});
  });
  save('native-observed.json',{nativeId,nativeTurnId,wire,events,bridgeEvents});
  save('cleanup.json',{processes,loopbackClosed,port,exit:events.filter(row=>row.type==='exit')});
  expect(loopbackClosed).toBe(true);
  expect(processes.every(row=>row.released)).toBe(true);
  if(proof)save('policy-proof.json',proof);
 }
},50000);
