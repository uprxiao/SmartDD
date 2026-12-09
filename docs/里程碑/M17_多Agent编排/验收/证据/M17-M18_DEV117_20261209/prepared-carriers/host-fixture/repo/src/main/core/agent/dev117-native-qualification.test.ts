import {test,expect} from 'vitest';
import {runQualificationFixture} from './dev117-qualification-fixture';

test('DEV117 independent original NativeProfileQualificationService receipt',async()=>{
  const r=await runQualificationFixture();
  expect(r.profileStartCount).toBe(1);
  expect(r.failureStage).toBeNull();
  if(r.mode==='preflight')expect(r.nativeQualificationVerified).toBe(false);
  // Observing a retained failed/unknown live receipt is NOT a qualification pass.
  // The controller must assess nativeQualificationVerified and the relay/persistence.
},3700000);
