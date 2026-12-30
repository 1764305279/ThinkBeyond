//! Stable wire format shared by the editor, game and published snapshots.
use serde::{Deserialize, Serialize};

macro_rules! wire_enum {
    ($name:ident { $($variant:ident),+ }) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
        #[serde(rename_all = "lowercase")]
        pub enum $name { $($variant),+ }
    };
}

wire_enum!(Theme {
    Sky,
    Neon,
    Wood,
    Sea
});
wire_enum!(Mode {
    Collect,
    Avoid,
    Tap
});
wire_enum!(Item {
    Star,
    Gem,
    Light,
    Mail
});

// A separate wire type keeps legacy saves strict and byte-for-byte compatible.
wire_enum!(SceneMode { Scene });
wire_enum!(WaterMode { Water });

/// A water puzzle stores the starting level and per-level goals, never a live board.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WaterSpec {
    pub version: u8,
    pub mode: WaterMode,
    pub theme: Theme,
    pub time: i32,
    pub target: i32,
    pub level: i32,
}

impl Default for WaterSpec {
    fn default() -> Self {
        Self {
            version: 1,
            mode: WaterMode::Water,
            theme: Theme::Wood,
            time: 60,
            target: 30,
            level: 1,
        }
    }
}

impl WaterSpec {
    pub fn validate(&self) -> Result<(), String> {
        if self.version != 1 {
            return Err("暂不支持这个版本的挖土引水游戏。".into());
        }
        if !(1..=3).contains(&self.level) {
            return Err("请从第 1 至 3 关中选择起始关卡。".into());
        }
        if !(20..=180).contains(&self.time) {
            return Err("请将每关限时设为 20 至 180 秒。".into());
        }
        if !(10..=40).contains(&self.target) {
            return Err("请将每关目标设为 10 至 40 滴水。".into());
        }
        Ok(())
    }
}

wire_enum!(EntityKind {
    Key,
    Door,
    Beacon,
    Boat,
    Star,
    Gem
});
wire_enum!(TapAction { Take, Light, Win });
wire_enum!(CountAction { Activate });

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SceneSpec {
    pub version: u8,
    pub mode: SceneMode,
    pub theme: Theme,
    pub time: i32,
    pub entities: Vec<SceneEntity>,
    pub rules: Vec<SceneRule>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SceneEntity {
    pub id: String,
    pub kind: EntityKind,
    pub x: i32,
    pub y: i32,
    pub visible: bool,
    pub enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "event", rename_all = "lowercase", deny_unknown_fields)]
pub enum SceneRule {
    Tap {
        source: String,
        action: TapAction,
    },
    Count {
        value: i32,
        target: String,
        action: CountAction,
    },
}

/// Signed values allow the editor to explain invalid draft inputs before play.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GameSpec {
    pub theme: Theme,
    pub mode: Mode,
    pub time: i32,
    pub target: i32,
    pub lives: i32,
    pub speed: i32,
    pub item: Item,
}

impl Default for GameSpec {
    fn default() -> Self {
        Self {
            theme: Theme::Sky,
            mode: Mode::Collect,
            time: 45,
            target: 10,
            lives: 3,
            speed: 2,
            item: Item::Star,
        }
    }
}
