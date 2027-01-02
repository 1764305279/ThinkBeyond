# 思无界 · 2D 特效素材

共 834 张透明 WebP 图集，12,305 帧。其中 677 组动画，157 张单帧粒子。每张对应 catalog.json 里的一个 id，按行从左到右、从上到下取前 frames 格。每格边长为图宽除以 cols。fps 是建议帧率。单帧粒子仅提供纹理。部分动画原有出入场空帧，静态预览取从零开始的第 floor(frames / 2) 帧。

## 来源与处理

仅转换下表资源包中明确按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供的画面与相关帧数据。保留来源供追溯。许可范围不延伸到作者的工具、商标、网页或其他资源。

| 来源与作者 | 原包版本或文件名 | 数量与处理 |
| --- | --- | --- |
| [PixelSpark VFX](https://happytoonsstudio.itch.io/pixelspark-vfx-cc0) · HappyToonsStudio | v1.0，包内 LICENSE.txt | 24 条横排动画，取大尺寸版本 |
| [PVFX Foundry](https://nerijs.itch.io/pvfx-foundry) · Studio Deimos / nerijs | 1.5.0，包内 LICENSE.txt | 553 组基础动画，取 strict/grid 画面与帧清单，居中补方、最长边至多 96 像素，按总时长折算平均帧率。排除换色版与导入插件 |
| [Free Pixel Effects Pack](https://opengameart.org/content/free-pixel-effects-pack) · CodeManu、Davit Masia | Free Pixel Effects Pack.zip，作品页及 README.txt | 20 组，每格 100 像素，去掉尾部空格 |
| [2D Spell Effects](https://opengameart.org/content/2d-spell-effects) · Martin Jelinek / Mikodrak | FX.zip，作品页及 YoudBetterReadMe.txt | 10 组，按数字顺序将独立帧等比缩放到 96 像素格 |
| [70 Animated 2D Game Effects!](https://opengameart.org/content/70-animated-2d-game-effects) · IndieDevs | 70_Effects.zip，作品页标注 CC0 | 70 组，每格 80 像素，保留源文件 4×4 或 8×8 布局 |
| [Particle Pack](https://kenney.nl/assets/particle-pack) · Kenney Vleugels | 1.1，包内 License.txt | 80 张单帧透明纹理，缩至 96 像素 |
| [Smoke Particles](https://kenney.nl/assets/smoke-particles) · Kenney Vleugels | 2014 年发布，包内 license.txt | 网页标称 70 项，按实际 PNG 目录保留 77 张独立纹理，等比缩放到 96 像素格 |

## 重建与核验

1. 在仓库根目录按锁文件安装依赖。从以上七个作者页获取免费 ZIP，原样放入 outputs/vfx-import/，无需解压，文件名可改。
2. 运行 node work/media/import-vfx.cjs。也可将下载目录作为第一个参数。脚本在写入前逐包比对 [脚本中 sources 表的 SHA-256](../import-vfx.cjs)，作者更新包后应先复查许可、目录和帧布局。
3. 在本目录核对 catalog.json 及对应 id.webp。脚本通过 jszip 读取指定文件，由 sharp 重新编码并解码验证透明通道、方格布局、中间帧和各包数量。不运行下载包中的代码。解码检查不能替代浏览器实际预览。

## 尚需转换的工程

[Effekseer 投稿页](https://effekseer.github.io/zh-cn/contribute.html) 的 CC-0 区包含 [AndrewFM 的 15 个工程](https://effekseer.github.io/zh-cn/contributes/AndrewFM01/index.html)和[日陰者ピエール的第二辑 12 个工程](https://effekseer.github.io/zh-cn/contributes/Pierre02/index.html)。以下是核对过的下载版本。它们需要单独转换，未打入上述图集或离线玩家文件。带包外依赖的 tktk01 及旧许可区未采用。

| 待转换版本 | SHA-256 |
| --- | --- |
| [AndrewFM01.zip](https://effekseer.github.io/contributes/AndrewFM01.zip) | da93677b441b527bc4b0cb4e87cf600d333714b49447997bf4ec6c26084e2038 |
| [Pierre02_130.zip](https://effekseer.github.io/contributes/Pierre02_130.zip) | 3284925cbf0665a944c541227145a49d00eec4298b45eff80ac3071e3c859e98 |
