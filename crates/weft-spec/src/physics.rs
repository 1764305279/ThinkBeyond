//! Versioned references to the built-in physics presets.
//!
//! A preset is intentionally a small data contract.  The solver, collision
//! layers, materials and terminal rules live in the Rust engine and are fixed
//! by the preset version.  A model may choose a preset and change the bounded
//! parameters below, but it cannot provide a formula or an arbitrary script.

use serde::{Deserialize, Serialize};

/// Current wire version for [`PhysicsPresetRef`].
pub const CURRENT_PHYSICS_VERSION: u8 = 1;

/// Physics that has a complete, deterministic template in the preset catalog.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PhysicsPresetId {
    Basketball,
    Billiards,
}

impl PhysicsPresetId {
    pub const fn display_name(self) -> &'static str {
        match self {
            Self::Basketball => "篮球",
            Self::Billiards => "台球",
        }
    }

    pub const fn all() -> &'static [Self] {
        &[Self::Basketball, Self::Billiards]
    }
}

/// Difficulty changes the registered shot assist and target tolerance.  It
/// never changes the collision solver or the fixed time step.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PhysicsDifficulty {
    Easy,
    Normal,
    Hard,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BasketballParameters {
    /// Number of successful baskets required to win.
    #[serde(rename = "shotCount")]
    pub shot_count: u16,
    #[serde(rename = "timeSeconds")]
    pub time_seconds: u16,
    pub difficulty: PhysicsDifficulty,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BilliardsParameters {
    /// Number of balls laid out on the table.  The cue ball is included.
    #[serde(rename = "ballCount")]
    pub ball_count: u8,
    #[serde(rename = "targetPotted")]
    pub target_potted: u8,
    #[serde(rename = "maxStrokes")]
    pub max_strokes: u16,
    #[serde(rename = "timeSeconds")]
    pub time_seconds: u16,
}

/// Safe, user-editable settings for a registered preset.  The untagged
/// payload keeps the JSON compact while `PhysicsPresetRef::validate` checks
/// that the payload agrees with the selected preset.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PhysicsParameters {
    Basketball(BasketballParameters),
    Billiards(BilliardsParameters),
}

/// A published reference to one deterministic physics template.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PhysicsPresetRef {
    pub preset: PhysicsPresetId,
    pub version: u8,
    pub parameters: PhysicsParameters,
}

impl PhysicsPresetRef {
    pub const fn basketball_default() -> Self {
        Self {
            preset: PhysicsPresetId::Basketball,
            version: CURRENT_PHYSICS_VERSION,
            parameters: PhysicsParameters::Basketball(BasketballParameters {
                shot_count: 8,
                time_seconds: 30,
                difficulty: PhysicsDifficulty::Normal,
            }),
        }
    }

    pub const fn billiards_default() -> Self {
        Self {
            preset: PhysicsPresetId::Billiards,
            version: CURRENT_PHYSICS_VERSION,
            parameters: PhysicsParameters::Billiards(BilliardsParameters {
                ball_count: 8,
                target_potted: 3,
                max_strokes: 20,
                time_seconds: 300,
            }),
        }
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.version != CURRENT_PHYSICS_VERSION {
            return Err(format!("暂不支持物理预设版本 {}。", self.version));
        }
        match (&self.preset, &self.parameters) {
            (PhysicsPresetId::Basketball, PhysicsParameters::Basketball(p)) => {
                if !(1..=99).contains(&p.shot_count) {
                    return Err("篮球目标进球数需要在 1 到 99 之间。".into());
                }
                if !(10..=600).contains(&p.time_seconds) {
                    return Err("篮球限时需要在 10 到 600 秒之间。".into());
                }
            }
            (PhysicsPresetId::Billiards, PhysicsParameters::Billiards(p)) => {
                if !(2..=16).contains(&p.ball_count) {
                    return Err("台球总数含白球，需要在 2 到 16 个之间。".into());
                }
                if !(1..p.ball_count).contains(&p.target_potted) {
                    return Err("白球不计分，目标至少为 1 且不能超过彩球数。".into());
                }
                if !(1..=300).contains(&p.max_strokes) {
                    return Err("台球杆数上限需要在 1 到 300 杆之间。".into());
                }
                if !(30..=1800).contains(&p.time_seconds) {
                    return Err("台球限时需要在 30 到 1800 秒之间。".into());
                }
            }
            (PhysicsPresetId::Basketball, PhysicsParameters::Billiards(_))
            | (PhysicsPresetId::Billiards, PhysicsParameters::Basketball(_)) => {
                return Err("物理预设和参数类型不一致。".into());
            }
        }
        Ok(())
    }

    /// Read a draft boundary and fill the version only when it is omitted.
    /// Unknown versions and fields remain errors so a newer preset cannot be
    /// silently interpreted as an older one.
    pub fn migrate_json(mut value: serde_json::Value) -> Result<Self, String> {
        if !value.is_object() {
            return Err("物理预设必须是对象。".into());
        }
        if value.get("version").is_none() {
            value["version"] = serde_json::json!(CURRENT_PHYSICS_VERSION);
        }
        let spec: Self =
            serde_json::from_value(value).map_err(|e| format!("物理预设无法读取：{e}"))?;
        spec.validate()?;
        Ok(spec)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn defaults_are_valid_and_round_trip() {
        for spec in [
            PhysicsPresetRef::basketball_default(),
            PhysicsPresetRef::billiards_default(),
        ] {
            spec.validate().unwrap();
            let value = serde_json::to_value(&spec).unwrap();
            assert_eq!(PhysicsPresetRef::migrate_json(value).unwrap(), spec);
        }
    }

    #[test]
    fn version_can_be_migrated_but_unknown_fields_cannot() {
        let legacy = json!({
            "preset": "basketball",
            "parameters": {"shotCount": 8, "timeSeconds": 30, "difficulty": "normal"}
        });
        assert_eq!(
            PhysicsPresetRef::migrate_json(legacy).unwrap(),
            PhysicsPresetRef::basketball_default()
        );
        let mut unknown = serde_json::to_value(PhysicsPresetRef::basketball_default()).unwrap();
        unknown["script"] = json!("ignored");
        assert!(PhysicsPresetRef::migrate_json(unknown).is_err());
    }

    #[test]
    fn only_object_balls_can_count_toward_the_goal() {
        for (count, target, valid) in [
            (1, 1, false),
            (2, 1, true),
            (8, 8, false),
            (16, 15, true),
            (17, 1, false),
        ] {
            let mut spec = PhysicsPresetRef::billiards_default();
            if let PhysicsParameters::Billiards(p) = &mut spec.parameters {
                p.ball_count = count;
                p.target_potted = target;
            }
            assert_eq!(spec.validate().is_ok(), valid, "{count}/{target}");
        }
    }

    #[test]
    fn mismatched_and_out_of_range_parameters_are_rejected() {
        let mut mismatch = PhysicsPresetRef::basketball_default();
        mismatch.preset = PhysicsPresetId::Billiards;
        assert!(mismatch.validate().is_err());

        let mut invalid = PhysicsPresetRef::billiards_default();
        if let PhysicsParameters::Billiards(params) = &mut invalid.parameters {
            params.target_potted = params.ball_count + 1;
        }
        assert!(invalid.validate().is_err());
    }
}
