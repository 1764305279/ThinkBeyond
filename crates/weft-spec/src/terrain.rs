use serde::{Deserialize, Serialize};

/// A reproducible height field. Scale is the spacing of the coarsest control
/// points in cells. Roughness is the percentage of amplitude kept per octave.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TerrainSpec {
    pub version: u8,
    pub seed: u32,
    pub width: u16,
    pub height: u16,
    pub scale: u16,
    pub roughness: u8,
}

impl Default for TerrainSpec {
    fn default() -> Self {
        Self {
            version: 1,
            seed: 0,
            width: 80,
            height: 45,
            scale: 16,
            roughness: 50,
        }
    }
}

impl TerrainSpec {
    pub fn validate(&self) -> Result<(), String> {
        if self.version != 1 {
            return Err("暂不支持这个地形生成版本。".into());
        }
        if !(1..=256).contains(&self.width) || !(1..=256).contains(&self.height) {
            return Err("请将地形宽度和高度设为 1 至 256 格。".into());
        }
        if !(2..=128).contains(&self.scale) || self.roughness > 100 {
            return Err("请将地形尺度设为 2 至 128 格，粗糙度设为 0 至 100。".into());
        }
        Ok(())
    }
}
