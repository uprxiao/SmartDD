import { useEffect, useReducer, useState } from 'react';
import { File, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { rpc } from '@renderer/lib/ipc';
import { rpcErrorMessage } from '@shared/ipc/rpc';
import { FileBuffer } from '@renderer/features/files/file-buffer';
import { FileContent } from '@renderer/features/files/workspace-panel';
import type { MessageAttachmentSelection,BotRequirementAttachmentSelection,BotArtifactDocumentSelection } from './workspace-panels-store';

const outsideAttachment = '附件预览仅显示当前文件的内容';
const noRelativeImage = async () => { throw new Error(outsideAttachment); };

export function MessageAttachmentPreview({ taskId, attachment }: { taskId: string; attachment: MessageAttachmentSelection }) {
  return <PrivateAttachmentPreview identity={taskId+':'+attachment.turnId+':'+attachment.index} name={attachment.name} open={()=>rpc.files.openAgentAttachment({taskId,turnId:attachment.turnId,index:attachment.index})}/>;
}
export function BotRequirementAttachmentPreview({attachment}:{attachment:BotRequirementAttachmentSelection}){
  // Panels is a deeply observable MobX object. Never send its proxy (including
  // its nested origin) across Electron's structured-clone boundary.
  const original=attachment.request,origin=original.origin;
  const request={projectId:original.projectId,teamId:original.teamId,workId:original.workId,revisionId:original.revisionId,attachmentId:original.attachmentId,
    origin:origin.kind==='group'?{kind:'group' as const,groupId:origin.groupId}:{kind:'task' as const,taskId:origin.taskId}};
  return <PrivateAttachmentPreview identity={attachment.selectionKey+':'+JSON.stringify(request)} name={attachment.name}
    sourceLabel={'需求 V'+attachment.revisionNumber+' · 只读 · '+attachment.digest.slice(0,12)}
    open={()=>rpc.files.openBotRequirementAttachment(request)} sealed/>;
}
export function BotArtifactDocumentPreview({attachment}:{attachment:BotArtifactDocumentSelection}){
  const {scope:s,ref:r}=attachment.request;
  const request={scope:{projectId:s.projectId,teamId:s.teamId,workId:s.workId,workRunId:s.workRunId},
    ref:{artifactId:r.artifactId,versionId:r.versionId,ordinal:r.ordinal,digest:r.digest}};
  return <PrivateAttachmentPreview identity={attachment.selectionKey+':'+JSON.stringify(request)} name={attachment.name}
    sourceLabel={'成果 V'+r.ordinal+' · 原件 · 只读 · '+r.digest.slice(0,12)}
    open={()=>rpc.files.openBotArtifactDocument(request)} sealed/>;
}
function PrivateAttachmentPreview({identity,name,sourceLabel,open,sealed=false}:{identity:string;name:string;sourceLabel?:string;open:()=>ReturnType<typeof rpc.files.openAgentAttachment>;sealed?:boolean}){
  const [buffer, setBuffer] = useState<FileBuffer | null>(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useReducer((value: number) => value + 1, 0);
  const [, redraw] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    let active = true;
    let current: FileBuffer | undefined;
    setBuffer(null);
    setError('');
    void (async()=>{
      try{
        const file=await open();
        if(!active){await rpc.files.closeDocument(file.ref).catch(()=>undefined);return;}
        current=new FileBuffer(file,rpc.files,redraw);
        setBuffer(current);
        await current.load();
      }catch(error){if(active)setError(rpcErrorMessage(error));}
    })();
    return () => {
      active = false;
      current?.dispose();
    };
  }, [identity, attempt]);

  const loadError = error || buffer?.loadError;
  const unsupported = buffer && ['archive', 'binary', 'unsupported'].includes(buffer.content.kind);
  const openLink = (href: string) => {
    if (!sealed&&/^https?:\/\//i.test(href)) void rpc.files.openWebLink(href).catch(error => toast.error(rpcErrorMessage(error)));
    else toast.message(outsideAttachment);
  };
  return <div className="file-workspace fw-production agent-attachment-preview" data-testid="agent-attachment-preview" role="tabpanel" aria-label={name}>
    {sourceLabel&&<div className="wy-bot-muted" data-testid="bot-attachment-source">{sourceLabel}</div>}
    {loadError ? <div className="fw-empty" role="alert"><span>{loadError}</span><button type="button" onClick={retry}>重新读取</button></div>
      : unsupported ? <div className="fw-empty" role="status"><File size={24} /><span>此附件类型暂不支持内置预览</span></div>
      : buffer ? <div className="fw-content">
        <FileContent buffer={buffer} wrap blame={false} imageContext={false} metadataRevision={0} onLink={openLink} onOpenImage={noRelativeImage} />
      </div>
      : <div className="fw-empty" role="status"><Loader2 size={18} className="spin" />正在读取附件…</div>}
  </div>;
}
