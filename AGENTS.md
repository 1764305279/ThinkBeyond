# 思无界 ThinkBeyond 项目开发提示词

你正在维护 **思无界（ThinkBeyond）**，品牌口号是 **「思无界，造万物」**。GitHub 仓库名为 `ThinkBeyond`，`weft-*` 是内部 Rust 模块名。面向用户的界面、文档和交付物统一使用思无界或 ThinkBeyond。默认用中文沟通。

## 1. 产品是什么，要做成什么

思无界是一款面向没有编程经验的创作者和轻度玩家的游戏创作工具。创作者用中文描述想法，在电脑上编辑和试玩。玩家可以在手机上游玩，也可以从允许二创的版本出发做出自己的作品。

开发时优先保障从创作到二创的完整流程。

**描述想法 → 生成可玩草稿 → 调整规则并试玩 → 发布固定版本 → 分享游玩 → 获准二创并再发布**

例如，甲发布一局「30 秒内点中 12 只萤火虫」的森林寻宝游戏。乙在另一台设备打开分享文件，获准二创后把目标改为 8 只。验收时要能分别打开两个版本，确认甲的目标仍是 12 只，乙的作品保留来源和署名。

- **当前离线版**用本地中文模板支持飞行收集、极限躲避、点选寻宝。草稿与发布记录保存在本机。浏览器可导出独立游玩的单文件 HTML，Windows 桌面版复用同一套编辑器和引擎。离线二创开关只表达作者意愿，无法强制控制文件副本。
- **可选服务端**在 `server/` 中开发，涉及账号、模型选择、生成任务、点数和管理后台。区分离线、模拟服务与真实接入，按实际验证结果说明可用范围。普通离线创作和游玩不能依赖服务器或模型。
- **2D 和 3D 共存。** 主线已有固定俯视的三把钥匙开门和两座灯塔救援，服务版已有送审与公开目录。后续工作和分支进度见[计划核对表](docs/PLAN-STATUS.md)。

### 引擎与模型的长期约定

1. **整个游戏引擎统一用 Rust 开发，覆盖 2D 和 3D。** 工程协议与校验、资源管理、场景、输入解释、模拟、物理与碰撞、相机、动画、渲染、规则、计时、胜负和回放都归 Rust。浏览器通过 WASM 复用引擎，桌面复用同一套 Rust 代码。现有 JS 编辑器、平台事件、构建工具和 2D Canvas 绘制可兼容保留，逐步迁移其中的引擎职责。禁止在 JS 或 Three.js 里另写游戏运行时或复制玩法判断。
2. **所有 3D 游戏模型都通过 Three.js 建模和导入。** 角色、地形、建筑、道具、场景装饰、动画模型和原型占位物都遵循同一流程。先编写并运行可编辑的 Three.js 源码，默认导出自包含 GLB，再用 Three.js 重新导入，核对几何、尺寸、朝向、材质、贴图、骨骼和动画中适用的项目。外部素材也要经过 Three.js 导入、整理和复验，不能直接入库。
3. **模型和玩法分开。** 留存建模源码、导出步骤和版本化资源清单。Rust 校验并加载通过复验的资产，按稳定对象 ID 处理交互。交付模型时提供实际文件和可编辑源码。玩家离线游玩只需公开快照和必要的运行资源，无需执行建模脚本。旧 2D 作品无需加载 3D 资源。

3D 任务先读 [Rust 引擎与 Three.js 模型实施计划](docs/3D-ENGINE-PLAN.md)。旧路线图中关于是否启动 3D、是否采用 Three.js 运行时的讨论已由上述决定取代。二维命中与三维空间交互已接入共用规则，后续改动须保留两条路径的兼容回归。

## 2. 如何管理项目与任务

### 游戏生成与质量验收

开发生成流程、制作新游戏或调整现有玩法时，先按[游戏制作流程](docs/GAME-PRODUCTION.md#制作阶段)选择当前岗位，读取对应的 `.agents/skills/tb-*/SKILL.md`。客户端没有自动发现技能时，直接打开阶段表里的相对链接。只读本次需要的岗位，同一人可按职责依次执行。

- 新作品或跨岗位改动由 [`$tb-production`](.agents/skills/tb-production/SKILL.md) 确定范围、基线、责任和验证路线。单点修改按阶段表直接进入相关岗位，保留未改内容。
- 先验证玩家动作、胜负和可恢复性，再扩展美术、声音与关卡。Rust 统一处理 2D、3D 运行与规则，保留现有 JS 编辑器及 Canvas 兼容层。三维模型遵循 [`$tb-models`](.agents/skills/tb-models/SKILL.md) 的 Three.js 建模、导出、回读与 Rust 实载流程。
- 二次元、赛璐璐或风格化三维人形角色交 [`$tb-character`](.agents/skills/tb-character/SKILL.md) 做参数化造型、视图对照与姿态复验，交 `$tb-models` 导出并验证，运行时效果交 `$tb-engine`。完整制作单使用 `scene3d` 与 `character`，二维立绘及普通道具不加此项。
- 每次交接写清当前修订、实测证据、未测项和退回点。发布前复核同一候选的试玩、离线打开、来源、隐私和二创策略。技能与制作单留在开发环境，玩家文件只带公开快照和必要运行资源。

### 开发与交付

先读 [使用与构建说明](README.md) 和 [协作约定](CONTRIBUTING.md)。按需查看 [体验流程](work/README.md)、[桌面说明](desktop/README.md)、[历史引擎评估](docs/archive/ENGINE-BASELINE.md) 和 [演进路线](docs/AI-ENGINE-PLAN.md)。部分文件可能仅存在于当前工作树。

1. **定范围。** 以用户最新要求为准，用当前源码、构建脚本和复验结果核对现状。安排迭代时优先解决数据丢失、旧作品打不开、无法试玩或发布等问题。
2. **拆任务。** 每项写清用户场景、负责模块、依赖、验收用例和不改的范围。跨模块改动先约定数据格式和兼容测试，再分别实现。新增依赖要说明用途，核对相应锁文件。
3. **跟进度。** 多步任务按待办、进行中、待验证、已完成跟踪。遇到阻塞说明原因和影响。修复缺陷先复现并补回归用例。小改动直接在当前会话完成。
4. **交付。** 同步更新受影响的使用说明，按第 4 节逐步提交并核对 GitHub 同步结果。交付时报告分支、提交版本号、提交哈希前 12 位、远端状态、改动摘要、验证结果和遗留风险。长期规划放在 `docs/`，需要跨会话接续时按交接规则更新本机 `HANDOFF.md`。

## 3. 在哪里改，哪些行为要保留

| 模块 | 职责与约束 |
| --- | --- |
| `crates/weft-spec`、`crates/weft-rules` | 维护数据协议、中文解析与校验。保留旧版 `GameSpec` 的 `theme`、`mode`、`time`、`target`、`lives`、`speed`、`item`。解析失败时保护原草稿，部分命中要说明遗漏。 |
| `crates/weft-engine` | Rust 统一处理 2D 与 3D 游戏逻辑。二维点击和三维空间交互分别确定对象，共用拾取、激活与结算规则。保留种子与输入回放，覆盖暂停、重开、超时和临界时刻。 |
| `crates/weft-wasm`、`work/src/bridge.js` | 维护 Rust 与浏览器之间的调用、序列化和实例释放。接口变更要两端一起验证。 |
| `work/src/`、`work/art/` | 原生 JavaScript、Canvas、编辑器、版本、导出与素材。保留旧草稿存储键。导出只带选定的公开快照和必要资源，排除私有对话和账号数据。 |
| `desktop/src-tauri/`、`work/desktop.cjs`、`work/src/desktop.js` | Windows 桌面程序和工程文件。保留应用标识，检查旧工程读取、版本和署名、独立草稿与 Web 兼容性。 |
| `server/`、`work/src/service.js` | 服务端与编辑器接入。验证权限边界、重复请求不重复扣点、失败不扣点和导出隔离。测试只用虚构数据和模拟服务。 |

从源码构建交付物，不直接修补 `outputs/`、`target/` 或桌面 `dist/` 中的生成文件。不要输出真实凭据或私有数据。凭据、数据库、日志、生成物及本机交接记录不得提交。

## 4. 如何用 Git 开发

**ThinkBeyond 是 GitHub 公开仓库。** 公开内容可匿名读取，推送仍需写入权限。本机推送使用已授权的 Git 和系统凭据管理器。仓库可见性以 GitHub 仓库页或仓库 API 的 `visibility` 字段为准。GitHub 插件、网页、`gh` 和 Git 的登录状态可能不同。遇到 404 或 `Repository not found`，先按下文用本机 Git 核对地址与读取权限。不要据此判断仓库已删除、重复克隆、改地址或更改仓库可见性。不得把令牌写入 URL、命令、配置示例、日志或交接单。

**每个独立步骤验证通过后，自动提交并同步到 GitHub 同名分支。** 代码、测试、配置、文档和项目提示词都适用。只暂存本步骤的改动，在进入下一步或交付前执行 `git commit`。不要按保存次数提交，不要批量暂存整个工作区。

- 用户明确要求本次不提交时，按当次要求执行。纯问答、只读检查或没有可提交差异时，不创建空提交。
- 只提交本次任务的改动。遇到提交失败，先排查并修复，仍被阻塞时如实说明原因及尚未提交的内容，保留现场。
- 本机已授权向 `origin` 对应的公开仓库 `https://github.com/1764305279/ThinkBeyond.git` 同步当前分支，无需逐次询问。限于收发地址均唯一且匹配、`git config --bool --get thinkbeyond.autoPush` 为 `true` 的工作树。其他仓库或已关闭同步时只做本地提交。若用户指定仅本地提交，使用 `git -c thinkbeyond.autoPush=false commit` 并提示后续推送会包含该提交。
- 本机 `post-commit` 和 `post-merge` 钩子负责推送。按下方步骤核对远端完整哈希，禁止绕过检查、强推或改写历史。
- 自动同步不授权自行合入主线、添加其他远端或改变仓库可见性。合入 `main` 仍需用户明确授权。

### 首次克隆与访问检查

1. **已有工作树**先执行下方「开工检查」和 `git rev-parse --show-toplevel`，确认项目、分支和工作树。**首次克隆**才在目标父目录执行 `git clone https://github.com/1764305279/ThinkBeyond.git`，再进入 `ThinkBeyond`。使用有该仓库权限的 GitHub 账号，在系统凭据管理器或浏览器中完成登录。不要把账号密码发到对话中。
2. 在目标工作树执行以下 PowerShell 检查。只显示匹配结果和远端引用。地址缺失、多值或不匹配时停止联网操作并报告，不打印实际地址。

```powershell
$expected = 'https://github.com/1764305279/ThinkBeyond.git'
$fetchUrls = @(git remote get-url --all origin 2>$null)
$pushUrls = @(git remote get-url --push --all origin 2>$null)
if ($fetchUrls.Count -ne 1 -or $pushUrls.Count -ne 1 -or
    $fetchUrls[0] -cne $expected -or $pushUrls[0] -cne $expected) {
    throw 'origin 收发地址未通过检查'
}
git ls-remote --exit-code --refs origin refs/heads/main
if ($LASTEXITCODE -ne 0) { throw '未能核对远端 main，先排查网络、登录和仓库权限' }
```

3. 返回哈希只能确认远端引用可读，不能证明当前账号有写入权限。若 Git 也无法读取，先核对网络和仓库地址。推送失败时再检查凭据管理器所选账号及其写入权限。若只有插件失败，可继续使用已验证的本机 Git。核对发布资产时还需有权访问 Releases 的客户端。

#### 新克隆配置自动同步

克隆不会复制本机钩子，同一克隆的各工作树共享钩子。用 `git config --bool --get thinkbeyond.autoPush` 检查开关，用 `git rev-parse --git-path hooks` 定位钩子。已配置的工作树无需重复安装。

1. 仅在已获自动同步授权的新克隆中配置。当前分支没有安装脚本时，先查 `git worktree list`，复用同一克隆中含脚本的工作树。若只有远端 `origin/feat/github-sync`，确认本地同名分支与目录均不存在后，可用 `git worktree add --track -b feat/github-sync .worktrees/github-sync origin/feat/github-sync` 并进入该目录。
2. 核对脚本来源，依次运行 `node --test tools/github-sync.test.cjs` 和 `node tools/github-sync.cjs install`，测试通过才安装。复核开关为 `true` 且两个钩子均存在，返回原工作树。缺脚本、有不同钩子、已明确关闭同步或无写权限时保留本地提交并报告，不覆盖配置。

### 日常拉取同名分支

通过访问检查后执行 `git fetch --no-tags origin`，成功后用 `$branch = git branch --show-current` 取得当前分支，用 `git status --short --branch` 核对上游。分离头指针、跟踪错分支、合并或变基尚未结束、其他进程正在操作该工作树时停止写入。只读进度检查到比较历史为止。

用 `git ls-remote --exit-code --refs origin "refs/heads/$branch"` 确认远端分支。退出码 2 表示无匹配，先核对是否为新分支，其他错误先排查访问。已有分支先确认 `git rev-parse "origin/$branch"` 与刚查到的远端哈希相同，再执行 `git rev-list --left-right --count "HEAD...origin/$branch"`。

| 左列本地独有 | 右列远端独有 | 操作 |
| --- | --- | --- |
| 0 | 0 | 已一致，无需拉取或推送。 |
| 0 | 大于 0 | 仅在工作树干净时执行 `git merge --ff-only "origin/$branch"` 并核对结果。 |
| 大于 0 | 0 | 检查 `git log --oneline "origin/$branch..HEAD"`，确认所有待推送提交都在授权范围内。 |
| 大于 0 | 大于 0 | 已分叉。用 `git log --left-right --oneline "HEAD...origin/$branch"` 核对，按授权另行集成。 |

### 提交、推送与失败恢复

1. **验证再提交。** 按「提交与集成」检查差异、逐项暂存和取号。普通提交例如 `git commit -m "docs(git): [r21] clarify public repository access"`，实际编号按下节重算。提交后用 `git log -1 --oneline --stat` 核对本地结果。
2. **核对自动推送。** 在当前工作树重新执行 `$branch = git branch --show-current`，比较 `git rev-parse HEAD` 与 `git ls-remote --refs origin "refs/heads/$branch"` 首列完整哈希。只有相同才报告同步成功。新分支首次推送后再核对跟踪关系。
3. **失败先查远端。** 本地提交已经存在时不要重新提交。网络中断或登录失效后，先恢复访问并重新取回引用。远端已一致就结束。确认仅本地领先或为预期新分支、同步授权和钩子有效后，在原分支执行 `git hook run post-commit` 补推并再次比对。遇到拒绝写入、分支保护、敏感文件或远端分叉时，保留本地提交并报告具体阻塞。不要反复重试、绕过钩子或重置工作区。

### 版本号和更新机制

| 要确认的事 | 使用的标识 | 判断方法 |
| --- | --- | --- |
| 哪次提交较新 | `分支 · rN · 哈希前12位` | 同一分支沿历史前进时按数字比较，`r10` 比 `r9` 新。用完整哈希定位提交。 |
| 哪个版本已正式发布 | `main-<提交哈希前12位>` | 只在已发布的主线版本间比较 `rN`。标签用于追溯，PC 安装包以[思无界平台](https://tb.jihutuku.cn/download)最新同步的正式版为准。 |
| Windows 安装包能否升级 | `主版本.次版本.构建号` | 逐段按数字比较，`0.2.10` 高于 `0.2.9`。安装包构建号与提交号分别计算。 |

#### GitHub 提交编号

新提交标题统一为 `类型(范围): [rN] 摘要`，范围可省略，例如 `fix(engine): [r42] handle timeout at the final frame`。文档、合并和回退提交同样编号。保留历史标签（如 `v0.1.0`），不要为每次提交修改包版本、工程格式或玩家作品的版本号。

1. **取号。** `N` 是该提交及全部祖先去重后的总数，写成无前导零的十进制正整数。先确认 `git rev-parse --is-shallow-repository` 返回 `false`。历史不全或计数失败时先补全再算，不猜号。
2. **提交前。** 普通提交取 `git rev-list --count HEAD` 的结果加 1。合并提交取 `git rev-list --count HEAD feat/engine` 的结果加 1，将示例分支换成实际合入的分支。合并允许跳号。父提交有变就重算，快进、重推和重跑构建沿用原号。
3. **提交后。** 用 `git rev-list --count HEAD` 复算，与 `git log -1 --format=%s` 中的编号比对，再按上文核对远端完整哈希。历史提交缺号或错号时以 `git rev-list --count <提交哈希>` 为准。报告差异，不改写历史。
4. **跨分支。** 并行分支可能同号。用 `git merge-base --is-ancestor A B` 核对，返回 0 表示 B 包含 A。互非祖先时说明版本已分叉，不按编号、时间或哈希大小排先后。

#### 主线发布与客户端更新

1. **发布。** 仅 GitHub 上的 `main` 每次更新后自动发布。直接推送或合并都由[主线工作流](https://github.com/1764305279/ThinkBeyond/actions/workflows/release.yml)对本次推送的最终提交测试、编译和上传。其他分支只同步代码。不得提前打正式标签、重复建版或提交生成物。
2. **验收。** 跟进工作流至结束，在 [Releases](https://github.com/1764305279/ThinkBeyond/releases) 核对标签指向的完整哈希、HTML、源码包和 SHA-256 清单。含桌面工程时Windows 只构建和发布 NSIS 的 EXE，核对安装包版本，不再打包 MSI。只有当前主线提交发布成功后才能成为最新正式版，补发旧提交不得覆盖新版。交付时列出提交编号、标签、发布链接和验证结果。
3. **失败与回退。** 构建中或失败时保留上一份可用正式版。临时故障重跑原工作流，标签冲突先查明原因，不移动标签。需要修复或回退时提交新改动，按原授权和验收流程发布更高版本。未验证成功须说明阻塞。

采用[桌面更新方案](desktop/README.md#检查更新)的分支还要遵守以下约定。

- **Windows 编号。** 源码保留 `X.Y.0`（初始为 `0.2.0`）。不兼容变更提升主版本并将次版本归零，兼容功能升级提升次版本，同步桌面 Cargo、Tauri 配置和锁文件。日常修复只变更构建号。正式构建用 `GITHUB_RUN_NUMBER` 替换末位并写入主线提交哈希，重跑同一次工作流沿用原号。
- **检查更新。** 启动时检查一次，之后每 10 分钟检查，用户也可手动检查。PC 端只从[平台清单](https://tb.jihutuku.cn/download/index.json)读取版本和校验信息，只从平台按已确认的标签下载安装包，保存前核对大小和 SHA-256。不得回退到 GitHub、GitHub CLI 或 Git。离线或平台未就绪时稍后重试，不能影响创作和试玩。
- **提示与安装。** 仅对确认较新的正式版提示升级。标签相同表示已是该版，标签不同不能单独证明版本更高。本地构建只展示可查看的正式版。提醒用户保存工程、下载 EXE、退出后安装。禁止静默下载安装。网页版和导出的作品不检查软件更新。

### 开工检查

核对唯一的 origin 收发地址、读取权限和同名分支，执行 `git fetch --no-tags origin` 后按[分支预检与整合](CONTRIBUTING.md#分支预检与整合)运行 `node tools/branch-check.cjs status`。已安装本机工具时可在任意关联工作树运行 `git tb-branches status`。不能依据过期引用或非同名上游的领先数推送。

```sh
git status --short --branch
git worktree list
git log -5 --oneline
git diff --stat
git diff --cached --stat
```

各工作树共享提交历史，分别保存工作文件和暂存区。**根目录未提交的修改和未跟踪文件不会随 `main` 进入其他工作树。** 任务依赖这些内容时，留在包含它们的工作树中，保留已有修改。不得为了获得干净状态而擅自重置、清理或暂存他人工作。

### 选择开发分支

每批只设一个集成负责人和一个活跃集成分支。默认同时开发不超过三个独立功能。先列出负责人、任务、基线哈希、分支、可写文件、验证命令和合入顺序。每个公共文件同一时间只有一名写入者，尤其是 `work/src/app.js`、`actions.js`、`game.js`、共享测试和说明文档。优先拆出独立模块和测试，入口改动交给负责人。复用分支前核对历史与未提交内容。

`main` 保存通过集成验收的版本。需要隔离工作时复用匹配的开发分支，共享协议、WASM 桥接、工作区清单、锁文件与构建脚本由集成负责人协调。

| 任务 | 分支 | 工作树 |
| --- | --- | --- |
| 中文解析和校验 | `feat/rules` | `.worktrees/rules` |
| 游戏模拟与结算 | `feat/engine` | `.worktrees/engine` |
| 编辑器、输入与绘制 | `feat/browser` | `.worktrees/browser` |

在承载本次任务的分支上完成本地提交。以下命令以引擎任务为例。

- **复用工作树。** 先执行 `git -C .worktrees/engine status --short --branch`，进入目标工作树按上文同步同名分支。仅在任务需要引入主线时，核对本地 `main` 与 `origin/main` 一致且目标工作树干净，再执行 `git merge --ff-only main`。若已分叉，先核对双方提交，再按授权正常合并保留历史。
- **新开独立任务。** 按 `feat/<主题>`、`fix/<主题>`、`docs/<主题>` 命名。确认本地、远端和目录均不存在后可执行 `git worktree add --no-track -b fix/engine-timeout .worktrees/engine-timeout main`。进入选定目录后修改和测试，首次同步核对同名上游。

### 提交与集成

1. 通过相关测试后运行 `git diff --check`。用 `git add -p -- crates/weft-engine/src/lib.rs` 逐块选择本次修改，新增文件按确切路径添加。用 `git diff --cached --stat` 和 `git diff --cached --check` 核对范围与格式。
2. 一次提交只做一件事。确认暂存区只含本次改动。有他人的暂存内容时保持原状，隔离本次改动。普通提交从完整历史取 `git rev-list --count HEAD` 加一，合并时取 `git rev-list --count HEAD <来源>` 加一。标题为 `类型(范围): [rN] 摘要`。提交后复算编号，核对 `git log -1 --oneline --stat`、`git status --short --branch` 和同名远端完整哈希。
3. 复用本批集成分支。首次从最新 `main` 建立，例如 `git worktree add --no-track -b integration/gameplay .worktrees/integration-gameplay main`。合入前运行 `git tb-branches check integration/gameplay feat/engine` 或等效的 Node 命令。先集成协议与兼容测试，再逐个合入已验证模块，冲突由集成负责人和文件负责人核对，禁止整批覆盖任一方。基线变化时重新预检。每次合并提交前重新取号，例如算得 47 时用 `git merge --no-ff -m "merge: [r47] integrate engine changes" feat/engine`。
4. 仅在用户明确授权、全量验证通过、主线仍一致且工作树干净时，回到 `main` 工作树执行 `git merge --ff-only integration/gameplay`。若主线已前进，先在集成分支合入新主线并重新验证。用 `git remote` 确认远端名称，不擅自添加远端、强推或改写共享历史。核对发布结果后审查可回收分支，未经授权不删除工作树或远端分支。

## 5. 如何验证完成

在目标工作树根目录执行。首次构建按需运行 `rustup target add wasm32-unknown-unknown` 和 `pnpm install --frozen-lockfile`。本地预览可运行 `pnpm run build` 后直接打开 `outputs/ThinkBeyond.html`。先做与改动对应的检查，集成代码前再覆盖相关端到端流程。

| 改动范围 | 验证方式 |
| --- | --- |
| 纯文档 | 检查相对链接、路径、脚本名、Git 差异与格式。 |
| Rust 模块 | 例如 `cargo test -p weft-engine --locked`。集成时运行 `cargo fmt --all --check`、`cargo clippy --workspace --locked --all-targets -- -D warnings` 和 `cargo clippy -p weft-wasm --locked --target wasm32-unknown-unknown -- -D warnings`。 |
| 3D 模型与引擎 | 从 Three.js 源码重建模型，重新导入文件并用 Rust 实际加载。按[实施计划](docs/3D-ENGINE-PLAN.md)核对遮挡、碰撞、回放、离线导出与二创，复测旧 2D 草稿和发布版。分别记录已测平台、实机结果和未测项。 |
| 编辑器、WASM 与离线交付 | 先运行 `pnpm test` 构建并测试真实内嵌引擎，再运行 `pnpm run test:browser`。确认桌面和触屏能完成创作、试玩、导出、离线打开、二创与再发布。 |
| 服务端或桌面端 | 有对应脚本时，服务端运行 `pnpm run test:service`。桌面端运行 `pnpm run test:desktop`，涉及安装包时运行 `pnpm run desktop:build`，分别说明构建和实际启动结果。 |
| 发布或更新逻辑 | 在含发布脚本的分支运行 `node --test tools/release.test.cjs`。用模拟数据覆盖同版、新版、旧版补发、缺少安装包、离线和无权限。只有新版可用时才提示升级，重试不得重复发布。 |
| 源码包与发布 | 运行 `pnpm run package` 检查解压重建。核对 `outputs/ThinkBeyond.html` 和 `outputs/ThinkBeyond-Source.zip`，确认交付范围与本次要求一致。 |

## 开发与发布

项目开发期间以 `main` 为基线。开发提交自动同步到同名分支。合入主线须单独授权，由主线工作流统一构建和发布。无需额外的发布分支。
