# 思无界 ThinkBeyond

思无界，造万物

在浏览器里用中文描述一局游戏，试玩、调整并导出可二创的离线 HTML。Rust 负责规则与模拟，JavaScript 负责编辑器、输入和 Canvas 绘制。短语识别使用本地模板，所有发布与草稿都保存在当前浏览器。

## AI 算力与管理后台

使用 Node.js 24 和下方的 Rust 构建环境，运行 `pnpm demo`，打开[演示后台](http://127.0.0.1:4174/admin)或[演示创作台](http://127.0.0.1:4174/)。本机演示使用模拟数据，不产生费用。运行 `pnpm start` 后，在[正式后台](http://127.0.0.1:4173/admin)初始化管理员。模型、账号、积分与生成记录由服务端管理，游戏继续在本机运行。

[接入算力、配置上游模型、调价及对账](server/README.md) · [创作台](http://127.0.0.1:4173/) · 服务回归命令 `pnpm run test:service`

## 运行

新版本沿用原有的浏览器草稿存储键。部分浏览器会按本地 HTML 文件路径隔离数据。如果新页面中没有旧草稿，请在同一浏览器中从原路径打开旧文件。

有交付文件时，直接打开 [outputs/ThinkBeyond.html](outputs/ThinkBeyond.html)。无需启动服务。可输入「做一个森林寻宝游戏，30 秒内点击 12 只萤火虫」。飞行和躲避支持拖动、方向键和 WASD，空格暂停。

### 用同一套规则做两款游戏

在首页选择「自动玩法」和「本地规则」，输入下面任一描述，或直接点「钥匙密室」「灯塔救援」示例。

| 描述 | 试玩方法 |
| --- | --- |
| 做一个森林密室。30 秒内点三把钥匙，门就打开。点门过关。第二把钥匙藏到右上角。 | 提前点门没有效果。点过的钥匙会消失，集齐后再点门。 |
| 点亮两座灯塔后出现救援船，限时 30 秒 | 灯塔点亮后留在原地，重复点击不计数。点亮两座后点击救援船。 |

在「编辑场景」拖动对象，修改外观、点击行为、达标数量或限时，再点「应用到草稿」。也可以在对话里输入「目标改为 1 个」「把第二座灯塔移到左上角」。编辑器会阻止对象重叠、引用缺失和无法达成的目标。具体操作见[场景编辑和二创演示](work/README.md#编辑互动场景)。

发布前要在创作台试玩当前版本。点选玩法需要点中至少一个目标，飞行或躲避需要使用方向键、WASD 或拖动操作。无需通关。应用修改、恢复版本、二创、重新打开工程或刷新页面后需要再试玩。发布只保存在本机，导出时只携带选定的公开版本和来源署名。

### 游戏开场与设置

打开作品或分享文件后，游戏默认铺满当前窗口。加载结束后点「开始游戏」才计时。创作台会保留小窗预览，点「开始试玩」后自动放大。画面保持 16∶9，互动场景会为操作按钮和计分栏留出空间，方便点按四角的对象。切出窗口或画面中断超过半秒时游戏会自动暂停。

- 点齿轮可静音、调节音效音量、切换渲染分辨率和帧率上限、显示实时帧率。打开设置会暂停当局，关闭后点「继续游戏」。按空格可以暂停或继续，按 Esc 可依次关闭设置、暂停或退出全屏。触屏点返回箭头可回到作品详情或创作台。
- 创作者在「界面设计」中选择风格、主题色、控制按钮位置、开场对齐、加载动画和打开方式。点「预览开场」查看效果，再点「应用到草稿」。发布、导出和二创保留该版本的设计。玩家的个人偏好只在本机保存。

### 手机浏览器试玩

在「发现游戏」打开「萤火森语」可试玩 30 秒点亮 12 只萤火虫。「星屿邮差」由先按住画面的手指控制，另一根手指松开不会中断拖动。旋转手机或系统打断正在进行的拖动时，游戏会自动暂停。切到后台或离开页面也会暂停，回来后点「继续游戏」再操作。

在「发现游戏」按玩法或作者找游戏，退出全屏后点「返回」可回到原来的筛选和滚动位置。游戏详情和全屏结算页都可以收藏。「我的作品」里的「我的收藏」和「最近玩过」按发布版本保存。作者发了新版，旧收藏仍打开原来的版本。最近记录只在开局时更新，最多保留 20 个版本。

收藏与游玩记录只保存在当前浏览器的本地存档中，不随游戏文件导出。各个分享文件与创作台使用独立存档，不提供跨设备同步。部分手机系统的文件预览无法运行游戏，需使用支持 JavaScript 与 WebAssembly 的浏览器。

用 `pnpm run test:mobile` 构建并复测触控、横竖屏、暂停、大厅与离线二创。自动化使用 Chromium 触屏模拟。Android 和 iPhone 的复验步骤见[手机试玩与真机复验](work/README.md#手机试玩与真机复验)。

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
node work/build.cjs
```

脚本使用 Cargo 锁文件编译 `weft-wasm`，把引擎、样式、脚本和五张场景图嵌入 `outputs/ThinkBeyond.html`。可传入第一个参数指定其他输出文件。核心构建仅使用 Node.js 内置模块。

## 代码与测试

| 目录 | 责任 |
| --- | --- |
| `crates/weft-spec` | 序列化协议、枚举与默认值，兼容原有草稿字段 |
| `crates/weft-rules` | 中文模板解析、增量修改和合法性检查 |
| `crates/weft-engine` | 输入、移动、生成、碰撞、计时、经典玩法与互动场景的规则执行 |
| `crates/weft-wasm` | 同步请求、游戏实例管理和 WASM 缓冲区 |
| `work/src/bridge.js` | 编解码、调用 WASM、释放实例 |
| `work/src/core.js`、`game.js`、`app.js`、`actions.js` | 编辑器、Canvas、版本记录和游玩文件导出 |
| `work/src/library.js` | 本机发布目录、固定版本收藏、最近玩过与不可用版本提示 |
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
pnpm run package
```

`pnpm test` 会先构建离线页面并生成桌面资源，再运行 Rust 和真实内嵌引擎测试。浏览器测试依次覆盖离线创作和发布、移动端交互、规则回归与窗口布局。`pnpm run package` 会重新构建离线页面，在临时目录解压源码，校验 CRC，并用相同工具链重建出逐字节相同的 HTML 后写入 `outputs/ThinkBeyond-Source.zip`。

## 协作与范围

参见 [分支和交接流程](CONTRIBUTING.md) 与 [体验及设计稿说明](work/README.md)。本地支持飞行收集、极限躲避、点选寻宝和带一个计数条件的互动场景。中文模板会拦截已知的混合要求，仍可能遗漏未识别的表述，请以预览和试玩为准。服务版模型仅支持经典的七字段玩法，互动场景需选本地规则。多人服务和服务端作品发布尚未接入。离线二创开关只表达作者意愿。

源码包包含[引擎评估与复验方法](docs/ENGINE-BASELINE.md)、[演进路线图](docs/AI-ENGINE-PLAN.md)和 [3D 技术验证计划](docs/3D-VALIDATION.md)。评估记录对应文中注明的历史版本，3D 仍在规划阶段。
