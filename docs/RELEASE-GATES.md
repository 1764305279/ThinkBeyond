# 思无界发布产物交接校验

按[主线本机发布](../CONTRIBUTING.md#主线本机发布)在同一台电脑、同一份干净的主线工作树内依次打包、复核、上传。推送代码不会打包。先在工作树根目录运行专项回归。测试在临时目录模拟产物，直接调用 [校验脚本](../tools/release-gates.cjs) 的 `inspect`、`prepare` 和 `verify`，不需要发布权限。

```sh
node --test tools/local-policy.test.cjs tools/release.test.cjs tools/release-gates.test.cjs server/php/package-rules.test.cjs
```

## 本机失败排查

在 Windows x64 本机运行打包脚本。GitHub Actions 和已启用的 CI 会在构建前被拒绝。通用 CI 标志为空、0、false、no 或 off 时视为关闭。安装器产品版本和文件版本都必须与修订匹配，缺失或空白会中止校验。

运行 `node --test tools/local-policy.test.cjs tools/package-local.test.cjs` 可单独检查本机入口、版本、移动预览等待和离线重建保护。移动预览只给首次导航 30 秒，操作仍限 5 秒。

源码包失败时按 `Packaging failed` 后的阶段和错误类别定位。依赖仓定位失败时检查原工作区的 pnpm 仓路径。离线安装失败时核对锁文件和已有依赖。跨盘重建沿用工作区依赖仓，不联网重试。子进程原始输出不会写入失败摘要。重建及页面比对均通过后才写源码包。

后台 ZIP 按压缩后的完整文件检查，打包、发布收集和 PHP 更新器的上限均为 96 MiB。校验清单仍限 16 KiB。解压时，`outputs/ThinkBeyond.html` 和 `outputs/ThinkBeyond-Service.html` 各限 64 MiB，其他应用文件各限 16 MiB，清单所列文件合计限 160 MiB。旧更新器最多下载 64 MiB，向旧站点提供自动升级前须另核对通用包实际大小。

## 两端检查的文件

打包和上传共用发布器的 `collect`，根据当前源码确定所需文件。固定文件均须存在且非空。

| 条件 | `outputs/` 下的正式文件 |
| --- | --- |
| 每次交接 | `ThinkBeyond.html`、`ThinkBeyond-Source.zip`、`ThinkBeyond-Admin.zip`、`ThinkBeyond-Multiplayer.zip` |
| 有 `desktop/src-tauri/tauri.conf.json` | `ThinkBeyond.exe`（NSIS），不收集旧构建遗留的 MSI |
| 有 `android/AndroidManifest.xml` | `ThinkBeyond-Player-debug.apk` |

本机打包后，`outputs/SHA256SUMS.txt` 随包上传，`outputs/release.sha256` 只留在本机复核。上传前要逐字节比对清单，旧摘要、重复项、缺项、路径别名、大小写或换行差异都会导致退出码 1。遇到冲突时请核对产物来源和生成清单的步骤。

## 如何判断同一次构建

1. `prepare` 先检查通用后台包的 CRC、目标提交及两份规则程序的可执行权限和摘要。全部检查通过后，才向 `GITHUB_OUTPUT` 写入 `sha256`。
2. 本机脚本将 `git rev-list --count HEAD` 的结果作为 `GITHUB_RUN_NUMBER` 传给现有校验器。交接摘要同时绑定 `GITHUB_SHA`、提交编号、Windows 版本（无桌面工程时为空）和标准清单的 SHA-256。示例中提交编号为 `23`，源码配置 `0.4.0` 与构建配置 `0.4.23` 对应同一版，`0.4.22` 会被拒绝。公开清单仍只描述文件。
3. `verify` 重新计算并与 `RELEASE_SHA256` 比较。替换旧安装包后即使重算随附清单，也无法匹配原交接摘要。成功退出码为 0，失败为 1。

缺少编号时的摘要校验只供测试，不能用于正式发布。不要用手工重算的摘要替换本机打包时保存的原始摘要。

## 在生成摘要前只读检查

在 Windows 构建工作树保留原件和交接件，使用构建任务已有的 `GITHUB_SHA`、`GITHUB_RUN_NUMBER` 和 `LINUX_RULES_SHA256` 运行以下命令。三者分别来自目标提交、提交编号和本机已验证的 Linux 规则程序摘要。请保留独立来源的预期值。

```sh
node tools/release-gates.cjs inspect
```

`inspect` 需要安装已有的锁定依赖。它与带运行编号的 `prepare` 使用相同检查。成功打印 `Release artifacts verified` 并返回 0，失败返回 1。它不写 `GITHUB_OUTPUT` 或改动产物。缺少运行编号时检查失败。

- `ThinkBeyond.html` 里的 `buildInfo` 必须是干净的主线构建，提交号必须匹配目标，修订号必须与通用后台包一致。源码包的 `work/version.json` 必须与该快照一致。后台包中的网页和清单摘要也要匹配交接网页。
- 桌面工程须保留 `target/release/bundle/nsis/` 内唯一的安装 EXE，例如 `ThinkBeyond_0.4.23_x64-setup.exe`。读取版本前后各比较一次，确认原件与交接目录中的 `ThinkBeyond.exe` 逐字节一致。
- [Windows 读取器](../tools/release-gates-windows.cjs) 通过 PowerShell 核对 EXE 的产品名 `ThinkBeyond`、产品版本和非空文件版本。版本须匹配预期值，允许末尾附加 `.0`。若提供了 `THINKBEYOND_RELEASE_SHA`，还会核对它与目标提交一致。没有桌面工程时跳过安装包检查。
- 缺件、重复候选、混版或版本读取失败时，保留现场，核对原件目录、构建任务和复制步骤。重新生成清单无法修复原件与交接件的差异。

检查不会安装或运行安装包。它能证明交接件与读取的原件一致，不能从压缩后的安装包独立证明内部应用的 Git 提交。回归用模拟包和可控版本读取器，真实 Windows 安装包的版本资源与安装行为仍需在正式构建环境验证。
