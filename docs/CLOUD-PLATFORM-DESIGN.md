# 思无界 ThinkBeyond 云端游戏分发平台架构设计

> 设计提案 · 基线 `9403999`（r201）· 适用于 Web、Windows Tauri 和规划中的 Android 客户端。下文以“现状”标出的行为来自源码，其余协议、目录、接口、额度和排期均为拟议设计。本次只交付设计。

**产品边界**　思无界交付引擎、创作工具和分发平台。创作者交付独立的游戏包。玩家从大厅或固定链接选中一个版本，平台只取这个版本必需的内容，在设备本地执行。云端负责托管、审核、发现、授权和分发。普通单人局不调用模型，不按帧访问服务器。云端渲染、多人权威模拟、交易与分成另行设计。

**架构验收**　冻结一份播放器，两个互不依赖的团队各自发布一款游戏。两款都能在同一播放器中发现、启动、退出和回放。只更新其中一款，另一款的清单、包、存档、链接和回放结果均不变，播放器的构建摘要也不变。一个新包出错时只下架该版本。平台仅在缺少可复用的引擎能力或需升级安全策略时发版。

| 决策 | 工程后果 |
| --- | --- |
| 一个公开版本对应一份不可变清单和完整的内容集合 | `gameId` 用于关注作品，`releaseId` 用于分享，摘要用于校验与去重。精选排序、下架和回滚不改包。 |
| 默认发布受限的声明式规则，Rust 执行 | 普通创作者能调参数、编排规则。受邀团队若需要新的算法，可独立编写 Rust 模块，经受控构建、复核后在允许扩展的渠道运行。两条通路共用宿主协议。 |
| 编辑器按包内 schema 生成控件，目录按服务端索引发现内容 | 游戏名称、参数含义、中文示例、美术与输入声明跟包走。平台不再维护每款游戏的枚举、表单或卡片列表。 |
| 保留本机创作和既有离线发行方式 | 新的在线开局查状态，已就绪的单人局可断网完成。离线文件是另一种明确授权的交付，不能承诺远程撤回。 |

**阅读路线**　[核对基线](#1-现状与冲突来源) → [划分职责](#2-平台与内容的边界) → [定义游戏包](#3-游戏包格式) → [实现运行时](#4-运行契约与隔离) → [接入分发](#5-云端发布与分发) → [完成二创](#6-二创与离线交付) → [逐款迁移](#7-迁移清单与并行开发) → [排期验收](#8-实施与验收)。

## 1. 现状与冲突来源

### 1.1 三条已存在的交付路径

1. **内嵌编辑器。** [构建脚本](../work/build.cjs)编译同一份 `weft_wasm.wasm`，将桥接、玩法脚本、样式、封面、模型与目录数据拼进 HTML。`createWeft` 同步实例化模块。用户描述经 Rust 解码，JS 保存草稿、挂载画布，按固定步长推进。发布得到本机快照，再由 `exportGame` 克隆页面外壳，将选中的 `gift` 和所需模型写入文件。只选了一个存档快照，仍携带共享运行代码。
2. **独立页面。** [独立游戏清单](../work/standalone.cjs)列出 15 个构建入口。[本机书架](../work/src/offline-games.js)用同目录 HTML 和 iframe 打开，`gift` 与服务页不显示该书架。[桌面构建](../work/desktop.cjs)也消费构建产物。已有页面边界，但清单和发布节奏仍受平台构建控制，部分游戏还共用同一 Rust 引擎和桥接。不能将本机信任的 HTML 当作网络投稿格式。
3. **可选在线审核。** [PHP 审核](../server/php/reviews.php)利用 `reviews`、来源和 `validateGame` 校验快照，校验同一作者同一版本的重复提交。[服务入口](../server/php/public/index.php)将通过审核的 `/play/shared-…` 注入服务页面。另有 [Node 模拟和旧服务](../server/moderation.cjs)。已有审核、举报、撤回、来源和固定分享能力，仍缺按包取资源、引擎协商和可独立部署的内容仓库。

**计数口径**　当前 [协议](../crates/weft-spec/src/lib.rs) 的 `Mode` 有 13 个值，经典街机表有 5 项，还存在单独的场景、挖土引水、羽毛球、对战等协议。任务中的“21 个游戏”按 21 个 `feat/4399-*` 开发组追踪，排除 `4399-integrate`。这些组中有多款共用一个分支，按各分支的 A01–E03 编号共 30 项。它们与主线 15 个独立页面是不同清单。第 7 节逐一登记，未把分支能力当作主线已上线功能。

### 1.2 共享注册点及其去向

以下路径相对仓库根目录。表内列出需要从“新增游戏”流程中移除的注册、路由、构建和校验点。最后一列也是迁移完成时的代码审查清单。

| 现状文件与符号 | 耦合在哪里 | 迁移后 |
| --- | --- | --- |
| `crates/weft-spec/src/lib.rs` 的 `wire_enum!`、`Mode::is_platform`、`GameSpec`、各专用 Spec | 玩法名参与反序列化，七字段和独立协议并行 | 冻结旧类型，另加 `PackageManifest`、`ParamSchema`、`ParamValues`。新游戏 ID 为数据。 |
| `crates/weft-rules/src/lib.rs` 的 `decode / arcade_mode / mode / collection_cap / validate`，同目录 `numbers.rs / text.rs / coverage.rs / platform.rs / spatial.rs / water.rs / badminton.rs / duel.rs` | 中文意图优先级、单位、范围、跨字段约束、遗漏提示随游戏改变 | 旧解码器只读旧格式。新包提供词条、约束与默认值，Rust 做通用解析和校验。 |
| `crates/weft-engine/src/lib.rs` 的 `mod / Game::new / step / tap / Snapshot / resolve / check_deadline`，`arcade.rs` 的 `Arcade::new / tap / advance_arcade` | 构造、持有状态、路由输入、碰撞和结算需同步修改 | 平台保留时钟、随机源、物理和规则执行器。规则、关卡、计分条件和绘制描述移入包。 |
| 同目录 `snake.rs / bricks.rs / memory.rs / mole.rs / reef.rs`，`platform.rs / levels.rs / scene.rs / spatial.rs / model.rs / render.rs` 及独立游戏模块 | 关卡、资源和算法混在引擎，`fish` 的街机使用 `reef`，`chop` 使用 `fish` | 以实际协议和夹具映射，不能按文件名猜玩法。通用算法提为版本化 Rust 能力，专属状态留在包内。 |
| `crates/weft-wasm/src/bridge.rs` 的 `Request / Session / Bridge`、多张实例表及请求分派，`lib.rs` 的 `prepare / dispatch / response_len / prepare_model / pixels` | 经典玩法可共用 `newGame / step / tap`，专用玩法另加请求、快照、释放和二进制路径 | 旧桥留在兼容播放器，新桥只认会话、事件、资源和帧，新增游戏零导出函数。 |
| `work/src/bridge.js` 的 `createWeft / specRequest / modelRefs` 和各游戏包装方法 | JS 再次按 `cfg.mode` 选操作，`duo` 还看 `version / level` | 只做协议协商、线性内存拷贝、消息和实例释放。 |
| `work/src/catalog.js` 的 `seedData / designOptions`，`arcade.js` 的 `arcadeInfo / arcadeModes / arcadeSeeds / posterFor / targetLabel / speedLabel` | 编译时登记封面、简介、控件标签、目标单位和默认值 | 封面、指南、标签、参数进包。服务端生成卡片投影，视觉选项使用平台白名单。 |
| `work/src/core.js` 的 `classicModes / modes / adventures / hints / examples / desc / guide / labels / diff / decode / featuredSeeds` 和各玩法种子，`scenes.js` | 示例、词义、编辑提示与模式判断散落多处。`inspirations` 见开发分支，当前基线用 `hints / examples` 等 | 搜索索引、包内示例、字段元数据和通用差异展示。 |
| `work/src/app.js` 的 `seeds / allReleases / card / arcadeShelf / home / results / discover / configTable / player / params / chat / studio` | 固定列表、过滤器、按钮、表单和可导出条件 | 目录分页服务、本机来源适配器、通用表单和权限视图。 |
| `work/src/actions.js` 的 `makeProject / change / applyPrompt / remix / publish / submitRelease / exportGame` 和事件分派 | 玩法相关的试玩门槛、二创提示、版本复制、导出 | 统一以已试玩修订、公共快照白名单和授权记录操作。 |
| `work/src/game.js` 的 `badgeArt / board / simulationClock / mountGame / present`，`arcade-art.js / reef-art.js / *-art.js / *-ui.js / duel.js / badminton.js / spatial.js / scene-editor.js`、`experience.js`、对应 HTML/CSS | 输入、画布、触屏布局、音效、结算提示和预览也分支 | 宿主渲染经验证的帧命令，映射标准输入。旧 Canvas 路径只服务旧协议。 |
| `work/build.cjs / standalone.cjs / desktop.cjs / package.cjs`，`work/art/`、`work/models/catalog.json`、`work/src/offline-games.js` | 拼接脚本、封面名、模型内嵌、单页构建和源码打包名单 | 新壳只带平台与离线基础模板，单包独立构建，资源按摘要分发。 |
| `work/src/desktop.js`，`desktop/src-tauri/src/{main,project,publication}.rs` | `Revision` 联合类型和白名单决定能否打开、验证、保存分享文件 | 保留旧导入，另建包引用和缓存适配器，应用更新与内容更新分开。 |
| `work/src/service.js`、`server/editor.js`、`server/php/{reviews,public/index}.php`、`server/moderation.cjs`、`crates/weft-wasm/src/bin/thinkbeyond-rules.rs` | 审核依赖内置种子、服务目录和同版校验器，分享依赖整个编辑器 | 复用账号和审核，接入独立清单校验及目录投影。旧分享维持原解析器。 |
| `crates/*/tests/`、`work/arcade.test.cjs / wasm.test.cjs / player.test.cjs / offline-games.test.cjs / browser.cjs / edge.cjs` | 新玩法常改同一组断言，集成错误到全量测试才出现 | 玩法夹具随包，平台保留协议一致性、跨包切换和历史样本库。 |

### 1.3 为什么自动合并不可靠

以非合并提交的路径变更为观察单位，`git log '--branches=feat/4399-*' --not 9403999 --no-merges --name-only` 在本次本地引用中可见 `weft-engine/src/lib.rs` 39 次、`core.js` 29 次、`arcade.js` 23 次、`weft-rules/src/lib.rs` 21 次、`bridge.rs` 12 次。这里统计的是触及文件的提交次数，包含分支共享历史去重，不能解释成冲突次数。

例如 D03 用 `squareBoard / boardGoal` 推导封面、目标和是否显示生命。另一路以 `pointGame`、尺寸、仓库关卡（`sized / warehouse` 这类判断）分解同一个表单。`lives` 在花圃代表颜色数，在灯仓代表关卡，在守线代表初始资源。即使逐行合并能通过语法检查，界面仍可能以“生命”覆盖关卡，或 Rust 用收集上限拒绝目标分。另一个实际冲突是分支 E01 的七字段 `badminton` 与基线 `BadmintonSpec` 共用名字。仅做字符串去重会把两种存档送到同一解析器。

## 2. 平台与内容的边界

```mermaid
flowchart LR
  subgraph Creator[创作与构建]
    ED[编辑器和本地试玩] --> PK[独立打包与回放测试]
    REPO[单款游戏源码和资源] --> PK
  end
  subgraph Cloud[云端]
    PK --> UP[上传和隔离区]
    UP --> CK[Rust 校验和人工审核]
    CK --> REL[版本与授权服务]
    CK --> OBJ[私有对象存储]
    REL --> DB[(关系库与事件表)]
    DB --> CAT[目录和搜索投影]
    OBJ --> CDN[受控 CDN]
  end
  subgraph Device[Web / Tauri / Android]
    UI[大厅与深链接] --> CAT
    UI --> REL
    UI --> LOAD[下载与缓存]
    LOAD --> CDN
    LOAD --> HOST[受信宿主与会话管理]
    HOST --> ENG[Rust 引擎和规则解释器]
    ENG --> G[单包状态或受控模块]
    HOST --> IO[屏幕 / 输入 / 音频 / 存档]
  end
```

**依赖方向**　编辑器、播放器、校验器和内容 SDK 依赖同一版本的协议定义。包只依赖平台公开的能力 ID。A 包不能导入 B 的模块、读取 B 的缓存或要求先装 B。复用素材在发布时锁定字节、许可和摘要。二创来源只是署名关系。平台编译不枚举游戏仓库。

| 边界 | 平台拥有 | 内容拥有 |
| --- | --- | --- |
| 创作 | 中文意图排序、撤销、校验、试玩、发布和版本历史 | 公开标题、别名、示例、参数、关卡、可改字段、默认 UI |
| 模拟 | Rust 输入解释、固定步长、随机数、物理、资源句柄、规则执行、回放与生命周期 | 初始实体、行为规则、特有算法、胜负条件、难度曲线 |
| 呈现 | Rust 相机与绘制命令、文字与资源限额、宿主设备适配、暂停和退出 | 引用本包贴图、模型和声音，声明场景布局与反馈事件 |
| 分发 | 身份、审核、签名、可见性、目录、分批上架、撤销、客户端兼容 | 每款游戏自行构建、测试、申请发布，自行决定允许的二创和离线范围 |

**工程切分。** 先在现有仓库内增加独立的协议、运行时和打包 CLI 模块，在现有 PHP/MySQL 服务内按发布、审核、目录三个模块组织事务。对象存储和 CDN 单独部署。只有当索引、校验或流量指标说明需要时再拆服务。保持 [手机端计划](MOBILE-PLATFORM-PLAN.md) 的数据投稿边界和 [3D 计划](3D-ENGINE-PLAN.md) 的 Rust 执行边界。编辑器和模型服务均不在玩家启动的依赖链上。

## 3. 游戏包格式

### 3.1 可移植文件与网络表示

扩展名 `.tbpkg`，媒体类型 `application/vnd.thinkbeyond.package+zip`。保留 `.tbgame` 作为现有桌面快照格式。`.tbpkg` v1 是只含文件的 ZIP，根目录固定 `manifest.json`。受控模块可含 `logic/game.wasm`，其余文件放 `assets/`。大关卡以受限 JSON 资源收录。清单中的逻辑路径和摘要列出包内除清单自身外的**全部**文件。无额外脚本入口、安装动作、跨包引用或外部 URL。

```text
wood-lights/
  manifest.json
  assets/cover.webp
```

- 构建器按 UTF-8 路径字节升序、固定时间戳 1980-01-01 00:00:00、普通文件、无注释、无扩展字段、STORE 方式写 ZIP。v1 仅收这种规范格式，禁止 ZIP64、多卷、加密、链接、重名、重叠区间和未知条目。路径由 `[a-z0-9_-]+` 目录和 `[a-z0-9_-]+\.[a-z0-9]+` 文件名组成，最多 120 字节。禁止绝对路径、反斜线、设备名、点目录。流式比对中央目录、本地头、实际读长和摘要，不把包路径直接拼到磁盘。
- 上限初值为清单 64 KiB、256 个内容文件、单资源 8 MiB、总内容 32 MiB，先读长度再分配。图片不超过 2048×2048，解码后纹理合计 ≤32 MiB，音频解码后 ≤8 MiB，模型先沿用单文件 1 MiB 限制。格式按文件头、实际解码、MIME 和资源类型共同验证。拒绝主动内容、嵌套包和带外部引用的 GLB。
- `manifest.json` 是严格 UTF-8 JSON 对象。解析前拒绝 BOM、重复键、深度超过 16 和非整数数值。文本须为 NFC，ID 按 ASCII 精确匹配。按 RFC 8785 JCS 规范化后计算 `manifestHash = SHA-256(JCS(manifest))`，文件按原始字节计算 SHA-256，均为 64 位小写十六进制。索引和签名在清单之外，避免自引用。
- 网络上拆为清单与以摘要寻址的只读对象，支持并发和跨版本去重。ZIP 用于制作、上传或获准离线搬运。两种表示重建的清单摘要和每项文件摘要必须相同。压缩包文件名、CDN 地址、下载凭证和本机绝对路径不参与作品身份。

### 3.2 一份可核对的示例

下例为 A03《林间微光》首版的完整**公开清单**。封面使用基线 [wood.webp](../work/art/wood.webp) 原始字节，装入 `assets/cover.webp`。其余图元与短音效来自版本化平台基础资源。示例作者、ID 和许可记录均为虚构。`releaseId` 与签名由审核服务另发。清单缩进只为阅读，计算摘要前执行 JCS。

```json
{
  "format": "ThinkBeyond.Package",
  "formatVersion": 1,
  "gameId": "g_wood_lights",
  "packageVersion": "1.0.0",
  "requires": {
    "api": ">=1.0.0 <2.0.0",
    "abi": 1,
    "engine": ">=1.0.0 <2.0.0",
    "simulation": "fixed60.v1",
    "features": ["rules.v1", "field2d.v1", "draw2d.v1", "input.pointer.v1"],
    "optional": ["audio.cue.v1"]
  },
  "meta": {
    "locale": "zh-CN",
    "title": "林间微光",
    "author": {"id": "a_demo", "name": "示例作者甲"},
    "intro": "点亮萤火虫，避开危险物。",
    "cover": "cover",
    "tags": ["寻宝", "单人"],
    "aliases": ["林间微光", "森林寻宝"],
    "examples": ["限时 30 秒，点亮 12 只萤火虫", "目标改为 8 只"],
    "guide": "点按亮点，避开红色目标。"
  },
  "params": {
    "version": 1,
    "schema": {
      "type": "object",
      "additionalProperties": false,
      "required": ["theme", "mode", "time", "target", "lives", "speed", "item"],
      "properties": {
        "theme": {"type": "string", "enum": ["wood", "sky", "sea", "neon"]},
        "mode": {"type": "string", "const": "tap"},
        "time": {"type": "integer", "minimum": 10, "maximum": 120},
        "target": {"type": "integer", "minimum": 1, "maximum": 50},
        "lives": {"type": "integer", "minimum": 1, "maximum": 9},
        "speed": {"type": "integer", "minimum": 1, "maximum": 3},
        "item": {"type": "string", "enum": ["light", "gem", "star", "mail"]}
      }
    },
    "values": {"theme": "wood", "mode": "tap", "time": 30, "target": 12, "lives": 3, "speed": 2, "item": "light"},
    "constraints": [
      ["le", "$target", ["divFloor", ["mul", ["sub", "$time", 3], 13], 10]]
    ],
    "editor": {
      "time": {"label": "时限", "unit": "秒", "step": 1},
      "target": {"label": "目标", "unit": "只", "step": 1}
    }
  },
  "logic": {
    "kind": "rules.v1",
    "input": ["pointer.down"],
    "scene": {"space": [960, 540], "field": "field2d.v1", "theme": "$theme", "sprite": "$item", "speed": "$speed"},
    "initial": {"score": 0, "hp": "$lives", "deadlineSeconds": "$time"},
    "rules": [
      {"on": "hit.good", "do": [["add", "score", 1], ["cue", "pickup"]]},
      {"on": "hit.bad", "do": [["add", "hp", -1]]},
      {"on": "afterHit", "if": ["le", "@hp", 0], "do": [["end", "lost"]]},
      {"on": "afterHit", "if": ["ge", "@score", "$target"], "do": [["end", "won"]]},
      {"on": "timeout", "do": [["end", "lost"]]}
    ]
  },
  "files": [
    {"id": "cover", "path": "assets/cover.webp", "mime": "image/webp", "bytes": 527360,
     "sha256": "010b81fcb392e3417627cb57436580a749c566edf88575c09be102c4be9006d3",
     "purpose": "cover", "rights": "platform-demo-v1"}
  ],
  "policy": {"play": "public", "remix": "params", "editable": ["time", "target"], "export": "offline"},
  "origin": null,
  "saveVersion": 1
}
```

**字段约束。** 示例中顶层键均必填，v1 拒绝未知键。`gameId` 由服务端预留，`g_` 后接 1–62 个小写字母、数字或下划线。`packageVersion` 在同一作品下唯一且不可覆盖。`meta.author` 取公开作者页，服务校验归属，禁止账号邮箱、内部用户号、对话和自由 HTML。标题 1–24 字、简介 1–160 字、最多 8 个标签。`cover` 指向唯一文件 ID，所有文件 ID 和路径均唯一。`rights` 关联审核方可核对的许可快照。`policy.play` 取 `public / unlisted / invite`，`remix` 取 `none / params`，`export` 取 `none / offline`；未授权的权限一律关闭。来源非空按第 6 节校验。

**互操作测试向量。** 对上例 JSON 去掉展示缩进、按 JCS 规范化并以 UTF-8 编码，预期清单 SHA-256 为 `7d35e7e73799aa1a8475712ae6b96ce9277459063051ad13c19462bbe5c015e7`。分别由打包 CLI、Rust 校验器和播放器计算，三者应一致。将 `target` 改成 8 后清单摘要必须改变，封面摘要必须保持不变。仅调整对象键的展示顺序则两个摘要均不变。

### 3.3 参数和规则怎样生效

- `schema` 采用 JSON Schema 2020-12 的封闭子集。只支持平坦 object，属性为有上下界的有符号 32 位整数、布尔或有限的字符串枚举/常量。最多 32 项，全部必填，禁止远程引用、正则和自定义代码。`values` 是发布时完整取值，兼作新副本的起点。编辑草稿另存修订，不能原地改清单。`editor` 只描述展示、单位与输入步长。二创可改字段取 `editor`、`editable` 与有效授权交集。
- 表达式是前缀数组。`$name` 读参数，`@name` 读局内状态。v1 支持二元 `le / ge / sub / mul / divFloor`。减乘以有符号 64 位检查溢出，除数须正，比较返回布尔。类型不匹配、未知变量、越界、深度大于 8 或单式超过 64 个节点均拒绝。`constraints` 全真才准试玩。示例保持 [collection_cap](../crates/weft-rules/src/lib.rs) 的点选规则，30 秒最多 35 个，10 秒最多 9 个，10 秒配 12 个应指出目标字段错误。
- `rules.v1` 是无循环、无递归、无动态调用的事件表。`field2d.v1` 从现有 `Game` 提取带种子、间距、寿命、危险物保护和命中优先级的二维目标场。它负责生成、命中与绘制，不知道游戏名、目标值和结局。有效点按消费一个对象，发一次 `hit.good` 或 `hit.bad`，随后同步发 `afterHit`。同事件按声明顺序执行，`add` 仅改声明过的整数状态，`cue` 仅用白名单音效，首次 `end` 锁定结果并停止后续动作。最后一个逻辑步先处理有效输入，再检查 `timeout`。不支持的事件或操作拒绝装载，不能静默忽略。
- 新棋盘包可声明 `boardSize∈{9,13}`、`colorCount∈[3,6]` 或 `waves∈[1,12]`，按实际玩法单独约束。这里是新字段示例，不替代各分支原有边界。棋盘还须验证总格数、可达目标和初始布局。通用约束不足时由 Rust 规则能力或受控模块的纯校验入口复核，编辑器、打包器和服务器用相同夹具。禁止借用 `lives` 保存颜色或波次。
- 中文解析先解析当前包的参数与单位，再尝试精确别名。跨包同名时显示候选及作者，由用户确认切换。部分命中展示已识别修改与遗漏，未经确认不应用，失败保留原草稿。平台把变更写成针对 `baseRevision` 的字段补丁，可撤销。模型只能提出同格式补丁。

### 3.4 五种版本与兼容决策

| 版本轴 | 选择规则 | 失败处理 |
| --- | --- | --- |
| `formatVersion` | 容器和清单语法主版本，分派至明确的读取器 | 未支持的版本返回 `FORMAT_UNSUPPORTED`，保留原件 |
| `api / abi` | API 表示能力语义，ABI 表示消息和内存约定。范围仅接受 `>=M.m.p <N.0.0`，ABI 整数必须精确匹配 | 缺必需能力或 ABI 不符则在下载大文件前提示升级，缺可选音效可静音 |
| `engine / simulation` | 宿主实际引擎必须在范围内，同时支持相同模拟配置。发布锁定通过回放的引擎构建摘要和兼容集合 | 禁止随意取最新引擎。可选已安装且仍受支持的兼容核心，否则拒绝启动 |
| `packageVersion / releaseId` | SemVer 标记作者版本，服务端分配不可复用的发布 ID。修补也生成新 ID | 固定链接永不自动换版。目录默认指针可回到旧的已批准版本 |
| `params.version / saveVersion` | 参数和进度分别演进。新版本用受限映射复制旧值再完整验证 | 缺映射时保留旧档并提示新开，迁移失败不覆盖旧档 |

加载时对清单要求、当前渠道策略、可用能力、已认证的构建集合取交集。在交集内优先选择该发布的验证构建，再选通过兼容回放的最高补丁版。回放要求原始引擎摘要或经明确认证的等价构建。平台维护当前与上一代读取器及兼容样本；淘汰前盘点目录、预告升级、提供离线留存或新版本迁移。安全禁用优先于兼容承诺。

## 4. 运行契约与隔离

### 4.1 两种执行载荷，共用一条边界

**默认数据包。** `logic.kind = rules.v1`。受信的 Rust 核心在 Web 编译为 WASM，Tauri 和 Android 初期复用同版 Web 播放器。包内只放声明和资源。规则经过类型检查，编译为内存中的有限指令表。引擎管理状态、碰撞、输入解释、相机、绘制、音频事件、时钟与结算。此路径覆盖普通投稿、参数二创和首期移动端。

**受控模块。** 若规则表无法表达台球连续碰撞等专属算法，授权团队可用版本化 Rust SDK 在独立仓库编写模块。清单中用下列对象替换 `logic`，同时声明 `requires.features` 含 `guest.wasm.v1`，并在 `files` 登记对应二进制。只有平台隔离构建流水线从复核过的源码生成的模块可进入专用渠道。审核记录绑定源码版本、工具链、构建摘要、能力和批准人。普通上传接口始终拒绝 WASM、HTML、JS 和原生库。**首期 Android 与普通投稿渠道仅支持数据包**，未通过商店合规、性能和隔离复核的扩展不下发。没有合规等价数据版时明确显示该渠道不可玩。

```json
{
  "kind": "guest.wasm.v1",
  "module": "game_logic",
  "input": ["pointer.down", "pointer.move", "pointer.up", "pointer.cancel"],
  "memoryPages": 256,
  "fuelPerTick": 100000
}
```

**调用约定。** 每局有独立的受信 Rust 宿主和一个内容实例。Web 用专用 Worker，可信壳保留返回按钮、定时器、声音总线与存储代理。声明式包由 Rust 内部实现同一套消息接口。扩展由宿主内支持计量的 WASM 解释器运行，JavaScript 不负责玩法。禁止对下载的模块直接调用浏览器 `WebAssembly.instantiate` 并授予宿主导入。优先验证 Rust 解释器在 wasm32 上的指令计量和性能，达不到预算则停用该渠道的扩展。

### 4.2 ABI 1 和消息

旧 [WASM 桥](../crates/weft-wasm/src/lib.rs)继续提供 `prepare / dispatch / response_len` 等函数，当前控制请求上限为 16 KiB。新接口独立命名，禁止把 64 KiB 清单塞进旧请求。下表定义**扩展模块向 Rust 宿主导出的 ABI**。平台核心对 Web 的外层桥也使用同一消息信封，另以受信的资源装载接口传二进制，旧调用者无需理解新 ABI。

| 导出或约束 | ABI 1 精确定义 |
| --- | --- |
| `memory` | 一块 wasm32 私有线性内存，页为 64 KiB，声明最大值且不超过 256 页。无共享内存、线程、启动函数、WASI、系统时钟或任何 import。 |
| `tb_abi() -> i32` | 必须返回 1，实例化前先静态检查导出签名、特性、表与内存限制。 |
| `tb_reserve(len:i32) -> i32` | 返回模块自有输入区偏移，0 表示失败。长度 1–65536 字节。宿主检查无符号偏移和长度之和不溢出且在内存内，再写 UTF-8 JSON。 |
| `tb_call(len:i32) -> i32` | 消费最近一次预留的输入，只允许一次调用在途。返回输出区偏移，0 视为协议故障。 |
| `tb_len() -> i32` | 返回输出字节数 1–262144。读取长度后重新取得内存视图，检查区间并立即复制。下一次预留或调用使旧指针失效。 |
| `tb_drop() -> ()` | 正常退出调用一次，受同样预算限制。陷阱或超时直接销毁实例，宿主仍清理资源。再次关闭宿主会话是幂等操作。 |

所有偏移按无符号 32 位解释，包不持有宿主指针。每个实例只承载一局，无需在游戏内分配多局句柄。请求字段为 `{v,session,seq,op,body}`，响应为 `{v,session,seq,ok,body}` 或 `{v,session,seq,ok:false,error:{code,field,retryable}}`。`v=1`，`session` 为宿主生成的不透明会话 ID，`seq` 从 1 严格递增，二者均须回显。错误文本由平台本地化。实例不得自行指定用户、发行版本或权限。迟到的旧会话帧一律丢弃。

| `op` | 必要输入 | 成功输出与时序 |
| --- | --- | --- |
| `validate` | `values, schemaVersion` | `{valid,issues[]}`。无副作用，在一次性实例内检查玩法语义，结果不能放宽平台校验。 |
| `init` | `releaseId,manifestHash,values,seed,simulation,assets,grants,save` | `{ready:true,frame}`。资源只有 ID、类型、尺寸和句柄；可选进度允许为空。无计时。 |
| `start` | 空对象 | `{tick:0}`，仅用户明确开始后发生。 |
| `tick` | `tick,events[],replies[]` | `{tick,frame,effects[],status}`。每次推进 1/60 秒，首步为 1。`status` 为 `running / won / lost / draw`。终局只提交一次。 |
| `pause / resume` | `reason` | 返回冻结或恢复的步号。清除持续按压与触点。暂停时不接收 tick，回前台由玩家主动继续。 |
| `snapshot` | 空对象 | `{tick,stateHash,frame,status}`。只读，重复读取不推进模拟。`stateHash` 由可信引擎对规范化的模拟状态计算或核验。 |
| `stop` | `reason` | 禁止新效果，返回 `{stopped:true}`，宿主丢弃待处理回调并释放实例。重玩创建新会话。 |

下面是一对完整的帧消息。`seq` 是协议序号，`tick` 是逻辑步号，暂停或读取快照只会影响前者。坐标为逻辑像素，`sub` 表示步内 0–65535 的相对时刻，`order` 用于同刻排序。

```json
[
  {"v":1,"session":"s_demo","seq":3,"op":"tick","body":{"tick":1,"events":[{"type":"pointer.down","player":1,"id":7,"x":290,"y":280,"sub":12,"order":0}],"replies":[]}},
  {"v":1,"session":"s_demo","seq":3,"ok":true,"body":{"tick":1,"frame":[["clear","#102e28"],["text","1 / 12",24,32]],"effects":[{"op":"audio.cue","id":"pickup"}],"status":"running"}}
]
```

### 4.3 游戏如何使用平台能力

宿主在 `init` 时计算 `grants = 声明能力 ∩ 已审能力 ∩ 渠道策略 ∩ 用户授权 ∩ 设备支持`。下列能力以消息传递，游戏没有可直接调用的系统接口。平台保留暂停、静音、返回和举报操作，内容无法遮盖这些控件。

| 能力 | 包可见的输入或输出 | 宿主强制执行 |
| --- | --- | --- |
| 输入 `input.pointer.v1 / input.action.v1` | `pointer.down/move/up/cancel`，`action{player,name,pressed,axis}`。键盘、手柄、触屏映射为动作 | 逻辑空间 960×540，先剔除黑边，再由 Rust 解释命中。按 `(tick,sub,order)` 排序，最多 4 个触点、64 事件/步。拥塞先合并移动，不能保留完整按放序列则发取消。 |
| 绘制 `draw2d.v1 / scene3d.v1` | `clear(color) / sprite(asset,x,y,w,h) / text(value,x,y)` 和 `model(asset,transform)` 等数组命令 | Rust 校验资源归属、类型、有限坐标、矩阵和数量。2D 允许已有 Canvas 后端，3D 由 Rust 渲染。限制 2048 命令/帧和 128 字/文本，内容不接触 DOM、WebGL、着色器或字体下载。 |
| 音频 `audio.cue.v1` | `audio.cue{id} / audio.stop{id}` | 只认预置音效或本包审核资源。用户手势后启用，支持静音、失焦暂停、音量上限和最多 8 个同时发声源。拒绝时不影响判定。 |
| 存档 `save.local.v1` | `save.read{requestId,slot} / save.write{requestId,slot,expectedRevision,value}` | 仅宿主拼接 `profile/gameId/saveVersion/slot`，默认再按 `releaseId` 隔离，跨版须显式迁移。最多 4 槽、每槽 32 KiB、每秒一次写。比较修订号后原子替换，冲突保留原值。 |
| 网络 `net.event.v1` | `net.emit{requestId,topic,payload}`，后续步收到 `{requestId,ok,code,data}` | v1 默认无权，试点仅允许已审统计主题、限定字段、1 KiB/条、每分钟 6 条。无 URL、请求头、账号、Cookie、任意套接字或响应脚本。不得用遥测决定胜负。 |

回执由宿主按请求号排队，下一可用步交付。缺可选权限返回 `CAP_DENIED`，离线返回 `OFFLINE`，同一请求号的重试复用原结果。平台记录会影响模拟的回执、种子、完整输入、暂停边界、参数摘要、包与引擎摘要；重放时注入原回执，不发网络也不写真实存档。每 60 步和终局比对状态摘要。新增模拟用整数或定点数，固定随机算法、实体遍历顺序与取整规则。旧浮点玩法先用历史引擎和金样本比对，不预设跨端逐位一致。

### 4.4 加载状态机和故障处理

```text
Idle → Resolving → Fetching → Verifying → Instantiating → Ready
  ↑                                                       ↓ start
  └── Disposed ← Stopping ← Finished ←─────────────── Running ⇄ Paused
          ↑                                               │
          └──────────── Failed / Cancelled ←──────────────┘
```

1. 解析指定版本，检查上架状态、渠道、签名、版本和能力。用户退出或改选时增加会话代次，取消旧请求，任何旧回调均不得更新新画面。
2. 清单先行，封面可先显示。把所需对象写到临时区，逐项核验长度、摘要、资源引用、解码上限和许可。全部必需内容就绪才原子登记为可玩；摘要不符清除该对象并从源站重取一次，再错则阻止启动。
3. 创建独立 Worker 和 Rust 会话。应用输入、状态和资源额度，编译规则或实例化已批准的模块。只传入本局所需资产句柄，验证初始帧再开放开始按钮。单局独占输入焦点，切换游戏先结束前局。
4. 固定步推进，每次显示最多补 5 步，保留少量积压，积压或前后台间隔超过 0.5 秒则暂停，禁止跳过判定。末步有效命中优先于超时，结算后忽略后续输入。到达退出、终局或异常时关闭声音、定时器、监听、网络请求、存档租约和资源引用。
5. 规则表每步最多 4096 次动作。模块每步最多 10 万计量单位，初始化最多 200 万；预算取清单请求与平台上限较小者。宿主在前台连续 250 ms 无响应则终止 Worker。超预算、trap、坏帧或越权只结束本局，显示错误码和返回入口，同一摘要连续 3 次故障暂停本机自动重试。记录版本、阶段和错误分类，不上传原始输入、私有草稿或存档。

Worker 提供执行与故障边界，不能保证浏览器进程在设备内存耗尽时存活。安全性依赖受限数据、无系统导入、静态校验、解释器计量和宿主配额共同实现。Tauri 不向内容开放 IPC、文件系统和更新命令。扩展审核和运行使用无业务凭据、无出站访问的独立环境；无法可靠实施资源限制的端只启用数据包。

## 5. 云端发布与分发

### 5.1 写路径和数据模型

```mermaid
sequenceDiagram
  participant C as 创作者或包流水线
  participant P as 发布服务
  participant O as 隔离区和对象存储
  participant V as 校验与审核
  participant D as 目录
  participant U as 播放器
  C->>P: 预留 gameId 和 uploadId
  C->>O: 限时写入指定隔离对象
  C->>P: 提交 uploadId 和 manifestHash
  P->>V: 冻结候选版本并排队
  V->>O: 验证完整性和权利，复制合规对象
  V->>P: 审核结论与发布证明
  P->>P: 事务写版本状态、默认指针和事件
  P-->>D: 按事件序号更新目录投影
  U->>D: 按渠道分页获取卡片
  U->>P: 用固定 releaseId 申请开局
  P-->>U: 清单摘要、签名、策略与短期读取授权
  U->>O: 经 CDN 下载缓存未命中的对象
  U->>U: 验签验包，准备首帧，等待玩家开始
```

先沿用 [PHP 与 MySQL 服务](../server/README.md)，用增量表扩展现有审核，避免让各团队共同维护一份目录 JSON。下表为逻辑模型，PK 表示主键，UQ 表示唯一约束，FK 表示外键。

| 表 | 关键列、约束和索引 |
| --- | --- |
| `games` | `game_id PK, owner_id, created_at`。作者身份来自登录主体和作品角色。 |
| `projects / revisions` | 私有 `project_id, owner_id, game_id, head_rev`；`(project_id,rev) PK, source_hash, tested_hash, grant_id`。写入带期望修订号。 |
| `uploads` | `upload_id PK, owner_id, game_id, object_key, expected_bytes, expires_at, state`。隔离区只接受该对象一次写入，24 小时回收残留。 |
| `releases` | `release_id PK, game_id FK, package_version, manifest_hash, author_id, review_id, parent_id, root_id, created_at`，`UQ(game_id,package_version)`。冻结后禁止改内容；二创根、父均指向固定版本。 |
| `release_state / listings` | `release_id PK, status, visibility, policy_epoch, reason, approved_at`；`(game_id,channel) PK, release_id, generation`。内容记录、访问状态和默认指针分开。 |
| `blobs / release_files` | `sha256 PK, bytes, mime, scan_state`；`(release_id,path) PK, sha256 FK, rights_id`。清单同样按摘要存对象。正在审核、已发布、仍可回滚或被独立授权复用的对象均有引用。 |
| `grants / credits` | `grant_id PK, source_release, recipient, rights_snapshot, granted_at, state`；`(release_id,ordinal) PK, source_release, author_public_id, display_name`。全链由服务端生成。 |
| `requests / outbox` | `UQ(actor,operation,idempotency_key), body_hash, response`；`event_id PK, aggregate_id, generation, kind, delivered_at`。消费者按聚合版本防重、拒绝旧事件。 |

**发布顺序**

1. 创作者在合法修订上完成有效试玩。校验服务以同一规范化参数、规则、界面和资源摘要复算 `tested_hash`，规则或资源变化使原试玩失效。受邀独立团队提交构建证明和回放夹具。检查项目权限、配额、标题、来源、素材权利和可见范围。
2. 发布服务签发仅能写指定隔离对象的短期地址。大包可以分片续传，服务端合并后重新计算摘要。校验器以低权限流式展开，只读取白名单文件，核对实际字节、解码预算、能力、参数约束、种子回放和退出行为。无上传的作者不得通过猜测摘要引用他人的受限素材。
3. 候选版本状态按 `uploaded → validating → pending → approved` 推进。结构错误转 `invalid`，人工驳回转 `rejected`。待审仅作者与审核员可见。通过前确认生产对象逐项可读，生成发布证明。上传者无法绕过审核请求上架。作者撤回转 `withdrawn`，运营下架转 `suspended`，恢复须重审并追加审计。
4. 同一 MySQL 事务锁定候选与渠道行，核对预期状态和 `generation`，写入已批准状态、可选默认指针、审计和 outbox。先复制不可变对象再提交数据库；失败的孤立对象进入延迟清理。消费者重试更新搜索、缓存和通知。审核重复回调无副作用。迟到的旧候选只能作为历史版本，不能抢回默认指针。
5. 每日标记仍被引用的摘要，至少隔 7 天二次确认再清理无引用对象。备份关系库与对象版本，定期在隔离环境演练由 `releases + release_files` 重建目录、验证签名和恢复回滚指针。对法律要求删除的内容单独执行隔离、撤销和审计流程。

**信任链。** 发布服务通过托管签名服务对 `JCS({purpose:"tb.release.v1",releaseId,gameId,packageVersion,manifestHash,channel,buildSetId})` 使用标准 Ed25519 签名，返回 `{payload,kid,signature}`，签名按 base64url 编码。客户端用预置可信公钥集和成熟库验签，检查请求版本与签名字段完全对应，再验证清单和所有字节。轮换期先发新验证键，再切签名，保留旧版验证能力。撤销列表与 `policy_epoch` 由在线服务维护。签名说明此内容曾获批准，当前能否游玩仍需查状态。私有对象存储不允许列桶或匿名直读。CDN 每次命中也验证短期范围授权，业务鉴权响应不进公共缓存。

### 5.2 HTTP v1 最小契约

统一前缀 `/api/v1`，JSON 使用 UTF-8，成功体返回资源对象，错误体为 `{code,message,field?,retryable,requestId}`。创建类写请求要求 `Idempotency-Key`，作用域为登录主体和操作；同键同体返回原 ID，同键不同体报 `409 IDEMPOTENCY_CONFLICT`。幂等记录至少保留 7 天，永久唯一约束继续防止同一版本重发。修改型请求用 `If-Match` 比较修订或代次，冲突返回 `412` 和当前代次，保留本机修改。

| 方法与相对路径 | 请求 → 响应 | 权限与错误 |
| --- | --- | --- |
| `POST /games` | `{title} → 201 {gameId,projectId,revision}` | 已登录创作者。独立内容库也通过本接口预留 ID。 |
| `POST /games/{id}/uploads` | `{bytes,archiveHash} → 201 {uploadId,putUrl,expiresAt}`。向返回地址 PUT 包，成功 204 | 作品写权限。超限 413，类型不支持 415，限流 429。 |
| `POST /games/{id}/releases` | `{uploadId,manifestHash,packageVersion,projectId,revision,testedHash,grantId?} → 202 {releaseId,status}` | 所有者或构建角色。摘要、schema 或回放错误 422；同版本不同内容 409。若异步失败，状态含同类错误码。 |
| `GET /releases/{id}` | 状态、标题、署名、能力、许可、可见范围和允许的操作 | 待审仅本人和审核员可读。禁止返回隔离对象地址。 |
| `POST /reviews/{id}/decisions` | `{action,reason,channel,expectedGeneration} → {status,generation}` | 审核角色，作者不得自审。拒绝越级状态转移，逐次写审计。 |
| `GET /catalog?channel=web&tag=…&limit=20&cursor=…` | `{items:[{gameId,releaseId,title,author,cover,genre,tags,canRemix,downloadBytes,compatibility}],nextCursor,asOf}` | 服务端结合设备能力、受邀资格、年龄、区域、屏蔽与审核状态过滤。仅返回当前可见的卡片。 |
| `POST /releases/{id}/launches` | `{channel,clientBuild,api,abi,features,knownManifestHash?} → {proof,manifestUrl,objects,expiresAt,policyEpoch,buildSet}` | 每次新开局校验，即使已缓存。`objects` 为该版本摘要到临时读取地址的映射。隐藏版本 404，已知下架 410，能力不符 409。 |
| `POST /releases/{id}/remixes` | `{baseManifestHash,changes} → 201 {projectId,gameId,revision,grantId}` | 创作者登录，服务端重新验许可、来源和字段。禁止二创 403，基线冲突 409。 |
| `POST /releases/{id}/reports` | `{category,detail} → 202 {reportId}` | 受理具体版本，防重、限流，接现有审核台。 |

对 `GET /catalog` 固定排序键 `(rank,approvedAt,releaseId)`，游标绑定过滤条件、访问范围、快照代次和最后一项，最多 50 条。翻页时再过滤被撤销版本，游标过期引导刷新。按标签、标题、作者、别名索引，精选可人工排序，同一来源线可折叠展示。个人结果用私有 ETag 和短缓存，通用目录投影允许短暂滞后。`/games/{gameId}` 解析当前默认版本，`/play/{releaseId}` 永远解析指定版本。旧 `/play/shared-…` 保留原路由，新 ID 使用 `r_` 前缀。链接只定位内容，不授予权限。

### 5.3 读路径、缓存和跨端一致性

1. 大厅只请求卡片和可视区域缩略图。选择详情才取权限与清单。玩家点击准备后优先获取逻辑和首局所需文件。v1 在进入 Ready 前预取本局全部依赖，禁止在计时中因缺资源阻塞。卡片封面可不进入模拟资源集。
2. 以 `(storageScope,sha256)` 缓存已验字节，以 `(releaseId,manifestHash)` 存安装索引。公开已授权对象可共享字节，受限对象按账号分区，登出清理授权及受限缓存。并发下载同摘要共用一次请求，退出减少订阅数。临时文件完成长度、摘要和解码校验后再提交索引。续传需强 ETag 不变且正确返回 206，否则丢弃片段从头取。
3. 普通网络失败采用抖动退避，最多 3 次，429 遵循 `Retry-After`。地址过期只向该版本重新申请一次授权。离线或授权服务不可用时阻止新在线局，保留已有局和独立离线入口。拒绝、下架或不兼容时不回退到同名游戏或历史缓存。
4. 初始预算 Web 128 MiB、桌面 512 MiB、Android 256 MiB，按设备可用配额下调。按最近最少使用清理未在用的对象。活动局、下载事务和用户明确保留的合法离线文件不得驱逐。空间不足提示所需大小和可清理项。清缓存不删草稿、存档、许可或收藏。
5. 下架事务递增策略代次，移除展示、拒绝启动和二创，通知边缘失效。对象授权最长 5 分钟，已发地址可能在失效传播前仍能取到字节。正常下架允许已就绪局结束，严重风险在线端按撤销事件停止并清理；离线设备无法即时接收。回滚只更新 `listings` 指向此前已审可用版本，不修改旧分享链接。

| 客户端 | 共用协议的落地 | 该端专测 |
| --- | --- | --- |
| HTTPS Web | 可信播放器壳与 Worker，Cache Storage 存响应，IndexedDB 存索引和进度。跨库写入采用“先对象后索引”，启动时清理孤儿并复验缺项 | 刷新、隐私模式、配额驱逐、网络切换和手机安全区。`file://` 单文件走独立离线播放器，不依赖 Service Worker。 |
| Windows Tauri | 同版 Rust/WASM 播放器，宿主提供限域缓存、原子替换和系统分享。平台程序更新沿用原流程，内容经目录单独更新 | 旧工程和 `.tbgame` 导入、路径异常、下载中断、窗口关闭、恢复旧发布和安装包升级。 |
| Android | 先用手机 Chrome 验证，再用可信内置 WebView 壳和私有缓存。App Link 指向相同 HTTPS 分享链接，未安装时回浏览器 | 冷启动、返回栈、多点、旋转、切后台、音频焦点、系统回收和低存储。禁用任意远程脚本和未获批扩展。 |

### 5.4 运维和容量起点

以每日 1 万次开局、平均首局 4 MiB、客户端按字节命中 60%、CDN 命中 90% 估算，日下行约 `10000 × 4 × 0.4 = 16000 MiB`，对象源站约 1600 MiB，另计封面和协议开销。用实测命中率、分端包大小和峰值并发调整额度。记录目录时延、首次可交互、下载字节、验签失败、缓存命中、崩溃、撤销延迟、审核积压和每版本成本。聚合键限渠道、构建、版本和错误分类。

建议告警阈值为 5 分钟内同版至少 100 次尝试且启动失败率超过 2%，暂停放量并切回上一已批准的默认版。签名异常、跨包读写或下架仍获新授权立即阻断。目录投影丢失从 outbox 重建，授权服务故障时关闭新开局；本地编辑器和原离线游戏保持可用。首轮演练包括索引延迟、源站损坏、签名轮换、错误版本回滚和数据库恢复。

## 6. 二创与离线交付

**二创流程以《林间微光》为例。**

1. 甲发布 `g_wood_lights / r_12`，限时 30 秒、目标 12，只开放时间与目标。服务端记录作者、许可和资源权利。甲后来把私有草稿改成 15，`r_12` 的摘要保持不变。
2. 乙从固定链接进入。提交 `changes:{"target":8}` 和原摘要。服务端在同一事务中重新检查版本可见、账号状态、二创许可、每项资源与逻辑的再分发权限、链长和变更白名单。拒绝客户端自报作者和来源。创建新 `gameId`、独立草稿、授权快照和修订号。复制完整逻辑与文件清单，底层字节可去重。
3. 乙重新试玩、确认差异并单独送审。发布前再次核验授权记录和当前限制。新发行 `r_8` 的 `origin` 为 `{"parentReleaseId":"r_12","rootReleaseId":"r_12","credits":[{"releaseId":"r_12","authorId":"a_demo","name":"示例作者甲"}]}`。授权凭证与私有审核记录留在服务端。多层二创继承根 ID，追加直接来源，拒绝循环和超过 32 层的链。
4. 丙分别开两条链接，看到 12 和 8 以及来源署名。新包无需下载父包，父作发布新版不改变副本。作者关闭后续二创则拒绝新复制，既有授权按快照复核；素材争议按受影响文件追溯并限制分发，保留私有草稿与申诉。二创授权不自动包含商业授权或再次转授。

| 载体 | 公开内容与兼容策略 |
| --- | --- |
| 原浏览器单文件 HTML | 保留 `gift` 和原内嵌播放器。新包只有在 `export=offline` 且所有资源允许再分发时，才由受信导出器内嵌固定版播放器、该包清单、证明和必要字节。断网启动不拉目录或调用外部服务。禁止把任意 HTML 上传为游戏。 |
| `.thinkbeyond` 与 `.tbgame` | 前者是私有工程，后者是 `ThinkBeyond.Game` 公开 JSON，当前分别限制 2 MiB 和 256 KiB。旧读取器及白名单保持。仅能无损表达为原格式时才提供旧格式导出，否则明确提示用新包。 |
| 新 `.tbpkg` | 只装载受信任的已校验内容。在线证明独立于 ZIP；离线授权版将证明作为同名 `.proof.json` 随附，导出器也可将两者内嵌到同一 HTML。无证明的本地数据包只能在受限草稿预览中打开，禁止扩展执行、冒充官方署名或跳过审核。 |

公开导出从白名单重建，不克隆在线编辑会话。导出前逐项检查标题、作者公开名、说明、规则、许可、署名、资源和摘要，排除私有对话、未选修订、账号、访问凭证、私有地址、遥测与其他游戏。离线许可表达作者意愿，复制出的文件无法强制收回。离线改编回传时必须在线重新证明来源和权利，不能凭文件里的 `allow` 获得再发布资格。

## 7. 迁移清单与并行开发

### 7.1 先做兼容路由，再逐款切换

**不以合并 21 个分支为前置条件。** 把分支当作玩法规格、资源和回归证据的来源。集成单位改为经校验的 `gameId + releaseId + manifestHash`。每次抽取一款，保留可对照的旧路径。不得把 21 份 `lib.rs`、`core.js` 或 `bridge.rs` 依次覆盖到平台。

1. **盘点并冻结。** 记录来源提交、旧格式、标题、参数含义、逐个资源授权、固定种子、输入时序、关键帧、最终结果和离线文件。先用原版本执行回放，再抽取。分支间复用过的算法复制为经过测试的实现或上提到 Rust 公共库，禁止 A 包在执行时加载 B 包。
2. **建立双读。** 新入口只按容器标识路由。`ThinkBeyond.Package` 走新加载器，`ThinkBeyond.Game`、旧七字段、SceneSpec、Scene3dSpec 与其他 Spec 走原校验器。`duo` 依据已有 `version / level` 区分；`badminton` 须结合原始协议结构和来源确认。歧义、损坏或未知版本拒绝转换，保留原字节。不得对损坏的新包降级为旧格式运行。
3. **无损迁移。** 旧 `weftarc.ui.2`、访客后缀及 `thinkbeyond.player.1` 保留原键；新草稿另用 `thinkbeyond.packages.1`。从旧副本读取，在新记录写入 `sourceFormat, sourceDigest, converterVersion`、独立修订和参数。按源摘要幂等重试，整条版本链、署名、许可、UI 和资源验证完成后再标记成功。旧草稿、旧链接和原分享文件不变。不能可靠换算的字段保留在私有兼容记录中，绝不无声截断。
4. **提取并验证。** 将 `arcadeInfo` 与种子映射为 `meta / params.values / policy`，`inspirations / hints` 映射为 `aliases / examples`，`targetLabel / lifeLabel` 等映射为 `params.editor`，`arcade_mode` 关键词映射为包内别名与单位。专属 `Request` 和按键映射为输入动作，旧快照映射为内部状态与绘制命令，关卡和美术进 `files`。用新旧引擎双跑同一回放，差异须逐项裁决。
5. **按版本切流。** 内测目录先隐藏发布，按 1% → 10% → 100% 放量。每步至少覆盖 100 次有效尝试和一次断网恢复，达到第 8 节门槛再继续。旧的本机入口用独立来源标记去重。出现故障，关闭该版本目录路由，保留旧入口和原稿。在线固定版本不得悄悄切到旧实现。
6. **收缩平台。** 停止新模式进入 `Mode`、`arcadeInfo` 和共享桥。每迁出一款，去掉新播放器中相应表单、绘制和桥接分支。`arcade.js` 最终只负责卡片适配，`core.js` 保留编辑命令与通用表单，规则 `lib.rs` 只保留通用解析/验证，`bridge.rs` 只分派生命周期和资源消息。旧读取器及必要实现独立打入兼容组件；仅在历史样本和受支持存量都有去处后移除主壳依赖。

### 7.2 21 个开发组的抽取台账

下表每行对应一个 `feat/4399-` 分支后缀及本次核对的短提交号。按编号拆包，建议初始 ID 为 `g_` 加小写编号，A03 沿用示例 `g_wood_lights`。旧模式只用于转换。表中英文参数为新包建议字段，范围以该来源的校验和实测结果为准。先完成 A03，再按能力批量推进。E 组维持小规模验证，完成性能、权限和实机验收后再决定上架。

| 组与来源 | 每款独立内容及旧模式 | 提取参数或能力 | 必过的差异测试 |
| --- | --- | --- | --- |
| `a01a02@8b859ed` | A01 星航采集 `collect`、A02 深海穿流 `avoid` | 分别使用收集目标和生存时限，移动碰撞 | 收集达标、避障超时胜利，休眠的旧目标可往返 |
| `a03@5a38453` | A03 林间微光 `tap` | 第 3 节示例，`time / target` | 末步命中、重复点按、12 → 8 二创 |
| `b01b04@fce579c` | B01 云田鼹鼠 `mole`、B02 潮汐图鉴 `memory`、B03 青芽巡游 `snake`、B04 霓光碎阵 `bricks` | 各建一份清单，命中数、配对数、食物数、砖数分别定义 | 同一只去重、翻牌锁、穿边自撞、丢球重发分别回放 |
| `b05b09@4d38ddd` | B05 珊瑚湾 `fish`、B06 风铃云阶 `jump`、B07 霓虹险轨 `traps`、B08 双灯渡桥 `duo`、B09 雾港信号室 `scene` | 吞食数、三套独立关卡、实体与触发规则。旧横版 `target` 读为 `stageCount` | 成长、坠落保留、复活保护、双人开关两种顺序、按实体 ID 开出口 |
| `c01c02@0da038b` | C01 云港打捞 `salvage`、C02 花圃连片 `garden` | `scoreGoal / swingSpeed` 与 `scoreGoal / colorCount` | 出钩回收截止、四邻消除和补位；旧颜色数不得转成生命 |
| `c03@5e6183a` | C03 星图连线 `link` | `pairCount`、路径查询 | 最多两次转弯，外沿寻路，死局重排不丢配对 |
| `c04@4245921` | C04 港湾寻异 `spotdiff` | `differenceCount`、成对区域 ID | 缩放双图坐标一致，两侧点击同一差异只记一次 |
| `c05@5d34827` | C05 流星换轨 `lanes` | `survivalSeconds / meteorSpeed`、按放事件 | 按住防抖、到达时刻判定、安全路径存在 |
| `c06@f8e8d01` | C06 棋亭对弈 `gomoku` | `boardSize`、双人轮次 | 四向长连、占位无效、最后一格先胜后和 |
| `d01@f8aa3f6` | D01 数字归位 `slide` | `boardSize / shuffleSteps` | 从完成态可逆打乱、无效移动不计步 |
| `d02@0d7ff40` | D02 灯仓推运 `sokoban` | `level / moveLimit`、撤销栈 | 三关最短通路、推箱与撤销恢复同一状态 |
| `d03@46bb175` | D03 旋管点灯 `pipes` | `lampCount / time`、连通分量 | 双向管口、闭环去重、断开时实时重算 |
| `d04@2b87c85` | D04 露珠排查 `mines` | `boardSize / hazardCount`、标记动作 | 首翻保护、八邻域展开、长按取消 |
| `d05@b594f77` | D05 星数配对 `merge` | `startValue / goalValue` | 两次选取、同值合并、目标可达 |
| `d06@abdea48` | D06 潮汐迷宫 `tide` | `size / initialTide / order / period` | 按时间戳重放闸门、浅滩与出口，保留 120 组来源回放 |
| `d07@be3c3d3` | D07 流光划线 `slice` | `hitGoal / spawnRate`、时序指针批次 | 线段多命中、整笔取消，无悬空触点 |
| `d08@c462dde` | D08 星径弹射 `ricochet` | `layout / shotLimit / dotCount` | 预览轨迹与发射一致，整条弹道只结算一次 |
| `d09@62994ba` | D09 彩泡星群 `bubbles` | `colorCount / shotLimit`、六邻域 | 反弹吸附、孤岛掉落、下一发颜色可达，区别于旧 `bubble` |
| `e01@dd2ac46` | E01 风羽对决 `badminton` | `pointsToWin`、双人独立动作 | 与主线羽毛球分别解析，触网、落地只记一次 |
| `e02@db39b64` | E02 星轨球台 `pool` | `ballCount / strokeLimit`、连续碰撞 | 高速碰撞、摩擦停球、球心入袋、末杆判定 |
| `e03@9526cef` | E03 林间守线 `tower` | `waves / initialResources`、固定路径 | 选敌顺序、同值升级、资源与波次回放 |

**其他基线内容。** 主线的 `chop / bubble / duel / water / badminton` 以及版本化 `duo` 分别保留专用夹具。二维和三维场景共用稳定对象 ID 与拾取、激活、结算规则，分开命中测试。模型经 Three.js 源码生成、重导入核尺寸、朝向、材质与适用动画，保留建模源码和版本清单，运行时仅分发复验过的自包含 GLB 并由 Rust 加载。回归“三把钥匙开门”和“两座灯塔出现船”，确认旧 2D 包无 3D 下载。

独立页按 `flight / overtime / capy / cloud / starfall / sausage / hotpot / village / snack / heist / turtle / dive / legday / chick / shrine` 另列迁移队列。先提取数据、资源和输入，把专属 JS 逻辑移到 Rust，建立各自回放和存档迁移。涉及外部榜单、同房或专有网络的页面保留本地旧入口，待相应能力审核后再迁移。禁止仅把旧 iframe 地址换为 CDN 地址就宣告完成。

### 7.3 团队如何同时发布

建议每款一个仓库，或按 `games/<gameId>/` 划分独立目录、依赖锁、权限与流水线。每个仓库包含 `manifest.json`、`assets/`、可选 `src/`、`tests/replays/`、`rights/` 和 SDK 锁文件。源代码、私有许可原件和测试只进入构建与审核，不进入公开包。平台仓库仅发布协议、SDK、播放器和一致性测试集。

1. 团队用固定 SDK 在本地预览，CI 检查 schema、资产、许可、ABI、预算、回放与两次打包一致性。下列为待实现的 CLI 约定，失败必须返回非零状态。
2. 流水线只获得本作品的上传权限，构建候选、送审、灰度、切换指定渠道指针。`catalog` 从已批准记录生成，禁止手改共享数组、中央 JSON 或平台锁文件来登记游戏。
3. 不同 `gameId` 的发布不共享写锁；同一作品同版本重复请求返回原结果，内容不同则冲突；同一作品并发切换默认版本用 `generation` 比较更新。平台 ABI 若需新能力，提交最小通用接口、兼容矩阵和回放测试，先发可选能力再让包声明依赖。
4. 验收时 A 团队修改 D02 关卡，B 团队修改 D03 灯数，同时发布。对照平台构建摘要和两份变更清单，确认没有共享代码修改。撤下 D02，D03 仍能从旧链接启动。至此集成是登记两条受审版本，不存在把两套辅助函数合并进同一文件的步骤。

```sh
tbpack check --manifest manifest.json --profile data-v1
tbpack test --replays tests/replays --runtime-lock runtime.lock
tbpack build --manifest manifest.json --out game.tbpkg
tbpack verify game.tbpkg --offline
tbpack submit game.tbpkg --channel preview
```

## 8. 实施与验收

### 8.1 人力、依赖与出口条件

以下为工程估算，按引擎、Web/编辑器、后端、客户端/测试各 1 人，可并行但共享协议串行评审。1 人周按 5 个工作日。估算涵盖开发与自动测试，人工审核排队、商店审批和 15 个独立页面的深度改造另计。每阶段末用实际工时和失败数据重新估算。

| 阶段 | 负责人、依赖与工作 | 验收与回退 | 估算及首要风险 |
| --- | --- | --- | --- |
| Phase 1 · 一款云端包 | 引擎、Web、后端、测试。以 A03 和现有点选为基线，完成数据协议、打包、受控上传、预览目录和 Worker | 冻结播放器后独立上架 A03，从空缓存 HTTPS 加载；改 12 为 8 再发，旧版仍 12。损坏包被拒、退出无残留。失败关预览开关 | 6–8 人周，约 2–3 周。风险是把旧枚举换个入口，要求规则和内容从包读取 |
| Phase 2 · 独立并行 | 依赖 Phase 1。引擎和工具团队补齐格子、输入、事件和 CI；迁移其余 A/B 与 C01–C02，优先加入 D02、D03 交叉验证 | 两团队独立发布、单包回滚；旧项目和发布可同时打开，三种输入回放一致。失败留在本机兼容入口 | 12–18 人周，约 4–6 周。风险为抽象不足，要求第二种玩法证明接口可复用 |
| Phase 3 · 审核与二创 | 依赖 Phase 2。后端、编辑器和运营接入正式候选、人工审核、授权、举报、目录分页、签名轮换和 CDN | 跑通甲乙丙，重复请求零重复版本，未审核和撤销不能启动。模拟事务失败、旧事件重放和许可撤回。失败冻结投稿 | 12–16 人周，约 4–5 周。风险为授权竞态，服务端事务复核 |
| Phase 4 · 复杂玩法与多端 | 依赖 Phase 2 的 SDK、Phase 3 的权限。迁移 C03–C06 和尚余 D 组，E 组隔离试点，Tauri 与 Android 内测。先评估数据表达能力，必要时再实现受控扩展 | 30 个编号各有状态、来源、包或明确阻塞。已切流项必须逐款过第 7 节门槛，扩展不合格则保持未上架。真机切后台、断网、冷启、低存储与升级可恢复 | 24–40 人周，约 8–13 周。风险为物理差异、移动性能和扩展合规，分渠道关闭能力 |
| Phase 5 · 收缩旧壳 | 依赖迁移回放、存量统计和支持期限。移除新壳的逐款注册，保留兼容读取器，演练灾备。另排独立页迁移 | 已迁移包新增版本时平台差异为零。连续两个平台版本通过历史样本，未覆盖的游戏不得删旧入口。可恢复原路由 | 8–12 人周，约 3–4 周。风险为长尾旧档和素材权利，保留原件和版本映射 |

**第一阶段可直接排入迭代的任务**

| 顺序 | 具体产出 | 交接给下一项的证据 |
| --- | --- | --- |
| 1 | 在 `crates/weft-spec` 定义第 3 节的只读结构；新增包测试夹具和命令行校验器。保存 A03 原始输入、种子、关键步和结果 | 有效清单通过，重复键、缺资源、坏摘要、越界参数分别返回稳定错误码 |
| 2 | 在 `crates/weft-engine` 抽出 `field2d.v1` 和有限事件执行器，在 `crates/weft-wasm` 加统一会话桥。禁止新增 A03 枚举和 JS 玩法判断 | 相同输入下旧版与新包的命中、得分、生命和终局一致；先点最后一只再到时应获胜 |
| 3 | 从独立内容目录输出 A03 ZIP。预览环境启用私有存储、最小清单服务、人工白名单和签名。`work/src/` 增加目录数据源、加载器和 Worker | 构建一次平台并记录摘要，上传两个版本后平台摘要不变；网络记录无其他游戏正文或模型 |
| 4 | 运行失效与恢复用例，保留受控旧路由；导出数据包与公开单文件并断网验证 | 两机开固定链接，冷启、缓存复用、坏资源、取消重入、断网完成、旧稿恢复均有记录。首期不开放公众上传 |

### 8.2 测试矩阵与放量门槛

| 类别 | 最低测试集和判定 |
| --- | --- |
| 协议和可复现性 | 同一来源打包两次，ZIP、清单和文件摘要分别相同。新旧 API 交叉验证。空包、重复路径、未知 ABI、超限资源、伪造声明、引用缺失全部在实例化前失败。 |
| 模拟与宿主 | 相同种子和输入在 Rust 原生、Web WASM、桌面、Android 对照关键帧。覆盖暂停、重开、最后一帧、取消手势、离开画布、低帧率和两实例交错。100 次切换后活动实例、计时器与未释放句柄回到基线。 |
| 安全与故障 | 使用虚构测试包模拟超预算、非法帧、越权存档和无效能力。宿主能返回大厅并启动下一款，隔离区对象不能被未授权用户读取。 |
| 发布一致性 | 两次提交相同幂等键、同版不同摘要、并发审批、过期代次、断点续传、对象已写而事务失败、下架时索引滞后。要求零重复上架、零跨版本替换、零已下架新授权。 |
| 隐私和二创 | 甲 12、乙 8、甲新稿 15；禁止改字段、禁止二创、素材过期、再发布前撤销、父版本离线。检查公开包不含草稿、私有对话、账号和其他版本。旧 HTML、旧工程、旧 `.tbgame` 可用。 |
| 性能和渠道 | 试点 4 MiB 以内，指定 20 Mbps、80 ms RTT、已加载平台壳，至少 100 次测量。目标详情到 Ready 的 P95 冷缓存 ≤4 秒、热缓存 ≤1 秒，在线授权算入。记录设备、引擎摘要、失败率与下载字节，模拟触屏和实体设备分列。 |

**现有回归入口**　参照 [构建说明](../README.md)、[协作约定](../CONTRIBUTING.md)、[离线流程](../work/README.md) 和 [桌面说明](../desktop/README.md)。实现时先跑 `cargo test -p weft-engine --locked` 和相关协议测试，再跑 `pnpm test`、`pnpm run test:browser`、`pnpm run test:mobile`、`pnpm run test:service`、`pnpm run test:desktop`。涉及分发物时加 `pnpm run package` 和实际安装验收。以上为以后实施时的验收流程，本设计未声称完成这些运行测试。

**仍需实测或决策的事项**　预览存储区域与成本、公开素材的离线再分发权、可信构建和签名托管、扩展解释器开销、Android 渠道政策、兼容核心的支持周期。首期采用受控测试环境、平台自有样例、数据包和人工审核。任一扩展或素材缺少批准时只阻断相关包和渠道，不阻断其他团队交付。
