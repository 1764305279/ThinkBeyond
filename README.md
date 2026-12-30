# 思无界 ThinkBeyond

**思无界，造万物**

用中文描述一局游戏，在电脑上改规则、试玩，再把一个 HTML 文件发给朋友。朋友可以在手机浏览器里玩，也可以在你允许时从这个版本继续创作。基础玩法离线可用，无需账号或模型服务。

**[下载最新正式版](https://github.com/1764305279/ThinkBeyond/releases/latest)**　登录有仓库访问权限的 GitHub 账号，在发布页的 Assets 中下载 `ThinkBeyond.html`，用浏览器打开即可。开发者可下载已验证能重建页面的 `ThinkBeyond-Source.zip`。每次 `main` 更新后自动构建，详见[发布与校验说明](CONTRIBUTING.md#主线自动发布)。

## 集成分支的试玩范围

本分支将两条开发线的离线玩法放进同一个编辑器。使用本地规则即可创作、试玩、发布和二创。正式版以主线发布页为准。

| 想先试什么 | 打开方式 |
| --- | --- |
| 创作和分享 | 打开 `outputs/ThinkBeyond.html`。支持飞行收集、极限躲避、点选寻宝、四款街机、三种横版闯关、剁鱼、泡泡对战，以及 2D 和 3D 互动场景。 |
| 直接玩剁鱼或泡泡对战 | 打开 `outputs/ThinkBeyond-Fish.html` 或 `outputs/ThinkBeyond-Bubble.html`。独立页从开场直接玩，编辑和发布请用创作台。 |
| 检查 3D 资源 | 打开 `outputs/ThinkBeyond-Key.html`，可离线查看钥匙模型。 |

从 Git 首次构建需要 Node.js 24、Rust、pnpm 和 WASM 编译目标。安装依赖后运行 `pnpm run build`，即可生成以上四个页面。显式指定默认路径 `node work/build.cjs outputs/ThinkBeyond.html` 也会刷新四个页面。指定其他路径时只生成创作台和同目录的钥匙预览。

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

## 经典街机游戏库

首页的「经典街机」有 4 款游戏，另有横版闯关和社区精选。打开 `outputs/ThinkBeyond.html`，点击首页「经典街机」中的封面即可试玩。「发现游戏」可按作品名或玩法搜索。四款新作使用原创角色和画面，无需联网或安装插件。

| 作品 | 玩法 | 操作 | 可直接输入的创作示例 |
| --- | --- | --- | --- |
| 青芽巡游 | 贪吃蛇 | 按方向键、WASD 或点按蛇头周围转向。边界相通，撞到自己扣一条命。 | 森林贪吃蛇，60 秒内吃到 8 颗星星 |
| 霓光碎阵 | 打砖块 | 拖动挡板或按左右键。挡板边缘会改变回球角度。 | 霓虹打砖块，50 秒内击碎 12 块砖，4 条命 |
| 潮汐图鉴 | 翻牌配对 | 先记住图案，盖牌后翻出相同的一对。配错扣一条命。 | 深海翻牌配对，45 秒内找出 6 对，6 条命，速度舒缓 |
| 云田鼹鼠 | 打地鼠 | 每轮点出两只黄帽鼹鼠，避开红刺。 | 云海打地鼠，25 秒内点中 16 只鼹鼠 |

点「作品详情」退出开场画面，再点「导出游玩页」可直接保存独立 HTML。点「二创这个版本」可在副本中改目标、时间、速度和生命。来源、署名和原版设置会保留。旧版编辑器不认识新增的玩法，请用本分支生成的 HTML 打开这些作品。

## AI 算力与管理后台

使用 Node.js 24 和下方的 Rust 构建环境，运行 `pnpm demo`，打开[演示后台](http://127.0.0.1:4174/admin)或[演示创作台](http://127.0.0.1:4174/)。本机演示使用模拟数据，不产生费用。运行 `pnpm start` 后，在[正式后台](http://127.0.0.1:4173/admin)初始化管理员。模型、账号、积分与生成记录由服务端管理，游戏继续在本机运行。

[接入算力、配置上游模型、调价及对账](server/README.md) · [创作台](http://127.0.0.1:4173/) · 服务回归命令 `pnpm run test:service`

## 运行

### 试玩 3D 密室和灯塔救援

先用本地规则和自动玩法，点击首页「3D 密室」「3D 灯塔救援」，或输入「做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去」。点「开始试玩」后，按 WASD、方向键或按住屏幕箭头移动，靠近并面向目标，按 E 或点亮起的交互按钮。

- 密室从左下角出发，先向上拾取第一把钥匙。第二把在矮墙后方，绕到墙的另一面再靠近。右下角拿到第三把后，向上到达亮起的门，再交互一次。踩到左侧绿色圆环会激活检查点，跌落后保留进度和剩余计时。
- 救援场景中同一座灯塔只计一次。点亮两座灯塔后，右上角出现救援船，靠近并交互才算获救。
- 「编辑场景」支持以 0.1 米为单位移动对象、修改目标和限时、撤销和重做。应用前校验对象间距、墙体、引用与规则。新修订完成一次拾取或点亮后方可发布。
- 勾选允许二创，发布后导出游玩页。从独立浏览器打开并二创，输入「目标改为两把」，再次试玩并发布。两个文件分别保留三把和两把的目标，副本保留来源与署名。只有选中版本引用的 GLB 会进入分享页，2D 分享页不带 GLB。

当前支持固定俯视平台和两组中文预设。自动分辨率下 3D 画面最大 960 × 540，设置里可手动选择更高分辨率。播放以 Rust 软件绘制为准，低性能设备建议选择 640 × 360。空格暂停，离开页面或长帧也会暂停。

### 3D 模型预览

首次从 Git 构建先执行 `pnpm install --frozen-lockfile`，然后 `pnpm run test:models`。打开日轮钥匙预览 `outputs/ThinkBeyond-Key.html` 即可断网旋转观察，点击正面和背面可检查齿向。Windows 准备步骤会一并打包此预览。源模型在 [work/models/build.mjs](work/models/build.mjs)，执行 `pnpm run models` 会用 Three.js 重建并回读 `work/models/generated/key-v1.glb`，再与[版本清单](work/models/catalog.json)比对。所有模型为思无界原创，以米为单位，Y 轴向上，正面朝 +Z，无外部贴图、骨骼和动画。修改模型请新增版本并保留旧版，核对后通过 `node work/models/build.mjs --update-catalog` 更新清单。

Rust 通过 sha2 校验清单摘要，支持无外部依赖、三角形无索引、变换已烘焙的 GLB 子集，按材质、法线和深度缓冲软件绘制。单个模型上限 1 MiB，独立传输，JSON 请求仍限 16 KiB。浏览器和桌面共用 WASM。Three.js 仅为建模开发依赖。

三维场景使用独立的 `version: 3`、`mode: "scene3d"` 协议，复用互动场景的计数和激活规则。角色、检查点、带矮墙的场地和四种互动模型都有版本标识。固定俯视相机覆盖整座平台，场景坐标以分米存储，物理以米计算。Rust 按 60 Hz 步进并判断朝向、距离与视线。执行 `cargo test -p weft-engine --locked spatial` 可复验通关、阻挡、检查点和重放。

新版本沿用原有的浏览器草稿存储键。部分浏览器会按本地 HTML 文件路径隔离数据。如果新页面中没有旧草稿，请在同一浏览器中从原路径打开旧文件。

有交付文件时，直接打开 `outputs/ThinkBeyond.html`。无需启动服务。可输入「做一个森林寻宝游戏，30 秒内点击 12 只萤火虫」。飞行和躲避支持拖动、方向键和 WASD，空格暂停。

### 用同一套规则做两款游戏

在首页选择「自动玩法」和「本地规则」，输入下面任一描述，或直接点「钥匙密室」「灯塔救援」示例。

| 描述 | 试玩方法 |
| --- | --- |
| 做一个森林密室。30 秒内点三把钥匙，门就打开。点门过关。第二把钥匙藏到右上角。 | 提前点门没有效果。点过的钥匙会消失，集齐后再点门。 |
| 点亮两座灯塔后出现救援船，限时 30 秒 | 灯塔点亮后留在原地，重复点击不计数。点亮两座后点击救援船。 |

在「编辑场景」拖动对象，修改外观、点击行为、达标数量或限时，再点「应用到草稿」。也可以在对话里输入「目标改为 1 个」「把第二座灯塔移到左上角」。编辑器会阻止对象重叠、引用缺失和无法达成的目标。具体操作见[场景编辑和二创演示](work/README.md#编辑互动场景)。

发布前要在创作台试玩当前版本。点选玩法需要点中至少一个目标，飞行或躲避需要使用方向键、WASD 或拖动操作。街机玩法需要给贪吃蛇转向、移动挡板、翻出一对相同的牌或点中一只鼹鼠。无需通关。应用修改、恢复版本、二创、重新打开工程或刷新页面后需要再试玩。发布只保存在本机，导出时只携带选定的公开版本和来源署名。

### 游戏开场与设置

打开作品或分享文件后，游戏默认铺满当前窗口。加载结束后点「开始游戏」才计时。创作台会保留小窗预览，点「开始试玩」后自动放大。画面保持 16∶9，互动场景会为操作按钮和计分栏留出空间，方便点按四角的对象。切出窗口或画面中断超过半秒时游戏会自动暂停。

- 点齿轮可静音、调节音效音量、切换渲染分辨率和帧率上限、显示实时帧率。打开设置会暂停当局，关闭后点「继续游戏」。按空格可以暂停或继续，按 Esc 可依次关闭设置、暂停或退出全屏。触屏点返回箭头可回到作品详情或创作台。
- 创作者在「界面设计」中选择风格、主题色、控制按钮位置、开场对齐、加载动画和打开方式。点「预览开场」查看效果，再点「应用到草稿」。发布、导出和二创保留该版本的设计。玩家的个人偏好只在本机保存。

### 桌面软件版

思无界现在也提供 Windows 桌面版。桌面版把离线界面、场景资源和 Rust/WASM 游戏引擎一起打包进应用，启动后不需要打开浏览器、访问网站或运行本地服务器。桌面工程位于 `desktop/src-tauri`，详细说明见 [desktop/README.md](desktop/README.md)。

创作台按 `Ctrl+S` 保存可编辑的 `.thinkbeyond` 工程，按 `Ctrl+O` 打开为独立草稿。工程保留版本、界面设计和来源署名。给玩家分享时，使用发布后的「导出游玩页」。桌面回归命令为 `pnpm run test:desktop`。

```sh
pnpm install --frozen-lockfile
pnpm run desktop:build
```

安装包会输出到 `target/release/bundle/nsis` 和 `target/release/bundle/msi`。Windows 构建需要 Rust、WebView2 Runtime 和 Tauri 所需的构建工具。

从代码构建需要 Rust 工具链（2024 edition）、rustup 和 Node.js。已在 Rust 1.100、Node.js 24 上验证。初次下载编译目标与依赖需要联网，生成的 HTML 可离线使用。

```sh
rustup target add wasm32-unknown-unknown
pnpm install --frozen-lockfile
pnpm run build
```

脚本使用 Cargo 锁文件编译 `weft-wasm`，把引擎、样式、脚本、五张场景图和四张街机封面嵌入 `outputs/ThinkBeyond.html`。使用默认路径时同时生成两个独立游戏和钥匙预览。指定其他路径时只写创作台和同目录的钥匙预览。源码包已附校验过的 GLB，从 Git 首次构建需要安装建模依赖。

## 代码与测试

| 目录 | 责任 |
| --- | --- |
| `crates/weft-spec` | 序列化协议、枚举与默认值，兼容原有草稿字段 |
| `crates/weft-rules` | 中文模板解析、增量修改和合法性检查 |
| `work/src/arcade.js`、`work/src/arcade-art.js`、`work/covers.cjs` | 街机游戏库、画面绘制与封面制作 |
| `crates/weft-engine` | 输入、移动、生成、碰撞、计时、经典玩法、街机、九张闯关地图、剁鱼、泡泡对战与互动场景的规则执行 |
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

`pnpm test` 会先构建离线页面并生成桌面资源，再运行 Rust 和真实内嵌引擎测试。浏览器测试依次覆盖离线创作和发布、移动端交互、规则回归、窗口布局、互动场景、3D 试玩、街机、横版闯关、剁鱼和泡泡对战。`pnpm run package` 会重新构建离线页面，在临时目录解压源码，校验 CRC，并用相同工具链重建出逐字节相同的四个 HTML 后写入 `outputs/ThinkBeyond-Source.zip`。

## 协作与范围

请参照[分支协作与 GitHub 同步](CONTRIBUTING.md#github-同步)和[主线自动发布](CONTRIBUTING.md#主线自动发布)。集成分支只同步提交。

参见 [分支和交接流程](CONTRIBUTING.md) 与 [体验及设计稿说明](work/README.md)。中文模板会拦截已知的混合要求，仍可能遗漏未识别的表述，请以预览和试玩为准。服务版模型仅支持经典的七字段玩法，互动场景需选本地规则。双人玩法使用同一台设备。联网对战和服务端作品发布尚未接入。离线二创开关只表达作者意愿。

源码包包含[引擎评估与复验方法](docs/ENGINE-BASELINE.md)、[演进路线图](docs/AI-ENGINE-PLAN.md)和 [3D 实施计划](docs/3D-ENGINE-PLAN.md)。评估记录对应文中注明的历史版本。
