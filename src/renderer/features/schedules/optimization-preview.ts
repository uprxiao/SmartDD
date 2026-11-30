/** Display only the leading Markdown string from the requested JSON envelope.
 * An unfinished/invalid JSON string is never applied or interpreted as Markdown HTML. */
export function optimizationMarkdownPreview(stream:string):string{
  const text=stream.trimStart().replace(/^```(?:json)?[ \t]*\r?\n/i,'');
  const head=/^\{\s*"prompt"\s*:\s*"/.exec(text);if(!head)return '';
  const start=head[0].length;let end=start;
  while(end<text.length){
    const ch=text[end];if(ch==='"'||ch.charCodeAt(0)<32)break;
    if(ch==='\\'){
      const escape=text[end+1];if(!escape)break;
      if(escape==='u'){const hex=text.slice(end+2,end+6);if(hex.length<4||!/^[0-9a-f]{4}$/i.test(hex))break;end+=6;continue;}
      if(!'"\\/bfnrt'.includes(escape))break;end+=2;continue;
    }
    end++;
  }
  try{const result=JSON.parse('"'+text.slice(start,end)+'"') as string;return result.replace(/[\uD800-\uDBFF]$/,'');}catch{return '';}
}
