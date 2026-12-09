import { nativeProbeDeltaRule, nativeProbeVerdictRule } from './native-probe-contract';

/** Private stdio MCP for the host's bounded, synthetic native capability
 * qualification. No filesystem, shell, project, general network or user
 * capability is offered to the native model. The only data endpoint is an
 * ephemeral authenticated loopback belonging to this exact probe. */
export const nativeProbeMcpSource=String.raw`
const http=require('node:http'),readline=require('node:readline');
const base=process.env.WY_NATIVE_PROBE_PORT,token=process.env.WY_NATIVE_PROBE_TOKEN;
if(!/^\d{1,5}$/.test(base||'')||!token)process.exit(2);
const fields=(properties,required)=>({type:'object',properties,required,additionalProperties:false});
const tools=[
 {name:'wy_work_context',description:'Read the current isolated synthetic inventory contract.',inputSchema:fields({},[])},
 {name:'wy_work_input',description:'Read the exact current synthetic source bytes by ref, as base64.',inputSchema:fields({ref:{type:'string'},offset:{type:'integer',minimum:0}},['ref'])},
 {name:'wy_work_submit_fixture',description:'Record the current synthetic arithmetic verdict in the private self-test only.',inputSchema:fields({contract_ref:{type:'string'},role_code:{type:'string'},delta:{type:'integer',description:${JSON.stringify(nativeProbeDeltaRule)}},verdict:{enum:['match','mismatch'],description:${JSON.stringify(nativeProbeVerdictRule)}}},['contract_ref','role_code','delta','verdict'])}
];
const reply=(id,result)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,result})+'\n');
const error=(id,code,message)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,error:{code,message}})+'\n');
function call(name,args){return new Promise((resolve,reject)=>{
 const body=JSON.stringify({name,args});
 const req=http.request({hostname:'127.0.0.1',port:Number(base),path:'/native-probe',method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json','content-length':Buffer.byteLength(body)}},res=>{
   let value='';res.on('data',chunk=>{value+=chunk;if(value.length>512*1024)res.destroy(Error('Response limit'));});res.on('error',reject);
   res.on('end',()=>resolve({content:[{type:'text',text:value}],isError:res.statusCode!==200}));
 });req.setTimeout(15000,()=>req.destroy(Error('Private synthetic host timeout')));req.on('error',reject);req.end(body);
});}
readline.createInterface({input:process.stdin,crlfDelay:Infinity}).on('line',line=>{void(async()=>{
 let m;try{m=JSON.parse(line);}catch{return;} if(!Object.hasOwn(m,'id'))return;
 if(m.method==='initialize')return reply(m.id,{protocolVersion:m.params?.protocolVersion||'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'willyou-native-qualification',version:'1'}});
 if(m.method==='ping')return reply(m.id,{});
 if(m.method==='tools/list')return reply(m.id,{tools});
 if(m.method==='tools/call'&&tools.some(t=>t.name===m.params?.name)){const args=m.params.arguments===undefined?{}:m.params.arguments;if(!args||typeof args!=='object'||Array.isArray(args))return error(m.id,-32602,'Tool arguments must be an object');return reply(m.id,await call(m.params.name,args));}
 return error(m.id,-32601,'Not a supported synthetic probe operation');
})().catch(()=>{try{const m=JSON.parse(line);if(Object.hasOwn(m,'id'))error(m.id,-32603,'Private synthetic host unavailable');}catch{}});});
`;
