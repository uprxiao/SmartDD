const https=require('node:https'),fs=require('node:fs'),crypto=require('node:crypto');
const key=process.env.RJMODEL_API_KEY;if(!key)throw Error('test credential unavailable');
const out=process.argv[2],target=new URL('https://rjmodel.rjupc.com/v1beta/models/gemini-4-neon:streamGenerateContent?alt=sse');
const body=Buffer.from(JSON.stringify({systemInstruction:{parts:[{text:'Synthetic inventory reviewer; no tools. Answer only a single word MATCH or MISMATCH.'}]},contents:[{role:'user',parts:[{text:'Independent synthetic transport diagnosis item N62: expected count 6, observed count 7.'}]}],generationConfig:{temperature:0,maxOutputTokens:1024,thinkingConfig:{thinkingLevel:'MEDIUM'}}}));
const receipt={origin:target.origin,model:'gemini-4-neon',requestedEffort:'MEDIUM',requestCount:1,requestSHA256:crypto.createHash('sha256').update(body).digest('hex'),started:new Date().toISOString(),events:[]};
let wrote=false;
function publish(){if(wrote)return;wrote=true;receipt.ended=new Date().toISOString();fs.writeFileSync(out,JSON.stringify(receipt,null,2)+'\n',{mode:0o600});console.log(JSON.stringify({status:receipt.status??null,contentType:receipt.contentType??null,responseBytes:receipt.responseBytes??null,errorCode:receipt.errorCode??null,eventCount:receipt.events.length}));agent.destroy();}
const agent=new https.Agent({keepAlive:false,proxyEnv:{HTTP_PROXY:process.env.HTTP_PROXY||process.env.http_proxy,HTTPS_PROXY:process.env.HTTPS_PROXY||process.env.https_proxy,NO_PROXY:process.env.NO_PROXY||process.env.no_proxy}});
const request=https.request(target,{method:'POST',agent,headers:{'x-goog-api-key':key,'Content-Type':'application/json','Accept':'text/event-stream','Accept-Encoding':'identity','Content-Length':String(body.length)}},r=>{
 receipt.status=r.statusCode;receipt.contentType=r.headers['content-type']??null;receipt.encoding=r.headers['content-encoding']??null;
 const chunks=[];let size=0;r.on('data',b=>{size+=b.length;if(size>1024*1024){r.destroy();return;}chunks.push(b);});
 r.on('end',()=>{const raw=Buffer.concat(chunks);receipt.responseBytes=raw.length;receipt.responseSHA256=crypto.createHash('sha256').update(raw).digest('hex');const lines=raw.toString('utf8').split(/\r?\n/);
  for(let line of lines){if(line.startsWith('data:'))line=line.slice(5).trim();let x;try{x=JSON.parse(line)}catch{continue}if(!x||typeof x!=='object')continue;
   const row={keys:Object.keys(x),modelVersion:x.modelVersion??null,usage:x.usageMetadata??null,errorType:x.error?.type??null,errorStatus:x.error?.status??null,candidates:[]};
   if(Array.isArray(x.candidates))for(const c of x.candidates)row.candidates.push({finishReason:c.finishReason??null,visibleText:(c.content?.parts??[]).filter(p=>!p.thought).map(p=>String(p.text??'')).join('').slice(0,80),partKeys:(c.content?.parts??[]).map(p=>Object.keys(p))});
   receipt.events.push(row);
  }
  publish();
 });r.on('error',e=>{receipt.errorCode=e.code??e.name;publish()});
});request.setTimeout(90000,()=>request.destroy(Object.assign(Error('safe bounded timeout'),{code:'TIMEOUT'})));request.on('error',e=>{receipt.errorCode=e.code??e.name;publish()});request.end(body);
