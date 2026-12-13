/** This tiny launcher requests a one-use ticket for its own process. Keep the
 * installed application runtime and its legacy bootstrap protocol immutable. */
export const codexHostBridgeLauncherSource=String.raw`'use strict';
const {randomUUID}=require('node:crypto');
const fs=require('node:fs');
const net=require('node:net');
const path=require('node:path');
const uuid=/^[0-9a-f-]{36}$/;

function descriptor(file){
  const directory=path.dirname(file),dir=fs.lstatSync(directory),uid=process.getuid();
  if(!dir.isDirectory()||dir.isSymbolicLink()||dir.uid!==uid||(dir.mode&511)!==448||
    path.dirname(fs.realpathSync(directory))!==fs.realpathSync('/tmp')||
    !new RegExp('^wy-'+uid+'-[A-Za-z0-9]+$').test(path.basename(directory)))throw Error();
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
  try{
    const stat=fs.fstatSync(fd);
    if(!stat.isFile()||stat.uid!==uid||stat.nlink!==1||(stat.mode&511)!==384||stat.size>4096)throw Error();
    const data=JSON.parse(fs.readFileSync(fd,'utf8'));
    if(data.schema!==1||!uuid.test(data.runId)||!uuid.test(data.launchId)||!uuid.test(data.hostGeneration)||
      !/^[a-f0-9]{64}$/.test(data.secret)||path.basename(file)!==data.launchId+'.codex.json'||
      data.endpoint!==path.join(directory,'broker.sock')||!path.isAbsolute(data.entry))throw Error();
    return data;
  }finally{fs.closeSync(fd);}
}

async function main(){
  if(process.argv.length!==3)throw Error();
  const file=process.argv[2],data=descriptor(file),id=randomUUID();
  const ticket=await new Promise((resolve,reject)=>{
    const socket=net.connect(data.endpoint);
    let pending='';
    const fail=()=>{socket.destroy();reject(Error());};
    socket.setTimeout(7000,fail);
    socket.once('error',fail);
    socket.once('end',fail);
    socket.once('connect',()=>socket.write(JSON.stringify({schema:1,id,method:'bridge/bootstrap',
      runId:data.runId,launchId:data.launchId,hostGeneration:data.hostGeneration,secret:data.secret})+'\n'));
    socket.on('data',chunk=>{
      pending+=chunk;
      if(pending.length>4096)return fail();
      const end=pending.indexOf('\n');
      if(end<0)return;
      try{
        const reply=JSON.parse(pending.slice(0,end)),bootstrap=reply.value?.bootstrapPath;
        if(reply.id!==id||reply.schema!==1||reply.status!=='ok'||typeof bootstrap!=='string'||
          path.dirname(bootstrap)!==path.dirname(file)||!uuid.test(path.basename(bootstrap,'.json'))||
          path.extname(bootstrap)!=='.json')return fail();
        socket.destroy();
        resolve(bootstrap);
      }catch{fail();}
    });
  });
  process.argv=[process.execPath,data.entry,'--bootstrap',ticket];
  require(data.entry);
}
void main().catch(()=>{process.stderr.write('WillYou Codex bridge unavailable\n');process.exitCode=1;});
`;
