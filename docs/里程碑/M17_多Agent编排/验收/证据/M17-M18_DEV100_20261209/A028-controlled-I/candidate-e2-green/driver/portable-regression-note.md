# A028 可入库的最小完整本地集成回归建议（尚未安装或执行该抽取版）

## 文件和范围
- 建议文件名：`src/main/core/bots/missing-output-supplement-regression.test.ts`。旁边已有各个实际服务；无需新测试框架、供应商、App、系统权限或项目 Git 命令。
- `driver/missing-output-supplement-regression.test.ts` 从已经真实通过的 DEV100-I E2 提取：不再接受旧数据路径/恢复开关、不需要 `A028_GREEN_ROOT`、不写验收阶段大 JSON；内部 `mkdtemp(tmpdir())` 创建唯一新测试根，正常退出仅删除自建测试根，失败留自建根的诊断。删掉未使用的故障/旧根/方法选项和无效 helper；保留全部被验收生产服务/实际数据路径及逐步骤断言。使用现有 Vitest `scripts/run-tests.mjs` 及 Electron Node ABI。`fixture` 中的外部 native-carrier 和 qualification 只在测试进程/独立内存库内受控，绝不持久到正式业务库；实际 HostTools/质量/权限判断/旧结果读取/可信用户决定/同原Task派发/文档和证据均为生产实现。更新生产前需协调者复核、执行抽取版本并回归。
- 独立原 E2 是 `fixture.test.ts`，确切通过 1/1、6阶段，所有数据和物理关闭均核；抽取版仅对冻结源码进行 TypeScript semantic + noUnusedLocals 静态检查，0 errors，未实际运行。不要把 E2 通过率直接写成抽取版已跑。

## 常规执行建议（由协调者整合后执行）
```sh
pnpm test src/main/core/bots/missing-output-supplement-regression.test.ts --pool=forks --maxWorkers=1
```
正常完整项目测试照原 `pnpm test`。不需要硬编码验收私有目录、别的数据库或旧业务键。

## 保留的业务断言
1. 原确知已结束的受控 M14 自然语言/助手结果已收且真实消费，却无结构化产物；原 Gate BLOCKED，不自动创建 attempt 或 Git/复核 PASS。
2. 普通 Continue 仍不给 targeted 补证；可信本机新用户决定精确指定原 attempt，错目标/不可信拒，同键同义幂等、新键重复拒，正确单一授权只持久且 0 issuance。
3. 原合法负责人上下文才有精确固定 action。仅一个实际准备/一次原合法派发；同原 task/delegation/member/private workspace 及冻结 input/contract，旧 history/terminal/budget 不改，新 child turn 和预算仅一份。
4. 新原成员上下文实际必读 old exact manifest 两件原结果；每原件字节/全 SHA/原尾文已核，漏必读原件的正常文档提交拒且不新增 artifact、budget、effect。读全恰当资料后只交原已批准文档，原真实 deterministic validation/evidence 使当前 Gate PASS；旧结果 rev1/新结果 rev2 各真实保存并消费，无独立 reviewer 的假 PASS/交付。
5. 结束自身受控载体、显式 cleanup-only pause；原业务与旧证保全，0在途/unknown/queue/provider/secret/native qualification。

## 正式验收边界
原 M17-A028 A2.0/F4 是 U/I/E，另有实际软件错 SHA/worktree/未受权成果和真实 native 当前合法提交要求。此次 exact 本地受控文档 I 补证证明新增恢复合同可行；仍需真实授权环境中原生作者与软件类合法证据及真正 UI E，不据此将整条标为通过。DEV100 是候选源码，不是已经构建或装机的 DEV99 原包。
