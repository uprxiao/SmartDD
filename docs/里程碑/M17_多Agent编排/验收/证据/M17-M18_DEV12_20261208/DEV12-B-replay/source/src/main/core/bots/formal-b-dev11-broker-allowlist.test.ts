// Independent defensive parser/catalogUE agreement test; no socket, authentic token, credential, native process or external call.
import {randomUUID} from 'node:crypto';
import {expect,it,vi} from 'vitest';
import {executionFixture} from './formal-b-next-execution-fixture';
import {record} from './formal-b-fixture';
import {BotHostTools} from './host-tools';
import {AgentRunService} from '../agent/agent-run-service';
import {PrivateApplicationBroker} from '../applications/private-broker';
import {AGENT_HOST_OPERATIONS} from '../applications/agent-host-tools';
import type {RunContext} from '../applications/run-registry';

it('ordinary and managed advertised host names agree with the actual private broker parser; unauthenticated requests never reach the dispatcher',async()=>{
 const g=executionFixture({withReview:false}),a=g.reserve('one'),child=g.childFor(a.id,g.author);
 const runs=new AgentRunService({store:g.store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'test-no-native',pid:process.pid,startedAt:null}});
 const tools=new BotHostTools({actors:g.actors,runs,plans:g.plans,attempts:g.attempts,artifacts:g.artifacts,evidence:g.evidence,quality:g.quality,delegations:null as never,memory:null as never,runtime:null as never});
 const context={run:{taskId:child.taskId,runId:child.runId},signal:new AbortController().signal} as RunContext;
 const actual=tools.list(context),names=actual.map(t=>t.name).sort();
 const expected=['wy_work_memory_catalog','wy_work_memory_read','wy_work_memory_propose','wy_work_memory_pending','wy_work_memory_approve','wy_work_context','wy_work_input','wy_work_reuse_input','wy_work_submit_plan','wy_work_prepare_attempt','wy_work_prepare_reattempt','wy_work_dispatch','wy_work_dispatch_receipt','wy_work_submit_artifact','wy_work_register_evidence','wy_work_submit_review','wy_work_request_delivery'];
 const ordinary=['wy_targets','wy_delegate','wy_observe','wy_send','wy_cancel','wy_request_write','wy_history','wy_check_merge'];
 expect(names).toEqual([...expected].sort());expect([...AGENT_HOST_OPERATIONS].sort()).toEqual([...ordinary,...expected].sort());
 expect(actual.find(t=>t.name==='wy_work_reuse_input')?.inputSchema.required).toEqual(expect.arrayContaining(['ref','previousReceiptId','digest']));
 const call=vi.fn(async()=>{throw Error('unauthenticated parser test must not dispatch');}),list=vi.fn(async()=>{throw Error('no list dispatch');}),clearMemory=vi.fn();
 const broker=new PrivateApplicationBroker({store:g.store} as never,{call,list,clearMemory});
 // Unit boundary is the real production receive/authorization function with no connection and no binding. An invalid synthetic token is always denied.
 const peer={controllers:new Map<string,AbortController>(),buffer:Buffer.alloc(0),inFlight:0};
 const invoke=async(operation:string)=>{const id=randomUUID(),request={schema:1,id,method:'tools/call',token:'0'.repeat(64),call:{operation,contractMajor:1,connectionId:null,arguments:{}}};const response=await (broker as any).receive(peer,Buffer.from(JSON.stringify(request),'utf8'));expect(response.id).toBe(id);expect(response.status).toBe('error');expect(response.error.effectState).toBe('not-started');return {operation,code:response.error.code,auditId:response.auditId};};
 try{
   const known=[];for(const operation of AGENT_HOST_OPERATIONS)known.push(await invoke(operation));
   const unknown=[];for(const operation of ['ordinary-unused-local-operation','wy_work_unregistered_example','wy_work_memory_approve_extra','wy_work_reuse_input_extra','wy_work_request_delivery_extra'])unknown.push(await invoke(operation));
   const records=g.db.prepare('SELECT method,error_code,run_id,bridge_id FROM capability_broker_denials WHERE host_generation=?').all(broker.hostGeneration);
   record('DEV11-broker-managed-allowlist-actual-parser',{managedCatalog:actual.map(t=>({name:t.name,inputSchema:t.inputSchema,annotations:t.annotations})),registered:[...AGENT_HOST_OPERATIONS],known,unknown,records,calls:call.mock.calls.length,boundary:'actual production receive parser with unbound local synthetic peer, no socket/start/authorization. AUTH_REQUIRED for exact registered names is parser acceptance, not authenticated tool success.'});
   expect(known.every(x=>x.code==='AUTH_REQUIRED'&&x.auditId)).toBe(true);expect(unknown.every(x=>x.code==='INVALID_INPUT'&&x.auditId)).toBe(true);expect(call).not.toHaveBeenCalled();expect(list).not.toHaveBeenCalled();expect(records).toHaveLength(known.length+unknown.length);
   // The managed list is not a permission grant. Current actual host has no live native actor and these new correct names still fail closed.
   for(const name of ['wy_work_memory_pending','wy_work_memory_approve','wy_work_request_delivery','wy_work_reuse_input'])await expect(tools.call(context,name,{},context.signal)).rejects.toThrow('没有当前实际受管 Run/turn');
   await expect(tools.call(context,'wy_work_unregistered_example',{},context.signal)).rejects.toThrow('受管工作拒绝');
 }finally{await broker.close();}
});
