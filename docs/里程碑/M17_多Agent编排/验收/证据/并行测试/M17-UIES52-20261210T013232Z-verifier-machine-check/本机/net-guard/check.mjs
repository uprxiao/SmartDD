import {createServer,createConnection} from 'node:net';
import {join} from 'node:path';
const controller=new AbortController();
const tests=[
 ["listen",()=>new Promise(resolve=>{const listener=createServer().once("error",error=>resolve(error.code));
   listener.listen({host:"127.0.0.1",port:0,exclusive:true},()=>listener.close(()=>resolve("connected")));})],
 ["tcp",()=>new Promise(resolve=>{const socket=createConnection({host:"127.0.0.1",port:0,signal:controller.signal});
   socket.once("error",error=>resolve(error.code)).once("connect",()=>{socket.destroy();resolve("connected");});})],
 ["unix",()=>new Promise(resolve=>{const socket=createConnection({path:join(process.argv[2],"not-listening.sock"),signal:controller.signal});
   socket.once("error",error=>resolve(error.code)).once("connect",()=>{socket.destroy();resolve("connected");});})]
];
for(const [kind,test] of tests) console.log(JSON.stringify([kind,await test()]));
