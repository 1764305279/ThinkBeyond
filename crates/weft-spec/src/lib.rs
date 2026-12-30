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
    Tap,
    Snake,
    Bricks,
    Memory,
    Mole,
    Fish
});
wire_enum!(Item {
    Star,
    Gem,
    Light,
    Mail
});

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
