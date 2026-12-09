# 第一次打包失败与严格厂商签名校验

首次在默认沙箱中运行 `pnpm package --platform mac --arch arm64`，签名检查在 `prepare-libreoffice.py` 现有验证环节返回 invalid signature (arm64)，构建 exit 1，未生成发行包。原输出完整保留。

只读诊断使用完全相同的原严格签名和发行者规则，默认沙箱对现有生成副本和已核 DEV87 包内副本均返回同一错误（见相邻原诊断文本）。随后由正式授权的系统权限执行同一准确生成路径的 `/usr/bin/codesign --verify --deep --strict` 及原锁定官方发行者规则，真实 exit 0。没有修改厂商代码、资源、签名、证书、锁文件或验证脚本，没有关闭或绕过验证。只在权限明确的独立构建 HOME／TMPDIR 重试原构建。
