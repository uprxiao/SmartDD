// Reused real ordinary Electron layout-only geometry discipline from the already executed A083 driver. No business/state operations.
import assert from 'node:assert/strict';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function expression(fn,...args){const s='('+fn.toString()+')('+args.map(x=>JSON.stringify(x)).join(',')+')';new Function('return '+s);return s;}
// This is DOM reading only. No DOM mutation, programmatic click, focus/scroll assignment, window change or store access. Real scrolling/hover/click are solely Input from the guarded harness.
export function locate(spec,pointer=null){
 const text=el=>(el.textContent??'').trim(),visible=el=>{
  if(!el.getClientRects().length||!el.getBoundingClientRect().width||!el.getBoundingClientRect().height)return false;
  for(let p=el;p;p=p.parentElement){const s=getComputedStyle(p);if(p.hidden||p.inert||s.visibility==='hidden'||s.visibility==='collapse'||s.display==='none')return false;}
  return true;
 };
 let es=Array.from(document.querySelectorAll(spec.selector)).filter(visible);
 if(spec.ancestor!==undefined)es=es.filter(e=>(e.closest(spec.ancestor)?.querySelector(spec.ancestorChild)?.textContent??'').trim()===spec.ancestorChildText);
 if(spec.label!==undefined)es=es.filter(e=>(e.closest('label')?.querySelector(':scope > span')?.textContent||'').trim()===spec.label);
 if(spec.text!==undefined)es=es.filter(e=>text(e)===spec.text);
 if(spec.contains!==undefined)es=es.filter(e=>text(e).includes(spec.contains));
 if(spec.childText!==undefined)es=es.filter(e=>Array.from(e.querySelectorAll(spec.childSelector)).some(x=>text(x)===spec.childText));
 if(spec.childTitle!==undefined)es=es.filter(e=>Array.from(e.querySelectorAll(spec.childSelector)).some(x=>x.getAttribute('title')===spec.childTitle));
 if(es.length!==1)return {count:es.length,found:es.length===1,clickable:false};
 const el=es[0],r=el.getBoundingClientRect();const disabled=el.disabled===true||el.getAttribute('aria-disabled')==='true'||!!el.closest('[inert]');
 let opacity=1;for(let p=el;p;p=p.parentElement)opacity*=Number(getComputedStyle(p).opacity);
 // pointer is the actual last CDP mouseMoved coordinate, never a simulated
 // DOM assignment. Re-check hit-test on the real current layout, including
 // controls that shrink when siblings are revealed by hover.
 const atPointer=pointer&&Number.isFinite(pointer.x)&&Number.isFinite(pointer.y)&&pointer.x>=1&&pointer.x<innerWidth-1&&pointer.y>=1&&pointer.y<innerHeight-1?document.elementFromPoint(pointer.x,pointer.y):null;
 const pointerInside=!!atPointer&&(atPointer===el||el.contains(atPointer))&&!disabled&&opacity>0;
 for(const fx of [.5,.25,.75])for(const fy of [.5,.24,.76]){
  const x=r.x+fx*r.width,y=r.y+fy*r.height;if(x<1||x>=innerWidth-1||y<1||y>=innerHeight-1)continue;
  const hit=document.elementFromPoint(x,y);if(hit&&(hit===el||el.contains(hit)))return {count:1,found:true,clickable:!disabled&&opacity>0,x,y,pointerInside,hover:opacity===0,disabled,tag:el.tagName,text:text(el).slice(0,220),title:el.getAttribute('title'),ariaLabel:el.getAttribute('aria-label'),expanded:el.getAttribute('aria-expanded'),dataAction:el.getAttribute('data-action')};
 }
 // A visible descendant can be outside two independently scrollable
 // ancestors. Never give up at the first inner scroller or wheel an
 // obscured container. All measurements are read-only; Input wheel occurs
 // only at the exactly hit-tested visible host selected here.
 const scrollable=(q,allowRoot=false)=>!!q&&q.clientHeight>0&&q.scrollHeight>q.clientHeight+1&&
   (allowRoot&&q===document.scrollingElement||/auto|scroll/.test(getComputedStyle(q).overflowY));
 const canMove=(q,dir)=>dir>0?q.scrollTop<q.scrollHeight-q.clientHeight-1:q.scrollTop>1;
 function clip(q){
   const b=q.getBoundingClientRect();
   let l=Math.max(1,b.left+(q.clientLeft||0)),t=Math.max(1,b.top+(q.clientTop||0));
   let rr=Math.min(innerWidth-1,b.left+(q.clientLeft||0)+(q.clientWidth||0)),bb=Math.min(innerHeight-1,b.top+(q.clientTop||0)+(q.clientHeight||0));
   for(let p=q.parentElement;p;p=p.parentElement){
     const st=getComputedStyle(p),a=p.getBoundingClientRect();
     if(/auto|scroll|hidden|clip/.test(st.overflowX)){l=Math.max(l,a.left+(p.clientLeft||0));rr=Math.min(rr,a.left+(p.clientLeft||0)+p.clientWidth);}
     if(/auto|scroll|hidden|clip/.test(st.overflowY)){t=Math.max(t,a.top+(p.clientTop||0));bb=Math.min(bb,a.top+(p.clientTop||0)+p.clientHeight);}
   }
   return {l,t,r:rr,b:bb,visible:rr-l>3&&bb-t>3};
 }
 const ancestors=[];for(let p=el.parentElement;p;p=p.parentElement)if(scrollable(p,true))ancestors.push(p);
 if(document.scrollingElement&&scrollable(document.scrollingElement,true)&&!ancestors.includes(document.scrollingElement))ancestors.push(document.scrollingElement);
 const skipped=[];
 for(const scroller of ancestors){
   const box=clip(scroller),host=String(scroller.className||scroller.tagName||'unknown');
   if(!box.visible){skipped.push({host,reason:'outside actual viewport/ancestor clip'});continue;}
   const mid=(box.t+box.b)/2,ey=r.y+r.height/2;
   let delta=r.bottom<box.t+12?-Math.max(64,Math.min(500,box.t-r.top+45)):r.top>box.b-12?Math.max(64,Math.min(500,r.bottom-box.b+45)):ey<mid?-Math.min(180,Math.max(60,mid-ey)):Math.min(180,Math.max(60,ey-mid));
   const dir=delta>0?1:-1;
   if(!canMove(scroller,dir)){skipped.push({host,reason:'cannot move in required direction',top:scroller.scrollTop});continue;}
   const available=dir>0?scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop:scroller.scrollTop;
   delta=dir*Math.min(Math.abs(delta),available);
   if(Math.abs(delta)<1){skipped.push({host,reason:'zero effective wheel delta'});continue;}
   let point=null;
   for(const fx of [.12,.24,.48,.72,.88]){
      for(const fy of [.12,.25,.48,.73,.88]){
       const x=box.l+fx*(box.r-box.l),y=box.t+fy*(box.b-box.t),hit=document.elementFromPoint(x,y);
       if(!hit||!(hit===scroller||scroller.contains(hit)))continue;
       // A wheel over an inner capable scroll descendant would move it
       // instead of this intended host. Require the nearest capable visible
       // scroller in the real hit-test ancestor chain to be the same host.
       let nearest=null;
       for(let e=hit;e;e=e.parentElement){if(scrollable(e,true)&&canMove(e,dir)&&clip(e).visible){nearest=e;break;}if(e===scroller)break;}
       if(nearest===scroller){point={x,y};break;}
      }
      if(point)break;
   }
   if(!point){skipped.push({host,reason:'actual visible host obscured or wheel would be captured by another inner container'});continue;}
   return {count:1,found:true,clickable:false,disabled,scroll:{...point,delta,host,top:scroller.scrollTop,view:[box.l,box.t,box.r,box.b],skipped},reason:'Actual direction-capable visible outer/inner scroller hit-tested',rect:{x:r.x+r.width/2,y:ey}};
 }
 return {count:1,found:true,clickable:false,disabled,reason:'No actual unobscured visible direction-capable scroll host',skipped,rect:{x:r.x+r.width/2,y:r.y+r.height/2}};

}
export function inspectDom(fn,args){return expression(fn,...args);}
const pointClose=(a,b)=>Math.abs(a.x-b.x)<=2&&Math.abs(a.y-b.y)<=2;
const clickableMeasurement=q=>q?.count===1&&q.clickable===true&&q.disabled!==true&&Number.isFinite(q.x)&&Number.isFinite(q.y);
const sameControl=(a,b)=>['tag','text','title','ariaLabel','expanded','dataAction'].every(k=>a[k]===b[k]);
// Narrow control geometry settlement. Only mouse movement is permitted in
// this stage, absolutely no press/release. Selector matching/unique live
// hit-test remain exact. No retargeting to another control or retrying clicks.
export async function stableHoverPoint({initial,measure,move,settle=sleep,onSample=()=>{}}){
 assert(clickableMeasurement(initial),'Original control must be unique, enabled and unobscured');
 let pointer={x:initial.x,y:initial.y},previous=null,relocations=0;const measurements=[];
 await move(pointer);onSample({kind:'mouseMoved-only',point:{...pointer},relocation:relocations});
 for(let n=0;n<8;n++){
  await settle(70);const q=await measure(pointer);measurements.push({point:{...pointer},found:q});onSample({kind:'actual-layout',pointer:{...pointer},measurement:q});
  assert(clickableMeasurement(q)&&sameControl(initial,q),'Real control unavailable, obscured, disabled, nonunique or changed identity after hover');
  const fresh={x:q.x,y:q.y};
  if(q.pointerInside!==true||!pointClose(pointer,fresh)){
   assert(relocations<2,'Control layout did not become stable at the actual hovered point');relocations++;pointer=fresh;previous=null;
   await move(pointer);onSample({kind:'mouseMoved-only',point:{...pointer},relocation:relocations});continue;
  }
  if(previous&&previous.pointerInside===true&&pointClose(previous,q)&&sameControl(previous,q))return {point:{...pointer},first:previous,second:q,measurements,relocations};
  previous=q;
 }
 throw Error('Two stable actual hover measurements not obtained; no input pressed');
}
export function assertFinalStablePoint(stable,final){
 assert(clickableMeasurement(final)&&final.pointerInside===true&&sameControl(stable.second,final)&&pointClose(stable.point,final)&&pointClose(stable.second,final),'Real control changed after two stable measurements; no input pressed');return true;
}
