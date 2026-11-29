import {lstatSync,realpathSync} from 'node:fs';
import {join,sep} from 'node:path';
import Database from 'better-sqlite3';

// Optional native evidence format (agy's local conversation journal). Do not
// search arbitrary strings in tool output: a receipt must match the exact
// session, task message and original ACP tool ID in its structured fields.
function varint(bytes:Buffer,offset:number):[number,number]|undefined{
  let value=0,scale=1;
  for(let i=0;i<7&&offset<bytes.length;i++,scale*=128){const next=bytes[offset++];value+=(next&127)*scale;if(!Number.isSafeInteger(value))return;if(!(next&128))return[value,offset];}
}
function field(bytes:Buffer|undefined,name:number):Buffer|undefined{
  if(!bytes)return;let at=0,result:Buffer|undefined;
  while(at<bytes.length){const key=varint(bytes,at);if(!key)return;at=key[1];const number=Math.floor(key[0]/8),wire=key[0]%8;if(!number)return;
    if(wire===0){const v=varint(bytes,at);if(!v)return;at=v[1];continue;}
    if(wire===1||wire===5){at+=wire===1?8:4;if(at>bytes.length)return;continue;}
    if(wire!==2)return;const size=varint(bytes,at);if(!size)return;at=size[1];const end=at+size[0];if(end>bytes.length)return;
    if(number===name){if(result)return;result=bytes.subarray(at,end);}at=end;
  }return result;
}
const nested=(bytes:Buffer|undefined,...path:number[])=>path.reduce<Buffer|undefined>((value,key)=>field(value,key),bytes);
export type NativeCommandReceipt={toolCallId:string;exitCode:number;output:string;stepIndex:number;completedAt:number};
export function parseNativeCommandReceipt(bytes:Buffer,session:string,stepIndex:number):NativeCommandReceipt|undefined{
  const id=nested(bytes,114,4,12,1,3,1)?.toString('utf8');
  const owner=nested(bytes,114,4,2)?.toString('utf8'),task=nested(bytes,114,4,3)?.toString('utf8');
  const output=nested(bytes,114,1)?.toString('utf8');
  if(!id||!/^call_[a-zA-Z0-9_-]{1,128}$/.test(id)||owner!==session||!task||!task.startsWith(session+'/task-')||!/^\d+$/.test(task.slice((session+'/task-').length))||!output)return;
  const prefix=/^\[Message\] timestamp=(\S+) sender=(\S+) priority=MESSAGE_PRIORITY_HIGH content=Task id "([^"\r\n]+)" finished with result:\r?\n/.exec(output);
  if(!prefix||prefix[2]!==task||prefix[3]!==task)return;
  const body=output.slice(prefix[0].length);
  const receipt=/^(?:The tool's output was truncated due to being too long\. You can find the full output in a file at file:\/\/[^\r\n]+\.\r?\n\r?\nHere is a preview with the middle of the output truncated:\r?\n)?Command exited with code (\d{1,3})\.\r?\n/.exec(body);
  const completedAt=Date.parse(prefix[1]);if(!receipt||!Number.isFinite(completedAt))return;return{toolCallId:id,exitCode:Number(receipt[1]),output:body.slice(receipt[0].length,receipt[0].length+64_000),stepIndex,completedAt};
}
export function readAntigravityJournal<T>(geminiDirectory:string|undefined,session:string|undefined,read:(db:Database.Database)=>T):T|undefined{
  if(!geminiDirectory||!session||!/^[a-zA-Z0-9_-]{1,256}$/.test(session))return;
  const file=join(geminiDirectory,'antigravity-acp','conversations',`${session}.db`);
  try{const root=realpathSync(geminiDirectory),actual=realpathSync(file);if(!actual.startsWith(root+sep)||!lstatSync(file).isFile())return;
    const db=new Database(actual,{readonly:true,fileMustExist:true,timeout:50});try{return read(db);}finally{db.close();}
  }catch{/* Unknown or unavailable native journal is not evidence of completion. */}
}
export function readNativeCommandReceipts(geminiDirectory:string|undefined,session:string|undefined,after:number,ids:ReadonlySet<string>){
  if(!ids.size||!session)return[];
  return readAntigravityJournal(geminiDirectory,session,db=>{
    const rows=db.prepare('SELECT idx,step_payload AS bytes FROM steps WHERE idx>? AND step_type=101 AND status=3 AND step_format=0 AND length(step_payload)<=2000000 ORDER BY idx DESC LIMIT 256').all(after) as {idx:number;bytes:Buffer}[];
    const found=new Map<string,NativeCommandReceipt>();for(const row of rows){const receipt=parseNativeCommandReceipt(row.bytes,session,row.idx);if(receipt&&ids.has(receipt.toolCallId)&&!found.has(receipt.toolCallId))found.set(receipt.toolCallId,receipt);}return [...found.values()];
  })??[];
}
