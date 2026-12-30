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

## 兼容性检查

- `GameSpec` 保持 `theme`、`mode`、`time`、`target`、`lives`、`speed`、`item` 七个字段。解码失败不修改草稿，启动游戏前和发布时均校验配置。
- `jump`、`traps` 和 `duo` 的 `target` 表示从第一关开始连续玩的关数，范围为 1 至 3。横版跳跃每关固定收集三个物品。总时长至少为关数乘以 10 秒，跨关保留剩余时间和生命。切换玩法时区分收集数量和关数。
- 逻辑画布为 960 × 540。帧间隔以秒传入，单步上限 0.06 秒。复现一局需要配置、随机种子和完整的输入及时序，粒子效果不影响游戏逻辑。
- `newGame` 返回独立的游戏实例。`step` 和 `tap` 返回快照和当次碰撞，`snapshot` 可重复读。暂停时停止推进，关闭、结算或重玩时释放实例。
- 闯关使用 `platformStep(dt, dx, jump, dx2, jump2)` 同时推进两位玩家。方向为 −1、0 或 1，跳跃传按住状态。快照的 `stage` 包含本关角色、平台、机关、收集物、开关和出口，旧玩法的快照省略此字段。浏览器负责收集输入和绘制，Rust 决定能否落地、开门和过关。
- 发布文件继续内嵌 WASM 与单个公开快照。用离线浏览器验证接收、游玩、二创和再次发布，并检查私有对话未进入文件。

## 泡泡对战接口

`mode: "bubble"` 沿用原七字段，`lives` 是每人生命，`target` 和 `item` 保留但不参与结算。调用 `bubbleStep(dt, first, second)` 同步传入两个玩家的 `{dir, drop}`。方向 0 至 4 依次为停止、右、下、左、上，`drop` 只在按下时为真。省略第二位玩家或传 null 时由电脑控制。快照的 `arena` 使用 13 × 9 格坐标，第一位玩家视角的结算包括 `won`、`lost` 和 `draw`。旧玩法不带此字段。

先运行 `pnpm test`，再执行 `node --test work/bubble.test.cjs`。修改界面后在独立页和创作台分别核对触控布局。发布后检查二创保留来源且无法改动原版。
