import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { CodexAppServerInstance } from './codex-app-server';
import { loopbackResponses } from '../../applications/__tests__/fixtures/loopback-responses';
import { compileManagedContext } from '../managed-context';
import type { DriverEvent } from '../driver';

const root='/private/tmp/M17-A103-codex-sandbox.egqiGlaf/production-driver-r2';
const path='/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const model='synthetic-qualification-fixture';
const permissions='fixture_selected';
const tools=['wy_work_context','wy_work_input'];
const bridge='fixture_restricted_work';
const node='/opt/homebrew/bin/node';

for(const mode of ['named','managed-readonly'] as const){
  it('observes actual Codex driver sandbox startup and cold resume: '+mode,async()=>{
    const base=join(root,mode);
    mkdirSync(base,{recursive:true});
    const cwd=join(base,'project'),home=join(base,'homedir'),state=join(base,'codex-state'),tmp=join(base,'tmp');
    for(const folder of [cwd,home,state,tmp])mkdirSync(folder,{mode:0o700});
    const bridgePath=join(base,'bridge.cjs');
    writeFileSync(bridgePath,`const readline=require('node:readline');
const fs=require('node:fs');
fs.appendFileSync(${JSON.stringify(join(base,'bridge-pids.txt'))},String(process.pid)+'\\n');
const list=${JSON.stringify(tools.map(name=>({name,description:'Synthetic loopback authority',inputSchema:{type:'object',properties:{}}})))};
readline.createInterface({input:process.stdin}).on('line',line=>{
 const value=JSON.parse(line);
 if(!Object.hasOwn(value,'id'))return;
 const result=value.method==='initialize'?{protocolVersion:'2025-06-18',serverInfo:{name:'fixture',version:'1'},capabilities:{tools:{}}}:value.method==='tools/list'?{tools:list}:{};
 process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:value.id,result})+'\\n');
});`);
    const body='Synthetic test content with no original user data.\n';
    writeFileSync(join(cwd,'original.txt'),body);
    expect(sha(readFileSync(path))).toBe('c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2');
    const modelPeer=await loopbackResponses(base);
    const env={PATH:'/usr/bin:/bin',HOME:home,CODEX_HOME:state,TMPDIR:tmp,LANG:'en_US.UTF-8',
      HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost'};
    writeFileSync(join(state,'config.toml'),`model = "${model}"
model_provider = "fixture"
model_reasoning_effort = "high"
[model_providers.fixture]
name = "Synthetic local provider"
base_url = "${modelPeer.url}"
wire_api = "responses"
requires_openai_auth = false
request_max_retries = 0
stream_max_retries = 0
[permissions.${permissions}.filesystem]
":root" = "none"
"${cwd}" = "read"

[permissions.${permissions}.network]
enabled = false
`);
    const configFile=join(state,'config.toml');
    const originalConfig=readFileSync(configFile,'utf8');
    const declared=mode==='named'?'default_permissions = "fixture_selected"\n'+originalConfig:
      'developer_instructions = "Synthetic base role"\n'+originalConfig.split('[permissions.')[0];
    writeFileSync(configFile,declared);
    const events:DriverEvent[]=[];
    const use=async(resumeNativeId?:string)=>{
      const driver=new CodexAppServerInstance();
      driver.on(event=>events.push(event));
      try{
        const baseArgs=['-c','analytics.enabled=false','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','features.shell_snapshot=false'];
        const opened=await driver.open({executable:{path,version:'0.173.0'},cwd,env,tier:'ask',model,resumeNativeId,
          extraArgs:mode==='named'?baseArgs:[...baseArgs,'-c',`mcp_servers.${bridge}={command="${node}",args=["${bridgePath}"],required=true}`],
          ...(mode==='named'?{codexCliPermissions:permissions}:{
            readOnly:true,managedEffort:'high',
            managedContext:compileManagedContext({soul:'Synthetic local role',scope:'Read-only local fixture',sop:'Report a plain result',common:'Private test'}),
            requiredMcpServers:[bridge],managedMcpTools:tools,mcpServers:{[bridge]:{command:node,args:[bridgePath]}},
          })});
        if(resumeNativeId)expect(opened.nativeId).toBe(resumeNativeId);
        const active=await driver.startTurn({clientInputId:resumeNativeId?'resume':'initial',
          text:resumeNativeId?'P1_LOOPBACK_B':'P1_LOOPBACK_A',model,effort:'high',tier:'ask'});
        await vi.waitFor(()=>expect(events).toContainEqual(expect.objectContaining({type:'turn.completed',nativeTurnId:active.nativeTurnId,status:'completed'})),{timeout:10000,interval:25});
        return opened.nativeId;
      }finally{await driver.close();}
    };
    let contexts: Record<string,unknown>[]=[];
    try{
      const id=await use();
      expect(await use(id)).toBe(id);
      const sessions=join(state,'sessions');
      const paths=readdirSync(sessions,{recursive:true}).filter(f=>String(f).endsWith('-'+id+'.jsonl'));
      expect(paths).toHaveLength(1);
      contexts=readFileSync(join(sessions,String(paths[0])),'utf8').trim().split('\n').map(l=>JSON.parse(l)).filter(v=>v.type==='turn_context').map(v=>v.payload);
      expect(contexts).toHaveLength(2);
      for(const context of contexts){
        expect(context).toMatchObject({cwd,model,approval_policy:mode==='named'?'on-request':'never',permission_profile:{type:'managed',network:'restricted',
          file_system:{type:'restricted'}}});
        const entries=(context.permission_profile as {file_system:{entries:unknown[]}}).file_system.entries;
        if(mode==='named'){
          expect(entries).toContainEqual({path:{type:'path',path:cwd},access:'read'});
          expect(entries).toContainEqual({path:{type:'special',value:{kind:'root'}},access:'deny'});
        }
        expect(entries.some(entry=>(entry as {access?:string}).access==='write')).toBe(false);
      }
      expect(modelPeer.requests).toHaveLength(2);
      expect(readFileSync(join(cwd,'original.txt'),'utf8')).toBe(body);
    }finally{
      await modelPeer.close();
      writeFileSync(join(base,'evidence.json'),JSON.stringify({mode,contexts,
        requests:modelPeer.requests.map(r=>({path:r.path,model:r.body.model})),events,
        originalFileUnchanged:readFileSync(join(cwd,'original.txt'),'utf8')===body},null,2)+'\n');
    }
  },45000);
}
