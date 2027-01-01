# 思无界 · 夜幕台球

用支持 WebGL 2 和 gzip 解压的新版 Edge 或 Chrome 打开 `outputs/ThinkBeyond-Billiards.html`，直接点「出杆」就能开球。只需这一个文件，可以断网游玩。初始为人机对战，点「本地双人」可在同一台设备上轮流击球。刷新页面会重新开局。

## 怎么打

- 第一人称下，左右拖动瞄准，上下拖动抬高或降低视线。切换到俯视后，点球桌就能选定方向。开球后镜头会自动俯视球路，轮到你时恢复所选视角。
- 白线表示预计的第一段球路。金色显示目标球方向，浅青色显示母球可能的走向，红色表示先碰该球会犯规。辅助线只提示方向，实际行程受力度、摩擦、加塞和后续碰撞影响。
- 拖动击打点的红点。高杆跟进，低杆回拉，左右加塞能改变碰库反弹。点杆法文字恢复中杆，再拖动力度条出杆。
- 键盘可用 ← → 瞄准、↑ ↓ 调力度，按住 Shift 微调。V 切视角，C 恢复中杆，空格出杆，P 暂停或继续。打开玩法说明也会暂停比赛。

本作使用休闲八球规则。第一颗合法进袋的彩球决定分组，开球也能定组。1–7 号为全色，9–15 号为花色。合法打进本组球可以继续击球。未进本组球、未碰球、先碰错球或白球落袋均换手，白球落袋会自动复位。清完本组后，须另出一杆合法打进黑八才算获胜。提前打进黑八，或打进黑八的同时犯规，均判负。

## 编辑和重建

准备支持 2024 edition 的 Rust、rustup、Node.js 24 和 pnpm。在仓库或源码包根目录执行以下命令。

```sh
rustup target add wasm32-unknown-unknown
pnpm install --frozen-lockfile
node work/billiards/build.cjs
cargo test --locked -p weft-billiards -p weft-model
node --test work/billiards/browser.test.cjs
```

- `crates/weft-billiards/src/game.rs` 负责碰撞、旋转、击球预测、电脑决策和判胜。每秒模拟 120 步，每步分四次求解。
- `crates/weft-billiards/src/player.rs` 处理输入、相机、球杆动画与绘制指令。`club.vert` 和 `club.frag` 随 Rust 编入 WASM。页面以 `gpu.js` 提交 WebGL 命令，`app.js` 负责平台事件、界面及合成碰撞音效。
- 修改 `work/billiards/models.mjs` 后执行 `node work/billiards/models.mjs`，会用 Three.js 导出并回读 `outputs/billiards/club.glb`，再以原生 Rust 复验。资源清单为同目录 `manifest.json`。模型采用米制、Y 轴向上，六个节点分别表示地面、台呢、球桌、房间、球杆和共享球体。号码和花色由引擎按球号绘制，单独查看模型时只会看到白色球体。
- 完整构建会重做模型，并用即将嵌入页面的 WASM 校验加载。浏览器测试需本机有 Edge、Chrome 或 Playwright Chromium。执行 `node work/billiards/package.cjs` 可生成独立源码包并验证解压重建。
