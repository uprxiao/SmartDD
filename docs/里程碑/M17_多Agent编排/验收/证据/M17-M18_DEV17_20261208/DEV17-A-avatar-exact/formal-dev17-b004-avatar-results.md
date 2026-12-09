# DEV17 · B004 独立 native avatar/配置验收回执

- 原 DEV15 真实 App：合法 WebP 64×64 / 546 字节 / SHA 8c15c889... 原生选择器已提交、UI preview有图；实际 save botConfig.updateTemplate 报头像图片无法解码或尺寸超出范围，保留 v3 JPEG、未生成 v4。保留原 E 红（不是本轮重新操作）。
- 当前 DEV17：275 overlay+19 assets 全验证。独立原测试5/5、真实配置补验1/1；全部6绿。仅本地 U/I 子域，不替正式 E/S。
- 原 exact body WebP 字节与旧 E 物理选件逐字相同。实际 xcrun clang++ 编译冻结 native broker。WebP 真实 bytes-only ImageIO 64×64，截断/坏RIFF/非图/错误MIME/缺helper均fail-close。
- 旧 raster-preview实际6000×2000 PNG 仍按原上限缩放，owner/foreign frame/stale revision/取消旧范围正反均绿。补充实际原 PNG48×48、JPEG56×56 的 raster-inspect 真实维度核对；avatar-only路由拒PNG/JPEG、Office旧 inspect/preview仍拒WebP。
- 实际 BotConfigurationService 初始v1文字→原WebP v2保存，稳定 template ID，真实内容 ref SHA与546B不变，实际重开和历史逐字相等。原非图.png、末字节截断WebP、错JPEG描述均拒，无新版本/对象/操作，始终1模板/2版本/7对象/2操作。
- 实际旧 e2e/新包 UI/S/原生焦点、群展示由协调者另验；本组未打开App，不计B004整例通过。原旧 workbook packaged测试硬锁旧Helper binary，未用新binary冒原测试，只执行真实source-compiled旧native raster回归。

## 原证据 / SHA
- exact-native-avatar-and-regression: {'passed': 5}; stdout 8bf3dfd5043a129a4b89d6fc225b3e724feb7c1e54c1662c8b787dba9d15e374; vitest eb1790c23160d8d4762a449929f53a4b3dcf1f8bcfae3368dbaa99d6d579ada7
- actual-configuration-integration: {'passed': 1}; stdout 50790dfb7956a744147585e9a94bd340266c954ce36298706a04ff189882502c; vitest a41002ea62a468c0faf53a104df27aec4f93334fc8db04739203372bf9ee6dad
- 实际独立编译 native helper SHA 7c8b8402cfe8ad85968bf4359aacaa3a89e3a9612954880b2be8fd78e9a40a65，根级源码 a362f0d850eb9a2e12900b86f76c7ad3c2d866b40f0ad496121dad68fb26375e；compile command及实际SQLite/原件receipt见JSON。
- 所有核验源差与独立补验fixture SHA在JSON。两个本轮runner均wait结束、短TMP已释放，原始日志/原件/实际helper保留。
