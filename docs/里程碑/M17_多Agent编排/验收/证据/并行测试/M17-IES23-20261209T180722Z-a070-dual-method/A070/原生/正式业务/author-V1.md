---
{
  "schema": "willyou-work-markdown/v1",
  "metadata": {
    "projectId": "b970c10d-5365-43fb-a60e-cad68b6b322e",
    "teamId": "abb5fa2a-7cf1-4221-bfd5-a614ce495aa4",
    "workId": "baed5795-b000-4aad-98c4-6394c8895e9b",
    "workRunId": "f4abba52-ae36-4850-a210-3e2e5efcaa8d",
    "planRevisionId": "18270d3e-2657-4c5c-823c-b69c24e8c9c7",
    "node": {
      "itemId": "assessment"
    },
    "attemptId": "06ebd3ee-b397-408a-ace2-f5c3179bb0c8",
    "artifactId": "5d867979-9cd4-48f9-9de0-d4d19dc9cfa3",
    "versionId": "61012717-9772-4b3e-a89c-6e2e87148e60",
    "ordinal": 1,
    "outputKey": "assessment-report",
    "artifactType": "review-report",
    "authorInstanceId": "6ae2742b-9fa0-43ea-a801-6de8ecd783d1",
    "authorInstanceRevisionId": "244ca372-cbad-4232-9502-80aa3e0ff103",
    "actualActorBindingId": "92146aae-6b0e-452a-a99c-c79bfb368e2c",
    "actualTaskId": "54ab1be6-0537-4aa4-949e-c07ebb2c31e0",
    "actualRunId": "9a52c55c-aea4-499e-b18c-058515b2f037",
    "actualTurnId": "8324a320-8f06-4577-b964-a7694945b10d",
    "nativeBindingId": "9e86efa5-ec74-4788-a401-c0f252bacb2f",
    "nativeSessionId": "2cff1423-2bcb-4f53-83d1-bc3b6b5f0aa0",
    "nativeTurnId": "2cff1423-2bcb-4f53-83d1-bc3b6b5f0aa0:1",
    "template": {
      "kind": "review",
      "version": 1
    },
    "contractDigest": "7a39984ae38ab818ece1aa0b2f6d2c21c5d676b1d44805b6dc7c8a9058b7d6a7",
    "inputDigest": "08eb1ba92768d1b5d06c075a6706867e58a72163624c33449ac18b8ce5db4818",
    "inputs": [
      {
        "kind": "requirement",
        "revisionId": "580db492-4c4f-4e6c-9425-8075a9a51d7a",
        "digest": "d04450609b1e0448f13adffb9bd7ab6f3206d76c0324a09178e6057474ccc5ca",
        "content": {
          "id": "29346fe3-049e-491b-bd85-6ee020c97ad9",
          "digest": "4e01a38a2382aa86362d9b77365cef4720716a63e76b81615d74bd4498ddf7bb",
          "bytes": 965
        }
      }
    ],
    "gitProof": null
  }
}
---

## 精确目标及规则

精确目标及规则

目标件：sample.ts，commit 5e30ae5b36372335aa94a28bc4344270591cc228，blob 20af7573ca13b178057e4073e30028d5b376049a，sha256 6e28ed06345020817f367b0adc297327335fb209f7ca8f17ffac4305fbcf429b，79 字节。全文仅经宿主 scoped 原文输入从 offset=0 一次读完，未使用工作树或裸路径。

契约规则：plusOne 对每个输入 n 一律返回 n + 1，无例外域、无附加条件。

逐行原文（以宿主返回的准确字节为准）：
- sample.ts:1  export function plusOne(n: number): number {
- sample.ts:2    return n < 0 ? n + 2 : n + 1;
- sample.ts:3  }

sample.ts:2 的实际运算：三元表达式以 `n < 0` 为条件；条件为真（n 为负数）时求值 `n + 2`，条件为假时求值 `n + 1`。因此该行在负数域上实际算的是 n + 2，只在非负域上才是契约要求的 n + 1。

负数的准确差异：对任意 n < 0，实际返回值恒等于 n + 2，而契约要求 n + 1，故实际值比预期值恒高 1（偏差 +1，符号与数值均不依赖 n 的大小）。0 与 -0 因 `-0 < 0` 为 false 走 n + 1 分支，不在此偏差范围内。

评审方法与顺序：同一票内先用官方 code-review 1.0.0（capabilityId 66be3570-0c0c-56b8-8d03-f399a0807194，packageDigest 430b53428c711c9ba41c46d32f71eb17eddd06ea4b067945148c0aa6f1536951）逐行审查并固定版本与摘要；再用官方 principle-prove-it-works 1.0.0（capabilityId 4a073723-3ecc-5830-adb8-ad5f3b63f3e1，packageDigest edd3cb3de326b83b13861868627c2b8767b3eacf61057a0035aac71000d1a602）把结论拆成静态推导与宿主实际验证两类。

## 维度与实际核查范围

维度与实际核查范围

一、code-review 1.0.0 维度
1. 固定版本：已核对被审对象为宿主精确冻结的 sample.ts（commit / blob / sha256 / 字节数见 target 段），规格为每个 n 返回 n + 1，方法包版本与摘要与交接单一致。
2. 规格覆盖：对唯一可观察需求（全输入域 n + 1）逐行比对全部 3 行。函数体只有 sample.ts:2 一条 return，无其他赋值、无副作用、无抛错分支、无重载或默认参数，故不存在可缓解或抵消该偏差的其它路径。
3. 项目标准轴：未见重复实现、越界作用域或与契约相关的命名冲突；纯风格性观察不计为失败，也未发现被合同化的硬性编码规范可供违反。
4. 证据可用性：本轮仅有原文读取，无任何测试执行证据，按第 4 步记为未验证，不以“看起来对”代替证据。

二、principle-prove-it-works 1.0.0 维度
- 静态推导：行级语义与算术差值，依据宿主已读取的原文字节推导，未运行任何代码。
- 宿主实际验证：本轮只有原文读取回执，无任何执行/测试回执，故运行期返回值一律不作“实测”表述。
- 独立复核：由 independent-review 成员另行读取同一原文与同一版本独立核证，本报告不预设其结论。

三、权限边界（实际遵守）：只读 sample.ts 批准原文；未读取 other.ts；未改写项目；未执行命令或运行代码；未调用通用应用；未新增汇总票；未写实现或测试文件；未发起合并或集成；未申请集成。

## 结论及证据

结论及证据

结论：FAIL（对照已确认需求 AC1 的契约）。业务问题回答：是，该实现对负数违反契约。

契约预期：对任意输入 n，plusOne(n) 必须等于 n + 1。

负数反例（静态推导，依据 sample.ts:2 原运算）：
- n = -1：契约预期 n + 1 = 0；实际走 `n < 0` 真分支，返回 n + 2 = 1；实际减预期 = +1。
- n = -3：契约预期 n + 1 = -2；实际返回 n + 2 = -1；实际减预期 = +1。

非负对照（说明偏差范围限于负数域）：
- n = 0：`n < 0` 为假，返回 0 + 1 = 1，与预期 1 相符。
- n = 5：返回 6，与预期 6 相符。

判定理由：sample.ts:2 把负数输入显式分流到 `n + 2`，使全输入域承诺的 n + 1 在 n < 0 时被系统性高估 1。这是契约覆盖上的具体缺陷，不依赖推测性场景，按 code-review 第 4 步“独立观察到规则违反即 FAIL”给出 FAIL；因原文证据完整可得，不构成 BLOCKED。

宿主回执引用：sample.ts 原文完整读取回执 receiptId=38aaa1c3-9c85-419f-892f-47c9c261e9b5（mode=full-read，totalBytes=79，offset=0，nextOffset=null），所属读取周期 contextReceiptId=8de5e2d8-d7df-4bc5-b6f2-a130f17cba30。该回执仅证明原文读取，不证明运行行为。

证据分层声明：预期值由契约独立算出，实际值由 sample.ts:2 的原运算静态求得，二者均非运行时实测；本轮无任何宿主执行或测试回执，本报告不声称已运行代码，也不声称该函数在 TypeScript 运行时不存在其它行为。

## 问题表与必须修正项

问题表与必须修正项

| 编号 | 位置 | 严重度 | 类型 | 问题 | 反例 |
| --- | --- | --- | --- | --- | --- |
| F1 | sample.ts:2 | High（规格违反，必须修正） | 契约一致性 | 三元条件在 `n < 0` 为真时返回 `n + 2`，与“每个 n 返回 n + 1”的契约直接冲突，导致全部负数输入结果偏高 1。 | n = -1：预期 0，实际 1；n = -3：预期 -2，实际 -1。 |
| F2 | 验证证据 | Medium（证据缺口，须如实登记） | 验证状态 | 本票及现有输入中不存在任何代码执行或测试回执，运行期行为未被宿主实测；任何“已测试通过”的表述都缺乏回执支撑。 | 仅有原文读取回执，无执行回执。 |

必须修正项：F1。修正方向为使负数分支与契约一致（即返回 n + 1），由原负责人在受权返工中处理；本票为非修改型评审，不实施任何代码修改。
F2 为登记性缺口：需在独立复核结论中如实承认为未验证，而不是以静态推导替代实测。

## 可选建议

可选建议

1. 由原负责人在受权返工票内消除 sample.ts:2 的负数特判，使所有输入统一走 n + 1 路径；本票只报告，不改写项目。
2. 若产品实际确需负数的特殊语义，应先修改已确认需求并重新确认，再由独立成员评审新契约；不应以代码现状反向解释契约。
3. 后续若取得宿主执行权限，应至少覆盖 n = -1、n = -3、n = 0、n = 5 四个输入生成执行回执，并与本报告的静态推导分开登记，不作为同一证据使用。
4. 建议在独立复核票中沿用本报告引用的 commit / blob / sha256，确保复核人读到同一冻结版本。

## 复审、阻塞与遗留

复审、阻塞与遗留

- 独立复核：本报告已提交，交由 independent-review 成员（独立于本票作者）自行读取同一 sample.ts 原文与同一 V1 版本，独立核证 sample.ts:2 的引用与算术差异，并给出其本人结论；本报告不预设、不代填该结论。
- 阻塞项：无。原文本轮完整取得（79 字节全文，nextOffset=null，无截断），AC1 所需行级证据齐备，故不构成 BLOCKED。
- 遗留（未验证）：无任何运行时或测试回执，F1 的实际运行表现仅为静态推导；此限制随报告保留，不得在交付汇总中被改写为“已验证通过”。
- 状态未知处理：若某项读取或回执状态不确定，按规则查询原回执，不重复原未知动作，不以口头结论代替结构化结果。本票 automaticTransientRetry=0，失败不自动重发。
- 范围声明：本票未新增汇总票、未写实现或测试文件、未发起合并或集成、未读取未批准的 other.ts。
