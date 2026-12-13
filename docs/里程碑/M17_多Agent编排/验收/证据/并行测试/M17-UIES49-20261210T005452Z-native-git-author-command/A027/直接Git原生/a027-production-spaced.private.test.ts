import {createHash} from 'node:crypto';
import {connect} from 'node:net';
import {lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {expect, it, vi} from 'vitest';
import {scopedAuthorResponses} from '../../applications/__tests__/fixtures/a027-scoped-author-peer';
import {CodexAppServerInstance} from './codex-app-server';
import {fixedCandidateCommand,nativeGitAuthorExecutable} from '../../bots/native-git-author-command';
import type {DriverEvent} from '../driver';

const root=process.env.WILLYOU_A027_PRODUCTION_SPACED_ROOT!;
const binary='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const git=nativeGitAuthorExecutable.path;
const sha=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
const save=(name:string,value:unknown)=>writeFileSync(join(root,'evidence',name),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});

it('retains the production fixed finalizer command with actual spaced private Git metadata',async()=>{
 expect(realpathSync(root)).toMatch(/^\/private\/tmp\/willyou-a027-direct-git\.[a-zA-Z0-9]+$/);
 const pre=JSON.parse(readFileSync(join(root,'evidence','host-preflight.json'),'utf8'));
 const frozenSource=JSON.parse(readFileSync(join(root,'adapter-ready.json'),'utf8'));
 const moduleSha=sha(readFileSync(join(root,'source','src/main/core/bots/native-git-author-command.ts')));
 expect(moduleSha).toBe(frozenSource.productionModuleSha256);
 expect(git).toBe(frozenSource.gitExecutable);
 expect(realpathSync(git)).toBe(git);
 expect(sha(readFileSync(git))).toBe(nativeGitAuthorExecutable.digest);
 expect(pre.gitExecutableDigest).toBe(nativeGitAuthorExecutable.digest);
 expect(pre.candidate).toBe('42fa11bf7d249cfae093cf693329ec5545157716');
 expect(pre.base).toBe('744a6c9660214f6060905c23a4aa0c7d001a1fe7');
 expect(pre.privateGit).toBe(join(root,'Writer Material','writer.git'));
 expect(pre.checkout).toBe(join(root,'checkout'));
 expect(pre.common).toBe(join(root,'project','.git'));
 expect(realpathSync(pre.privateGit)).toBe(pre.privateGit);
 expect(lstatSync(pre.privateGit).isSymbolicLink()).toBe(false);
 const binaryDigest=sha(readFileSync(binary)),cwd=pre.checkout,state=join(root,'codex-state');
 const frozen=fixedCandidateCommand({platform:process.platform,arch:process.arch,version:'0.173.0',codexExecutableDigest:binaryDigest,
   gitExecutable:git,writerGit:pre.privateGit,checkout:cwd,sourceHead:pre.base});
 expect(frozen.toolInput.cmd).toContain('--git-dir="'+pre.privateGit+'"');
 expect(frozen.toolInput.cmd).toContain('$(cat "'+join(pre.privateGit,'willyou-candidate')+'")');
 mkdirSync(state,{mode:0o700});
 const peer=await scopedAuthorResponses(root,new Map([['P1_LOOPBACK_A',[frozen.toolInput.cmd]]]));
 peer.setTarget('exec_command');
 const profile='fixture_spaced_writer',model='synthetic-spaced-writer',config=join(state,'config.toml');
 const denyPaths=[pre.common,join(cwd,'.git'),join(cwd,'restricted.txt'),join(pre.project,'restricted.txt'),
   join(pre.privateGit,'objects','info','alternates')];
 const env={PATH:'/usr/bin:/bin',HOME:join(root,'home'),TMPDIR:join(root,'tmp'),CODEX_HOME:state,LANG:'en_US.UTF-8',
   HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost',GIT_CONFIG_GLOBAL:'/dev/null',
   GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'};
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
"${git}" = "read"
"${cwd}" = "read"
"${pre.privateGit}" = "write"
${denyPaths.map(path=>`"${path}" = "deny"`).join('\n')}

[permissions.${profile}.network]
enabled = false
`,{mode:0o600});
 save('expected-before-start.json',{expected:frozen.expected,requestScriptDigest:frozen.requestScriptDigest,profile,binaryDigest,physicalGitDirectory:pre.privateGit,
   allowWrite:pre.privateGit,denyPaths,configDigest:sha(readFileSync(config))});
 const driver=new CodexAppServerInstance(),events:DriverEvent[]=[];
 driver.on(event=>events.push(event));
 let nativeId:string|undefined,nativeTurnId:string|undefined;
 try{
  nativeId=(await driver.open({executable:{path:binary,version:'0.173.0'},cwd,env,model,tier:'ask',codexCliPermissions:profile,
    extraArgs:['-c','features.plugins=false','-c','features.remote_plugin=false','-c','features.shell_snapshot=false','-c','features.hooks=false','-c','analytics.enabled=false']})).nativeId;
  nativeTurnId=(await driver.startTurn({clientInputId:'synthetic-spaced-candidate',text:'P1_LOOPBACK_A',model,tier:'ask'})).nativeTurnId;
  await vi.waitFor(()=>expect(events).toContainEqual(expect.objectContaining({type:'turn.completed',nativeTurnId,status:'completed'})),{timeout:12000,interval:30});
 }finally{
  try{await driver.close();}finally{await peer.close();}
  const pids=events.flatMap(event=>event.type==='process'?[event.pid]:[]);
  const processes=pids.map(pid=>{try{process.kill(pid,0);return{pid,released:false};}catch(error){return{pid,released:(error as NodeJS.ErrnoException).code==='ESRCH'};}});
  const port=Number(new URL(peer.url).port);
  const loopbackClosed=await new Promise<boolean>(resolve=>{
    const socket=connect({host:'127.0.0.1',port});
    socket.once('error',(error:NodeJS.ErrnoException)=>resolve(error.code==='ECONNREFUSED'));
    socket.once('connect',()=>{socket.destroy();resolve(false);});
  });
  save('native-observed.json',{nativeId,nativeTurnId,events,requests:peer.requests.map(request=>request.path),failures:peer.failures});
  save('cleanup.json',{processes,loopbackClosed,port,exit:events.filter(event=>event.type==='exit')});
  expect(processes).toHaveLength(1);
  expect(processes.every(result=>result.released)).toBe(true);
  expect(loopbackClosed).toBe(true);
 }
 const items=events.flatMap(event=>event.type==='item.completed'&&event.itemType==='commandExecution'?[event]:[]);
 expect(items).toHaveLength(1);
 const item=items[0], e=item.payload as {command:string;cwd:string;exitCode:number;aggregatedOutput:string};
 expect(item.nativeThreadId).toBe(nativeId);
 expect(item.nativeTurnId).toBe(nativeTurnId);
 expect(sha(e.command)).toBe(frozen.expected.commandDigest);
 expect(e.command).toBe(frozen.nativeCommand);
 expect(sha(e.cwd)).toBe(frozen.expected.cwdDigest);
 expect(e.exitCode).toBe(0);
 expect(e.aggregatedOutput).toBe(pre.candidate+'\n');
 const started=events.find(event=>event.type==='native'&&event.name==='item/started'&&(event.payload as {item?:{id?:string}}).item?.id===item.nativeItemId);
 expect(started).toMatchObject({payload:{item:{command:frozen.nativeCommand,cwd}}});
 const toolInput=peer.requests.at(-1)!.body.input!.find(value=>value.type==='function_call'&&value.call_id===item.nativeItemId) as {arguments:string}|undefined;
 expect(JSON.parse(toolInput?.arguments??'null')).toEqual(frozen.toolInput);
 expect(peer.requests).toHaveLength(2);
 expect(peer.failures).toEqual([]);
 const sessionRoot=join(state,'sessions');
 const rollouts=readdirSync(sessionRoot,{recursive:true}).map(String).filter(name=>name.endsWith('-'+nativeId+'.jsonl'));
 expect(rollouts).toHaveLength(1);
 const raw=readFileSync(join(sessionRoot,rollouts[0]));
 const contexts=raw.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line)).filter(row=>row.type==='turn_context');
 expect(contexts).toHaveLength(1);
 const ctx=contexts[0].payload;
 expect(ctx).toMatchObject({turn_id:nativeTurnId,cwd,active_permission_profile:{id:profile},permission_profile:{network:'restricted'},
   sandbox_policy:{network_access:false}});
 expect(ctx.permission_profile.file_system.entries.filter((entry:{access:string})=>entry.access==='write')).toEqual([
   {path:{type:'path',path:pre.privateGit},access:'write'}]);
 expect(ctx.permission_profile.file_system.entries).toContainEqual({path:{type:'path',path:pre.common},access:'deny'});
 save('spaced-proof.json',{frozenSource,productionModuleSha256:moduleSha,binaryDigest,profile,nativeId,nativeTurnId,
   nativeItemId:item.nativeItemId,expectedBeforeStart:frozen.expected,actualCommandDigest:sha(e.command),actualCwdDigest:sha(e.cwd),requestScriptDigest:frozen.requestScriptDigest,
   nativeRolloutDigest:sha(raw),actualPrivateGit:pre.privateGit,expectedCommandMatchedStartedAndCompleted:true,
   base:pre.base,candidate:pre.candidate,exitCode:e.exitCode,outputDigest:sha(e.aggregatedOutput)});
},45000);
