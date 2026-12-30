# 思无界并行开发约定

主线 `main` 保存通过集成验收的版本。`baseline/js-prototype` 指向最初的 JavaScript 原型。`refactor/wasm` 负责首轮集成。

## GitHub 同步

在已启用同步的工作树中，每个独立步骤完成并验证后，只暂存这一步的文件并提交。Git 在提交或合并完成后把当前分支推到[思无界私有仓库](https://github.com/1764305279/ThinkBeyond)的同名分支，并核对远端提交号。首次推送会为没有上游的分支建立跟踪关系。打开仓库后可在分支菜单切换版本。其他电脑仍需自行获取更新。

同步只处理已提交的历史。未暂存的修改、仅暂存的文件和未跟踪的文件都留在原工作树。钩子不会合并到主线、强推或自动发布标签。提交前仍须人工核对差异，文件名和常见密钥格式检查不能识别所有敏感数据。

### 安装与验证

当前电脑已配置。新克隆需要单独安装。使用 Git、Node.js 24 和 Git 凭据管理器，先核对 `origin` 的唯一收发地址均为 `https://github.com/1764305279/ThinkBeyond.git`，确认拥有写权限。以下命令在含有脚本的分支执行。

```sh
node --test tools/github-sync.test.cjs
node tools/github-sync.cjs install
git config --bool --get thinkbeyond.autoPush
```

安装程序将脚本复制到本仓库共享的 `post-commit` 和 `post-merge` 钩子，作用于本机所有关联工作树。已有不同钩子或自定义钩子目录时会停止。测试只使用临时本地仓库。切换分支不会替换已安装的脚本。

### 暂停和恢复

- 检查提交结果时，用 `git status --short --branch` 查看上游状态，再将 `git rev-parse HEAD` 与 `git ls-remote --refs origin refs/heads/main` 的提交号比较。将 `main` 换成实际分支名。
- 网络或认证失败时，本地提交仍然存在。恢复连接或通过凭据管理器重新登录后，执行 `git hook run post-commit` 补推当前分支。下次在同一分支提交也会重试。若提示分叉，先获取并核对差异。若命中敏感内容，检查整个待推送历史，切勿强推或跳过检查。
- 执行 `git config --local thinkbeyond.autoPush false` 可暂停本仓库全部工作树的自动推送，改为 `true` 可恢复。只暂停一次可用 `git -c thinkbeyond.autoPush=false commit -m "说明"`。恢复后推送会包含此前尚未同步的祖先提交，私密内容不要提交到这些分支。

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

## 兼容性检查

- `GameSpec` 保持 `theme`、`mode`、`time`、`target`、`lives`、`speed`、`item` 七个字段。解码失败不修改草稿，启动游戏前和发布时均校验配置。
- 逻辑画布为 960 × 540。帧间隔以秒传入，单步上限 0.06 秒。复现一局需要配置、随机种子和完整的输入及时序，粒子效果不影响游戏逻辑。
- `newGame` 返回独立的游戏实例。`step` 和 `tap` 返回快照和当次碰撞，`snapshot` 可重复读。暂停时停止推进，关闭、结算或重玩时释放实例。
- 发布文件继续内嵌 WASM 与单个公开快照。用离线浏览器验证接收、游玩、二创和再次发布，并检查私有对话未进入文件。
