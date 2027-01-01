# 思无界 · 3D 动作素材 v1

目录包含 10 个自包含 GLB 和 236 份透明 WebP 图集，共 3,031 帧。230 份为多帧动作，6 份为骑士的单帧定格。每个格子为 112 × 112 像素，按从左到右、从上到下的顺序读取。图集是预先渲染的固定视角画面。运行时使用图集，源 GLB 供制作和复验使用。目前不能在 Rust 关卡中替换骨骼、重定向动作或实时改变观察角度。

## 授权和版本

下列来源由发布者标注为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。[来源清单](sources.json)逐项记录下载地址、源文件 SHA-256（digest）、压缩包内路径、处理后 GLB 的 SHA-256、字节数、包围盒、节点、骨骼、网格和片段数量。[动作清单](catalog.json)用 glb 和 clip 对应整理后的源文件和原片段名，用 id 对应同名 WebP。

| 作者与授权证据 | 实际采用 | 条目 |
| --- | --- | ---: |
| [johnisking / GameShipKit](https://github.com/johnisking/free-3d-game-animations/tree/91cb9c205d4790f8d184bb271bcd97d29b7a78ff) · [许可](https://github.com/johnisking/free-3d-game-animations/blob/91cb9c205d4790f8d184bb271bcd97d29b7a78ff/LICENSE) | 木偶 40，猎犬 6，飞龙 7，飞鸟 6，游鱼 5，灵蛇 5，蜘蛛 5 | 74 |
| [Kay Lousberg · KayKit Adventurers 1.0](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/tree/672074b73ba276876a19e8816ecdc5241817ab47) · [许可](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/blob/672074b73ba276876a19e8816ecdc5241817ab47/LICENSE.txt) | 选用骑士骨架，去掉重叠的武器与盾牌，保留动作和定格。其他角色重复的动作不再计入 | 75 |
| [Quaternius · Universal Animation Library](https://opengameart.org/content/universal-animation-library) | Standard 免费包的 Godot GLB | 45 |
| [Quaternius · Universal Animation Library 2](https://opengameart.org/content/universal-animation-library-2) | Standard 免费包的 Unreal-Godot GLB，去掉 T 姿势 | 42 |

未收录付费内容。[KayKit Character Animations](https://kaylousberg.itch.io/kaykit-character-animations) 是单独的 161 动作包，本次没有导入该包。选用的是上表固定版本的骑士模型。武器、工具和场景道具不会随动作自动添加。

## 重建与复验

在仓库根目录安装锁定依赖，使用 Node.js 24。重建还需要支持 WebGL 的 Chromium、Edge 或 Chrome，可通过 EDGE_PATH 指定浏览器。

- 离线核对已入库文件运行 `node work/media/import-motions.mjs --verify`。检查清单、源摘要、GLB 头与摘要、内嵌资源、骨骼与片段对应关系，以及所有图集的尺寸、透明边界、有效帧和空白尾格。
- 首次重建运行 `node work/media/import-motions.mjs --download`。缺失的输入会下载到本机的 `outputs/motion-src/`，输入摘要不符会中止。缓存齐全后运行 `node work/media/import-motions.mjs` 即可离线重建。重建会写入本目录，建议使用独立工作树核对差异。
- [导入脚本](../import-motions.mjs)只读取固定来源的 GLB 和两份 Standard 包中的目标文件。[Three.js 制作脚本](prepare.mjs)在断网的浏览器页面内导入模型、去除 T 姿势、优化关键帧、导出二进制 GLB 并重新导入，对比层级、世界变换、几何、包围盒、材质、纹理、骨骼、逆绑定矩阵和逐轨关键帧。用回读模型按片段取样，在所有采样姿态的共同范围内固定正交镜头，渲染后缩放并转为透明 WebP。
- 不同浏览器和显卡的抗锯齿、纹理编码结果可能不同。普通源码包构建直接使用已复验的图集，无需重新下载素材或运行建模脚本。需要替换已发布的素材时分配新版本和新 ID，保留旧引用。
