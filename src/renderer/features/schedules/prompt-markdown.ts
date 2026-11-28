import MarkdownIt from 'markdown-it';
import {EditorView} from '@codemirror/view';
import {indentMore,indentLess,insertNewlineKeepIndent} from '@codemirror/commands';
import type {Line} from '@codemirror/state';

// Preview is inert: no file/URL navigation, remote images, raw HTML or task mutation.
const markdown=new MarkdownIt({html:false,linkify:false,breaks:false,typographer:false});
type PreviewToken={type:string;content:string;children?:PreviewToken[]|null;attrJoin:(name:string,value:string)=>void};
const adapter=markdown as unknown as {
  renderer:{rules:Record<string,(tokens:PreviewToken[],index:number)=>string>};
  core:{ruler:{after:(before:string,name:string,rule:(state:{tokens:PreviewToken[]})=>void)=>void}};
};
const escape=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
adapter.renderer.rules.link_open=()=>'<span class="schedule-md-link">';
adapter.renderer.rules.link_close=()=>'</span>';
adapter.renderer.rules.image=(tokens,index)=>`<span class="schedule-md-image">[图片：${escape(tokens[index].content)}]</span>`;
adapter.core.ruler.after('inline','schedule_prompt_tasks',({tokens})=>{
  for(let i=2;i<tokens.length;i++){
    const token=tokens[i],first=token.children?.[0];
    if(token.type!=='inline'||tokens[i-1].type!=='paragraph_open'||tokens[i-2].type!=='list_item_open'||first?.type!=='text')continue;
    const marker=first.content.match(/^\[([ xX])\][ \t]+/);
    if(marker){first.content=(marker[1]===' '?'☐ ':'☑ ')+first.content.slice(marker[0].length);tokens[i-2].attrJoin('class','schedule-md-task');}
  }
});
export const renderPromptMarkdown=(source:string)=>markdown.render(source);

// The Markdown parser decides whether a line belongs to a code block, so list-looking
// shell commands/examples are never rewritten by the list shortcuts.
function codeLine(source:string,number:number){return markdown.parse(source,{}).some(token=>['fence','code_block'].includes(token.type)&&token.map&&number-1>=token.map[0]&&number-1<token.map[1]);}
type Marker={indent:string;marker:string;space:string;task:boolean;length:number};
function listMarker(line:string):Marker|null{
  const m=/^([ \t]*)([-+*]|\d{1,9}[.)])([ \t]+)(?:\[([ xX])\]([ \t]+))?/.exec(line);
  return m?{indent:m[1],marker:m[2],space:m[3],task:m[4]!==undefined,length:m[0].length}:null;
}
function previousMarker(view:EditorView,line:Line,marker:Marker,direction:'in'|'out'){
  const doc=view.state.doc;
  for(let i=line.number-1;i>=1;i--){
    const text=doc.line(i).text,previous=listMarker(text),indent=/^[ \t]*/.exec(text)![0];
    if(!text.trim())continue;
    if(!previous){if(indent.length<=marker.indent.length)break;continue;}
    if(direction==='in'){
      if(previous.indent.length<marker.indent.length)break;
      if(previous.indent===marker.indent)return previous;
    }else if(previous.indent.length<marker.indent.length&&marker.indent.startsWith(previous.indent))return previous;
  }
  return null;
}
export function indentPrompt(view:EditorView,direction:'in'|'out'){
  if(view.composing)return false;
  const {state}=view,selection=state.selection.main,first=state.doc.lineAt(selection.from);
  const marker=listMarker(first.text),fallback=()=>direction==='in'?indentMore(view):indentLess(view);
  if(state.selection.ranges.length!==1||!marker||codeLine(state.doc.toString(),first.number))return fallback();
  const parent=previousMarker(view,first,marker,direction);if(!parent)return fallback();
  const amount=direction==='in'?parent.marker.length+parent.space.length:marker.indent.length-parent.indent.length;
  const end=state.doc.lineAt(Math.max(selection.from,selection.to-1)).number;
  // Apply the same shift to the selection so nested children keep their relative structure.
  const changes=[];
  for(let i=first.number;i<=end;i++){
    const line=state.doc.line(i);
    if(direction==='in')changes.push({from:line.from,insert:' '.repeat(amount)});
    else {const leading=/^[ \t]*/.exec(line.text)![0];changes.push({from:line.from,to:line.from+Math.min(amount,leading.length),insert:''});}
  }
  view.dispatch({changes,userEvent:direction==='in'?'input.indent':'delete.dedent'});return true;
}
export function continuePromptList(view:EditorView){
  if(view.composing)return false;
  const {state}=view,selection=state.selection.main;
  if(!selection.empty||state.selection.ranges.length!==1)return false;
  const line=state.doc.lineAt(selection.head),marker=listMarker(line.text);
  if(!marker||selection.head<line.from+marker.length||codeLine(state.doc.toString(),line.number))return insertNewlineKeepIndent(view);
  if(!line.text.slice(marker.length).trim()){
    const indent=previousMarker(view,line,marker,'out')?.indent??marker.indent.replace(/(?:\t| {1,2})$/,'');
    view.dispatch({changes:{from:line.from,to:line.to,insert:indent},selection:{anchor:line.from+indent.length},userEvent:'input.type'});return true;
  }
  const ordered=/^(\d+)([.)])$/.exec(marker.marker);
  const next=ordered?`${Number(ordered[1])+1}${ordered[2]}`:marker.marker;
  const insert=`\n${marker.indent}${next}${marker.space}${marker.task?'[ ] ':''}`;
  view.dispatch({changes:{from:selection.head,insert},selection:{anchor:selection.head+insert.length},userEvent:'input.type'});return true;
}
