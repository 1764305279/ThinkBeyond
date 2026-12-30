# 思无界 ThinkBeyond

**思无界，造万物**

用中文描述一局游戏，在电脑上改规则、试玩，再把一个 HTML 文件发给朋友。朋友可以在手机浏览器里玩，也可以在你允许时从这个版本继续创作。基础玩法离线可用，无需账号或模型服务。

**[下载最新正式版](https://github.com/1764305279/ThinkBeyond/releases/latest)**　登录有仓库访问权限的 GitHub 账号，在发布页的 Assets 中下载 `ThinkBeyond.html`，用浏览器打开即可。开发者可下载已验证能重建页面的 `ThinkBeyond-Source.zip`。每次 `main` 更新后自动构建，详见[发布与校验说明](CONTRIBUTING.md#主线自动发布)。

## 项目进度

当前集成分支把三款横版闯关、《这鱼会躲！》《泡泡岛大作战》和《众智神殿》接入了支持互动场景和工程文件的 Windows 编辑器。网页和桌面版使用同一个离线页面。下表列出不同版本的入口。

| 你想做什么 | 现在可以做到哪一步 | 在哪里体验 |
| --- | --- | --- |
| 用中文做一局游戏 | 飞行收集、极限躲避、点选寻宝三种 2D 模板。可修改时限、目标、生命和速度，试玩、暂停、重开或恢复旧版本。 | [主线 · main](https://github.com/1764305279/ThinkBeyond/tree/main) |
| 玩泡泡对战 | 《泡泡岛大作战》支持单人挑战电脑、同屏双人、四张海岛地图、触屏与离线创作。 | [泡泡对战 · feat/bubble-island](work/README.md#泡泡对战) |
| 点屏幕剁鱼 | 《这鱼会躲！》支持独立离线游玩。鱼会翻滚、翘尾、翘头和蹦跳。每次点击落一刀，按接触瞬间的鱼身判定。 | [剁鱼挑战 · feat/fish-chop](work/README.md#剁鱼挑战) |
| 玩横版闯关、和朋友同屏合作 | 本分支支持《风铃云阶》《霓虹险轨》《双灯渡桥》，每种玩法有三张原创地图。可直接玩、导出或用模板创作。 | [横版闯关操作说明](work/README.md#横版闯关) |
| 分享作品、保留原版 | 发布后固定当前版本，导出单文件 HTML。允许二创时，接收者可另建草稿，保留来源和署名，再次发布。 | [离线演示](https://github.com/1764305279/ThinkBeyond/blob/main/work/README.md) |
| 调整游戏界面、保存桌面工程 | 可调整开场、主题色和触控布局。Windows 版可保存、打开 `.thinkbeyond` 工程，保留版本和来源。 | [桌面版与工程文件](desktop/README.md) |
| 编辑对象和触发规则 | 二维密室和灯塔已可试玩。可拖动对象、修改达标数量、撤销和重做。编辑器会检查重叠、无效引用和无法达成的目标。 | [场景编辑 · integration/scene-v2](https://github.com/1764305279/ThinkBeyond/tree/integration/scene-v2) |
| 试用模型服务与管理后台 | 已有账号、模型选择、任务、点数与对账流程。可用模拟服务验证，真实上游需要单独配置。 | [本机服务演示](server/README.md) |
| 走进 3D 场景 | 已确定 Rust 引擎和 Three.js 建模流程。可走动的密室、灯塔和 3D 离线分享仍在规划中。 | [3D 实施与验收计划](https://github.com/1764305279/ThinkBeyond/blob/feat/github-sync/docs/3D-ENGINE-PLAN.md) |

**发布范围**　目前发布记录保存在本机，分享靠导出的文件。离线二创开关表达作者意愿，无法限制文件复制。在线托管、跨设备自动同步和多人联机尚未上线。

### 打开《众智神殿》

在首页「社区精选」或「发现游戏」点「众智神殿」。它使用独立的离线页面，左上角可返回创作台，其他游戏的导出文件不包含神殿。玩法和可选的同房服务见[众智神殿说明](work/shrine/README.md)。

### 玩一局泡泡对战

构建后打开 `outputs/ThinkBeyond-Bubble.html`，选择地图，点「单人挑战」或「双人对战」。青团用 **WASD** 移动、**空格** 放泡泡。桃桃用 **方向键** 移动、**回车** 放泡泡。单人也能用方向键。按 **P** 暂停。

放完泡泡，赶快转弯躲到掩体后面。水花会沿十字方向冲开木箱，引爆沿途的泡泡。可以捡道具加强水花、增加泡泡或加快移动。每人初始 3 条命，限时 90 秒。打开 `outputs/ThinkBeyond.html` 可以修改规则和发布二创版。[查看玩法和分享说明](work/README.md#泡泡对战)。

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
3. 选择「二创这个版本」，将目标改为 8 只，试玩后再发布。分别打开两个版本，原作仍需 12 只，二创只需 8 只，并保留原作者和来源。

### 已验证的范围

| 版本 | 本次复验 | 仍需验证 |
| --- | --- | --- |
| 闯关与桌面集成 | Rust 输入回放、内嵌 WASM、模拟四指与键盘、跨玩法工程保存与恢复、离线二创 | 实体触屏、不同键盘的同时按键限制、跨机安装 |
| 主线 | Rust 测试、4 项内嵌 WASM 测试、浏览器创作与二创、模拟触屏和多种窗口宽度、源码包解压重建 | 实体手机上的触控、性能和离线文件打开体验 |
| 剁鱼挑战分支 | 四种躲刀动作、同帧多刀、临界时刻、种子回放、离线单文件、模拟触屏与旋转、暂停重开和跨浏览器上下文二创 | 实体设备的触控延迟和音效 |
| 横版闯关分支 | Rust 输入回放覆盖九张地图和三档速度，6 项内嵌 WASM 测试，浏览器键盘、模拟四指触控、全屏、离线导出和二创 | 实体触屏设备、不同键盘同时按键时的表现 |
| 场景集成分支 | 7 项场景引擎测试、6 项编辑器测试、18 项服务端测试通过。服务端使用模拟数据和模拟上游。 | 真实模型调用、生产环境计费、安装包在不同 Windows 设备上的表现 |

### 接下来怎么做

1. **共用规则。** 先把二维点击命中与拾取、激活、计数和结算分开。重复拿同一把钥匙或点同一座灯塔只计一次，超时后不能继续触发。
2. **可走动的密室。** 用 Three.js 制作并复验 GLB 资产，由 Rust 加载。玩家能移动、避开障碍、集齐三把钥匙再开门。
3. **灯塔与救援船。** 复用同一套规则，点亮两座灯塔才出现救援船，靠近并登船后获胜。
4. **离线分享与兼容。** 验证二创可把三把钥匙改成两把，原作目标不变。旧 2D 草稿和发布文件仍能打开，无需加载 3D 资源。

## 在本分支本地运行

从仓库根目录执行以下命令。需要支持 Rust 2024 版的工具链、rustup 和 Node.js，首次安装编译目标与依赖需要联网。

```sh
rustup target add wasm32-unknown-unknown
node work/build.cjs
```

用浏览器打开生成的 `outputs/ThinkBeyond.html`。飞行和躲避可拖动或使用方向键、WASD，空格暂停。构建脚本把 Rust/WASM 引擎、样式、脚本和五张场景图嵌入同一个文件。可向脚本传入另一个输出路径。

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
| `work/src/platform-art.js`、`platform-ui.js`、`platform.css` | 闯关模板、像素画、按键和多点触控 |
| `work/src/scenes.js`、`scene-editor.js`、`scene-editor.css` | 两组场景预设、中文指令、对象绘制、属性修改与撤销 |
| `work/src/experience.js`、`work/src/play.css` | 游戏界面设计、本机偏好、音效与开场样式 |
| `work/art`、`work/src/*.cjs` | 场景素材、思无界矢量图标与早期产品规划源稿 |
| `work/src/bubble-*.js`、`bubble.css`、`bubble.html` | 绘制海岛、角色与水花，处理键盘、触屏、音效和独立游玩 |
| `work/src/fish-*.js`、`fish.css`、`fish.html` | 绘制砧板、鱼和菜刀，处理交互、音效和独立游玩页布局 |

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

`pnpm test` 会先构建离线页面并生成桌面资源，再运行 Rust 和真实内嵌引擎测试。浏览器测试依次覆盖离线创作和发布、移动端交互、规则回归、窗口布局、场景编辑、闯关、剁鱼与泡泡对战。构建后可用 `node --test work/platform.test.cjs` 单独复验闯关。`pnpm run package` 会重新构建离线页面，在临时目录解压源码，校验 CRC，并用相同工具链重建出逐字节相同的 HTML 后写入 `outputs/ThinkBeyond-Source.zip`。

## 协作与范围

参见 [分支和交接流程](CONTRIBUTING.md) 与 [体验及设计稿说明](work/README.md)。本地支持飞行收集、极限躲避、点选寻宝、横版跳跃、躲机关、同屏双人闯关和带一个计数条件的互动场景。中文模板会拦截已知的混合要求，仍可能遗漏未识别的表述，请以预览和试玩为准。服务版模型仅支持飞行收集、极限躲避和点选寻宝，互动场景与闯关需选本地规则。多人服务和服务端作品发布尚未接入。离线二创开关只表达作者意愿。

源码包包含[引擎评估与复验方法](docs/ENGINE-BASELINE.md)、[演进路线图](docs/AI-ENGINE-PLAN.md)和 [3D 技术验证计划](docs/3D-VALIDATION.md)。评估记录对应文中注明的历史版本，3D 仍在规划阶段。
