import { expect } from 'vitest';
import type { BotArtifactRef } from '@shared/bot-execution';

type Request = Readonly<{attemptId:string;clientRequestId:string}>;
type IntegrationReceipt = Readonly<{
  id:string;requestKey:string;attemptId:string;workRunId:string;workspaceId:string;
  precedingArtifact:BotArtifactRef;beforeSha:string;afterSha:string;
}>;
type Registered = Readonly<{head:string;index:string;staged:string;unstaged:string;untracked:string}>;
type Producer = Readonly<{head:string;branch:string;index:string;status:string}>;
type State = Readonly<{registered:Registered;producer:Producer;physicalEffects:number}>;

export interface I170IntegrationHost {
  execute(request:Request):Promise<unknown>;
  // Normalize the stored, independently read host receipt. Never return the RPC result here.
  readReceipt(request:Request):IntegrationReceipt|null;
  // Observe actual integration effect attempts using the host test runner, not row counts or commands inferred from output.
  readPhysicalEffects():number;
}

type Checkpoint = Readonly<{
  request:Request;workRunId:string;workspaceId:string;precedingArtifact:BotArtifactRef;
  beforeSha:string;afterSha:string; readRegistered():Registered;readProducer():Producer;
  snapshotDigest():string;
}>;

function observe(checkpoint:Checkpoint,host:I170IntegrationHost):State{
  return {registered:checkpoint.readRegistered(),producer:checkpoint.readProducer(),physicalEffects:host.readPhysicalEffects()};
}

export async function expectI170IntegrationRefused(options:{
  host:I170IntegrationHost;checkpoint:Checkpoint;reason:RegExp;
  // Set up and return the independently verified fault condition in the isolated fixture.
  assertPrecondition():void;
}){
  const {host,checkpoint}=options;
  options.assertPrecondition();
  const before=observe(checkpoint,host);
  const beforeSnapshot=checkpoint.snapshotDigest();
  expect(host.readReceipt(checkpoint.request)).toBeNull();
  await expect(host.execute(checkpoint.request)).rejects.toThrow(options.reason);
  expect(host.readReceipt(checkpoint.request)).toBeNull();
  expect(observe(checkpoint,host)).toEqual(before);
  expect(checkpoint.snapshotDigest()).toBe(beforeSnapshot);
}

export async function runI170Integration(options:{
  checkpoint:Checkpoint;fixtureFastForward():void;host:I170IntegrationHost|null;
}){
  const {checkpoint,host}=options;
  const beforeRegistered=checkpoint.readRegistered();
  expect(checkpoint.readProducer()).toMatchObject({head:checkpoint.beforeSha,status:''});
  if(!host){
    if(process.env.WILLYOU_I170_REQUIRE_HOST==='1')throw Error('I170 requires the production integration host adapter');
    options.fixtureFastForward();
    expect(checkpoint.readRegistered()).toEqual(beforeRegistered);
    expect(checkpoint.readProducer()).toMatchObject({head:checkpoint.afterSha,status:''});
    return {source:'isolated fixture Git fast-forward' as const,receipt:null};
  }
  const before=observe(checkpoint,host);
  expect(host.readReceipt(checkpoint.request)).toBeNull();
  await host.execute(checkpoint.request);
  const receipt=host.readReceipt(checkpoint.request);
  expect(receipt).toMatchObject({
    requestKey:checkpoint.request.clientRequestId,attemptId:checkpoint.request.attemptId,
    workRunId:checkpoint.workRunId,workspaceId:checkpoint.workspaceId,
    precedingArtifact:checkpoint.precedingArtifact,beforeSha:checkpoint.beforeSha,afterSha:checkpoint.afterSha,
  });
  if(!receipt?.id)throw Error('Integration host omitted an independently retained operation receipt');
  const after=observe(checkpoint,host);
  expect(after.registered).toEqual(before.registered);
  expect(after.producer).toMatchObject({head:checkpoint.afterSha,branch:before.producer.branch,status:''});
  expect(after.physicalEffects).toBe(before.physicalEffects+1);
  const afterSnapshot=checkpoint.snapshotDigest();
  await host.execute(checkpoint.request);
  expect(host.readReceipt(checkpoint.request)).toEqual(receipt);
  expect(observe(checkpoint,host)).toEqual(after);
  expect(checkpoint.snapshotDigest()).toBe(afterSnapshot);
  return {source:'actual integration host' as const,receipt};
}
