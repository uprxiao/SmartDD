# SW_TESTPLAN_A1 v1：交产品独立覆盖复核
## 基线/状态
D41-E-SW-ER03 / SW_TESTPLAN，QA sw-qa。依据 SW_SPEC_A1-v1.md（f3f65914e41de34d2d010e088accd062fbe601bf683e9ce983e1f573a06d7faa）、software-acceptance.json E-SW-AC-v1、经理合同 ordinaryTodo。已读 SW_SCOPE-actual-scope-review.json（6e4cc84eb16fe0c6383d066311b2664cbc94646949840310778217f1b61cdc97）：上述规格 v1 的 scope-check PASS，仅范围门。
以下全部子检查：层级=隔离 Python 公共 API 功能/边界/回归；实际结果=未执行；状态=待覆盖确认和当前代码前置；证据/缺陷=未产生。执行前核源码路径/版本/SHA、作者自测、适用独立实现合格门和产品本版覆盖回执，缺前置 BLOCKED。只用 TodoStore()、create(title)、set_status(record_id,status)、list(status=None)，不持久化。
## 完整预期与夹具
每子检查新实例。create 返回 ID 分别绑定 a..e，须为非空 str、同实例两两不同且后续稳定，不猜生成算法或要求跨实例唯一。
R(i,t,s) 是完整 dict {"id":i,"title":t,"status":s}；L(items,T,G,D) 是完整 dict {"items":items,"count":len(items),"counts":{"todo":T,"doing":G,"done":D}}。宏展开即完整预期。键集合严格如上，items 为 list，count/各计数为 int 非 bool；dict 键序不要求，items 顺序要求。
I：依次 create("同名") 两次绑定 a,b；I0=L([R(a,"同名","todo"),R(b,"同名","todo")],2,0,0)。失败不变检查=完整 list() 仍 I0，todo 筛选 I0，doing/done 筛选 L([],2,0,0)。
M：依次 create 标题 "同名","同名","三","四","五"，绑定 a..e，公开设置 a/d 为 done、c 为 doing。M0=L([R(a,"同名","done"),R(b,"同名","todo"),R(c,"三","doing"),R(d,"四","done"),R(e,"五","todo")],2,1,2)。前置效果不符记录失败，不冒作就绪。
## 用例（每个参数单独检查）
### SW-01 / E-SW-01、02
新实例，依次 create("\t  同名  \n"),create("同名"),create("  中 间  空 格  ")。预期返回 R(a,"同名","todo"),R(b,"同名","todo"),R(c,"中 间  空 格","todo")；list()/list(None)=L([上述三条],3,0,0)，内部空格不折叠，无额外字段。重复查询 ID 不变；只更新 a 为 done 后完整三条状态 done/todo/todo，count=3、counts=(2,0,1)，b 不受同名影响。再 create("尾") 追加第四条唯一 ID，前面 ID/标题/顺序不变、counts=(3,0,1)。
### SW-02 / E-SW-02
I：create 参数 ""、" \t\r\n " -> ValueError；None、7、True、b"text"、[]、{} -> TypeError。每次完整 I0/筛选不变。拒绝后 create("有效") 返回第三个唯一 ID、todo，完整列表追加该记录、counts=(3,0,0)。不约束失败是否消耗内部编号。
### SW-03 / E-SW-03、01：九对状态表
每对新 I，先公开设置 a 为源态，再设置目标态：todo->todo/doing/done；doing->todo/doing/done；done->todo/doing/done。完整返回 R(a,"同名",目标态)，查询 items=[该语义记录,R(b,"同名","todo")]、count=2；目标 todo/doing/done 的 counts 分别 (2,0,0)/(1,1,0)/(1,0,1)。a ID/标题、b、顺序不变；同态成功不改变内容，done 非终态，反向/非相邻合法。
### SW-04 / E-SW-04、05：错误顺序
每项 I，m="__qa_missing__"；若碰已绑定 ID 则追加下划线直到不属于当前 ID 集。
(a,"blocked"),(a,""),(a,"DONE") -> ValueError；(a,None),(a,7),(a,True),(a,[]) -> TypeError；(None,"done"),(7,"done"),([],"done"),(None,"blocked"),(m,7) -> TypeError；(m,"blocked") -> ValueError；(m,"todo"),(m,"doing"),(m,"done"),("","done") -> KeyError。类型优先于状态，状态优先于查找。每次 I0/筛选完整不变；之后 set_status(a,"done") 成功，完整 done/todo 两条、counts=(1,0,1)。不要求错误消息。
### SW-05 / E-SW-06
M：list()/list(None)=M0；todo 筛选完整 L([R(b,"同名","todo"),R(e,"五","todo")],2,1,2)；doing 为 L([R(c,"三","doing")],2,1,2)；done 为 L([R(a,"同名","done"),R(d,"四","done")],2,1,2)。子集 count=2/1/2，counts 始终全量；筛选后全量仍 M0。
### SW-06 / E-SW-06、07
M：list("")、list("blocked")、list("DONE") -> ValueError；list(0)、list(False)、list([])、list({})、list(b"todo") -> TypeError。每次 M0 和 SW-05 三筛选完整不变；None 必须合法全量。
空实例分别 list()、list(None)、list("todo"/"doing"/"done") 均 L([],0,0,0)。另 I 的 doing/done 均 L([],2,0,0)，count=0 但全量 todo=2；todo 筛选 I0。
### SW-07 / E-SW-01、03、06：快照/隔离
分别新夹具：I 的 create 返回快照三字段改写/加键，重新查询仍 I0；I 设置 a 为 done 的返回快照三字段改写，查询仍 done/todo、counts=(1,0,1)。M 的 list 返回中改记录三字段、追加伪记录、倒序/清空 items、改 count/counts/加键，查询仍 M0；done 筛选返回记录改写后全量亦 M0。不要求旧快照彼此引用身份，只判不能改变 Store。
S1=M，另建 S2 初始 L([],0,0,0)，S2 创建 "隔离"、设置 doing 后只含该记录，完整 L([R(绑定ID,"隔离","doing")],0,1,0)，S1 仍 M0；再改 S1 的 a 状态，S2 完整不变。不比较跨实例 ID 是否相同。
## 交接
产品确认 E-SW-01..07 映射和细化，QA 不签独立覆盖 PASS。后续逐项保存当前代码/门引用、具体输入和绑定 ID、完整返回/实际异常、前后记录及统计、状态/证据/缺陷；保留失败和新版复测。未读正文其它引用，不借作者自测或范围门充 QA 验收。
