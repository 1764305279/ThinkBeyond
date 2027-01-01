# 思无界并行开发约定

主线 `main` 保存通过集成验收的版本。`baseline/js-prototype` 指向最初的 JavaScript 原型。`refactor/wasm` 负责首轮集成。

## GitHub 同步

按本分支的 [Codex 协作规则](AGENTS.md)，Codex 在每个独立步骤验证通过后，只提交该步骤的改动。手动编辑文件时，保存不会触发提交。启用同步后，Git 在提交或合并完成后推送当前分支到 [ThinkBeyond](https://github.com/1764305279/ThinkBeyond) 的同名分支，核对远端提交号，并为没有上游的分支设置跟踪关系。

未提交的内容留在原工作树。同步不会自动拉取、合入主线、强推或发布标签。其他电脑需要自行获取更新。脚本会检查待推送历史中的文件名和常见凭据格式，提交前仍须核对差异。

### 提交署名

个人贡献者沿用自己的 Git 署名。使用项目开发身份的旧克隆需在仓库内更新一次，所有关联工作树共享该设置。

```sh
git config --local user.name "ThinkBeyond Development"
git config --local user.email "dev@thinkbeyond.invalid"
```

仓库根目录的 `.mailmap` 将旧开发邮箱归到同一署名。用 `git shortlog -sne HEAD` 查看归并结果。原始提交和哈希保持不变，未使用该映射的历史页面仍可能显示旧署名。

### 安装与验证

每份新克隆只需安装一次。使用 Git、Node.js 24 和已配置的 Git 凭据管理器，确认 `origin` 的唯一收发地址均为 `https://github.com/1764305279/ThinkBeyond.git`，并且账号有写权限。在包含脚本的分支根目录执行以下命令。

```sh
node --test tools/github-sync.test.cjs
node tools/github-sync.cjs install
git config --bool --get thinkbeyond.autoPush
```

测试只用临时本地仓库。安装程序将脚本复制到本仓库所有关联工作树共享的 `post-commit` 和 `post-merge` 钩子。发现不同的已有钩子或自定义钩子目录时会停止。最后一条命令应显示 `true`。切换分支不会替换已安装的脚本。

### 检查、暂停和恢复

- 用 `git status --short --branch` 查看跟踪状态。将 `git rev-parse HEAD` 与 `git ls-remote --refs origin refs/heads/<当前分支>` 的提交号对比，核对 GitHub 上的版本。
- 网络或登录失败时，本地提交仍会保留。恢复后在对应工作树执行 `git hook run post-commit` 补推，或等同一分支下次提交时重试。遇到分叉或敏感内容，先核对差异和待推送历史，不要强推或跳过检查。
- 用 `git config --local thinkbeyond.autoPush false` 暂停本仓库所有工作树的自动推送，改为 `true` 可恢复。仅暂停一次可用 `git -c thinkbeyond.autoPush=false commit -m "说明"`。后续推送仍会包含此前未同步的祖先提交，请勿将私密内容提交到这些分支。

## 分支预检与整合

每批由一名集成负责人维护一个队列。开工时在任务中记录负责人、分支、基线完整哈希、可写路径、依赖、测试和状态。默认最多同时进行三个独立功能。公共入口、协议、锁文件、构建脚本及同一份说明文档由一人串行改动。功能完成及时验收、进入队列。尽量把新功能和测试放在独立文件中。

请在完整的 Git 工作树里运行分支预检。发布的源码包不含 Git 历史和分支管理工具。使用 Node.js 24 和支持 `git merge-tree --write-tree --stdin` 的 Git（本机验证为 2.56）。核对 origin 的唯一收发地址及访问权限后更新引用。检查器只读取本地快照，不联网、不改变引用、索引或工作文件。

```sh
git fetch --no-tags origin
node tools/branch-check.cjs status
node tools/branch-check.cjs scan main
node tools/branch-check.cjs check integration/gameplay feat/engine
node --test tools/branch-check.test.cjs
```

- `status` 汇总本地分支、同名远端差异、工作树状态和多个工作树同时改动的已跟踪文件。末端按提交去重，先检查这些分支包含的历史，避免重复整合。未跟踪文件只提示状态。合并中即使没有冲突标记也要保留现场。重叠路径仅提示协调需求。
- `scan [目标]` 将各条未合入的本地分支分别与目标的已提交版本预演，默认目标为 `main`。列出冲突分支和高频路径。统计不含未提交内容，也不能代替逐项集成后的验证。
- `check 目标 来源` 使用确切本地分支名。检查同名跟踪、主线同步、工作树、提交包含关系及真实合并冲突。通过返回 0，阻塞返回 1，参数或检查错误返回 2。`status` 和 `scan` 是盘点命令，发现风险仍可正常退出。预检后核对两个提交号，任一变动时重新执行。仅在本机存在的新分支仍须按同步约定核对远端。

可选安装一次，让旧工作树也能运行同一版本。安装把已核对的脚本复制到本克隆共享的 Git 目录并设置本地别名，保留不同的已有别名或脚本。工具更新时先核对已装副本与新版本的差异。下列 Git 设置防止从不同名的远端起点自动继承跟踪关系，不影响其他仓库。

```sh
node tools/branch-check.cjs install
git config --local branch.autoSetupMerge simple
git tb-branches status
```

1. 从已同步的主线或约定基线使用 `git worktree add --no-track -b` 建立新任务。先检查本地、远端及目录是否已有同名任务。已有上游错配时，核对同名远端确实存在及双方完整哈希，再用 `git branch --set-upstream-to=origin/feat/engine -- feat/engine` 修正对应分支。该操作仅改变跟踪配置。
2. 对同名分叉用 `git rev-list --left-right --count HEAD...origin/feat/engine` 和双边历史核对真实差异。仅落后且干净时快进。双边都有提交时核对双方修改，经授权正常合并保留两端历史。不得强推、重置、丢弃未提交内容或用整树覆盖代替解决冲突。
3. 先定共享接口和兼容测试，再按依赖逐项预检、合并、自测。当前合并未结束时停止其他写入。主线前进后重做预检和集成验证。预检不能发现所有行为冲突，必须实测创作、试玩、发布、导出、离线打开、二创和相关模块。
4. 获得明确授权后才将验收过的集成结果快进到主线。正式发布验收后，复查分支祖先关系、同名远端、未提交文件、工作树锁及使用者。仅列为回收候选，删除另行确认。

## 分工

下表为模块和历史工作树示例。以本次任务分配和实时分支状态为准。

| 开发线 | 本机工作树 | 主要路径 | 最小自测 |
| --- | --- | --- | --- |
| `feat/rules` | `.worktrees/rules` | `crates/weft-rules` | `cargo test -p weft-rules` |
| `feat/engine` | `.worktrees/engine` | `crates/weft-engine` | `cargo test -p weft-engine` |
| `feat/browser` | `.worktrees/browser` | 浏览器编辑器、交互与绘制 | `pnpm test`，然后 `pnpm run test:browser` |
| `feat/desktop` | `.worktrees/desktop` | `desktop/`、`work/desktop*.cjs`、`work/src/desktop.js` | `pnpm run test:desktop` |
| `feat/server` | `.worktrees/server` | 服务存储、账号、路由、报表及 `server/php/smoke.test.cjs` | `pnpm run test:service` |
| `feat/admin` | `.worktrees/admin` | `server/admin/`、`server/php/browser.test.cjs` | `pnpm run test:service`，覆盖桌面与窄屏 |
| `feat/ai` | `.worktrees/ai` | `server/php/models.php`、`server/php/jobs.php` 及独立的模型适配测试 | `pnpm run test:service`，只用模拟上游 |
| `feat/3d` | `.worktrees/3d` | `docs/` 中的 3D 验证范围和验收条件 | 核对路线图、相对链接和 2D 兼容边界 |
| `integration/v0.2` | `.worktrees/integration-v0.2` | 共享协议、WASM 桥接、编辑器入口、工作区清单、锁文件、构建和跨模块回归 | [全量验证](README.md#代码与测试)、服务、桌面及源码重建 |
| `feat/scene-runtime` | `.worktrees/scene-runtime` | `crates/weft-engine` 中的场景校验、计数和结算 | `cargo test -p weft-engine --locked` |
| `feat/scene-editor` | `.worktrees/scene-editor` | `work/src/scene-editor.*` 和独立交互测试 | `node --test work/scene-editor.test.cjs` |
| `fix/prompt-coverage` | `.worktrees/prompt-coverage` | 经典中文模板的混合意图检查 | `cargo test -p weft-rules --locked` |
| `integration/scene-v2` | `.worktrees/scene-v2` | 互动场景协议、客户端、桌面工程、服务适配与跨端验收 | 下方全量验证和[两款游戏的复验流程](work/README.md#编辑互动场景) |

模块改动在各自工作树内提交。新增共享字段时，先由集成负责人提交兼容性测试和协议变更，再由其他分支合入。新增依赖时说明用途，集成人核对两份锁文件。分线提交前先执行 `git status --short --branch`，只暂存自己的文件。不要把本机交接记录、临时输出、草稿或认证资料提交到 Git。

## 本机继续开发

```sh
git worktree list
git -C .worktrees/engine status --short --branch
git -C .worktrees/engine merge --ff-only main
git -C .worktrees/engine log -1 --oneline
```

以上示例适用于跟随 `main` 的引擎分支。同步前先确认对应目录干净、分支和基线正确。若分支已有未合入的提交，先核对两边历史，再通过正常合并保留变更。工作树共用 Git 对象和分支，各自持有独立的文件和索引。根目录的未提交内容不会进入新工作树。

旧版 `integration/v0.2` 和 `integration/scene-v2` 仅供历史对照。已有工作树先用 `git worktree list` 和 `git branch -vv` 核对。只有分支已经存在、尚未检出且目标目录空闲时，才需要执行类似 `git worktree add .worktrees/desktop feat/desktop` 的命令。

每个新工作树先运行 `pnpm install --frozen-lockfile`。运行全工作区 Cargo 测试或 Clippy 前，先执行 `pnpm run desktop:prepare` 生成图标和页面。`pnpm test` 已包含这一步。各模块通过自测后在各自分支提交。集成人预检后按编号规则逐个合并，检查合并结果后依次运行以下命令。

```sh
pnpm test
cargo fmt --all --check
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo clippy -p weft-wasm --locked --target wasm32-unknown-unknown -- -D warnings
pnpm run test:desktop
pnpm run test:service
pnpm run test:browser
pnpm run desktop:build
pnpm run package
```

在 Windows 上验证安装包构建，单独记录是否实际启动和安装。核对离线导出的原作与二创副本能分别打开，游戏目标和署名符合各自的发布快照。需要集成分支时，完成验证后将授权范围内的改动合入 `main`。

需要在另一台电脑保留历史时，可将离线 Git 包复制为 `ThinkBeyond.bundle`，在该文件所在目录执行以下操作。请使用新的目标目录。

```sh
git clone -b main ThinkBeyond.bundle ThinkBeyond
cd ThinkBeyond
git log --graph --oneline --all
```

在新克隆中用下面的命令建立全新的工作树。只在没有同名本地分支和目录时执行。使用已交付的工作区时直接进入上表所列目录。

```sh
git worktree add -b feat/rules .worktrees/rules main
git worktree add -b feat/engine .worktrees/engine main
git worktree add -b feat/browser .worktrees/browser main
```

## 在 Windows 本地打包

在仓库根目录使用 Windows x64、PowerShell 7.4 或更高版本、Node.js 24、pnpm 11.25.0、Rust MSVC、Visual Studio C++ 构建工具、Windows SDK 和 WebView2。安卓测试包还需要 JDK 21、Android SDK Platform 35 和 Build-Tools 35.0.0。设置 `JAVA_HOME`，SDK 可放在默认的 `%LOCALAPPDATA%\Android\Sdk` 或通过 `ANDROID_HOME` 指定。

```powershell
rustup target add wasm32-unknown-unknown x86_64-unknown-linux-musl
pnpm install --frozen-lockfile
pnpm run package:local
```

本机打包无需注册运行器。命令使用 Rust 自带的链接器交叉编译 Linux 规则程序，生成网页版、源码包、联机服务器、双平台管理端、安卓测试包以及 EXE 和 MSI。在 `outputs/SHA256SUMS.txt` 中查看本次文件和校验值。普通构建沿用源码版本，不上传、不产生正式标签。首次安装工具或获取依赖需要联网。运行 `pnpm run package:local -Verify` 可连同发布前测试一起执行。验证模式和本机自动发布还需按[服务测试说明](server/php/README.md#测试)安装 PHP 8.6、所需扩展（含 pdo_sqlite）和 MySQL 8。请在运行器账户的终端确认 php 和 mysqld 命令可用。手动云端任务会准备这些工具。

### 接入自动打包

为仓库单独准备可信的 Windows 账户和工作目录，使用上面的工具链，确保其可以在终端执行 `pwsh`、`pnpm`、`rustup` 和 `cargo`。使用非管理员账户，在隔离环境中运行。仓库级运行器可能接受其他分支提交的工作流，专用标签只用于调度。只允许可信人员向该仓库写入工作流，禁止在有私人资料的账户下接收不可信任务。

1. 首次安装运行 `pwsh -NoProfile -File tools/prepare-runner.ps1`。它从 GitHub 官方发布页下载 Windows x64 运行器并核对 SHA-256，已有目录时停止。已有安装可直接进入下一步。
2. 仓库管理员打开 [Actions 运行器设置](https://github.com/1764305279/ThinkBeyond/settings/actions/runners)，选择 **New self-hosted runner → Windows → x64**。只在本机官方交互窗口完成配对，使用下列专用标签并关闭默认标签。保留独立的默认工作目录，选择前台运行。

```powershell
Set-Location -LiteralPath (Join-Path $env:LOCALAPPDATA 'ThinkBeyond\actions-runner')
.\config.cmd --url https://github.com/1764305279/ThinkBeyond --labels thinkbeyond-windows-x64 --no-default-labels
.\run.cmd
```

3. 在设置页确认运行器为 **Idle** 且标签正确，再启用这版主线工作流。日常只需在运行器目录执行 `.\run.cmd`，保持窗口开启。按 Ctrl+C 停止接单。不要把运行器目录或配对信息放入项目。自托管运行器默认在工具缓存的 `ThinkBeyond/cargo-build` 下复用 Rust 中间文件，已有 `CARGO_BUILD_BUILD_DIR` 设置时沿用本机配置。
4. 本机离线时自动任务会排队。如需云端备用，先核实目标提交仍为当前主线，取消尚未执行的排队任务，再到 **Actions → ThinkBeyond Release → Run workflow** 选择 `main`。手动启动使用 GitHub 托管的 Windows，普通重跑沿用原任务的执行位置。不要同时为同一提交启动两次发布。

## 主线自动发布

先执行 `git fetch --no-tags origin` 和 `pnpm run team:status`，核对各分支相对 `origin/main` 的提交差异。该命令只比较历史，不执行合并。验收时记录主线提交号、测试平台和结果。

GitHub 收到 `main` 的推送后，[ThinkBeyond Release](https://github.com/1764305279/ThinkBeyond/actions/workflows/release.yml) 为本次推送的最终提交编译一次。直接提交、快进合并、合并提交和通过 GitHub 合入的 PR 都适用。开发分支、集成分支、未合并的 PR 和标签推送都不发布。验证通过且明确获准的改动方可进入 `main`，团队从同一次主线发布下载并验收。工作流核对 EXE 和 MSI 文件名中的版本与 MSI 的产品版本，发布说明标注核对后的 Windows 版本号。提交信息中不要使用跳过 CI 的指令。

1. 主线推送默认交给带有 `thinkbeyond-windows-x64` 标签的本地运行器。Windows 任务按[服务测试说明](server/php/README.md#测试)准备 PHP 8.6 和 MySQL 8，按锁文件安装依赖，调用 `tools/package-local.ps1 -Release`，强制执行发布、引擎、安卓、浏览器、联机、服务端、团队和桌面测试。源码包须通过 CRC 和 HTML 逐字节重建检查。安装包通过版本校验后，任务只上传工作流列明的成品。GitHub 托管的 Linux 任务从这次上传的管理端压缩包中提取规则程序，校验其静态链接和真实运行结果，成功后才允许发布。
2. 仅发布任务使用仓库写权限和 GitHub 自动提供的短期凭据。它在草稿中上传 `ThinkBeyond.html`、`ThinkBeyond-Source.zip`、包含 Windows 和 Linux x64 规则程序的 `ThinkBeyond-Admin.zip`、适用的安装包和 `SHA256SUMS.txt`，核对大小与 SHA-256 后发布。生成物不提交到 Git。发布规则保存在 [工作流](https://github.com/1764305279/ThinkBeyond/blob/main/.github/workflows/release.yml) 和 [发布脚本](https://github.com/1764305279/ThinkBeyond/blob/main/tools/release.cjs) 中。
3. 在 [GitHub Releases](https://github.com/1764305279/ThinkBeyond/releases) 核对标签 `main-<提交号前12位>` 与完整提交号。下载后可在 PowerShell 执行 `Get-FileHash -Algorithm SHA256 .\ThinkBeyond.html`，与清单的同名条目比对。较早提交的补发不会把最新正式版回退到旧提交。

Windows 正式安装包沿用桌面工程的主版本和次版本，构建号取工作流运行编号，编译时通过 `THINKBEYOND_RELEASE_SHA` 标记对应的主线提交。禁止提前手工创建正式标签。发布后按[平台安装包分发说明](server/php/README.md#从本站分发安装包)同步并核对平台版本、EXE 和 MSI。PC 客户端只使用平台的公开清单和对应标签下的安装包，平台不可用时稍后重试，不查询 GitHub 或 Git。

构建或校验失败时，先在 Actions 查看失败步骤。临时故障恢复后，在对应运行中选择 **Re-run failed jobs**。构建产物保留 7 天，过期后用 **Re-run all jobs** 重新构建。重跑会续传该提交的未完成草稿，已发布版本只校验。标签冲突时先核对提交与已有发布，不移动标签、不覆盖正式版。若需改代码，按正常流程修复、验证并合入主线。

## 兼容性检查

- `GameSpec` 保持 `theme`、`mode`、`time`、`target`、`lives`、`speed`、`item` 七个字段。解码失败不修改草稿，启动游戏前和发布时均校验配置。
- `jump`、`traps` 和 `duo` 的 `target` 表示从第一关开始连续玩的关数，范围为 1 至 3。横版跳跃每关固定收集三个物品。总时长至少为关数乘以 10 秒，跨关保留剩余时间和生命。切换玩法时区分收集数量和关数。
- `SceneSpec` 使用 `version: 2` 和 `mode: "scene"`，通过独立的 `validateScene` 和 `newScene` 请求传给 WASM。每个对象有一条点击规则，唯一的计数规则按对象编号激活终点。更换外观不改变规则。经典草稿和原有存储键保持兼容。
- 逻辑画布为 960 × 540。经典和场景玩法由浏览器提交设备事件和单调时间，Rust 每秒推进 60 步，按显示帧绘制。单帧间隔超过 0.5 秒时暂停。恢复时保留不足一步的余量，清空按键和待处理事件，不补算后台时间。
- 每局只选一种接口。经典和场景玩法用 `input`、`frame`、`pause`、`resume`，只读快照用 `snapshot`。原有单步 `step`、直接点击 `tap` 和三维 `advance` 供创作台逐步录制与旧调用方使用，经典单步上限仍为 0.06 秒。关闭、结算或重玩时释放实例。
- 闯关使用 `platformStep(dt, dx, jump, dx2, jump2)` 同时推进两位玩家。方向为 −1、0 或 1，跳跃传按住状态。快照的 `stage` 包含本关角色、平台、机关、收集物、开关和出口，旧玩法的快照省略此字段。浏览器负责收集输入和绘制，Rust 决定能否落地、开门和过关。
- 打捞、羽毛球、对战、引水和闯关沿用各自的控制接口，浏览器按 1/60 秒的固定步长推进，暂停时停止调用。
- 发布文件继续内嵌 WASM 与单个公开快照。用离线浏览器验证接收、游玩、二创和再次发布，并检查私有对话未进入文件。

## 泡泡对战接口

`mode: "bubble"` 沿用原七字段，`lives` 是每人生命，`target` 和 `item` 保留但不参与结算。调用 `bubbleStep(dt, first, second)` 同步传入两个玩家的 `{dir, drop}`。方向 0 至 4 依次为停止、右、下、左、上，`drop` 只在按下时为真。省略第二位玩家或传 null 时由电脑控制。快照的 `arena` 使用 13 × 9 格坐标，第一位玩家视角的结算包括 `won`、`lost` 和 `draw`。旧玩法不带此字段。

先运行 `pnpm test`，再执行 `node --test work/bubble.test.cjs`。修改界面后在独立页和创作台分别核对触控布局。发布后检查二创保留来源且无法改动原版。
