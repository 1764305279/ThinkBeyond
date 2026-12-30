# 思无界 ThinkBeyond

**思无界，造万物**

用中文描述一局游戏，在电脑上改规则、试玩，再把一个 HTML 文件发给朋友。朋友可以在手机浏览器里玩，也可以在你允许时从这个版本继续创作。基础玩法离线可用，无需账号或模型服务。

## 经典街机游戏库

本分支内置 9 款作品、8 种 2D 玩法。打开 `outputs/ThinkBeyond.html`，点击首页「经典街机」中的封面即可试玩。「发现游戏」可按作品名或玩法搜索。五款街机作品使用原创角色和画面，无需联网或安装插件。

| 作品 | 玩法 | 操作 | 可直接输入的创作示例 |
| --- | --- | --- | --- |
| 珊瑚湾 | 大鱼吃小鱼 | 点按、拖动或用方向键、WASD 控制金鱼，吃掉比自己小的鱼，躲开带红色叹号的鱼。 | 大鱼吃小鱼，45 秒内吃掉 12 条鱼，3 条命 |
| 青芽巡游 | 贪吃蛇 | 按方向键、WASD 或点按蛇头周围转向。边界相通，撞到自己扣一条命。 | 森林贪吃蛇，60 秒内吃到 8 颗星星 |
| 霓光碎阵 | 打砖块 | 拖动挡板或按左右键。挡板边缘会改变回球角度。 | 霓虹打砖块，50 秒内击碎 12 块砖，4 条命 |
| 潮汐图鉴 | 翻牌配对 | 先记住图案，盖牌后翻出相同的一对。配错扣一条命。 | 深海翻牌配对，45 秒内找出 6 对，6 条命，速度舒缓 |
| 云田鼹鼠 | 打地鼠 | 每轮点出两只黄帽鼹鼠，避开红刺。 | 云海打地鼠，25 秒内点中 16 只鼹鼠 |

《珊瑚湾》开局有 3 条命。每吃一条鱼就长大一点。吃到第 3 条和第 8 条时，原先带红色叹号的两种鱼会先后变成食物。鲨鱼始终危险，会在靠近时追赶你。受伤后会出现短暂的保护泡，期间仍可吃鱼。按空格暂停，点重新开始可从头挑战。

从作品详情点「导出游玩页」可直接保存独立 HTML。点「二创这个版本」可在副本中改目标、时间、速度和生命。来源、署名和原版设置会保留。旧版编辑器不认识新增的玩法，请用本分支生成的 HTML 打开这些作品。

## 项目进度

截至 2026 年 12 月 30 日，主线已能完成从创作到二创的离线流程。要体验场景编辑、桌面工程或服务端，请选择下表对应的分支。

| 你想做什么 | 现在可以做到哪一步 | 在哪里体验 |
| --- | --- | --- |
| 用中文做一局游戏 | 飞行收集、极限躲避、点选寻宝三种 2D 模板。可修改时限、目标、生命和速度，试玩、暂停、重开或恢复旧版本。 | [主线 · main](https://github.com/1764305279/ThinkBeyond/tree/main) |
| 分享作品、保留原版 | 发布后固定当前版本，导出单文件 HTML。允许二创时，接收者可另建草稿，保留来源和署名，再次发布。 | [离线演示](https://github.com/1764305279/ThinkBeyond/blob/main/work/README.md) |
| 调整游戏界面、保存桌面工程 | 可调整开场、主题色和触控布局。Windows 版可保存、打开 `.thinkbeyond` 工程，保留版本和来源。 | [桌面版与工程文件](https://github.com/1764305279/ThinkBeyond/blob/feat/github-sync/desktop/README.md) |
| 编辑对象和触发规则 | 二维密室和灯塔已可试玩。可拖动对象、修改达标数量、撤销和重做。编辑器会检查重叠、无效引用和无法达成的目标。 | [场景编辑 · integration/scene-v2](https://github.com/1764305279/ThinkBeyond/tree/integration/scene-v2) |
| 试用模型服务与管理后台 | 已有账号、模型选择、任务、点数与对账流程。可用模拟服务验证，真实上游需要单独配置。 | [本机服务演示](https://github.com/1764305279/ThinkBeyond/blob/integration/scene-v2/server/README.md) |
| 走进 3D 场景 | 已确定 Rust 引擎和 Three.js 建模流程。可走动的密室、灯塔和 3D 离线分享仍在规划中。 | [3D 实施与验收计划](https://github.com/1764305279/ThinkBeyond/blob/feat/github-sync/docs/3D-ENGINE-PLAN.md) |

**发布范围**　目前发布记录保存在本机，分享靠导出的文件。离线二创开关表达作者意愿，无法限制文件复制。在线托管、跨设备自动同步和多人联机尚未上线。

### 用一局游戏检查创作和二创

1. 输入「做一个森林寻宝游戏，30 秒内点击 12 只萤火虫」，开始创作并试玩。
2. 发布时勾选允许二创，导出游玩页。用另一台设备或独立浏览器打开文件，检查断网后能否继续玩。
3. 选择「二创这个版本」，将目标改为 8 只，试玩后再发布。分别打开两个版本，原作仍需 12 只，二创只需 8 只，并保留原作者和来源。

### 已验证的范围

| 版本 | 本次复验 | 仍需验证 |
| --- | --- | --- |
| 主线 | Rust 测试、4 项内嵌 WASM 测试、浏览器创作与二创、模拟触屏和多种窗口宽度、源码包解压重建 | 实体手机上的触控、性能和离线文件打开体验 |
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

用浏览器打开生成的 `outputs/ThinkBeyond.html`。飞行和躲避可拖动或使用方向键、WASD，空格暂停。构建脚本把 Rust/WASM 引擎、样式、脚本和五张场景图和五张街机封面嵌入同一个文件。可向脚本传入另一个输出路径。

旧草稿仍使用原来的存储键。部分浏览器按本地文件路径隔离数据。如果改名后看不到旧稿，请先保留旧文件，用原浏览器从原路径打开并导出作品。

## 代码与测试

| 目录 | 责任 |
| --- | --- |
| `crates/weft-spec` | 序列化协议、枚举与默认值，兼容原有草稿字段 |
| `crates/weft-rules` | 中文模板解析、增量修改和合法性检查 |
| `crates/weft-engine` | 输入、移动、生成、碰撞、计时和八种玩法的胜负 |
| `crates/weft-wasm` | 同步请求、游戏实例管理和 WASM 缓冲区 |
| `work/src/bridge.js` | 编解码、调用 WASM、释放实例 |
| `work/src/core.js`、`game.js`、`app.js`、`actions.js` | 编辑器、Canvas、版本记录和游玩文件导出 |
| `work/src/arcade.js`、`work/src/arcade-art.js`、`work/src/fish-art.js`、`work/covers.cjs` | 街机游戏库、画面绘制与封面制作 |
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

`pnpm test` 包括 Rust 测试、构建和真实内嵌引擎测试。浏览器测试依次覆盖离线创作和发布、移动端交互、规则回归、窗口布局和五款街机作品的试玩、分享与二创。打包从临时目录解压源码，校验 CRC，并用相同工具链重建出逐字节相同的 HTML 后写入 `outputs/ThinkBeyond-Source.zip`。

## 协作与范围

参见 [分支与协作约定](CONTRIBUTING.md)、[操作演示](work/README.md) 和 [GitHub 同步设置](https://github.com/1764305279/ThinkBeyond/blob/feat/github-sync/CONTRIBUTING.md)。主线使用本地中文模板识别指令。Rust 负责规则和模拟，浏览器通过 WASM 调用引擎，JavaScript 负责编辑器、输入和 Canvas 绘制。
