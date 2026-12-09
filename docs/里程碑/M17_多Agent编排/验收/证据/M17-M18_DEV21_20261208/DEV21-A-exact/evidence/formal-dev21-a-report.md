# DEV21 A 组独立实际验收及未证边界

- 冻结 manifest `fb582e25da845963066051ce8cfb62151bd65d0852e632f13f7719a3150582ef`，295 overlay+19 approved assets 全部执行前后哈希一致。
- DEV20→DEV21 15 路径、11 生产/4 测试；全部 11 生产实际路径和只读接线细节见 JSON。
- 选中唯一断言108：107绿、1真实产品红；固定4条额外复验不重复计；名称筛除并非失败或固有 skip。

## root-equivalent
实际 exit 0, vitest SHA `8afa876bc42f24530788da0395ec300e8900b14cb25f994ff248af66f117ab89`；逐原命令/标准输出/断言文本保留。
- `src/renderer/core/navigation.test.ts` {'passed': 1}
- `src/main/core/bots/plan-service.test.ts` {'passed': 1, 'skipped': 63}
- `src/renderer/features/agent-tasks/workspace-panels.test.tsx` {'passed': 1, 'skipped': 5}
- `src/renderer/features/bots/bots-workspace.test.tsx` {'passed': 1, 'skipped': 14}

## ordinary-diff-workspace
实际 exit 0, vitest SHA `c3b63861500373dfa5282dda7e850ac70021162ae00ca8b3eb51b7584d5c8acb`；逐原命令/标准输出/断言文本保留。
- `src/renderer/core/navigation.test.ts` {'passed': 1}
- `src/main/core/agent/git-workspaces.test.ts` {'passed': 8}
- `src/main/core/agent/turn-diffs.test.ts` {'passed': 11}
- `src/renderer/features/bots/bots-workspace.test.tsx` {'passed': 15}
- `src/renderer/features/agent-tasks/workspace-panels-store.test.ts` {'passed': 1}
- `src/renderer/features/agent-tasks/workspace-panels.test.tsx` {'passed': 6}

## artifact-plan-main
实际 exit 0, vitest SHA `56bf61d280c16deb53c67ce17743104b053939026941d2ca39d8b0ad64768f3a`；逐原命令/标准输出/断言文本保留。
- `src/main/core/bots/plan-service.test.ts` {'passed': 64}

## independent
实际 exit 1, vitest SHA `24c120e767bdc3853451bae85c2ab8412475aa2966092735a84ed70a737eb736`；逐原命令/标准输出/断言文本保留。
- `src/main/core/bots/plan-service-dev21-a-private.test.ts` {'failed': 1, 'passed': 1, 'skipped': 64}

## 独立正式判据
- B034/A081/A082：实际本地 Git/Work SQLite/原物理成果及分段SHA；合成具名当前 Native/受管准入仅为夹具。真实 V1/V2 的旧对象比对、错误scope/ref/hash/base、撤权中结果拒回，原 HEAD/index/DB账无新写；本组实际页100+26、Unicode路径、物理根缺失（真实 worker 已返回后拒绝 RPC结果）通过。
- **新产品红**：普通后续文件展示属性提交使同一旧精确V1从文本 +1/-1 和真实完整原前/后变为 binary/null/patch=null。旧基础和V1对象未变化。此用例不凭换断言/重跑掩盖，保留独立原红。后继修复须同原测试回放且不动普通 M14。
- 源码审阅另记非UTF8路径明确不可展示、历史源摘要不是公钥签名、实际系统ACL不由Git应用级环境代证。
- 原 B034 整体不计通过；A081/A082 E/S及精确文件引用、实际原生工作权限、真实浏览器/PTY其余判据独立。

## Native 真实资格
唯一生产 `BotNativeQualification` 未安装第二个实际QualifiedNativeRuntime，四必需边界及实际control/evidence/group都不存在可信供应者。A089–091三项实际驱动自然与手动压缩、A072/A103系统ACL/实际scope、A070/073/104实际方法读取消费、A011/066/095真实模型/effort/预算、实际业务准入/派发/取消/交付/答疑继续保留。受控测试未放宽。

## 其余可自主局部
见JSON优先级与原ID：B035/B031/B036及A082合法原浏览器/PTY局部；B034/A081/A082精确Diff新包独立E；A014/016/017/B023真正prepared/rejected历史；B027/A080/B028/029准确持久原记录页面；A087/A061其他真实物理崩溃切点；B068仅有确证两经审官方版本包才可执行。

## 资源
三套固定/普通全量+一套独立 runner 已结束；专属4个短TMP只含runner缓存并删除，完整私有源码原件/原命令/红绿记录保留。不接触App/GUI/真实账号/provider/外网，不修改公共生产或验收账。
