# DEV20 真实封存附件 Electron IPC 深代理异常修正（2026-12-08）

- DEV19b 实包实际点击需求 V2 只读附件后 renderer 全黑。[原生产两次实际同一故障及单击根因原证](../M17-M18_DEV19_20261208/DEV19b-E-B034-A081-B/coverage-red.json)（真实详细 exception: An object could not be cloned.），不是读了同名文件或测试选择器误报。MobX Panels 深代理的 request 及内层 origin 直接送入 Electron structured clone，且 effect 中同步异常逸出 Promise 链，导致 UI 卸载。
- [当前源清单](DEV20-source-manifest.json) SHA a068a774f5927d93e6000ed57c58688b3669134d9edf26c6f45b812af3874428，290+19项，较 DEV19b 只改真实预览renderer一文件及新增一专项测试。只显式投影现有严格RPC所需原标识和内层 origin 为普通 DTO，真同步/异步异常均局部显示；不改变封存文件权限、数据、需求或预览内容。不复刻另一系统。
- 真实 MobX observable 的 V8 clone [原两个同断言红（原生产）](DEV20-clone-red/vitest.json)；[同新3/3绿](DEV20-clone-green/vitest.json)，[受影响原工作区/普通附件及新组23/23](DEV20-targeted/vitest.json)，node/web0/0。实际包同物理隔离根原合同复验已完成（见下）；旧真实 renderer failure 不因单测绿而抹去。
- [309 项包源核对](DEV20-package-overlay.json)。当前为已构建且完成附件专项真实复验的隔离开发候选，不安装、提交、推送或发布。原历史 Git 差异、完整真实 Native 业务运行及其余验收层仍待。

- [DEV20 精确构建及四个二进制后验](DEV20-postbuild.json)：exit0＋六真实 packaged smoke，asar SHA-256 1ca81b24a16279a5cefc0333be87bf17c16d91224bca516144b896a26e669574，exe SHA-256 41af8a6383933f2dc1e823a7284ade134817ec6733c649b0ca2640593d12db0c；309构建源去向全核，未安装。
- [独立 B 同原物理根 11/11 实际附件 E 通过](DEV20-E-B034-A081-B/coverage-final.json)（SHA-256 badd99be2bb7b7c6d2dceace81ce87b606cd07d2e85265961418539a7c799808；[摘要](DEV20-E-B034-A081-B/coverage-final.md)）：实际普通同名文件、V2→原生菜单 V1→同版重选、准确原 FileBuffer/只读、实际输入保存不改字节；同字节替换、缺失、原件篡改明确拒，恢复前原 grant 永久失效，重新实际 UI 生成新身份。跨P1另一Work/P2/回P1 V2 无错读。9实际打开独立 lease，20附诊断，所有原件及5配置/内容表、计数、FK末态保持。准确PID59170正常退出0、0 renderer error/exception，旧黑屏不改；仅 B034/A081 的附件子合同闭合，仍缺历史成果 Git Diff、真实 Native 及要求的系统层。
