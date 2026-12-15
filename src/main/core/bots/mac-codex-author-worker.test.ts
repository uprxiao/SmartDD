import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import type {ProcessIdentityReader} from '../applications/process-identity';
import {observeMacCodexWriterDrain} from './mac-codex-author-worker';

vi.mock('node:timers/promises',()=>({
  setTimeout: (ms:number,value:unknown)=>new Promise(resolve=>setTimeout(()=>resolve(value),ms)),
}));
beforeEach(()=>vi.useFakeTimers());
afterEach(()=>vi.useRealTimers());

const root={pid:27,startedAt:'darwin-proc-v1:1000:1'};
const descendant={pid:28,startedAt:'darwin-proc-v1:1000:2'};

function fixture(group:ReturnType<NonNullable<ProcessIdentityReader['ownedGroup']>>,last?:()=>typeof descendant[]|null){
  let exit!:(result:{code:number|null;signal:NodeJS.Signals|null})=>void;
  const exited=new Promise<{code:number|null;signal:NodeJS.Signals|null}>(resolve=>{exit=resolve;});
  const processes:ProcessIdentityReader={read:vi.fn(()=>null),state:vi.fn(()=> 'stopped' as const),ownedGroup:vi.fn(()=>group)};
  const custody={recordDrainFailure:vi.fn(),close:vi.fn()};
  const drain=observeMacCodexWriterDrain(exited,root,[descendant],processes,custody,last);
  return {exit,drain,processes,custody};
}

it('records a late real exit for the original process after returning a bounded drain failure',async()=>{
  const f=fixture({state:'stopped',processes:[]});
  await vi.advanceTimersByTimeAsync(3000);
  await expect(f.drain).resolves.toBe(false);
  expect(f.custody.recordDrainFailure).toHaveBeenCalledExactlyOnceWith({reason:'worker-exit-timeout'});
  expect(f.custody.close).not.toHaveBeenCalled();

  f.exit({code:0,signal:null});
  await vi.advanceTimersByTimeAsync(0);
  expect(f.processes.state).toHaveBeenCalledExactlyOnceWith(descendant);
  expect(f.processes.ownedGroup).toHaveBeenCalledExactlyOnceWith(root);
  expect(f.custody.close).toHaveBeenCalledExactlyOnceWith({kind:'drained',root,descendants:[descendant]});
});

it('retains the missing drain after late exit if the original group cannot be verified',async()=>{
  const f=fixture(null);
  await vi.advanceTimersByTimeAsync(3000);
  await expect(f.drain).resolves.toBe(false);

  f.exit({code:0,signal:null});
  await vi.advanceTimersByTimeAsync(3100);
  expect(f.processes.ownedGroup).toHaveBeenCalledWith(root);
  expect(f.custody.close).not.toHaveBeenCalled();
  expect(f.custody.recordDrainFailure).toHaveBeenLastCalledWith({reason:'descendants-unverified'});
});

it('does not turn a late killed worker into a clean drain',async()=>{
  const f=fixture({state:'stopped',processes:[]});
  await vi.advanceTimersByTimeAsync(3000);
  await expect(f.drain).resolves.toBe(false);

  f.exit({code:null,signal:'SIGTERM'});
  await vi.advanceTimersByTimeAsync(0);
  expect(f.processes.ownedGroup).not.toHaveBeenCalled();
  expect(f.custody.close).not.toHaveBeenCalled();
  expect(f.custody.recordDrainFailure).toHaveBeenLastCalledWith({reason:'worker-exit-unverified',exitCode:null,signal:'SIGTERM'});
});

it('A059 includes the last child seen at EOF and rejects missing supervisor evidence',async()=>{
  const last={pid:29,startedAt:'darwin-proc-v1:1000:3'};
  const f=fixture({state:'stopped',processes:[]},()=>[descendant,last]);
  f.exit({code:0,signal:null});
  expect(await f.drain).toBe(true);
  expect(f.processes.state).toHaveBeenCalledWith(last);
  expect(f.custody.close).toHaveBeenCalledWith({kind:'drained',root,descendants:[descendant,last]});
  const absent=fixture({state:'stopped',processes:[]},()=>null);
  absent.exit({code:0,signal:null});
  expect(await absent.drain).toBe(false);
  expect(absent.custody.close).not.toHaveBeenCalled();
});
