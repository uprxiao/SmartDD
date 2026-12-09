import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
async function downWrite(res,raw){
 if(res.destroyed||!res.writable)throw Error('downstream-closed-before-original-settlement');
 if(!res.write(raw))await once(res,'drain');
}
function nextFrame(buf){
 const lf=buf.indexOf('\n\n'),cr=buf.indexOf('\r\n\r\n');const pos=lf<0?cr:cr<0?lf:Math.min(lf,cr);
 if(pos<0)return null;const end=pos+(pos===cr?4:2);return [buf.subarray(0,end),buf.subarray(end)];
}
function parseFrame(raw){
 const s=raw.toString('utf8'),data=s.split(/\r?\n/).filter(x=>x.startsWith('data:')).map(x=>x.slice(5).trimStart()).join('\n');
 if(!data||data==='[DONE]')return null;
 const e=JSON.parse(data);assert(e&&typeof e==='object'&&!Array.isArray(e));return e;
}
export async function streamChecked({up,res,row,stage,policy,key,save,headersFrom}){
 const hash=createHash('sha256');let buf=Buffer.alloc(0),pending=null,messageStop=false,total=0,blocks=0;
 res.writeHead(up.statusCode,headersFrom(up));
 for await(const chunk of up){
  if(!Buffer.isBuffer(chunk))throw Error('bad-upstream-chunk');
  hash.update(chunk);total+=chunk.length;if(total>50*1024*1024)throw Error('response-size-bound');
  buf=Buffer.concat([buf,chunk]);if(buf.length>6*1024*1024)throw Error('response-frame-bound');
  for(let fr;(fr=nextFrame(buf));){
   const [raw,rest]=fr;buf=rest;if(raw.includes(Buffer.from(key)))throw Error('forbidden-credential-in-response');
   const ev=parseFrame(raw);if(ev?.type==='error')throw Error('upstream-sse-error');
   if(ev?.type==='message_stop')messageStop=true;
   // Hold a whole tool-use block until exact names and actual input bytes
   // pass the current bounded scope. Never let unknown effects escape this test relay.
   if(ev?.type==='content_block_start'&&ev.content_block?.type==='tool_use'){
    if(pending||!policy.permitsNew(stage,ev.content_block?.name))throw Error('upstream-tool-outside-current-phase');
    pending={id:ev.content_block.id,name:ev.content_block.name,index:ev.index,base:ev.content_block.input??{},deltas:'',frames:[raw],bytes:raw.length};
    continue;
   }
   if(pending){
    pending.frames.push(raw);pending.bytes+=raw.length;if(pending.bytes>3*1024*1024)throw Error('original-tool-block-bound');
    if(ev?.type==='content_block_delta'&&ev.index===pending.index&&ev.delta?.type==='input_json_delta'){
     if(typeof ev.delta.partial_json!=='string')throw Error('tool-input-delta-shape');pending.deltas+=ev.delta.partial_json;
    }
    if(ev?.type==='content_block_stop'&&ev.index===pending.index){
     const input=pending.deltas?JSON.parse(pending.deltas):pending.base;
     const exact=policy.recordObservedTool(stage,{id:pending.id,name:pending.name,input});
     if(!exact.ok)throw Error('upstream-tool-'+exact.code);
     row.observedToolUses??=[];row.observedToolUses.push(exact.record);blocks++;save();
     const frames=pending.frames;pending=null;for(const b of frames)await downWrite(res,b);
    }
    continue;
   }
   await downWrite(res,raw);
  }
 }
 if(buf.length&&buf.toString('utf8').trim())throw Error('truncated-sse-event');
 if(pending||!up.complete||!messageStop)throw Error('original-stream-incomplete');
 if(buf.length)await downWrite(res,buf);
 row.response={bytes:total,sha256:hash.digest('hex'),sse:true,complete:true,messageStop:true,verifiedToolBlocks:blocks};
 res.end();
}
export async function plainChecked({up,res,row,path,key,headersFrom}){
 const chunks=[],hash=createHash('sha256');let n=0;
 for await(const x of up){n+=x.length;if(n>8*1024*1024)throw Error('plain-response-bound');hash.update(x);chunks.push(x);}
 const b=Buffer.concat(chunks);if(!up.complete||b.includes(Buffer.from(key)))throw Error('unsafe-plain-response');
 row.response={bytes:n,sha256:hash.digest('hex'),sse:false,complete:true,messageStop:null};
 if(up.statusCode===200&&path!=='/v1/messages/count_tokens')throw Error('unexpected-nonstream-message');
 res.writeHead(up.statusCode,headersFrom(up));res.end(b);
}
