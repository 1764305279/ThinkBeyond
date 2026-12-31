//! Versioned scene behavior data shared by 2D and 3D.
use serde::{Deserialize, Serialize};

/// Versioned, data-only behavior composition. The engine is the only place
/// that executes these values. A missing behavior block keeps the legacy rule
/// path unchanged.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BehaviorSpec {
    pub version: u8,
    pub counters: Vec<NamedCounter>,
    pub variables: Vec<NamedVariable>,
    pub timers: Vec<NamedTimer>,
    pub events: Vec<BehaviorEvent>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NamedCounter {
    pub id: String,
    pub value: i32,
    pub target: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NamedVariable {
    pub id: String,
    pub value: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NamedTimer {
    pub id: String,
    /// Duration in whole seconds. Runtime state is tracked in fixed
    /// ticks and is never written back into the project file.
    pub duration: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BehaviorEvent {
    pub id: String,
    pub trigger: BehaviorTrigger,
    pub conditions: Vec<BehaviorCondition>,
    pub actions: Vec<BehaviorAction>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "trigger", rename_all = "snake_case", deny_unknown_fields)]
pub enum BehaviorTrigger {
    Start,
    Interact { entity: String },
    CounterReached { counter: String },
    VariableChanged { variable: String },
    TimerElapsed { timer: String },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "condition", rename_all = "snake_case", deny_unknown_fields)]
pub enum BehaviorCondition {
    Always,
    CounterAtLeast { counter: String, value: i32 },
    VariableEquals { variable: String, value: i32 },
    EntityActive { entity: String },
    EntityEnabled { entity: String },
    TimerRunning { timer: String },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "action", rename_all = "snake_case", deny_unknown_fields)]
pub enum BehaviorAction {
    SetEntityEnabled { entity: String, enabled: bool },
    SetEntityVisible { entity: String, visible: bool },
    SetEntityActive { entity: String, active: bool },
    IncrementCounter { counter: String, amount: i32 },
    SetVariable { variable: String, value: i32 },
    StartTimer { timer: String },
    StopTimer { timer: String },
    Win,
    Lose,
}

impl BehaviorSpec {
    pub const VERSION: u8 = 1;

    /// Convert the pre-versioned behavior draft to the current wire version.
    /// Scene documents themselves do not need migration because their
    /// optional behavior field remains absent.
    pub fn migrate_json(mut value: serde_json::Value) -> Result<Self, String> {
        if !value.is_object() {
            return Err("行为数据必须是对象。".into());
        }
        if value.get("version").is_none() {
            value["version"] = serde_json::json!(Self::VERSION);
        }
        let spec: Self =
            serde_json::from_value(value).map_err(|e| format!("行为数据无法迁移：{e}"))?;
        if spec.version != Self::VERSION {
            return Err(format!("暂不支持行为数据版本 {}。", spec.version));
        }
        Ok(spec)
    }
}
