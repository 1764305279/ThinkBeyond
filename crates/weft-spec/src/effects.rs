//! Optional presentation settings beside (never inside) the seven-field GameSpec.
use serde::{Deserialize, Serialize};

pub const MAX_LAYERS: usize = 4;
pub const MAX_PARTICLES: usize = 256;
pub const MAX_DURATION_MS: u16 = 3000;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Event {
    Pickup,
    Damage,
    Win,
    Loss,
}

impl Event {
    pub const ALL: [Self; 4] = [Self::Pickup, Self::Damage, Self::Win, Self::Loss];

    pub fn name(self) -> &'static str {
        match self {
            Self::Pickup => "拾取",
            Self::Damage => "受伤",
            Self::Win => "胜利",
            Self::Loss => "失败",
        }
    }
}

/// Missing bindings inherit the built-in response. An empty list disables it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Effects {
    pub schema_version: u8,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pickup: Option<Vec<Layer>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub damage: Option<Vec<Layer>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub win: Option<Vec<Layer>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub loss: Option<Vec<Layer>>,
}

impl Default for Effects {
    fn default() -> Self {
        Self {
            schema_version: 1,
            pickup: None,
            damage: None,
            win: None,
            loss: None,
        }
    }
}

// Keep the flat v1 wire format and reject additional fields on both levels.
macro_rules! layers {
    ($($preset:ident),+) => {
        #[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
        #[serde(tag = "preset", rename_all = "camelCase", rename_all_fields = "camelCase", deny_unknown_fields)]
        pub enum Layer {
            $($preset {
                id: String,
                version: u8,
                #[serde(default)]
                delay_ms: u16,
                params: $preset,
            }),+
        }

        impl Layer {
            fn header(&self) -> (&str, u8, u16, u16) {
                match self {
                    $(Self::$preset { id, version, delay_ms, params } =>
                        (id, *version, *delay_ms, params.duration_ms)),+
                }
            }
        }
    }
}
layers!(Burst, Ring, Glow, Shake, Confetti, Motif, Sprite);

/// Only a local catalog key travels in a revision. No paths or image data.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Sprite {
    pub asset: String,
    pub frames: u16,
    pub radius_px: u16,
    pub duration_ms: u16,
}

/// Stable, built-in shapes. Projects never supply paths or executable artwork.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Style {
    Slash,
    Wave,
    Spear,
    Muzzle,
    Cannon,
    Arrow,
    Flight,
    Wings,
    Lotus,
    Swords,
    Tribulation,
    Quest,
    Target,
    Guide,
    Portal,
    Complete,
    Fire,
    Frost,
    Bolt,
    Wind,
    Tide,
    Shield,
    Heal,
    Poison,
    Critical,
    Stun,
    Dash,
    Boost,
    Jump,
    Land,
    Snow,
    Rain,
    Petals,
    Fireflies,
    Meteor,
    Coin,
    Chest,
    Level,
    Match,
    Firework,
    Crosscut,
    BladeDance,
    Swordfall,
    Ricochet,
    Railgun,
    Barrage,
    Talisman,
    Ascend,
    Taiji,
    Blink,
    Roar,
    Revive,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Motif {
    pub style: Style,
    pub color: String,
    pub accent: String,
    pub radius_px: u16,
    pub duration_ms: u16,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Shape {
    #[default]
    Square,
    Star,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Burst {
    pub color: String,
    pub count: u8,
    pub duration_ms: u16,
    #[serde(default = "default_speed")]
    pub speed_px_per_sec: u16,
    #[serde(default)]
    pub shape: Shape,
}

fn default_speed() -> u16 {
    130
}
fn default_line() -> u8 {
    4
}
fn default_intensity() -> u8 {
    75
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Ring {
    pub color: String,
    pub radius_px: u16,
    #[serde(default = "default_line")]
    pub line_width_px: u8,
    pub duration_ms: u16,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Glow {
    pub color: String,
    pub radius_px: u16,
    #[serde(default = "default_intensity")]
    pub intensity: u8,
    pub duration_ms: u16,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Shake {
    pub amplitude_px: u8,
    pub duration_ms: u16,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Confetti {
    pub colors: Vec<String>,
    pub count: u8,
    pub speed_px_per_sec: u16,
    pub duration_ms: u16,
}

fn color(value: &str) -> bool {
    value.len() == 7
        && value.starts_with('#')
        && value.as_bytes()[1..].iter().all(u8::is_ascii_hexdigit)
}

fn particles(count: u8, speed: u16) -> Result<(), &'static str> {
    if !(1..=64).contains(&count) || !(1..=600).contains(&speed) {
        return Err("粒子数量应为 1 到 64，速度应为每秒 1 到 600 像素。");
    }
    Ok(())
}

impl Layer {
    fn check(&self, event: Event, has_shake: &mut bool) -> Result<(), &'static str> {
        match self {
            Self::Sprite { params, .. } => {
                if !(1..=64).contains(&params.asset.len())
                    || !params
                        .asset
                        .bytes()
                        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
                    || !(1..=256).contains(&params.frames)
                    || !(1..=480).contains(&params.radius_px)
                {
                    return Err("请从素材库选择有效图集，半径应为 1 到 480 像素。");
                }
            }
            Self::Motif { params, .. } => {
                if !color(&params.color) || !color(&params.accent) {
                    return Err("主色和辅色请使用 #RRGGBB 格式。");
                }
                if !(1..=480).contains(&params.radius_px) {
                    return Err("图形半径应为 1 到 480 像素。");
                }
            }
            Self::Burst { params, .. } => {
                if !color(&params.color) {
                    return Err("颜色请使用 #RRGGBB 格式。");
                }
                particles(params.count, params.speed_px_per_sec)?;
            }
            Self::Ring { params, .. } => {
                if !color(&params.color) {
                    return Err("颜色请使用 #RRGGBB 格式。");
                }
                if !(1..=480).contains(&params.radius_px)
                    || !(1..=24).contains(&params.line_width_px)
                {
                    return Err("光圈半径应为 1 到 480 像素，线宽应为 1 到 24 像素。");
                }
            }
            Self::Glow { params, .. } => {
                if !color(&params.color) {
                    return Err("颜色请使用 #RRGGBB 格式。");
                }
                if !(1..=480).contains(&params.radius_px) || !(1..=100).contains(&params.intensity)
                {
                    return Err("柔光半径应为 1 到 480 像素，亮度应为 1 到 100%。");
                }
            }
            Self::Shake { params, .. } => {
                if event != Event::Damage || *has_shake {
                    return Err("只有受伤时可使用一层震屏。");
                }
                if !(1..=12).contains(&params.amplitude_px) {
                    return Err("震屏幅度应为 1 到 12 像素。");
                }
                *has_shake = true;
            }
            Self::Confetti { params, .. } => {
                if event != Event::Win {
                    return Err("彩纸只能用于胜利。");
                }
                if !(1..=6).contains(&params.colors.len())
                    || !params.colors.iter().all(|c| color(c))
                {
                    return Err("彩纸需要 1 到 6 种 #RRGGBB 颜色。");
                }
                particles(params.count, params.speed_px_per_sec)?;
            }
        }
        Ok(())
    }
}

impl Effects {
    pub fn validate(&self) -> Result<(), String> {
        if self.schema_version != 1 {
            return Err("不支持这个特效版本，请使用版本 1。".into());
        }
        for (event, binding) in
            Event::ALL
                .into_iter()
                .zip([&self.pickup, &self.damage, &self.win, &self.loss])
        {
            let Some(layers) = binding else { continue };
            let name = event.name();
            if layers.len() > MAX_LAYERS {
                return Err(format!("{name}特效最多支持 {MAX_LAYERS} 层。"));
            }
            let mut ids = Vec::new();
            let mut has_shake = false;
            for (index, layer) in layers.iter().enumerate() {
                let error = |message: &str| format!("{name}特效第 {} 层，{message}", index + 1);
                let (id, version, delay, duration) = layer.header();
                if id.trim().is_empty()
                    || id.len() > 64
                    || id.chars().any(char::is_control)
                    || ids.contains(&id)
                {
                    return Err(error("请使用不重复的图层 ID，长度为 1 到 64 字节。"));
                }
                ids.push(id);
                if version != 1 {
                    return Err(error("预设仅支持版本 1。"));
                }
                if duration == 0 || delay.saturating_add(duration) > MAX_DURATION_MS {
                    return Err(error("时长须大于 0，延迟与时长合计不超过 3000 毫秒。"));
                }
                layer.check(event, &mut has_shake).map_err(error)?;
            }
        }
        Ok(())
    }

    /// Resolve once per game. Old works have no end-of-game decorations.
    pub fn resolve(self) -> Result<[Vec<Layer>; 4], String> {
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
                shape: Shape::Square,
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
            self.win.unwrap_or_default(),
            self.loss.unwrap_or_default(),
        ])
    }

    pub fn resolved(self) -> Result<Self, String> {
        let [pickup, damage, win, loss] = self.resolve()?.map(Some);
        Ok(Self {
            schema_version: 1,
            pickup,
            damage,
            win,
            loss,
        })
    }
}
