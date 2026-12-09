import {acquireBusinessHostOwnership,acquireDatabaseAccess} from '../database-access-gate';
const mode=process.argv[3];
if(mode!=='shared'&&mode!=='maintenance'&&mode!=='business-owner')throw new Error('fixture mode');
void (mode==='business-owner'?acquireBusinessHostOwnership(process.argv[2]):acquireDatabaseAccess(process.argv[2],mode)).then(lease=>{
 lease.assertHeld();process.stdout.write(JSON.stringify({pid:process.pid,mode})+'\n');
 const timer=setInterval(()=>lease.assertHeld(),1000);
 if(mode==='business-owner')process.stdin.once('data',chunk=>{
  if(chunk.toString()!=='release\n')process.exit(2);
  clearInterval(timer);lease.release();process.stdin.pause();process.exit(0);
 });
}).catch(()=>process.exit(2));
