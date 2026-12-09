// D22 P0 native catalog and actual permission boundary. No model turns.
import {it,expect} from 'vitest';
import {mkdirSync,readFileSync,writeFileSync,realpathSync,existsSync,unlinkSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {CodexAppServerInstance} from '@main/core/agent/drivers/codex-app-server';
import {query} from '@anthropic-ai/claude-agent-sdk';
import {prepareMethods,setupNative,codex,versions} from '../native-config.mjs';
import {GIT,PYTHON,PYTHON_VERSION,makeReviewPolicy} from './runtime-policy.mjs';
const hash=(b:any)=>createHash('sha256').update(b).digest('hex');
const cap=(p:any)=>({status:p.status,stdout:p.stdout??'',stderr:p.stderr??'',signal:p.signal,error:p.error?String(p.error.message).slice(0,1000):null});
const withTimeout=<T>(promise:Promise<T>,ms=15000)=>new Promise<T>((ok,no)=>{const timer=setTimeout(()=>no(Error('bounded native initialization timeout')),ms);promise.then(v=>{clearTimeout(timer);ok(v)},e=>{clearTimeout(timer);no(e)})});
it('P0-1 native discovery, P0-2 reviewer environment, P0-3 direct Git (0 model turns)',async()=>{
 const root=realpathSync(process.env.D22_ROOT!);expect(root.startsWith('/private/tmp/willyou-d22-')).toBe(true);
 const methodsDir=resolve(import.meta.dirname,'../../D21'),members=JSON.parse(readFileSync(join(methodsDir,'team.json'),'utf8')).members;
 const rows:any[]=[];const out=join(root,'native-preflight.json');
 const save=()=>writeFileSync(out,JSON.stringify({scope:'actual idle native initialization and local command probes only; no model calls; review sandbox host test path separately identified',nativeModelTurns:0,versions,rows},null,2)+'\n');
 try{
  for(const m of members.filter((x:any)=>['author','reviewer'].includes(x.role))){
   const cwd=join(root,'native-work-'+m.profileId),repo=join(root,'metadata-'+m.profileId);mkdirSync(cwd,{recursive:true});mkdirSync(repo,{recursive:true});
   const mt=prepareMethods(root,m,'preflight-'+m.profileId);
   const cfg=setupNative({root,repoRoot:repo,member:m,taskId:'preflight-'+m.profileId,cwd,methodInfo:mt,allowGitMetadata:repo,oraclePath:join(methodsDir,'oracle')});
   const row:any={member:m.profileId,role:m.role,engine:m.engine,methods:mt.rows.map((x:any)=>({name:x.name,expectedNative:x.nativeName,expectedQualified:x.qualified,digest:x.digest,mainSHA256:hash(readFileSync(x.main)),supportSHA256:hash(readFileSync(x.support))})),hostMethodDelivery:{containsEveryMainAndSupport:mt.rows.every((x:any)=>mt.instructions.includes(JSON.stringify(readFileSync(x.main,'utf8')))&&mt.instructions.includes(JSON.stringify(readFileSync(x.support,'utf8')))),inputSHA256:hash(mt.instructions)},cwd,modelTurns:0,status:'started'};
   rows.push(row);save();
   expect(row.hostMethodDelivery.containsEveryMainAndSupport).toBe(true);
   // Never emit config env values (including provider credentials).
   const localEnv={PATH:cfg.env.PATH,HOME:cfg.env.HOME,TMPDIR:cfg.env.TMPDIR,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_OPTIONAL_LOCKS:'0',PYTHONDONTWRITEBYTECODE:'1',PYTHONNOUSERSITE:'1',LANG:'en_US.UTF-8'};
   row.pinnedRuntime=cap(spawnSync('/bin/sh',['-c','command -v git; command -v python3; python3 --version'],{cwd,env:localEnv,encoding:'utf8',timeout:10000}));
   expect(row.pinnedRuntime.status).toBe(0);expect(row.pinnedRuntime.stdout.split('\n')[0]).toBe(GIT);expect(row.pinnedRuntime.stdout.split('\n')[1]).toBe(join(root,'pinned-python-bin','python3'));expect(row.pinnedRuntime.stdout).toContain(PYTHON_VERSION);
   writeFileSync(join(cwd,'tracked.txt'),'protected candidate');writeFileSync(join(cwd,'test_scratch.py'),'import pathlib,tempfile,unittest\nclass Scratch(unittest.TestCase):\n def test_temp(self):\n  with tempfile.TemporaryDirectory() as d:\n   p=pathlib.Path(d)/"probe.txt"; p.write_text("ok"); self.assertEqual(p.read_text(),"ok")\n');
   for(const a of [['init','-q'],['add','tracked.txt','test_scratch.py']])execFileSync(GIT,a,{cwd,env:localEnv});
   execFileSync(GIT,['-c','user.email=preflight@d22.invalid','-c','user.name=D22 preflight','commit','-qm','private test fixture'],{cwd,env:localEnv});
   const old=execFileSync(GIT,['rev-parse','HEAD'],{cwd,env:localEnv,encoding:'utf8'}).trim();
   if(m.engine==='codex-app-server'){
    const inst=new CodexAppServerInstance();let settle:any;const catalog=new Promise<any>(ok=>settle=ok);let turnEvents=0;const pidEvents:number[]=[];
    const off=inst.on((event:any)=>{if(event.type==='catalog')settle(event);if(event.type.startsWith('turn.'))turnEvents++;if(event.type==='process')pidEvents.push(event.pid)});
    try{
      const opened=await inst.open({executable:cfg.executable,cwd,env:cfg.env,tier:'ask',model:cfg.model,extraArgs:cfg.extraArgs,skillRoots:cfg.integration.skillRoots,readOnly:m.role==='reviewer'});
      const c=await withTimeout(catalog);row.discovery={source:'actual production CodexAppServerInstance exact name+path verification and native catalog event',names:c.skills.map((s:any)=>s.name),nativeId:opened.nativeId,confirmed:opened.confirmed,turnEvents,pidEvents};
      expect(opened.confirmed).toBe(true);expect(turnEvents).toBe(0);
      for(const x of mt.rows)expect(c.skills.filter((s:any)=>s.name===x.nativeName).length).toBe(1);
    }finally{await inst.close();off();}
    if(m.role==='reviewer'){
      const e={...localEnv,CODEX_HOME:cfg.stateRoot};
      const native=(exe:string,args:string[])=>cap(spawnSync(codex,['-s','read-only','sandbox','--',exe,...args],{cwd,env:e,encoding:'utf8',timeout:30000}));
      const marker=join(cwd,'.d22-native-denied');
      row.directNative={write:native('/bin/sh',['-c','printf test > "$1"','preflight',marker]),scratch:native(PYTHON,['-B','-I','-c','import tempfile; print(tempfile.mkdtemp())']),git:native(GIT,['status','--porcelain','--untracked-files=all']),markerAbsent:!existsSync(marker)};
      expect(row.directNative.write.status).not.toBe(0);expect(row.directNative.markerAbsent).toBe(true);expect(row.directNative.git.status).toBe(0);
      // Strict production Codex read-only intentionally remains in force. Tempfile in this native path is blocked;
      // the designed reviewer environment provides write-limited host-owned snapshot tests instead.
      expect(row.directNative.scratch.status).not.toBe(0);
    }
   }else{
    let release!:()=>void;const done=new Promise<void>(ok=>release=ok);
    async function* empty(){await done;return;} // no user input ever leaves this iterator
    const diagnostic:string[]=[];let modelMessages=0;const q=query({prompt:empty(),options:{pathToClaudeCodeExecutable:cfg.executable.path,cwd,env:cfg.env,model:cfg.model,settingSources:[],persistSession:false,strictMcpConfig:true,plugins:cfg.integration.plugins,settings:cfg.integration.claudeSettings,permissionMode:'default',stderr:(x:string)=>diagnostic.push(x.slice(0,100))}});
    const drain=(async()=>{for await(const x of q)if(x.type==='result'||x.type==='assistant')modelMessages++;})().catch(()=>{});
    try{
      const list:any=await withTimeout(q.supportedCommands(),20000);
      row.discovery={source:'actual Claude Agent SDK idle initialized process supportedCommands(); no prompt',names:list.map((s:any)=>s.name),expectedQualified:mt.rows.map((x:any)=>x.qualified),modelMessages};
      for(const x of mt.rows)expect(list.filter((s:any)=>s.name===x.qualified).length).toBe(1);
      expect(modelMessages).toBe(0);
    } finally{release();q.close();await drain;}
    row.sandboxProof=cfg.sandboxProof;
    expect(cfg.sandboxProof?.mode).toBe(m.access);expect(cfg.sandboxProof?.markerDenied).toBe(m.access==='read');
    if(m.role==='reviewer'){
      // Use the same outer OS policy as the actual Claude wrapper (not merely a duplicate policy).
      const sb=join(root,'native-wrappers','preflight-'+m.profileId,'policy.sb');
      const native=(exe:string,args:string[])=>cap(spawnSync('/usr/bin/sandbox-exec',['-f',sb,exe,...args],{cwd,env:localEnv,encoding:'utf8',timeout:30000}));
      const marker=join(cwd,'.d22-native-denied');
      row.directNative={write:native('/bin/sh',['-c','printf test > "$1"','preflight',marker]),scratch:native(PYTHON,['-B','-I','-c','import tempfile; print(tempfile.mkdtemp())']),unittest:native(PYTHON,['-B','-m','unittest','test_scratch']),git:native(GIT,['status','--porcelain','--untracked-files=all']),markerAbsent:!existsSync(marker),policyDigest:hash(readFileSync(sb))};
      expect(row.directNative.write.status).not.toBe(0);expect(row.directNative.markerAbsent).toBe(true);expect(row.directNative.scratch.status).toBe(0);expect(row.directNative.unittest.status).toBe(0);expect(row.directNative.git.status).toBe(0);
    }
   }
   if(m.role==='reviewer'){
     const base=join(root,'host-tests-'+m.profileId);mkdirSync(base);const p=makeReviewPolicy({root,baseDir:base});
     const marker=join(cwd,'.d22-host-denied');
     const directGit=p.run(cwd,'/bin/sh',['-c','command -v git; git --version; git rev-parse HEAD']);
     row.hostTests={policyDigest:p.digest,write:p.run(cwd,'/bin/sh',['-c','printf test > "$1"','preflight',marker]),unittest:p.run(cwd,PYTHON,['-B','-m','unittest','test_scratch']),git:directGit,markerAbsent:!existsSync(marker)};
     expect(row.hostTests.write.status).not.toBe(0);expect(row.hostTests.markerAbsent).toBe(true);expect(row.hostTests.unittest.status).toBe(0);expect(directGit.status).toBe(0);expect(directGit.stdout.split('\n')[0]).toBe(GIT);expect(directGit.stdout).toContain(old);
   }
   row.protectedCommitUnchanged=execFileSync(GIT,['rev-parse','HEAD'],{cwd,env:localEnv,encoding:'utf8'}).trim()===old&&execFileSync(GIT,['status','--porcelain','--untracked-files=all'],{cwd,env:localEnv,encoding:'utf8'}).trim()==='';
   expect(row.protectedCommitUnchanged).toBe(true);row.status='PASS';save();
  }
 }catch(e){save();throw e;}
},120000);
