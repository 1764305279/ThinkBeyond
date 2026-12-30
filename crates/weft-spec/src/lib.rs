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

wire_enum!(DuelMode { Duel });
wire_enum!(BadmintonMode { Badminton });

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BadmintonSpec {
    pub mode: BadmintonMode,
    pub target: u32,
    /// Number of local players. In a solo match the opponent is the computer.
    pub players: u32,
}

impl Default for BadmintonSpec {
    fn default() -> Self {
        Self {
            mode: BadmintonMode::Badminton,
            target: 5,
            players: 1,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DuelSpec {
    pub mode: DuelMode,
    pub time: i32,
    pub hp: i32,
}

impl Default for DuelSpec {
    fn default() -> Self {
        Self {
            mode: DuelMode::Duel,
            time: 60,
            hp: 100,
        }
    }
}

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
