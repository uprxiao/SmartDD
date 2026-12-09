
import {writeFileSync as writeManagedFixture,realpathSync as managedFixtureReal,mkdirSync as mkdirManagedFixture} from 'node:fs';
describe('A088 actual managed launch eligibility red boundaries, synthetic provider only',()=>{
  const make=()=>{
    const f=setup(),dir=managedFixtureReal(mkdtempSync(join(tmpdir(),'wy-native-target-'))),exec=join(dir,'native');
    writeManagedFixture(exec,'#!/bin/sh\nexit 0\n',{mode:0o700});mkdirManagedFixture(join(dir,'state'));
    const selected=f.store.task(f.taskId)!;
    expect(f.store.updateSelection(f.taskId,{model:'fixture-model',effort:'high'},selected.selection_revision).ok).toBe(true);
    const base={...f.base,executable:{path:exec,version:f.base.executable.version},cwd:dir,stateRoot:join(dir,'state'),model:'fixture-model',managedEffort:'high',tier:'ask' as const};
    const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
    const capability:ManagedContextCapability={proofId:'controlled-fixture-only',proofDigest:sha256('fixture'),driverId:base.driverId,version:base.executable.version,executableDigest:sha256('#!/bin/sh\nexit 0\n'),configurationDigest:sha256('another actual configuration'),channel:'developer-instructions',continuity:'native-persistent',staticProof:sha256('static'),manualCompressionProof:sha256('manual'),automaticCompressionProof:sha256('auto'),currentReadProof:sha256('read'),effectBoundaryProof:sha256('boundary'),frozenRestoreProof:sha256('restore'),notification:{kind:'none'}};
    return {f,base,spec,capability,dir};
  };
  it('does not open or persist a native run with a wrong executable byte digest',async()=>{
    const {f,base,spec,capability,dir}=make();
    try{await expect(f.service.open({...base,managedContext:{spec,capability:{...capability,executableDigest:sha256('other bytes')}}})).rejects.toThrow('凭据');expect(f.instances).toHaveLength(0);expect(f.db.prepare('SELECT count(*) n FROM capability_runs').pluck().get()).toBe(0);}
    finally{for(const i of f.instances)await i.close();rmSync(dir,{recursive:true,force:true});}
  });
  it('does not open a same-version executable with a wrong concrete configuration digest',async()=>{
    const {f,base,spec,capability,dir}=make();
    try{await expect(f.service.open({...base,managedContext:{spec,capability}})).rejects.toThrow('凭据');expect(f.instances).toHaveLength(0);expect(f.db.prepare('SELECT count(*) n FROM capability_runs').pluck().get()).toBe(0);}
    finally{for(const i of f.instances)await i.close();rmSync(dir,{recursive:true,force:true});}
  });
  it('cannot use the ordinary submit helper to accept a new managed input before the real host gate',async()=>{
    const {f,base,spec,capability,dir}=make(),run=await f.service.open({...base,managedContext:{spec,capability}});
    try{await expect(f.service.submit(run.runId,{clientInputId:'wrong-entry',text:'ordinary input'})).rejects.toThrow('受管');expect(f.store.queuedTurns(f.taskId)).toHaveLength(0);}
    finally{await f.service.close(run.runId);rmSync(dir,{recursive:true,force:true});}
  });
  it('does not call the durable issuance callback on an unqualified changed model or tier',async()=>{
    const {f,base,spec,capability,dir}=make(),run=await f.service.open({...base,managedContext:{spec,capability}});
    try{
      const q=f.store.acceptTurn({taskId:f.taskId,clientInputId:'qualified-original',text:'original input',sourceKind:'system'}),gate=vi.fn(async()=>true);
      await expect(f.service.dispatch(run.runId,q.turn.turn_id,{clientInputId:'qualified-original',text:'original input',model:'other-model',effort:'high',tier:'full'},gate)).rejects.toThrow();
      expect(gate).not.toHaveBeenCalled();expect(f.store.turn(q.turn.turn_id)?.status).toBe('accepted');expect(f.instances[0].turns).toHaveLength(0);
    }finally{await f.service.close(run.runId);rmSync(dir,{recursive:true,force:true});}
  });
});
