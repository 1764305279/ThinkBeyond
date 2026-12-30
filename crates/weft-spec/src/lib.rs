//! Stable wire format shared by the editor, game and published snapshots.
mod behavior;
pub use behavior::*;
pub mod input;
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
    Jump,
    Traps,
    Duo,
    Snake,
    Bricks,
    Memory,
    Mole
});
impl Mode {
    /// Platform games share the seven-field format. Their target is a stage count.
    pub const fn is_platform(self) -> bool {
        matches!(self, Self::Jump | Self::Traps | Self::Duo)
    }
}

pub const MAX_STAGES: i32 = 3;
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

// The first 3D revision uses a fixed diorama layout in metres. Object placements
// are on a decimetre grid to make repeated editor operations lossless.
wire_enum!(SpatialMode { Scene3d });

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SpatialEntity {
    pub id: String,
    pub kind: EntityKind,
    pub model: ModelRef,
    pub x: i32,
    pub z: i32,
    pub visible: bool,
    pub enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SpatialWall {
    pub id: String,
    pub model: ModelRef,
    pub x: i32,
    pub z: i32,
}

/// v4 partitions the non-exit entities by stable ID. Members of this group
/// contribute only to its threshold. Both groups guard the same exit.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CountGroup {
    pub sources: Vec<String>,
    pub value: i32,
}

// Optional revision fields may be absent on the wire, but never null.
fn present<'de, D: serde::Deserializer<'de>, T: Deserialize<'de>>(
    d: D,
) -> Result<Option<T>, D::Error> {
    T::deserialize(d).map(Some)
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Scene3dSpec {
    pub version: u8,
    pub mode: SpatialMode,
    pub theme: Theme,
    pub time: i32,
    pub stage: ModelRef,
    pub actor: ModelRef,
    pub marker: ModelRef,
    /// v3 uses the baked stage. v4 requires one independent wall, in decimetres.
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub wall: Option<SpatialWall>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub secondary: Option<CountGroup>,
    pub entities: Vec<SpatialEntity>,
    pub rules: Vec<SceneRule>,
    /// Optional stage-3 behavior composition. Its absence preserves the v3
    /// scene wire shape and the legacy rule executor.
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub behaviors: Option<BehaviorSpec>,
}

impl Scene3dSpec {
    pub fn resources(&self) -> impl Iterator<Item = &ModelRef> {
        [&self.stage, &self.actor, &self.marker]
            .into_iter()
            .chain(self.wall.iter().map(|w| &w.model))
            .chain(self.entities.iter().map(|e| &e.model))
    }
}

/// Resource identity is independent from the IDs of its placed instances.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ModelRef {
    pub id: String,
    pub version: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ModelView {
    pub version: u8,
    pub model: ModelRef,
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
    /// Optional stage-3 behavior composition. Old v2 documents omit it.
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub behaviors: Option<BehaviorSpec>,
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
