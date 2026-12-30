# 境梭 WeftArc

在浏览器里用中文描述一局游戏，试玩、调整并导出可二创的离线 HTML。Rust 负责规则与模拟，JavaScript 负责编辑器、输入和 Canvas 绘制。短语识别使用本地模板，所有发布与草稿都保存在当前浏览器。

## 运行

有交付文件时，直接打开 [outputs/WeftArc.html](outputs/WeftArc.html)。无需启动服务。可输入「做一个森林寻宝游戏，30 秒内点击 12 只萤火虫」。飞行和躲避支持拖动、方向键和 WASD，空格暂停。

从代码构建需要 Rust 工具链（2024 edition）、rustup 和 Node.js。已在 Rust 1.100、Node.js 24 上验证。初次下载编译目标与依赖需要联网，生成的 HTML 可离线使用。

```sh
rustup target add wasm32-unknown-unknown
node work/build.cjs
```

脚本使用 Cargo 锁文件编译 `weft-wasm`，把引擎、样式、脚本和五张场景图嵌入 `outputs/WeftArc.html`。可传入第一个参数指定其他输出文件。核心构建仅使用 Node.js 内置模块。

## 代码与测试

| 目录 | 责任 |
| --- | --- |
| `crates/weft-spec` | 序列化协议、枚举与默认值，兼容原有草稿字段 |
| `crates/weft-rules` | 中文模板解析、增量修改和合法性检查 |
| `crates/weft-engine` | 输入、移动、生成、碰撞、计时和三种玩法的胜负 |
| `crates/weft-wasm` | 同步请求、游戏实例管理和 WASM 缓冲区 |
| `work/src/bridge.js` | 编解码、调用 WASM、释放实例 |
| `work/src/core.js`、`game.js`、`app.js`、`actions.js` | 编辑器、Canvas、版本记录和游玩文件导出 |
| `work/art`、`work/src/*.cjs` | 场景素材与早期产品规划源稿 |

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
pnpm run package
```

`pnpm test` 包括 Rust 测试、构建和真实内嵌引擎测试。浏览器测试依次覆盖离线创作和发布、移动端交互、规则回归与窗口布局。打包从临时目录解压源码，校验 CRC，并用相同工具链重建出逐字节相同的 HTML 后写入 `outputs/WeftArc-Source.zip`。

## 协作与范围

参见 [分支和交接流程](CONTRIBUTING.md) 与 [体验及设计稿说明](work/README.md)。本地原型支持飞行收集、极限躲避、点选寻宝。真实模型、账号、多人服务、服务端发布与权限校验尚未接入。导出文件内嵌公开快照，离线二创选项只用于演示交互。
