# 思无界并行开发约定

主线 `main` 保存通过集成验收的版本。`baseline/js-prototype` 指向最初的 JavaScript 原型。`refactor/wasm` 负责首轮集成。Git 仓库保存在本地，分支不会自动同步到其他电脑。

## 应用优先的验收顺序

1. 进入 `feat/app-games` 或包含它的工作树。运行 `pnpm install --frozen-lockfile`、`pnpm run models`、`pnpm test` 和 `pnpm run test:desktop`。首次执行桌面 Cargo 命令前需 `pnpm run desktop:prepare` 生成图标、模型表和场景素材。
2. 创作台与发现页共用 `play_game`，原生窗口直接运行 Rust。应用游玩必须独立于 HTML 文件、浏览器和服务端。桌面 UI 仅传入经校验的数据，不能另写玩法判断。
3. 变更模型用 Three.js 编辑源码、导出 GLB、回读并核对资源清单。原生与编辑器预览均需加载目标版本。导入游戏包验证固定版本与私有数据隔离。详见[原生验收](docs/3D-VALIDATION.md)。
4. 再运行 `pnpm run test:browser` 保留网页兼容，按需运行 `pnpm run package` 和 `pnpm run desktop:build`。区分隐藏窗口测试、模拟命令、实际启动与完整安装实测。

## 分工

| 开发线 | 本机工作树 | 主要路径 | 最小自测 |
| --- | --- | --- | --- |
| `feat/rules` | `.worktrees/rules` | `crates/weft-rules` | `cargo test -p weft-rules` |
| `feat/engine` | `.worktrees/engine` | `crates/weft-engine` | `cargo test -p weft-engine` |
| `feat/browser` | `.worktrees/browser` | 浏览器编辑器、交互与绘制 | `pnpm test`，然后 `pnpm run test:browser` |
| `feat/desktop` | `.worktrees/desktop` | `desktop/`、`work/desktop*.cjs`、`work/src/desktop.js` | `pnpm run test:desktop` |
| `feat/server` | `.worktrees/server` | 服务存储、账号、路由、报表及 `server/tests/service.test.cjs` | `pnpm run test:service` |
| `feat/admin` | `.worktrees/admin` | `server/admin/`、`server/tests/browser.test.cjs` | `pnpm run test:service`，覆盖桌面与窄屏 |
| `feat/ai` | `.worktrees/ai` | `server/providers.cjs`、`server/jobs.cjs` 及独立的模型适配测试 | `pnpm run test:service`，只用模拟上游 |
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

本轮桌面、服务、后台、模型和 3D 五条分支共用已验证的 `a7a176d` 基线，其中包含思无界离线编辑器、可选服务和桌面工程。要查看五条分支合并后的代码，请进入 `.worktrees/integration-v0.2`。已有工作树时直接复用，先用 `git worktree list` 和 `git branch -vv` 核对。只有分支已经存在、尚未检出且目标目录空闲时，才需要执行类似 `git worktree add .worktrees/desktop feat/desktop` 的命令。

每个新工作树先运行 `pnpm install --frozen-lockfile`。运行全工作区 Cargo 测试或 Clippy 前，先执行 `pnpm run desktop:prepare` 生成图标和页面。`pnpm test` 已包含这一步。各模块通过自测后在各自分支提交。集成人在集成工作树逐个执行 `git merge --no-ff feat/desktop` 等，检查合并结果后依次运行以下命令。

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

在 Windows 上验证安装包构建，单独记录是否实际启动和安装。核对离线导出的原作与二创副本能分别打开，游戏目标和署名符合各自的发布快照。全量验收后保留集成分支，经明确授权再合入 `main` 或发布。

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
- `SceneSpec` 使用 `version: 2` 和 `mode: "scene"`，通过独立的 `validateScene` 和 `newScene` 请求传给 WASM。每个对象有一条点击规则，唯一的计数规则按对象编号激活终点。更换外观不改变规则。经典草稿和原有存储键保持兼容。
- 逻辑画布为 960 × 540。浏览器按 1/60 秒固定步长推进，按显示帧绘制。单帧间隔超过 0.5 秒时暂停，经典 Rust 接口仍将单步限制为 0.06 秒。复现一局需要配置、随机种子和完整的输入及时序，粒子效果不影响游戏逻辑。
- `newGame` 返回独立的游戏实例。`step` 和 `tap` 返回快照和当次碰撞，`snapshot` 可重复读。暂停时停止推进，关闭、结算或重玩时释放实例。
- 桌面游戏使用 .tbgame 单版本数据包。历史网页格式保留单快照兼容测试。用离线浏览器验证接收、游玩、二创和再次发布，并检查私有对话未进入文件。
