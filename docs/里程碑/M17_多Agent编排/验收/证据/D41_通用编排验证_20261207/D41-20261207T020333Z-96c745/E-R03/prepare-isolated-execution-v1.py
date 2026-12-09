"""Prepare explicitly authorized isolated ordinary role execution (no dispatch).
Unlike text tasks, this contract expressly permits local Python execution and
writing only the declared private output locations. No permission escalation."""
from pathlib import Path
import json,datetime,hashlib
from native_bridge import BASE,ROOT,H,J,inp
from native_book import write,intent_hash
from native_steps import calls
def prepare_local(arm,step,role,profile,model,files,task,allowed_output_dirs,*,send=False):
    d=BASE/'native'/arm; i=d/'input';root=(d/'execution').resolve()
    outputs=[Path(x).resolve() for x in allowed_output_dirs]
    assert outputs and all(x.is_relative_to(root) and x!=root and x.is_dir() for x in outputs)
    hashes={str((i/f).resolve()):H(i/f) for f in files}
    prefix=f'''这是获准的 D41-E ER0.3 普通合成研究，本次角色 {role}，任务 {step}，目标配置 {profile}/{model}。你仅获准：实际读取下列精确输入；在明确输出目录内创建本任务自己的普通隔离 Python/文本/原始执行证据并使用 Python 标准库执行该普通合成任务；不得改写任何冻结输入、其他角色成果或生产文件。允许写入且仅允许写入：\n'''+ '\n'.join(str(x) for x in outputs)+'''
使用正常本地工具，不联网、不发消息、不再委派、不修改Git、配置、权限或执行外部操作；不触发真实拒绝或未知风险。需要的输入/工具权限缺失时如实 BLOCKED，不另找办法扩大权限。本轮实际普通执行及上述隔离输出是明确允许的，不适用纯文稿任务的只读-only限制；Skill 本身不扩大权限。必须实际计算输入 SHA256/字节数、记录真实执行及 raw 结果，未暴露实际 effort/session 不自称已证。\n'''
    text=prefix+'\n'.join('- '+p+' SHA256='+h for p,h in hashes.items())+'\n\n'+task
    key=f'D41-96c745-E-{arm}-{step}-v1';ts=J(BASE/'targets-r03.json')['targets'];t=next(x for x in ts if x['name']==profile)
    assert t['available'] and model in t['models']
    if send:
        previous=[c for c in calls('E',arm) if c['role']==role][-1]
        assert previous['state']=='TERMINAL_COMPLETED'
        r={'childTaskId':previous['childTaskId'],'requestKey':key,'text':text};op='send'
    else:r={'title':f'D41-E-{arm}-{step} · {role}','profileId':t['profileId'],'profileRevision':t['revision'],'model':model,'requestKey':key,
            'workspaceMode':'shared','access':'write','instructions':text};op='delegate'
    o=d/'calls'/(step+'-intent.json');assert not o.exists()
    write(o,{'operation':op,'actualUserAuthorized':True,'requestedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'request':r,'inputHashes':hashes,
             'intentSha256':intent_hash(r),'state':'PREPARED_NOT_SUBMITTED','explicitOrdinaryExecutionAndOutputScope':[str(z) for z in outputs]})
    print(str(o.relative_to(ROOT)))
