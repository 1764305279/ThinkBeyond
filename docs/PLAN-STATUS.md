# 思无界 ThinkBeyond 计划核对表

核对时间为 2026 年 12 月 30 日 16:21 UTC。仓库当时有 0 个[开放议题](https://github.com/1764305279/ThinkBeyond/issues)、0 个[关联项目](https://github.com/1764305279/ThinkBeyond/projects)和 0 个[里程碑](https://github.com/1764305279/ThinkBeyond/milestones)。下表按实际代码和各分支文档核对。分支名链接到最新进展，短提交号标明核对时的版本。表中没有把未提交的工作算作已交付。

## 可以在哪里体验

| 范围 | 已有证据 | 还缺什么 |
| --- | --- | --- |
| [主线](https://github.com/1764305279/ThinkBeyond/tree/main) `5b1a124` | 三种 2D 模板、中文改规则、试玩、本机发布、离线导出和获准二创。已查到[正式版标签](https://github.com/1764305279/ThinkBeyond/releases/tag/main-5b1a124166f6)指向该提交。 | 其他行的开发分支仍需集成验收。主线不含桌面工程。 |
| [场景与创作引擎](https://github.com/1764305279/ThinkBeyond/blob/integration/scene-v2/docs/AI-ENGINE-PLAN.md) `430253f` | 混合意图保护、二维密室和灯塔、对象及规则编辑、按修订试玩、混合桌面工程、模拟模型与积分流程已有实现。 | 仍需统一的 AI 改动预览和撤销、旧玩法低帧率与回放验证、新手试用以及完整集成测试。 |
| [三维场景](https://github.com/1764305279/ThinkBeyond/blob/feat/3d-runtime/docs/3D-ENGINE-PLAN.md) `2f783f8` | Rust 共用规则、七个 Three.js 模型、固定俯视密室和救援船、离线导出及二创已有实现。 | 通用回放文件、自由相机、图形后端对比与实体设备性能仍缺验证。不能据此承诺任意 3D 游戏生成。 |
| [手机平台](https://github.com/1764305279/ThinkBeyond/blob/docs/mobile-platform/docs/MOBILE-PLATFORM-PLAN.md) | [播放器](https://github.com/1764305279/ThinkBeyond/tree/feat/mobile-player) `4b920ea` 已处理触控与中断。本机收藏、最近游玩和列表返回仍在开发。 | 先验收损坏记录隔离和回访固定版本。再测 Android、iPhone，接入受控版本链接。账号归属、审核、举报下架、在线二创复核和安装版仍待做。 |
| 二维玩法扩展 | [三组平台冒险](https://github.com/1764305279/ThinkBeyond/tree/feat/2d-adventures) `b982ba7` 和[四款街机玩法](https://github.com/1764305279/ThinkBeyond/tree/feat/classic-library) `ad1fc08` 已有离线入口。[鱼类成长](https://github.com/1764305279/ThinkBeyond/tree/feat/fish-2d) `912c933` 和[限时击打](https://github.com/1764305279/ThinkBeyond/tree/feat/fish-chop) `c998b71` 已有引擎提交。 | [玩法集成](https://github.com/1764305279/ThinkBeyond/tree/integration/gameplay) `77896d6` 仍在推进。须逐项核对各分支最新提交的玩法入口、输入、快照、二创与旧作兼容。 |
| [管理后台](ADMIN-UPGRADE-PLAN.md) | 本分支 `3f6c3ab` 完成第 1.1 项旧库升级与调用记录，`f0e0c35` 完成第 1.2 项独立渠道和分步诊断。22 项服务回归通过。源码包 CRC 与解压重建一致性检查通过。 | 第 1.3 项模型目录和批量导入、第 1.4 项采购价版本、第 1.5 项成本统计待实施。随后是供应商对账、预算、调度和商业化。仅做模拟验证。 |

## 尚在规划的创作流程

新增计划列在下表，实施状态与上方历史核对结果分开记录。

| 计划 | 下一项可独立验收的工作 |
| --- | --- |
| [默认只开发手机端，发布时按需适配 PC](AI-ENGINE-PLAN.md#手机端开发与-pc-端发布)（待实施） | 先补新旧发布快照和显式平台要求的测试。用森林寻宝验证未勾选时不生成键位，再用横版闯关验证勾选、试按、取消、双端发布和二创隔离。 |
| [创作台改进](https://github.com/1764305279/ThinkBeyond/blob/docs/studio-ui-plan/docs/STUDIO-UI-PLAN.md) `b25eb40` | 先验证切面板保留输入、工具打开后可暂停续玩、停止后无残留实例。再做常驻试玩控制、属性编辑、视口选取和跨端验收。 |
| [引导式创作](https://github.com/1764305279/ThinkBeyond/blob/docs/guided-creation/docs/GUIDED-CREATION-PLAN.md) `f4affa8` | 为「森林」和「森林，45 秒」加 Rust 对照测试。区分用户明确指定和系统推荐，随后接入 WASM、问题卡和确认后创建草稿。 |

## 集成前的验收顺序

1. 从待集成提交构建，确认原有七字段草稿和已发布文件可打开。检查编辑中断、解析失败和存储失败是否保留原稿。
2. 用两个独立环境验证萤火虫 12 只改成 8 只、密室三把钥匙改成两把，核对两份原作目标、版本、来源署名和仅游玩限制。检查 2D 文件不含 3D 模型，所有公开文件排除账号和对话。
3. 分别记录桌面与手机模拟、真机、服务模拟和真实接入的结果。开发分支通过后仍需独立集成验收，经授权才进入主线。
