# 境梭 WeftArc

一句话，织出可玩的世界。

## 打开与重建

直接用桌面浏览器打开交付的 WeftArc.html。它内嵌了所需的脚本和图片，不依赖外部接口。若浏览器限制本地存储，请导出已发布的游玩文件，离开页面可能丢失草稿。

解压源码包，在包含本文件的目录使用 Node.js 执行以下命令即可重建单文件，核心构建不需要安装依赖。

```sh
node work/build.cjs WeftArc.html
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
| work/src/core.js | 中文解析、可行性校验、虚构样例 |
| work/src/game.js | Canvas 试玩、碰撞、触摸输入、三种结算逻辑 |
| work/src/app.js、actions.js | 页面、交互、版本与发布快照、独立游玩页导出 |
| work/art/ | hero、sky、neon、wood、sea 共五张 WebP 场景及品牌矢量文件 |
| work/src/prompts.md | 使用内置 image_gen 生成原创场景的完整提示词 |
| work/review.html | 可直接打开或编辑的 22 页评审稿，保留其同级资源文件夹 |
| work/src/paper.css、四个 .cjs 章节 | 评审稿版式与文案源文件 |
| work/shots/ | 桌面和手机视口的演示截图 |
| work/check.cjs、edge.cjs、layout.cjs | 端到端测试、中文规则和触控测试、布局检查 |

## 开发验证

交付时以 Windows 无头 Edge 和浏览器模拟触屏完成验证。23 条中文请求与边界用例、14 个窗口宽度、草稿恢复、发布快照、独立导出、换身份二创、手机点击成功与失败结算均已测试。尚未做实体手机、并发服务器与真实模型评测。

仅修改原型并重建时不需要下面的工具。复测脚本和评审稿生成另需 Playwright、Sharp 以及本机浏览器，脚本可通过 EDGE_PATH 选择本机浏览器程序。测试入口按项目目录查找 outputs/WeftArc.html。

```sh
node work/build.cjs outputs/WeftArc.html
node work/check.cjs
node work/edge.cjs
node work/layout.cjs
node work/board.cjs outputs/WeftArc-UI.png
node work/book.cjs work/plan-raw.pdf
python work/normalize.py
```

最后一步使用 pypdf 修正某些中文字体导出时的部首映射，写入 outputs/WeftArc-Plan.pdf。重建评审稿会更新 work/review.html，如直接编辑该 HTML 请先保留副本。
