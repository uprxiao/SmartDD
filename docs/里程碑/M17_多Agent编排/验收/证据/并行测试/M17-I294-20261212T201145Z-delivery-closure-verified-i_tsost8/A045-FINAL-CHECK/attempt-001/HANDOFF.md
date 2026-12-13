# I294 · M17-A045 原交付闭库对账

## 已复现

A72 IES286 正常退出，原主 Work 已交付且只有一条请求和一条校验回执。A、B、下游角色的原结果均由宿主按实际终态消费。三份完整原件共 13 条分片，均由原父绑定在同一最终请求实际回合领取。逐份验证页范围、末页、摘要、原 card 及精确原 assistant item 顺序。完成后的父/子进程和占用均已排空。

三条 M14 关系仍处 `queued_for_parent`，零交付对账事件。A 的原通知在交付后以 `OPEN_FAILED` 失败。B 和下游的两条原通知仍 `accepted`，无原生回合 URI、发行、排队许可或启动记录。验收保留这个真实红样本。当前检查的只是 A045 交付后对账和结果完整领取，不覆盖该用例全部 U/I/E/S。

```sh
/usr/bin/python3 /private/tmp/willyou-delivery-closure-verified.i_tsost8/verify-closure.py \
  --closed 493c9d60d97575e4a14d2664ef4664fb84f3dc2059e7d31c33003f27aaf5f725
```

## 后继实包复用

沿用原协调者实包驱动与正常关闭回执格式。不需要另启动 UI。新 `normal-exit.json` 要连接带 `expect.scope` 和最终 `result.delivery` 的同源 `actual-proof-before-close.json`，并记录准确包清单、正常退出、闭库摘要、inode 和关闭端口。将实际值写成本私有组根下新的绑定 JSON，字段格式以 [旧样本的独立绑定对照](old-binding-control.json) 为准。绑定时独立核主 Work，不能从不存在的 Scope 猜据信用。

```sh
/usr/bin/python3 /private/tmp/willyou-delivery-closure-verified.i_tsost8/verify-closure.py \
  --closed <原正常退出回执SHA256> --expect fixed \
  --binding /private/tmp/willyou-delivery-closure-verified.i_tsost8/<新绑定>.json \
  --binding-sha256 <新绑定SHA256>
```

通过时三条原关系应均为 `delivered`。对原待领关系，`work-result-delivery-reconciled` 应唯一、先于最终交付校验，并绑定原父、原子尝试、原通知、原结果摘要及交付请求。只有经证从未发行的 `accepted` 通知允许成为 `canceled / BOT_RESULT_ALREADY_DELIVERED`。真实已执行或原本失败的终态跟自己的原 `turn.ended` 历史事件一致。既已完成并正常进入 `delivered` 的原通知可复用既有收口回执。

[真实闭库红样本](red-sample.json) · [合成守卫](self-test.json) · [路径与红样本控制](path-tests.json)。仅查询白名单业务表和回执元数据，未读取会话正文、配置、账号或凭据。
