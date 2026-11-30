import {useId,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {EditorState} from '@codemirror/state';
import {EditorView,drawSelection,keymap,placeholder as cmPlaceholder} from '@codemirror/view';
import {defaultKeymap,history,historyKeymap,temporarilySetTabFocusMode} from '@codemirror/commands';
import {createSourceField} from '../files/editor-source';
import {codeHighlight} from '../files/code/editor';
import {continuePromptList,indentPrompt,renderPromptMarkdown} from './prompt-markdown';
import './prompt-editor.css';

/** A source editor and an inert preview of exactly the same Markdown string.
 * The editor remains mounted during preview, preserving selection and undo history. */
export function SchedulePromptEditor({value,onChange,label='提示词',placeholder='每次执行需要 Agent 完成什么？',actions}:{value:string;onChange:(source:string)=>void;label?:string;placeholder?:string;actions?:ReactNode}){
  const host=useRef<HTMLDivElement>(null),view=useRef<EditorView|null>(null),source=useRef<ReturnType<typeof createSourceField>|null>(null);
  const callbacks=useRef({value,onChange,label,placeholder});callbacks.current={value,onChange,label,placeholder};
  const [mode,setMode]=useState<'edit'|'preview'>('edit'),[status,setStatus]=useState('');
  const hintId=useId(),previous=useRef(mode);
  const makeState=(raw:string)=>{
    const field=createSourceField(raw);source.current=field;
    return EditorState.create({doc:field.normalized,extensions:[field.extensions,history(),drawSelection(),EditorView.lineWrapping,EditorState.tabSize.of(2),cmPlaceholder(callbacks.current.placeholder),
      ...(typeof Worker==='function'?[codeHighlight('prompt.md',setStatus)]:[]),
      EditorView.contentAttributes.of({'aria-label':callbacks.current.label,'aria-describedby':hintId,'role':'textbox','aria-multiline':'true',spellcheck:'false'}),
      EditorView.domEventHandlers({keydown(event){if(event.key==='Escape')event.stopPropagation();return false;}}),
      keymap.of([
        {key:'Tab',run:v=>indentPrompt(v,'in'),shift:v=>indentPrompt(v,'out'),stopPropagation:true},
        {key:'Mod-]',run:v=>indentPrompt(v,'in'),stopPropagation:true},{key:'Mod-[',run:v=>indentPrompt(v,'out'),stopPropagation:true},
        {key:'Enter',run:continuePromptList,stopPropagation:true},
        {key:'Escape',run:v=>v.composing?false:temporarilySetTabFocusMode(v),stopPropagation:true},
        ...historyKeymap,...defaultKeymap
      ]),EditorView.updateListener.of(update=>{if(update.docChanged)callbacks.current.onChange(update.state.field(field.field).raw);})]});
  };
  useLayoutEffect(()=>{
    const parent=host.current!,editor=new EditorView({parent,state:makeState(callbacks.current.value)});view.current=editor;
    // Native IME candidate keys must not reach either the editor shortcuts or outer modal shortcuts.
    const compositionKey=(event:KeyboardEvent)=>{if(event.isComposing||event.keyCode===229||editor.composing)event.stopPropagation();};
    parent.addEventListener('keydown',compositionKey,true);
    return()=>{parent.removeEventListener('keydown',compositionKey,true);editor.destroy();view.current=null;source.current=null;};
  },[]);
  useLayoutEffect(()=>{
    const editor=view.current,field=source.current;if(!editor||!field)return;
    if(editor.state.field(field.field).raw!==value)editor.setState(makeState(value));
  },[value]);
  useLayoutEffect(()=>{
    if(mode==='edit'&&previous.current==='preview'){view.current?.requestMeasure();view.current?.focus();}
    previous.current=mode;
  },[mode]);
  const preview=useMemo(()=>mode==='preview'?renderPromptMarkdown(value):'', [mode,value]);
  return <div className="schedule-markdown-editor">
    <div className="schedule-markdown-head"><span>{label}</span><div className="schedule-wb-editor-actions">{actions}<div className="schedule-markdown-modes" aria-label="提示词查看方式"><button type="button" aria-pressed={mode==='edit'} onClick={()=>setMode('edit')}>编辑</button><button type="button" aria-pressed={mode==='preview'} onClick={()=>setMode('preview')}>预览</button></div></div></div>
    <div className="schedule-markdown-surface">
      <div className="schedule-markdown-source" hidden={mode!=='edit'} ref={host}/>
      {mode==='preview'&&<div className="schedule-markdown-preview" role="region" aria-label={`${label}预览`}>{value.trim()?<div dangerouslySetInnerHTML={{__html:preview}}/>:<span className="schedule-markdown-placeholder">暂无提示词内容</span>}</div>}
    </div>
    <small className="schedule-markdown-hint" id={hintId}>Tab 缩进 · Shift+Tab 取消缩进 · Esc 后 Tab 离开{status&&` · ${status}`}</small>
  </div>;
}
