import {realpathSync} from 'node:fs';
import {acquireBusinessHostOwnership} from '/private/tmp/willyou-bot-development.g3HVpS/DEV64-source/src/main/db/database-access-gate';
const data=process.argv[2];
if(!data.startsWith('/private/tmp/willyou-dev64-owner-')||!data.endsWith('/data')||realpathSync(data)!==data)throw Error('private root identity');
void (async()=>{const lease=await acquireBusinessHostOwnership(data,{timeoutMs:180});try{lease.assertHeld();process.stdout.write(JSON.stringify({state:'acquired',root:lease.root,binding:lease.binding,pid:process.pid})+'\n');}finally{lease.release();}})().catch(error=>{process.stdout.write(JSON.stringify({state:'blocked',message:String(error?.message),pid:process.pid})+'\n');process.exitCode=3;});
