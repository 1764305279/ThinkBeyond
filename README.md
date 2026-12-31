# 思无界 ThinkBeyond

**思无界，造万物**

用中文描述一局游戏，在电脑上改规则、试玩，再把一个 HTML 文件发给朋友。朋友可以在手机浏览器里玩，也可以在你允许时从这个版本继续创作。基础玩法离线可用，无需账号或模型服务。

## 手机上玩，电脑上玩

本分支的离线游戏厅收录 25 款游戏和示例。解压 `outputs/ThinkBeyond-Games.zip`，在浏览器中打开 `index.html`，按类别选择游戏。入口会显示触屏或键鼠操作提示。可以单独发送任一款游戏的 HTML，手机若无法从文件预览中启动，请用支持本地 HTML 和 WebAssembly 的浏览器打开。三款 3D 游戏还需要 WebGL 2。游玩无需联网，进度按浏览器和文件路径分开保存。

从完整 Git 仓库运行 `pnpm run build:games` 构建，运行 `pnpm run test:games` 检查。详见[设备适配与构建范围](work/README.md#手机和电脑离线游戏厅)。

## 项目进度

截至 2026 年 12 月 30 日，主线已能完成从创作到二创的离线流程。要体验场景编辑、桌面工程或服务端，请选择下表对应的分支。

| 你想做什么 | 现在可以做到哪一步 | 在哪里体验 |
| --- | --- | --- |
| 用中文做一局游戏 | 飞行收集、极限躲避、点选寻宝三种 2D 模板。可修改时限、目标、生命和速度，试玩、暂停、重开或恢复旧版本。 | [主线 · main](https://github.com/1764305279/ThinkBeyond/tree/main) |
| 从第一人称冲下雪山 | 《雪脊回响》用雪板转向，穿风环蓄能，织冰桥飞越裂谷，逃离雪崩。三条雪道可独立选择。 | [独立 3D 游戏 · feat/ski](work/README.md#雪脊回响) |
| 挥剑闯过五座浮空岛 | 《冒险王：星冠远征》二段跳攀上悬台，连斩积蓄星能，迎战五位守关者并收集 15 枚星晶。 | [独立 2D 游戏 · feat/starfall](work/README.md#冒险王星冠远征) |
| 和海鸥抢薯条 | 《豚门！起飞！》拉动弹弓，指挥三名搞怪队员空中出招，拆掉六座海滩堡垒。 | [独立 2D 游戏 · feat/capy-launch](work/README.md#豚门起飞) |
| 玩一局办公室弹幕射击 | 《鹅要下班！》三名角色、五层战斗，边躲弹幕边选强化，打败饼王总监。 | [独立 2D 游戏 · feat/overtime](work/README.md#鹅要下班) |
| 合作驾驶一架快散架的客机 | 《机长，我的咖啡呢？》支持 1–4 人同机第一人称分屏，换岗避雷、送餐、用餐车救电并降落。 | [独立 3D 游戏 · feat/cabin-crew](work/README.md#机长我的咖啡呢) |
| 点屏幕剁鱼 | 《这鱼会躲！》支持独立离线游玩。鱼会翻滚、翘尾、翘头和蹦跳。每次点击落一刀，按接触瞬间的鱼身判定。 | [剁鱼挑战 · feat/fish-chop](work/README.md#剁鱼挑战) |
| 玩横版闯关、和朋友同屏合作 | 本分支新增《风铃云阶》《霓虹险轨》《双灯渡桥》，每种玩法有三张原创地图。可直接玩、导出或用模板创作。 | [横版闯关 · feat/2d-adventures](work/README.md#横版闯关) |
| 分享作品、保留原版 | 发布后固定当前版本，导出单文件 HTML。允许二创时，接收者可另建草稿，保留来源和署名，再次发布。 | [离线演示](https://github.com/1764305279/ThinkBeyond/blob/main/work/README.md) |
| 调整游戏界面、保存桌面工程 | 可调整开场、主题色和触控布局。Windows 版可保存、打开 `.thinkbeyond` 工程，保留版本和来源。 | [桌面版与工程文件](https://github.com/1764305279/ThinkBeyond/blob/feat/github-sync/desktop/README.md) |
| 编辑对象和触发规则 | 二维密室和灯塔已可试玩。可拖动对象、修改达标数量、撤销和重做。编辑器会检查重叠、无效引用和无法达成的目标。 | [场景编辑 · integration/scene-v2](https://github.com/1764305279/ThinkBeyond/tree/integration/scene-v2) |
| 试用模型服务与管理后台 | 已有账号、模型选择、任务、点数与对账流程。可用模拟服务验证，真实上游需要单独配置。 | [本机服务演示](https://github.com/1764305279/ThinkBeyond/blob/integration/scene-v2/server/README.md) |
| 走进 3D 场景 | 已确定 Rust 引擎和 Three.js 建模流程。可走动的密室、灯塔和 3D 离线分享仍在规划中。 | [3D 实施与验收计划](https://github.com/1764305279/ThinkBeyond/blob/feat/github-sync/docs/3D-ENGINE-PLAN.md) |

**发布范围**　目前发布记录保存在本机，分享靠导出的文件。离线二创开关表达作者意愿，无法限制文件复制。在线托管、跨设备自动同步和多人联机尚未上线。

### 雪脊回响

用支持 WebGL 2 和 WebAssembly 的浏览器打开 `outputs/ThinkBeyond-Ski.html`，选择雪道，点「开始滑行」。用 **A / D** 转向，**空格** 起跳。穿过两个蓝环即可首次蓄满能量，在裂谷前约 20 米按 **E**，冰桥会顺着你的转向延伸到空中。手机用左右手分区操作，建议横屏。详见[三条雪道与织雪技巧](work/README.md#雪脊回响)。

### 冒险王：星冠远征

双击构建好的 `outputs/ThinkBeyond-Starfall.html`，点「开始冒险」。按 **A / D** 移动，按 **空格** 跳跃，空中再按一次可二段跳。按住 **J** 连斩，星能满时按 **K** 释放星爆。击败守关者后，走进右边的传送门。手机建议横屏，支持移动和出招同时操作。详见[操作、收集与存档](work/README.md#冒险王星冠远征)。

### 豚门！起飞！

双击构建好的 `outputs/ThinkBeyond-Capy.html`，向左下拖动头顶橘子的水豚，松手发射。飞行中再点一次，让橘长一屁股坐穿木架。打飞所有抢薯条的海鸥就过关。手机可横屏，竖屏也可从下方拖动区发射。详见[角色、技能与键盘操作](work/README.md#豚门起飞)。

### 鹅要下班！

构建后双击 `outputs/ThinkBeyond-Overtime.html`，选择角色，点「打卡开溜」。用 **WASD** 移动，按住 **J** 自动瞄准连射，按 **空格** 冲刺。也能按住鼠标左键指定射击方向。手机建议横屏，用左摇杆走位、右手按住开火。详见[角色与过关技巧](work/README.md#鹅要下班)。

### 飞一班云豆航空

构建后用支持 WebGL 2 的浏览器打开 `outputs/ThinkBeyond-Flight.html`。选人数、点「登机出发」，驾驶岗按 **E** 起飞。单人按 **1–4** 直达驾驶、餐车、送餐、维修岗。点单后换到送餐岗按 **E**，断电时把餐车推到机头刹停，再到维修岗合闸。降落前记得对准跑道并压低机头。详见[操作与评分](work/README.md#机长我的咖啡呢)。

这是独立的离线原型，支持同机键盘、屏幕按钮和标准手柄输入。它不接入创作台的模板、版本或二创功能。多人共享一台设备，无需服务器。

### 先玩一局剁鱼挑战

构建后直接用浏览器打开 `outputs/ThinkBeyond-Fish.html`。点鱼身落第一刀，30 秒内命中 12 刀就赢。翘头时瞄鱼尾，翘尾时瞄鱼头。鱼跃起时看准落点再出刀。支持鼠标和触屏，按空格或点右上角暂停。

想改规则，打开 `outputs/ThinkBeyond.html`，点首页「这鱼会躲！」，选择「用此模板创作」。也可以输入「剁鱼，20 秒命中 8 刀，速度慢一点」。[试玩与分享说明](work/README.md#剁鱼挑战)中介绍了独立游戏和可二创游玩页的区别。

### 玩一局横版闯关

在本分支构建后打开 `outputs/ThinkBeyond.html`。在首页「横版闯关」点封面，选择「开始游戏」。单人用 **← →** 移动、**↑** 跳跃。双人共用一台设备，青色用 **A D W**，橙色用 **← → ↑**。手机可横屏全屏，按住方向时用另一根手指点跳跃。

想做自己的版本，点「用此模板创作」，或输入「森林双人闯关，60 秒过两关，5 条命」。每局可选 1 至 3 关，整局共用倒计时和生命。关卡布局固定，横版跳跃可以更换收集物。要保留原作署名，请在游玩页选「二创这个版本」。

### 用一局游戏检查创作和二创

1. 输入「做一个森林寻宝游戏，30 秒内点击 12 只萤火虫」，开始创作并试玩。
2. 发布时勾选允许二创，导出游玩页。用另一台设备或独立浏览器打开文件，检查断网后能否继续玩。
3. 选择「二创这个版本」，将目标改为 8 只，试玩后再发布。分别打开两个版本，原作仍需 12 只，二创只需 8 只，并保留原作者和来源。

### 已验证的范围

| 版本 | 本次复验 | 仍需验证 |
| --- | --- | --- |
| 主线 | Rust 测试、4 项内嵌 WASM 测试、浏览器创作与二创、模拟触屏和多种窗口宽度、源码包解压重建 | 实体手机上的触控、性能和离线文件打开体验 |
| 雪脊回响分支 | 三关双路线无碰撞回放、离线键盘穿金环和冲线、选道、失败重开、暂停、模拟触屏与旋转 | 实体手机操作、音效与低端设备帧率 |
| 星冠远征分支 | 五关全星输入回放、离线键盘通关、封门、复活、选关存档、模拟三指操作与旋转 | 实体手机的触控、音效和本地文件存储 |
| 海岛弹射分支 | 六关三星回放、固定步长、离线浏览器操作、进度保留、模拟触屏和旋转 | 实体手机触控和音效 |
| 办公室射击分支 | 三角色五层引擎回放，离线浏览器通关、重开、暂停、模拟多点触控与旋转 | 实体手机的触控手感和音效 |
| 机组合作分支 | Rust 回放、单人三星、四人分岗通关、模拟触控、断电失败重开、换岗和分屏布局 | 实体手机、手柄和不同键盘同时按键的表现 |
| 剁鱼挑战分支 | 四种躲刀动作、同帧多刀、临界时刻、种子回放、离线单文件、模拟触屏与旋转、暂停重开和跨浏览器上下文二创 | 实体设备的触控延迟和音效 |
| 横版闯关分支 | Rust 输入回放覆盖九张地图和三档速度，6 项内嵌 WASM 测试，浏览器键盘、模拟四指触控、全屏、离线导出和二创 | 实体触屏设备、不同键盘同时按键时的表现 |
| 场景集成分支 | 7 项场景引擎测试、6 项编辑器测试、18 项服务端测试通过。服务端使用模拟数据和模拟上游。 | 真实模型调用、生产环境计费、安装包在不同 Windows 设备上的表现 |

### 接下来怎么做

1. **共用规则。** 先把二维点击命中与拾取、激活、计数和结算分开。重复拿同一把钥匙或点同一座灯塔只计一次，超时后不能继续触发。
2. **可走动的密室。** 用 Three.js 制作并复验 GLB 资产，由 Rust 加载。玩家能移动、避开障碍、集齐三把钥匙再开门。
3. **灯塔与救援船。** 复用同一套规则，点亮两座灯塔才出现救援船，靠近并登船后获胜。
4. **离线分享与兼容。** 验证二创可把三把钥匙改成两把，原作目标不变。旧 2D 草稿和发布文件仍能打开，无需加载 3D 资源。

## 在本分支本地运行

从仓库根目录执行以下命令。需要支持 Rust 2024 版的工具链、rustup、Node.js 和 pnpm，首次安装编译目标与依赖需要联网。

```sh
rustup target add wasm32-unknown-unknown
pnpm install --frozen-lockfile
node work/build.cjs
```

用浏览器打开生成的 `outputs/ThinkBeyond.html`。飞行和躲避可拖动或使用方向键、WASD，空格暂停。构建脚本把 Rust/WASM 引擎、样式、脚本和五张场景图嵌入同一个文件。可向脚本传入另一个输出路径。

旧草稿仍使用原来的存储键。部分浏览器按本地文件路径隔离数据。如果改名后看不到旧稿，请先保留旧文件，用原浏览器从原路径打开并导出作品。

## 代码与测试

| 目录 | 责任 |
| --- | --- |
| `crates/weft-spec` | 序列化协议、枚举与默认值，兼容原有草稿字段 |
| `crates/weft-rules` | 中文模板解析、增量修改和合法性检查 |
| `crates/weft-engine` | 输入、移动、生成、碰撞、计时、九张闯关地图和七种玩法的胜负 |
| `crates/weft-wasm` | 同步请求、游戏实例管理和 WASM 缓冲区 |
| `work/src/bridge.js` | 编解码、调用 WASM、释放实例 |
| `work/src/core.js`、`game.js`、`app.js`、`actions.js` | 编辑器、Canvas、版本记录和游玩文件导出 |
| `work/src/platform-art.js`、`platform-ui.js`、`platform.css` | 闯关像素画、按键和多点触控、音效与全屏布局 |
| `work/src/fish-*.js`、`fish.css`、`fish.html` | 绘制砧板、鱼和菜刀，处理交互、音效和独立游玩页布局 |
| `crates/weft-engine/src/ski.rs`、`work/ski/` | 滑雪物理、雪崩、织雪与三条雪道，Three.js 第一人称渲染与离线游玩页 |
| `crates/weft-engine/src/starfall*.rs`、`work/starfall/` | 五关地图、剑术与怪物模拟、像素画、键盘与多点触控、独立离线页 |
| `crates/weft-engine/src/capy.rs`、`capy_physics.rs`、`work/capy/` | 海岛弹射、刚体碰撞、角色技能与离线游玩页 |
| `crates/weft-engine/src/overtime.rs`、`work/overtime/` | 办公室射击、敌人寻路、强化选择、角色绘制与离线游玩页 |
| `crates/weft-engine/src/flight.rs`、`work/flight/` | 飞行与餐车模拟、分屏输入、Three.js 原创模型和离线游玩页 |
| `work/art`、`work/src/*.cjs` | 场景素材与早期产品规划源稿 |

本地核心验证不需要浏览器。构建时使用锁文件中的 Three.js 生成滑雪和机组合作单文件。源码压缩包内含相同版本的 Three.js 及其 MIT 许可。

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

`pnpm test` 包括 Rust 测试、构建和真实内嵌引擎测试。浏览器测试覆盖离线创作和发布、移动端交互、规则回归、窗口布局、剁鱼挑战、横版闯关、星冠远征、海岛弹射、办公室射击、滑雪和机组合作。构建后可单独运行 `node --test work/ski/browser.test.cjs`、 `node --test work/starfall/browser.test.cjs`、 `node --test work/capy/browser.test.cjs`、 `node --test work/overtime/browser.test.cjs`、`node --test work/flight/browser.test.cjs`、`node --test work/fish.test.cjs` 或 `node --test work/platform.test.cjs`。打包从临时目录解压源码，校验 CRC，并用相同工具链重建出逐字节相同的创作台、剁鱼、星冠远征、海岛弹射、办公室射击、滑雪和机组合作七个 HTML 后写入 `outputs/ThinkBeyond-Source.zip`。

## 协作与范围

参见 [分支与协作约定](CONTRIBUTING.md)、[操作演示](work/README.md) 和 [GitHub 同步设置](CONTRIBUTING.md#github-同步)。主线使用本地中文模板识别指令。Rust 负责规则和模拟，浏览器通过 WASM 调用引擎，JavaScript 负责编辑器、输入和 Canvas 绘制。
