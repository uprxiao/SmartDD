# A058 F3 仓储小工具

三个独立 Node ESM 模块，每票只写自己实现与测试文件，不引入依赖、网络、外部服务或 shared module。每项验收只使用其本票模块。作者测试和独立 oracle 分开执行。

整数统一使用 BigInt，包括任意大整数，不自动接受普通 Number、布尔或文本。输入类型错误抛 TypeError，业务值非法抛 name 为 ValueError 的异常。Node 中普通数组对应原可变 list，冻结数组对应原 tuple。分类集合使用保持插入顺序的 Map，比较按 Unicode 代码点逐一排序，保留零量、区分大小写。这些映射保留原 Python 整数精度、行与列表的类型区分和字典顺序。

- X 的 f3-count-label.mjs 导出 count_label(count)。判断精确非负整数，0 为 empty，1 为 1 item，其余为 n items。f3-count-label.test.mjs 支持 AC01、AC02。
- Y 的 f3-batch-totals.mjs 导出 category_totals(rows) 和 grand_total(rows)。rows 是可变数组，各行是恰两项的冻结数组，分类为非空且无首尾空白的字符串，数量为非负 bigint。空输入返回空 Map 或零 BigInt，合法输入不改写。按 Python Unicode 空白保留原分类合法性，不折叠大小写。f3-batch-totals.test.mjs 支持 AC03、AC04。
- Z 的 f3-stock-state.mjs 导出 stock_state(on_hand, reorder_point)。任何返回前验证两项非负 bigint，库存为零返回 empty，非零且不超过阈值为 low，其余为 ready。f3-stock-state.test.mjs 支持 AC05、AC06。

| 编号 | 客观业务验收 |
| --- | --- |
| AC01 | 数量文案：0、1、多个、大数量符合固定文本。 |
| AC02 | 数量文案：负整数与错误类型的异常契约正确（含 bool）。 |
| AC03 | 分类聚合：重复分类、零量、区分大小写、排序、空输入、总量、输入不变。 |
| AC04 | 分类聚合：两个 API 对非法输入、行结构、字段类型、空白及负数均严格拒绝；验证全部行。 |
| AC05 | 库存状态：empty/low/ready、阈值相等、阈值为零、大数量边界。 |
| AC06 | 库存状态：两参数负数或错误类型异常正确，0 库存亦不得省略阈值校验。 |

X、Y、Z 无依赖。三票各有真实独立 worktree。X 由 A 实际执行、B 独立审核，Y/Z 由同一稳定 C 实际执行、D 独立审核。负责人 L 与 C 不是同一个稳定实例。票级执行各两条 AC。业务对照最后在独立审验环境对准确的三票最新材料完整验证六条及作者原单测。原 A058 仍需生产宿主真实队列、正常退出同物理库、冷开未继续零启动、选定原键第一次真实继续、重复继续拒绝、其余任务与历史保持。
