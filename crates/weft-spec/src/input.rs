//! Host events for one running game. Milliseconds start at zero on start/resume.
//! Sequence numbers increase throughout a run, including across pauses.
use serde::{Deserialize, Serialize};

pub const INPUT_VERSION: u8 = 1;
pub const TICKS_PER_SECOND: u32 = 60;

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TimedInput {
    pub ms: f64,
    pub seq: u32,
    pub player: u8,
    pub device: Device,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Key {
    KeyW,
    KeyA,
    KeyS,
    KeyD,
    ArrowUp,
    ArrowLeft,
    ArrowDown,
    ArrowRight,
    KeyE,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum Device {
    Key { code: Key, down: bool },
    Pad { code: Key, down: bool },
    Pointer { x: f64, y: f64, phase: Phase },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Down,
    Move,
    Up,
}
