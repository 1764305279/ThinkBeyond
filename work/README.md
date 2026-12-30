# 思无界 ThinkBeyond

思无界，造万物

## 打开与重建

直接用桌面浏览器打开交付的 ThinkBeyond.html。它内嵌了所需的脚本和图片，不依赖外部接口。若浏览器限制本地存储，请导出已发布的游玩文件，离开页面可能丢失草稿。

解压后从项目根目录执行以下命令。核心构建需要 Rust 与 Node.js，完整环境和测试命令见[根目录说明](../README.md)。

```sh
rustup target add wasm32-unknown-unknown
node work/build.cjs
```

当前交付包含三种离线 2D 模板、发布与二创、游戏界面设计、玩家设备设置、Windows `.thinkbeyond` 工程文件和本机服务演示。场景编辑、3D 运行时、在线作品托管和跨设备同步不属于这个构建。

## 首页选择创作模型

在首页描述游戏，点击输入框下方居中的「本地规则」切换模型。离线版免费使用本地规则，「选择云端模型」会打开服务版说明。服务版可在下拉菜单查看模型用途、每次生成的积分和可用状态。勾选标记表示当前选择，切换时会保留已输入的想法和玩法。

按方向键浏览，回车确认，Esc 收起。服务版列出超过 5 个模型时，可按名称或提供方搜索。点击「开始创作」才会提交想法。

## 走一遍完整演示

1. 在首页输入“驾驶纸飞机飞过云海，45 秒内收集 10 颗星星，给我 3 条命”，点击“开始创作”。
2. 在创作台输入“把星星换成信封，目标改为 8 封信”。点击开始试玩，用方向键或拖动移动，空格暂停。也可以通过参数调节修改或在版本记录中恢复。
3. 在标题处改名。试玩后点击发布，填写简介，主动勾选“允许其他玩家二创”，确认内容后提交至本机发现页。
4. 从成功弹窗导出游玩页。将文件交给测试对象，用另一浏览器打开。游玩后选择“二创这个版本”，输入“森林里点击 12 只萤火虫，限时 30 秒”。进入创作台即可看到来源。
5. 用点选操作试玩新版本，再发布。原作不受影响。发现页中的《深蓝回声》可查看仅游玩状态。

## 设计游戏界面

在创作台选择「界面设计」，调整后可直接看预览。试试「像素」「日光黄」「左下」「靠右」「跳动方块」，点「预览开场」。点返回箭头回到编辑器，选择「应用到草稿」会新增一个可以恢复的版本。切换页签前先应用想保留的修改。希望在作品详情内游玩时，可把「进入游戏时」改成「嵌入页面」。作品详情的全屏按钮仍然可用。

玩家在开场或游玩时都能点齿轮。默认音量 60%，开始、拾取、受伤和结算时有音效。默认自动匹配渲染分辨率，也可选择 360p、540p、720p、1080p。帧率上限默认 60 FPS，可改成 30、120 或跟随屏幕。开启实时帧率可以查看实际绘制速度。浏览器禁止本机存储时，设置只在当前页面生效。

开发者可在 `src/experience.js` 的 `designDefaults` 和 `designOptions` 调整预设，在 `src/play.css` 的 `data-skin`、`data-tone`、`data-dock`、`data-align` 规则修改样式和布局，在 `src/game.js` 的 `loadScene` 修改加载动画。若新增设计选项，同步更新桌面工程的 `Design::is_valid`。旧草稿缺少 `ui` 时使用默认设计，规则继续使用 960 × 540 逻辑坐标。更换品牌图标只需编辑 `art/ThinkBeyond.svg`，然后重新构建网页和桌面资源。

## 边界

- 这是用于产品验证的离线交互原型。模型行为用有限中文规则模拟，未识别部分可能被忽略，应以画面与参数为准。
- 服务演示包含账号、模型目录、生成任务、点数和管理页面，使用模拟数据与模拟上游。审核、跨设备同步、真实推荐和远程托管仍是后续工程。导出的文件是独立副本，不与本机原作同步。
- 仅游玩开关用于演示流程，不能给离线文件提供访问控制。正式版需在服务端校验发布与二创权限。
- 草稿与记录在当前浏览器中保存，分享文件只携带所选发布快照、署名与内置示例资源。关闭存储或更改文件路径可能影响恢复。
- 这批素材为原型用途。正式上线前应完成品牌及资源使用范围复核。

## 文件结构

| 位置 | 用途 |
| --- | --- |
| work/src/index.html、style.css、studio.css | HTML 框架、视觉样式、响应式规则 |
| crates/weft-spec、weft-rules、weft-engine | 配置协议、中文解析、规则校验、碰撞和结算 |
| crates/weft-wasm、work/src/bridge.js | Rust 与浏览器的同步接口 |
| work/src/core.js、game.js | 虚构样例、Canvas 绘制、游戏开场、键盘与触摸输入 |
| work/src/experience.js、play.css | 游戏界面设计、动画、音效和设备偏好 |
| work/src/app.js、actions.js | 页面、交互、版本与发布快照、独立游玩页导出 |
| work/art/ | hero、sky、neon、wood、sea 共五张 WebP 场景及品牌矢量文件 |
| work/src/prompts.md | 使用内置 image_gen 生成原创场景的完整提示词 |
| work/review.html | 生成后的 22 页原始产品评审稿，保留其同级资源文件夹。当前实现架构以根目录说明为准 |
| work/src/paper.css、四个 .cjs 章节 | 评审稿版式与文案源文件 |
| work/shots/ | 运行浏览器测试后生成的桌面和手机视口截图 |
| work/check.cjs、edge.cjs、layout.cjs、player.test.cjs | 创作分享流程、中文规则、触控、游戏设置和布局检查 |

## 开发验证

最近一次验证以 Windows 无头 Edge 和浏览器模拟触屏完成。23 条中文请求与边界用例、14 个窗口宽度、草稿恢复、发布快照、独立导出、换身份二创、手机点击成功与失败结算均已测试。玩家设置回归 6 项通过，服务回归 9 项通过，桌面工程回归包含 4 项 Rust 文件测试和 3 项桌面流程测试。尚未做实体手机、真实模型连通、生产部署和安装包实机评测。

复测和生成评审稿前运行 `pnpm install --frozen-lockfile`。脚本可通过 EDGE_PATH 选择本机浏览器程序。测试入口按项目目录查找 outputs/ThinkBeyond.html。生成 PDF 还需 Python 和 pypdf。

```sh
node work/build.cjs outputs/ThinkBeyond.html
node work/check.cjs
node work/edge.cjs
node work/layout.cjs
node --test work/player.test.cjs
pnpm run test:service
pnpm run test:desktop
pnpm run package
node work/board.cjs outputs/ThinkBeyond-UI.png
node work/book.cjs work/plan-raw.pdf
python work/normalize.py
```

最后一步使用 pypdf 修正某些中文字体导出时的部首映射，写入 outputs/ThinkBeyond-Plan.pdf。重建评审稿会更新 work/review.html，如直接编辑该 HTML 请先保留副本。
