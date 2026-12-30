# 思无界 ThinkBeyond

**思无界，造万物**

用中文描述一局游戏，在电脑上改规则、试玩，再把一个 HTML 文件发给朋友。朋友可以在手机浏览器里玩，也可以在你允许时从这个版本继续创作。基础玩法离线可用，无需账号或模型服务。

## 项目进度

截至 2026 年 12 月 30 日，当前工作树已经完成离线 2D 创作、试玩、发布、导出和二创流程，并接入了 Windows 工程文件、界面设计和本机服务演示。本页的能力描述以当前工作树的源码和验证结果为准。

| 你想做什么 | 现在可以做到哪一步 | 在哪里体验 |
| --- | --- | --- |
| 用中文做一局游戏 | 飞行收集、极限躲避、点选寻宝三种 2D 模板。可修改时限、目标、生命和速度，试玩、暂停、重开或恢复旧版本。 | `outputs/ThinkBeyond.html` |
| 分享作品、保留原版 | 发布后固定当前版本，导出单文件 HTML。允许二创时，接收者可另建草稿，保留来源和署名，再次发布。 | [离线操作说明](work/README.md) |
| 调整游戏界面和玩家设置 | 可调整开场风格、主题色、控制按钮位置、加载动画和打开方式。玩家可以单独保存音量、分辨率、帧率上限和实时帧率偏好。 | [界面与设置说明](work/README.md#设计游戏界面) |
| 保存桌面工程 | Windows 桌面版可保存、打开 `.thinkbeyond` 工程，保留版本、界面设计、来源和署名。桌面回归测试已通过，安装包和实体设备仍需单独验证。 | [桌面版与工程文件](desktop/README.md) |
| 试用模型服务与管理后台 | 本机服务演示包含账号、模型目录、生成任务、点数、用量和管理页面。测试使用模拟数据和模拟上游，真实渠道需要单独配置。 | [服务版使用指南](server/README.md) |
| 编辑对象和触发规则 | 当前工作树尚未包含场景编辑器和 3D 运行时。相关 Rust 引擎、Three.js 模型和密室、灯塔验收用例仍在独立分支与计划文档中。 | [3D 实施与验收计划](docs/3D-ENGINE-PLAN.md) |

**发布范围**　离线发布记录保存在本机，分享靠导出的文件。离线二创开关表达作者意愿，无法限制文件复制。服务演示支持本机账号和生成任务，在线作品托管、跨设备自动同步、审核治理和多人联机尚未上线。

### 用一局游戏检查创作和二创

1. 输入「做一个森林寻宝游戏，30 秒内点击 12 只萤火虫」，开始创作并试玩。
2. 发布时勾选允许二创，导出游玩页。用另一台设备或独立浏览器打开文件，检查断网后能否继续玩。
3. 选择「二创这个版本」，将目标改为 8 只，试玩后再发布。分别打开两个版本，原作仍需 12 只，二创只需 8 只，并保留原作者和来源。

### 已验证的范围

| 版本 | 本次复验 | 仍需验证 |
| --- | --- | --- |
| 当前工作树 | `cargo test --workspace --locked` 通过 26 项，内嵌 WASM 测试通过 4 项。 | 实体手机上的触控、性能和离线文件打开体验 |
| 浏览器与离线交付 | `pnpm run test:browser` 通过创作、发布、触控、规则、布局和玩家设置回归。源码包通过校验、解压和逐字节重建。 | 其他浏览器和真实移动设备 |
| 服务演示 | `pnpm run test:service` 通过 9 项，覆盖后台、模型选择、账号、点数、失败恢复和模拟上游。 | 真实模型调用、生产环境计费、公开部署和多实例运行 |
| Windows 工程 | `pnpm run test:desktop` 通过 4 项 Rust 文件测试和 3 项桌面流程测试。 | 安装包启动、升级和不同 Windows 设备上的表现 |

### 接下来怎么做

1. **真实设备回归。** 在实体手机和更多浏览器上复测触控、性能、离线打开和窗口恢复，补充 Windows 安装包启动与升级验证。
2. **服务版接入。** 在不影响本地规则和离线创作的前提下，单独验证真实模型渠道、生产计费、部署备份和权限边界。
3. **场景与 3D。** 按 [3D 实施计划](docs/3D-ENGINE-PLAN.md) 先分离二维命中与共用规则，再接入 Rust 运行时和 Three.js 导入的密室、灯塔资产。
4. **兼容与二创。** 继续保证旧 2D 草稿、发布文件和二创来源可读。新增场景版本先验证目标、署名、离线资源和失败恢复，再合入当前工作树。

## 本分支使用说明

在浏览器里用中文描述一局游戏，试玩、调整并导出可二创的离线 HTML。Rust 负责规则与模拟，JavaScript 负责编辑器、输入和 Canvas 绘制。短语识别使用本地模板，所有发布与草稿都保存在当前浏览器。

## AI 算力与管理后台

使用 Node.js 24 和下方的 Rust 构建环境，运行 `pnpm demo`，打开[演示后台](http://127.0.0.1:4174/admin)或[演示创作台](http://127.0.0.1:4174/)。本机演示使用模拟数据，不产生费用。运行 `pnpm start` 后，在[本机管理后台](http://127.0.0.1:4173/admin)初始化管理员。模型、账号、积分与生成记录由服务端管理，游戏继续在本机运行。

[接入算力、配置上游模型、调价及对账](server/README.md) · [创作台](http://127.0.0.1:4173/) · 服务回归命令 `pnpm run test:service`

## 运行

新版本沿用原有的浏览器草稿存储键。部分浏览器会按本地 HTML 文件路径隔离数据。如果新页面中没有旧草稿，请在同一浏览器中从原路径打开旧文件。

有交付文件时，直接打开 `outputs/ThinkBeyond.html`。无需启动服务。可输入「做一个森林寻宝游戏，30 秒内点击 12 只萤火虫」。飞行和躲避支持拖动、方向键和 WASD，空格暂停。

### 游戏开场与设置

打开作品或分享文件后，游戏默认铺满当前窗口。加载结束后点「开始游戏」才计时。创作台会保留小窗预览，点「开始试玩」后自动放大。画面始终保持 16∶9，手机横屏能看到更大的有效游戏区。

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
| `crates/weft-engine` | 输入、移动、生成、碰撞、计时和三种玩法的胜负 |
| `crates/weft-wasm` | 同步请求、游戏实例管理和 WASM 缓冲区 |
| `work/src/bridge.js` | 编解码、调用 WASM、释放实例 |
| `work/src/core.js`、`game.js`、`app.js`、`actions.js` | 编辑器、Canvas、版本记录和游玩文件导出 |
| `work/src/experience.js`、`work/src/play.css` | 游戏界面设计、本机偏好、音效与开场样式 |
| `work/art`、`work/src/*.cjs` | 场景素材、思无界矢量图标与早期产品规划源稿 |
| `desktop/src-tauri`、`work/src/desktop.js` | Windows 桌面壳、工程保存与打开、版本和来源校验 |
| `server/`、`work/src/service.js` | 本机服务演示、模型目录、账号、点数、生成任务和管理页面 |

本地核心验证不需要浏览器。

```sh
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

`pnpm test` 包括 Rust 测试、构建和真实内嵌引擎测试。浏览器测试依次覆盖离线创作和发布、移动端交互、规则回归、窗口布局和玩家设置。桌面与服务回归需要单独运行对应命令。打包从临时目录解压源码，校验 CRC，并用相同工具链重建出逐字节相同的 HTML 后写入 `outputs/ThinkBeyond-Source.zip`。

## 协作与范围

参见 [分支和交接流程](CONTRIBUTING.md)、[体验及设计稿说明](work/README.md)、[桌面版说明](desktop/README.md) 和 [服务版说明](server/README.md)。本地原型支持飞行收集、极限躲避、点选寻宝。服务演示支持账号、上游模型适配和权限校验，真实渠道和公开部署需要额外配置。多人服务和服务端作品发布尚未接入。导出文件内嵌公开快照，离线二创选项只用于演示交互。
