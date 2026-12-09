from pathlib import Path
import json, hashlib, datetime
D=Path(__file__).resolve().parent.parent; R=D.parent; E=D/'evidence'
sha=lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
F=json.loads((E/'freeze.json').read_text()); X=json.loads((E/'execution.json').read_text())
B=R/'DEV19a-source'; manifestA=R/'DEV19a-source-manifest.json'; a=json.loads(manifestA.read_text()); old=json.loads((D/'source-manifest.json').read_text())
checks=[]
for p,m in [(D/'source',D/'source-manifest.json'),(B,manifestA)]:
 j=json.loads(m.read_text()); mismatches=[]
 for category in ['overlay','approvedAssets']:
  for row in j[category]:
   file=p/row['path']; actual=sha(file) if file.is_file() else None
   if actual!=row['sha256']: mismatches.append({'path':row['path'],'expected':row['sha256'],'actual':actual})
 checks.append({'source':str(p),'manifest':str(m),'sha256':sha(m),'overlay':len(j['overlay']),'approvedAssets':len(j['approvedAssets']),'mismatches':mismatches})
assert not any(c['mismatches'] for c in checks)
pre={x['path']:x['sha256'] for x in old['overlay']}; post={x['path']:x['sha256'] for x in a['overlay']}
a_delta=[{'path':p,'oldOverlaySHA':pre.get(p),'newOverlaySHA':post.get(p)} for p in sorted(pre.keys()|post.keys()) if pre.get(p)!=post.get(p)]
paths={i['path']:i for i in F['delta'] if i['kind']=='production'}
audits={
 'src/main/core/bots/content-store.ts':'committedLocation reads committed operation and strict matching owner, project, kind, reference digest/size. Private owner directory chain validated physical/canonical; attachmentLocation host-only exact leaf. Initial byte read verifies actual length/SHA, no caller-provided path.',
 'src/main/core/bots/work-service.ts':'attachmentPreviewSource selects exact Work + original origin + active project/team/task + stored requirement revision and attachment ID/digest. Same name does not identify content; older legitimate version allowed intentionally. DEV19 authorizer rechecks metadata/path but not immutable physical pin; fixed DEV19a.',
 'src/main/core/files/controller.ts':'trusted current main-frame owner, validates strict scoped request, checks frame current and authority after open and closes issued doc on failure; owner release on navigation or destruction. No renderer filesystem path in sealed request.',
 'src/main/core/files/file-service.ts':'native inspect-root then exact private stat/read/chunk, document ref owner/generation bound, readonly; private lease never registered as root. Root browser/list/new-open, terminal, external app/copy, watchers/Git/LSP cannot use it. Related resource denied, write/checkpoint/draft resolution denied. Original metadata and native read hash/size verified. Found DEV19 revocation and caches/name policy details below.',
 'src/main/core/files/roots.ts':'optional host documentProof, no private root registry issuance; capability remains only per-document lease.',
 'src/main/rpc.ts':'host closure passes lookup based on BotWorkService, not a caller path; only scoped existing file RPC.',
 'src/renderer/features/agent-tasks/message-attachment-preview.tsx':'reuse original FileBuffer/FileContent, readonly/source label and sealed external web link block; cleanup closes current issued doc, late stale open closes itself. DEV19 same-request reselect identity gap; sealed-only nonce fixed DEV19a.',
 'src/renderer/features/agent-tasks/workspace-panels-store.ts':'selection union only contains structured scope/ref/title/version/digest, no stored path or bytes; existing ordinary message attachments retained.',
 'src/renderer/features/agent-tasks/workspace-panels.tsx':'existing attachment panel mounted per selected origin; sealed component receives structured exact request. Old Work selection closes rather than resolving by basename.',
 'src/renderer/features/bots/work-group.tsx':'click chooses exact current or explicit historical requirement, original scope; changing Work closes selection. No start/stop run action in preview. DEV19a adds new selection key per explicit click.',
 'src/shared/bot-work.ts':'strict lookup schema uses WorkOriginScope, revisionId, attachmentId; refuses additional filesystem location or arbitrary source.'}
assert set(paths)==set(audits)
for item in X:
 p=D/item['name']; j=json.loads((p/'vitest.json').read_text()); files=[]
 for t in j['testResults']:
  name=t['name'].split('/source/')[-1]; ss=t['assertionResults']; by={v:sum(q['status']==v for q in ss) for v in sorted({q['status'] for q in ss})}
  files.append({'file':name,'counts':by,'passedAssertions':[q['title'] for q in ss if q['status']=='passed']})
 item['files']=files; item['command']=str(p/'command.json'); item['testReport']=str(p/'vitest.json'); item['output']=str(p/'output.txt')
report={'scope':'DEV19 independent U/I run and defensive review of DEV19a source successor; no DEV19a execution in this group','formal':['M18-B034','M17-A081'],'timestampUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(), 'freezeChecks':checks,'deltaDEV19': F['delta'],'reviewed11ProductionPaths':audits,'nativeBroker':{'path':str(D/'native/willyou-files'),'sha256':sha(D/'native/willyou-files'),'relation':'same exact DEV18-approved compiled broker; native source tree unchanged'}, 'execution':X,'selected':81,'passed':81,'failed':0,'excludedByNameFilter':133,'formalLayerEvidence':{
 'M18-B034':{'U':'selected actual renderer components and store under synthetic RPC; clicks current V2 and explicit history V1, exact scope/revision attachment, closes on Work switch. Actual application UI not run.', 'I':'actual Work service/SQLite commit+owner/version/original byte records; actual native helper and FileService private readonly document operations with synthetic host authorization; actual controller and panel tests. This is not one full packaged App journey through real file panel.', 'E':'not executed. Exact result/Diff and user-visible readonly/version/invalid/current recovery at packaged app remain independently required. Entire original B034 not PASS.'},
 'M17-A081':{'I':'local selected attachment integration and ordinary panel/source regression only; exact original scope and no native dispatch in this group. Does not prove all task+group FileWorkspacePanel/actual Artifact history/source/working-directory cases.', 'E':'not executed','S':'not executed (actual local native byte broker I is not real system ACL or actual business dispatch)','overall':'partially verified; not complete.'}},
 'findingsOnDEV19':[
 {'id':'F1','source':'FileService.requireDocument/readRequest','observation':'Authorization checked current state but did not permanently invalidate lease after observed revoked/tampered bytes. Restore could make same old grant reusable.','successor':'DEV19a assertDocumentProof aborts on observed authority failure; checks aborted first. Native returned SHA/size mismatch and MISSING/STALE_ROOT/CHANGED errors abort. No production changes by executor.'},
 {'id':'F2','source':'Office/Pptx services require/serialize & unmount','observation':'Ready cache intentionally retained for ordinary disconnected editable document; sealed readonly cached reads lacked new live authority and fresh original bytes.','successor':'sealed marker; live check before/after cached/async result and abort/drop worker on invalidation; refuses Office reconnect for sealed; ordinary M14 behavior unchanged.'},
 {'id':'F3','source':'HTML service protocol/webRequest/layout','observation':'Ready isolated HTML bundle cached; protocol/webRequest and layout lacked new authority check until periodic heartbeat.','successor':'sealed-specific liveAuthority current source assertion before protocol, webRequest, layout; drop/close native view+session resources on refusal.'},
 {'id':'F4','source':'BotWorkService.attachmentPreviewSource','observation':'Existing closure checked metadata and physical path, not later original identity for retained cache without disk read.','successor':'new initial exact full hash and pre/post physical leaf dev/ino/size/mtimeNs/ctimeNs + nlink=1 pin; current commit/path/identity rechecked every authorize.'},
 {'id':'F5','source':'FileService resourceSource, markdownRemoteImage, texSource','observation':'Physical opaque UUID as media name could deny valid sealed media; TeX/remote image guards depended on suffix incidentally.','successor':'logical proof.name for resource policy; explicit sealed TeX compile and remote image deny.'},
 {'id':'F6','source':'Renderer selection and preview identity','observation':'Same exact selected requirement after permanent loss could retain old component/lease because key relied only on fixed request.', 'successor':'new selectionKey on every explicit sealed attachment click; component/effect binds it. No extra caller RPC field; ordinary task attachment semantics retained.'}],
 'successorReadOnlyReview':{'deltaOverlay':a_delta,'result':'All 289+19 manifest entries rehashed; by source review, the above necessary protective changes are connected. No new direct path or write grant identified. Parent independently executes successor tests; this report is not successor green evidence.', 'limits':[
 'Revocation claim should be precise: requests denied while stale and old lease permanently stopped when observed. No persistent authority epoch in metadata closure; an entirely unobserved revoke-and-restore transition is not proven permanent. Original B034 actually tests refusal while permission missing and legitimate fallback; do not extrapolate.',
 'Native error-abort currently lists MISSING/STALE_ROOT/CHANGED. Consider equally conservative sealed invalidation for explicit identity/access failures NOT_REGULAR/OUTSIDE_ROOT/PERMISSION. Other allowlisted operations still deny and no evidence of a new path/write scope.',
 'Bytes already delivered in a renderer or native display cannot be retroactively extracted by revocation; no immediate universal pixel/cache removal or true OS ACL claim. Actual fresh access goes through live guards; packaged UI/system flow is untested here.']},
 'resources':{'allRunnerSubprocessesExited':True,'allThreeTestExit0':True,'ownedShortTMPDirs':'empty then removed (three exact wy19-a-* from command records)','processTable':'ps denied by sandbox; no extra process enumeration or termination attempted','guiOpened':False,'networkOrProvider':False,'sharedProductionOrLedgerModified':False,'evidenceRetained':True}}
(E/'formal-dev19-a-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
md=['# DEV19 A 组独立复核（实际 U/I + DEV19a 只读）','',f'- 原 DEV19 SHA256 `{checks[0]["sha256"]}`：281 overlay + 19 资产全部一致（执行前后）；DEV18→DEV19 15 路径，11生产/4测试。','- 实际原 native helper SHA256 `'+report['nativeBroker']['sha256']+'`，与已核 DEV18 一致。','- 选中 81/81 通过，0 失败；另外 133 由定向名称 filter 排除，不计通过或固有跳过。','']
for suite in X:
 md+=['## '+suite['name'],f'退出 {suite["exit"]}，实际 vitest SHA `{suite["vitestSHA256"]}`；原命令、日志保存在同名目录。']
 for file in suite['files']: md+=['- `'+file['file']+'`：'+str(file['counts'])]
 md+=['']
md+=['## 正式用例边界','- B034 U/部分 I：真实 Renderer 组件但 RPC 为合成，实际 Work SQLite/不可变文件，实际 native 私有单文档 broker 但 host 授权夹具为局部受控。当前/历史同名精确 ID/hash、只读、兄弟/非原 scope 拒绝、撤权及切 Work 均有分层记录；包App E、完整成果 Diff/真实视觉及合法重开不在本轮。','- A081 部分 I；真实 task/group 全 FileWorkspacePanel/历史 Artifact/真实工作目录、E/S 未全做。不可用同一局部附件替整条；不增加正式通过数。','','## DEV19 独立代码复核（11生产路径，详见 JSON）']
for finding in report['findingsOnDEV19']:
 md+=[f'- **{finding["id"]} {finding["source"]}:** {finding["observation"]}  后继：{finding["successor"]}']
md+=['','## DEV19a 只读复核','- 新 manifest SHA256 `'+checks[1]['sha256']+'`，289 overlay + 19 approved assets 全一致；17 个 overlay delta。上述修正全部找到实际接线，未见直接路径/写权限扩大。未在本组重复执行新后继。']
for limitation in report['successorReadOnlyReview']['limits']: md+=['- '+limitation]
md+=['','## 资源','三套隔离 runner 和测试已结束，专属短临时目录检查空后仅删除这三项；私有原件与日志保留。进程表权限受限（ps EPERM），不扩大权限或尝试终止其他进程；未开 GUI，不连接模型、网络或日常实例，不改公共源/账。']
(E/'formal-dev19-a-report.md').write_text('\n'.join(md)+'\n')
print('json',sha(E/'formal-dev19-a-report.json')); print('md',sha(E/'formal-dev19-a-report.md'))
