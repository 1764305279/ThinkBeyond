# 思无界 ThinkBeyond

思无界，造万物

## 打开与重建

先按下方步骤构建，再用桌面浏览器打开 `outputs/ThinkBeyond.html`。它内嵌了所需的脚本和图片，不依赖外部接口。若浏览器限制本地存储，请导出已发布的游玩文件，离开页面可能丢失草稿。

解压后从项目根目录执行以下命令。核心构建需要 Rust 与 Node.js，完整环境和测试命令见[根目录说明](../README.md)。

```sh
rustup target add wasm32-unknown-unknown
node work/build.cjs
```

## 走一遍完整演示

1. 在首页输入“驾驶纸飞机飞过云海，45 秒内收集 10 颗星星，给我 3 条命”，点击“开始创作”。
2. 在创作台输入“把星星换成信封，目标改为 8 封信”。点击开始试玩，用方向键或拖动移动，空格暂停。也可以通过参数调节修改或在版本记录中恢复。
3. 在标题处改名。试玩后点击发布，填写简介，主动勾选“允许其他玩家二创”，确认内容后提交至本机发现页。
4. 从成功弹窗导出游玩页。将文件交给测试对象，用另一浏览器打开。游玩后选择“二创这个版本”，输入“森林里点击 12 只萤火虫，限时 30 秒”。进入创作台即可看到来源。
5. 用点选操作试玩新版本，再发布。原作不受影响。发现页中的《深蓝回声》可查看仅游玩状态。

## 边界

- 这是用于产品验证的离线交互原型。模型行为用有限中文规则模拟，未识别部分可能被忽略，应以画面与参数为准。
- 账号、审核、跨设备同步、真实推荐和远程托管为后续工程。演示的作者与数据均为虚构。导出文件是独立副本，不与本机原作同步。
- 仅游玩开关用于演示流程，不能给离线文件提供访问控制。正式版需在服务端校验发布与二创权限。
- 草稿与记录在当前浏览器中保存，分享文件只携带所选发布快照、署名与内置示例资源。关闭存储或更改文件路径可能影响恢复。
- 这批素材为原型用途。正式上线前应完成品牌及资源使用范围复核。

## 文件结构

| 位置 | 用途 |
| --- | --- |
| work/src/index.html、style.css、studio.css | HTML 框架、视觉样式、响应式规则 |
| crates/weft-spec、weft-rules、weft-engine | 配置协议、中文解析、规则校验、碰撞和结算 |
| crates/weft-wasm、work/src/bridge.js | Rust 与浏览器的同步接口 |
| work/src/core.js、game.js | 虚构样例、Canvas 绘制、键盘与触摸输入 |
| work/src/app.js、actions.js | 页面、交互、版本与发布快照、独立游玩页导出 |
| work/art/ | hero、sky、neon、wood、sea 共五张 WebP 场景及打包时生成的品牌矢量文件 |
| work/src/prompts.md | 使用内置 image_gen 生成原创场景的完整提示词 |
| work/review.html | 生成后的 22 页原始产品评审稿，保留其同级资源文件夹。当前实现架构以根目录说明为准 |
| work/src/paper.css、四个 .cjs 章节 | 评审稿版式与文案源文件 |
| work/shots/ | 运行浏览器测试后生成的桌面和手机视口截图 |
| work/check.cjs、edge.cjs、layout.cjs | 端到端测试、中文规则和触控测试、布局检查 |

## 开发验证

交付时以 Windows 无头 Edge 和浏览器模拟触屏完成验证。23 条中文请求与边界用例、14 个窗口宽度、草稿恢复、发布快照、独立导出、换身份二创、手机点击成功与失败结算均已测试。尚未做实体手机、并发服务器与真实模型评测。

复测和生成评审稿前运行 `pnpm install --frozen-lockfile`。脚本可通过 EDGE_PATH 选择本机浏览器程序。测试入口按项目目录查找 outputs/ThinkBeyond.html。生成 PDF 还需 Python 和 pypdf。

```sh
node work/build.cjs outputs/ThinkBeyond.html
node work/check.cjs
node work/edge.cjs
node work/layout.cjs
node work/board.cjs outputs/ThinkBeyond-UI.png
node work/book.cjs work/plan-raw.pdf
python work/normalize.py
```

最后一步使用 pypdf 修正某些中文字体导出时的部首映射，写入 outputs/ThinkBeyond-Plan.pdf。重建评审稿会更新 work/review.html，如直接编辑该 HTML 请先保留副本。

## 摸鱼还要打卡？

在项目根目录运行 `node work/build.cjs`，打开 `outputs/ThinkBeyond-Dive.html`。游戏所需的像素画、脚本与引擎都在这一个文件里，可以离线玩。

1. **抓鱼。** 用 WASD 或方向键游动，按住 J 自动瞄准黄框内的鱼。按住鼠标左键可优先选择离指针近的目标。手机左手拖摇杆，右手按搋子。深海鱼要多命中几次，鱼篓装满后不能再抓。
2. **保住氧气。** 按空格或点双箭头冲刺，冲刺期间能避开水母和墨汁。碰到绿十字补 14 秒氧气，碰宝箱拿 35 币。按 P、Esc 或右上角暂停。切出窗口会自动暂停潜水。
3. **上岸。** 一直向上游，任何位置都能出水。点「撒料开卖！」或按空格，金色区给鱼价加五成，绿色区加四分之一。宝箱按原价结算。每次成功出摊都会更换双倍收购的鱼。
4. **升级。** 用收入升级氧气瓶、鱼篓或搋子。下潜到约 70 至 85 米，在海域中部寻找甲方大王鱿。注意躲开它的扇形墨汁，把它带回去卖掉即可点亮图鉴。九种鱼都能反复捕捞。

缺氧获救或主动放弃只损失当次未售出的渔获和宝箱。成交和购买装备时自动保存到当前浏览器，文件改名、换设备或清理浏览器数据可能看不到旧进度。禁用本地存储时仅在本页保留进度。

引擎在 `crates/weft-engine/src/dive.rs`，界面与原创像素绘制在 `work/dive/`。执行 `pnpm test` 后，可用 `node --test work/dive/browser.test.cjs` 单独复验键鼠、模拟多指、旋转、暂停、救援和存档。运行 `pnpm run package` 同时核对两个离线页面能从源码包逐字节重建。
