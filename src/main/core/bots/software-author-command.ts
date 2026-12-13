import {literalShellWords} from '../agent/host-cli-command';
import {projectSnapshotFilePathSchema} from './project-snapshot-inputs';

const wrapper='/bin/zsh -c ';
const maxCommandBytes=16*1024;

/** Decode one displayed argv word. The decoded bytes are still untrusted
 * text and are never passed to a shell. */
function recordedShellBody(text:string):string|null{
  const fragments=/'([^']*)'|"((?:[^"\\]|\\["\\])*)"|([A-Za-z0-9_./:\x60\x24{}-]+)/y;
  let body='',offset=0;
  while(offset<text.length){
    fragments.lastIndex=offset;
    const match=fragments.exec(text);
    if(!match)return null;
    body+=match[1]??match[2]?.replace(/\\(["\\])/g,'$1')??match[3];
    offset=fragments.lastIndex;
  }
  return body;
}

/** Recognize a direct Node invocation or its recorded wrapper with one
 * preceding literal fixture write. The caller checks the written bytes
 * against the exact committed object. */
export function readRecordedNodeCommand(command:string,entry:string){
  if(Buffer.byteLength(command)>maxCommandBytes||/[\0\r]/.test(command))return null;
  const body=command.startsWith(wrapper)?recordedShellBody(command.slice(wrapper.length)):command;
  if(!body)return null;
  const lines=body.split('\n');
  if(lines.length>2||lines.length===2&&!command.startsWith(wrapper))return null;
  const words=literalShellWords(lines.at(-1)!);
  if(!words||words[0]!=='node'||words[1]!==entry&&words[1]!=='./'+entry)return null;
  if(lines.length===1)return {args:words.slice(2)};
  const write=/^printf '%s\\n' (.+) > ([A-Za-z0-9_./-]+)$/.exec(lines[0]);
  if(!write||!projectSnapshotFilePathSchema.safeParse(write[2]).success)return null;
  const literals=literalShellWords(write[1]);
  if(!literals)return null;
  return {args:words.slice(2),literalWrite:{path:write[2],bytes:Buffer.from(literals.join('\n')+'\n')}};
}
