import {expect,test} from 'vitest';
import {PIN,SHARED,fixtureConfigSchema,inside,relayOrigin,exactRelayRequest} from './dev115-qualification-fixture';
const root=SHARED+'/preflight',origin=relayOrigin(47021);
const synthetic={
  mode:'preflight',identity:'offline-synthetic-id',
  localToken:'offline-synthetic-only-not-any-account-token',
  model:PIN.model,effort:PIN.effort,helper:'/private/tmp/synthetic-helper',executable:'/private/tmp/synthetic-claude',
  hostContract:PIN.hostContract,sourceManifestSha256:PIN.sourceManifestSha256,capabilityBundlesPath:PIN.capabilityBundlesPath,
};
test('fixture pins immutable current host, source, model, effort and bundle',()=>{
  expect(fixtureConfigSchema.safeParse(synthetic).success).toBe(true);
  for(const [key,value] of Object.entries({hostContract:'0'.repeat(64),sourceManifestSha256:'1'.repeat(64),model:'wrong',effort:'medium',capabilityBundlesPath:'/private/tmp/other'}))
    expect(fixtureConfigSchema.safeParse({...synthetic,[key]:value}).success).toBe(false);
});
test('parent relay token alone is synthetic and controller metadata stays unconsumed',()=>{
  expect(fixtureConfigSchema.safeParse({...synthetic,localToken:'short'}).success).toBe(false);
  expect(fixtureConfigSchema.safeParse({...synthetic,localToken:'x'.repeat(32)+'\n'}).success).toBe(false);
  const parsed=fixtureConfigSchema.parse({...synthetic,approvedContract:'/private/tmp/controller-only'});
  expect('approvedContract' in parsed).toBe(false);
});
test('fixture timeout accepts bounded independent run only',()=>{
  expect(fixtureConfigSchema.safeParse({...synthetic,qualificationTimeoutMs:30000}).success).toBe(true);
  expect(fixtureConfigSchema.safeParse({...synthetic,qualificationTimeoutMs:3300001}).success).toBe(false);
});
test('exact loopback destination for actual production ProviderService connect',()=>{
  expect(exactRelayRequest(origin+'/v1/messages',origin)).toBe(true);
  expect(exactRelayRequest(new URL(origin+'/v1/messages'),origin)).toBe(true);
  for(const path of ['/v1/models','/','/v1/messages?extra=1','/v1/messages#x','/v1/messages/'])expect(exactRelayRequest(origin+path,origin)).toBe(false);
  for(const url of ['https://127.0.0.1:47021/v1/messages','http://localhost:47021/v1/messages','http://127.0.0.1:47022/v1/messages','http://private.invalid/v1/messages'])
    expect(exactRelayRequest(url,origin)).toBe(false);
});
test('only bounded local port can form fixture relay origin',()=>{
  expect(origin).toBe('http://127.0.0.1:47021');
  for(const p of [0,80,65536,47021.5])expect(()=>relayOrigin(p)).toThrow();
});
test('private-root lexical sanity, not physical or ACL qualification',()=>{
  expect(inside(root,root+'/userData/bot-native-probes/probe-Ab0123/work')).toBe(true);
  for(const p of [root,root+'-previous/work',root+'/../live/work','/private/tmp/other'])expect(inside(root,p)).toBe(false);
});
