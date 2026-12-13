import Database from 'better-sqlite3';
import {mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {AgentRunService, type OpenRunInput} from './agent-run-service';
import {AgentStore, sha256} from './agent-store';
import type {DriverEvent} from './driver';
import {CodexAppServerInstance} from './drivers/codex-app-server';
import {compileManagedContext, type ManagedContextCapability} from './managed-context';
import {observeManagedNativeLaunch} from './managed-launch';
import {FakeAppServer, FakeChild, until} from './test-doubles';

const serverName = 'wy_fixture_bridge';
const nativeThread = 'fixture-writer-thread';
const tools = ['wy_work_context', 'wy_work_input'];
const permissionProfile = 'willyou_m17_author';
const managedModel = 'fixture-model';
const effort = 'high';
const tier = 'ask' as const;
const fixtureScope = 'Non-subscription writer catalog test. No external services and no native process.';

async function fixture() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'm17-a027-writer-catalog-')));
  const db = new Database(':memory:');
  const directory = join(root, 'repo');
  const codexHome = join(root, 'codex-home');
  const allowedFile = join(directory, 'answer.txt');
  const executable = {path: join(root, 'not-an-executable'), version: '0.173.0'};
  const bridge = {command: join(root, 'not-a-bridge'), args: ['--fixture-only']};
  const filesystem = {':root':'deny', ':minimal':'read', ':tmpdir':'deny', ':slash_tmp':'deny', [allowedFile]:'write'} as const;
  const configToml = [
    'allow_login_shell = false',
    'web_search = "disabled"',
    'default_permissions = '+JSON.stringify(permissionProfile),
    '[features]',
    'apps = false',
    'plugins = false',
    'remote_plugin = false',
    'hooks = false',
    'shell_snapshot = false',
    '[permissions.'+permissionProfile+'.filesystem]',
    ...Object.entries(filesystem).map(([path,mode])=>JSON.stringify(path)+' = '+JSON.stringify(mode)),
    '[permissions.'+permissionProfile+'.network]',
    'enabled = false',
    '[mcp_servers.'+serverName+']',
    'command = '+JSON.stringify(bridge.command),
    'args = '+JSON.stringify(bridge.args),
    'environment_id = "local"',
    'enabled = true',
    'required = true',
    '',
  ].join('\n');

  mkdirSync(directory, {mode:0o700});
  mkdirSync(codexHome, {mode:0o700});
  writeFileSync(executable.path, 'Fixture bytes. FakeChild cannot execute a process.', {mode:0o600});
  writeFileSync(bridge.command, 'Fixture bytes. No bridge process.', {mode:0o600});
  writeFileSync(allowedFile, 'Private fixture marker only\n', {mode:0o600});
  writeFileSync(join(codexHome,'config.toml'), configToml, {mode:0o600});
  const permit = {
    receiptDigest:sha256('private writer permit fixture'),
    commandDigest:sha256('private writer command fixture'),
    codex:{profile:permissionProfile, configSha256:sha256(configToml), filesystem},
  };

  db.pragma('foreign_keys=ON');
  runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('writer-project','Writer catalog fixture',1,1)");
  const store = new AgentStore(db);
  const child = new FakeChild();
  const nativeApprovals = {cwd:directory,approvalPolicy:'never',approvalsReviewer:'user',
    activePermissionProfile:{id:permissionProfile,extends:null},
    sandbox:{type:'workspaceWrite',writableRoots:[allowedFile],networkAccess:false,excludeTmpdirEnvVar:true,excludeSlashTmp:true}};
  const connectedPage = {
    name:serverName,environmentId:null,httpOrigin:null,pluginId:null,authStatus:'unsupported',
    runtimeStatus:'connected',toolsError:null,resources:[],resourceTemplates:[],
    tools:Object.fromEntries(tools.map(name=>[name,{name,inputSchema:{type:'object',properties:{}}}])),
  };
  const config = {
    developer_instructions:'Fixture-only native baseline',
    default_permissions:permissionProfile,
    permissions:{[permissionProfile]:{
      extends:null,workspace_roots:null,credentials:null,filesystem:{...filesystem,glob_scan_max_depth:null},
      network:{enabled:false},
    }},
    sandbox_mode:null,sandbox_workspace_write:null,allow_login_shell:false,web_search:'disabled',
    features:{apps:false,plugins:false,remote_plugin:false,hooks:false,shell_snapshot:false},
    mcp_servers:{[serverName]:{...bridge,environment_id:'local',enabled:true,required:true}},
  };
  let inspectBeforeIssue = false;
  let heldFinalPage: (()=>void)|undefined;
  const server = new FakeAppServer(child, (msg, peer) => {
    if(msg.method==='initialize') peer.reply(msg.id, {userAgent:'internal-fixture-only'});
    else if(msg.method==='config/read') peer.reply(msg.id, {config});
    else if(msg.method==='config/mcpServer/reload') peer.reply(msg.id,{});
    else if(msg.method==='skills/list') peer.reply(msg.id,{data:[]});
    else if(msg.method==='thread/start') peer.reply(msg.id, {
      thread:{id:nativeThread},model:managedModel,reasoningEffort:effort,...nativeApprovals,
    });
    else if(msg.method==='mcpServerStatus/list') {
      if(inspectBeforeIssue && msg.params.cursor==='next-page') {
        heldFinalPage=()=>peer.reply(msg.id,{data:[],nextCursor:null});
      } else {
        peer.reply(msg.id, {data:[connectedPage],nextCursor:inspectBeforeIssue?'next-page':null});
      }
    } else if(msg.method==='turn/start') {
      const turn = {id:'native-writer-turn'};
      peer.notify('turn/started', {threadId:nativeThread, turn});
      peer.reply(msg.id, {turn});
    }
  });
  const driver = new CodexAppServerInstance((command) => {
    expect(command).toBe(executable.path);
    return child.asChild();
  });
  const events:DriverEvent[] = [];
  driver.on(event=>events.push(event));
  const service = new AgentRunService({
    store,
    drivers:new Map([['codex-app-server',{id:'codex-app-server', command:executable.path, create:()=>driver}]]),
    processes:{read:pid=>({pid,startedAt:'fake-native-birth'}),state:()=> 'running'},
    host:{instanceId:'writer-fixture-host',pid:process.pid,startedAt:'fixture-host-birth'},
  });
  const profileId = 'fixture-non-subscription';
  const taskId = store.createTask({
    projectId:'writer-project', dirId:null, cwd:directory, title:'Private writer candidate',
    selection:{driverId:'codex-app-server',profileId,tier,model:managedModel,effort},
  });
  const open:OpenRunInput = {
    taskId, driverId:'codex-app-server', profileId, executable, cwd:directory,
    env:{CODEX_HOME:codexHome,PATH:'/usr/bin:/bin'}, stateRoot:codexHome,
    compatibility:{source:'provider',extensions:false}, tier, readOnly:false, model:managedModel, managedEffort:effort,
    integrate:async()=>({mcpServers:{[serverName]:bridge},codexCliPermissions:permissionProfile}),
  };
  const observation = observeManagedNativeLaunch(open);
  const capability:ManagedContextCapability = {
    proofId:'fixture-writer-capability',proofDigest:sha256('fixture proof'),
    driverId:open.driverId,executableDigest:observation.executableDigest,version:executable.version,
    configurationDigest:observation.configurationDigest,channel:'developer-instructions',continuity:'native-persistent',
    staticProof:sha256('role'),manualCompressionProof:sha256('manual'),automaticCompressionProof:sha256('auto'),
    currentReadProof:sha256('read'),effectBoundaryProof:sha256('effect'),frozenRestoreProof:sha256('restore'),notification:{kind:'none'},
  };
  open.managedContext = {
    spec:compileManagedContext({soul:'Private test role',scope:fixtureScope,sop:'Inspect synthetic input only',common:'No external effects.'}),
    capability,
    managedMcpTools:tools,
    nativeGitAuthor:permit,
    verifyEffectiveLaunch:(_effective,options)=> {
      expect(options.readOnly).toBe(false);
      expect(options.nativeGitAuthor).toEqual(permit);
      expect(options.codexCliPermissions).toBe(permissionProfile);
      expect(options.codexSubscriptionBinding).toBeUndefined();
      return true;
    },
  };
  let run;
  try {
    run = await service.open(open);
  } catch (error) {
    await driver.close();
    db.close();
    rmSync(root,{recursive:true,force:true});
    throw error;
  }

  const start = () => {
    const text = 'Private test message. Never send to a provider.';
    const clientInputId = 'original-accepted-writer-input';
    const {turn} = store.acceptTurn({taskId,clientInputId,text,sourceKind:'system'});
    const beforeNative = vi.fn(async(assertCurrent?:()=>void) => {
      return typeof assertCurrent === 'function';
    });
    inspectBeforeIssue = true;
    const input = {clientInputId,text,tier,model:managedModel,effort};
    const original = store.turn(turn.turn_id);
    expect(original?.status).toBe('accepted');
    const outcome = service.dispatch(run.runId,turn.turn_id,input,beforeNative).then(
      value => ({state:'resolved' as const,value}),
      error => ({state:'rejected' as const,error}),
    );
    return {turnId:turn.turn_id,original,beforeNative,outcome};
  };

  async function waitForNewCatalogPage() {
    await until(()=>!!heldFinalPage);
    expect(server.calls('mcpServerStatus/list').slice(-2).map(m=>m.params)).toEqual([
      {threadId:nativeThread,detail:'full',limit:32},
      {threadId:nativeThread,detail:'full',limit:32,cursor:'next-page'},
    ]);
  }
  function returnHeldPage() {
    const resume = heldFinalPage;
    if(!resume) throw Error('Missing actual pending final MCP catalog page');
    heldFinalPage=undefined;
    resume();
  }
  async function cleanup() {
    if(heldFinalPage) returnHeldPage();
    await service.close(run.runId);
    db.close();
    rmSync(root,{recursive:true,force:true});
  }
  return {store,server,events,start,waitForNewCatalogPage,returnHeldPage,cleanup};
}

describe('A027/A038/A103 non-subscription writer issuance, controlled native protocol and real SQLite',()=>{
  it.each(['starting','failed'] as const)('keeps the original turn accepted when %s arrives during full MCP recheck',async status=>{
    const f=await fixture();
    try {
      const {turnId,original,beforeNative,outcome} = f.start();
      await f.waitForNewCatalogPage();
      expect(beforeNative).not.toHaveBeenCalled();
      expect(f.store.turn(turnId)).toEqual(original);
      expect(f.server.calls('turn/start')).toHaveLength(0);
      f.server.notify('mcpServer/startupStatus/updated', {
        threadId:nativeThread,name:serverName,environmentId:null,status,
        error:status==='failed'?'synthetic local startup failure':null,failureReason:null,
      });
      await until(()=>f.events.some(event=>event.type==='native' && event.name==='mcpServer/startupStatus/updated'));
      f.returnHeldPage();
      const result = await outcome;
      console.info(JSON.stringify({case:'changed-catalog-pre-issuance',status,outcome:result.state,
        error:result.state==='rejected'?{code:result.error.code,message:result.error.message}:null,
        beforeNativeCalls:beforeNative.mock.calls.length,nativeTurnStarts:f.server.calls('turn/start').length,
        accountReads:f.server.calls('account/read').length,sqliteTurnStatus:f.store.turn(turnId)?.status,
        exactOriginalTurnRowEqual:JSON.stringify(f.store.turn(turnId))===JSON.stringify(original),
      }));
      expect(result.state).toBe('rejected');
      if(result.state==='rejected') expect(result.error).toBeInstanceOf(Error);
      expect(beforeNative).not.toHaveBeenCalled();
      expect(f.server.calls('turn/start')).toHaveLength(0);
      expect(f.server.calls('account/read')).toHaveLength(0);
      expect(f.store.turn(turnId)).toEqual(original);
    } finally {
      await f.cleanup();
    }
  });

  it('consumes one current stable MCP recheck before the host marker and native turn',async()=>{
    const f=await fixture();
    try {
      const {turnId,beforeNative,outcome} = f.start();
      let beforeNativeObserved: string[] = [];
      beforeNative.mockImplementation(async(assertCurrent)=>{
        beforeNativeObserved = f.server.received.map(message=>message.method);
        expect(assertCurrent).toBeTypeOf('function');
        assertCurrent?.();
        expect(f.store.turn(turnId)?.status).toBe('accepted');
        expect(f.server.calls('turn/start')).toHaveLength(0);
        return true;
      });
      await f.waitForNewCatalogPage();
      expect(beforeNative).not.toHaveBeenCalled();
      f.returnHeldPage();
      const result = await outcome;
      console.info(JSON.stringify({case:'stable-catalog-post-issuance', outcome:result.state,
        error:result.state==='rejected'?{name:result.error.name,message:result.error.message}:null,
        beforeNativeCalls:beforeNative.mock.calls.length,beforeNativeObserved,
        after:f.server.received.map(message=>message.method),
        turn:{status:f.store.turn(turnId)?.status,nativeId:f.store.turn(turnId)?.native_turn_id},
      }));
      if(result.state==='rejected')throw result.error;
      expect(result.value).toMatchObject({nativeTurnId:'native-writer-turn'});
      expect(beforeNative).toHaveBeenCalledTimes(1);
      expect(f.server.calls('turn/start')).toHaveLength(1);
      expect(f.server.calls('turn/start')[0].params).toMatchObject({approvalPolicy:'never',permissions:permissionProfile});
      expect(f.server.calls('account/read')).toHaveLength(0);
      expect(f.store.turn(turnId)).toMatchObject({status:'started',native_turn_id:'native-writer-turn'});
    } finally {
      await f.cleanup();
    }
  });
});
