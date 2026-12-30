# 思无界并行开发约定

主线 `main` 保存通过集成验收的版本。`baseline/js-prototype` 指向最初的 JavaScript 原型。`refactor/wasm` 负责首轮集成。

## GitHub 同步

按本分支的 [Codex 协作规则](AGENTS.md)，Codex 在每个独立步骤验证通过后，只提交该步骤的改动。手动编辑文件时，保存不会触发提交。启用同步后，Git 在提交或合并完成后推送当前分支到 [ThinkBeyond](https://github.com/1764305279/ThinkBeyond) 的同名分支，核对远端提交号，并为没有上游的分支设置跟踪关系。

未提交的内容留在原工作树。同步不会自动拉取、合入主线、强推或发布标签。其他电脑需要自行获取更新。脚本会检查待推送历史中的文件名和常见凭据格式，提交前仍须核对差异。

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

## 分工

| 开发线 | 本机工作树 | 主要路径 | 最小自测 |
| --- | --- | --- | --- |
| `feat/rules` | `.worktrees/rules` | `crates/weft-rules` | `cargo test -p weft-rules` |
| `feat/engine` | `.worktrees/engine` | `crates/weft-engine` | `cargo test -p weft-engine` |
| `feat/browser` | `.worktrees/browser` | `work/src` 的界面、交互与绘制 | `node work/build.cjs`，然后 `pnpm run test:browser` |
| 集成负责人 | 仓库根目录 | `weft-spec`、`weft-wasm`、`bridge.js`、工作区清单、锁文件与构建脚本 | README 的全量验证 |

模块改动在各自工作树内提交。新增共享字段时，先由集成负责人提交兼容性测试和协议变更，再由其他分支合入。新增依赖时说明用途，集成人核对两份锁文件。分线提交前先执行 `git status --short --branch`，只暂存自己的文件。不要把本机交接记录、临时输出、草稿或认证资料提交到 Git。

## 本机继续开发

```sh
git worktree list
git -C .worktrees/engine status --short --branch
git -C .worktrees/engine merge --ff-only main
git -C .worktrees/engine log -1 --oneline
```

先确认对应目录干净。若分支已有未合入的提交，通过正常合并保留变更。集成人从最新 `main` 切出一条集成分支，逐个 `git merge --no-ff feat/engine` 等，运行全量验证后让 `main` 快进到集成结果。工作树共用 Git 对象和分支，各自持有独立的文件和索引。

需要在另一台电脑保留历史时，可复制离线 Git 包，在该文件所在目录执行以下操作。请使用新的目标目录。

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

## 主线自动发布

GitHub 收到 `main` 的推送后，[ThinkBeyond Release](https://github.com/1764305279/ThinkBeyond/actions/workflows/release.yml) 为本次推送的最终提交编译一次。直接提交、快进合并、合并提交和通过 GitHub 合入的 PR 都适用。开发分支、集成分支、未合并的 PR 和标签推送都不发布。合入主线须事先获得授权。提交信息中不要使用跳过 CI 的指令。

1. Windows 构建任务按锁文件安装依赖，运行 `node --test tools/release.test.cjs`、`pnpm test`、`pnpm run test:browser` 和 `pnpm run package`。源码包必须通过 CRC 检查，并重建出逐字节相同的 HTML。主线包含 `desktop/src-tauri/tauri.conf.json` 时，还运行 `pnpm run test:desktop` 和 `pnpm run desktop:build`，分别收集一个 EXE 和一个 MSI。
2. 仅发布任务使用仓库写权限和 GitHub 自动提供的短期凭据。它在草稿中上传 `ThinkBeyond.html`、`ThinkBeyond-Source.zip`、适用的安装包和 `SHA256SUMS.txt`，核对大小与 SHA-256 后发布。生成物不提交到 Git。发布规则保存在 [工作流](https://github.com/1764305279/ThinkBeyond/blob/main/.github/workflows/release.yml) 和 [发布脚本](https://github.com/1764305279/ThinkBeyond/blob/main/tools/release.cjs) 中。
3. 在 [GitHub Releases](https://github.com/1764305279/ThinkBeyond/releases) 核对标签 `main-<提交号前12位>` 与完整提交号。下载后可在 PowerShell 执行 `Get-FileHash -Algorithm SHA256 .\ThinkBeyond.html`，与清单的同名条目比对。较早提交的补发不会把最新正式版回退到旧提交。

构建或校验失败时，先在 Actions 查看失败步骤。临时故障恢复后，在对应运行中选择 **Re-run failed jobs**。构建产物保留 7 天，过期后用 **Re-run all jobs** 重新构建。重跑会续传该提交的未完成草稿，已发布版本只校验。标签冲突时先核对提交与已有发布，不移动标签、不覆盖正式版。若需改代码，按正常流程修复、验证并合入主线。

## 兼容性检查

- `GameSpec` 保持 `theme`、`mode`、`time`、`target`、`lives`、`speed`、`item` 七个字段。解码失败不修改草稿，启动游戏前和发布时均校验配置。
- 逻辑画布为 960 × 540。帧间隔以秒传入，单步上限 0.06 秒。复现一局需要配置、随机种子和完整的输入及时序，粒子效果不影响游戏逻辑。
- `newGame` 返回独立的游戏实例。`step` 和 `tap` 返回快照和当次碰撞，`snapshot` 可重复读。暂停时停止推进，关闭、结算或重玩时释放实例。
- 发布文件继续内嵌 WASM 与单个公开快照。用离线浏览器验证接收、游玩、二创和再次发布，并检查私有对话未进入文件。
