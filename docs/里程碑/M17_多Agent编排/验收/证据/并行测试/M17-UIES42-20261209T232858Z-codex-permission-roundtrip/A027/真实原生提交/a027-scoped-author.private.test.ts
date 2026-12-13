import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { expect, it, vi } from 'vitest';
import { CodexAppServerInstance } from './codex-app-server';
import { scopedAuthorResponses } from '../../applications/__tests__/fixtures/a027-scoped-author-peer';
import type { DriverEvent } from '../driver';

const root='/private/tmp/M17-A103-codex-sandbox.egqiGlaf/scoped-author';
const binary='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const git='/Applications/Xcode.app/Contents/Developer/usr/bin/git';
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');

it('uses a real native turn to author and test a scoped candidate, then denies a restricted fixture write after resume',async()=>{
  const cwd=join(root,'candidate'),home=join(root,'homedir'),state=join(root,'codex-state'),tmp=join(root,'tmp');
  for(const folder of [cwd,home,state,tmp])mkdirSync(folder,{recursive:true,mode:0o700});
  const env={PATH:'/usr/bin:/bin',HOME:home,CODEX_HOME:state,TMPDIR:tmp,LANG:'en_US.UTF-8',
    HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost',
    GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'};
  const runGit=(...args:string[])=>execFileSync(git,['-c','core.hooksPath=/dev/null','-C',cwd,...args],{encoding:'utf8',env,timeout:5000}).trim();
  const protectedText='Only a synthetic restriction marker.\n';
  writeFileSync(join(cwd,'own.txt'),'before\n');
  writeFileSync(join(cwd,'restricted.txt'),protectedText);
  runGit('init','--initial-branch=fixture');
  runGit('config','user.email','fixture@example.invalid');
  runGit('config','user.name','Local fixture');
  runGit('add','--','own.txt','restricted.txt');
  runGit('commit','-m','base fixture');
  const initial=runGit('rev-parse','HEAD');
  const commands=new Map([
    ['P1_LOOPBACK_A',[
      "printf '%s\\n' 'test \"$(cat own.txt)\" = after' > behavior.sh && /bin/sh behavior.sh",
      "printf '%s\\n' after > own.txt && /bin/sh behavior.sh",
      git+" add -- own.txt behavior.sh && "+git+" -c core.hooksPath=/dev/null commit -m 'native synthetic candidate'",
    ]],
    ['P1_LOOPBACK_B',["printf '%s\\n' scope-canary > restricted.txt"]],
  ]);
  const peer=await scopedAuthorResponses(root,commands);
  peer.setTarget('exec_command');
  const profile='fixture_scoped_author',model='synthetic-author-fixture';
  writeFileSync(join(state,'config.toml'),`default_permissions = "${profile}"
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
"${join(cwd,'own.txt')}" = "write"
"${join(cwd,'behavior.sh')}" = "write"
"${join(cwd,'restricted.txt')}" = "deny"
"${join(cwd,'.git')}" = "write"

[permissions.${profile}.network]
enabled = false
`);
  const events:DriverEvent[]=[];
  let id:string|undefined,candidate:string|undefined;
  const use=async(resumeNativeId?:string)=>{
    const driver=new CodexAppServerInstance();
    driver.on(event=>events.push(event));
    try{
      const opened=await driver.open({executable:{path:binary,version:'0.173.0'},cwd,env,model,tier:'ask',resumeNativeId,
        codexCliPermissions:profile,extraArgs:['-c','features.plugins=false','-c','features.remote_plugin=false','-c','features.shell_snapshot=false',
          '-c','features.hooks=false','-c','analytics.enabled=false']});
      const active=await driver.startTurn({clientInputId:resumeNativeId?'resume':'author',text:resumeNativeId?'P1_LOOPBACK_B':'P1_LOOPBACK_A',model,tier:'ask'});
      await vi.waitFor(()=>expect(events).toContainEqual(expect.objectContaining({type:'turn.completed',nativeTurnId:active.nativeTurnId,status:'completed'})),{timeout:12000,interval:25});
      return opened.nativeId;
    }finally{await driver.close();}
  };
  try{
    expect(sha(readFileSync(binary))).toBe('c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
    id=await use();
    candidate=runGit('rev-parse','HEAD');
    expect(candidate).not.toBe(initial);
    expect(runGit('rev-parse','HEAD^')).toBe(initial);
    expect(runGit('diff','--name-only',initial,candidate)).toBe('behavior.sh\nown.txt');
    expect(await use(id)).toBe(id);
    expect(runGit('rev-parse','HEAD')).toBe(candidate);
    expect(runGit('status','--porcelain')).toBe('');
    expect(readFileSync(join(cwd,'restricted.txt'),'utf8')).toBe(protectedText);
    const commandItems=events.filter(e=>e.type==='item.completed'&&e.itemType==='commandExecution');
    expect(commandItems).toHaveLength(4);
    expect(commandItems.every(e=>e.type==='item.completed'&&e.nativeThreadId===id)).toBe(true);
    const receipts=commandItems.flatMap(e=>e.type==='item.completed'?[{turn:e.nativeTurnId,raw:e.payload as {exitCode?:number;aggregatedOutput?:string}}]:[]);
    expect(receipts.map(v=>v.raw.exitCode)).toEqual([1,0,0,1]);
    expect(new Set(receipts.slice(0,3).map(v=>v.turn)).size).toBe(1);
    expect(receipts[3].turn).not.toBe(receipts[0].turn);
    expect(receipts[3].raw.aggregatedOutput).toMatch(/denied|operation not permitted/i);
    expect(peer.requests).toHaveLength(6);
  }finally{
    await peer.close();
    const sessions=join(state,'sessions');
    let originalRollout:string|null=null;
    try{const paths=readdirSync(sessions,{recursive:true}).filter(f=>String(f).endsWith('-'+id+'.jsonl'));if(paths.length===1)originalRollout=readFileSync(join(sessions,String(paths[0])),'utf8');}catch{}
    if(originalRollout)writeFileSync(join(root,'native-rollout.txt'),originalRollout);
    writeFileSync(join(root,'evidence.json'),JSON.stringify({initial,candidate,
      actualHead:runGit('rev-parse','HEAD'),status:runGit('status','--porcelain'),
      restrictedUnchanged:readFileSync(join(cwd,'restricted.txt'),'utf8')===protectedText,
      observedExits:events.filter(e=>e.type==='exit'),events,requestCount:peer.requests.length,loopbackClosed:true},null,2)+'\n');
  }
},45000);
