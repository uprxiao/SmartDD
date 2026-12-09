import Database from 'better-sqlite3';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {D22Ledger} from './plan-ledger.mjs';
const base=JSON.parse(readFileSync(new URL('../D21/team.json',import.meta.url)));
const specDigest=createHash('sha256').update(readFileSync(new URL('../D21/spec.md',import.meta.url))).digest('hex');
const out=[];
for(const f of process.argv.slice(2)){
 const s=JSON.parse(readFileSync(f));const db=new Database(':memory:');
 const c={...base,projectId:'d22-'+s.id,workId:'d22-work-'+s.id,teamId:'d22-team',specDigest,planRules:{requiredAC:s.requiredAC,maxAcceptance:10,maxFiles:6,serialRationale:true}};
 const ledger=new D22Ledger(db,c),lead=ledger.members().find(m=>m.role==='lead');
 const actor={projectId:c.projectId,teamId:c.teamId,workId:c.workId,planRevision:c.planRevision,profileId:lead.profileId,runId:'fixture-run',taskId:'fixture-lead'};
 const accepted=ledger.submitPlan(s.plan,actor),delegate=ledger.prepareDelegate({ticket:s.plan.tickets[0].ticket,instructions:s.instructions},actor);
 if(accepted.action!=='accepted'||delegate.action!=='new')throw Error('fixture preflight rejected');
 out.push({id:s.id,accepted,delegate,scope:'deterministic exact frozen input; no real M14 or model'});
 db.close();
}
console.log(JSON.stringify(out,null,2));
