import {makeAutoObservable,reaction} from 'mobx';
import type {FileScope} from '@shared/files';
import {navigation} from '@renderer/core/navigation';
import {invalidateBrowserPresentation} from '@renderer/features/browser/open-presentation';
import type {z} from 'zod';
import type {botRequirementAttachmentLookupSchema} from '@shared/bot-work';
import type {botPlanRunScopeSchema} from '@shared/bot-plan';
import type {BotArtifactRef,botArtifactLookupSchema} from '@shared/bot-execution';
export interface MessageAttachmentSelection { turnId: string; index: number; name: string }
export interface BotRequirementAttachmentSelection {
  kind:'bot-requirement';
  request:z.input<typeof botRequirementAttachmentLookupSchema>;
  name:string; revisionNumber:number; digest:string; selectionKey:string;
}
export interface BotArtifactDocumentSelection{
  kind:'bot-artifact';
  request:z.input<typeof botArtifactLookupSchema>;
  name:string;
  selectionKey:string;
}
type WorkspaceAttachmentSelection=MessageAttachmentSelection|BotRequirementAttachmentSelection|BotArtifactDocumentSelection;
export const isBotRequirementAttachment=(value:WorkspaceAttachmentSelection|null):value is BotRequirementAttachmentSelection=>!!value&&'kind' in value&&value.kind==='bot-requirement';
export const isBotArtifactDocument=(value:WorkspaceAttachmentSelection|null):value is BotArtifactDocumentSelection=>!!value&&'kind' in value&&value.kind==='bot-artifact';
export const botAttachmentScope=(value:WorkspaceAttachmentSelection|null)=>isBotRequirementAttachment(value)?value.request:isBotArtifactDocument(value)?value.request.scope:null;
export interface ArtifactDiffSelection{
  scope:z.input<typeof botPlanRunScopeSchema>;
  ref:BotArtifactRef;
  sourceTaskId:string;
  baseCommit:string;
  commitSha:string;
  selectionKey:string;
}
export type AgentPanel='files'|'browser'|'terminal'|'diff'|'attachment';
class Panels {
  tabs:AgentPanel[]=['files'];
  active:AgentPanel='files';
  maximized=false;
  drawer=false;
  lineage=false;
  diffTurn:string|null=null;
  artifactDiff:ArtifactDiffSelection|null=null;
  attachment:WorkspaceAttachmentSelection|null=null;
  constructor(key:string){
    const storage='willyou-workspace-panels:'+key;
    const allowed=(value:unknown):value is AgentPanel=>['files','browser','terminal','diff'].includes(String(value));
    if(key.startsWith('task:')&&typeof localStorage!=='undefined')try{
      const raw=JSON.parse(localStorage.getItem(storage)??'null');
      if(raw&&Array.isArray(raw.tabs)){
        this.tabs=[...new Set(raw.tabs.filter(allowed))] as AgentPanel[];
        this.active=allowed(raw.active)&&this.tabs.includes(raw.active)?raw.active:this.tabs.at(-1)??'files';
      }
    }catch{/* Invalid local UI preference is ignored. */}
    makeAutoObservable(this);
    if(key.startsWith('task:')&&typeof localStorage!=='undefined')reaction(
      ()=>({tabs:this.tabs.filter(allowed),active:this.active}),
      state=>{try{localStorage.setItem(storage,JSON.stringify(state));}catch{/* UI still works without preferences. */}}
    );
  }
  /** Restoring a known existing page is not an instruction to navigate it. */
  restoreBrowser(){if(!this.tabs.includes('browser'))this.tabs.push('browser');}

  setLineage(open:boolean){this.lineage=open;}
  showAttachment(attachment:WorkspaceAttachmentSelection){
    this.attachment=attachment;
    this.open('attachment');
  }
  showArtifactDiff(diff:ArtifactDiffSelection){this.artifactDiff=diff;this.open('diff');}
  open(id:AgentPanel,automatic=false){if(!automatic)invalidateBrowserPresentation();if(!this.tabs.includes(id))this.tabs.push(id);this.active=id;if(id==='terminal')this.drawer=false;if(!navigation.filePanelOpen)navigation.toggleFilePanel();}
  close(id:AgentPanel,automatic=false){
    if(!automatic)invalidateBrowserPresentation();
    this.tabs=this.tabs.filter(t=>t!==id);
    if(id==='attachment')this.attachment=null;
    if(id==='diff')this.artifactDiff=null;
    if(this.active===id)this.active=this.tabs.at(-1)??'files';
  }
  terminalDrawer(){this.setDrawer(!this.drawer);}
  setDrawer(open:boolean){this.drawer=open;if(open)this.maximized=false;if(this.drawer&&this.active==='terminal'){invalidateBrowserPresentation();this.active=this.tabs.find(t=>t!=='terminal')??'files';if(!this.tabs.includes(this.active))this.tabs.push(this.active);}}
}
const panels=new Map<string,Panels>();
export const panelKey=(scope:FileScope)=>scope.kind+':'+(scope.kind==='task'?scope.taskId:scope.projectId);
export function panelsFor(scope:FileScope){const key=panelKey(scope);let value=panels.get(key);if(!value){value=new Panels(key);panels.set(key,value);}return value;}
class BotManualDrawer {drawer=false;constructor(){makeAutoObservable(this);}setDrawer(open:boolean){this.drawer=open;}}
const botDrawers=new Map<string,BotManualDrawer>();
export function botGroupDrawerFor(projectId:string){let value=botDrawers.get(projectId);if(!value){value=new BotManualDrawer();botDrawers.set(projectId,value);}return value;}
class HomeWorkspace {projectId:string|null=null;dirId:string|null=null;cwd:string|null=null;constructor(){makeAutoObservable(this);}set(projectId:string|null,dirId:string|null,cwd:string|null){this.projectId=projectId;this.dirId=dirId;this.cwd=cwd;}}
export const homeWorkspace=new HomeWorkspace();
