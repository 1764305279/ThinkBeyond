//! Version 1 terrain. Four octaves of smooth value noise, sampled in integer
//! arithmetic so a saved seed gives identical elevations on native and WASM.
use crate::Random;
use serde::Serialize;
use weft_spec::TerrainSpec;

/// Row-major elevations in 0..=255, with (0, 0) at the top left.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct HeightMap {
    width: u16,
    height: u16,
    heights: Vec<u8>,
}

impl HeightMap {
    pub fn generate(spec: TerrainSpec) -> Result<Self, String> {
        spec.validate()?;
        let TerrainSpec {
            width,
            height,
            seed,
            scale,
            roughness,
            ..
        } = spec;
        let scale = u32::from(scale);
        let r = u32::from(roughness);
        let weights = [1_000_000, r * 10_000, r * r * 100, r * r * r];
        let total: u32 = weights.iter().sum();
        let mut heights = Vec::with_capacity(usize::from(width) * usize::from(height));
        for y in 0..u32::from(height) {
            for x in 0..u32::from(width) {
                let mut sum = 0;
                for (octave, weight) in weights.iter().enumerate() {
                    if *weight == 0 {
                        break;
                    }
                    sum += weight * noise(seed, octave, x << octave, y << octave, scale);
                }
                // At most 4 * 1_000_000 * 255, even at maximum roughness.
                heights.push(((sum + total / 2) / total) as u8);
            }
        }
        Ok(Self {
            width,
            height,
            heights,
        })
    }

    pub fn heights(&self) -> &[u8] {
        &self.heights
    }

    pub fn elevation(&self, x: usize, y: usize) -> Option<u8> {
        let width = usize::from(self.width);
        (x < width && y < usize::from(self.height)).then(|| self.heights[y * width + x])
    }
}

fn noise(seed: u32, octave: usize, x: u32, y: u32, scale: u32) -> u32 {
    // Index each control point directly. Resizing or looking up a different
    // octave never consumes the game's RNG. The largest coordinate is 1021.
    let value = |col: u32, row: u32| {
        let key = (u64::from(seed) << 32)
            | ((octave as u64) << 24)
            | (u64::from(row) << 12)
            | u64::from(col);
        (Random(key).next_u64() >> 56) as u32
    };
    // Cubic smoothstep 3t² - 2t³ with common denominator scale³.
    let denominator = scale.pow(3);
    let blend = |a, b, offset| {
        let w = offset * offset * (3 * scale - 2 * offset);
        (a * (denominator - w) + b * w + denominator / 2) / denominator
    };
    let col = x / scale;
    let row = y / scale;
    let horizontal = |row| blend(value(col, row), value(col + 1, row), x % scale);
    blend(horizontal(row), horizontal(row + 1), y % scale)
}
