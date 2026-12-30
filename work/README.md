# 思无界 ThinkBeyond

思无界，造万物

## 打开与重建

见[三端使用与验收](../docs/CLIENTS.md)和[构建命令](../README.md)。

## 走一遍完整演示

1. 在 PC 输入「做一个森林寻宝游戏，30 秒内点击 12 只萤火虫」，操作一次并发布，选择允许二创。
2. 点「导出作品详情」。在网页检查目标与署名，用安卓客户端打开同一份文件游玩。
3. 在 PC 用「打开作品」读取原作，二创改为 8 只，再次试玩发布，分别检查两份文件。

## 手机试玩与真机复验

运行 `pnpm run test:mobile` 复测安卓播放器触屏操作和 PC 触摸屏的版本流程。实体安卓设备验收见[三端使用与验收](../docs/CLIENTS.md)。

## 编辑互动场景

1. 在首页点击「钥匙密室」，保持自动玩法，点「开始创作」。切换到「编辑场景」，拖动第二把钥匙，或在对象列表中选中它后用方向键移动。方向键每次移动 1 像素，按住 Shift 每次移动 10 像素。`Ctrl+Z` 撤销，`Ctrl+Y` 重做，当前编辑窗口最多保留 64 步。
2. 场景有 1 至 11 个目标和 1 个终点。目标点击后可以消失或点亮，终点开局时可以显示或隐藏。中心间距至少 88 像素。可以添加、删除目标或更换图形，终点始终保留。将达标数量改为 2，点「应用到草稿」生成新版本。点取消会丢弃本次窗口内的修改。
3. 试玩时先点锁住的门，再点两把不同的钥匙。看到「点击大门」后，点门过关。重开会恢复初始状态。长时间中断会自动暂停。换用「灯塔救援」后，目标会点亮并留在原地，救援船达标后才出现。
4. 发布时允许二创，导出后在 PC 端用「打开作品」导入。选「二创这个版本」，输入「目标改为 1 个」。试玩并再次发布，分别打开两份文件，核对原作仍需两个目标，副本保留原作者署名。

也可以直接把密室改成救援游戏。在「编辑场景」把背景改为深海，删除第三把钥匙，把另外两把的外观改成灯塔，点击后选择「点亮并保留」。选中大门，把外观改成救援船，开局状态选「隐藏」，确认达标数量为 2。应用后点亮两座灯塔，再点船通关。可以从版本记录恢复原密室。

只打开游戏、点击空白处或点击未解锁的终点都不计入试玩。每次新增草稿版本都要重新操作，试玩记录仅保留在当前页面。场景可以用对话修改主题、限时、目标数量和指定钥匙或灯塔的位置。无法识别的场景指令不会写入草稿。

## 设计游戏界面

在创作台选择「界面设计」，调整后可直接看预览。试试「像素」「日光黄」「左下」「靠右」「跳动方块」，点「预览开场」。点返回箭头回到编辑器，选择「应用到草稿」会新增一个可以恢复的版本。切换页签前先应用想保留的修改。希望在作品详情内游玩时，可把「进入游戏时」改成「嵌入页面」。作品详情的全屏按钮仍然可用。

玩家在开场或游玩时都能点齿轮。默认音量 60%，开始、拾取、受伤和结算时有音效。默认自动匹配渲染分辨率，也可选择 360p、540p、720p、1080p。帧率上限默认 60 FPS，可改成 30、120 或跟随屏幕。开启实时帧率可以查看实际绘制速度。浏览器禁止本机存储时，设置只在当前页面生效。

开发者可在 `src/experience.js` 的 `designDefaults` 和 `designOptions` 调整预设，在 `src/play.css` 的 `data-skin`、`data-tone`、`data-dock`、`data-align` 规则修改样式和布局，在 `src/game.js` 的 `loadScene` 修改加载动画。若新增设计选项，同步更新桌面工程的 `Design::is_valid`。旧草稿缺少 `ui` 时使用默认设计，规则继续使用 960 × 540 逻辑坐标。更换品牌图标只需编辑 `art/ThinkBeyond.svg`，然后重新构建网页和桌面资源。

## 边界

- 这是用于产品验证的离线交互原型。模型行为用有限中文规则模拟，未识别部分可能被忽略，应以画面与参数为准。
- 账号、审核、跨设备同步、真实推荐和远程托管为后续工程。演示的作者与数据均为虚构。导出文件是独立副本，不与本机原作同步。
- 仅游玩开关用于演示流程，不能给离线文件提供访问控制。正式版需在服务端校验发布与二创权限。
- 草稿与发布记录保存在 PC 客户端。导出详情只携带所选公开版本和对应封面。
- 这批素材为原型用途。正式上线前应完成品牌及资源使用范围复核。

## 文件结构

| 位置 | 用途 |
| --- | --- |
| work/src/index.html、style.css、studio.css | HTML 框架、视觉样式、响应式规则 |
| crates/weft-spec、weft-rules、weft-engine | 配置协议、中文解析、规则校验、碰撞和结算 |
| crates/weft-wasm、work/src/bridge.js | Rust 与浏览器的同步接口 |
| work/src/core.js、catalog.js、game.js | 虚构样例、Canvas 绘制、游戏开场、键盘与触摸输入 |
| work/src/experience.js、play.css | 游戏界面设计、动画、音效和设备偏好 |
| work/src/app.js、actions.js | 页面、交互、版本与发布快照、独立游玩页导出 |
| work/src/scenes.js、scene-editor.js、scene-editor.css | 互动场景的中文模板、画面与编辑器 |
| work/art/ | hero、sky、neon、wood、sea 共五张 WebP 场景及品牌矢量文件 |
| work/src/prompts.md | 使用内置 image_gen 生成原创场景的完整提示词 |
| work/review.html | 生成后的 22 页原始产品评审稿，保留其同级资源文件夹。当前实现架构以根目录说明为准 |
| work/src/paper.css、四个 .cjs 章节 | 评审稿版式与文案源文件 |
| work/shots/ | 运行浏览器测试后生成的桌面和手机视口截图 |
| work/check.cjs、edge.cjs、layout.cjs、player.test.cjs、scene-editor.test.cjs | 创作分享流程、中文规则、场景编辑、触控、游戏设置和布局检查 |

## 开发验证

交付时以 Windows 无头 Edge 和浏览器模拟触屏完成验证。23 条中文请求与边界用例、14 个窗口宽度、草稿恢复、发布快照、独立导出、换身份二创、手机点击成功与失败结算均已测试。尚未做实体手机、并发服务器与真实模型评测。

复测和生成评审稿前运行 `pnpm install --frozen-lockfile`。脚本可通过 EDGE_PATH 选择本机浏览器程序。测试入口按项目目录查找 outputs/ThinkBeyond.html。生成 PDF 还需 Python 和 pypdf。

```sh
node work/build.cjs outputs/ThinkBeyond.html
node work/check.cjs
node work/edge.cjs
node work/layout.cjs
node --test work/player.test.cjs work/scene-editor.test.cjs
node work/board.cjs outputs/ThinkBeyond-UI.png
node work/book.cjs work/plan-raw.pdf
python work/normalize.py
```

最后一步使用 pypdf 修正某些中文字体导出时的部首映射，写入 outputs/ThinkBeyond-Plan.pdf。重建评审稿会更新 work/review.html，如直接编辑该 HTML 请先保留副本。
