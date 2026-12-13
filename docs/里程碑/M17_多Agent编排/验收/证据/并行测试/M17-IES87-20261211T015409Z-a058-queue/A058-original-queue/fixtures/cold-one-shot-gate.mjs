import {EventEmitter} from 'node:events';
import {createA005Responder} from './business-responder.mjs';

const finalStates=new Set(['peer-closed','released','disposed']);

/** One hold, on the response produced after the host has read our exact
 * ordinary-group question. No response headers or bytes are sent while held. */
export function createRestartFixture({note=()=>{},respond=createA005Responder(),shouldHold=outcome=>outcome.kind==='a005-ordinary-reply'}={}){
  const events=new EventEmitter();
  let state='idle',seen=0,releaseResult,heldResponse;
  const history=[];
  const snapshot=()=>({state,heldRequests:seen,history:history.map(entry=>({...entry}))});
  const transition=next=>{
    state=next;
    const entry={kind:'a058-gate-'+next,heldRequests:seen,at:new Date().toISOString()};
    history.push(entry);
    note({...entry});
    events.emit('change');
  };
  const waitFor=(done,timeout)=>{
    if(done())return Promise.resolve(snapshot());
    if(!Number.isSafeInteger(timeout)||timeout<1||timeout>300000)throw Error('Invalid bounded A058 gate timeout');
    return new Promise((resolve,reject)=>{
      const invalidate=()=>{clearTimeout(timer);events.off('change',change);};
      const change=()=>{if(done()){invalidate();resolve(snapshot());}};
      const timer=setTimeout(()=>{invalidate();reject(Error('Timed out waiting for original A058 gate in '+state));},timeout);
      events.on('change',change);
    });
  };
  const arm=()=>{
    if(state!=='idle')throw Error('A058 hold is single-use');
    transition('armed');
  };
  async function document(body,{response}={}){
    const outcome=respond(body);
    if(!shouldHold(outcome,body)||state==='idle'||state==='released')return outcome;
    if(state!=='armed')throw Error('A058 fixture refuses a second ordinary reply after arming');
    if(!response||typeof response.once!=='function'||typeof response.off!=='function'||typeof response.destroy!=='function'||
       response.headersSent||response.destroyed)throw Error('A058 hold requires original response before headers');
    heldResponse=response;
    seen++;
    return new Promise(resolve=>{
      const finish=(next,value)=>{
        if(state!=='held')return false;
        response.off('close',closed);
        releaseResult=undefined;
        heldResponse=undefined;
        transition(next);
        resolve(value);
        return true;
      };
      const closed=()=>finish('peer-closed',null);
      releaseResult=(dispose=false)=>finish(dispose?'disposed':'released',dispose?null:outcome);
      response.once('close',closed);
      transition('held');
      if(response.destroyed)closed();
    });
  }
  const release=()=>state==='held'&&!!releaseResult?.();
  const dispose=()=>{
    if(state==='held'){
      const response=heldResponse;
      releaseResult?.(true);
      response.destroy();
    }else if(state==='armed'||state==='idle')transition('disposed');
  };
  return {arm,document,release,dispose,snapshot,
    waitUntilHeld:(timeout=15000)=>waitFor(()=>seen===1,timeout),
    waitUntilSettled:(timeout=16000)=>waitFor(()=>finalStates.has(state),timeout),
  };
}
