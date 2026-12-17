# A098 · R604 实包与 R605 计划字段回归（部分）

[构建、任务、回执与校验摘要](writer/attempt-001/result.json)

R603 隔离签包，原确认稿经界面受理一次。同一负责人回合首次把目录中的 key、version 写入 13 处方法引用。用 botPlanDocumentSchema 回放原始两稿，首稿仅有 39 项方法错误（缺 capabilityId、缺 reason、额外键各 13），次稿有效。负责人自行修正后唯一运行封存，主架实验、研发自测和 QA 的批准各指向不同成员。

在原始 Git 基线上，主架用只读实验比较精确和规范化匹配。核验两组共 8 个输入的原始输出、退出码、摘要、提交和树，规范化分别误收 3、2 项。取证时设计尚未独审。仍需核对设计放行顺序、同一独架实现复审、独立 QA 与交付。

R605 根据计划 schema 在负责人上下文列出方法引用字段、来源及理由要求。隔离副本运行 node scripts/run-tests.mjs src/main/core/bots/missing-output-supplement-regression.test.ts，A097 上下文断言先红后绿，全文件 41/41，另原稿回放 1/1，tsc --noEmit -p tsconfig.node.json 通过。R603 未含此提示，实包效果待新构建复验。原始计划及日志留在隔离目录。
