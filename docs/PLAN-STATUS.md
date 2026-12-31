# 思无界计划核对表

## 集成分支整合快照（2026-12-31）

为收拢多会话并行产生的分支与工作树，建立了集成分支 [`integration/final-jan1`](https://github.com/1764305279/ThinkBeyond/tree/integration/final-jan1)，以 main · r218 · `0dbacf7` 为基线，分批合入已完成的功能线。截至本次核对，该分支领先基线 **191 个提交**、改动 **285 个文件（+31554 / −1590）**，HEAD 为 `8f2c881`。已通过全部改动 JS 的 `node --check`、全部改动 PHP 的 `php -l`，以及 `cargo check -p weft-engine -p weft-rules -p weft-wasm -p weft-spec`（引擎 crate 全部通过；`thinkbeyond-desktop` 仅因本工作树缺少 Tauri 构建资源 `icons/icon.ico` 而无法编译，与合并代码无关）。

### 已合入集成分支的功能线

| 功能 | 合入时点的提交 | 说明 |
| --- | --- | --- |
| converge 集成线 | r390 · `8ab60e0`、r392 · `060669f` | 引导创作、独立游戏库（含换装）、离线封面、手机竖屏、AI 预算、PHP 后台（邮箱验证、Agent 管理、安装器访问检查）。 |
| 工坊编辑器 | engine-studio r379 · `b7c4618`、r380 · `5fd9def` | 空间碰撞、组件与事件规则编辑、海岛逃生离线二创、workshop 套件。 |
| 创作团队 | creation-teams · `ce7c68f` | 用配置的 Agent 团队替换玩法与模型选择器，与邮箱注册融合。 |
| 游戏社区 | web-game-detail r209 · `e0bb24f` | Git 追踪获准二创版本、按版本评论、公开来源链接。 |
| 桌面 MCP | engine-mcp r209 · `8f8f071` | 通过本地 MCP stdio 暴露思无界引擎，`--mcp` 启动桌面程序。 |

### 与 main 主线的融合（已完成）

origin/main 已由并行会话推进到 **r230 · `45680a7`**。集成分支已于 r421 · `94431ba` 完成深度融合，**AI 实时预览线与特效/团队线共存**：

- `mountGame` 统一签名 `(c,title,ui,onStart,onInput,test=null,effects,rehearsal)`，同时支持试玩回放、特效反馈和排练预览。
- `submitIdea`（AI 预览版）与 `requestGame`（云端任务/team/guided/receipt 版）作为独立函数共存，按 `selectedModel` 和 `activeTeam()` 分流。
- `makeProject`/`change` 同时接受 `report`/`preview` 参数，effects 对比和 savePreview 分支并存。
- bridge.rs Request enum 同时含 `Classify` 和 `SplitPreview` 变体；bridge.js 同时暴露 analyzeCreation/splitPreview 等方法。
- build.cjs 脚本列表含 live-preview.js + workshop/effects/creation/assistant；样式含 live-preview.css + effects/workshop/creation CSS。
- app.js 预览面板采用 tab 切换 + boardBar + stageContent 结构，tabs 含 effects tab 和 fixedDesign 保护。

验证：全部改动 JS `node --check` 通过、PHP `php -l` 通过、`cargo check` 四个引擎 crate 通过。browser.test.cjs 取 HEAD 版本（guided creation 测试保留），live preview 测试待后续补充。

### 收尾合并轮（r423–r430，2027-01-01）

codex 会话停止后，对仓库做整体检查并把仍有独立内容的远端分支并入 main。逐一比对每个未合并分支与 main 的实际文件树（两点 diff + merge-base 三点 diff），区分「内容已等价合入、仅非祖先」与「真有新增」：

- **r423 · feat/shrine**：新增 `weft-camera` crate（倾斜对焦、HDR 散景、天空、便携预设）与众智神殿岛屿 GLB。冲突文件取分支版（新特性）。
- **r424 · feat/modeling**：离线建模工具与 GLB 导出（`modeling.test.cjs`、`models/controls.mjs`、`editor.mjs` 等新文件）。共享文件取 main 演进版，建模页接线延后。
- **r425 · feat/device-play**：20 款离线游戏的触屏 CSS 适配（`work/devices/*.css` 新文件）。`game.js` 取 main 融合版。
- **r426 · feat/engine-studio**：街机单位识别修复（`intent.rs`）＋工坊文档。干净合并。
- **r427 · feat/creation-teams**：Agent 团队负责人评审、`agentContext`、按团队计费。PHP 后台取分支较新版（晚于融合时点）。
- **r428 · feat/web-game-detail**：游戏画廊、可玩预览、版本对比、评论。`game.js` 取 main 融合版以保护 `mountGame` 统一签名。
- **r429 · integration/converge r398**：可玩生成预览、`intent.rs` 更新。测试文件保留 main 较新版本。
- **r430**：补回 shrine 合并遗漏的完整 `weft-model` crate（`Cargo.toml`＋glb/render/wasm/tests）。

**内容已等价、无需再合**：feat/cow-run、feat/dorm-defense、feat/ski 的引擎 crate 与游戏文件与 main 逐字节相同（cow-run 仅 `game.js` 一行差异，main 的 `newCowRun` 为正确入口）；integration/resolve-main-r202 文件树与 main 完全一致。

验证：全部改动 JS `node --check`、PHP `php -l` 通过；`cargo check` 六个引擎 crate（含新增 weft-camera、weft-model）通过；musl 目标 `cargo check` 通过。`thinkbeyond-desktop` 仍因本工作树缺 `icons/icon.ico` 无法编译（既有问题，与合并无关）。

### 发布状态

发布由 push main 自动触发（`.github/workflows/release.yml`：linux-rules → build → publish，产出 HTML/EXE/MSI/APK/源码/后台 zip 并经 `tools/release.cjs` 建 `main-<sha>` tag 与草稿 Release）。**自 r422 · `d2bedc4` 起连续 9 次 Release 运行（#39–#47）在首个 linux-rules 作业的「Build and check standalone Linux x64 rules」步骤失败**，此前 #33–#38 均成功（最后正常发布 `main-f21100a5`）。本地复现：Windows release 构建通过、musl `cargo check` 通过、decodeWater 行为正确、bin/main 与 Cargo.lock 依赖均未受融合影响——代码层面看不出 Linux 专属错误。当前 git 凭据为只读 PAT（可 push、不可重跑作业或下载日志，POST/日志均 401/403），无法直接取日志或重跑。下一步需以写权限令牌重跑或查看 Actions 日志定位。

### 单列、未并入的竞争或冗余分支

经逐一评估，以下分支或与集成分支架构冲突、或功能已被主线吸收，暂不单方并入，留待决策：

| 分支 | 评估结论 |
| --- | --- |
| `feat/app-games`、`fix/scene-prompts` | 「原生 Rust 播放器＋应用内创作」产品方向重构，带旧构建签名（`build(wasm,studio)`）与 `native.js/art.js/web-share.js`，与 converge 浏览器创作台架构分歧。 |
| `feat/agent-admin-php` | 与 converge 各自独立实现了同一套 PHP Agent 后台（`agents.php` 两种架构），converge 版已合入。 |
| `feat/studio-ui-r34`、`fix/studio-playtest` | 工坊线早期增量（r189–r193、保留待处理编辑），核心功能已被主线 r312/r379 演进吸收或超越。 |
| `feat/cloud-platform-design` | 云平台设计文档与原型，按惯例单列，不据原型认定生产已上线。 |
| `feat/4399-*` 系列 | 历史约定单列、不进主线。 |

**主线基准**　2026-12-31 核对 [main · r208 · `4fc769d92435`](https://github.com/1764305279/ThinkBeyond/tree/4fc769d92435a59f48d7a8e13aa7b4123277f7df)。这里只判断仓库中的实现和验证记录。正式版以[发布页](https://github.com/1764305279/ThinkBeyond/releases/latest)为准。

主线已有桌面工程、2D 和固定俯视 3D、送审与公开目录。**引导创作、独立试玩回放、扩展规则、手机收藏和 AI 预算控制仍在开发分支。** 真机体验、供应商对账与新手试用仍缺完整验收。

## 已进入主线

| 范围 | 已有实现和复验入口 | 保留的边界 |
| --- | --- | --- |
| [独立游戏库](../README.md#在首页打开独立游戏) | 在 r208 的《兔子快跑》基础上加入牛马跑酷、宿舍防守、滑雪和换装，共 20 款。运行 `pnpm run test:browser` 检查离线入口与封面。 | 触屏使用浏览器模拟。单独复制创作台 HTML 时，还需把游戏 HTML 放在同一目录。 |
| 离线创作与桌面版 | [使用说明](../README.md#项目进度)、[Windows 工程与游戏包](../desktop/README.md)。中文改规则、试玩当前修订、发布、导出 HTML、导入 `.tbgame`、授权二创与署名 | 离线副本不能远程收回。独立游戏页和创作台模板的二创能力不同。 |
| 场景与模型 | `430253f`、`2f783f8` 均已进入主线。[场景编辑、密室与灯塔](3D-ENGINE-PLAN.md)采用共用 Rust 规则，支持离线试玩与二创 | 固定俯视，保留旧 2D 路径。相机、通用回放文件和真机帧时继续验收。 |
| 手机浏览器 | [触控与中断](../work/mobile.test.cjs)、[原作 12 只与二创 8 只](../work/mobile-versions.test.cjs)有模拟回归 | Android、iPhone 实机和安装版分别记录。 |
| 审核与分发 | r207 · `5c24726` 合入[公开目录 P0](PLATFORM-DISTRIBUTION.md)。默认仅链接分享，明确申请并通过审核后才公开上架。[回归用例](../server/tests/moderation.test.cjs)覆盖撤回、下架和作者状态 | 固定快照与公开范围逐版审核。作品聚合、搜索、推荐和资源分发仍按 P1–P4 推进。 |
| 管理后台 | [第一阶段 1.1–1.5](ADMIN-UPGRADE-PLAN.md)的旧库迁移、独立渠道、目录导入、采购价版本和成本统计已合入，见[升级回归](../server/tests/upgrade.test.cjs) | 模拟调用可查成本，实际账单差额、调度、分组和商业化需另验。 |

## 有实现但未合入主线

核对时远端共 136 个分支，70 个分支的顶端提交不在主线历史中。其中 42 个（含集成分支自身）已经在 [integration/converge · r377 · `7ff23d8dfc83`](https://github.com/1764305279/ThinkBeyond/tree/7ff23d8dfc83994be17e52ba80eb6636b11f432c) 的历史里。该快照包含 r208，比它多 169 个提交。下表按功能合并重复记录，分支已有代码或用例不代表全量集成验收通过。

### 已汇入 integration/converge

| 功能 | 可追溯的分支或提交 | 合入前重点 |
| --- | --- | --- |
| [引导创作](GUIDED-CREATION-PLAN.md) | `feat/guided-creation-impl`、`feat/guided-creation-wasm`、`feat/guided-ui` · `83fa5a0` | 验证“森林”和“森林，45 秒”的推荐与明确选项、取消保稿、12 → 8 二创。 |
| [创作台](STUDIO-UI-PLAN.md) | `fix/draft-storage`、`feat/studio-template-flow`、`feat/studio-round3`、`feat/playtest-p0`、`feat/assistant-p0` | 复验切面板、保存失败、试玩隔离与回放、确认和撤销。与下表第 3、4 轮分别核对。 |
| [引擎](AI-ENGINE-PLAN.md)与资源 | `fix/engine-timing`、`feat/engine-scene-physics`、`feat/engine-phase3`、`feat/asset-manifest` | 对比 10 / 30 / 60 Hz、截止步、墙体遮挡、多组拾取、行为循环上限和旧工程迁移。 |
| 生成与特效 | `feat/ai-creation`、`feat/effect-runtime`、`feat/game-production` | 类型与风格预览、离线手动组合和制作检查已有实现。中文特效编排、自动返工和逐步实时预览仍需验证。 |
| [手机与客户端](MOBILE-PLATFORM-PLAN.md) | `feat/mobile-player`、`feat/android-p0`、`feat/client-roles`、`feat/mobile-controls`、`feat/portrait-feed`、`7761542` | 收藏与最近游玩按版本回访，横竖屏和触控恢复。Android 测试包构建配置已提交，安装、升级和系统返回待实机验收。 |
| 服务与协作 | `feat/ai-usage`、`feat/agent-orchestration`、`feat/web-update-progress`、`fix/branch-governance` | 有用量限制、采购预算预留、角色管理、升级进度与分支检查。`7ff23d8` 又加入升级时同步安装包与公开下载。复验模拟失败不重复扣点、后台配置保留和升级中断。 |

### 未被上述集成快照覆盖

| 分支 | 已有实现 | 仍需核对 |
| --- | --- | --- |
| [feat/studio-ui-r34 · `8a1ef1a`](https://github.com/1764305279/ThinkBeyond/tree/8a1ef1ae2f72031d77a1ff24113025e83b34a7dd) | 对象联动、三维选取、设备预览与性能记录 | 桌面 P95 中位数 16.9 ms，目标 ≤ 16.7 ms。手机仅有模拟数据。与 `fix/studio-playtest` 的早期面板修复按行为比对。 |
| `feat/app-games`、`fix/scene-prompts`、`feat/modeling` | 原生 Rust 游玩窗口、模型选择、三维二创数量校验、建模和 GLB 导出 | 区分主线已有的桌面工程与独立原生播放器。验证资源版本和旧工程兼容。 |
| [feat/cloud-platform-design · `e665dba`](https://github.com/1764305279/ThinkBeyond/tree/e665dba7e44ae9e47561d7f06d6b73f4b3875c92) | 版本化内容包、A03 样例、规则执行、预览分发及恢复 | 对照现有审核和分享接口复验离线恢复、旧链接与失败回退。不能据此认定生产云平台已上线。 |

`integration/resolve-main-r202` 在上述集成快照以外只有一笔合并提交 `81d211b`，需核对冲突解决结果。`integration/all-branches`、`integration/gameplay`、`integration/games-desktop`、`integration/offline-suite` 的已提交历史已包含在 `integration/converge` 中。未提交或合并中的文件不计入上述结果。

### 玩法清单的分支差异

各分支维护各自的勾选记录。合并查看各专项分支时，A–D 共 **27 项有验收记录**，E 组 **3 项仍暂缓**。单看[集成快照的玩法清单](https://github.com/1764305279/ThinkBeyond/blob/7ff23d8dfc83994be17e52ba80eb6636b11f432c/docs/4399-GAME-PLAN.md)只能看到其中 15 项勾选。

| 编号 | 证据与处理 |
| --- | --- |
| A01–A03、B01–B09、C01–C03 | 这 15 项已有验收提交进入 `integration/converge`。主线已有 B01–B08 同名玩法及通用场景能力。核对新增配方、入口与二创差异，避免重复计入。 |
| C05、C06、D01、D02、D06 | [feat/4399-integrate · `9055cdf`](https://github.com/1764305279/ThinkBeyond/blob/9055cdf7740084e60a5dfaa21b9312084344b6a6/docs/4399-GAME-PLAN.md)有这 5 项记录。它和上一行的集成快照各有独立改动。 |
| C04、D03–D05、D07–D09 | 另 7 项在 `feat/4399-c04`、`feat/4399-d03` 至 `feat/4399-d05`、`feat/4399-d07` 至 `feat/4399-d09`。D08 验收对象已改为「星径弹射」，旧清单写的是「风向靶场」。 |
| E01–E03 | `feat/4399-e01`、`feat/4399-e02`、`feat/4399-e03` 有风羽对决、星轨球台与林间守线原型及小规模测试。分支仍未勾选，待排期与设备验证。 |

[默认只开发手机端，发布时按需适配 PC](AI-ENGINE-PLAN.md#手机端开发与-pc-端发布)（待实施） 先补新旧发布快照和显式平台要求的测试。用森林寻宝验证未勾选时不生成键位，再用横版闯关验证勾选、试按、取消、双端发布和二创隔离。

## 仍需完成的验收

1. **先保住旧作与作者数据。** 在候选版本重放七字段草稿、旧桌面工程、混合版本历史和损坏存储。验证取消、过期结果和保存失败均不覆盖原稿。
2. **再验创作与跨设备二创。** 用独立环境打开 12 只与 8 只萤火虫、三把与两把钥匙。核对目标、来源、署名、仅游玩限制与下架后的新访问。2D 不加载 3D 资源，公开文件排除账号、对话、其他草稿。
3. **补齐产品验证。** 新手独立完成创建、试玩和修改。记录实体 Android、iPhone、Windows 的帧时、包体和中断恢复。真实供应商对账、社区关系、通用联机和在线协作仍需单独验收。局域网房间示例不能证明通用多人服务可用。

## 文档与复核方法

[历史引擎评估](archive/ENGINE-BASELINE.md)与[接入及定价调研](archive/MODEL-PRICING.md)保留原始样例和计算口径。早期 3D 选型已结束，仍适用的回归与性能标准统一放在[三维计划](3D-ENGINE-PLAN.md)。

### 只在其他分支找到的文档

以下 12 份文档在核对时尚未进入主线。部分对应功能已有代码，查进度时结合上表阅读。

| 范围 | 开发分支上的资料 | 仍需区分 |
| --- | --- | --- |
| 引擎与创作 | [引擎改进](https://github.com/1764305279/ThinkBeyond/blob/7ff23d8dfc83994be17e52ba80eb6636b11f432c/docs/ENGINE-IMPROVEMENT-PLAN.md)、[特效预设](https://github.com/1764305279/ThinkBeyond/blob/7ff23d8dfc83994be17e52ba80eb6636b11f432c/docs/EFFECT-PRESETS.md)、[AI 实时预览](https://github.com/1764305279/ThinkBeyond/blob/7ff23d8dfc83994be17e52ba80eb6636b11f432c/docs/AI-LIVE-PREVIEW-PLAN.md) | 已有计时和手动组合。逐步预览、取消与过期拒绝需要单独验证。 |
| AI 与制作流程 | [AI 用量](https://github.com/1764305279/ThinkBeyond/blob/7ff23d8dfc83994be17e52ba80eb6636b11f432c/docs/AI-USAGE-PLAN.md)、[制作流程](https://github.com/1764305279/ThinkBeyond/blob/7ff23d8dfc83994be17e52ba80eb6636b11f432c/docs/GAME-PRODUCTION.md)、[多角色协作](https://github.com/1764305279/ThinkBeyond/blob/7ff23d8dfc83994be17e52ba80eb6636b11f432c/docs/MULTI-AGENT-ORCHESTRATION-PLAN.md) | 预算与角色配置已有实现。完整的自动分工、返工和验收还缺端到端证据。 |
| 平台与客户端 | [客户端分工](https://github.com/1764305279/ThinkBeyond/blob/7ff23d8dfc83994be17e52ba80eb6636b11f432c/docs/CLIENTS.md)、[社区规划](https://github.com/1764305279/ThinkBeyond/blob/7ff23d8dfc83994be17e52ba80eb6636b11f432c/docs/PLATFORM-COMMUNITY-PLAN.md)、[云端分发设计](https://github.com/1764305279/ThinkBeyond/blob/e665dba7e44ae9e47561d7f06d6b73f4b3875c92/docs/CLOUD-PLATFORM-DESIGN.md) | 主线只覆盖部分平台需求。另有 `docs/mobile-first-publishing` 对既有计划的修订，按需启用 PC 控制仍须逐版本验收。 |
| 玩法与历史记录 | [玩法清单](https://github.com/1764305279/ThinkBeyond/blob/7ff23d8dfc83994be17e52ba80eb6636b11f432c/docs/4399-GAME-PLAN.md)、[港湾寻异](https://github.com/1764305279/ThinkBeyond/blob/424592193273e2965930b1c7be8eea9a3b928df7/docs/4399-C04.md)、[12 月 30 日复核](https://github.com/1764305279/ThinkBeyond/blob/cf873e300bd0468e778b8b30e03e8a1af376781e/docs/PLAN-REVIEW-2026-12-30.md) | 按专项提交查验收，旧复核只作历史参考。 |

### 如何复核

刷新时先按协作约定核对远端地址并获取最新引用，排除已删除的远端分支。用以下命令复查祖先关系，再看实际文件、测试与等效改动。分支数会随新增提交变化，不能直接换算为未完成功能数。

```sh
git branch -r --no-merged origin/main
git rev-list --left-right --count origin/main...origin/integration/converge
git branch -r --no-merged origin/integration/converge
git log --left-right --cherry-pick --oneline origin/main...origin/integration/converge
```
