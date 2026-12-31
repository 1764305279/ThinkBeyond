//! Metres, right-handed Y up. Anchors sit on the ground (Y = 0).
//! The pack selects the visuals only. Interactive IDs and actions live here.
use crate::TapAction;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SpatialMode {
    Scene3d,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Pack {
    Ruins1,
    Coast1,
}

impl Pack {
    pub fn id(self) -> &'static str {
        match self {
            Self::Ruins1 => "ruins1",
            Self::Coast1 => "coast1",
        }
    }
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GroundPoint {
    pub x: f32,
    pub z: f32,
}
impl GroundPoint {
    pub const fn new(x: f32, z: f32) -> Self {
        Self { x, z }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SpatialObject {
    pub id: String,
    pub at: GroundPoint,
    pub action: TapAction,
    pub visible: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Scene3dSpec {
    pub version: u8,
    pub mode: SpatialMode,
    pub pack: Pack,
    pub time: i32,
    pub target: i32,
    pub spawn: GroundPoint,
    pub checkpoint: GroundPoint,
    pub walls: Vec<GroundPoint>,
    pub objects: Vec<SpatialObject>,
    pub camera: f32,
    pub reach: f32,
}
impl Scene3dSpec {
    pub fn preset(pack: Pack) -> Self {
        use GroundPoint as P;
        let object = |id: &str, x, z, action, visible| SpatialObject {
            id: id.into(),
            at: P::new(x, z),
            action,
            visible,
        };
        let objects = match pack {
            Pack::Ruins1 => vec![
                object("key-1", -4., 3., TapAction::Take, true),
                object("key-2", 0., -1.3, TapAction::Take, true),
                object("key-3", 4., 3., TapAction::Take, true),
                object("gate", 0., -6., TapAction::Win, true),
            ],
            Pack::Coast1 => vec![
                object("beacon-1", -4., 0., TapAction::Light, true),
                object("beacon-2", 4., 0., TapAction::Light, true),
                object("boat", 0., -5.8, TapAction::Win, false),
            ],
        };
        Self {
            version: 1,
            mode: SpatialMode::Scene3d,
            pack,
            time: 60,
            target: objects.len() as i32 - 1,
            spawn: P::new(0., 5.5),
            checkpoint: P::new(0., 2.),
            walls: vec![P::new(0., 0.)],
            objects,
            camera: 5.8,
            reach: 2.15,
        }
    }
}
