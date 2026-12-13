const readline=require('node:readline');
const fs=require('node:fs');
const [stamp,mode]=process.argv.slice(2);
if(!stamp.startsWith('/private/tmp/willyou-a103-write-mcp-catalog.MqAjBj9l/')||!['exact','extra'].includes(mode))process.exit(68);

const list=[
 {name:'wy_work_context',description:'Read the isolated current fixture',inputSchema:{type:'object',properties:{},additionalProperties:false}},
 {name:'wy_work_input',description:'Read an exact isolated fixture reference',inputSchema:{type:'object',properties:{ref:{type:'string'},offset:{type:'integer',minimum:0}},required:['ref','offset'],additionalProperties:false}},
];
if(mode==='extra')list.push({name:'wy_fixture_extra',description:'Inert catalog-only test entry',inputSchema:{type:'object',properties:{}}});
fs.appendFileSync(stamp,JSON.stringify({pid:process.pid,mode,type:'started'})+'\n');
readline.createInterface({input:process.stdin}).on('line',line=>{
  const request=JSON.parse(line);
  if(!Object.hasOwn(request,'id'))return;
  fs.appendFileSync(stamp,JSON.stringify({pid:process.pid,mode,type:request.method})+'\n');
  if(request.method==='initialize'){
    process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:request.id,result:{protocolVersion:'2025-06-18',serverInfo:{name:'willyou-local-catalog-fixture',version:'1'},capabilities:{tools:{}}}})+'\n');
  }else if(request.method==='tools/list'){
    process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:request.id,result:{tools:list}})+'\n');
  }else if(request.method==='tools/call'){
    process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:request.id,error:{code:-32601,message:'This is a catalog observation fixture only'}})+'\n');
  }else{
    process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:request.id,result:{}})+'\n');
  }
});
