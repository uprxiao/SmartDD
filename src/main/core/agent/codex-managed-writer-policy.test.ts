import {createHash,randomBytes} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach,expect,it,vi} from 'vitest';
import {codexManagedMcpExpectation} from './codex-managed-mcp-catalog';
import {assertCodexWriterMergedConfig,assertCodexWriterThread,codexManagedWriterPolicy,codexWriterConfigurationToml,codexWriterEnvironmentsToml,codexWriterSubscriptionArgs} from './codex-managed-writer-policy';
import {boundCodexAccount,codexSubscriptionAccountFingerprint} from './codex-subscription-binding';
import type {DriverEvent,DriverOpenOptions,ManagedSubscriptionTurnChoice,NativeGitAuthorPermit} from './driver';
import {CodexAppServerInstance} from './drivers/codex-app-server';
import {compileManagedContext} from './managed-context';
import {FakeAppServer,FakeChild,until} from './test-doubles';

const roots:string[]=[];
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});

function fixture(){
  const home=mkdtempSync(join(realpathSync(tmpdir()),'codex-writer-config-'));
  roots.push(home);
  const file=join(home,'config.toml'),contents='default_permissions = "author"\n';
  writeFileSync(file,contents,{mode:0o600});
  writeFileSync(join(home,'environments.toml'),codexWriterEnvironmentsToml,{mode:0o600});
  const cwd=join(home,'checkout'),owned=join(cwd,'owned.txt');
  const filesystem:NonNullable<NativeGitAuthorPermit['codex']>['filesystem']={
    ':root':'deny',':minimal':'read',':tmpdir':'deny',':slash_tmp':'deny',[cwd]:'read',[owned]:'write',
  };
  const permit={receiptDigest:'a'.repeat(64),commandDigest:'b'.repeat(64),codex:{profile:'author',filesystem,
    configSha256:createHash('sha256').update(contents).digest('hex')}};
  const bridge={command:join(home,'bridge'),args:['--private']};
  const options:DriverOpenOptions={executable:{path:'/fixture/codex',version:'0.173.0'},cwd,env:{CODEX_HOME:home},tier:'ask',model:'fixture',
    nativeGitAuthor:permit,codexCliPermissions:'author',managedContext:compileManagedContext({soul:'Author',scope:'Fixture',sop:'Use fixed tools',common:'Fixed authority'}),
    requiredMcpServers:['work'],managedMcpTools:['wy_work_context','wy_work_input'],mcpServers:{work:bridge}};
  const config={default_permissions:'author',permissions:{author:{extends:null,workspace_roots:null,credentials:null,filesystem:{...filesystem,glob_scan_max_depth:null},
    network:{enabled:false,domains:null}}},sandbox_mode:null,sandbox_workspace_write:null,allow_login_shell:false,web_search:'disabled',
    features:{apps:false,plugins:false,remote_plugin:false,hooks:false,shell_snapshot:false},mcp_servers:{work:{...bridge,environment_id:'local',enabled:true,required:true}}};
  const thread={cwd,approvalPolicy:'never',approvalsReviewer:'user',activePermissionProfile:{id:'author',extends:null},
    sandbox:{type:'workspaceWrite',writableRoots:[owned],networkAccess:false,excludeTmpdirEnvVar:true,excludeSlashTmp:true}};
  return {bridge,config,contents,file,home,options,owned,permit,thread};
}

it('confirms only the original named profile alongside the frozen local bridge and actual thread policy',()=>{
  const {options,config,thread,bridge}=fixture();
  const policy=codexManagedWriterPolicy(options);
  const catalog=codexManagedMcpExpectation(options,true)!;
  expect(()=>assertCodexWriterThread(thread,policy)).not.toThrow();
  expect(()=>assertCodexWriterMergedConfig({config},policy,catalog,bridge)).not.toThrow();
  expect(()=>codexManagedMcpExpectation(options)).toThrow('目录合同未核');
  expect(()=>assertCodexWriterThread({...thread,approvalPolicy:'on-request'},policy)).toThrow('核验失败');
  expect(()=>assertCodexWriterThread({...thread,sandbox:{...thread.sandbox,writableRoots:[thread.cwd]}},policy)).toThrow('核验失败');
});

it('rejects an extra named write path, network exception, web search or changed bridge',()=>{
  const {options,config,bridge,home}=fixture();
  const policy=codexManagedWriterPolicy(options),catalog=codexManagedMcpExpectation(options,true)!;
  const author=config.permissions.author;
  for(const wrong of [
    {...config,permissions:{author:{...author,filesystem:{...author.filesystem,[home]:'write'}}}},
    {...config,permissions:{author:{...author,network:{enabled:false,domains:['fixture.invalid']}}}},
    {...config,web_search:'live'},
    {...config,mcp_servers:{work:{...config.mcp_servers.work,args:['--different']}}},
    {...config,mcp_servers:{work:{...config.mcp_servers.work,env:{OTHER_SCOPE:'fixture'}}}},
  ])expect(()=>assertCodexWriterMergedConfig({config:wrong},policy,catalog,bridge)).toThrow('核验失败');
});

it('verifies the actual host bridge with only the Electron mode and blank credential overrides',()=>{
  const {options,config,bridge}=fixture();
  const policy=codexManagedWriterPolicy(options),catalog=codexManagedMcpExpectation(options,true)!;
  const env={ELECTRON_RUN_AS_NODE:'1',ANTHROPIC_API_KEY:'',ANTHROPIC_AUTH_TOKEN:'',OPENAI_API_KEY:'',GEMINI_API_KEY:''};
  const withActual=(actualEnv:Record<string,string>,extra:Record<string,unknown>={})=>({config:{...config,mcp_servers:{work:{
    ...config.mcp_servers.work,env:actualEnv,...extra,
  }}}});
  expect(()=>assertCodexWriterMergedConfig(withActual(env),policy,catalog,{...bridge,env})).not.toThrow();
  expect(()=>assertCodexWriterMergedConfig(withActual({ELECTRON_RUN_AS_NODE:'1'}),policy,catalog,{...bridge,env})).toThrow();
  const changed={...env,OPENAI_API_KEY:'unexpected-fixture-value'};
  expect(()=>assertCodexWriterMergedConfig(withActual(changed),policy,catalog,{...bridge,env:changed})).toThrow();
  expect(()=>assertCodexWriterMergedConfig(withActual(env,{env_vars:['UNEXPECTED']}),policy,catalog,{...bridge,env})).toThrow();
});

it('rejects a glob or temp write and detects same-byte replacement of the original private configuration',()=>{
  const {options,permit,owned,file,home,contents}=fixture();
  const withFilesystem=(additions:NonNullable<NativeGitAuthorPermit['codex']>['filesystem'])=>({...options,
    nativeGitAuthor:{...permit,codex:{...permit.codex,filesystem:{...permit.codex.filesystem,...additions}}},
  });
  expect(()=>codexManagedWriterPolicy(withFilesystem({[owned+'*']:'write'}))).toThrow('非精确');
  expect(()=>codexManagedWriterPolicy(withFilesystem({':slash_tmp':'write'}))).toThrow('临时目录');
  const policy=codexManagedWriterPolicy(options);
  const replacement=join(home,'replacement.toml');
  writeFileSync(replacement,contents,{mode:0o600});
  renameSync(replacement,file);
  expect(policy.assertConfigFile).toThrow('配置文件已变化');
});

it('rejects a substituted default native environment when opening or issuing a writer',()=>{
  const {options,home}=fixture();
  expect(()=>codexManagedWriterPolicy({...options,env:{...options.env,CODEX_EXEC_SERVER_URL:'none'}})).toThrow('核验失败');
  const policy=codexManagedWriterPolicy(options);
  writeFileSync(join(home,'environments.toml'),'include_local = true\ndefault = "local"\n',{mode:0o600});
  expect(policy.assertConfigFile).toThrow('配置文件已变化');
  expect(()=>codexManagedWriterPolicy(options)).toThrow('配置文件摘要不符');
});

function writerInstance(ambient: {start?: unknown; read?: () => unknown; clear?: () => void; readAccount?: () => unknown; suppressAccountReply?:boolean; startupConfigDelayMs?:number; onWriterConfig?: (peer:FakeAppServer)=>void} = {}){
  const {options,config,thread}=fixture();
  const child=new FakeChild(),driver=new CodexAppServerInstance(()=>child.asChild());
  const events:DriverEvent[]=[];
  driver.on(event=>events.push(event));
  const server=new FakeAppServer(child,(msg,peer)=>{
    switch(msg.method){
      case 'initialize': peer.reply(msg.id,{});break;
      case 'config/read':
        if(msg.params.includeLayers===false)ambient.onWriterConfig?.(peer);
        if(msg.params.includeLayers===false&&ambient.startupConfigDelayMs&&peer.calls('thread/start').length===0){
          setTimeout(()=>peer.reply(msg.id,{config:{...config,developer_instructions:'native base'}}),ambient.startupConfigDelayMs);
          break;
        }
        peer.reply(msg.id,{config:{...config,developer_instructions:'native base'}});break;
      case 'account/read': if(!ambient.suppressAccountReply)peer.reply(msg.id,ambient.readAccount?.());break;
      case 'thread/start': peer.reply(msg.id,{...thread,thread:{id:'author-thread',environments:ambient.start??[]},model:options.model,
        reasoningEffort:msg.params.config?.model_reasoning_effort});break;
      case 'thread/resume': peer.reply(msg.id,{...thread,thread:{id:msg.params.threadId},model:options.model});break;
      case 'thread/read': peer.reply(msg.id,{thread:{id:msg.params.threadId,environments:ambient.read?.()??[]}});break;
      case 'thread/settings/update':ambient.clear?.();peer.reply(msg.id,{});break;
      case 'environment/add':peer.reply(msg.id,{});break;
      case 'thread/compact/start':peer.send({id:msg.id,error:{code:-32000,message:'Unexpected native compaction'}});break;
      case 'mcpServerStatus/list': peer.reply(msg.id,{data:[{name:'work',environmentId:null,httpOrigin:null,pluginId:null,
        authStatus:'unsupported',runtimeStatus:'connected',resources:[],resourceTemplates:[],tools:Object.fromEntries(
          options.managedMcpTools!.map(name=>[name,{name,inputSchema:{type:'object'}}])),
      }]});break;
      case 'turn/interrupt': peer.reply(msg.id,{});break;
    }
  });
  const first:ManagedSubscriptionTurnChoice={clientInputId:'input-one',model:options.model,tier:'ask'};
  const freshLease=()=>({url:'ws://127.0.0.1:42317',token:randomBytes(32).toString('base64url'),ready:Promise.resolve(true),assertCurrent:vi.fn(),activate:vi.fn(),revoke:vi.fn()});
  const prepare=(choice=first)=>driver.prepareNativeGitAuthorTurn(choice,async()=>freshLease());
  return {options,driver,server,events,first,prepare,freshLease};
}

it('rejects an ambient execution environment returned for a new writer thread',async()=>{
  const {driver,server,options}=writerInstance({start:[{environmentId:'local'}]});
  try{
    await expect(driver.open(options)).rejects.toThrow('执行环境未清空');
    expect(server.calls('mcpServerStatus/list')).toHaveLength(0);
    expect(server.calls('environment/add')).toHaveLength(0);
  }finally{await driver.close();}
});

it('requires native confirmation that a resumed writer cleared its previous environment',async()=>{
  const {driver,server,options}=writerInstance({read:()=>[{environmentId:'previous-writer'}]});
  try{
    await expect(driver.open({...options,resumeNativeId:'author-thread'})).rejects.toThrow('执行环境未清空');
    expect(server.calls('thread/settings/update').map(call=>call.params)).toEqual([{threadId:'author-thread',environments:[]}]);
    expect(server.calls('environment/add')).toHaveLength(0);
  }finally{await driver.close();}
});

it('rejects an ambient writer environment before acquiring a new executor',async()=>{
  const {driver,server,options,first,freshLease}=writerInstance({read:()=>[{environmentId:'local'}]});
  const acquire=vi.fn(async()=>freshLease());
  try{
    await driver.open(options);
    await expect(driver.prepareNativeGitAuthorTurn(first,acquire)).rejects.toThrow('执行环境未清空');
    expect(acquire).not.toHaveBeenCalled();
    expect(server.calls('environment/add')).toHaveLength(0);
    expect(server.calls('turn/start')).toHaveLength(0);
  }finally{await driver.close();}
});

it('checks the native environment after clearing it for manual writer compaction',async()=>{
  const read=vi.fn<() => unknown>().mockReturnValueOnce([]).mockReturnValueOnce([]).mockReturnValue([{environmentId:'local'}]);
  const {driver,server,options}=writerInstance({read});
  try{
    await driver.open(options);
    await expect(driver.command('compact')).rejects.toThrow('执行环境未清空');
    expect(server.calls('thread/settings/update').map(call=>call.params)).toEqual([{threadId:'author-thread',environments:[]}]);
    expect(server.calls('thread/compact/start')).toHaveLength(0);
  }finally{await driver.close();}
});

it('selects one original writer executor and revokes it before any later terminal observer',async()=>{
  let environments: unknown[] = [];
  const {driver,server,options,events,first,freshLease}=writerInstance({
    read:()=>environments,clear:()=>{environments=[];},
  });
  const lease=freshLease();
  try{
    await driver.open({...options,resumeNativeId:'author-thread'});
    expect(server.calls('thread/settings/update').map(call=>call.params)).toEqual([{threadId:'author-thread',environments:[]}]);
    const prepared=await driver.prepareNativeGitAuthorTurn(first,async()=>lease);
    const [registration]=server.calls('environment/add');
    expect(registration.params).toMatchObject({execServerUrl:lease.url,authBearerToken:lease.token});
    expect(lease.activate).not.toHaveBeenCalled();
    prepared.assertCurrent();
    const starting=driver.startTurn({...first,text:'fixture'});
    await until(()=>server.calls('turn/start').length===1);
    const [request]=server.calls('turn/start');
    expect(request.params.environments).toEqual([{environmentId:registration.params.environmentId,cwd:options.cwd}]);
    server.notify('turn/started',{threadId:'author-thread',turn:{id:'author-turn'}});
    await until(()=>events.some(e=>e.type==='turn.started'));
    expect(lease.activate).not.toHaveBeenCalled();
    server.reply(request.id,{turn:{id:'author-turn'}});
    await expect(starting).resolves.toEqual({nativeTurnId:'author-turn'});
    environments=[{environmentId:registration.params.environmentId,cwd:options.cwd}];
    expect(lease.activate).toHaveBeenCalledExactlyOnceWith({threadId:'author-thread',turnId:'author-turn'});
    prepared.discard();
    expect(lease.revoke).not.toHaveBeenCalled();
    const observedRevocation=vi.fn();
    driver.on(e=>{if(e.type==='native'&&e.name==='turn/completed')observedRevocation(lease.revoke.mock.calls.length);});
    server.notify('turn/completed',{threadId:'author-thread',turn:{id:'author-turn',status:'completed'}});
    await until(()=>observedRevocation.mock.calls.length===1);
    expect(observedRevocation).toHaveBeenCalledExactlyOnceWith(1);
    const acquire=vi.fn(async()=>freshLeaseWithToken(lease.token));
    environments.push({environmentId:'local',cwd:options.cwd});
    await expect(driver.prepareNativeGitAuthorTurn({...first,clientInputId:'input-two'},acquire)).rejects.toThrow('执行环境未清空');
    expect(acquire).not.toHaveBeenCalled();
    expect(server.calls('thread/settings/update')).toHaveLength(1);
    environments.pop();
    await expect(driver.prepareNativeGitAuthorTurn({...first,clientInputId:'input-two'},async()=>freshLeaseWithToken(lease.token))).rejects.toThrow('已经使用');
    expect(server.calls('thread/settings/update').map(call=>call.params)).toEqual([
      {threadId:'author-thread',environments:[]},{threadId:'author-thread',environments:[]},
    ]);
    expect(environments).toEqual([]);
    expect(server.calls('environment/add')).toHaveLength(1);
  }finally{await driver.close();}
  function freshLeaseWithToken(token:string){return {...freshLease(),token};}
});

it('revokes the prepared writer executor when the host discards an unissued turn',async()=>{
  const {driver,server,options,first,freshLease}=writerInstance();
  const lease=freshLease();
  try{
    await driver.open(options);
    expect(server.calls('thread/start')[0].params.environments).toEqual([]);
    const prepared=await driver.prepareNativeGitAuthorTurn(first,async()=>lease);
    prepared.discard();
    expect(lease.revoke).toHaveBeenCalledTimes(1);
    expect(lease.activate).not.toHaveBeenCalled();
    expect(()=>prepared.assertCurrent()).toThrow('已消费或失效');
    await expect(driver.startTurn({...first,text:'fixture'})).rejects.toThrow('原受管回合未完成');
    expect(server.calls('turn/start')).toHaveLength(0);
  }finally{await driver.close();}
  expect(lease.revoke).toHaveBeenCalledTimes(1);
});

it('does not prepare an author turn when native registration wins the race with executor readiness',async()=>{
  const {driver,server,options,first,freshLease}=writerInstance();
  let settleHandshake!:(ready:boolean)=>void;
  const ready=new Promise<boolean>(resolve=>{settleHandshake=resolve;});
  const lease={...freshLease(),ready};
  let prepared=false;
  try{
    await driver.open(options);
    const original=driver.prepareNativeGitAuthorTurn(first,async()=>lease);
    void original.then(()=>{prepared=true;},()=>{});
    await until(()=>server.calls('environment/add').length===1);
    // Give the successful native registration reply a chance to settle.
    await new Promise<void>(resolve=>setImmediate(resolve));
    expect(prepared).toBe(false);
    expect(server.calls('turn/start')).toHaveLength(0);
    settleHandshake(false);
    await expect(original).rejects.toMatchObject({code:'REJECTED',message:'原作者执行器未完成实际连接与初始化'});
    expect(lease.revoke).toHaveBeenCalledOnce();
    expect(lease.activate).not.toHaveBeenCalled();
  }finally{settleHandshake(false);await driver.close();}
});

const writerAccount={requiresOpenaiAuth:true,userId:'fixture-user',account:{type:'chatgpt',email:null,planType:'fixture'},
  workspaceRouting:{chatgptAccountId:'fixture-route',backendOrigin:'https://fixture.example',accountRoutingOverride:'NO_CONSTRAINT'}};
function bindWriterSubscription(options:DriverOpenOptions){
  const fingerprint=codexSubscriptionAccountFingerprint(writerAccount);
  if(!fingerprint)throw Error('invalid synthetic account');
  const home=join(options.env.CODEX_HOME,'subscription-home'),state=join(home,'.codex');
  mkdirSync(home,{mode:0o700});mkdirSync(state,{mode:0o700});
  const file=join(state,'config.toml'),contents='cli_auth_credentials_store="file"\n',auth=join(state,'auth.json');
  writeFileSync(file,contents,{mode:0o600});
  writeFileSync(auth,'synthetic subscription',{mode:0o600});
  options.env={...options.env,HOME:home,CODEX_HOME:state,PATH:'/usr/bin:/bin'};
  const permit=options.nativeGitAuthor;
  if(!permit?.codex)throw Error('missing synthetic writer permit');
  const {profile,filesystem}=permit.codex;
  const configDigest=createHash('sha256').update(codexWriterConfigurationToml(profile,filesystem)).digest('hex');
  const codex={...permit.codex,configSha256:configDigest};
  options.nativeGitAuthor={...permit,codex};
  options.extraArgs=['-c',contents.trimEnd(),...codexWriterSubscriptionArgs(codex)];
  options.codexSubscriptionBinding={schema:1,version:'0.173.0',profileId:'fixture-profile',scopeDigest:'c'.repeat(64),
    accountDigest:boundCodexAccount(fingerprint,options.executable),model:options.model!,requestedEffort:null,effectiveEffort:'high',offeringDigest:'d'.repeat(64)};
  return {file,contents,auth,state};
}

it('uses only the admitted subscription launch settings and fails if the login or override changes',async()=>{
  const {driver,options,server}=writerInstance({readAccount:()=>writerAccount});
  const {file,contents,auth,state}=bindWriterSubscription(options);
  const policy=codexManagedWriterPolicy(options);
  try{
    await expect(driver.open({...options,extraArgs:[...options.extraArgs!,'-c','permissions.appended={}']})).rejects.toThrow('启动参数');
    expect(server.calls('thread/start')).toHaveLength(0);
    await driver.open(options);
    expect(server.calls('thread/start')[0].params.environments).toEqual([]);
    expect(readFileSync(file,'utf8')).toBe(contents);
    expect(readFileSync(auth,'utf8')).toBe('synthetic subscription');
    expect(existsSync(join(state,'environments.toml'))).toBe(false);
    policy.assertConfigFile();
    renameSync(auth,auth+'.old');writeFileSync(auth,'synthetic replacement',{mode:0o600});
    expect(policy.assertConfigFile).toThrow('登录或配置已变化');
  }finally{await driver.close();}
});

it.each(['thread/start','thread/resume'])('leaves %s unissued if the bound account changes during the writer configuration read',async method=>{
  const {driver,options,server}=writerInstance({readAccount:()=>writerAccount,
    onWriterConfig:peer=>peer.notify('account/updated',{authMode:'chatgpt'})});
  bindWriterSubscription(options);
  try{
    await expect(driver.open({...options,...(method==='thread/resume'?{resumeNativeId:'author-thread'}:{})})).rejects.toThrow();
    expect(server.calls('account/read')).toHaveLength(2);
    expect(server.calls(method)).toHaveLength(0);
    expect(server.calls('environment/add')).toHaveLength(0);
    expect(server.calls('turn/start')).toHaveLength(0);
  }finally{await driver.close();}
});

it.each([8_014,28_234,35_001])('A053 startup requires the original writer configuration within the bounded read (%i ms)',async delay=>{
  const {driver,server,options}=writerInstance({readAccount:()=>writerAccount,startupConfigDelayMs:delay});
  bindWriterSubscription(options);
  vi.useFakeTimers({toFake:['setTimeout','clearTimeout']});
  try{
    const opening=driver.open(options);
    const settled=vi.fn();
    void opening.then(settled,settled);
    await vi.advanceTimersByTimeAsync(Math.min(delay,35_000)-1);
    expect(settled).not.toHaveBeenCalled();
    expect(server.calls('thread/start')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    if(delay<35_000)await expect(opening).resolves.toBeDefined();
    else await expect(opening).rejects.toThrow('config/read 超时');
    expect(server.calls('config/read').filter(m=>m.params.includeLayers===false)).toHaveLength(1);
    expect(server.calls('thread/start')).toHaveLength(delay<35_000?1:0);
    expect(server.calls('turn/start')).toHaveLength(0);
  }finally{vi.useRealTimers();await driver.close();}
});

it('reports a repeated account read timeout before opening a subscription writer thread',async()=>{
  const {driver,options,server,events}=writerInstance({suppressAccountReply:true});
  bindWriterSubscription(options);
  try{
    const opening=driver.open(options);
    await expect(opening).rejects.toThrow('账号身份、路由');
    await expect(opening).rejects.toMatchObject({code:'TIMEOUT'});
    expect(events.filter(event=>event.type==='codex-subscription-check')).toEqual([
      {type:'codex-subscription-check',observation:{phase:'open',matched:false,reason:'account-read-timeout'}},
    ]);
    expect(server.calls('account/read')).toHaveLength(2);
    expect(server.calls('thread/start')).toHaveLength(0);
    expect(server.calls('turn/start')).toHaveLength(0);
  }finally{await driver.close();}
},20000);

it('keeps an actual mismatched startup identity rejected and never issues the writer',async()=>{
  const {driver,options,server}=writerInstance({readAccount:()=>({...writerAccount,userId:'different'})});
  bindWriterSubscription(options);
  try{
    await expect(driver.open(options)).rejects.toMatchObject({code:'REJECTED'});
    expect(server.calls('account/read')).toHaveLength(1);
    expect(server.calls('thread/start')).toHaveLength(0);
    expect(server.calls('turn/start')).toHaveLength(0);
  }finally{await driver.close();}
});

it('rechecks the bound subscription before acquiring a writer executor and retires the exact live turn on account change',async()=>{
  const account=writerAccount;
  for(const changeBeforeIssue of [true,false]){
    let current=account;
    const {driver,server,options,events,first,freshLease}=writerInstance({readAccount:()=>current});
    const lease=freshLease(),acquire=vi.fn(async()=>lease);
    bindWriterSubscription(options);
    try{
      await driver.open(options);
      if(changeBeforeIssue){
        current={...account,workspaceRouting:{...account.workspaceRouting,chatgptAccountId:'different-route'}};
        await expect(driver.prepareNativeGitAuthorTurn(first,acquire)).rejects.toThrow('账号身份、路由');
        expect(events.filter(event=>event.type==='codex-subscription-check')).toEqual([
          {type:'codex-subscription-check',observation:{phase:'open',matched:true}},
          {type:'codex-subscription-check',observation:{phase:'before-issue',matched:false,reason:'account-mismatch'}},
        ]);
        expect(acquire).not.toHaveBeenCalled();
        expect(server.calls('environment/add')).toHaveLength(0);
        expect(server.calls('turn/start')).toHaveLength(0);
      }else{
        const prepared=await driver.prepareNativeGitAuthorTurn(first,acquire);
        prepared.assertCurrent();
        const starting=driver.startTurn({...first,text:'fixture'});
        await until(()=>server.calls('turn/start').length===1);
        server.reply(server.calls('turn/start')[0].id,{turn:{id:'author-turn'}});
        await expect(starting).resolves.toEqual({nativeTurnId:'author-turn'});
        expect(acquire).toHaveBeenCalledOnce();
        expect(lease.activate).toHaveBeenCalledExactlyOnceWith({threadId:'author-thread',turnId:'author-turn'});

        server.notify('account/updated',{authMode:'chatgpt'});
        await until(()=>server.calls('turn/interrupt').length===1);
        expect(lease.revoke).toHaveBeenCalledOnce();
        expect(server.calls('turn/interrupt')[0].params).toEqual({threadId:'author-thread',turnId:'author-turn'});
        server.notify('turn/completed',{threadId:'author-thread',turn:{id:'author-turn',status:'completed'}});
        await until(()=>events.some(event=>event.type==='turn.completed'));
        const terminal=events.find(event=>event.type==='turn.completed');
        expect(terminal).toMatchObject({nativeTurnId:'author-turn',status:'unknown'});
        expect(terminal).not.toHaveProperty('codexUsageTerminal');
        expect(lease.revoke).toHaveBeenCalledOnce();
      }
      expect(server.calls('account/read')).toHaveLength(3);
    }finally{await driver.close();}
  }
});

it.each(['item/fileChange/requestApproval','item/commandExecution/requestApproval','item/permissions/requestApproval'])(
  'retires a live writer on forbidden native approval %s and does not trust a late successful status',async method=>{
    const {driver,server,options,events,first,prepare}=writerInstance();
    try{
      await driver.open(options);
      await prepare();
      const start=driver.startTurn({...first,text:'fixture'});
      await until(()=>server.calls('turn/start').length===1);
      const request=server.calls('turn/start')[0];
      server.notify('turn/started',{threadId:'author-thread',turn:{id:'author-turn'}});
      server.reply(request.id,{turn:{id:'author-turn'}});
      await start;
      const payload={threadId:'author-thread',turnId:'author-turn',itemId:'unexpected-approval'};
      server.request('forbidden-one',method,payload);
      await until(()=>server.received.some(msg=>msg.id==='forbidden-one'&&msg.error?.code===-32001));
      server.request('forbidden-duplicate',method,payload);
      await until(()=>server.received.some(msg=>msg.id==='forbidden-duplicate'&&msg.error?.code===-32001));
      server.notify('item/completed',{threadId:'author-thread',turnId:'author-turn',item:{id:'late-command',type:'commandExecution',exitCode:0}});
      server.notify('turn/completed',{threadId:'author-thread',turn:{id:'author-turn',status:'completed'}});
      await until(()=>events.some(e=>e.type==='turn.completed'));
      expect(events.filter(e=>e.type==='unusable')).toHaveLength(1);
      expect(events).toContainEqual(expect.objectContaining({type:'turn.completed',nativeTurnId:'author-turn',status:'failed'}));
      expect(events).toContainEqual(expect.objectContaining({type:'native',name:'turn/completed',payload:expect.objectContaining({turn:{id:'author-turn',status:'completed'}})}));
      expect(events).toContainEqual(expect.objectContaining({type:'native',name:'item/completed',payload:expect.objectContaining({item:{id:'late-command',type:'commandExecution',exitCode:0}})}));
      expect(events.some(e=>e.type==='item.completed')).toBe(false);
      expect(events.some(e=>e.type==='request')).toBe(false);
      expect(server.calls('turn/interrupt')).toHaveLength(1);
      const seen=server.calls('config/read').length;
      await expect(prepare({...first,clientInputId:'input-two'})).rejects.toThrow('原生审批');
      await expect(driver.command('compact')).rejects.toThrow('原生审批');
      expect(server.calls('config/read')).toHaveLength(seen);
      expect(server.calls('thread/compact/start')).toHaveLength(0);
      expect(server.calls('turn/start')).toHaveLength(1);
    }finally{await driver.close();}
  },
);

it('invalidates prepared author input on an approval before issue',async()=>{
  const {driver,server,options,events,first,prepare}=writerInstance();
  try{
    await driver.open(options);
    const prepared=await prepare();
    prepared.assertCurrent();
    server.request('unexpected-idle','item/fileChange/requestApproval',{threadId:'author-thread'});
    await until(()=>server.received.some(msg=>msg.id==='unexpected-idle'&&msg.error?.code===-32001));
    expect(events.filter(e=>e.type==='unusable')).toHaveLength(1);
    expect(()=>prepared.assertCurrent()).toThrow();
    await expect(driver.startTurn({...first,text:'fixture'})).rejects.toThrow('原生审批');
    expect(server.calls('turn/start')).toHaveLength(0);
    expect(server.calls('turn/interrupt')).toHaveLength(0);
  }finally{await driver.close();}
});

it('interrupts the original already-issued author turn when approval arrives before its start reply',async()=>{
  const {driver,server,options,events,first,prepare}=writerInstance();
  try{
    await driver.open(options);
    await prepare();
    const starting=driver.startTurn({...first,text:'fixture'});
    const rejected=expect(starting).rejects.toMatchObject({code:'PROTOCOL'});
    await until(()=>server.calls('turn/start').length===1);
    server.request('early-approval','item/fileChange/requestApproval',{threadId:'author-thread',turnId:'author-turn'});
    await until(()=>server.received.some(msg=>msg.id==='early-approval'&&msg.error?.code===-32001));
    expect(server.calls('turn/interrupt')).toHaveLength(0);
    server.reply(server.calls('turn/start')[0].id,{turn:{id:'author-turn'}});
    await rejected;
    await until(()=>server.calls('turn/interrupt').length===1);
    expect(server.calls('turn/interrupt')[0].params).toEqual({threadId:'author-thread',turnId:'author-turn'});
    expect(events).toContainEqual(expect.objectContaining({type:'turn.started',nativeTurnId:'author-turn',clientInputId:first.clientInputId}));
    expect(server.calls('turn/start')).toHaveLength(1);
  }finally{await driver.close();}
});
