import { createHash } from 'node:crypto';
import Database from 'better-sqlite3';
import { afterEach,describe,expect,it } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import { AgentStore } from './agent-store';
import { agentHostToolFailure } from '../applications/agent-host-tools';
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
  let authorized=true,fullReadRequired=false,offerOptional=false;let markdown='# contract v1',ref='rev-one',bytes:Buffer=Buffer.from('x'.repeat(40000)),mime='text/plain';
  let currentUnavailable=false,requiredBytesOverride:Buffer|undefined,optionalUnavailable=false;
  const optional={ref:'package-license',digest:sha('frozen license'),mime:'text/plain',required:false};
  let capability:ManagedContextCapability|null={proofId:'synthetic-fourth-driver-proof',proofDigest:sha('synthetic-only'),driverId:'fourth-fixture',executableDigest:sha('fixture'),
    version:'fixture-1',configurationDigest:sha('configuration'),channel:'verified-native-channel',continuity:'controlled-reload',staticProof:sha('static'),manualCompressionProof:sha('manual-synthetic'),
    automaticCompressionProof:sha('auto-synthetic'),currentReadProof:sha('read'),effectBoundaryProof:sha('boundary'),frozenRestoreProof:sha('restore'),notification:{kind:'none'}};
  const c=new ManagedContextController(store,{staticRole:()=>staticRole,transport:()=>transport,capability:()=>capability,
    current:()=>{
      if(currentUnavailable)throw Error('当前已登记原件无法核验');
      return {ref,markdown,digest:sha(markdown),inputs:[{ref:'frozen-input',digest:sha(bytes),mime,fullReadRequired},...(offerOptional?[optional]:[])]};
    },
    readInput:(_identity,input)=>{
      if(input!==optional.ref)return {ref:input,digest:sha(bytes),mime,bytes:requiredBytesOverride??bytes,fullReadRequired};
      if(optionalUnavailable)throw Error('可选附件无法读取');
      return {...optional,bytes:Buffer.from('frozen license')};
    },authorize:()=>authorized});
  const readAll=()=>{const d=c.readCurrent(identity),first=c.readInput(identity,'frozen-input');expect(first.nextOffset).toBe(32768);
    const end=c.readInput(identity,'frozen-input',first.nextOffset!);expect(end.nextOffset).toBeNull();return d;};
  const receipts=()=>db.prepare("SELECT payload FROM agent_events WHERE task_id=? AND event_type='managed_context.receipt' ORDER BY seq").pluck().all(taskId).map(x=>JSON.parse(String(x)));
  return {db,c,identity,staticRole,readAll,receipts,setDoc:()=>{markdown='# contract v2';ref='rev-two';},allow:(v:boolean)=>authorized=v,changeInput:()=>bytes=Buffer.from('other'),
    setInput:(value:Buffer,type='text/plain')=>{bytes=value;mime=type;},
    requireFull:()=>fullReadRequired=true,offerOptional:()=>offerOptional=true,
    currentUnavailable:(value:boolean)=>currentUnavailable=value,
    overrideRequiredBytes:(value?:Buffer)=>requiredBytesOverride=value,
    optionalUnavailable:()=>optionalUnavailable=true,
    suspendCapability:()=>{const original=capability;capability=null;return ()=>{capability=original;};},
    revokeCapability:()=>capability=null,wrongTransport:()=>transport={...transport,payloadDigest:sha('wrong')},
    withNotice:()=>{if(capability)capability={...capability,notification:{kind:'verified',evidence:sha('fixture event proof')}};}};
}
describe('DEV-04B common role-context contract (actual SQLite receipts, synthetic fourth adapter)',()=>{
  it('A037 stops stale pagination when a peer submits between reads and requires a fresh context',()=>{
    const f=fixture();
    f.c.readCurrent(f.identity);
    const page=f.c.readInput(f.identity,'frozen-input');
    f.setDoc();
    const before=f.receipts();
    for(const offset of [page.nextOffset!,0]){
      const result=(()=>{
        try{return f.c.readInput(f.identity,'frozen-input',offset);}
        catch(error){return agentHostToolFailure(error);}
      })();
      expect(result).toMatchObject({retryable:false,effectState:'not-started',attemptCount:0,
        nextAction:expect.stringMatching(/停止.*wy_work_context.*新.*清单/)});
      expect(result).not.toHaveProperty('nextOffset');
    }
    expect(f.receipts()).toEqual(before);
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('重新读取当前交接');
    f.c.readCurrent(f.identity);
    expect(()=>f.c.readInput(f.identity,'frozen-input',page.nextOffset!)).toThrow('跳过');
    expect(f.c.readInput(f.identity,'frozen-input',0).nextOffset).toBe(page.nextOffset);
    expect(f.c.readInput(f.identity,'frozen-input',page.nextOffset!).nextOffset).toBeNull();
    f.c.beforeEffect(f.identity,'submit');
    expect(f.receipts().filter(r=>r.source==='before-effect')).toHaveLength(1);
    expect(agentHostToolFailure(new Error('其他错误')).nextAction).not.toContain('wy_work_context');
  });
  it('returns the exact original Chinese text for each byte page without splitting a UTF-8 scalar or granting a partial read',()=>{
    const f=fixture(),value='x'.repeat(32766)+'库存差额：-3 件\r\n😀\n\uFEFF原文';
    const original=Buffer.from(value);
    f.setInput(original,'text/markdown; charset=utf-8');f.c.readCurrent(f.identity);
    const first=f.c.readInput(f.identity,'frozen-input');
    expect(first.nextOffset).toBe(32766);expect(first.mode).toBe('partial-read');
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('尚未实际读取');
    const last=f.c.readInput(f.identity,'frozen-input',first.nextOffset!);
    expect(last.text).toContain('库存差额：-3 件');
    expect((first.text??'')+(last.text??'')).toBe(value);
    expect(Buffer.concat([Buffer.from(first.base64,'base64'),Buffer.from(last.base64,'base64')])).toEqual(original);
    expect(last.nextOffset).toBeNull();expect(last.digest).toBe(sha(original));
    f.c.beforeEffect(f.identity,'submit');expect(f.receipts().at(-1)).toMatchObject({source:'before-effect',fullReadCount:1});
  });
  it('keeps invalid UTF-8 and binary pages lossless without claiming a textual projection; valid JSON retains exact spaces',()=>{
    const f=fixture();
    const get=(bytes:Buffer,mime:string)=>{
      f.setInput(bytes,mime);f.c.readCurrent(f.identity);const page=f.c.readInput(f.identity,'frozen-input');
      expect(Buffer.from(page.base64,'base64')).toEqual(bytes);return page;
    };
    const malformed=Buffer.from([0xc3,0x28,0xff]);
    expect(get(malformed,'text/plain')).not.toHaveProperty('text');
    expect(get(Buffer.from('库存差额'),'application/octet-stream')).not.toHaveProperty('text');
    const json=' { "判据": "库存差额：-3 件" }\n';
    expect(get(Buffer.from(json),'application/json').text).toBe(json);
  });
  it('makes a reset of the current-read cycle explicit without inheriting a previous full read automatically',()=>{
    const f=fixture();const first=f.c.readCurrent(f.identity),page=f.c.readInput(f.identity,'frozen-input');
    const last=f.c.readInput(f.identity,'frozen-input',page.nextOffset!);
    expect(last.contextReceiptId).toBe(first.contextReceiptId);
    const next=f.c.readCurrent(f.identity);expect(next.contextReceiptId).not.toBe(first.contextReceiptId);
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('frozen-input');
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('再次读取 current 会开启新周期');
    f.c.reuseInput(f.identity,'frozen-input',last.receiptId,last.digest);
    f.c.beforeEffect(f.identity,'submit');
    expect(f.receipts().at(-1)).toMatchObject({contextReceiptId:next.contextReceiptId,fullReadCount:0,reusedCount:1});
  });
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
    const before=f.receipts();
    f.revokeCapability();
    expect(()=>f.c.readCurrent(f.identity)).toThrow('当前真实角色、通道或授权未验证');
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('当前真实角色、通道或授权未验证');
    expect(f.receipts()).toEqual(before);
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
  it('R35: an observed loss of native authority cancels both pending action and prior reads after the same proof returns',()=>{
    const f=fixture();f.readAll();
    const pending=f.c.claimEffect(f.identity,'submit');
    f.readAll();const previous=f.receipts().at(-1);
    const restore=f.suspendCapability();
    expect(()=>f.c.readCurrent(f.identity)).toThrow('当前真实角色、通道或授权未验证');
    restore();
    expect(()=>pending.assertCurrent()).toThrow('动作授权已失效');
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('重新读取');
    f.c.readCurrent(f.identity);
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',previous.receiptId,previous.inputDigest)).toThrow('原全文');
    f.readAll();expect(f.c.beforeEffect(f.identity,'submit')).not.toBe(pending.receiptId);
    expect(f.receipts().filter(r=>r.source==='invalidated')).toEqual([expect.objectContaining({reason:'authority-unavailable',
      contextReceiptId:previous.contextReceiptId,runId:f.identity.runId})]);
  });
  it.each(['current contract','required input read','required input reuse'] as const)(
    'A104: restores the original bytes after an observed %s failure without restoring its earlier read or action',failure=>{
      const f=fixture();
      f.readAll();
      const original=f.receipts().at(-1);
      const action=f.c.claimEffect(f.identity,'submit');
      f.c.readCurrent(f.identity);
      if(failure==='current contract'){
        f.currentUnavailable(true);
        expect(()=>f.c.readCurrent(f.identity)).toThrow('当前已登记原件无法核验');
        f.currentUnavailable(false);
      }else{
        f.overrideRequiredBytes(Buffer.from('wrong physical bytes'));
        if(failure==='required input read')expect(()=>f.c.readInput(f.identity,'frozen-input')).toThrow('实际输入版本或字节不符');
        else expect(()=>f.c.reuseInput(f.identity,'frozen-input',original.receiptId,original.inputDigest)).toThrow('全文读取');
        f.overrideRequiredBytes();
      }
      expect(action.assertCurrent).toThrow('动作授权已失效');
      f.c.readCurrent(f.identity);
      expect(()=>f.c.reuseInput(f.identity,'frozen-input',original.receiptId,original.inputDigest)).toThrow('有效原全文');
      f.readAll();
      expect(f.c.beforeEffect(f.identity,'submit')).not.toBe(action.receiptId);
      expect(f.receipts().filter(r=>r.source==='invalidated')).toEqual([expect.objectContaining({reason:'required-input-unavailable'})]);
    },
  );
  it('A104: an unreadable optional input does not revoke the completed mandatory read',()=>{
    const f=fixture();f.offerOptional();f.readAll();f.optionalUnavailable();
    expect(()=>f.c.readInput(f.identity,'package-license')).toThrow('可选附件无法读取');
    expect(()=>f.c.beforeEffect(f.identity,'submit')).not.toThrow();
    expect(f.receipts().some(r=>r.source==='invalidated')).toBe(false);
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
  it('R35: a transport cannot send an issued action after current reads are replaced on the same binding',()=>{
    const f=fixture();
    f.readAll();
    const original=f.c.claimEffect(f.identity,'native-author-effect');
    expect(original.assertCurrent).not.toThrow();
    expect(f.c.invalidate(f.identity,'identity-lost')).toBe(true);
    f.readAll();
    expect(original.assertCurrent).toThrow('动作授权已失效');
    const next=f.c.claimEffect(f.identity,'native-author-effect');
    expect(next.receiptId).not.toBe(original.receiptId);
    expect(next.assertCurrent).not.toThrow();
  });
  it.each(['known-native-event','identity-lost','run-ended'] as const)(
    'R35: an already waiting original effect cannot regain authority after %s and a fresh read',async(reason)=>{
      const f=fixture();f.withNotice();f.readAll();
      let release!:()=>void;
      const barrier=new Promise<void>(resolve=>{release=resolve;});
      const waiting=f.c.withEffect(f.identity,'dispatch',async()=>{
        await barrier;
        return [f.c.hasEffect(f.identity,'dispatch'),f.c.hasEffectBinding(f.identity,'dispatch')];
      });
      try{
        if(reason==='run-ended')f.c.forgetRun(f.identity.runId);
        else expect(f.c.invalidate(f.identity,reason,reason==='known-native-event'?'first-verified-compaction':undefined)).toBe(true);
        f.readAll();
      }finally{release();}
      expect(await waiting).toEqual([false,false]);
      expect(f.c.withEffect(f.identity,'dispatch',()=>{
        f.setDoc(); // The original write-ahead operation may advance its own runtime document.
        return [f.c.hasEffect(f.identity,'dispatch'),f.c.hasEffectBinding(f.identity,'dispatch')];
      })).toEqual([false,true]);
    },
  );
  it.each(['sync','async','rejected'] as const)('R35: work detached from a %s host call loses its consumed permission once the call ends',async(completion)=>{
    const f=fixture();f.readAll();
    let release!:()=>void;
    const barrier=new Promise<void>(resolve=>{release=resolve;});
    let detached:Promise<boolean[]>|undefined;
    const check=()=>[f.c.hasEffect(f.identity,'dispatch'),f.c.hasEffectBinding(f.identity,'dispatch')];
    const action=f.c.withEffect(f.identity,'dispatch',()=>{
      expect(check()).toEqual([true,true]);
      detached=barrier.then(check);
      if(completion==='sync')return 'settled';
      return Promise.resolve().then(()=>{
        expect(check()).toEqual([true,true]);
        if(completion==='rejected')throw new Error('original operation failed');
        return 'settled';
      });
    });
    try{
      if(completion==='rejected')await expect(action).rejects.toThrow('original operation failed');
      else expect(await action).toBe('settled');
    }finally{release();}
    expect(await detached).toEqual([false,false]);
    f.readAll();
    expect(f.c.withEffect(f.identity,'dispatch',check)).toEqual([true,true]);
  });
  it('R35: the same in-flight action stays revoked after an observed denial and later permission restoration',()=>{
    const f=fixture();f.readAll();
    f.c.withEffect(f.identity,'dispatch',()=>{
      expect(f.c.hasEffectBinding({...f.identity,nativeTurnId:'other-turn'},'dispatch')).toBe(false);
      expect(f.c.hasEffectBinding(f.identity,'dispatch')).toBe(true);
      f.allow(false);
      expect(f.c.hasEffectBinding(f.identity,'dispatch')).toBe(false);
      f.allow(true);f.readAll();
      expect(f.c.hasEffectBinding(f.identity,'dispatch')).toBe(false);
      expect(f.c.hasEffect(f.identity,'dispatch')).toBe(false);
    });
    expect(f.c.withEffect(f.identity,'dispatch',()=>f.c.hasEffect(f.identity,'dispatch'))).toBe(true);
  });
  it('A104: lists only retained full-read candidates and drops them when the contract changes without changing the file',()=>{
    const f=fixture();
    const current=()=>f.c.readCurrent(f.identity).inputs[0];
    expect(current()).toMatchObject({reuseCandidate:false});
    f.c.readInput(f.identity,'frozen-input');
    expect(current()).toMatchObject({reuseCandidate:false});
    f.readAll();
    const prior=f.receipts().at(-1);
    expect(current()).toMatchObject({reuseCandidate:true});
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('尚未实际读取');
    expect(f.c.reuseInput(f.identity,'frozen-input',prior.receiptId,prior.inputDigest)).toMatchObject({deliveredBytes:0});
    f.setDoc();
    expect(current()).toMatchObject({reuseCandidate:false,digest:prior.inputDigest});
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',prior.receiptId,prior.inputDigest)).toThrow('原全文');
    f.requireFull();
    f.readAll();
    expect(current()).toMatchObject({reuseCandidate:false,fullReadRequired:true});
    expect(f.receipts().at(-1).requiredInputs[0]).not.toHaveProperty('reuseCandidate');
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
    f.allow(true);f.c.readCurrent(f.identity);
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',prior.receiptId,prior.inputDigest)).toThrow('原全文');
    f.readAll();const restored=f.receipts().at(-1);f.c.readCurrent(f.identity);
    f.db.prepare("DELETE FROM agent_events WHERE event_type='managed_context.receipt' AND json_extract(payload,'$.receiptId')=?").run(restored.receiptId);
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',restored.receiptId,restored.inputDigest)).toThrow('不可核');
    f.withNotice();f.readAll();const valid=f.receipts().at(-1);f.c.beforeEffect(f.identity,'submit');
    expect(f.c.invalidate(f.identity,'known-native-event','verified-next-event')).toBe(true);
    f.c.readCurrent(f.identity);expect(()=>f.c.reuseInput(f.identity,'frozen-input',valid.receiptId,valid.inputDigest)).toThrow('原全文');
    f.readAll();const another=f.receipts().at(-1);f.requireFull();f.c.readCurrent(f.identity);
    expect(()=>f.c.reuseInput(f.identity,'frozen-input',another.receiptId,another.inputDigest)).toThrow('须读取准确全文');
    f.readAll();f.c.beforeEffect(f.identity,'submit');f.c.forgetRun(f.identity.runId);
    expect(()=>f.c.beforeEffect(f.identity,'submit')).toThrow('重新读取');
  });
  it('R32: selected package support can be offered without counting it as read or blocking a task that does not need that file',()=>{
    const f=fixture();f.offerOptional();f.readAll();
    expect(f.receipts().find(r=>r.source==='current-read')).toMatchObject({requiredInputs:[{ref:'frozen-input'}],optionalInputs:[{ref:'package-license',required:false}]});
    f.c.beforeEffect(f.identity,'submit');
    expect(f.receipts().at(-1)).toMatchObject({fullReadCount:1,reusedCount:0,optionalFullReadCount:0,optionalReusedCount:0});
    f.readAll();const actual=f.c.readInput(f.identity,'package-license');expect(Buffer.from(actual.base64,'base64').toString()).toBe('frozen license');
    f.c.beforeEffect(f.identity,'submit');expect(f.receipts().at(-1)).toMatchObject({fullReadCount:1,optionalFullReadCount:1});
    f.readAll();f.c.reuseInput(f.identity,'package-license',actual.receiptId,actual.digest);
    f.c.beforeEffect(f.identity,'submit');expect(f.receipts().at(-1)).toMatchObject({fullReadCount:1,optionalFullReadCount:0,optionalReusedCount:1});
    const later={...f.identity,generation:2};f.c.readCurrent(later);
    expect(()=>f.c.reuseInput(later,'package-license',actual.receiptId,actual.digest)).toThrow('原全文');
    f.allow(false);expect(()=>f.c.readInput(later,'package-license')).toThrow('授权');
  });
});
