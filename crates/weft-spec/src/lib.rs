//! Stable wire format shared by the editor, game and published snapshots.
pub mod effects;
pub mod physics;
pub use physics::*;
mod terrain;
pub use terrain::TerrainSpec;

mod behavior;
pub use behavior::*;
pub mod input;
pub mod package;

use serde::{Deserialize, Serialize};

pub mod assets;
pub use assets::{
    AssetDimensions, AssetManifest, AssetManifestError, AssetRecord, AssetReference,
    CURRENT_ASSET_MANIFEST_VERSION,
};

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
    Sea,
    Hellas,
    Modern,
    Palace,
    Ink,
    Orbit,
    Egypt,
    Aurora,
    Gothic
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
    Mole,
    Fish,
    Salvage,
    Garden,
    Link,
    Chop,
    Bubble
});
impl Mode {
    /// Platform games share the seven-field format. Their target is a stage count.
    pub const fn is_platform(self) -> bool {
        matches!(self, Self::Jump | Self::Traps | Self::Duo)
    }
}

/// Salvage v1 uses points in "target" without changing the seven-field wire format.
/// The array index is a persistent parcel ID. Coordinates are in the 960x540 world.
pub const SALVAGE_V1: [(i32, i32, i32); 5] = [
    (480, 300, 10),
    (675, 360, 20),
    (260, 400, 30),
    (120, 230, 10),
    (840, 230, 20),
];
pub fn salvage_total() -> i32 {
    SALVAGE_V1.iter().map(|p| p.2).sum()
}

/// Garden v1 keeps the seven-field wire format: target is points, lives is
/// the number of flower colours (there is no health), speed is reserved.
pub const GARDEN_SIDE: usize = 6;
pub const GARDEN_COLORS: std::ops::RangeInclusive<i32> = 2..=6;
pub const GARDEN_DEFAULT_COLORS: i32 = 4;
pub const GARDEN_POINTS: i32 = 10;
pub const GARDEN_MAX: i32 = (GARDEN_SIDE * GARDEN_SIDE) as i32 * GARDEN_POINTS;

/// Link v1: one board, target pairs, time in seconds. The other five fields
/// keep their legacy types. Lives and speed do not affect this mode.
pub const LINK_DEFAULT_PAIRS: i32 = 12;
pub const LINK_MAX_PAIRS: i32 = 16;

pub const MAX_STAGES: i32 = 3;
wire_enum!(Item {
    Star,
    Gem,
    Light,
    Mail,
    Bullseye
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
    /// v1 keeps the original maps. v2 stores one seed for the whole course.
    #[serde(
        default,
        rename = "terrainSeed",
        skip_serializing_if = "Option::is_none"
    )]
    pub terrain_seed: Option<u32>,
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
            terrain_seed: None,
        }
    }
}

impl WaterSpec {
    pub fn validate(&self) -> Result<(), String> {
        if !matches!((self.version, self.terrain_seed), (1, None) | (2, Some(_))) {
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

wire_enum!(DuoMode { Duo });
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

// The first 3D revision uses a fixed diorama layout in metres. Object placements
// are on a decimetre grid to make repeated editor operations lossless.
wire_enum!(SpatialMode { Scene3d });

/// A parent contributes its translation. Yaw and scale are local to the model and collider.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Components {
    pub version: u8,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub parent: Option<String>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub reach: Option<u8>,
    #[serde(default)]
    pub yaw: i16,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub scale: Option<u16>,
    #[serde(default)]
    pub sensor: bool,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub collider: Option<Collider>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "shape", rename_all = "lowercase", deny_unknown_fields)]
pub enum Collider {
    Circle {
        radius: u8,
        #[serde(default)]
        solid: bool,
        #[serde(default)]
        opaque: bool,
    },
    Box {
        #[serde(rename = "halfX")]
        half_x: u8,
        #[serde(rename = "halfZ")]
        half_z: u8,
        #[serde(default)]
        solid: bool,
        #[serde(default)]
        opaque: bool,
    },
}
impl Collider {
    pub fn solid(&self) -> bool {
        match self {
            Self::Circle { solid, .. } | Self::Box { solid, .. } => *solid,
        }
    }
    pub fn opaque(&self) -> bool {
        match self {
            Self::Circle { opaque, .. } | Self::Box { opaque, .. } => *opaque,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SpatialEntity {
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub components: Option<Components>,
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
    /// Absent in legacy revisions. The selected atlas is a local catalog ID.
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub fx3d: Option<Box<SpatialEffects>>,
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

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SpatialStyle {
    Nova,
    Helix,
    Fountain,
    Orbit,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SpatialEffect {
    pub style: SpatialStyle,
    pub asset: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SpatialEffects {
    pub version: u8,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub interact: Option<SpatialEffect>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present"
    )]
    pub unlock: Option<SpatialEffect>,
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

/// The level selects a built-in cooperative course. Player positions and
/// switch states belong to a running game, never to the published version.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DuoSpec {
    pub version: u8,
    pub mode: DuoMode,
    pub theme: Theme,
    pub time: i32,
    pub lives: i32,
    pub level: i32,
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
