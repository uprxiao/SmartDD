# D32 原型候选截图与源码基线

2026-12-05，WillYou 内置浏览器对 localhost 原型实际截图，2000×1400；仅合成样例。页面与编辑范围尚在用户评审，未正式开发或执行 E/S。

仓库 HEAD（本轮前已有暂存改动，非候选提交）：`ae18e0007ae7474ff4484d89aabf754c021f0f9c`。候选实际源码如下，文件于本轮暂存，未提交。

| 截图 | SHA256 |
| --- | --- |
| [01-规则配置-深色.png](01-规则配置-深色.png) | `9602697a8a3727b60e692d218e32f8106b02d0b948b0328f59dcef6bd9dfd240` |
| [02-规则配置-浅色.png](02-规则配置-浅色.png) | `b0b39c8eb8ca08c36ebd99b46fd1c9159b379ec0cee2282dd8465d30380c0bc9` |
| [03-代码改动待两项复核-深色.png](03-代码改动待两项复核-深色.png) | `bd53f25382459d6a8d05222cef044387cbeab5588b5ffc6cb224c1ff003f0577` |
| [04-只读任务不触发-深色.png](04-只读任务不触发-深色.png) | `f0b49567e5bce208100fc006dc08aa20a450ea140d9c3dc283aacd67fd5dcf23` |

| 原型源码/测试 | SHA256 |
| --- | --- |
| `prototypes/m6-codex/src/ProjectTeamPreview.jsx` | `54d951951bdf2ba153c6f5664834bec1b61924e411e1d64511ac0e2a566951d3` |
| `prototypes/m6-codex/src/TeamQualityRulePreview.jsx` | `f27805b681bae3acaac0d5072d9f7ea14a30f1c71cf52c1eab5cd5f4f2c6a073` |
| `prototypes/m6-codex/src/team-quality-preview-model.mjs` | `3a7fbe791a743010aaebc213bf97ce21283f5c05d3d44894428768f8bb02ef31` |
| `prototypes/m6-codex/src/team-quality-preview.css` | `489c721909550ea7940b7f8aa39e0d3b71ddb2c7448c88b8fbeba35e96f33d01` |
| `prototypes/m6-codex/tests/team-quality-preview.test.mjs` | `1fb06d1e019a077a78910533a6b5af29c8e7e90fc2c41b56862db67e8b49a972` |

实际记录见 [原型说明](../../原型说明与变更.md)。
