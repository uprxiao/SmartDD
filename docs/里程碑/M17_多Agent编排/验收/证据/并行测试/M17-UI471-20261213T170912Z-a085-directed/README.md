# A085 固定只读入口与权限回归

R471 冻结源码的六项定向验证通过。R420 和 R422 留存的同一真实 Task、Run、Turn、Binding、原生回合、固定入口及材料 SHA 重新核对一致。原批准材料完整读取，错 Work 的请求在实际业务入口被拒绝且未取得效果。

整条 A085 仍为部分通过。现有生产只读入口不给角色修改同一物理封存原件的入口。需要该实际只读角色针对指定合成原件的物理拒写回执，并核对原件 SHA 和物理身份。通用系统 ACL 对照保留为局部结果。

[原证与定向回归](a085-reader-contrasts/attempt-001/regression-and-open-proof.json) · [校验清单](a085-reader-contrasts/attempt-001/manifest.json)

R484 对应 `d515b9c21` 的十五项定向检查通过。重新核对原读者固定入口、同一封存材料和错 Work 零效果。额外原生沙箱诊断在外层环境启动时被拒绝，未发生任何文件操作；保持原只读绑定的真实物理拒写为待验。 [当前定向回归](a085-reader-contrasts/attempt-002/result.json) · [校验清单](a085-reader-contrasts/attempt-002/manifest.json)
