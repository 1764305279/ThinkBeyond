# 思无界程序化地形分块

在 Rust 中，`HeightMap::generate(spec)` 生成整图。`HeightMap::generate_region(spec, columns, rows)` 只计算并分配所选矩形的高度数据。两者共用第 1 版整数采样算法。同一版本、种子、尺度和粗糙度下，每个世界坐标的高度固定，分块大小、生成顺序和重复请求都不影响结果。

## 让相邻块共用一列

沿用同一份 [TerrainSpec](../crates/weft-spec/src/terrain.rs)，其中 `width` 和 `height` 表示世界的宽高。列和行均从 0 开始，范围包含起点、排除终点。下例中，两块都覆盖世界的第 16 列。

```rust
use weft_engine::terrain::HeightMap;
use weft_spec::TerrainSpec;

fn main() -> Result<(), String> {
    let spec = TerrainSpec { seed: 42, ..TerrainSpec::default() };
    let left = HeightMap::generate_region(spec, 0..17, 4..12)?;
    let right = HeightMap::generate_region(spec, 16..33, 4..12)?;
    for y in 0..8 {
        assert_eq!(left.elevation(16, y), right.elevation(0, y));
    }
    Ok(())
}
```

- **坐标换算**　右块的局部 `(0, 0)` 对应世界 `(16, 4)`。`elevation(x, y)` 读取块内坐标，越界返回 `None`。`heights()` 按行排列，索引为 `y * 块宽 + x`。
- **拼接**　按世界坐标放回各块，共用列只写一次。若要连续铺满且不重复采样，可使用 `0..16` 和 `16..32`。上下相邻时同理。
- **边缘**　世界宽高各为 1 至 256，最小块为 1×1。256×256 世界的右下角用两段 `255..256` 读取。空范围、逆向范围、超出世界的请求或无效配置都会在分配高度数组前返回错误。

[分块方法](../crates/weft-engine/src/terrain.rs) 仅供 Rust 调用。返回值沿用 `width`、`height`、`heights`，调用方保留块的世界起点。WASM 的 `generateTerrain` 仍按原参数生成整图。

## 水流关卡与回放

引水存档第 1 版保留固定关卡，第 2 版用 `terrainSeed` 和关卡号复现布局。重开时用原存档创建新的 `WaterGame`，按原顺序和步长重放挖掘输入。存档无需记录分块或实时水滴位置。

[水流回归](../crates/weft-engine/tests/water.rs) 固定种子 42、第三关、20 秒和 40 滴目标。先挖土并等到超时，再重读存档。第 1 步和第 16 步前分别打开两条水道，逐步比较重开与直接开局的快照。原版在第 56 个水流步获胜，共挖开 335 格。

### 引水关卡实际采样范围

[引水引擎](../crates/weft-engine/src/water.rs) 在创建第 2 版关卡时，先按原顺序从存档种子与关卡号派生一次地形种子。两次采样共用同一份 80×45 的世界配置和全部 80 列，尺度为 12，粗糙度为 36。

| 用途 | 世界行范围 | 块内行号 | 高度值个数 |
| --- | --- | --- | --- |
| 地表起伏 | `0..1` | 0 | 80 |
| 岩石判定 | `13..39` | 世界行号减 13 | 2,080 |

每关生成 2,160 个高度值，较整图的 3,600 个减少 40%。这个比例只描述采样数量。游戏仍保留全部 80×45 格泥土和水流状态。第 12 行与第 39 行均在岩石范围外，水道保护和第二关的岩台判定仍使用世界坐标。第 1 版固定关卡不生成高度图。

在工作树根目录运行以下命令，复验[地形接缝、边界和旧版高度样本](../crates/weft-engine/tests/terrain.rs)及水流回放。

```sh
cargo test --locked -p weft-engine --lib seeded_hillsides
cargo test --locked -p weft-engine --test terrain --test water
cargo test --locked -p weft-engine --doc terrain
```
