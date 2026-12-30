# 思无界 ThinkBeyond

**思无界，造万物**

思无界是一款让创作者和玩家使用同一个客户端的游戏创作平台。创作者用中文描述游戏，在创作台摆放物件、挑选模型、调规则并试玩。玩家在「发现游戏」中打开作品。作者允许二创时，玩家可以保留署名，做出自己的版本。

**当前开发版面向 Windows，支持单人离线游玩。** 本机发现页展示示例、自己的发布版和已导入的游戏。在线作品目录、跨设备同步、移动客户端和多人联机仍在规划中。此分支的构建与 GitHub 主线正式版分开。

## 开始使用

在安装了 WebView2 的 Windows 电脑上运行思无界。直接点击「发现游戏」里的作品，或选择「导入游戏」打开朋友分享的 `.tbgame` 文件。点击「开始游戏」进入原生游戏窗口，按空格暂停或继续，R 重开，Esc 返回作品详情。游戏运行无需浏览器、账号或本地服务器。

| 想做什么 | 在应用里怎么做 |
| --- | --- |
| 创作 | 首页输入「森林里点击 12 只萤火虫，限时 30 秒」，点「开始创作」。可以改成飞行收集、极限躲避、点选寻宝或使用场景模板。 |
| 备份完整工程 | 在创作台按 Ctrl+S 保存 `.thinkbeyond`。Ctrl+O 会在新草稿中打开，不覆盖旧工程。文件保留修订、界面设计与来源。 |
| 固定一个版本 | 在当前修订实际完成一次有效操作，退出试玩并发布。修改草稿、恢复版本、重新打开或二创后需要再次试玩。 |
| 分享给玩家 | 发布后选择「分享游戏包」。`.tbgame` 只带选中的公开版本和所需内置资源的版本引用。接收者需要安装包含这些资源的思无界。 |
| 二创 | 在详情中点「二创这个版本」，把 12 只改成 8 只，试玩并发布。新作品有独立 ID，保留作者和来源，原作不变。离线许可表达作者意愿，无法强制限制文件复制。 |

### 试玩 3D 密室和灯塔救援

1. 选择「本地规则」和「自动玩法」，点「3D 密室」或输入「做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去」。
2. 点「编辑场景」，选中第一把钥匙，在「模型资源」中选择「星芒钥匙」。检查场地预览，可撤销、重做，确认后应用到草稿。换外观会保留物件 ID 和交互规则。
3. 开始试玩。按 WASD 或方向键移动，靠近并面向物件按 E，集齐后与门交互。试试从墙后拾取、走出平台、返回检查点和暂停重开。第二个预设「3D 灯塔救援」需要点亮两座灯塔，再靠近救援船交互。
4. 发布并允许二创，在另一份客户端数据中导入游戏包。把达标数量改为 2，试玩并再次发布。打开原作和二创核对目标、模型和署名。

### 用同一套规则做两款游戏

选择「钥匙密室」或「灯塔救援」可制作二维互动场景。点选目标后再点终点，操作详见[场景编辑](work/README.md#编辑互动场景)。三维场景采用固定俯视相机和分米坐标，Rust 将位置、距离和遮挡转成对象交互。两类场景共享计数、激活、计时和胜负规则。

## 客户端和资源

| 位置 | 用途 |
| --- | --- |
| `desktop/src-tauri/src/player.rs`、`window.rs` | Windows 原生播放器。直接调用 Rust 引擎，处理键鼠、暂停、恢复和重开，通过 GDI 显示画面。 |
| `crates/weft-engine`、`weft-spec`、`weft-rules` | 规则与场景协议、模板、碰撞、移动、3D 模型加载和软件绘制。 |
| `work/src/native.js`、`desktop.js` | Tauri 创作界面、作品库、文件选择和启动卡片。WebView2 承载编辑器，静态场景预览通过 WASM 复用 Rust。 |
| `work/models/build.mjs`、`catalog.json` | Three.js 资源制作、GLB 导出和回读校验。客户端按 ID 和版本加载内置资产。 |
| `desktop/src-tauri/src/project.rs`、`publication.rs` | 区分工程与游戏包。按协议限制体积并校验数据，拒绝把对话、账号或任意脚本当作作品加载。 |

三维资产由开发者用 Three.js 制作。可编辑源码在 [build.mjs](work/models/build.mjs)，运行 `pnpm run models` 可重建八个自包含 GLB，输出在 `work/models/generated/`。每次构建检查几何、尺寸、材质与内容摘要。现有资源是静态网格，尚不支持任意外部模型、贴图动画或在应用内直接编写建模脚本。详见[引擎与资源计划](docs/3D-ENGINE-PLAN.md)。

## 代码与测试

准备 Node.js 24、pnpm、支持 Rust 2024 edition 的工具链、Windows C++ 构建工具和 WebView2。初次安装依赖和打包工具可能需要联网。

```sh
pnpm install --frozen-lockfile
rustup target add wasm32-unknown-unknown
pnpm run models
pnpm run desktop:dev
```

生成安装包运行 `pnpm run desktop:build`。产物位于 `target/release/bundle/nsis/` 和 `target/release/bundle/msi/`。可执行文件位于 `target/release/thinkbeyond-desktop.exe`。参见[桌面说明](desktop/README.md)。

```sh
pnpm test
pnpm run test:desktop
cargo fmt --all --check
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo clippy -p weft-wasm --locked --target wasm32-unknown-unknown -- -D warnings
pnpm run test:browser
pnpm run package
```

`pnpm test` 准备图标、原生资源和旧版兼容测试页。单独跑 Cargo 前先执行 `pnpm run desktop:prepare`。桌面回归包含隐藏原生窗口的实际输入与绘制，以及模拟文件选择和命令返回值的界面测试。后者需要 Edge、Chrome 或 `pnpm exec playwright install chromium`。

## 兼容和可选服务

已有 HTML 作品继续用原浏览器和原路径打开。`pnpm run build`、`pnpm run test:browser` 和源码包的页面重建检查用于旧版兼容。网页草稿不会自动迁入桌面应用。应用内发布使用游戏包，不把网页当作可执行的玩家内容。

[可选服务](server/README.md)管理账号、模型接入、任务和点数。`pnpm demo` 启动模拟服务和网页测试界面，`pnpm run test:service` 做服务回归。桌面版的离线创作和游玩不依赖这些服务。

[协作约定](CONTRIBUTING.md) · [产品与引擎路线](docs/AI-ENGINE-PLAN.md) · [原生验收](docs/3D-VALIDATION.md) · [历史引擎评估](docs/ENGINE-BASELINE.md)
