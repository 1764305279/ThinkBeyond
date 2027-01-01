# 加班？门都没有！

在思无界「独立游戏」或直接打开 `outputs/ThinkBeyond-Clockout.html`。需要 WebGL 2。鼠标、触屏均可操作，手机建议横放。可断网，成绩只存本机。游戏没有账号、编辑器、在线发布或二创入口。

用箭头选择摸鱼溪谷、奶茶沙洲或晚霞打卡口，点「开始守门」。点空地的加号，再选队友，也可先选队友再点地。布防后点右下角放出第一波。每关六波，过波奖励 40 币。点塔可升级至三级或按总投入的四分之三回收。守住全部 10 点门禁得三星，剩 6 到 9 点得两星，剩 1 到 5 点得一星。门禁归零时可立即重新开始。

- 嘴替鸭负责快速单点。摆烂豚在拐弯处减速，键盘喵用键帽群攻破甲。保安鸡派出拳击手拦路，累了要休息，也拦不住飞行的信封。
- 「一键撤回」选中后点路面轰炸。「全员摸鱼」暂停敌人的移动，队友继续攻击。画饼大帝闯过门禁会直接输，留个技能给它。
- 数字 1 到 4 选塔，Q、W 使用技能，空格开波或暂停，Esc 取消选择或暂停。切到后台会暂停战斗。问号打开图鉴。右上角能静音、切换倍速和全屏。

## 重建与复验

在仓库根目录用 `pnpm install --frozen-lockfile` 安装依赖，安装 Rust 的 `wasm32-unknown-unknown` 目标。依次执行

```sh
node work/clockout/models.mjs
cargo test -p weft-clockout --locked
node work/clockout/build.cjs
node --test work/clockout/browser.test.cjs
```

原创模型源码是 [models.mjs](models.mjs)，资源清单是 [catalog.json](catalog.json)。Three.js 导出独立 GLB 后重读并逐网格比对。+Y 朝上，+Z 为正面，展台位置只用于查看文件，游戏中由 Rust 放置各实例。素材使用顶点色和刚性部件，无外链、骨骼、贴图或独立动画。改版时换文件版本、同步 Rust 版本校验并用 `node work/clockout/models.mjs --update` 更新清单，重跑测试。

Rust 每秒模拟 30 步，生成 WebGL 2 绘制命令并决定伤害、阻挡、结算和特效。网页使用已有的 WebGL 宿主、Canvas 场景和本地合成提示音。GLB 与独立 WASM 内嵌在游戏页，玩家不需要建模工具。
