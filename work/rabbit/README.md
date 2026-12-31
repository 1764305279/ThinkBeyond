# 兔子快跑！谁把我挂上外卖了？

微辣显眼包、溏心打工兔和香菜战神误上外卖菜单。选一只，跑过薯条蹦迪厅、汽水发射站和甜圈大乱斗，冲过终点取消订单。

## 开玩

在思无界首页的「独立游戏」进入，或用支持 WebGL 2 的浏览器直接打开 `outputs/ThinkBeyond-Rabbit.html`。只需分享这一个文件。单人离线闯关，进度和装扮记在当前浏览器。禁用本地存储时仍可在这一局里继续解锁。独立游戏没有编辑器的版本发布和二创入口。

- 点击兔子下方的左右箭头换装。点关卡名能重玩已经解锁的关卡。
- ← → 或 A D 换道。↑、W 或空格起跳。↓ 或 S 滑铲，空中按下会快速落地。P 或 Esc 暂停，失去焦点也会暂停。
- 手机向相应方向轻扫或点底部按钮。红色矮栏和滚杆要跳，紫门要滑，红叉高墙和横移拳套要换道。踩绿垫可自动飞过整排高墙。
- 每关三颗心。捡满 8 根萝卜会自动进入无敌冲刺，顺带吸取三道萝卜。到达终点、全程无伤、收集至少 12 根各得一星。每关保留单次最高星数。

## 从源码重建

在仓库根目录运行以下命令。需要 Node.js 24、Rust 和 pnpm，复用仓库锁定的依赖。

```sh
rustup target add wasm32-unknown-unknown
pnpm install --frozen-lockfile
node work/rabbit/models.mjs
node work/rabbit/build.cjs
cargo test --locked -p weft-rabbit
node --test work/rabbit/browser.test.cjs
```

[建模源码](models.mjs) 用 Three.js 构造原创网格，烘焙位置、法线和顶点色，导出 `outputs/rabbit-party-v1.glb`，重新导入后核对索引、坐标、朝向、材质和包围盒。角色用刚性部件组合，无贴图、骨骼或内置动画。修改模型时同步更新版本和文件名，执行 `node work/rabbit/models.mjs --update` 更新[资源清单](catalog.json)，再按上面步骤复验。

[独立 Rust 模块](../../crates/weft-rabbit/src/lib.rs) 校验 GLB，处理每秒 60 步模拟、角色姿态、相机、着色器和绘制指令。浏览器提供 WebGL 2 接口、按键和触屏事件、界面、存储及合成音效。模型与专用 WASM 仅内嵌于本游戏，普通创作页无需加载。浏览器回归使用录制的固定输入，覆盖三关、失败、重开、存档及触控。
