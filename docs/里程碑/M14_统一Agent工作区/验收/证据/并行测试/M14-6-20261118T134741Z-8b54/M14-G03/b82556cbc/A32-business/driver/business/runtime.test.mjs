import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { capability, marker, manifest } from './build.mjs';

test('local plugin runtime emits one durable effect and only resolves the matching operation receipt',async t=>{
  const here=dirname(fileURLToPath(import.meta.url));
  const root=realpathSync(mkdtempSync(join(here,'runtime-probe-')));
  const data=join(root,'data','plugin-data',manifest.id);
  mkdirSync(data,{recursive:true,mode:0o700});
  const child=spawn(process.execPath,[join(here,'runtime.mjs')],{stdio:['pipe','pipe','pipe'],env:{WILLYOU_PLUGIN_DATA:data}});
  const closed=once(child,'exit');
  t.after(async()=>{child.stdin.end();await closed;rmSync(root,{recursive:true,force:true});});
  const lines=[];
  const reply=createInterface({input:child.stdout});
  reply.on('line',line=>lines.push(JSON.parse(line)));
  const send=(method,id,params)=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
  send('initialize',1,{});
  const operationId=randomUUID(),runId=randomUUID();
  send('execute',2,{capability,input:{marker},connection:{},scope:{operationId,runId,projectId:'fixture',callerKind:'agent'}});
  const wait=async fn=>{
    const end=Date.now()+2500;
    while(Date.now()<end){if(fn())return;await new Promise(resolve=>setTimeout(resolve,25));}
    throw Error('Timed out testing isolated fixture process');
  };
  const effect=join(data,'effect.json');
  await wait(()=>existsSync(effect)&&lines.some(x=>x.id===1));
  assert.deepEqual(JSON.parse(readFileSync(effect,'utf8')),{operationId,runId,projectId:'fixture',pid:child.pid,marker});
  assert(!lines.some(x=>x.id===2));
  const release=join(data,'release.json');
  writeFileSync(release,JSON.stringify({operationId:randomUUID()}));
  await new Promise(resolve=>setTimeout(resolve,75));
  assert(!lines.some(x=>x.id===2));
  writeFileSync(release,JSON.stringify({operationId}));
  await wait(()=>lines.some(x=>x.id===2));
  assert.deepEqual(lines.find(x=>x.id===2).result,{recorded:true});
  send('execute',3,{capability,input:{marker},connection:{},scope:{operationId,runId,projectId:'fixture',callerKind:'agent'}});
  await wait(()=>lines.some(x=>x.id===3));
  assert(lines.find(x=>x.id===3).error);
  assert.equal(JSON.parse(readFileSync(effect,'utf8')).operationId,operationId);
});
