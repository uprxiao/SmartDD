/** Fresh actual services/SQLite only. No provider connect, no native probe,
 * no credential access, no new qualification state. */
import {test,expect} from 'vitest';
import {mkdirSync,writeFileSync,existsSync,realpathSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {openDbClient} from '../../db/client';
import {runBundledMigrations} from '../../db/migrations';
import {SecretsStore} from '../../secrets';
import {AgentService} from '../ai/agent-service';
import {ProviderService} from '../ai/provider-service';
import {CapabilityService} from '../capabilities/capability-service';
import {ProjectService} from '../projects/project-service';
import {ResourceStore} from '../applications/resource-store';
import {MacProcessIdentityReader} from '../applications/process-identity';
import {createAgentWorkspace} from './wiring';
import {NativeProfileQualificationService} from '../bots/native-profile-qualification';
import {PIN} from './dev115-qualification-fixture';

test('offline independent actual assembly without any credential or request never creates qualification',async()=>{
  const root=process.env.DEV115_OFFLINE_GRAPH_ROOT;
  expect(root).toMatch(/^\/private\/tmp\/wy115-qualification-a\.[A-Za-z0-9]{6}\/offline-objectgraph$/);
  mkdirSync(root!,{mode:0o700});
  expect(realpathSync(root!)).toBe(root);
  const userData=join(root!,'userData'),groupRoot=join(userData,'bot-group-conversations');
  mkdirSync(userData,{mode:0o700});mkdirSync(groupRoot,{mode:0o700});
  const file=join(root!,'synthetic.sqlite'),client=openDbClient(file);
  const {sqlite,db}=client;
  let workspace:ReturnType<typeof createAgentWorkspace>|undefined,service:NativeProfileQualificationService|undefined;
  const report:Record<string,unknown>={schema:1,layer:'offline object graph smoke; not provider/native/ACL qualification',zeroProviderRequests:true};
  try{
    report.migrationCount=runBundledMigrations(sqlite).length;
    const noSecret=()=>{throw Error('offline graph must not use any credential')};
    const secrets=new SecretsStore(db,{isAvailable:()=>false,encrypt:noSecret,decrypt:noSecret});
    const agents=new AgentService(db,secrets),providers=new ProviderService(db,secrets,agents,{fetch:async()=>{throw Error('offline graph opened transport')!}}),projects=new ProjectService(db,secrets);
    const capabilities=new CapabilityService({db,projects,secrets,userData});
    const helper='/private/tmp/willyou-bot-development.g3HVpS/DEV113-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity';
    const processes=new MacProcessIdentityReader(helper),self=processes.read(process.pid);
    report.physicalRunnerIdentityObserved=self?.pid===process.pid;
    expect(report.physicalRunnerIdentityObserved).toBe(true);
    const resources=new ResourceStore(sqlite,userData,undefined,{processes});
    const baseEnv=()=>({HOME:process.env.HOME!,USERPROFILE:process.env.HOME!,PATH:'/usr/bin:/bin:/usr/sbin:/sbin',TMPDIR:process.env.TMPDIR!,LANG:'C'});
    workspace=createAgentWorkspace({sqlite,agents,providers,capabilities,userData,baseEnv,processes,host:{instanceId:randomUUID(),pid:process.pid,startedAt:self!.startedAt},emitEvent(){},emitLive(){}});
    service=new NativeProfileQualificationService({store:workspace.store,runs:workspace.runs,agents,resolve:workspace.resolveQualificationLaunch,probeRoot:join(userData,'bot-native-probes'),groupRoot,resources,hostContract:PIN.hostContract});
    const target={kind:'profile' as const,profileId:randomUUID(),model:PIN.model,effort:PIN.effort};
    report.emptyStatus=service.status(target).state;expect(report.emptyStatus).toBe('unavailable');
    report.proof=service.profileProof(target);expect(report.proof).toBeNull();
    for(const table of ['bot_native_profile_probes','capability_runs','bot_work_runs','agent_tasks']){
      const n=(sqlite.prepare('SELECT count(*) AS n FROM '+table).get() as {n:number}).n;
      report[table]=n;expect(n).toBe(0);
    }
  }finally{
    try{await service?.close();report.serviceClosed=true;}finally{
      try{await workspace?.closeAll();report.workspaceClosed=true;}finally{
        report.quickCheck=sqlite.pragma('quick_check',{simple:true});report.foreignKeys=(sqlite.pragma('foreign_key_check') as unknown[]).length;
        client.close();report.databaseClosed=true;report.walPresent=existsSync(file+'-wal');report.shmPresent=existsSync(file+'-shm');
        writeFileSync(join(root!,'objectgraph-safe-result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
      }
    }
  }
  expect(report.quickCheck).toBe('ok');expect(report.foreignKeys).toBe(0);expect(report.walPresent).toBe(false);expect(report.shmPresent).toBe(false);
},30000);
