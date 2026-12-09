# DEV19 A 组独立复核（实际 U/I + DEV19a 只读）

- 原 DEV19 SHA256 `e024a594e9d427e36fa3c61d423d1f0261eff33e9027c242e0ce2ea23dadd370`：281 overlay + 19 资产全部一致（执行前后）；DEV18→DEV19 15 路径，11生产/4测试。
- 实际原 native helper SHA256 `870f4b99452aefa99a16ada9a5d28fc48b24a5b8b659b33fd7ff8a5270725ba3`，与已核 DEV18 一致。
- 选中 81/81 通过，0 失败；另外 133 由定向名称 filter 排除，不计通过或固有跳过。

## root-equivalent
退出 0，实际 vitest SHA `bc2103e6aa3f3af1bf850dee866ade5303ca958801e9b2a9e7a9fda7262cd3a5`；原命令、日志保存在同名目录。
- `src/main/quit-flow.test.ts`：{'passed': 1}
- `src/main/core/bots/work-launch.test.ts`：{'passed': 37}
- `src/main/core/files/attachment-routing-acceptance.test.ts`：{'passed': 6}
- `src/main/core/files/controller.test.ts`：{'passed': 5}
- `src/main/core/files/root-retry-controller.test.ts`：{'passed': 1}
- `src/renderer/features/bots/bots-workspace.test.tsx`：{'passed': 14}
- `src/renderer/features/agent-tasks/workspace-panels-store.test.ts`：{'passed': 1}
- `src/renderer/features/agent-tasks/workspace-panels.test.tsx`：{'passed': 5}

## ordinary-sources
退出 0，实际 vitest SHA `85cdca3d59a47f4dac0b1b9674493ac1141788355f6a2f5cfb8c6092924c2376`；原命令、日志保存在同名目录。
- `src/main/core/files/agent-sources.test.ts`：{'passed': 2}

## ordinary-attachment-renderer
退出 0，实际 vitest SHA `858f0d312ec13814e77d462a2a43d7754c174398270406a12f12727792a72ae1`；原命令、日志保存在同名目录。
- `src/renderer/features/agent-tasks/agent-task-view.test.tsx`：{'passed': 9, 'skipped': 133}

## 正式用例边界
- B034 U/部分 I：真实 Renderer 组件但 RPC 为合成，实际 Work SQLite/不可变文件，实际 native 私有单文档 broker 但 host 授权夹具为局部受控。当前/历史同名精确 ID/hash、只读、兄弟/非原 scope 拒绝、撤权及切 Work 均有分层记录；包App E、完整成果 Diff/真实视觉及合法重开不在本轮。
- A081 部分 I；真实 task/group 全 FileWorkspacePanel/历史 Artifact/真实工作目录、E/S 未全做。不可用同一局部附件替整条；不增加正式通过数。

## DEV19 独立代码复核（11生产路径，详见 JSON）
- **F1 FileService.requireDocument/readRequest:** Authorization checked current state but did not permanently invalidate lease after observed revoked/tampered bytes. Restore could make same old grant reusable.  后继：DEV19a assertDocumentProof aborts on observed authority failure; checks aborted first. Native returned SHA/size mismatch and MISSING/STALE_ROOT/CHANGED errors abort. No production changes by executor.
- **F2 Office/Pptx services require/serialize & unmount:** Ready cache intentionally retained for ordinary disconnected editable document; sealed readonly cached reads lacked new live authority and fresh original bytes.  后继：sealed marker; live check before/after cached/async result and abort/drop worker on invalidation; refuses Office reconnect for sealed; ordinary M14 behavior unchanged.
- **F3 HTML service protocol/webRequest/layout:** Ready isolated HTML bundle cached; protocol/webRequest and layout lacked new authority check until periodic heartbeat.  后继：sealed-specific liveAuthority current source assertion before protocol, webRequest, layout; drop/close native view+session resources on refusal.
- **F4 BotWorkService.attachmentPreviewSource:** Existing closure checked metadata and physical path, not later original identity for retained cache without disk read.  后继：new initial exact full hash and pre/post physical leaf dev/ino/size/mtimeNs/ctimeNs + nlink=1 pin; current commit/path/identity rechecked every authorize.
- **F5 FileService resourceSource, markdownRemoteImage, texSource:** Physical opaque UUID as media name could deny valid sealed media; TeX/remote image guards depended on suffix incidentally.  后继：logical proof.name for resource policy; explicit sealed TeX compile and remote image deny.
- **F6 Renderer selection and preview identity:** Same exact selected requirement after permanent loss could retain old component/lease because key relied only on fixed request.  后继：new selectionKey on every explicit sealed attachment click; component/effect binds it. No extra caller RPC field; ordinary task attachment semantics retained.

## DEV19a 只读复核
- 新 manifest SHA256 `3eacee54a8ac1cdd762e4d4914170f59704a77ef7341ed243e9b1719cf7c6ea5`，289 overlay + 19 approved assets 全一致；17 个 overlay delta。上述修正全部找到实际接线，未见直接路径/写权限扩大。未在本组重复执行新后继。
- Revocation claim should be precise: requests denied while stale and old lease permanently stopped when observed. No persistent authority epoch in metadata closure; an entirely unobserved revoke-and-restore transition is not proven permanent. Original B034 actually tests refusal while permission missing and legitimate fallback; do not extrapolate.
- Native error-abort currently lists MISSING/STALE_ROOT/CHANGED. Consider equally conservative sealed invalidation for explicit identity/access failures NOT_REGULAR/OUTSIDE_ROOT/PERMISSION. Other allowlisted operations still deny and no evidence of a new path/write scope.
- Bytes already delivered in a renderer or native display cannot be retroactively extracted by revocation; no immediate universal pixel/cache removal or true OS ACL claim. Actual fresh access goes through live guards; packaged UI/system flow is untested here.

## 资源
三套隔离 runner 和测试已结束，专属短临时目录检查空后仅删除这三项；私有原件与日志保留。进程表权限受限（ps EPERM），不扩大权限或尝试终止其他进程；未开 GUI，不连接模型、网络或日常实例，不改公共源/账。
