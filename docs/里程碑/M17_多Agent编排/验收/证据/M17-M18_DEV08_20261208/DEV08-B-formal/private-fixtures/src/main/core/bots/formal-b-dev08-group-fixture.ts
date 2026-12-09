// Private synthetic preparation helper, no actual native driver configured.
import {fixture,sha} from './formal-b-fixture';
import {BotGroupService} from './group-service';
import {BotPreparationService} from './preparation-service';
import {BotActorService} from './actor-service';
import {AgentStore} from '../agent/agent-store';
import {AgentRunService} from '../agent/agent-run-service';
import {AgentTaskService} from '../agent/agent-task-service';
export function makePreparation(f:ReturnType<typeof fixture>,proof=false){
 const store=new AgentStore(f.db),actors=new BotActorService(f.works,f.teams,()=>false,f.now),runs=new AgentRunService({store,drivers:new Map(),processes:{read:()=>null,state:()=> 'unknown'},host:{instanceId:'private-fixture',pid:process.pid,startedAt:null}}),tasks=new AgentTaskService({store,runs,resolveLaunch:async()=>{throw Error('No actual model in private fixture');},profileDriver:()=> 'codex-app-server'});tasks.attachManagedWork({isManagedTask:id=>actors.isManagedTask(id),isWorkOwnedTask:id=>actors.isManagedTask(id),claim:()=>false,hasCurrentClaim:()=>false,conflictsWithIdentity:()=>false,beforeNativeIssue:()=>false});const prep=new BotPreparationService({store,tasks,works:f.works,teams:f.teams,actors},proof?{inspect:()=>({ready:true,driverId:'codex-app-server',tier:'ask',proof:{id:'synthetic-only',digest:sha('fixture only')}})}:undefined),groups=new BotGroupService(f.works,f.teams,store,prep,f.now);return {store,actors,runs,tasks,prep,groups};
}
