import {startGeminiResponseRelay} from "/Users/liubu/hx/4.uprxiao/SmartDD/src/main/core/agent/drivers/gemini-response-relay.ts";
import {createInterface} from "node:readline";
async function main() {
 const r=await startGeminiResponseRelay(process.env.D19_GEMINI_ENDPOINT!,process.env);
 console.log(JSON.stringify({ready:true,endpoint:r.endpoint}));
 const rl=createInterface({input:process.stdin});
 for await(const line of rl) {
   if(line==='diag') console.log(JSON.stringify({diagnostics:r.diagnostics()}));
   if(line==='close') { r.close(); break; }
 }
 r.close(); rl.close();
}
main().catch(e=>{console.error("relay_start_failed",e?.name);process.exitCode=1;});
