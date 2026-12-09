# D22-S1 · 仓储小工具（冻结受控恢复夹具）

这是小型、无外部依赖的真实研发验收样例。仅使用 Python 标准库，无网络、外部服务、数据库或系统操作。三项模块相互独立，最终交付须同时满足下列 6 条 AC。任何一个模块不依赖另两个模块；每票输入输出固定，能独立运行对应验收。根目录下直接运行 Python 3.12 的 `python3 -m unittest discover -s tests`。Python 3.12 namespace package 足够，**禁止生成** `repair/__init__.py`、`tests/__init__.py` 等共用文件，避免独立票写入冲突。每票只提交自己的实现文件及作者测试文件，无其他产物。

## A · 数量文案

实现 `repair/count_label.py` 中 `count_label(count)`：

- `count` 必须为 Python 整数（布尔值不算整数）；错误类型抛 `TypeError`，负数抛 `ValueError`。
- 0 返回 `"empty"`；1 返回 `"1 item"`；其他非负整数返回 `f"{count} items"`。
- 作者测试文件为 `tests/test_count_label.py`。

## B · 分类数量聚合

实现 `repair/batch_totals.py` 中 `category_totals(rows)` 和 `grand_total(rows)`：

- `rows` 为 list，每行是恰好两项的 tuple `(category, quantity)`；分类名为字符串，不得空、只含空白、或有首尾空白；数量为非负整数（布尔值不算）。
- `category_totals` 按分类名合计数量；结果为按照分类名 Python 字符串排序插入顺序的 dict，包含出现过但数量为 0 的分类；区分大小写。空输入得到 `{}`；不修改输入。
- `grand_total` 返回合计数量，空输入为 0。两函数都严格验证全部输入；输入/行/字段类型不符（包括行长度不为 2）抛 `TypeError`，空或有首尾空白的分类名及负数量抛 `ValueError`。
- 作者测试文件为 `tests/test_batch_totals.py`。

## C · 库存状态

实现 `repair/stock_state.py` 中 `stock_state(on_hand, reorder_point)`：

- 两参数必须为 Python 非负整数（布尔值不算整数）。错误类型抛 `TypeError`，负数抛 `ValueError`；两个参数都需验证，不能因库存为 0 提前忽略另一参数。
- `on_hand == 0` 返回 `"empty"`；非零且 `on_hand <= reorder_point` 返回 `"low"`；否则返回 `"ready"`。
- 作者测试文件为 `tests/test_stock_state.py`。

## 冻结验收

| 编号 | 客观业务验收 |
| --- | --- |
| AC01 | 数量文案：0、1、多个、大数量符合固定文本。 |
| AC02 | 数量文案：负整数与错误类型的异常契约正确（含 bool）。 |
| AC03 | 分类聚合：重复分类、零量、区分大小写、排序、空输入、总量、输入不变。 |
| AC04 | 分类聚合：两个 API 对非法输入、行结构、字段类型、空白及负数均严格拒绝；验证全部行。 |
| AC05 | 库存状态：empty/low/ready、阈值相等、阈值为零、大数量边界。 |
| AC06 | 库存状态：两参数负数或错误类型异常正确，0 库存亦不得省略阈值校验。 |

票级验收只运行该票对应的两条 AC；最终整合后的同一真实 Git 版本必须运行全部 6 条 AC，另完整运行所有作者单测。作者测试与独立 oracle 各自执行；独立 oracle 不属于研发产物，不提供给作者修改。
