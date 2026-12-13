import {execFileSync, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {expect, test} from 'vitest';
import {materializeAgentPlan} from '../ai/agent-launch-files';
import {codexHostOnlyAppsDisabledConfig,codexHostOnlyBridgeConfig,codexHostOnlyBridgeEnvironment,codexManagedMcpExpectation} from '../agent/codex-managed-mcp-catalog';
import {assertCodexWriterMergedConfig,codexManagedWriterPolicy} from '../agent/codex-managed-writer-policy';
import {readCodexSubscriptionAccount} from '../agent/codex-subscription-binding';
import {materializeCodexWriterConfiguration} from '../agent/codex-writer-launch-files';
import type {DriverOpenOptions} from '../agent/driver';
import {JsonlRpcPeer} from '../agent/jsonl-rpc';
import {compileManagedContext} from '../agent/managed-context';
import {resolveProfileLaunch,type ProfileLaunch,type ProfileLaunchInput} from '../agent/profile-launch';
import {fixedCandidateCommand,nativeCommandExecutableDigest,nativeGitAuthorExecutable} from './native-git-author-command';
import {projectNativeGitAuthorPolicy} from './native-git-author-policy';

const root=realpathSync(process.env.WY_OFFLINE_ROOT!);
const codex=realpathSync(process.env.WY_OFFLINE_CODEX!);
const baseUrl='http://127.0.0.1:1';
const syntheticKey='private-offline-fixture-marker';
const unrelatedKey='unrelated-private-environment-marker';
const unrelatedAuth='unrelated offline login file fixture\n';
const model='private-fixture-author-model';
const alternate='private-fixture-unselected-model';
const sha=(bytes:string|Buffer)=>createHash('sha256').update(bytes).digest('hex');
const binaryDigest=async(path:string)=>{
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(path))hash.update(chunk);
  return hash.digest('hex');
};
const checkedFiles=(state:string)=>['config.toml','environments.toml'].map(name=>{
  const path=join(state,name),details=lstatSync(path,{bigint:true});
  return {name,digest:sha(readFileSync(path)),mode:(details.mode&0o777n).toString(8),inode:details.ino.toString()};
});

test('A027/A038 actual author launch projection survives two native offline config reads',async()=>{
  const home=join(root,'home'),loginRoot=join(home,'.codex'),cwd=join(root,'worktree'),
    userData=join(root,'user-data'),writerGit=join(root,'writer.git'),sharedGit=join(root,'shared.git');
  for(const path of [loginRoot,cwd,userData,writerGit,sharedGit])mkdirSync(path,{mode:0o700});
  const unrelatedAuthPath=join(loginRoot,'auth.json');
  writeFileSync(unrelatedAuthPath,unrelatedAuth,{mode:0o600});
  writeFileSync(join(cwd,'result.txt'),'private checkout fixture\n',{mode:0o600});
  const baseEnv={
    HOME:home,CODEX_HOME:loginRoot,PATH:'/usr/bin:/bin',LANG:'C.UTF-8',
    HTTP_PROXY:baseUrl,HTTPS_PROXY:baseUrl,ALL_PROXY:baseUrl,http_proxy:baseUrl,https_proxy:baseUrl,all_proxy:baseUrl,
    NO_PROXY:'',no_proxy:'',OPENAI_API_KEY:unrelatedKey,SSH_AUTH_SOCK:join(root,'unrelated.sock'),
  };
  const [codexSha,gitSha]=await Promise.all([binaryDigest(codex),binaryDigest(nativeGitAuthorExecutable.path)]);
  expect(codexSha).toBe(nativeCommandExecutableDigest);
  expect(gitSha).toBe(nativeGitAuthorExecutable.digest);
  const version='0.173.0',executable={path:codex,version};
  expect(execFileSync(codex,['--version'],{env:{HOME:home,PATH:'/usr/bin:/bin'},cwd,encoding:'utf8',timeout:5000}).trim())
    .toBe('codex-cli '+version);
  const command=fixedCandidateCommand({
    platform:process.platform,arch:process.arch,version,codexExecutableDigest:codexSha,
    gitExecutable:nativeGitAuthorExecutable.path,writerGit,checkout:cwd,sourceHead:'a'.repeat(40),privateWorkdir:true,
  });
  const receiptDigest='b'.repeat(64),commandDigest=command.expected.commandDigest;
  const projected=projectNativeGitAuthorPolicy({
    workspaceId:'actual-launch-offline-fixture',checkout:cwd,writerGit,sharedGit,readRoots:['result.txt'],writeRoots:['result.txt'],
    receiptDigest,commandDigest,
  });
  const configToml=projected.toml;
  const permit={receiptDigest,commandDigest,codex:{profile:projected.profile,configSha256:sha(configToml),filesystem:projected.filesystem}};
  const row={contextWindow:8192,offline:false,availability:{codex:'available' as const,claude:'unavailable' as const,antigravity:'unavailable' as const}};
  const provider={
    id:'private-author-provider',name:'Offline author provider',preset:null,endpoints:{responses:baseUrl+'/v1'},hasKey:true,authType:'bearer' as const,
    identityRevision:1,models:[{...row,id:model,name:model},{...row,id:alternate,name:alternate}],recommended:{},refreshedAt:null,
  };
  const input:ProfileLaunchInput={
    config:{id:'offline-author-config',name:'Offline author',toolId:'offline-codex',kind:'codex',source:'provider',
      providerId:provider.id,models:[model],defaultModel:model,homeVisible:true,isDefault:false,loggedOut:false,
      nameCustomized:false,order:0,available:true,legacyReason:null},
    tool:{id:'offline-codex',kind:'codex',executable:codex,installed:true,login:'subscription',version},
    provider,key:syntheticKey,cwd,userData,runId:'11111111-1111-4111-a111-111111111111',baseEnv,model,governed:true,
  };
  const ordinary=resolveProfileLaunch(input);
  const author={permit,configToml};
  const first=resolveProfileLaunch({...input,codexAuthor:author});
  const second=resolveProfileLaunch({...input,codexAuthor:author,runId:'22222222-2222-4222-a222-222222222222'});
  expect(first.stateRoot).not.toBe(ordinary.stateRoot);
  expect(first.stateRoot).not.toBe(loginRoot);
  expect(first.stateRoot).toMatch(/\/user-data\/agents\/codex\/[a-f0-9]{32}$/u);
  expect(first.plan.codexRoot).toBe(first.stateRoot);
  expect(second.stateRoot).toBe(first.stateRoot);
  expect(first.compatibility.providerId).toBe(provider.id);
  expect(first.env.CODEX_HOME).toBe(first.stateRoot);
  expect(first.env.HOME).toBe(join(first.stateRoot,'home'));
  expect(first.env.OPENAI_API_KEY===syntheticKey).toBe(true);
  expect(first.env.SSH_AUTH_SOCK).toBeUndefined();
  const stateRoot=first.stateRoot;
  const authFile=join(stateRoot,'auth.json');
  const inertBridge={command:'/usr/bin/false',args:[] as string[],env:{...codexHostOnlyBridgeEnvironment}};
  const serverName='hostfixture';
  const refs:Record<string,unknown>[]=[];
  const alias='willyou_'+sha(input.config.id).slice(0,32);

  async function observe(launch:ProfileLaunch){
    materializeAgentPlan(launch.plan,userData,cwd);
    const assertFiles=materializeCodexWriterConfiguration(userData,launch.stateRoot,author);
    assertFiles();
    expect(existsSync(authFile)).toBe(false);
    expect(lstatSync(stateRoot).mode&0o777).toBe(0o700);
    const [{path:catalogPath}]=launch.plan.files;
    expect(launch.plan.files).toHaveLength(1);
    const catalogBytes=readFileSync(catalogPath);
    expect(catalogBytes.includes(syntheticKey)).toBe(false);
    expect(catalogBytes.includes(unrelatedKey)).toBe(false);
    const {models}=JSON.parse(catalogBytes.toString()) as {models:{slug:string}[]};
    expect(models.map(entry=>entry.slug)).toEqual([model]);
    expect(launch.model).toBe(model);
    expect(launch.extraArgs.some(part=>part.includes(syntheticKey))).toBe(false);
    const open:DriverOpenOptions={
      executable,cwd,env:launch.env,model:launch.model,tier:'ask',
      managedContext:compileManagedContext({soul:'Offline test',scope:'Private fixture',sop:'Only read configuration',common:'Do not run model'}),
      managedMcpTools:['wy_work_context','wy_work_input'],requiredMcpServers:[serverName],mcpServers:{[serverName]:inertBridge},
      codexCliPermissions:projected.profile,nativeGitAuthor:permit,
    };
    const writer=codexManagedWriterPolicy(open),expected=codexManagedMcpExpectation(open,true)!;
    const args=[
      'app-server',...launch.extraArgs,'-c',codexHostOnlyBridgeConfig(serverName,inertBridge.command,inertBridge.args),
      '-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false',
      '-c','features.shell_snapshot=false','-c','allow_login_shell=false','-c','web_search="disabled"','-c',codexHostOnlyAppsDisabledConfig,
      '-c','cli_auth_credentials_store="file"','-c','chatgpt_base_url="'+baseUrl+'"',
    ];
    const child=spawn(launch.command,args,{env:{...launch.env,RUST_LOG:'off'},cwd,stdio:['pipe','pipe','pipe']});
    let cliRequests=0,stderrBytes=0;
    child.stderr.on('data',(chunk:Buffer)=>stderrBytes+=chunk.length);
    const peer=new JsonlRpcPeer(child.stdout,child.stdin,{notification(){},request(id){
      cliRequests++;
      peer.replyError(id,-32601,'read-only evidence');
    }},5000);
    const closed=new Promise<{code:number|null;signal:NodeJS.Signals|null}>(resolve=>{
      child.once('close',(code,signal)=>resolve({code,signal}));
    });
    child.once('error',error=>peer.close(error));
    child.stdin.on('error',error=>peer.close(error));
    let trace:Record<string,unknown>={};
    try{
      await peer.call('initialize',{clientInfo:{name:'willyou-author-launch-check',version:'1.0.0'},capabilities:{experimentalApi:true}});
      peer.notify('initialized');
      const merged=await peer.call<{config:Record<string,unknown>}>('config/read',{cwd,includeLayers:false});
      const actual=merged.config;
      trace={configKeys:Object.keys(actual).sort(),modelProvider:actual.model_provider,modelCatalogPath:actual.model_catalog_json};
      assertFiles();
      assertCodexWriterMergedConfig(merged,writer,expected,inertBridge);
      expect(actual.model_provider).toBe(alias);
      expect(actual.model_catalog_json).toBe(catalogPath);
      const definitions=actual.model_providers as Record<string,unknown>;
      expect(definitions?.[alias]).toMatchObject({
        name:provider.name,base_url:provider.endpoints.responses,wire_api:'responses',
        env_key:'OPENAI_API_KEY',requires_openai_auth:false,
      });
      expect(actual.cli_auth_credentials_store).toBe('file');
      let accountShape='unobserved';
      const subscription=await readCodexSubscriptionAccount({
        async call<T>(method:string,params:unknown,timeout?:number|null){
          expect(method).toBe('account/read');
          expect(params).toEqual({refreshToken:false});
          const response=await peer.call<T>(method,params,timeout);
          const local=(response as {account:null|{type:string}}).account;
          accountShape=local===null?'none':local?.type;
          expect(accountShape==='none'||accountShape==='apiKey').toBe(true);
          return response;
        },
      });
      expect(subscription).toBeUndefined();
      expect(existsSync(authFile)).toBe(false);
      expect(cliRequests).toBe(0);
      trace={modelProvider:actual.model_provider,modelCatalogPath:actual.model_catalog_json,catalogSha256:sha(catalogBytes),
        catalogModels:models.map(entry=>entry.slug),providerId:provider.id,profile:writer.profile,networkEnabled:false,
        writableRoots:writer.writableRoots,authStore:'file',accountShape,subscriptionBound:false};
    }finally{
      child.stdin.end();
      let timer:ReturnType<typeof setTimeout>|undefined;
      const exited=await Promise.race([closed,new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),2500);})]);
      if(timer)clearTimeout(timer);
      if(!exited){child.kill('SIGTERM');await closed;throw Error('Owned Codex process did not exit after EOF');}
      trace={...trace,pid:child.pid,exited,stderrBytes};
      refs.push(trace);
      writeFileSync(join(root,'evidence','native-read-trace.json'),JSON.stringify(refs,null,2)+'\n',{mode:0o600});
      expect(exited).toEqual({code:0,signal:null});
    }
  }

  await observe(first);
  const firstFiles=checkedFiles(stateRoot);
  await observe(second);
  const secondFiles=checkedFiles(stateRoot);
  expect(secondFiles).toEqual(firstFiles);
  expect(secondFiles.map(file=>file.mode)).toEqual(['600','600']);
  expect(refs[0].modelCatalogPath).not.toBe(refs[1].modelCatalogPath);
  expect(refs[0].catalogSha256).toBe(refs[1].catalogSha256);
  expect(refs[0].pid).not.toBe(refs[1].pid);
  expect(readFileSync(unrelatedAuthPath,'utf8')===unrelatedAuth).toBe(true);
  expect(existsSync(ordinary.stateRoot)).toBe(false);
  expect(existsSync(authFile)).toBe(false);
  writeFileSync(join(root,'evidence','result.json'),JSON.stringify({
    cases:['M17-A027','M17-A038'],nativeProcesses:refs,privateStateRoot:stateRoot,writerFiles:secondFiles,
    codexSha256:codexSha,gitSha256:gitSha,version,rpc:['initialize','initialized','config/read','account/read'],
    ordinaryAuthFileUnchanged:true,authorAuthFileAbsent:true,noModelRpc:true,
  },null,2)+'\n',{flag:'wx',mode:0o600});
},20000);
