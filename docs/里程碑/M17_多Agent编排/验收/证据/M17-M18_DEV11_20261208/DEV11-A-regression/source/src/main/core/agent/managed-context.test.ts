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
  let authorized=true,fullReadRequired=false;let markdown='# contract v1',ref='rev-one',bytes=Buffer.from('x'.repeat(40000));
  let capability:ManagedContextCapability|null={proofId:'synthetic-fourth-driver-proof',proofDigest:sha('synthetic-only'),driverId:'fourth-fixture',executableDigest:sha('fixture'),
    version:'fixture-1',configurationDigest:sha('configuration'),channel:'verified-native-channel',continuity:'controlled-reload',staticProof:sha('static'),manualCompressionProof:sha('manual-synthetic'),
    automaticCompressionProof:sha('auto-synthetic'),currentReadProof:sha('read'),effectBoundaryProof:sha('boundary'),frozenRestoreProof:sha('restore'),notification:{kind:'none'}};
  const c=new ManagedContextController(store,{staticRole:()=>staticRole,transport:()=>transport,capability:()=>capability,
    current:()=>({ref,markdown,digest:sha(markdown),inputs:[{ref:'frozen-input',digest:sha(bytes),mime:'text/plain',fullReadRequired}]}),
    readInput:(_identity,input)=>({ref:input,digest:sha(bytes),mime:'text/plain',bytes,fullReadRequired}),authorize:()=>authorized});
  const readAll=()=>{const d=c.readCurrent(identity),first=c.readInput(identity,'frozen-input');expect(first.nextOffset).toBe(32768);
    const end=c.readInput(identity,'frozen-input',first.nextOffset!);expect(end.nextOffset).toBeNull();return d;};
  const receipts=()=>db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq").pluck().all(taskId).map(x=>JSON.parse(String(x)));
  return {db,c,identity,staticRole,readAll,receipts,setDoc:()=>{markdown='# contract v2';ref='rev-two';},allow:(v:boolean)=>authorized=v,changeInput:()=>bytes=Buffer.from('other'),
    requireFull:()=>fullReadRequired=true,revokeCapability:()=>capability=null,wrongTransport:()=>transport={...transport,payloadDigest:sha('wrong')},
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
  it('A104: actual contiguous full-read receipt is reusable only by explicit same-binding hash verification; this delivery is zero bytes',()=>{
    const f=fixture();const current=f.c.readCurrent(f.identity),first=f.c.readInput(f.identity,'frozen-input'),last=f.c.readInput(f.identity,'frozen-input',first.nextOffset!);
    expect(first.mode).toBe('partial-read');expect(last.mode).toBe('full-read');
    expect(Buffer.concat([Buffer.from(first.base64,'base64'),Buffer.from(last.base64,'base64')]).length).toBe(40000);
    f.c.beforeEffect(f.identity,'submit');
    const again=f.c.readCurrent(f.identity);
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',first.receiptId,last.digest)).toThrow('原全文');
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',last.receiptId,sha('stale'))).toThrow('全文');
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('尚未实际读取');
    const reuse=f.c.reuseInput(f.identity,'frozen-input',last.receiptId,last.digest);
    expect(reuse).toMatchObject({mode:'verified-same-binding-reuse',priorActualReadReceiptId:last.receiptId,deliveredBytes:0,totalBytes:40000,digest:last.digest});
    expect(reuse).not.toHaveProperty('base64');expect(again.contextReceiptId).not.toBe(current.contextReceiptId);
    expect(f.receipts().at(-1)).toMatchObject({source:'input-reuse',priorActualReadReceiptId:last.receiptId,priorContextReceiptId:current.contextReceiptId,contextReceiptId:again.contextReceiptId,deliveredBytes:0});
    f.c.beforeEffect(f.identity,'submit');expect(f.receipts().at(-1)).toMatchObject({source:'before-effect',fullReadCount:0,reusedCount:1});
    f.c.readCurrent(f.identity);
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',reuse.receiptId,last.digest)).toThrow('原全文');
    expect(()=>f.c.reuseInput({...f.identity,nativeTurnId:'new-turn'},'frozen-input',last.receiptId,last.digest)).toThrow('重新读取');
    f.changeInput();f.c.readCurrent(f.identity);
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',last.receiptId,last.digest)).toThrow('全文');
  });
  it('A104: explicit full-read-only, withdrawal, original event loss, invalidation and run forgetting cannot inherit a prior receipt',()=>{
    const f=fixture();f.readAll();const prior=f.receipts().at(-1);
    f.c.readCurrent(f.identity);f.allow(false);expect(()=>f.c.reuseInput(f.identity,'frozen-input',prior.receiptId,prior.inputDigest)).toThrow('授权');
    f.allow(true);f.db.prepare("DELETE FROM agent_events WHERE event_type='managed_context.receipt' AND json_extract(payload,'$.receiptId')=?").run(prior.receiptId);
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',prior.receiptId,prior.inputDigest)).toThrow('不可核');
    f.withNotice();f.readAll();const valid=f.receipts().at(-1);f.c.beforeEffect(f.identity,'submit');
    expect(f.c.invalidate(f.identity,'known-native-event','verified-next-event')).toBe(true);
    f.c.readCurrent(f.identity);expect(()=>f.c.reuseInput(f.identity,'frozen-input',valid.receiptId,valid.inputDigest)).toThrow('原全文');
    f.readAll();const another=f.receipts().at(-1);f.requireFull();f.c.readCurrent(f.identity);
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',another.receiptId,another.inputDigest)).toThrow('须读取准确全文');
    f.readAll();f.c.beforeEffect(f.identity,'submit');f.c.forgetRun(f.identity.runId);
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('重新读取');
  });
});

// Same two actual private files and identity contract as independent DEV09
// A104. The new explicit reuse interface is exercised, never model/OS.
it('DEV11 replay A104 same two actual Unicode and plain inputs; original contiguous full receipts rehash current bytes and return zero data on explicit reuse; all stale/foreign/full-only cases fail',async()=>{
 const f=fixture(),{mkdtempSync,writeFileSync,readFileSync,rmSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),root=mkdtempSync(join(tmpdir(),'wy-actual-input-replay-'));
 try{
  const p=join(root,'p.md'),q=join(root,'q.md'),bytesP=Buffer.from('多字节😀'.repeat(6000)),bytesQ=Buffer.from('second private exact input');
  writeFileSync(p,bytesP);writeFileSync(q,bytesQ);
  const inputs=[{ref:'p-current',path:p},{ref:'q-current',path:q}];let rev='current-v1',authorized=true,fullOnly=false,staleDeclaration=false;
  const spec=compileManagedContext({soul:'immutable local role',scope:'two authorized inputs',sop:'fixed current entry',common:'local contract fixture'});
  const cap:ManagedContextCapability={proofId:'fixture-capability',proofDigest:sha('cap'),driverId:'fixture',executableDigest:sha('fixture-exec'),version:'1',configurationDigest:sha('config'),channel:'verified-native-channel',continuity:'native-persistent',staticProof:sha('static'),manualCompressionProof:sha('manual controlled'),automaticCompressionProof:sha('auto controlled'),currentReadProof:sha('read'),effectBoundaryProof:sha('effect'),frozenRestoreProof:sha('restore'),notification:{kind:'none'}};
  const store=new AgentStore(f.db),actualReads:string[]=[],c=new ManagedContextController(store,{capability:()=>cap,staticRole:()=>spec,transport:()=>describeManagedTransport(spec,'verified-native-channel','request-accepted'),
    current:()=>{const markdown='# '+rev;return {ref:rev,markdown,digest:sha(markdown),inputs:inputs.map(x=>({ref:x.ref,digest:staleDeclaration?(x.ref==='p-current'?sha(bytesP):sha(bytesQ)):sha(readFileSync(x.path)),mime:'text/markdown',...(fullOnly&&x.ref==='q-current'?{fullReadRequired:true}:{})}))};},
    readInput:(_id,ref)=>{const x=inputs.find(x=>x.ref===ref)!;const bytes=readFileSync(x.path);actualReads.push(ref);return{ref,digest:sha(bytes),mime:'text/markdown',bytes,...(fullOnly&&ref==='q-current'?{fullReadRequired:true}:{})};},
    authorize:()=>authorized});
  const i=f.identity,readFull=(id:ManagedContextIdentity,ref:string)=>{
    const first=c.readInput(id,ref),pages=[first],parts=[Buffer.from(first.base64,'base64')];let page=first;
    while(page.nextOffset!==null){page=c.readInput(id,ref,page.nextOffset);pages.push(page);parts.push(Buffer.from(page.base64,'base64'));}
    return {first,last:page,pages,bytes:Buffer.concat(parts)};
  };
  const original=c.readCurrent(i),pfirst=c.readInput(i,'p-current'),fullQ=readFull(i,'q-current');
  expect(pfirst.nextOffset).toBe(32768);expect(pfirst.mode).toBe('partial-read');expect(fullQ.bytes).toEqual(bytesQ);expect(()=>c.beforeEffect(i,'artifact-write')).toThrow('尚未实际读取');
  const pages=[pfirst],parts=[Buffer.from(pfirst.base64,'base64')];let page=pfirst;while(page.nextOffset!==null){page=c.readInput(i,'p-current',page.nextOffset);pages.push(page);parts.push(Buffer.from(page.base64,'base64'));}
  const fullP=page;expect(Buffer.concat(parts)).toEqual(bytesP);expect(fullP.mode).toBe('full-read');expect(fullQ.last.mode).toBe('full-read');
  const effect=c.beforeEffect(i,'artifact-write'),initial=f.receipts().find(r=>r.receiptId===effect);
  expect(initial).toMatchObject({source:'before-effect',fullReadCount:2,reusedCount:0});
  const originalReceipts=f.receipts().filter(r=>r.source==='input-read'&&r.contextReceiptId===original.contextReceiptId);expect(originalReceipts.filter(r=>r.complete===true)).toHaveLength(2);
  const same=c.readCurrent(i);expect(same.digest).toBe(original.digest);expect(same.inputs).toEqual(original.inputs);
  expect(()=>c.reuseInput(i,'p-current',pfirst.receiptId,fullP.digest)).toThrow('原全文');
  expect(()=>c.reuseInput(i,'q-current',fullP.receiptId,fullQ.last.digest)).toThrow('原全文');
  expect(()=>c.reuseInput(i,'p-current',fullP.receiptId,sha('wrong exact value'))).toThrow('全文');
  expect(()=>c.readInput(i,'p-current',bytesP.length)).toThrow('跳过');expect(()=>c.beforeEffect(i,'artifact-write')).toThrow('尚未实际读取');
  const before=actualReads.length,reuseP=c.reuseInput(i,'p-current',fullP.receiptId,fullP.digest),reuseQ=c.reuseInput(i,'q-current',fullQ.last.receiptId,fullQ.last.digest);
  expect(actualReads.slice(before)).toEqual(['p-current','q-current']);
  for(const [result,prior,bytes] of [[reuseP,fullP,bytesP],[reuseQ,fullQ.last,bytesQ]] as const){
   expect(result).toMatchObject({mode:'verified-same-binding-reuse',priorActualReadReceiptId:prior.receiptId,digest:sha(bytes),totalBytes:bytes.length,deliveredBytes:0});
   expect(result).not.toHaveProperty('base64');const event=f.receipts().find(r=>r.receiptId===result.receiptId);expect(event).toMatchObject({source:'input-reuse',priorActualReadReceiptId:prior.receiptId,priorContextReceiptId:original.contextReceiptId,contextReceiptId:same.contextReceiptId,deliveredBytes:0});
  }
  const reuseEffect=c.beforeEffect(i,'artifact-write');expect(f.receipts().find(r=>r.receiptId===reuseEffect)).toMatchObject({source:'before-effect',fullReadCount:0,reusedCount:2});
  const mixed=c.readCurrent(i);expect(()=>c.reuseInput(i,'p-current',reuseP.receiptId,fullP.digest)).toThrow('原全文');const rp=c.reuseInput(i,'p-current',fullP.receiptId,fullP.digest);const againQ=readFull(i,'q-current');expect(againQ.bytes).toEqual(bytesQ);
  const mixEffect=c.beforeEffect(i,'artifact-write');expect(f.receipts().find(r=>r.receiptId===mixEffect)).toMatchObject({fullReadCount:1,reusedCount:1});
  // Controller must re-read physical bytes, not trust old digest metadata.
  c.readCurrent(i);staleDeclaration=true;writeFileSync(p,'Changed physical file under controlled old expected digest');
  expect(()=>c.reuseInput(i,'p-current',fullP.receiptId,fullP.digest)).toThrow('摘要');writeFileSync(p,bytesP);staleDeclaration=false;
  authorized=false;expect(()=>c.reuseInput(i,'p-current',fullP.receiptId,fullP.digest)).toThrow('授权');authorized=true;
  expect(()=>c.reuseInput({...i,bindingId:'controlled-new-binding',generation:2},'p-current',fullP.receiptId,fullP.digest)).toThrow('重新读取');
  const newer={...i,bindingId:'controlled-new-binding',generation:2};c.readCurrent(newer);expect(()=>c.reuseInput(newer,'p-current',fullP.receiptId,fullP.digest)).toThrow('原全文');
  // Exact new full-read-required contract. Same-binding original full read
  // is retained, yet this one input must always deliver the current bytes.
  fullOnly=true;rev='current-full-required';c.readCurrent(i);const onlyP=readFull(i,'p-current'),onlyQ=readFull(i,'q-current');c.beforeEffect(i,'artifact-write');
  c.readCurrent(i);expect(()=>c.reuseInput(i,'q-current',onlyQ.last.receiptId,onlyQ.last.digest)).toThrow('须读取准确全文');
  const onlyReuse=c.reuseInput(i,'p-current',onlyP.last.receiptId,onlyP.last.digest);expect(onlyReuse.deliveredBytes).toBe(0);const actualQ=readFull(i,'q-current');expect(actualQ.bytes).toEqual(bytesQ);c.beforeEffect(i,'artifact-write');
  c.readCurrent(i);c.forgetRun(i.runId);c.readCurrent(i);expect(()=>c.reuseInput(i,'p-current',onlyP.last.receiptId,onlyP.last.digest)).toThrow('原全文');
  // A later current contract/body makes prior receipts stale; current raw
  // gate stays authoritative, and the old prior read cannot be counted.
  fullOnly=false;rev='current-v2';writeFileSync(q,'revised current q');c.readCurrent(i);
  expect(()=>c.reuseInput(i,'q-current',fullQ.last.receiptId,fullQ.last.digest)).toThrow('全文');expect(()=>c.beforeEffect(i,'artifact-write')).toThrow('尚未实际读取');
  expect(hashNextContext(readFileSync(p))).toBe(sha(bytesP));
  console.info('DEV11-A104-same-two-materials',JSON.stringify({originalContext:original.contextReceiptId,firstActualFullReadReceipts:originalReceipts,originalFiles:[{name:'p.md',sha:sha(bytesP),bytes:bytesP.length},{name:'q.md',sha:sha(bytesQ),bytes:bytesQ.length}],sameContext:same.contextReceiptId,reuseP,reuseQ,reuseEffect,mixedContext:mixed.contextReceiptId,mixedReuse:rp,mixEffect,fullOnlyNegative:true,actualHashRecomputedOnReuse:actualReads.slice(before,before+2),zeroDelivered:true,actualNativeIdentity:'controlled only'}));
 }finally{rmSync(root,{recursive:true,force:true});}
});
function hashNextContext(b:Buffer){return sha(b);}
