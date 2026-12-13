# M17-A041 独立实际 macOS 净环境探针

正式 R06 要求可证的访问范围和冻结版本，R13/A041 要求真实执行身份、实际命令、开始/结果、当前冻结候选、保护域的硬拒绝、授权 scratch 正向和原工作树前后完整。本次复用先前合成候选 f89125a50c3275c640cd0ddf1cf63785a0bed7a6，archive 的实际 SHA256 与前次相同，重新独立提取两条登记的正常文件，无符号链接或子模块。

- D22 旧配置作为真实反控，进程正确读取候选以及 scratch 读写、拒绝候选写，但同时读得到工作区外的合成 canary、scratch/../ 同一文件及 scratch 指向外部的链接，实际允许本机随机端口 bind。它的 allow default 和 localhost 例外均保留在反控。
- 新配置对固定二进制设置 deny default、deny network*，只给受核系统启动文件、冻结快照与独立 scratch 读取，并限 scratch 与 /dev/null 写。真实固定 C 探针正常读取同一候选的 SHA，scratch 实创建、写、读、删，外部三种路径读取及链接目标写入、候选写入、loopback bind 全部 EPERM。外层通过最小 env 明确检查合成外层值未泄露。两文件及原独立工作树 HEAD/status 前后相同。没有 listen、connect 或 send；outbound 声明来自 policy，未测试实际外连。
- 同一严格策略的 FD 陷阱：默认 close_fds + 空 pass_fds，合成外部 FD 实为 EBADF；故意单传递自造 canary 的已打开高 FD，直接 read 一字节成功，尽管从路径打开同一文件仍 EPERM。因此生产 launcher 须收窄 env 并关闭不受准 FD，不能只依赖路径规则。探针只观察允许与 errno，不输出合成 canary 内容。配置保留系统级 file-read-metadata，结论限已测文件数据及操作。
- 保留默认外层 nested exit 71、明确 sandbox_apply 拒绝；获准独立原生 sandbox 执行后，第一次严格策略生成的子进程在进入探针前因 SIGABRT（-6）终止，无输出。第二轮参考现有生产 deny-default 策略新增 literal "/"，相同静态二进制与固定候选正负实测均退出 0。不能从第一轮 -6 推断更多 kernel 缺项或用它冒充策略负向。首个 C 夹具的编译 sign-compare 红同样保留，未运行任何探针。
- 单独归档适用结论。现有生产 Native 文件 Git 元数据只固定只读 Git 查询；项目文本 checkout 策略固定 Git 衍生命令与写目录而非快照测试读取；project-snapshot-inputs 只给明确版本选中文件的宿主材料读取。浏览器与文件 stdio 的 deny-default 可借鉴，没有可直接授权 M17 test runner 的正式注册。software-test-observation 仍纯核值，下一实际主线应先由宿主授权已冻结候选 SHA/树和确切命令、runner/reporter/用例清单、独立角色及 scratch，随后才可产生不可变独立 launch、terminal 和 reporter 收据。不能根据模型提出的任意 shell 或碰巧匹配的进程退出创建可信证据。

不触碰生产、正式账、密钥、网络服务、模型、GUI 或外部数据。没有真实 B 角色、真实软件候选、生产授权/报告接线或完整用例通过。
