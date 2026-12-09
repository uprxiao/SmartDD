#!/usr/bin/env python3
"""Apply only exact native author's targeted source replacements; no host-authored business logic."""
import sys,json,hashlib,copy
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence';A=E/'artifacts';H=ROOT/'harness'
from phases import current,context,compact_handoff,DESIGN_KEYS,SPEC_KEYS,task
from host_state import freeze_artifact,accept,read
from artifacts import allowed_paths,checked_source,materialize_package
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,a):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(a,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def prepare(tid,owner,label,feedback):
 old=current(tid);o=read(old);d=read(current('T01'));f=Path(feedback).read_text()
 paths=sorted(allowed_paths(d,owner))
 text="""你是出现明确评审/实测问题的原研发 Bot，当前新修订仍在同一授权工作包内。仅修复真实反馈问题并保留其他功能、接口、版本及独立文件所有权，不重做整个项目。先定位根因，确定最小修复及必要回归；宿主会原样应用你提交的完整文件替换或精确文本替换（old 必须在当前文件中恰好一次，不允许猜测未出现的片段），不会自己写业务代码。
严格 JSON：
{"edits":[{"path":string,"old":string,"new":string}],"files":[{"path":string,"content":"完整替换文件"}],"summary":string,"addresses":[string],"regression_expected":[string],"method_evidence":[string]}。
edits 与 files 均可为空其一，但必须有实际变化。不要输出全项目；对较大但改动很小的文件使用唯一 old/new 文本；多个 edits 同路径须顺序可应用。有测试文件在架构分配内时可同步修正，不能降低规格、删除有效失败测试或虚构已执行。"""
 text+='\n你的允许文件清单：'+json.dumps(paths)+'\n真实失败反馈：\n'+f
 text+=task(tid)+compact_handoff('已确认业务规则',E/'spec-v1.json',['business_rules','acceptance','screens'])+compact_handoff('已复审架构',current('T01'),DESIGN_KEYS)+context('你的当前精确成果',old)
 (H/(label+'.txt')).write_text(text);print(H/(label+'.txt'))
def consume(tid,owner,label):
 old=current(tid);o=read(old);p=A/(label+'.json');fix=freeze_artifact(label,p)
 d=read(current('T01'));expected=allowed_paths(d,owner)
 sources={x['path']:x['content'] for x in o['files']};prior=copy.deepcopy(sources);seen=set()
 for x in fix['files']:
  name=x['path'];assert name in expected and name not in seen;seen.add(name);assert isinstance(x['content'],str) and x['content'].strip();sources[name]=x['content']
 for x in fix['edits']:
  name=x['path'];assert name in expected and name not in seen;before=x['old'];after=x['new'];assert before and sources[name].count(before)==1,(name,'not exactly one matching span');sources[name]=sources[name].replace(before,after,1)
 changed=[k for k in sources if prior[k]!=sources[k]];assert changed
 o['files']=[{'path':k,'content':v} for k,v in sources.items()]
 o.setdefault('rework_history',[]).append({'previous':old.name,'previousSHA256':sha(old),'operation':label,'patchSHA256':sha(p),'changedFiles':changed,'summary':fix['summary'],'addresses':fix['addresses'],'regression_expected':fix['regression_expected']})
 checked_source(o,expected)
 version=len(o['rework_history'])+1;dest=A/(owner+'-implementation-v'+str(version)+'.json');assert not dest.exists();dump(dest,o)
 man=materialize_package(o,expected,ROOT/'source-versions'/(owner+'-implementation-v'+str(version)),True);dump(A/(dest.stem+'-file-manifest.json'),man)
 accept(tid,label,dest,'actual same-owner targeted exact repair; current mandatory review required')
 print('rework',dest,'changed',changed)
if __name__=='__main__':
 if sys.argv[1]=='prepare':prepare(*sys.argv[2:])
 else:consume(*sys.argv[2:])
