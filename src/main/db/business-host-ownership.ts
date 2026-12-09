import type BetterSqlite3 from 'better-sqlite3';
import {lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import type {ProcessIdentityReader,ProcessState} from '../core/applications/process-identity';
import type {BusinessHostOwnership} from './database-access-gate';
import {sameGateBinding} from './gate-binding';

type Host={instanceId:string;pid:number;startedAt:string|null};
type PreviousOwner={owner_instance_id:string|null;owner_pid:number|null;owner_started_at:string|null};
type Epoch={instance_id:string;owner_pid:number;owner_started_at:string|null;gate_binding:string};
const bindingRoot=(binding:string)=>{
  try{const {root}=JSON.parse(binding);if(typeof root?.path==='string'&&Number.isFinite(root.ino))return JSON.stringify([root.path,root.ino]);}catch{/* Unverified binding. */}
  return null;
};

/** Called only while holding the lifetime owner gate, before any Agent or Bot
 * recovery. A new epoch by itself is not proof that an older host is gone.
 * An old guarded epoch on the same physical inode is proof of surrendered
 * host ownership, never proof that its native children/effects are safe. */
export function registerBusinessHostEpoch(db:BetterSqlite3.Database,gate:BusinessHostOwnership,host:Host,identities:ProcessIdentityReader):void {
  if(!host.instanceId||!Number.isSafeInteger(host.pid)||host.pid<=0)throw new Error('宿主身份无法核验');
  const state=(pid:number|null,startedAt:string|null):ProcessState=>{
    if(!pid||!startedAt)return 'unknown';
    try{return identities.state({pid,startedAt});}catch{return 'unknown';}
  };
  const blocked=()=>new Error('上一业务宿主尚未证明停止，原运行与资源已保留，请核查后重新启动');
  gate.assertHeld();
  const expectedFile=join(gate.root,'smartdd.db'),file=realpathSync(db.name),stat=lstatSync(expectedFile);
  if(file!==expectedFile||!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw new Error('业务数据库与宿主所有权不一致');
  db.transaction(()=>{
    const latest=db.prepare('SELECT instance_id,owner_pid,owner_started_at,gate_binding FROM business_host_epochs ORDER BY rowid DESC LIMIT 1').get() as Epoch|undefined;
    if(latest&&latest.instance_id!==host.instanceId){
      const priorRoot=bindingRoot(latest.gate_binding),currentRoot=bindingRoot(gate.binding);
      if(!priorRoot||!currentRoot)throw blocked();
      if(priorRoot===currentRoot&&(!sameGateBinding(latest.gate_binding,gate.binding)||state(latest.owner_pid,latest.owner_started_at)==='running'))throw blocked();
    }
    const owners=db.prepare(`SELECT DISTINCT owner_instance_id,owner_pid,owner_started_at FROM capability_runs
      WHERE binding_id IS NOT NULL AND state IN ('preparing','active','stopping') AND COALESCE(owner_instance_id,'')<>?`).all(host.instanceId) as PreviousOwner[];
    const epochFor=db.prepare('SELECT instance_id,owner_pid,owner_started_at,gate_binding FROM business_host_epochs WHERE instance_id=?');
    for(const owner of owners){
      const observed=state(owner.owner_pid,owner.owner_started_at);
      if(observed==='running')throw blocked();
      if(observed==='stopped')continue;
      const prior=owner.owner_instance_id?epochFor.get(owner.owner_instance_id) as Epoch|undefined:undefined;
      if(!prior||prior.owner_pid!==owner.owner_pid||prior.owner_started_at!==owner.owner_started_at||!sameGateBinding(prior.gate_binding,gate.binding))throw blocked();
    }
    gate.assertHeld();
    db.prepare('INSERT INTO business_host_epochs(instance_id,owner_pid,owner_started_at,gate_binding,acquired_at) VALUES(?,?,?,?,?)')
      .run(host.instanceId,host.pid,host.startedAt,gate.binding,new Date().toISOString());
  }).immediate();
}
