import assert from 'node:assert/strict';
import { closeSync, constants, fsyncSync, lstatSync, openSync, readFileSync, realpathSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const appId='a32-local-drain';
const capability=appId+'.record.write';
const marker='A32_LOCAL_DRAIN_RECEIPT';
const input=createInterface({input:process.stdin});
let timer;
const reply=(id,result)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,result})+'\n');
const failed=(id,message)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,error:{code:-32032,message}})+'\n');
function directory(){
  const root=process.env.WILLYOU_PLUGIN_DATA;
  const expected=/^\/private\/tmp\/willyou-m14-stage6\.WRvdST\/g03\/(?:attempt-\d+\/runtime-[A-Za-z0-9]+\/data|prep-next\/a32-recheck\/business\/runtime-probe-[A-Za-z0-9]+\/data)\/plugin-data\/a32-local-drain$/;
  assert(expected.test(root??'')&&realpathSync(root)===root&&lstatSync(root).isDirectory());
  return root;
}
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
input.on('line',line=>{
  let frame;
  try{frame=JSON.parse(line);}catch{return;}
  if(frame.method==='initialize'){reply(frame.id,{protocol:'jsonrpc-stdio/1',plugin:appId,version:'0.1.0'});return;}
  try{
    const data=directory(),params=frame.params;
    assert(!timer&&frame.method==='execute'&&params.capability===capability&&params.input.marker===marker);
    assert(params.connection&&Object.keys(params.connection).length===0);
    const {operationId,runId,projectId,callerKind}=params.scope;
    assert(uuid(operationId)&&uuid(runId)&&typeof projectId==='string'&&projectId&&callerKind==='agent');
    const effect={operationId,runId,projectId,pid:process.pid,marker};
    const fd=openSync(join(data,'effect.json'),constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
    try{
      const bytes=Buffer.from(JSON.stringify(effect));
      assert.equal(writeSync(fd,bytes),bytes.length);
      fsyncSync(fd);
    }finally{closeSync(fd);}
    const limit=Date.now()+35000;
    timer=setInterval(()=>{
      let allowed=false;
      try{
        const file=join(data,'release.json');
        assert(lstatSync(file).isFile()&&realpathSync(file)===file);
        allowed=JSON.parse(readFileSync(file,'utf8')).operationId===operationId;
      }catch{/* the caller has not released this isolated operation yet */}
      if(!allowed&&Date.now()<limit)return;
      clearInterval(timer);timer=undefined;
      if(allowed)reply(frame.id,{recorded:true});
      else failed(frame.id,'Timed out waiting for exact synthetic release receipt');
    },50);
  }catch{failed(frame?.id,'The A32 fixture rejected this scope or repeated write');}
});
input.once('close',()=>{clearInterval(timer);process.exit(0);});
