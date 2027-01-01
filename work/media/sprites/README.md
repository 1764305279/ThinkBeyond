# 思无界 · 2D 角色动作

本目录包含 41 个角色的 288 张透明 WebP 图集，共 1,627 帧。按角色和动作组合计数，同一动作在不同角色上分别可选。每帧 80 × 80 像素，按从左到右、从上到下的顺序排布。读取 `catalog.json` 的 `id` 后加上 `.webp` 即为文件名。`cols` 为列数，`frames` 为实际帧数，末行空格不播放。`fps` 是建议播放速度。角色名、动作名和检索词为思无界整理。

## 原作与取材范围

下列四个 OpenGameArt 作者发布页均标注 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。发布日期及原文件 SHA-256 用于确定导入版本。这里只使用角色及其手持道具图像，未引入原包的字体、菜单、项目文件、音频或外部链接素材。

| 原作 | 作者和发布日期 | 图集数量 | 加工方式 |
| --- | --- | ---: | --- |
| [Square Characters](https://opengameart.org/content/hand-drawn-square-characters-animated-8-directions-top-down-free-cc0) | rgsdev，2023-09-27 | 62 | 4 个角色的踏步与跳跃。镜像向右动作补齐左侧方向。基础方块人的正上和正右两组图集逐字节相同，分别合并为一次踏步和一次跳跃。 |
| [Beat em Up Graphics Pack](https://opengameart.org/content/beat-em-up-graphics-pack) | Chewbatrij，2018-10-01 | 27 | 按原文件坐标和动作标签读取拳击手的 29 个姿势和机器人的 5 个姿势。保留组合动作，另可单选徒手和拳套的刺拳、摆拳、上勾拳、起跳，以及蓄力、重击和两种庆祝。单姿势动作配有准备和收势帧。 |
| [Urban Character Pack](https://opengameart.org/content/urban-character-pack) | Doodle（Joe Dunkerley），2015-10-17 | 135 | 27 个角色，各含行走、格斗步、出拳、跳跃和挥锤。挥锤由持物、格斗姿势和原图底部的锤子编排而成。省略未着装完整的角色、同套夹克的短裤变体和重复镜像。 |
| [Modular Characters](https://opengameart.org/content/free-cc0-modular-animated-vector-characters-2d) | rgsdev，2022-08-24 | 64 | 使用 8 个预组装角色。7 个地面角色都可选完整跳跃，也可分别选起跳、下落、落地。这三段与完整跳跃共用裁切框和帧率。飞行角色仅有飞行。 |

## 校验与重建

在仓库根目录安装锁定的依赖后，运行 `node work/media/import-sprites.cjs --check` 离线检查清单、编号、帧尺寸、透明通道、非空帧、空白补位、动作变化以及重复图集。此检查无需原始下载文件。

若需从原图重建，运行 `node work/media/import-sprites.cjs`。脚本优先读取 `outputs/2d-sprites/` 中的缓存，缺失时按脚本中的原文件名从 OpenGameArt 下载，校验原文件 SHA-256 后转换并复验。脚本按 URL 文件名存放缓存，保留其中的 `%20`。普通打包直接使用本目录的成品。

| 原文件 | SHA-256 |
| --- | --- |
| `square_characters_animated_8_directions_top_down_free_cc0.zip` | `19ff6932e32f49d7e8c755515e27f9a70e5e4319ab0fb860cf8aef6bc92cb2dd` |
| `punchingqueen_gfx.zip` | `76c4a4ad8c2af1a81d0314b1fee60fd8d155dcc18227aa126b34642596dba4c7` |
| `Urban%20Character%20Pack%20small%20transparent_0.png` | `5536851cd4d1f1737043a3836c3cc9ad24cf47b72401179e9f54e26ecbb1c718` |
| `free_2d_animated_vector_game_character_sprites.zip` | `b44bac3ee8d4be48b034677a3a40db402e2fc3787c416c7acd18d797d798d1d5` |
