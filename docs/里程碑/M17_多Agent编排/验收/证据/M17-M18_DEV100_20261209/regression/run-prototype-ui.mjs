import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {randomInt} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
const require=createRequire(resolve(process.cwd(),'package.json'));
const {createServer}=await import(pathToFileURL(resolve(dirname(require.resolve('vite/package.json')),'dist/node/index.js')).href);
let server;
try{
 const port=randomInt(49152,61000);
 server=await createServer({server:{host:'127.0.0.1',port,strictPort:true},logLevel:'warn'});
 await server.listen();
 const a=server.httpServer.address();if(!a||typeof a==='string'||a.address!=='127.0.0.1'||a.port!==port)throw Error('not exact local test listener');
 const base='http://127.0.0.1:'+port;console.log('isolated prototype',base);
 const child=spawn(process.execPath,['tests/team-b12-ui.mjs'],{env:{...process.env,B12_PREVIEW_URL:base},stdio:'inherit'});
 const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(c,s)=>resolve(c??1));});
 process.exitCode=code;
} finally{await server?.close();}
