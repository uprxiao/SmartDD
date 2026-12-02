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
vi.mock('@renderer/core/navigation',()=>({navigation:{currentViewId:'home',openAgentTask:fixture.openTask}}));
import { agentTasksStore, setRequestNotify } from './agent-tasks-store';

afterEach(()=>{vi.clearAllTimers();vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();localStorage.clear();});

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
