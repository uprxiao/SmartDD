import { createHash } from 'node:crypto';
import Database from 'better-sqlite3';
import { afterEach,describe,expect,it } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from './agent-store';
import { ManagedContextController,compileManagedContext,describeManagedTransport,type ManagedContextCapability,type ManagedContextIdentity } from './managed-context';
const sha=(s:Buffer|string)=>createHash('sha256').update(s).digest('hex');
const opened:Database.Database[]=[];
afterEach(()=>opened.splice(0).forEach(d=>d.close()));
function fixture(){
  const db=new Database(':memory:');opened.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('project','fixture',1,1)");
  const store=new AgentStore(db),taskId=store.createTask({projectId:'project',dirId:null,cwd:'/fixture',title:'Actual receipt store; no provider',selection:{driverId:'codex-app-server',profileId:'fixture',tier:'ask'}});
  const identity:ManagedContextIdentity={taskId,runId:'fixture-run',bindingId:'fixture-binding',generation:1,nativeSessionId:'fixture-session',turnId:'fixture-turn',nativeTurnId:'native-turn'};
  const staticRole=compileManagedContext({soul:'immutable soul',scope:'allowed scope',sop:'role method',common:'host execution rules'});
  let transport=describeManagedTransport(staticRole,'verified-native-channel','request-accepted');
  let authorized=true;let markdown='# contract v1',ref='rev-one',bytes=Buffer.from('x'.repeat(40000));
  let capability:ManagedContextCapability|null={proofId:'synthetic-fourth-driver-proof',proofDigest:sha('synthetic-only'),driverId:'fourth-fixture',executableDigest:sha('fixture'),
    version:'fixture-1',configurationDigest:sha('configuration'),channel:'verified-native-channel',continuity:'controlled-reload',staticProof:sha('static'),manualCompressionProof:sha('manual-synthetic'),
    automaticCompressionProof:sha('auto-synthetic'),currentReadProof:sha('read'),effectBoundaryProof:sha('boundary'),frozenRestoreProof:sha('restore'),notification:{kind:'none'}};
  const c=new ManagedContextController(store,{staticRole:()=>staticRole,transport:()=>transport,capability:()=>capability,
    current:()=>({ref,markdown,digest:sha(markdown),inputs:[{ref:'frozen-input',digest:sha(bytes),mime:'text/plain'}]}),
    readInput:(_identity,input)=>({ref:input,digest:sha(bytes),mime:'text/plain',bytes}),authorize:()=>authorized});
  const readAll=()=>{const d=c.readCurrent(identity),first=c.readInput(identity,'frozen-input');expect(first.nextOffset).toBe(32768);
    const end=c.readInput(identity,'frozen-input',first.nextOffset!);expect(end.nextOffset).toBeNull();return d;};
  const receipts=()=>db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq").pluck().all(taskId).map(x=>JSON.parse(String(x)));
  return {db,c,identity,staticRole,readAll,receipts,setDoc:()=>{markdown='# contract v2';ref='rev-two';},allow:(v:boolean)=>authorized=v,changeInput:()=>bytes=Buffer.from('other'),
    revokeCapability:()=>capability=null,wrongTransport:()=>transport={...transport,payloadDigest:sha('wrong')},
    withNotice:()=>{if(capability)capability={...capability,notification:{kind:'verified',evidence:sha('fixture event proof')}};}};
}
describe('DEV-04B common role-context contract (actual SQLite receipts, synthetic fourth adapter)',()=>{
  it('R35: complete static role has fixed entry and digest; dynamic contract is not system payload',()=>{
    const f=fixture();expect(f.staticRole.instructions).toContain('wy_work_context');expect(f.staticRole.instructions).toContain('immutable soul');
    expect(f.staticRole.instructions).not.toContain('# contract v1');f.readAll();
    const before=f.c.beforeEffect(f.identity,'submit');expect(before).toBeTruthy();
    expect(f.receipts().map(r=>r.source)).toEqual(['current-read','input-read','input-read','before-effect']);
    expect(JSON.stringify(f.receipts())).not.toContain('immutable soul');
    expect(f.receipts().every(r=>r.contextEpoch===undefined)).toBe(true);
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('重新读取');
  });
  it('R35: exact actual input pages and current version required; no skip, wrong ref, stale input or role bypass',()=>{
    const f=fixture();f.c.readCurrent(f.identity);
    expect(()=>f.c.readInput(f.identity,'unknown')).toThrow('获准输入');
    expect(()=>f.c.readInput(f.identity,'frozen-input',32768)).toThrow('跳过');
    f.c.readInput(f.identity,'frozen-input');
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('尚未实际读取');
    f.readAll();f.setDoc();expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('重新读取');
    f.readAll();f.changeInput();expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('重新读取');
  });
  it('R35: withdrawal, missing actual continuity proof and mismatched transport stop even a current read',()=>{
    const f=fixture();f.readAll();f.allow(false);expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('授权');
    f.allow(true);f.wrongTransport();expect(()=>f.c.readCurrent(f.identity)).toThrow('回执');
    f.revokeCapability();expect(()=>f.c.readCurrent(f.identity)).toThrow();
  });
  it('R35: no notification is not an invented epoch; known notice and exact generation invalidate, old signal does not',()=>{
    const f=fixture();f.readAll();
    expect(f.c.invalidate(f.identity,'known-native-event','unverified')).toBe(false);
    f.withNotice();f.readAll();
    expect(f.c.invalidate({...f.identity,generation:2},'known-native-event','wrong-generation')).toBe(false);
    expect(f.c.invalidate(f.identity,'known-native-event','checked-event')).toBe(true);
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('重新读取');
    expect(f.receipts().at(-1)).toMatchObject({source:'invalidated',nativeEventKey:'checked-event'});
  });
  it('R35: effect token is local to exact async scope and version; native new turn cannot inherit old input evidence',async()=>{
    const f=fixture();f.readAll();
    expect(f.c.hasEffect(f.identity,'submit')).toBe(false);
    await f.c.withEffect(f.identity,'submit',async()=>{await Promise.resolve();expect(f.c.hasEffect(f.identity,'submit')).toBe(true);
      expect(f.c.hasEffect(f.identity,'dispatch')).toBe(false);f.setDoc();expect(f.c.hasEffect(f.identity,'submit')).toBe(false);});
    expect(f.c.hasEffect(f.identity,'submit')).toBe(false);
    f.readAll();expect(()=>f.c.beforeEffect({...f.identity,turnId:'later-native-turn'},'submit')).toThrow('重新读取');
    f.c.forgetRun(f.identity.runId);expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('重新读取');
  });
});
