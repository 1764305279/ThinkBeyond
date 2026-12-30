# 思无界 ThinkBeyond

思无界，造万物

在浏览器里用中文描述一局游戏，试玩、调整并导出可二创的离线 HTML。Rust 负责规则与模拟，JavaScript 负责编辑器、输入和 Canvas 绘制。短语识别使用本地模板，草稿和本机发布记录保存在当前浏览器。服务版可将选定版本送审，通过后用链接分享。

## 作品审核

运行 `pnpm demo` 可在本机用模拟账号走完整个流程。演示数据重启后清空，本机草稿和离线文件保留。

1. 在[演示创作台](http://127.0.0.1:4174/)登录，创作并试玩一局，发布到本机。点「提交在线审核」，核对公开署名和版本后确认。也可在「我的作品 → 发布记录」打开旧版本送审。
2. 打开[后台的作品审核](http://127.0.0.1:4174/admin#reviews)，选择「审核」，核对名称、简介、署名、来源和二创许可，点「试玩送审版本」检查玩法。选择通过或退回，退回时填写修改建议。
3. 回到「我的作品 → 审核记录」刷新。通过后可复制固定链接。退回后按意见修改，重新试玩、发布新版本并送审。作者可撤回待审或已通过的版本。
4. 玩家退出全屏后可在详情页举报。管理员筛选「有待处理举报」，查看说明并处理。下架时填写原因，原链接立即停止提供该版本。

正式服务用独立的创作者和管理员账号。默认服务只在本机监听，跨设备访问需部署可达的服务。审核只控制服务端分享链接，不影响离线使用，也不能收回已下载的文件。详见[审核范围与接口](server/README.md#作品审核与分享)。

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

发布前要在创作台试玩当前版本。点选玩法需要点中至少一个目标，飞行或躲避需要使用方向键、WASD 或拖动操作。无需通关。应用修改、恢复版本、二创、重新打开工程或刷新页面后需要再试玩。发布默认保存在本机，导出时只携带选定的公开版本和来源署名。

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

参见 [分支和交接流程](CONTRIBUTING.md) 与 [体验及设计稿说明](work/README.md)。本地支持飞行收集、极限躲避、点选寻宝和带一个计数条件的互动场景。中文模板会拦截已知的混合要求，仍可能遗漏未识别的表述，请以预览和试玩为准。服务版模型仅支持经典的七字段玩法，互动场景需选本地规则。多人联机尚未接入。离线二创开关只表达作者意愿。

源码包包含[引擎评估与复验方法](docs/ENGINE-BASELINE.md)、[演进路线图](docs/AI-ENGINE-PLAN.md)和 [3D 技术验证计划](docs/3D-VALIDATION.md)。评估记录对应文中注明的历史版本，3D 仍在规划阶段。
