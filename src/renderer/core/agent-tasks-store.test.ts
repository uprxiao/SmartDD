// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';

const fixture=vi.hoisted(()=>({
  opened:null as null|((event:{type:string;taskId:string;scheduled?:boolean;payload?:unknown})=>void),
  list:vi.fn(async()=>[]),notify:vi.fn(async()=>undefined),
  openTask:vi.fn(),notification:vi.fn(),
}));
vi.mock('@renderer/lib/ipc',()=>({
  events:{on:(_event:unknown,handler:NonNullable<typeof fixture.opened>)=>{fixture.opened=handler;return ()=>{};}},
  rpc:{agentTasks:{list:fixture.list},schedule:{setNotifyEnabled:fixture.notify}},
}));
vi.mock('@renderer/core/navigation',async()=>{const {observable}=await import('mobx');return {navigation:observable({currentViewId:'home',currentAgentTaskId:null as string|null,openAgentTask:fixture.openTask})};});
import { navigation } from '@renderer/core/navigation';
import { AgentTasksStore, agentTasksStore, setRequestNotify } from './agent-tasks-store';

afterEach(()=>{agentTasksStore.stop();navigation.currentViewId='home';navigation.currentAgentTaskId=null;vi.clearAllTimers();vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();localStorage.clear();});

it('M16 A50 keeps the original ordinary background notification and suppresses its duplicate for scheduled requests',async()=>{
  vi.useFakeTimers();localStorage.clear();
  vi.spyOn(document,'hasFocus').mockReturnValue(false);
  vi.stubGlobal('Notification',class {onclick?:()=>void;constructor(title:string,options?:NotificationOptions){fixture.notification(title,options);}});
  agentTasksStore.start();await Promise.resolve();expect(fixture.notify).toHaveBeenCalledWith(true);
  expect(fixture.opened).toBeTypeOf('function');
  fixture.opened!({type:'request.opened',taskId:'scheduled-task',scheduled:true});
  fixture.opened!({type:'request.opened',taskId:'scheduled-task',scheduled:true});
  expect(fixture.notification).not.toHaveBeenCalled();
  fixture.opened!({type:'request.opened',taskId:'ordinary-task'});
  expect(fixture.notification).toHaveBeenCalledTimes(1);
  setRequestNotify(false);expect(fixture.notify).toHaveBeenLastCalledWith(false);
  fixture.opened!({type:'request.opened',taskId:'ordinary-task'});
  expect(fixture.notification).toHaveBeenCalledTimes(1);
  setRequestNotify(true);vi.mocked(document.hasFocus).mockReturnValue(true);
  fixture.opened!({type:'request.opened',taskId:'ordinary-task'});
  expect(fixture.notification).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(150);
  const lists = fixture.list.mock.calls.length;
  for (let i = 0; i < 20; i++) fixture.opened!({ type: 'item.updated', taskId: 'ordinary-task', payload: { streamCheckpoint: true } });
  await vi.advanceTimersByTimeAsync(300);
  expect(fixture.list).toHaveBeenCalledTimes(lists);
  fixture.opened!({ type: 'turn.ended', taskId: 'ordinary-task' });
  await vi.advanceTimersByTimeAsync(150);
  expect(fixture.list).toHaveBeenCalledTimes(lists + 1);
});

// Append to src/renderer/core/agent-tasks-store.test.ts (existing mocks and store).
it('keeps dedicated scheduled sessions out of ordinary project and standalone lists but retains raw task identity for direct navigation',()=>{
  const previous=agentTasksStore.tasks;
  const row=(taskId:string,projectId:string|null,scheduleOwned:boolean,parentTaskId:string|null=null,pinnedAt:string|null=null)=>({
    taskId,projectId,scheduleOwned,parentTaskId,pinnedAt,title:taskId, status:'completed',
  }) as typeof agentTasksStore.tasks[number];
  try {
    agentTasksStore.tasks=[row('ordinary','p',false),row('ordinary-child','p',false,'ordinary'),row('bound-existing','p',false),row('schedule-only','p',true,null,'2026-11-29'),row('schedule-child','p',true,'schedule-only'),row('standalone-ordinary',null,false),row('standalone-scheduled',null,true)];
    expect(agentTasksStore.of('p').map(t=>t.taskId)).toEqual(['ordinary','ordinary-child','bound-existing']);
    expect(agentTasksStore.of(null).map(t=>t.taskId)).toEqual(['standalone-ordinary']);
    expect(agentTasksStore.tasks.find(t=>t.taskId==='schedule-only')).toMatchObject({scheduleOwned:true});
  } finally { agentTasksStore.tasks=previous }
});


const row=(taskId:string,status:string,completionTurnId:string|null=null)=>({taskId,projectId:'p',status,completionTurnId,title:taskId,updatedAt:'t'}) as typeof agentTasksStore.tasks[number];
const list=(...tasks:ReturnType<typeof row>[])=>fixture.list.mockResolvedValue(tasks as never[]);

it('B11 persists which exact completed turn has been viewed, while a subsequent background completion is unread',async()=>{
  localStorage.clear();
  vi.spyOn(document,'hasFocus').mockReturnValue(false);
  const store=new AgentTasksStore();
  list(row('old','completed','old-turn'),row('a','working'));
  await store.refresh();
  expect(store.isUnread(store.tasks[0])).toBe(false); // migration must not mark all existing history unread
  list(row('old','completed','old-turn'),row('a','completed','first'));
  await store.refresh();
  expect(store.isUnread(store.tasks[1])).toBe(true);
  const reopened=new AgentTasksStore();
  await reopened.refresh();
  expect(reopened.isUnread(reopened.tasks[1])).toBe(true);
  reopened.markTaskViewed('a');
  expect(reopened.isUnread(reopened.tasks[1])).toBe(false);
  const afterReading=new AgentTasksStore();await afterReading.refresh();
  expect(afterReading.isUnread(afterReading.tasks[1])).toBe(false);
  list({...row('a','completed','first'),title:'renamed',updatedAt:'new'});
  await afterReading.refresh();
  expect(afterReading.isUnread(afterReading.tasks[0])).toBe(false);
  list(row('a','working'));await afterReading.refresh();expect(afterReading.isUnread(afterReading.tasks[0])).toBe(false);
  list(row('a','completed','second'));await afterReading.refresh();expect(afterReading.isUnread(afterReading.tasks[0])).toBe(true);
  list(row('a','failed'));await afterReading.refresh();expect(afterReading.isUnread(afterReading.tasks[0])).toBe(false);
});

it('B11 active visible completion counts as read; background selected completion requires returning or explicitly viewing',async()=>{
  vi.useFakeTimers();
  localStorage.clear();
  const focus=vi.spyOn(document,'hasFocus').mockReturnValue(true);
  vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
  const store=new AgentTasksStore();
  list(row('a','working'),row('b','working'));
  navigation.currentViewId='agentTask';navigation.currentAgentTaskId='a';
  store.start();
  try {
    await vi.advanceTimersByTimeAsync(0);
    fixture.opened!({type:'turn.ended',taskId:'a',payload:{turnId:'visible',status:'completed'}});
    // Switch between terminal event and debounced list. The just-viewed turn stays read.
    navigation.currentAgentTaskId='b';
    list(row('a','completed','visible'),row('b','working'));
    await vi.advanceTimersByTimeAsync(150);
    expect(store.isUnread(store.tasks[0])).toBe(false);
    focus.mockReturnValue(false);
    fixture.opened!({type:'turn.ended',taskId:'b',payload:{turnId:'background',status:'completed'}});
    list(row('a','completed','visible'),row('b','completed','background'));
    await vi.advanceTimersByTimeAsync(150);
    expect(store.isUnread(store.tasks[1])).toBe(true);
    focus.mockReturnValue(true);
    window.dispatchEvent(new Event('focus'));
    expect(store.isUnread(store.tasks[1])).toBe(false);
    navigation.currentAgentTaskId='a';
    list(row('a','completed','visible'),row('b','completed','new-background'));
    await store.refresh();
    expect(store.isUnread(store.tasks[1])).toBe(true);
    navigation.currentAgentTaskId='b';
    expect(store.isUnread(store.tasks[1])).toBe(false);
  } finally {store.stop();}
});

it('B11 an earlier list response cannot overwrite a later completed turn',async()=>{
  localStorage.clear(); const store=new AgentTasksStore();
  list(row('a','working'));await store.refresh();
  let resolveOld!:(rows:never[])=>void;
  fixture.list.mockImplementationOnce(()=>new Promise(r=>{resolveOld=r;}));
  const older=store.refresh();list(row('a','completed','fresh'));await store.refresh();
  resolveOld([row('a','working')] as never[]);await older;
  expect(store.tasks[0].completionTurnId).toBe('fresh');
  expect(store.isUnread(store.tasks[0])).toBe(true);
});
