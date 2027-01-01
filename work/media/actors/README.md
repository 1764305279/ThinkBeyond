# 思无界 · 冒险者角色动作 v1

这四套角色图集取自 Kay Lousberg 的 [KayKit Adventurers 1.0](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/tree/672074b73ba276876a19e8816ecdc5241817ab47)，随包的[许可文件](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/blob/672074b73ba276876a19e8816ecdc5241817ab47/LICENSE.txt)标明 CC0。骑士已收录在[基础动作库](../motions/README.md)。

野蛮人、法师、游侠、兜帽游侠各有 69 组动画和 6 个定格，合计 300 份图集、3,596 帧。每个角色使用自己的模型和原生动画轨道，按片段名与骑士的中文动作对齐。例如在「3D 动作」选 KayKit Adventurers，搜「施法」，再用角色筛选切换外观。同一个动作的角色版本分别可选。

[动作清单](catalog.json)按编号对应同名 WebP，记录 GLB 和原片段名。每格 112 × 112 像素，从左到右逐行排列。运行时由 Rust 选择帧，浏览器绘制固定视角图集。导出游玩页时只携带游戏选中的图集。[来源清单](sources.json)记录了固定版本链接、原始与导出文件的 SHA-256、尺寸、骨骼和网格数量。

## 重建和复验

在仓库根目录用 Node.js 24 和锁定依赖运行下列命令。先保留或重建基础动作库的骑士清单。

- `node work/media/import-actors.mjs --verify` 离线核对四份模型、片段名、图集编号、帧边界、透明留白和有效像素。
- `node work/media/import-actors.mjs --download` 从固定版本下载缺失输入至本机 `outputs/motion-src/` 并校验摘要。缓存齐全可省略 `--download`。重建需要支持 WebGL 的 Chromium、Edge 或 Chrome，可用 `EDGE_PATH` 指定。
- [导入脚本](../import-actors.mjs)调用 [Three.js 制作脚本](../motions/prepare.mjs)移除重叠的手持道具与 T 姿势，保留服装、帽子和披风。导出自包含 GLB 后回读，对照节点、变换、几何、材质、贴图、骨骼和逐轨关键帧，再采样生成透明图集。不同显卡的抗锯齿结果可能不同。普通打包直接读取库内文件。
