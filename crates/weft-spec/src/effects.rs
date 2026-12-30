//! Optional presentation settings beside (never inside) the seven-field GameSpec.
use serde::{Deserialize, Serialize};

pub const MAX_LAYERS: usize = 4;
pub const MAX_PARTICLES: usize = 256;

/// A missing binding inherits the built-in response. An empty list disables it.
/// Version 1 covers hit-point bursts and screen shake on damage.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Effects {
    pub schema_version: u8,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pickup: Option<Vec<Layer>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub damage: Option<Vec<Layer>>,
}

impl Default for Effects {
    fn default() -> Self {
        Self {
            schema_version: 1,
            pickup: None,
            damage: None,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "preset",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum Layer {
    Burst {
        id: String,
        version: u8,
        #[serde(default)]
        delay_ms: u16,
        params: Burst,
    },
    Shake {
        id: String,
        version: u8,
        #[serde(default)]
        delay_ms: u16,
        params: Shake,
    },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Burst {
    pub color: String,
    pub count: u8,
    pub duration_ms: u16,
    #[serde(default = "default_speed")]
    pub speed_px_per_sec: u16,
}

fn default_speed() -> u16 {
    130
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Shake {
    pub amplitude_px: u8,
    pub duration_ms: u16,
}

impl Effects {
    pub fn validate(&self) -> Result<(), String> {
        if self.schema_version != 1 {
            return Err("不支持这个特效版本，请使用版本 1。".into());
        }
        for (name, binding, damage) in [("拾取", &self.pickup, false), ("受伤", &self.damage, true)]
        {
            let Some(layers) = binding else { continue };
            if layers.len() > MAX_LAYERS {
                return Err(format!("{name}特效最多支持 {MAX_LAYERS} 层。"));
            }
            let mut ids = Vec::new();
            let mut has_shake = false;
            for (index, layer) in layers.iter().enumerate() {
                let error = |message: &str| format!("{name}特效第 {} 层，{message}", index + 1);
                let (id, version, delay, duration) = match layer {
                    Layer::Burst {
                        id,
                        version,
                        delay_ms,
                        params,
                    } => {
                        if params.color.len() != 7
                            || !params.color.starts_with('#')
                            || !params.color.as_bytes()[1..]
                                .iter()
                                .all(u8::is_ascii_hexdigit)
                        {
                            return Err(error("颜色请使用 #RRGGBB 格式。"));
                        }
                        if !(1..=64).contains(&params.count)
                            || !(1..=600).contains(&params.speed_px_per_sec)
                        {
                            return Err(error(
                                "粒子数量应为 1 到 64，速度应为每秒 1 到 600 像素。",
                            ));
                        }
                        (id, version, delay_ms, params.duration_ms)
                    }
                    Layer::Shake {
                        id,
                        version,
                        delay_ms,
                        params,
                    } => {
                        if !damage || has_shake {
                            return Err(error("只有受伤时可使用一层震屏。"));
                        }
                        if !(1..=12).contains(&params.amplitude_px) {
                            return Err(error("震屏幅度应为 1 到 12 像素。"));
                        }
                        has_shake = true;
                        (id, version, delay_ms, params.duration_ms)
                    }
                };
                if id.is_empty()
                    || id.len() > 64
                    || id.chars().any(char::is_control)
                    || ids.contains(&id)
                {
                    return Err(error("请使用不重复的图层 ID，长度为 1 到 64 字节。"));
                }
                ids.push(id);
                if *version != 1 {
                    return Err(error("预设仅支持版本 1。"));
                }
                if duration == 0 || u32::from(*delay) + u32::from(duration) > 3000 {
                    return Err(error("时长须大于 0，延迟与时长合计不超过 3000 毫秒。"));
                }
            }
        }
        Ok(())
    }

    /// Resolve inheritance once per game, never stack custom and default layers.
    pub fn resolve(self) -> Result<[Vec<Layer>; 2], String> {
        self.validate()?;
        let burst = |color: &str| Layer::Burst {
            id: "burst".into(),
            version: 1,
            delay_ms: 0,
            params: Burst {
                color: color.into(),
                count: 12,
                duration_ms: 500,
                speed_px_per_sec: default_speed(),
            },
        };
        Ok([
            self.pickup.unwrap_or_else(|| vec![burst("#fff6a6")]),
            self.damage.unwrap_or_else(|| {
                vec![
                    burst("#ff4061"),
                    Layer::Shake {
                        id: "shake".into(),
                        version: 1,
                        delay_ms: 0,
                        params: Shake {
                            amplitude_px: 5,
                            duration_ms: 200,
                        },
                    },
                ]
            }),
        ])
    }
}
