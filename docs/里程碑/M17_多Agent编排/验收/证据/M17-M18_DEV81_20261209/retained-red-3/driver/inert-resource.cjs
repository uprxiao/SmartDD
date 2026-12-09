'use strict';
// The only command this wholly private, harmless process accepts is normal
// close. It has no provider, tools, filesystem effects or network operations.
if (process.argv.length !== 3 || !['plan','owned','unrelated'].includes(process.argv[2])) process.exit(3);
const tag=process.argv[2];
process.stdout.write(JSON.stringify({tag,pid:process.pid,ready:true})+'\n');
const timer=setInterval(()=>{},250);
let text='';
process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>{text+=chunk;if(text!=='close\n')return;clearInterval(timer);process.stdin.pause();process.stdout.write(JSON.stringify({tag,pid:process.pid,closed:true})+'\n');process.exitCode=0;});
process.stdin.on('end',()=>{clearInterval(timer);if(text!=='close\n')process.exitCode=4;});
