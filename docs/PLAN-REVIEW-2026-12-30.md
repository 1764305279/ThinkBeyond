# 思无界开发任务复核 · 2026 年 12 月 30 日

> 这份历史记录保留了当时的分支和验收结论。查看当前进度，请参阅[计划核对表](PLAN-STATUS.md)。

本次复核了 [Issues](https://github.com/1764305279/ThinkBeyond/issues)、[合并请求](https://github.com/1764305279/ThinkBeyond/pulls)、[里程碑](https://github.com/1764305279/ThinkBeyond/milestones)和远端分支中的开发计划。三类开放记录均为 0。当前访问权限无法读取 Projects 看板。下面按代码和测试证据列出重点工作，分支状态以本次取样的提交为准。

## 还需要推进什么

| 工作 | 已核对的进度 | 下一项验收 |
| --- | --- | --- |
| 创作台 | 本分支 `c69f4eb` 完成[第一轮](STUDIO-UI-PLAN.md#第一轮复验结果)。下方列出复验结果。 | 将修复带到场景集成分支时保留已有发布校验。再验证中文修改预览、窄屏工具和当前修订试玩检查。 |
| [AI 用途和额度](https://github.com/1764305279/ThinkBeyond/blob/docs/ai-usage-policy/docs/AI-USAGE-PLAN.md) | `c884b83` 列出 P0.1 至 P0.3。集成提交有后台定价和审核，未找到覆盖用途判断、任务边界及预算预留的完整验收。 | 先测本地可处理、无关、需补充和混合请求。确认未采纳的修改不覆盖草稿、不产生扣点，再接任务约束与费用上限。 |
| [引导式创作](https://github.com/1764305279/ThinkBeyond/blob/docs/guided-creation/docs/GUIDED-CREATION-PLAN.md) | 计划 `f4affa8` 要求区分推荐值和明确输入。已有[分类和风格预览](https://github.com/1764305279/ThinkBeyond/tree/feat/ai-creation) `7a890f9`，这项能力仍需单独验收。 | 用「森林」和「森林，45 秒」对照来源标记，检查取消不落稿、完整描述无需追问。 |
| [特效预设](https://github.com/1764305279/ThinkBeyond/blob/docs/effect-presets/docs/EFFECT-PRESETS.md) | [引擎分支](https://github.com/1764305279/ThinkBeyond/tree/feat/effect-runtime) `681128c` 已有带版本的粒子和震动反馈。 | 联查默认、自定义和关闭三种情况的得分、时间、胜负与回放，再验编辑和导出。 |
| [手机游玩](https://github.com/1764305279/ThinkBeyond/tree/feat/mobile-player) | `7035134` 已有本地游戏库与固定版本收藏。[竖屏分支](https://github.com/1764305279/ThinkBeyond/tree/feat/portrait-feed) `5406964` 已有 Android 信息流改动。 | 在实体设备上验证中断、返回列表、再次打开收藏和旧版本隔离。模拟触屏的结果只覆盖浏览器。 |

## 本次交付与边界

[主线](https://github.com/1764305279/ThinkBeyond/tree/main) 取样为 `5b1a124`。[集成分支](https://github.com/1764305279/ThinkBeyond/tree/integration/main-dec30) 的 `62003cd` 已包含 3D 场景、街机游戏和桌面分享。本次修复基于主线和创作台计划 `b25eb40`，未合入主线，未发布正式版。

- 旧版可复现未发送文字清空、参数从 8 回到 12、试玩画布被替换三个问题。[浏览器回归](../work/studio.test.cjs)覆盖暂停后保留得分、重开、停止释放、无效输入和重复提交。详见[操作说明](../work/README.md#在创作台调整一局)。
- 在四个断网浏览器上下文中依次创建原作、从导出文件二创、重开原作、重开二创。两份文件分别为 30 秒 12 只和 30 秒 8 只。二创保留原作编号、标题、版本和署名，仅游玩版无二创按钮。未发送文字和未应用目标未进入分享快照。
- Windows 上执行 `pnpm test`、`pnpm run test:browser` 和 `pnpm run package`。内嵌 WASM、桌面与模拟触屏、14 种窗口尺寸、源码包校验及解压重建均通过。未测试实体手机、Windows 安装程序或真实模型服务。
