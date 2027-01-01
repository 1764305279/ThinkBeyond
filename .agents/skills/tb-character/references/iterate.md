# 参考图测量与复验

## 准备一个可重复的视角

优先用同尺度、平视、脚底对齐的正侧背全身图，手臂略离开躯干。头部另取正面、斜侧、侧面和背面近照。选择与服装反差足够的纯色底，无地面阴影、文字和边框。多张设定不一致时，用正面定宽高，用同高度侧视图定深度，标注取舍。单张透视图只能估算比例。

只在本地使用已授权的图。将图片放在本次独立的 `work/tmp/` 子目录。下面从仓库根目录运行，示例目录 `work/tmp/hero/` 和输入图片需事先准备。使用 Python 3.10+ 与 Pillow 10.1+，仅比图需要。无 Python 时可手工标注同名点、叠图，注明未运行自动测量。不要将设定图作为玩家素材直接打包。

```sh
python .agents/skills/tb-character/scripts/compare.py measure work/tmp/hero/front.png --height 1.70 --rows 40
python .agents/skills/tb-character/scripts/compare.py overlay work/tmp/hero/front.png work/tmp/hero/render.png work/tmp/hero/diff.png
python .agents/skills/tb-character/scripts/compare.py overlay "work/tmp/hero/heads.png@30,40,545,900" work/tmp/hero/face.png work/tmp/hero/face-diff.png --ref-marks 256,70,256,540 --render-marks 500,120,500,840
python .agents/skills/tb-character/scripts/compare.py sheet work/tmp/hero/round.png 3 480 before=work/tmp/hero/before.png after=work/tmp/hero/render.png overlay=work/tmp/hero/diff.png
```

`measure` 根据每行左边缘估算背景色，默认色差阈值 `--limit 22`。确保左侧留白。身高以米计，按可见剪影最高点至脚底换算，帽子和发饰会改变尺度。测得的是包括手臂与外套的外轮廓。腰线、下颌和关节中心另作标注。

以脚底中点为原点。每像素毫米数为 `s`，横向米数为 `(x - 中线) × s / 1000`，高度米数为 `(脚底 - y) × s / 1000`。每条曲线先取 6 至 12 个控制点，转折处加密。用平滑插值生成截面。记录参数名、来源图、点坐标、单位、推定范围和选定值。

## 一轮只调整一个因素

1. 用建模工具的独立摄影场景固定姿势、背景、灯光、正交相机与缩放，关闭随机动作。可用 Playwright 等待资源加载后截图。按目标显示尺寸的两倍出图，同时保留真实尺寸复查。引擎画面另测。
2. `overlay` 默认同高并搜索平移对齐。半身像或不对称道具遮挡时，两图各给一对同名点，如头顶与下巴。坐标相对裁剪后的左上角。工具只缩放、平移，不纠正旋转与透视。自动同高会掩盖绝对尺寸错误，另查 GLB 包围盒。
3. 叠图中原图独有的暗线偏青，渲染独有的暗线偏红，灰色表示亮度相近。分数是填充轮廓交并比，无法证明五官、服装层次和颜色正确。先修外形，再对齐内部线条和颜色。若下颌两侧各窄 6 像素，比例为 0.8 毫米每像素，半宽约增加 4.8 毫米。
4. `sheet` 并排展示修改前后、不同视角或候选值。以实际显示尺寸下关键轮廓相差 2 至 3 像素作为初始参考，按镜头和画风调整。记录构建、机位、截图和剩余偏差。动作按正面与侧面各取一周期 8 个姿势，再连续检查视角切换、落脚和衣物碰撞。
