# 思无界 · 3D 动作素材 v1

目录包含 24 个自包含 GLB 和 397 份透明 WebP 图集，共 5,136 帧。380 份为动画，17 份为定格。定格包括 14 份单帧图集和 3 个手枪瞄准姿势。瞄准姿势的骨骼关键帧完全相同，清单标为 `pose: true`，保留原有五帧布局以兼容旧工程。

每个格子为 112 × 112 像素，按从左到右、从上到下的顺序读取。图集是预先渲染的固定视角画面。运行时使用图集，源 GLB 供制作和复验使用。目前不能在 Rust 关卡中替换骨骼、重定向动作或实时改变观察角度。

## 授权和版本

下列来源由发布者标注为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。[来源清单](sources.json)逐项记录下载地址、源文件 SHA-256（digest）、压缩包内路径、处理后 GLB 的 SHA-256、字节数、包围盒、节点、骨骼、网格和片段数量。[动作清单](catalog.json)用 glb 和 clip 对应整理后的源文件和原片段名，用 id 对应同名 WebP。

| 作者与授权证据 | 实际采用 | 条目 |
| --- | --- | ---: |
| [johnisking / GameShipKit](https://github.com/johnisking/free-3d-game-animations/tree/91cb9c205d4790f8d184bb271bcd97d29b7a78ff) · [许可](https://github.com/johnisking/free-3d-game-animations/blob/91cb9c205d4790f8d184bb271bcd97d29b7a78ff/LICENSE) | 木偶 40，猎犬 6，飞龙 7，飞鸟 6，游鱼 5，灵蛇 5，蜘蛛 5 | 74 |
| [Kay Lousberg · KayKit Adventurers 1.0](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/tree/672074b73ba276876a19e8816ecdc5241817ab47) · [许可](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/blob/672074b73ba276876a19e8816ecdc5241817ab47/LICENSE.txt) | 选用骑士骨架，去掉重叠的武器与盾牌，保留动作和定格。其他角色重复的动作不再计入 | 75 |
| [Quaternius · Universal Animation Library](https://opengameart.org/content/universal-animation-library) | Standard 免费包的 Godot GLB | 45 |
| [Quaternius · Universal Animation Library 2](https://opengameart.org/content/universal-animation-library-2) | Standard 免费包的 Unreal-Godot GLB，去掉 T 姿势 | 42 |
| [Kay Lousberg · KayKit Character Animations 1.1](https://kaylousberg.itch.io/kaykit-character-animations) · [CC0 许可](https://github.com/GeorgeQLe/assets-kaykit-3d-characters/blob/af08a62d3669370ec4636ae6314b38cdcd5dd759/LICENSES/KayKit-CC0-License.txt) | 中型人偶 132，大型人偶 29。按骨架和片段名去重 | 161 |

同包的野蛮人、法师、游侠与兜帽游侠可在「3D 动作」按角色选用。四个角色的 [300 份演绎图集](../actors/README.md)单列保存，使用与骑士相同的 75 个片段名。

## KayKit Character Animations 1.1

[作者说明](https://kaylousberg.com/game-assets/character-animations)和下载页将全部动画列入免费内容。使用[镜像的固定版本](https://github.com/GeorgeQLe/assets-kaykit-3d-characters/tree/af08a62d3669370ec4636ae6314b38cdcd5dd759/assets/kaykit/character-animations-1.1/Animations/gltf)中的 14 份 GLB，未取付费的 Blender 源文件。核对同版本的 FBX，片段名均在 GLB 中。武器、工具和场景道具不会随动作自动添加。

| 骨架 | 通用 | 基础移动 | 进阶移动 | 近战 | 远程 | 生活 | 特殊 | 工具 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 中型 | 15 | 10 | 12 | 21 | 19 | 13 | 14 | 28 |
| 大型 | 6 | 2 | 4 | 15 | 0 | 1 | 1 | 0 |

每个文件都附有 T 姿势。只在两套骨架的通用组各保留一次，去掉 12 个重复项，共得到 153 组动画、6 份其他定格和 2 份 T 姿势，合计 2,105 帧。中型和大型使用各自的原生骨架，部分动作同名，计数指可选条目。中型人偶穿蓝衣，大型人偶穿橙衣。空中登场和地面登场的原片段从零缩放开始，图集从时长的八分之一处开始取样，GLB 保留完整轨道。

选中素材包后，可搜「钓鱼」「挥镐」「俯卧撑」「持弓」「骷髅」或英文片段名。[分组与中文名称](kaykit.mjs)和[制作脚本](prepare.mjs)可编辑。单独重建这 161 项可运行 `node work/media/import-motions.mjs --kaykit --download`，缓存齐全可去掉 `--download`。该命令保留其余 236 项并复验整个目录。

## 重建与复验

在仓库根目录安装锁定依赖，使用 Node.js 24。重建还需要支持 WebGL 的 Chromium、Edge 或 Chrome，可通过 EDGE_PATH 指定浏览器。

- `cargo test -p weft-model --locked motion_tracks_match_offline_atlases` 在 Rust 测试中读取本目录和冒险者目录的全部 GLB，核对内嵌动画的通道、关键帧时间、变换值、定格标记和图集映射。此检查不改变游戏内静态模型的读取范围。
- 离线核对已入库文件运行 `node work/media/import-motions.mjs --verify`。检查清单、源摘要、GLB 头与摘要、内嵌资源、骨骼与片段对应关系，以及所有图集的尺寸、透明边界、有效帧和空白尾格。
- 首次重建运行 `node work/media/import-motions.mjs --download`。缺失的输入会下载到本机的 `outputs/motion-src/`，输入摘要不符会中止。缓存齐全后运行 `node work/media/import-motions.mjs` 即可离线重建。重建会写入本目录，建议使用独立工作树核对差异。
- [导入脚本](../import-motions.mjs)只读取固定来源的 GLB 和两份 Standard 包中的目标文件。[Three.js 制作脚本](prepare.mjs)在断网的浏览器页面内导入模型、去除多余的 T 姿势、优化关键帧、导出二进制 GLB 并重新导入，对比层级、世界变换、几何、包围盒、材质、纹理、骨骼、逆绑定矩阵和逐轨关键帧。用回读模型按片段取样，在所有采样姿态的共同范围内固定正交镜头，渲染后缩放并转为透明 WebP。
- 不同浏览器和显卡的抗锯齿、纹理编码结果可能不同。普通源码包构建直接使用已复验的图集，无需重新下载素材或运行建模脚本。需要替换已发布的素材时分配新版本和新 ID，保留旧引用。
