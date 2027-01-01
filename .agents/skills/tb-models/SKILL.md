---
name: tb-models
description: 为思无界创建、导入、版本化或复验 Three.js 源模型与自包含 GLB，核对 Rust 实际加载与离线引用。
---

# 思无界 · 三维建模与技术美术

先读目标分支 `docs/3D-ENGINE-PLAN.md`，缺失时核对 `git show integration/gameplay:docs/3D-ENGINE-PLAN.md` 与该分支实际协议、`work/models/build.mjs` 和资源清单。不能据此声称当前分支可运行 3D。

1. 按交互点、占地、镜头、单位和碰撞约束建样件。角色、地面、道具、装饰、占位物均编写并运行可编辑 Three.js 源码。外部素材先核对授权，再经 Three.js 导入整理。分清资源 ID 和多次引用的实例 ID。
2. 默认用 `GLTFExporter` 导出自包含 GLB。用 `GLTFLoader` 回读实际文件，逐项对比节点、几何、包围盒、轴向、原点、缩放、材质及适用的纹理、骨骼和动画。对照 Rust 支持的子集，禁止靠外链补资源。
3. 用 Rust 实际载入同一文件，对比镜头正反面和接触位置，测损坏、超限、缺失、版本不匹配与旧版回退。具有对应脚本时运行 `pnpm run test:models` 及 `cargo test -p weft-engine --locked`。Three.js 只用于建模、导入导出和复验。
4. 替换时新建资源版本，保留已发布引用。记录清单摘要、大小、尺寸、许可、源码和重建步骤。离线包只含所选引用，2D 不带 GLB。

涉及风格化人形角色时，先与 [`$tb-character`](../tb-character/SKILL.md) 约定机位、尺寸、资源预算和可用材质。收到部件与视角对照后统一导出，核对实际 GLB 与参数表。轮廓或穿模问题退角色岗，运行时材质与动画支持问题退引擎岗。

交出实际模型、可编辑源码与两端复验结果，按仓库约定区分生成物和应提交源文件。仅导出成功、仅网页预览或缺 Rust 验证均不能签为引擎可用。

交接按[制作流程](../../../docs/GAME-PRODUCTION.md#交接记录)记录本次修订、结论、证据和下一步。
