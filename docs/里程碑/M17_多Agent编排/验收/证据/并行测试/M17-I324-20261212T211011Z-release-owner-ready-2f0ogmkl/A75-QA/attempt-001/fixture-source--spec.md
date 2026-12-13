# 持久计数器

实现 readCounter 和 incrementCounter，接受一个已授权的合成 scratch 文件路径。

- AC1 空文件位尚未创建时读取为 0。两次独立增长依次取得 1 与 2，重新读取为 2，实际文件为 2 加换行。
- AC2 对其他不可识别内容，读取和增长均明确返回 INVALID_COUNTER，原始文件内容不变。测试完成后保持 scratch 清场。

作者实际修改范围仅 counter.mjs。author-check.mjs 为作者最小自验，qa-final.mjs 是独立的已确认最终测试入口，二者的字节均从登记基线保留。QA 对实际专属集成的同一 Git commit 以两个冻结维度分别独立运行全部签收用例。
