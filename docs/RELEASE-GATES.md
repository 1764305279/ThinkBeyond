# 思无界发布产物交接校验

在工作树根目录运行专项回归。测试在临时目录模拟产物，直接调用 [校验脚本](../tools/release-gates.cjs) 的 `prepare` 和 `verify`，不需要发布权限。

```sh
node --test tools/release.test.cjs tools/release-gates.test.cjs server/php/package-rules.test.cjs
```

## 两端检查的文件

两端共用发布器的 `collect`。固定文件均须存在且非空。项目标记由各自检出的源码提供。

| 条件 | `outputs/` 下的正式文件 |
| --- | --- |
| 每次交接 | `ThinkBeyond.html`、`ThinkBeyond-Source.zip`、`ThinkBeyond-Admin.zip`、`ThinkBeyond-Multiplayer.zip` |
| 有 `desktop/src-tauri/tauri.conf.json` | `ThinkBeyond.exe`、`ThinkBeyond.msi`，两件缺一不可 |
| 有 `android/AndroidManifest.xml` | `ThinkBeyond-Player-debug.apk` |

发布器根据这些文件生成 `SHA256SUMS.txt`。交接可以只传产物和摘要。如果附带这份清单，两个阶段都会逐字节比对，旧摘要、重复项、缺项、路径别名、大小写或换行差异都会导致退出码 1。遇到冲突时请核对产物来源和生成清单的步骤。

## 如何判断同一次构建

1. `prepare` 先检查通用后台包的 CRC、目标提交及两份规则程序的可执行权限和摘要。全部检查通过后，才向 `GITHUB_OUTPUT` 写入 `sha256`。
2. 有 `GITHUB_RUN_NUMBER` 时，交接摘要同时绑定 `GITHUB_SHA`、运行编号、Windows 版本（无桌面工程时为空）和标准清单的 SHA-256。示例中运行编号为 `23`，源码配置 `0.4.0` 与构建配置 `0.4.23` 对应同一版，`0.4.22` 会被拒绝。公开清单仍只描述文件。
3. `verify` 重新计算并与 `RELEASE_SHA256` 比较。替换旧安装包后即使重算随附清单，也无法匹配原交接摘要。成功退出码为 0，失败为 1。

无运行编号时保留本地仅校验清单摘要的调用方式。这种模式下 `verify` 不核对构建身份。两端应使用同一版脚本和相同的运行上下文。

专项回归使用模拟安装包，验证交接期间的文件一致性。真实 EXE、MSI 的原始文件名和 MSI 产品版本由 Windows 构建步骤检查，详见[主线自动发布](../CONTRIBUTING.md#主线自动发布)。
