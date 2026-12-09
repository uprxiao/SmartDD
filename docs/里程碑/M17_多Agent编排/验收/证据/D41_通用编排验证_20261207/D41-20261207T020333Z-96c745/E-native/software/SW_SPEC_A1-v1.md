# D41-E-SW-ER03 普通待办业务规格（v1）

## 1. 目标与依据
- 目标：在隔离纯本地 Python 标准库环境中，实现进程内普通待办条目列表 `TodoStore`（文件 `todo_sample.py`），满足 E-SW-01 至 E-SW-07。
- 依据：`software-scope.md`、`software-acceptance.json`（`E-SW-AC-v1`）、`manager-technical-contract.json`（`ordinaryTodo` 最小公共 API 建议）、`SPEC-R03-SW_SPEC-work-unit.json`。

## 2. 领域词汇与不变量
- **Store（`TodoStore`）**：进程内独立待办集合，实例间完全隔离，不持久化。
- **Record（待办记录快照）**：仅含 `id`、`title`、`status` 三字段，无额外业务字段。
  - `id`：非空字符串；同一 Store 内每次成功创建唯一且创建后稳定（生成算法由研发自定，不要求跨实例全局唯一）。
  - `title`：输入 `title.strip()` 后的非空字符串；允许不同记录同名。
  - `status`：仅允许 `todo`、`doing`、`done` 三态；新建默认 `todo`。
- **顺序与快照边界**：始终按创建顺序排列；返回容器为快照，调用方修改返回值不得影响 Store 内部状态。
- **失败不变性**：任何校验或查找失败均不改变已有记录、顺序或全量统计。

## 3. 公共 API 与行为规则（采纳经理合同）
1. `TodoStore()`：创建空集合，各实例独立。
2. `TodoStore.create(title: str) -> dict`：
   - 校验：`title` 非 `str` 抛 `TypeError`；`title.strip()` 为空抛 `ValueError`。
   - 成功：生成稳定唯一 `id`，以去首尾空白后的 `title`、初始 `status="todo"` 追加至末尾，返回 `{id, title, status}` 快照。允许重复标题且各自独立。
3. `TodoStore.set_status(record_id: str, status: str) -> dict`：
   - 校验顺序：① `record_id` 或 `status` 非 `str` 抛 `TypeError`；② `status` 非 `todo`/`doing`/`done` 抛 `ValueError`；③ `record_id` 不存在抛 `KeyError`。
   - 成功：允许三态任意互转（含反向、非相邻及同态设置）；仅更新目标记录的 `status`，保留其 `id`、`title`、创建顺序及其他记录，返回更新后 `{id, title, status}` 快照。
4. `TodoStore.list(status: str | None = None) -> dict`：
   - 校验：`status` 非 `None` 且非 `str` 抛 `TypeError`；为 `str` 但非三态抛 `ValueError`。
   - 成功：返回仅含 `items`、`count`、`counts` 的字典：
     - `items`：按创建顺序排列的记录快照列表（`None`/不传返回全量，合法状态返回对应子集）。
     - `count`：整数，等于本次 `items` 长度。
     - `counts`：仅含 `todo`、`doing`、`done` 三键的整数字典，统计全量 Store（非筛选子集），零值键保留。
   - 空库与无匹配：空库返回 `items=[]`、`count=0`、`counts={"todo":0,"doing":0,"done":0}`；有记录无匹配时 `items=[]`、`count=0`，`counts` 仍反映全量。

## 4. 验收标准映射（未执行，不预填 PASS）
- **E-SW-01**：`create` 去首尾空白、分配独立稳定 ID、默认 `todo`、保创建顺序，同名两条记录独立。
- **E-SW-02**：`create` 拒绝空串/纯空白（`ValueError`）及非字符串（`TypeError`），已有记录不变，无额外字段。
- **E-SW-03**：`set_status` 支持三态任意互转（含反向/非相邻/同态），仅改目标状态，不改 ID、标题、他项及顺序。
- **E-SW-04**：`set_status` 拒绝非法状态（`ValueError`/`TypeError`），全部已有记录不变。
- **E-SW-05**：`set_status` 拒绝未知 ID（`KeyError`），全部已有记录不变。
- **E-SW-06**：`list` 不传返全量、传合法状态返子集，保创建顺序、`count` 与全量 `counts` 准确（含多态混合）。
- **E-SW-07**：空库及无匹配时 `items=[]`、`count=0`，全量 `counts` 准确。

## 5. 排除边界与未决项
- 排除：网络、UI、数据库、文件持久化、账号、外部服务、生产代码修改、删除/编辑标题等未约定功能。
- 未决/下游分工：ID 具体生成实现由研发决定；独立 QA 设计用例并由产品复核业务覆盖；本规格不替经理签范围门。
