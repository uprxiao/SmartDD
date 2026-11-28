// @vitest-environment jsdom
import {useState} from 'react';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {EditorView} from '@codemirror/view';
import {afterEach,expect,it,vi} from 'vitest';
import {SchedulePromptEditor} from './prompt-editor';

afterEach(cleanup);
function open(initial:string){
  const changed=vi.fn();
  function Fixture(){const [value,setValue]=useState(initial);return <SchedulePromptEditor value={value} onChange={v=>{changed(v);setValue(v);}}/>;}
  render(<Fixture/>);
  const view=EditorView.findFromDOM(screen.getByRole('textbox',{name:'提示词'}).closest('.cm-editor') as HTMLElement)!;
  function select(anchor:number,head=anchor){act(()=>view.dispatch({selection:{anchor,head}}));}
  function key(key:string,extra:object={}){act(()=>{fireEvent.keyDown(view.contentDOM,{key,...extra});});}
  function text(){return view.state.doc.toString();}
  function insert(value:string){act(()=>{const {from,to}=view.state.selection.main;view.dispatch({changes:{from,to,insert:value},selection:{anchor:from+value.length},userEvent:'input.type'});});}
  select(view.state.doc.length);
  return {view,select,key,text,insert,changed};
}
it('continues numbered and unordered/checklist items with valid nesting',()=>{
  const f=open('1. parent');f.key('Enter');expect(f.text()).toBe('1. parent\n2. ');
  f.insert('child');f.key('Tab');expect(f.text()).toBe('1. parent\n   2. child');
  f.key('Shift',{shiftKey:true});f.key('Tab',{shiftKey:true});expect(f.text()).toBe('1. parent\n2. child');
  f.key('Enter');expect(f.text()).toBe('1. parent\n2. child\n3. ');f.key('Enter');expect(f.text()).toBe('1. parent\n2. child\n');
  f.insert('- [x] first');f.key('Enter');expect(f.text()).toContain('- [x] first\n- [ ] ');f.insert('second');f.key('Tab');expect(f.text()).toContain('- [x] first\n  - [ ] second');
});
it('indents selected lines together, restores selection through preview and supports undo and redo',()=>{
  const f=open('alpha\nbeta');f.select(0,f.text().length);f.key('Tab');expect(f.text()).toBe('  alpha\n  beta');
  f.key('Tab',{shiftKey:true});expect(f.text()).toBe('alpha\nbeta');
  f.key('Tab');expect(f.text()).toBe('  alpha\n  beta');
  fireEvent.click(screen.getByRole('button',{name:'预览'}));expect(screen.getByRole('region',{name:'提示词预览'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'编辑'}));expect(f.text()).toBe('  alpha\n  beta');
  f.key('z',{ctrlKey:true});expect(f.text()).toBe('alpha\nbeta');f.key('y',{ctrlKey:true});expect(f.text()).toBe('  alpha\n  beta');
});
it('keeps code fences literal and does not steal an IME composition key',()=>{
  const f=open('```text\n1. literal');f.key('Enter');expect(f.text()).toBe('```text\n1. literal\n');
  f.key('Tab',{isComposing:true,keyCode:229});expect(f.text()).toBe('```text\n1. literal\n');
  f.insert('```');f.key('Enter');expect(f.text()).toBe('```text\n1. literal\n```\n');
});
it('renders safe inert Markdown without mutating original line endings, spaces or references',()=>{
  const raw='# 标题\r\n\r\n**内容**  \r\n\r\n- [x] 完成\r\n- [ ] 待办\r\n\r\n```text\r\n$Skill @file\r\n```\r\n\r\n[链接](https://example.com) ![图片](https://example.com/img.png)\r\n\r\n<script>alert(1)</script>\r\n';
  const f=open(raw);fireEvent.click(screen.getByRole('button',{name:'预览'}));const region=screen.getByRole('region',{name:'提示词预览'});
  expect(region.querySelector('h1')?.textContent).toBe('标题');expect(region.querySelector('strong')?.textContent).toBe('内容');expect(region.querySelectorAll('.schedule-md-task')).toHaveLength(2);expect(region.querySelector('pre code')?.textContent).toBe('$Skill @file\n');
  expect(region.querySelector('a,img,script,input')).toBeNull();expect(region.textContent).toContain('<script>alert(1)</script>');expect(region.textContent).toContain('[图片：图片]');expect(f.changed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'编辑'}));f.insert('末尾');expect(f.changed).toHaveBeenLastCalledWith(raw+'末尾');
});
