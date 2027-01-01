# 思无界发布产物交接校验

在工作树根目录运行专项回归。测试在临时目录模拟产物，直接调用 [校验脚本](../tools/release-gates.cjs) 的 `inspect`、`prepare` 和 `verify`，不需要发布权限。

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

## 在生成摘要前只读检查

在 Windows 构建工作树保留原件和交接件，使用构建任务已有的 `GITHUB_SHA`、`GITHUB_RUN_NUMBER` 和 `LINUX_RULES_SHA256` 运行以下命令。三者分别来自目标提交、构建任务编号和 Linux 构建任务的规则程序摘要。请保留独立来源的预期值。

```sh
node tools/release-gates.cjs inspect
```

`inspect` 需要安装已有的锁定依赖。它与带运行编号的 `prepare` 使用相同检查。成功打印 `Release artifacts verified` 并返回 0，失败返回 1。它不写 `GITHUB_OUTPUT` 或改动产物。缺少运行编号时检查失败。

- `ThinkBeyond.html` 里的 `buildInfo` 必须是干净的主线构建，提交号必须匹配目标，修订号必须与通用后台包一致。源码包的 `work/version.json` 必须与该快照一致。后台包中的网页和清单摘要也要匹配交接网页。
- 桌面工程须保留 `target/release/bundle/nsis/` 内唯一的安装 EXE 和 `target/release/bundle/msi/` 内唯一的 MSI。例如 `ThinkBeyond_0.4.23_x64-setup.exe` 和 `ThinkBeyond_0.4.23_x64_en-US.msi`。两个原件都要与交接目录中的对应文件逐字节一致。读取版本前后各比较一次。
- [Windows 读取器](../tools/release-gates-windows.cjs) 通过 PowerShell 查询 EXE 的产品版本及非空文件版本，允许末尾附加 `.0`。通过 Windows Installer 的只读数据库模式核对 MSI 的产品名和版本。两个版本须匹配预期版本。若提供了 `THINKBEYOND_RELEASE_SHA`，还会核对它与目标提交一致。没有桌面工程时跳过安装包检查。
- 缺件、重复候选、混版或版本读取失败时，保留现场，核对原件目录、构建任务和复制步骤。重新生成清单无法修复原件与交接件的差异。

检查不会安装或运行安装包。它能证明交接件与读取的原件一致，不能从压缩后的安装包独立证明内部应用的 Git 提交。回归用模拟包和可控版本读取器，真实 Windows 安装包的版本资源与安装行为仍需在正式构建环境验证。
