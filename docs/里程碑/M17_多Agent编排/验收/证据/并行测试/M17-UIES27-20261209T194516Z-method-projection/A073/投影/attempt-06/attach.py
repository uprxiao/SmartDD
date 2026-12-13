
from pathlib import Path
r=Path(__file__).resolve().parent
s=(r/'original-driver.snapshot').read_text()
s=s[:s.index("it('A070/A073 original rework")]
s=s.replace("import {ResourceStore}", """import {MacProcessIdentityReader} from '../applications/process-identity';
import {AgentSupportService} from '../applications/agent-support-service';
import {ApplicationService} from '../applications/application-service';
import {ManagedTaskCapabilities} from '../applications/task-capability-launcher';
import {ProjectService} from '../projects/project-service';
import {CapabilityService} from '../capabilities/capability-service';
import {ResourceStore}""",1)
s=s.replace('function fixture(){','async function fixture(){',1).replace('type F=ReturnType<typeof fixture>;','type F=Awaited<ReturnType<typeof fixture>>;',1)
s=s.replace("const births=new Map([[process.pid,'fixture-process-'+process.pid]])",'''const helper=process.env.A073_NATIVE_PROCESS_HELPER!;
 const hostIdentity=new MacProcessIdentityReader(helper).read(process.pid);
 if(!hostIdentity)throw Error('actual independent host process birth identity unavailable');
 const births=new Map([[process.pid,hostIdentity.startedAt]])''',1)
s=s.replace("const birth='fixture-process-'+pid;", "const birth='darwin-proc-v1:'+pid+':1';",1)

s=s.replace("const resources=new ResourceStore(db,root);","""const resources=new ResourceStore(db,root,undefined,{processes});
 const appDb=drizzle(db,{schema}),secrets=new SecretsStore(appDb,{isAvailable:()=>false,
  encrypt:()=>{throw Error('no fixture credentials')},decrypt:()=>{throw Error('no fixture credentials')}});
 const projects=new ProjectService(appDb,secrets);
 const capabilities=new CapabilityService({db:appDb,projects,secrets,userData:root});
 const distribution=process.env.A073_BUNDLED_CAPABILITIES!;
 const support=new AgentSupportService(resources,capabilities,distribution);
 let managed:ManagedTaskCapabilities|undefined;
 let applications:ApplicationService|undefined;
 cleanups.push(async()=>{if(managed)await managed.dispose();if(applications)await applications.dispose();capabilities.dispose();});
 await support.initialize();
 const supportState=support.status();
 writeFileSync(join(root,'resource-support-observation.json'),JSON.stringify({state:supportState.state,errorCode:supportState.errorCode,
  runtimeHash:supportState.runtimeHash,adapters:supportState.adapters.map(a=>({agentId:a.agentId,hash:a.hash})),actualHostObserved:true}),{mode:0o600});
 if(!['ready','partial'].includes(supportState.state))throw Error('actual frozen resource setup: '+supportState.errorCode);

 applications=new ApplicationService(resources,{distributionRoot:distribution,projects,secrets,processes,
  requireSender:()=>{throw Error('no renderer in host fixture')},mailWorker:syntheticBinary,foxmailNative:syntheticBinary});
 await applications.recover();
 managed=await ManagedTaskCapabilities.open(support,capabilities,applications,{
  hostInstanceId:epoch,helper,processes,stopPty:()=>{/* no PTY subsystem exists in this Agent-only fixture */},
  inspectNative:async()=>({command:syntheticBinary,version:sourceBase.executable.version,inventory:[],userSkillConfig:[]})});""",1)
start=s.index(" const projections:")
end=s.index(" const tasks=new AgentTaskService",start)
s=s[:start]+""" type Mode='real'|'absent'|'old';
 const projections:{runId:string;taskId:string;bindingId:string;generation:number;expectedResume?:string;bootstrap?:string;
  bridgeId?:string;removed?:boolean;mode:Mode;verify?:boolean;planHash?:string;previousOwner?:string}[]=[];
 let older:undefined|{runId:string;bridgeId:string};
 async function integrate(taskId:string,c:RunIntegrationContext,mode:Mode='real'){
  const actual=store.task(taskId)!;
  const integration=await managed!.prepareAgent({runId:c.runId,bindingId:c.bindingId,generation:c.generation,version:sourceBase.executable.version,
   applicationScope:'host-only',assertCurrent:()=>{if(c.startupCancelled())throw Error('fixture run canceled');},
   task:{taskId,projectId:actual.project_id!,cwd:actual.cwd,stateRoot:state,home:state,sessionId:c.nativeId??null,
    profile:{runner:'claude',command:syntheticBinary,args:[]},environment:{HOME:state},signal:new AbortController().signal} as Parameters<ManagedTaskCapabilities['prepareAgent']>[0]['task']});
  const name=Object.keys(integration.mcpServers!)[0],server=integration.mcpServers![name],ticket=server.args[2];
  const sealed=JSON.parse(readFileSync(ticket,'utf8'));
  const mark={runId:c.runId,taskId,bindingId:c.bindingId,generation:c.generation,expectedResume:c.nativeId,bootstrap:ticket,
   bridgeId:String(sealed.bridgeId),mode,removed:false,verify:undefined as boolean|undefined,
   planHash:undefined as string|undefined,previousOwner:undefined as string|undefined};
  projections.push(mark);
  const backup=ticket+'.absent-test',oldOnly=join(root,'redacted-old-projection-'+c.runId+'.json');
  const quit=(fn:()=>Promise<void>)=>async()=>{
   if(existsSync(backup))renameSync(backup,ticket);
   if(existsSync(oldOnly))rmSync(oldOnly);
   managed!.broker.revokeRun(c.runId);
   await fn();
   mark.removed=!existsSync(ticket);
  };
  if(mode==='old'){
   if(!older)throw Error('old original broker receipt required');
   writeFileSync(oldOnly,JSON.stringify(older),{flag:'wx',mode:0o600});
   mark.previousOwner=older.runId;
  }
  return {...integration,mcpServers:mode==='old'?{[name]:{...server,args:[...server.args.slice(0,2),oldOnly]}}:integration.mcpServers,
   beforeFork:async()=>{await integration.beforeFork?.();if(mode==='absent')renameSync(ticket,backup);},
   exited:quit(integration.exited!),cancelBeforeFork:quit(integration.cancelBeforeFork!)};
 }
 const useOriginalProjection=(runId:string)=>{const p=projections.find(x=>x.runId===runId);
  if(!p?.bridgeId)throw Error('actual old projection missing');older={runId:p.runId,bridgeId:p.bridgeId};};
"""+s[end:]
x=s.index(" // Only the final native/broker")
y=s.index(" const documentEvidence",x)
s=s[:x]+""" const verify=profiles.verifyHostOnlyProjection.bind(profiles);
 vi.spyOn(profiles,'verifyHostOnlyProjection').mockImplementation((target,project,owns,tools,spec,cap,observed,options)=>{
   const mark=projections.find(p=>p.runId===observed.runId)!;
   const sealed=db.prepare('SELECT plan_json FROM capability_resource_operations WHERE operation_id=?')
    .pluck().get('application-run-plan:'+observed.runId);
   if(mark&&typeof sealed==='string'){mark.planHash=JSON.parse(sealed).planHash;}
   const result=verify(target,project,owns,tools,spec,cap,observed,options);
   if(mark)mark.verify=result;
   return result;
 });
"""+s[y:]
s=s.replace("async function preflightRestoreWithoutProjection(taskId:string){","async function controlledReopen(taskId:string,mode:Mode){",1)
s=s.replace("integrate(taskId,c,true)","integrate(taskId,c,mode)",1)
x=s.index(" function attemptWithOnlyPriorProjection")
y=s.index(" return {root,db,store,works",x)
s=s[:x]+s[y:]
s=s.replace("selection,attemptWithOnlyPriorProjection,projectDir,preflightRestoreWithoutProjection","selection,useOriginalProjection,projectDir,controlledReopen")
# Close AgentRunService and the capability manager before their common DB is closed.
s=s.replace("cleanups.push(async()=>{\n  businessBusy.clear();", "cleanups.unshift(async()=>{\n  businessBusy.clear();",1)
s=s.replace("expect(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);db.close();","expect(db.prepare('SELECT count(*) FROM app_secrets').pluck().get()).toBe(0);\n  await managed!.dispose();await applications!.dispose();managed=undefined;applications=undefined;db.close();",1)
s=s.replace('const original=source(taskId);await finish(taskId);',
'''const original=source(taskId);await finish(taskId);
  await wait(()=>expect(runs.runForTask(taskId)?.turnId??null).toBeNull());
  const idle=runs.runForTask(taskId);
  if(idle)await runs.close(idle.runId);''',1)
s=s.replace(" await wait(()=>expect(f.admission(w,taskId,ended.turnId)?.state).toBe('released'));\n const idle=f.runs.runForTask(taskId);",
''' await wait(()=>expect(f.runs.runForTask(taskId)?.turnId??null).toBeNull());
 const idle=f.runs.runForTask(taskId);''',1)
s=s.replace(" return ended;\n}\nasync function readExactLeadState",''' await wait(()=>expect(f.admission(w,taskId,ended.turnId)?.state).toBe('released'));
 return ended;
}
async function readExactLeadState''',1)
s=s.replace("'synthetic-session:'+randomUUID()","randomUUID()",1)
(r/'source/src/main/core/bots/a073-real-generation.test.ts').write_text(s+(r/'real-check.ts').read_text())
