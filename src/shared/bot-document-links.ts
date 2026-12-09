import MarkdownIt, {type Token} from 'markdown-it';
import {parseMarkdownFileLink} from './t3-links/markdownLinks';

// Parse identically on both sides of IPC. The renderer never navigates an
// untrusted Markdown URL and never fetches a remote Markdown image.
const md=new MarkdownIt({html:false,linkify:true,breaks:true});
const parser=md as unknown as {
  linkify:{set(options:{fuzzyLink:boolean;fuzzyEmail:boolean}):void};
  renderer:{rules:Record<string,(tokens:Token[],idx:number)=>string>};
};
parser.linkify.set({fuzzyLink:false,fuzzyEmail:false});
const href=(token:Token)=>(token as Token&{attrGet(name:string):string|null}).attrGet('href')??'';
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const allowed=(value:string)=>/^https?:\/\//i.test(value)||(!/^file:/i.test(value)||/^file:\/\/(?:localhost)?\/(?![/\\])/i.test(value))&&parseMarkdownFileLink(value)!==null;
md.validateLink=allowed;
parser.renderer.rules.link_open=(tokens,idx)=>'<a href="#" data-bot-link="'+escapeHtml(encodeURIComponent(href(tokens[idx])))+'">';
parser.renderer.rules.link_close=()=>'</a>';
parser.renderer.rules.image=(tokens,idx)=>'<span>['+escapeHtml(tokens[idx].content)+']</span>';

export function botDocumentLinks(markdown:string):Set<string>{
  const result=new Set<string>();
  const walk=(tokens:Token[])=>{for(const token of tokens){
    if(token.type==='link_open'&&allowed(href(token)))result.add(href(token));
    if(token.children)walk(token.children);
  }};
  walk(md.parse(markdown,{}));
  return result;
}
export const renderBotDocument=(markdown:string)=>md.render(markdown,{});
