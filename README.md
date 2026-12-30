# 思无界 ThinkBeyond

## 团队统一体验版

团队验收只使用 [develop 最近成功的体验构建](https://github.com/1764305279/ThinkBeyond/actions?query=branch%3Adevelop+is%3Asuccess) 中的 **ThinkBeyond Preview**。登录有仓库读取权限的 GitHub 账号，打开对应的成功记录，在 Artifacts 区域下载同一份 `ThinkBeyond-Preview-完整提交号` 压缩包。保留期 30 天。若新构建失败或还在运行，团队继续使用上一份通过验证的包。正式用户继续使用 [最新正式版](https://github.com/1764305279/ThinkBeyond/releases/latest)。

- 解压后，可以直接打开 `ThinkBeyond.html`。Windows 也可选 EXE 或 MSI 安装团队体验版。它与正式版分开安装，个人草稿各自保存在本机，切换前请保存工程。
- 网页点首页顶部的版本按钮，桌面版点「检查更新」。请核对渠道、r 编号、提交号和包内 `version.json`。需要逐字节核对时，用 PowerShell 的 `Get-FileHash -Algorithm SHA256` 对照 `SHA256SUMS.txt`。功能清单依据该构建包含的里程碑提交生成，分支后来新增的提交单独核对。
- 桌面体验版每 10 分钟复查，使用已登录并具备访问权限的 GitHub CLI 核对成功构建与未过期附件。仅有 Git 时只能确认与分支头相同，无法确认新包时请打开构建记录。更新前保存工程，退出后安装。离线 HTML 不会自动更新，导出的游戏不包含构建记录。
- 开发者先执行 `git fetch origin`，再运行 `pnpm run team:status` 查看远端分支仍有多少提交未被体验版包含。该命令不合并分支。分支代码、构建通过和安装完成是三个独立状态。各人本地构建用于调试，不能替代同一份团队包。


**思无界，造万物**

用中文描述一局游戏，在电脑上改规则、试玩，再把一个 HTML 文件发给朋友。朋友可以在手机浏览器里玩，也可以在你允许时从这个版本继续创作。基础玩法离线可用，无需账号或模型服务。

**[下载最新正式版](https://github.com/1764305279/ThinkBeyond/releases/latest)**　登录有仓库访问权限的 GitHub 账号，在发布页的 Assets 中下载 `ThinkBeyond.html`，用浏览器打开即可。开发者可下载已验证能重建页面的 `ThinkBeyond-Source.zip`。每次 `main` 更新后自动构建，详见[发布与校验说明](CONTRIBUTING.md#主线自动发布)。

## 项目进度

网页和 Windows 编辑器共用离线页面。可以从中文描述开始，也可以先试玩横版闯关、经典街机或剁鱼挑战，再从喜欢的版本创作。

| 你想做什么 | 现在可以做到哪一步 | 在哪里体验 |
| --- | --- | --- |
| 用中文做一局游戏 | 飞行收集、极限躲避、点选寻宝三种 2D 模板。可修改时限、目标、生命和速度，试玩、暂停、重开或恢复旧版本。 | [主线 · main](https://github.com/1764305279/ThinkBeyond/tree/main) |
| 持棍闯三关 | 《西游·破云行》有三段棍招、法术、二段跳、闪身和三位镇关首领，通关后可挑战劫境。 | [独立动作游戏 · feat/cloudstride](work/README.md#西游破云行) |
| 和海鸥抢薯条 | 《豚门！起飞！》拉动弹弓，指挥三名搞怪队员空中出招，拆掉六座海滩堡垒。 | [独立 2D 游戏 · feat/capy-launch](work/README.md#豚门起飞) |
| 玩一局办公室弹幕射击 | 《鹅要下班！》三名角色、五层战斗，边躲弹幕边选强化，打败饼王总监。 | [独立 2D 游戏 · feat/overtime](work/README.md#鹅要下班) |
| 玩横版闯关、和朋友同屏合作 | 本分支支持《风铃云阶》《霓虹险轨》《双灯渡桥》，每种玩法有三张原创地图。可直接玩、导出或用模板创作。 | [横版闯关操作说明](work/README.md#横版闯关) |
| 分享作品、保留原版 | 发布后固定当前版本，导出单文件 HTML。允许二创时，接收者可另建草稿，保留来源和署名，再次发布。 | [离线演示](https://github.com/1764305279/ThinkBeyond/blob/main/work/README.md) |
| 调整游戏界面、保存桌面工程 | 可调整开场、主题色和触控布局。Windows 版可保存、打开 `.thinkbeyond` 工程，保留版本和来源。 | [桌面版与工程文件](desktop/README.md) |
| 编辑对象和触发规则 | 二维密室和灯塔已可试玩。可拖动对象、修改达标数量、撤销和重做。编辑器会检查重叠、无效引用和无法达成的目标。 | [场景编辑 · integration/scene-v2](https://github.com/1764305279/ThinkBeyond/tree/integration/scene-v2) |
| 试用模型服务与管理后台 | 已有账号、模型选择、任务、点数与对账流程。可用模拟服务验证，真实上游需要单独配置。 | [本机服务演示](server/README.md) |
| 玩经典街机 | 贪吃蛇、打砖块、翻牌配对、打地鼠和大鱼吃小鱼可直接游玩或导出。 | 首页「经典街机」 |
| 走进 3D 场景 | 用键盘或触屏走动、拾取钥匙、点亮灯塔，导出可离线游玩和二创的版本。 | [试玩 3D 密室和灯塔救援](#试玩-3d-密室和灯塔救援) |

**发布范围**　离线发布记录保存在本机，分享靠导出的文件。二创开关表达作者意愿，无法限制文件复制。可选服务支持提交审核、分享已通过的版本、举报与下架。使用本机模拟服务时，分享链接只在能访问该服务的环境中有效。跨设备自动同步和多人联机尚未上线。

### 试玩 3D 密室和灯塔救援

在首页选「3D 密室」或「3D 灯塔救援」，用本地规则和自动玩法开始创作。用方向键或 WASD 走到目标附近，按 E 交互。触屏可按住方向键移动，再点交互。密室需要集齐三把钥匙后开门，海岛需要点亮两座灯塔后走近救援船登船。

发布时允许二创，将游玩页导出后断网重开。把密室的目标改成两把并发布副本，再分别打开两版，检查原作仍需三把钥匙。固定视角的两张地图由 Rust 绘制。运行 `pnpm run models` 可从 [Three.js 源码](work/models/build.mjs) 重建并重新导入模型。

### 西游·破云行

双击 `outputs/ThinkBeyond-Cloud.html`，点「踏上西行」。用 **A D** 移动，按住 **J** 连打，按 **K** 跳跃、**L** 闪身，按 **U I O** 施放招式。击败小妖选完赐福后向右走。手机可用屏幕按键，推荐横屏。详见[招式与通关说明](work/README.md#西游破云行)。

### 豚门！起飞！

双击构建好的 `outputs/ThinkBeyond-Capy.html`，向左下拖动头顶橘子的水豚，松手发射。飞行中再点一次，让橘长一屁股坐穿木架。打飞所有抢薯条的海鸥就过关。手机可横屏，竖屏也可从下方拖动区发射。详见[角色、技能与键盘操作](work/README.md#豚门起飞)。

### 鹅要下班！

构建后双击 `outputs/ThinkBeyond-Overtime.html`，选择角色，点「打卡开溜」。用 **WASD** 移动，按住 **J** 自动瞄准连射，按 **空格** 冲刺。也能按住鼠标左键指定射击方向。手机建议横屏，用左摇杆走位、右手按住开火。详见[角色与过关技巧](work/README.md#鹅要下班)。

### 飞一班云豆航空

构建后用支持 WebGL 2 的浏览器打开 `outputs/ThinkBeyond-Flight.html`。选人数、点「登机出发」，驾驶岗按 **E** 起飞。单人按 **1–4** 直达驾驶、餐车、送餐、维修岗。点单后换到送餐岗按 **E**，断电时把餐车推到机头刹停，再到维修岗合闸。降落前记得对准跑道并压低机头。详见[操作与评分](work/README.md#机长我的咖啡呢)。

这是独立的离线原型，支持同机键盘、屏幕按钮和标准手柄输入。它不接入创作台的模板、版本或二创功能。多人共享一台设备，无需服务器。

### 冒险王：星冠远征

双击构建好的 `outputs/ThinkBeyond-Starfall.html`，点「开始冒险」。按 **A / D** 移动，按 **空格** 跳跃，空中再按一次可二段跳。按住 **J** 连斩，星能满时按 **K** 释放星爆。击败守关者后，走进右边的传送门。手机建议横屏，支持移动和出招同时操作。详见[操作、收集与存档](work/README.md#冒险王星冠远征)。

### 放开那根肠！

构建后双击 `outputs/ThinkBeyond-Sausage.html`，点地图上的「＋」和下方的炮塔卡片，再点「开始迎敌」。第一关已经摆好嘴炮鸡和冰美喵，可以直接开打。点怪物集火，点塔升级或卖出。最后一波别让熊猫炫饭王靠近烤肠！

这是独立的单文件离线游戏。支持鼠标和触屏，手机横竖屏都可以玩。详见[炮塔搭配与星级规则](work/README.md#放开那根肠)。

### 蛋定个葱！

双击构建好的 `outputs/ThinkBeyond-Snack.html`，点「开始营业」。按住场地向吃货连射，或把弹弓上的打工蛋向下拉到「拉满！」再松手，一发最多打穿三只。点头像能换穿透减速的大葱或爆炸辣椒。见[操作、加料和星级](work/README.md#蛋定个葱)。

### 鼠鼠我啊，就吃亿口！

双击 `outputs/ThinkBeyond-SnackHeist.html`，帮系着红围巾的鼠大馋躲过橘猫保安喵有编，带着夜宵溜回家。点右上角的红铃，再点大肉包。鼠鼠会自己走到梯子上楼。抱住包子后，点右下角的鼠洞就能回家。

这是本分支的独立 2D 潜行解谜游戏，六关均可直接选玩。电脑可用鼠标或键盘，手机可触控，建议横屏。所有图形、音效和 Rust/WASM 引擎都在单个 HTML 中，断网可玩。详见[玩法与重建](work/README.md#鼠鼠我啊就吃亿口)。

### 村口争霸：鹅又来啦！

双击构建好的 `outputs/ThinkBeyond-Goose.html`，用支持 WebGL 2 的浏览器玩。点金币和米饭收菜，用米饭招募队员，点「出征」选「摸鱼新村」。首次可以先点「全军出击」，再点「爆辣狂暴」。

这是思无界的独立离线 3D 游戏。六关出征和六关守村均为单机对战。Three.js 负责原创角色、村落和动画，Rust 通过 WASM 处理经济和战斗。游戏进度保存在本机浏览器，与创作台的草稿、发布和二创分开。[兵种、操作和存档说明](work/README.md#村口争霸)

### 别煮我兄弟！

构建后用浏览器打开 `outputs/ThinkBeyond-Hotpot.html`。点「双人开涮」，椒急哥用 **A、D** 移动、**W** 跳，冻无语用 **←、→** 移动、**↑** 跳。红椒只踩红汤，冻豆腐只踩蓝汤。踩亮所有开关，各进自己颜色的门。一个人玩就选「单人挑战」，按 **Tab** 或 **Q** 换人。

这是一款独立的离线游戏。直接分享这个 HTML 即可游玩，文件不包含本机成绩，也不接入创作台和二创流程。详见[关卡、触屏与快捷键](work/README.md#别煮我兄弟)。

### 摸鱼还要打卡？

构建后双击 `outputs/ThinkBeyond-Dive.html`。用 **WASD** 或方向键游动，按住 **J** 自动抓鱼，按 **空格** 冲刺。向上游出水面就能摆摊。手机用左摇杆和右侧的搋子。详见[操作与进度](work/README.md#摸鱼还要打卡)。

这是独立的离线小游戏。它与创作台共用 Rust 引擎和 WASM 桥接，单独保存图鉴、收入与装备，不使用创作台的草稿、发布和二创功能。

### 先玩一局《龟速？我装的！》

运行 `pnpm run build`，双击打开 `outputs/ThinkBeyond-Turtle.html`。点「开始狂奔」，按空格跳跃，空中再按一次可二段跳。遇见低飞的海鸥，按 ↓ 缩壳冲刺。也可以直接在手机浏览器玩。详见[三段赛道与操作](work/README.md#小海龟冲海)。

### 先玩一局剁鱼挑战

构建后直接用浏览器打开 `outputs/ThinkBeyond-Fish.html`。点鱼身落第一刀，30 秒内命中 12 刀就赢。翘头时瞄鱼尾，翘尾时瞄鱼头。鱼跃起时看准落点再出刀。支持鼠标和触屏，按空格或点右上角暂停。

想改规则，打开 `outputs/ThinkBeyond.html`，点首页「这鱼会躲！」，选择「用此模板创作」。也可以输入「剁鱼，20 秒命中 8 刀，速度慢一点」。[试玩与分享说明](work/README.md#剁鱼挑战)中介绍了独立游戏和可二创游玩页的区别。

### 玩一局横版闯关

在本分支构建后打开 `outputs/ThinkBeyond.html`。在首页「横版闯关」点封面，选择「开始游戏」。单人用 **← →** 移动、**↑** 跳跃。双人共用一台设备，青色用 **A D W**，橙色用 **← → ↑**。手机可横屏全屏，按住方向时用另一根手指点跳跃。

想做自己的版本，点「用此模板创作」，或输入「森林双人闯关，60 秒过两关，5 条命」。每局可选 1 至 3 关，整局共用倒计时和生命。关卡布局固定，横版跳跃可以更换收集物。要保留原作署名，请在游玩页选「二创这个版本」。

### 在 Windows 上保存闯关工程

运行 `pnpm install --frozen-lockfile` 和 `pnpm run desktop:dev` 打开桌面版。选择《双灯渡桥》并二创，输入「只玩一关」。按 **Ctrl+S** 保存工程，再用 **Ctrl+O** 打开，检查副本仍为一关。通过版本记录可恢复三关，原文件不变。需要安装包时运行 `pnpm run desktop:build`，在 `target/release/bundle/` 中选择安装程序。详见[桌面说明](desktop/README.md)。

横版跳跃、躲机关和双人闯关使用本地规则。若在服务版中使用，请先切换到本地规则。服务端的模拟演示与配置见[服务说明](server/README.md)。

### 用一局游戏检查创作和二创

1. 输入「做一个森林寻宝游戏，30 秒内点击 12 只萤火虫」，开始创作并试玩。
2. 发布时勾选允许二创，导出游玩页。用另一台设备或独立浏览器打开文件，检查断网后能否继续玩。
3. 点游戏右上角的「二创」，把目标改为 8 只，点「创建二创副本」。试玩后再发布。分别打开两个版本，原作仍需 12 只，二创只需 8 只，并保留原作者和来源。

### 已验证的范围

| 版本 | 本次复验 | 仍需验证 |
| --- | --- | --- |
| 闯关与桌面集成 | Rust 输入回放、内嵌 WASM、模拟四指与键盘、跨玩法工程保存与恢复、离线二创 | 实体触屏、不同键盘的同时按键限制、跨机安装 |
| 主线 | Rust 测试、4 项内嵌 WASM 测试、浏览器创作与二创、模拟触屏和多种窗口宽度、源码包解压重建 | 实体手机上的触控、性能和离线文件打开体验 |
| 西游动作分支 | 三关和劫境引擎回放，浏览器离线通关、刷新解锁、暂停重开、模拟触控与旋转 | 实体手机的触感、音效和性能 |
| 海岛弹射分支 | 六关三星回放、固定步长、离线浏览器操作、进度保留、模拟触屏和旋转 | 实体手机触控和音效 |
| 办公室射击分支 | 三角色五层引擎回放，离线浏览器通关、重开、暂停、模拟多点触控与旋转 | 实体手机的触控手感和音效 |
| 机组合作分支 | Rust 回放、单人三星、四人分岗通关、模拟触控、断电失败重开、换岗和分屏布局 | 实体手机、手柄和不同键盘同时按键的表现 |
| 剁鱼挑战分支 | 四种躲刀动作、同帧多刀、临界时刻、种子回放、离线单文件、模拟触屏与旋转、暂停重开和跨浏览器上下文二创 | 实体设备的触控延迟和音效 |
| 横版闯关分支 | Rust 输入回放覆盖九张地图和三档速度，6 项内嵌 WASM 测试，浏览器键盘、模拟四指触控、全屏、离线导出和二创 | 实体触屏设备、不同键盘同时按键时的表现 |
| 场景集成分支 | 7 项场景引擎测试、6 项编辑器测试、18 项服务端测试通过。服务端使用模拟数据和模拟上游。 | 真实模型调用、生产环境计费、安装包在不同 Windows 设备上的表现 |

### 接下来怎么做

#### 新手创作引导（规划中）

只想到「我想做一个森林游戏」也能开始。思无界先问「想让玩家在森林里做什么？」，让创作者选点亮萤火虫、飞过去收集或躲开尖刺。选好就能用推荐规则试玩，觉得太难再改一项。已经说清玩法和目标时，保留一句话直接创作。

[引导式游戏创作计划](https://github.com/1764305279/ThinkBeyond/blob/docs/guided-creation/docs/GUIDED-CREATION-PLAN.md) 包含三种玩法的提问示例、跳过和纠错规则，以及从首次试玩到二创的验收用例。

#### 引擎与 3D

二维点击和三维空间交互已共用拾取、激活与结算规则。下一步重点是实体手机性能、通用回放和相机扩展，详见 [3D 实施计划](docs/3D-ENGINE-PLAN.md)。

## 在本分支本地运行

从仓库根目录执行以下命令。需要支持 Rust 2024 版的工具链、rustup、Node.js 和 pnpm，首次安装编译目标与依赖需要联网。

```sh
rustup target add wasm32-unknown-unknown
pnpm install --frozen-lockfile
node work/build.cjs outputs/ThinkBeyond.html
```

用浏览器打开生成的 `outputs/ThinkBeyond.html`。飞行和躲避可拖动或使用方向键、WASD，空格暂停。页面内嵌 Rust/WASM 引擎、样式、脚本、场景图、街机封面和 3D 模型。

运行 `pnpm run build` 或上面的命令，都会在 `outputs/` 生成创作台、剁鱼独立页 `ThinkBeyond-Fish.html` 和钥匙预览页 `ThinkBeyond-Key.html`。向构建脚本传入其他输出路径时，只生成指定的创作台文件和同目录的钥匙预览页。

旧草稿仍使用原来的存储键。部分浏览器按本地文件路径隔离数据。如果改名后看不到旧稿，请先保留旧文件，用原浏览器从原路径打开并导出作品。

## 代码与测试

| 目录 | 责任 |
| --- | --- |
| `crates/weft-spec` | 序列化协议、枚举与默认值，兼容原有草稿字段 |
| `crates/weft-rules` | 中文模板解析、增量修改和合法性检查 |
| `crates/weft-engine` | 输入、移动、生成、碰撞、计时、经典玩法、九张闯关地图与互动场景的规则执行 |
| `crates/weft-wasm` | 同步请求、游戏实例管理和 WASM 缓冲区 |
| `work/src/bridge.js` | 编解码、调用 WASM、释放实例 |
| `work/src/core.js`、`game.js`、`app.js`、`actions.js` | 编辑器、Canvas、版本记录和游玩文件导出 |
| `crates/weft-engine/src/cloudstride.rs`、`work/cloud/` | 棍招、法术、首领战、手绘场景和离线游玩页 |
| `crates/weft-engine/src/capy.rs`、`capy_physics.rs`、`work/capy/` | 海岛弹射、刚体碰撞、角色技能与离线游玩页 |
| `crates/weft-engine/src/overtime.rs`、`work/overtime/` | 办公室射击、敌人寻路、强化选择、角色绘制与离线游玩页 |
| `crates/weft-engine/src/flight.rs`、`work/flight/` | 飞行与餐车模拟、分屏输入、Three.js 原创模型和离线游玩页 |
| `work/src/platform-art.js`、`platform-ui.js`、`platform.css` | 闯关模板、像素画、按键和多点触控 |
| `work/src/scenes.js`、`scene-editor.js`、`scene-editor.css` | 两组场景预设、中文指令、对象绘制、属性修改与撤销 |
| `work/src/experience.js`、`work/src/play.css` | 游戏界面设计、本机偏好、音效与开场样式 |
| `work/art`、`work/src/*.cjs` | 场景素材、思无界矢量图标与早期产品规划源稿 |

本地核心验证不需要浏览器。在新工作树或刚解压的源码目录中，先安装依赖并准备桌面资源。Windows 上 Tauri 编译时需要由品牌 SVG 生成的图标，该图标不随源码分发。

```sh
pnpm install --frozen-lockfile
pnpm run desktop:prepare
cargo fmt --all --check
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo clippy -p weft-wasm --locked --target wasm32-unknown-unknown -- -D warnings
cargo test --workspace --locked
node work/build.cjs
node --test work/wasm.test.cjs
```

端到端测试和打包需要 pnpm（已验证 11.25）。可使用已安装的 Windows Edge、Chrome，或通过 `EDGE_PATH` 指定浏览器。其他平台没有可用浏览器时，先执行 `pnpm exec playwright install chromium`。

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm run test:browser
pnpm run test:desktop
pnpm run test:service
pnpm run package
```

`pnpm test` 会先构建离线页面并生成桌面资源，再运行 Rust 和真实内嵌引擎测试。浏览器测试依次覆盖离线创作和发布、移动端交互、规则回归、窗口布局、场景编辑与闯关。构建后可用 `node --test work/platform.test.cjs` 单独复验闯关。`pnpm run package` 会重新构建离线页面，在临时目录解压源码，校验 CRC，并用相同工具链重建出逐字节相同的 HTML 后写入 `outputs/ThinkBeyond-Source.zip`。

## 协作与范围

参见 [分支和交接流程](CONTRIBUTING.md) 与 [体验及设计稿说明](work/README.md)。中文模板会拦截已知的混合要求，仍可能遗漏未识别的表述，请以预览和试玩为准。服务版模型仅支持飞行收集、极限躲避和点选寻宝，其他玩法请选本地规则。审核流程见[服务说明](server/README.md)。

源码包包含[引擎评估与复验方法](docs/ENGINE-BASELINE.md)、[演进路线图](docs/AI-ENGINE-PLAN.md)和 [3D 实施计划](docs/3D-ENGINE-PLAN.md)。评估记录对应文中注明的历史版本。
