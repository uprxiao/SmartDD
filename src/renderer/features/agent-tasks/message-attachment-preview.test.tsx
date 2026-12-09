// @vitest-environment jsdom
import {cleanup,render,screen,waitFor} from '@testing-library/react';
import {observable} from 'mobx';
import {serialize,deserialize} from 'node:v8';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {BotArtifactDocumentPreview,BotRequirementAttachmentPreview,MessageAttachmentPreview} from './message-attachment-preview';

const calls=vi.hoisted(()=>({openBot:vi.fn(),openArtifact:vi.fn(),openAgent:vi.fn(),close:vi.fn(),load:vi.fn(),dispose:vi.fn()}));
vi.mock('@renderer/lib/ipc',()=>({rpc:{files:{openBotRequirementAttachment:calls.openBot,openBotArtifactDocument:calls.openArtifact,openAgentAttachment:calls.openAgent,closeDocument:calls.close}}}));
vi.mock('@renderer/features/files/file-buffer',()=>({
  FileBuffer:class {
    content={kind:'text'};loadError='';
    constructor(readonly file:{name:string}){}
    load=calls.load;dispose=calls.dispose;
  },
}));
vi.mock('@renderer/features/files/workspace-panel',()=>({FileContent:({buffer}:{buffer:{file:{name:string}}})=><span>预览：{buffer.file.name}</span>}));
const key=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const request={projectId:'p',teamId:key(1),workId:key(2),origin:{kind:'group' as const,groupId:key(3)},revisionId:key(4),attachmentId:key(5)};
const input={kind:'bot-requirement' as const,request,name:'spec.txt',revisionNumber:2,digest:'a'.repeat(64),selectionKey:key(6)};
const file={name:'spec.txt',ref:{id:key(7),lease:key(8),generation:0}};
beforeEach(()=>{vi.resetAllMocks();calls.load.mockResolvedValue(undefined);calls.close.mockResolvedValue(undefined);calls.openBot.mockResolvedValue(file);calls.openArtifact.mockResolvedValue({...file,name:'v0001.md'});calls.openAgent.mockResolvedValue(file);});
afterEach(cleanup);
describe('sealed attachment IPC presentation',()=>{
  it('B034: sends a plain exact identity from the real MobX observable selection over a clone boundary',async()=>{
    const selection=observable(input);
    expect(()=>serialize(selection.request)).toThrow(); // the production bridge cannot clone this Proxy
    calls.openBot.mockImplementation(value=>{expect(deserialize(serialize(value))).toEqual(request);return Promise.resolve(file);});
    render(<BotRequirementAttachmentPreview attachment={selection}/>);
    expect(await screen.findByText('预览：spec.txt')).toBeTruthy();
    expect(calls.openBot).toHaveBeenCalledExactlyOnceWith(request);
    expect(screen.getByTestId('bot-attachment-source').textContent).toContain('需求 V2 · 只读');
  });
  it('B034: catches a synchronous bridge exception instead of unmounting the real workspace',async()=>{
    calls.openBot.mockImplementation(()=>{throw Error('同步桥接失败');});
    render(<BotRequirementAttachmentPreview attachment={input}/>);
    expect((await screen.findByRole('alert')).textContent).toContain('同步桥接失败');
    expect(calls.load).not.toHaveBeenCalled();
  });
  it('B034 original artifact preview sends only plain exact scope and version from observable panel state',async()=>{
    const request={scope:{projectId:'p',teamId:key(1),workId:key(2),workRunId:key(9)},ref:{artifactId:key(10),versionId:key(11),ordinal:1,digest:'b'.repeat(64)}};
    const selection=observable({kind:'bot-artifact' as const,request,name:'v0001.md',selectionKey:key(12)});
    expect(()=>serialize(selection.request)).toThrow();
    calls.openArtifact.mockImplementation(value=>{expect(deserialize(serialize(value))).toEqual(request);return Promise.resolve({...file,name:'v0001.md'});});
    render(<BotArtifactDocumentPreview attachment={selection}/>);
    expect(await screen.findByText('预览：v0001.md')).toBeTruthy();
    expect(calls.openArtifact).toHaveBeenCalledExactlyOnceWith(request);
    expect(screen.getByTestId('bot-attachment-source').textContent).toContain('成果 V1 · 原件 · 只读');
  });
  it('keeps the original ordinary attachment request and cleanup unchanged',async()=>{
    const view=render(<MessageAttachmentPreview taskId="ordinary-task" attachment={{turnId:'turn',index:1,name:file.name}}/>);
    expect(await screen.findByText('预览：spec.txt')).toBeTruthy();
    expect(calls.openAgent).toHaveBeenCalledExactlyOnceWith({taskId:'ordinary-task',turnId:'turn',index:1});
    view.unmount();await waitFor(()=>expect(calls.dispose).toHaveBeenCalled());
  });
});
