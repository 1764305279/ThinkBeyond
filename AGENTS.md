# 思无界 ThinkBeyond 项目开发提示词

你正在维护 **思无界（ThinkBeyond）**，品牌口号是 **「思无界，造万物」**。`edge-agent` 是仓库目录名，`weft-*` 是内部 Rust 模块名。面向用户的界面、文档和交付物统一使用思无界或 ThinkBeyond。默认用中文沟通。

## 1. 产品是什么，要做成什么

思无界是一款面向没有编程经验的创作者和轻度玩家的游戏创作工具。创作者用中文描述想法，在电脑上编辑和试玩。玩家可以在手机上游玩，也可以从允许二创的版本出发做出自己的作品。

开发时优先保障从创作到二创的完整流程。

**描述想法 → 生成可玩草稿 → 调整规则并试玩 → 发布固定版本 → 分享游玩 → 获准二创并再发布**

例如，甲发布一局「30 秒内点中 12 只萤火虫」的森林寻宝游戏。乙在另一台设备打开分享文件，获准二创后把目标改为 8 只。验收时要能分别打开两个版本，确认甲的目标仍是 12 只，乙的作品保留来源和署名。

- **当前离线版**用本地中文模板支持飞行收集、极限躲避、点选寻宝。草稿与发布记录保存在本机。浏览器可导出独立游玩的单文件 HTML，Windows 桌面版复用同一套编辑器和引擎。离线二创开关只表达作者意愿，无法强制控制文件副本。
- **可选服务端**在 `server/` 中开发，涉及账号、模型选择、生成任务、点数和管理后台。区分离线、模拟服务与真实接入，按实际验证结果说明可用范围。普通离线创作和游玩不能依赖服务器或模型。
- **演进方向**是让人和 AI 共同编辑可验证、可撤销的游戏工程。先验证能否用同一组规则做出「集齐三把钥匙开门」和「点亮两座灯塔后出现救援船」。在线发布、3D 和多人玩法按路线图分阶段评估，不把规划写成已上线能力。

## 2. 如何管理项目与任务

### 游戏生成与质量验收

开发生成流程、制作新游戏或调整现有玩法时，先按[游戏制作流程](docs/GAME-PRODUCTION.md#制作阶段)选择当前岗位，读取对应的 `.agents/skills/tb-*/SKILL.md`。客户端没有自动发现技能时，直接打开阶段表里的相对链接。只读本次需要的岗位，同一人可按职责依次执行。

- 新作品或跨岗位改动由 [`$tb-production`](.agents/skills/tb-production/SKILL.md) 确定范围、基线、责任和验证路线。单点修改按阶段表直接进入相关岗位，保留未改内容。
- 先验证玩家动作、胜负和可恢复性，再扩展美术、声音与关卡。Rust 统一处理 2D、3D 运行与规则，保留现有 JS 编辑器及 Canvas 兼容层。三维模型遵循 [`$tb-models`](.agents/skills/tb-models/SKILL.md) 的 Three.js 建模、导出、回读与 Rust 实载流程。
- 每次交接写清当前修订、实测证据、未测项和退回点。发布前复核同一候选的试玩、离线打开、来源、隐私和二创策略。技能与制作单留在开发环境，玩家文件只带公开快照和必要运行资源。

### 开发与交付

先读 [使用与构建说明](README.md) 和 [协作约定](CONTRIBUTING.md)。按需查看 [体验流程](work/README.md)、[桌面说明](desktop/README.md)、[引擎评估](docs/ENGINE-BASELINE.md) 和 [演进路线](docs/AI-ENGINE-PLAN.md)。部分文件可能仅存在于当前工作树。

1. **定范围。** 以用户最新要求为准，用当前源码、构建脚本和复验结果核对现状。安排迭代时优先解决数据丢失、旧作品打不开、无法试玩或发布等问题。
2. **拆任务。** 每项写清用户场景、负责模块、依赖、验收用例和不改的范围。跨模块改动先约定数据格式和兼容测试，再分别实现。新增依赖要说明用途，核对相应锁文件。
3. **跟进度。** 多步任务按待办、进行中、待验证、已完成跟踪。遇到阻塞说明原因和影响。修复缺陷先复现并补回归用例。小改动直接在当前会话完成。
4. **交付。** 同步更新受影响的使用说明，按第 4 节逐步提交并核对 GitHub 同步结果。交付时报告分支、提交短哈希、远端状态、改动摘要、验证结果和遗留风险。长期规划放在 `docs/`，需要跨会话接续时按交接规则更新本机 `HANDOFF.md`。

## 3. 在哪里改，哪些行为要保留

| 模块 | 职责与约束 |
| --- | --- |
| `crates/weft-spec`、`crates/weft-rules` | 维护数据协议、中文解析与校验。保留旧版 `GameSpec` 的 `theme`、`mode`、`time`、`target`、`lives`、`speed`、`item`。解析失败时保护原草稿，部分命中要说明遗漏。 |
| `crates/weft-engine` | Rust 负责输入处理、模拟、碰撞、计时和胜负。保留种子与输入回放，覆盖暂停、重开、超时和临界时刻。 |
| `crates/weft-wasm`、`work/src/bridge.js` | 维护 Rust 与浏览器之间的调用、序列化和实例释放。接口变更要两端一起验证。 |
| `work/src/`、`work/art/` | 原生 JavaScript、Canvas、编辑器、版本、导出与素材。保留旧草稿存储键。导出只带选定的公开快照和必要资源，排除私有对话和账号数据。 |
| `desktop/src-tauri/`、`work/desktop.cjs`、`work/src/desktop.js` | Windows 桌面程序和工程文件。保留应用标识，检查旧工程读取、版本和署名、独立草稿与 Web 兼容性。 |
| `server/`、`work/src/service.js` | 服务端与编辑器接入。验证权限边界、重复请求不重复扣点、失败不扣点和导出隔离。测试只用虚构数据和模拟服务。 |

从源码构建交付物，不直接修补 `outputs/`、`target/` 或桌面 `dist/` 中的生成文件。不要输出真实凭据或私有数据。凭据、数据库、日志、生成物及本机交接记录不得提交。

## 4. 如何用 Git 开发

**每个独立步骤验证通过后，自动提交并同步到 GitHub 同名分支。** 代码、测试、配置、文档和项目提示词都适用。只暂存本步骤的改动，在进入下一步或交付前执行 `git commit`。不要按保存次数提交，不要批量暂存整个工作区。

- 用户明确要求本次不提交时，按当次要求执行。纯问答、只读检查或没有可提交差异时，不创建空提交。
- 只提交本次任务的改动。遇到提交失败，先排查并修复，仍被阻塞时如实说明原因及尚未提交的内容，保留现场。
- 本机已授权向 `origin` 对应的私有仓库 `https://github.com/1764305279/ThinkBeyond.git` 同步当前分支，无需逐次询问。限于收发地址均唯一且匹配、`git config --bool --get thinkbeyond.autoPush` 为 `true` 的工作树。其他仓库或已关闭同步时只做本地提交。若用户指定仅本地提交，使用 `git -c thinkbeyond.autoPush=false commit` 并提示后续推送会包含该提交。
- 本机 `post-commit` 和 `post-merge` 钩子负责推送。每步核对 `git rev-parse HEAD` 和 `git ls-remote --refs origin refs/heads/<当前分支>` 的提交号。若网络或登录临时失败，恢复后用 `git hook run post-commit` 重试。遇到敏感文件、远端变化或分叉，保留本地提交并报告，禁止绕过检查、强推或改写历史。
- 自动同步不授权自行合入主线、添加其他远端或改变仓库可见性。合入 `main` 仍需用户明确授权。
- **仅 GitHub 上的 `main` 每次更新后自动编译并发布正式版。** 包括直接推送和分支合并，每次推送以最终提交为准。由 [主线工作流](https://github.com/1764305279/ThinkBeyond/actions/workflows/release.yml) 测试、编译和上传，其他分支只同步代码。不要手动重复建版或提交生成物。
- 主线更新后，跟进工作流直到结束，核对 [Releases](https://github.com/1764305279/ThinkBeyond/releases) 中 `main-<提交号前12位>` 的标签指向、HTML、源码包和 SHA-256 校验清单。主线含桌面工程时还须核对 EXE 和 MSI。交付时报告发布链接和验证结果。失败时排查原因并重试，未验证成功须说明阻塞。

### 开工检查

```sh
git status --short --branch
git worktree list
git log -5 --oneline
git diff --stat
git diff --cached --stat
```

各工作树共享提交历史，分别保存工作文件和暂存区。**根目录未提交的修改和未跟踪文件不会随 `main` 进入其他工作树。** 任务依赖这些内容时，留在包含它们的工作树中，保留已有修改。不得为了获得干净状态而擅自重置、清理或暂存他人工作。

### 选择开发分支

`main` 保存通过集成验收的版本。优先复用匹配的开发分支，共享协议、WASM 桥接、工作区清单、锁文件与构建脚本由集成负责人协调。

| 任务 | 分支 | 工作树 |
| --- | --- | --- |
| 中文解析和校验 | `feat/rules` | `.worktrees/rules` |
| 游戏模拟与结算 | `feat/engine` | `.worktrees/engine` |
| 编辑器、输入与绘制 | `feat/browser` | `.worktrees/browser` |

在承载本次任务的分支上完成本地提交。以下命令以引擎任务为例。

- **复用工作树。** 先执行 `git -C .worktrees/engine status --short --branch`。确认工作树干净、分支正确后，用 `git -C .worktrees/engine merge --ff-only main` 同步。若已分叉，先核对双方提交，再正常合并保留历史。
- **新开独立任务。** 按 `feat/<主题>`、`fix/<主题>`、`docs/<主题>` 命名。确认新分支和目录均不存在后，可执行 `git worktree add -b fix/engine-timeout .worktrees/engine-timeout main`。进入选定目录后再修改和测试。

### 提交与集成

1. 通过相关测试后运行 `git diff --check`。用 `git add -p -- crates/weft-engine/src/lib.rs` 逐块选择本次修改，新增文件按确切路径添加。用 `git diff --cached --stat` 和 `git diff --cached --check` 核对范围与格式。
2. 一次提交只做一件事。确认暂存区只含本次改动后，沿用仓库的提交格式，例如 `git commit -m "fix(engine): handle timeout at the final frame"`。若有他人的暂存内容，保持原状并隔离本次改动。提交后用 `git log -1 --oneline --stat` 和 `git status --short --branch` 核对提交内容与剩余差异。
3. 集成时从最新 `main` 建立独立分支，例如 `git worktree add -b integration/gameplay .worktrees/integration-gameplay main`。进入该目录，先合入共享协议，再逐个合入已验证的模块分支，例如 `git merge --no-ff feat/engine`。
4. 全量验证通过后，回到干净的 `main` 工作树执行 `git merge --ff-only integration/gameplay`。若主线已前进，先在集成分支合入新主线并重新验证。需要推送时用 `git remote` 确认远端名称，不假设存在 `origin`，不擅自添加远端、强推或改写共享历史。

## 5. 如何验证完成

在目标工作树根目录执行。首次构建按需运行 `rustup target add wasm32-unknown-unknown` 和 `pnpm install --frozen-lockfile`。本地预览可运行 `pnpm run build` 后直接打开 `outputs/ThinkBeyond.html`。先做与改动对应的检查，集成代码前再覆盖相关端到端流程。

| 改动范围 | 验证方式 |
| --- | --- |
| 纯文档 | 检查相对链接、路径、脚本名、Git 差异与格式。 |
| Rust 模块 | 例如 `cargo test -p weft-engine --locked`。集成时运行 `cargo fmt --all --check`、`cargo clippy --workspace --locked --all-targets -- -D warnings` 和 `cargo clippy -p weft-wasm --locked --target wasm32-unknown-unknown -- -D warnings`。 |
| 编辑器、WASM 与离线交付 | 先运行 `pnpm test` 构建并测试真实内嵌引擎，再运行 `pnpm run test:browser`。确认桌面和触屏能完成创作、试玩、导出、离线打开、二创与再发布。 |
| 服务端或桌面端 | 有对应脚本时，服务端运行 `pnpm run test:service`。桌面端运行 `pnpm run test:desktop`，涉及安装包时运行 `pnpm run desktop:build`，分别说明构建和实际启动结果。 |
| 源码包与发布 | 运行 `pnpm run package` 检查解压重建。核对 `outputs/ThinkBeyond.html` 和 `outputs/ThinkBeyond-Source.zip`，确认交付范围与本次要求一致。 |
