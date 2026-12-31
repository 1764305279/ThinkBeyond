# 思无界 ThinkBeyond

思无界，造万物

在浏览器里用中文描述一局 2D 或 3D 游戏，试玩、调整并导出可二创的离线 HTML。Rust 负责规则、模拟和 3D 渲染，JavaScript 负责编辑器、平台事件和 2D Canvas 绘制。短语识别使用本地模板，发布与草稿保存在本机。

## AI 算力与管理后台

使用 Node.js 24 和下方的 Rust 构建环境，运行 `pnpm demo`，打开[演示后台](http://127.0.0.1:4174/admin)或[演示创作台](http://127.0.0.1:4174/)。本机演示使用模拟数据，不产生费用。运行 `pnpm start` 后，在[正式后台](http://127.0.0.1:4173/admin)初始化管理员。模型、账号、积分与生成记录由服务端管理，游戏继续在本机运行。

[接入算力、配置上游模型、调价及对账](server/README.md) · [创作台](http://127.0.0.1:4173/) · 服务回归命令 `pnpm run test:service`

## 运行

新版本沿用原有的浏览器草稿存储键。部分浏览器会按本地 HTML 文件路径隔离数据。如果新页面中没有旧草稿，请在同一浏览器中从原路径打开旧文件。

有交付文件时，直接打开 [outputs/ThinkBeyond.html](outputs/ThinkBeyond.html)。无需启动服务。可输入「做一个森林寻宝游戏，30 秒内点击 12 只萤火虫」。飞行和躲避支持拖动、方向键和 WASD，空格暂停。

### 3D 赛车《逐风环线》

双击打开[《逐风环线》离线游玩页](outputs/racing/ThinkBeyond-Racing.html)，选择赛车与赛道，点「开始比赛」。分享时只需这个 HTML 文件。请使用支持 WebGL 2 的浏览器并开启图形加速。

单人闯关时与三辆电脑车比赛。在晴湾海岸跑一圈进入前三，解锁落日峡谷。在峡谷跑一圈进入前二，解锁霓虹之城。最后跑两圈夺冠即可通关。进度尽量保存在当前浏览器中，移动文件或清理浏览器数据可能影响读取。双人对战开放全部赛道，先后点 1P、2P 独立选车，一圈定胜负。

| 操作 | 单人或 1P | 2P |
| --- | --- | --- |
| 油门 / 刹车 | W / S | ↑ / ↓ |
| 左转 / 右转 | A / D | ← / → |
| 漂移 / 氮气 | 左 Shift / 空格 | 右 Shift / 回车 |

单人也可用方向键。按 P 或 Esc 暂停或继续，触屏可同时按油门与转向键。起步时按住油门和氮气，看到弯道时提前转向。高速转弯时按住漂移积攒氮气，持续半秒后松开可短暂提速。蓝色箭头也能加速。

按下方构建说明准备依赖后，运行 `pnpm run build:racing` 重建独立网页。可编辑车辆和赛道源码位于 [cars.mjs](work/racing/cars.mjs) 和 [circuits.mjs](work/racing/circuits.mjs)。Three.js 导出并回读四份 GLB，Rust 再加载校验，生成物与资源清单 `manifest.json`、路线 `routes.json` 一起保存在 `outputs/racing/`。运行 `pnpm run test:racing` 检查模拟、内嵌 WASM 回放和离线浏览器操作。

### 开发和试玩 3D 游戏

在首页选「3D 游戏开发」，点「钥匙密室」或「灯塔救援」直接创建 60 秒的第三人称关卡。也可以输入「做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去」，点「开始创作」。使用服务版输入描述时请选择「本地规则」。

| 操作 | 键盘和鼠标 | 触屏 |
| --- | --- | --- |
| 移动、冲刺 | WASD 移动，↑ ↓ 前后移动，按住 Shift 冲刺 | 左侧摇杆移动，按住「冲刺」 |
| 调整视角 | 拖动画面，或按 ← → 转向 | 在画面空白处拖动 |
| 跳跃、交互 | 空格跳跃，靠近并面向物件按 E 或 F | 点「跳跃」或右侧亮起的动作按钮 |
| 暂停、继续 | 按 P | 点暂停按钮，再点「继续游戏」 |

在密室绕过围墙，拿齐三把钥匙后靠近大门开门。在海岸点亮两座不同的灯塔，再走到出现的救援船旁登船。达标后还要与终点交互才能通关。点「编辑关卡」可移动物件、修改限时和目标、撤销修改。发布前要在当前版本中实际移动角色。详见[关卡编辑与离线二创](work/README.md#编辑和分享-3d-关卡)。

### 同屏双人对战《霓虹对决》

在首页「社区精选」点《霓虹对决》，再点「开始游戏」。两人共用一副键盘，也可以在触屏上同时按左右两组按键。空格暂停或继续。

| 角色 | 左右移动 | 跳跃 | 防御 | 近身攻击 | 能量波 |
| --- | --- | --- | --- | --- | --- |
| 1P 赤焰 | A / D | W | S | J | K |
| 2P 霜影 | ← / → | ↑ | ↓ | 1 或 O | 2 或 P |

默认每局 60 秒，每人 100 点生命值。靠近对手后按住攻击键可打出三连击。能量波冷却 2 秒，命中造成 18 点伤害。在地面按住防御可挡住近身攻击，受到的能量波伤害降至 3 点。击倒对手即获胜，超时看剩余生命值，血量相同或双方同时倒下则平局。

要自定规则，在首页点「双人对战」示例，把描述改为「做一个双人对战游戏，限时 30 秒，每人 80 点生命值」，再点「开始创作」。离线版默认使用本地规则，服务版请先选「本地规则」。在创作台可调整限时（10 至 120 秒）和双方生命值（10 至 300 点）。试玩时操作任一角色后即可发布。开启二创并导出游玩页，对方就能离线游玩、修改副本并保留原作署名。

### 在 2D 里用同一套规则做两款游戏

在首页选择「2D 游戏开发」「自动玩法」和「本地规则」，输入下面任一描述，或点「钥匙密室」「灯塔救援」示例，再点「开始创作」。

| 描述 | 试玩方法 |
| --- | --- |
| 做一个森林密室。30 秒内点三把钥匙，门就打开。点门过关。第二把钥匙藏到右上角。 | 提前点门没有效果。点过的钥匙会消失，集齐后再点门。 |
| 点亮两座灯塔后出现救援船，限时 30 秒 | 灯塔点亮后留在原地，重复点击不计数。点亮两座后点击救援船。 |

在「编辑场景」拖动对象，修改外观、点击行为、达标数量或限时，再点「应用到草稿」。也可以在对话里输入「目标改为 1 个」「把第二座灯塔移到左上角」。编辑器会阻止对象重叠、引用缺失和无法达成的目标。具体操作见[场景编辑和二创演示](work/README.md#编辑互动场景)。

发布前要在创作台试玩当前版本。点选玩法需要点中至少一个目标，飞行或躲避需要使用方向键、WASD 或拖动操作。无需通关。应用修改、恢复版本、二创、重新打开工程或刷新页面后需要再试玩。发布只保存在本机，导出时只携带选定的公开版本和来源署名。

### 游戏开场与设置

打开作品或分享文件后，游戏默认铺满当前窗口。加载结束后点「开始游戏」才计时。创作台会保留小窗预览，点「开始试玩」后自动放大。画面保持 16∶9，互动场景会为操作按钮和计分栏留出空间，方便点按四角的对象。切出窗口或画面中断超过半秒时游戏会自动暂停。

- 点齿轮可静音、调节音效音量、切换渲染分辨率和帧率上限、显示实时帧率。打开设置会暂停当局，关闭后点「继续游戏」。暂停和继续在 2D 中按空格，在 3D 中按 P。按 Esc 可依次关闭设置、暂停或退出全屏。触屏点返回箭头可回到作品详情或创作台。
- 创作者在「界面设计」中选择风格、主题色、控制按钮位置、开场对齐、加载动画和打开方式。点「预览开场」查看效果，再点「应用到草稿」。发布、导出和二创保留该版本的设计。玩家的个人偏好只在本机保存。

### 桌面软件版

思无界现在也提供 Windows 桌面版。桌面版把离线界面、场景资源和 Rust/WASM 游戏引擎一起打包进应用，启动后不需要打开浏览器、访问网站或运行本地服务器。桌面工程位于 `desktop/src-tauri`，详细说明见 [desktop/README.md](desktop/README.md)。

创作台按 `Ctrl+S` 保存可编辑的 `.thinkbeyond` 工程，按 `Ctrl+O` 打开为独立草稿。工程保留版本、界面设计和来源署名。给玩家分享时，使用发布后的「导出游玩页」。桌面回归命令为 `pnpm run test:desktop`。

```sh
pnpm install --frozen-lockfile
pnpm run desktop:build
```

安装包会输出到 `target/release/bundle/nsis` 和 `target/release/bundle/msi`。Windows 构建需要 Rust、WebView2 Runtime 和 Tauri 所需的构建工具。

### 从源码构建

从代码构建需要 Rust 工具链（2024 edition）、rustup、Node.js 和 pnpm。已在 Rust 1.100、Node.js 24 上验证。初次下载编译目标与依赖需要联网，生成的 HTML 可离线使用。

```sh
rustup target add wasm32-unknown-unknown
pnpm install --frozen-lockfile
node work/build.cjs
```

脚本按 Cargo 锁文件编译 `weft-wasm`，用 Three.js 生成并回读两个关卡的 GLB，再由 Rust 加载和绘制封面，使用 sharp 编码为 WebP。引擎、脚本、样式、场景图与关卡资源一起嵌入 `outputs/ThinkBeyond.html`。可传入第一个参数指定其他输出文件。单独重建关卡模型并用原生 Rust 复验时，运行 `node work/models/quests.mjs`。详见[模型源码与输出文件](work/README.md#重建关卡模型)。

## 代码与测试

| 目录 | 责任 |
| --- | --- |
| `crates/weft-spec` | 序列化协议、枚举与默认值，兼容原有草稿字段 |
| `crates/weft-rules` | 中文模板解析、增量修改和合法性检查 |
| `crates/weft-engine` | 输入、移动、生成、碰撞、计时、经典玩法与互动场景的规则执行 |
| `crates/weft-wasm` | 同步请求、游戏实例管理和 WASM 缓冲区 |
| `crates/weft-model`、`work/models/quests.mjs` | Rust 加载和绘制关卡，Three.js 建模、导出和回读 |
| `work/src/spatial.js`、`spatial-editor.js`、`spatial.css` | 3D 模板入口、键鼠和触屏输入、关卡编辑器 |
| `work/src/bridge.js` | 编解码、调用 WASM、释放实例 |
| `work/src/duel.js`、`duel-art.js`、`duel.css` | 同屏对战的双人输入、角色绘制、生命条和触屏按键 |
| `work/src/core.js`、`game.js`、`app.js`、`actions.js` | 编辑器、Canvas、版本记录和游玩文件导出 |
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
node --test work/wasm.test.cjs work/spatial-wasm.test.cjs
```

端到端测试和打包需要 pnpm（已验证 11.25）。可使用已安装的 Windows Edge、Chrome，或通过 `EDGE_PATH` 指定浏览器。其他平台没有可用浏览器时，先执行 `pnpm exec playwright install chromium`。

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm run test:browser
pnpm run package
```

`pnpm test` 会先构建离线页面并生成桌面资源，再运行 Rust 和真实内嵌引擎测试。浏览器测试依次覆盖离线创作和发布、移动端交互、规则回归与窗口布局。`pnpm run package` 会重新构建离线页面，在临时目录解压源码，校验 CRC，并用相同工具链重建出逐字节相同的 HTML 后写入 `outputs/ThinkBeyond-Source.zip`。

## 协作与范围

参见 [分支和交接流程](CONTRIBUTING.md) 与 [体验及设计稿说明](work/README.md)。本地支持飞行收集、极限躲避、点选寻宝、同屏双人对战、2D 互动场景和两种 3D 冒险模板。中文模板会拦截已知的混合要求，仍可能遗漏未识别的表述，请以预览和试玩为准。服务版模型仅支持经典的七字段玩法，互动场景、双人对战和 3D 冒险需选本地规则。联网对战和服务端作品发布尚未接入。离线二创开关只表达作者意愿。

源码包包含[引擎评估与复验方法](docs/ENGINE-BASELINE.md)、[演进路线图](docs/AI-ENGINE-PLAN.md)、[早期 3D 技术验证计划](docs/3D-VALIDATION.md)和 [Rust 引擎与 Three.js 模型实施计划](docs/3D-ENGINE-PLAN.md)。评估记录对应文中注明的历史版本。
