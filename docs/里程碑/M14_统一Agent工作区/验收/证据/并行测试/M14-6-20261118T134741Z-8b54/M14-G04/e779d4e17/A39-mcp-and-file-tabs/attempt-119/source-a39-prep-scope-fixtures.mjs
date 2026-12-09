import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';

export const nativeServer='a39_local_native';
export const nativeTool='mcp__'+nativeServer+'__a39_ping';
export const nativeMarker='A39_NATIVE_AGENT_STDIO_OK';
export const viewerMarker='A39 isolated native viewer resource';
export const viewerId='A39-confined-stdio';
const viewerResourceTemplate='willyou-a39://${session}/content';

export function seedPrivateClaudeStdio({userData,profileId,node,fixture,log}) {
  const dir=realpathSync(userData);
  assert(/^\/private\/tmp\/willyou-m14-stage6\.[A-Za-z0-9]{6}\/g04\/attempt-\d{3}\/(?:runtime-[A-Za-z0-9]+\/)?(?:data|userdata)$/.test(dir));
  assert.equal(realpathSync(dirname(log)),dirname(dir));
  assert.equal(realpathSync(fixture),fixture);
  assert(fixture.endsWith('/g04/a39-prep/native-agent-stdio.mjs'));
  assert.equal(realpathSync(node),node);
  assert.match(profileId,/^[a-f0-9-]{36}$/i);
  const profileRoot=join(dir,'agents','claude',createHash('sha256').update(profileId).digest('hex').slice(0,32));
  mkdirSync(profileRoot,{recursive:true,mode:0o700});
  assert.equal(realpathSync(profileRoot),profileRoot);
  const nativeConfig=join(profileRoot,'.claude.json');
  assert(!existsSync(nativeConfig),'Seed only a never-run private profile, never merge existing config');
  writeFileSync(nativeConfig,JSON.stringify({hasCompletedOnboarding:true,
    mcpServers:{[nativeServer]:{type:'stdio',command:node,args:[fixture,log]}}})+'\n',{flag:'wx',mode:0o600});
  return {profileRoot,nativeConfig,server:nativeServer,tool:nativeTool};
}

export function viewerConfiguration({node,provider,modules}) {
  assert.equal(node,realpathSync(node));
  assert.equal(provider,realpathSync(provider));
  assert.equal(modules,realpathSync(modules));
  assert(provider.endsWith('/src/main/core/files/mcp/fixtures/provider.mjs'));
  return {adapters:[{
    id:viewerId,name:'A39 isolated stdio viewer',enabled:true,suffixes:['.a39.txt'],
    sources:['project-directory','task-cwd'],
    provider:{kind:'stdio',command:node,
      args:[provider,'${file}','text',viewerResourceTemplate],
      runtimePaths:[modules,provider],resourceUri:viewerResourceTemplate,
      presentation:'resource',appTools:[],initialArguments:{}},
  }],preferred:{}};
}

export function viewerRefFromObservedOpen(row) {
  assert.equal(row?.method,'openViewer');
  assert.equal(row.delivered,true);
  assert.equal(row.output.adapterId,viewerId);
  assert.equal(row.output.presentation,'resource');
  assert.equal(row.output.subscribed,true);
  const {id,uri,generation}=row.output;
  assert.equal(row.args[0].ref.generation,generation);
  assert.equal(row.args[0].id,id);
  assert.equal(uri,viewerResourceTemplate.replace('${session}',id));
  assert.equal(row.output.resource.uri,uri);
  const resource=Buffer.from(row.output.resource.base64,'base64');
  assert.equal(resource.length,row.output.resource.bytes);
  assert.equal(resource.toString('utf8'),viewerMarker);
  return {id,uri,generation};
}

export async function readSameViewer(app,ref,expected=viewerMarker) {
  // True resource read used solely as a readback after the lifecycle action.
  const current=await app.invoke('files.readViewer',ref);
  assert.equal(current.uri,ref.uri);
  assert.equal(Buffer.from(current.base64,'base64').toString('utf8'),expected);
  return {id:ref.id,generation:ref.generation,rawBytes:current.bytes,uri:current.uri};
}

export async function oldViewerRejected(app,ref) {
  try{await app.invoke('files.readViewer',ref);}
  catch(error){
    const received=String(error);
    assert.match(received,/不属于当前窗口|代际已改变|扩展会话已关闭|UNTRUSTED|CANCELLED/);
    return received;
  }
  assert.fail('Closed viewer ref still usable in a live trusted renderer');
}
