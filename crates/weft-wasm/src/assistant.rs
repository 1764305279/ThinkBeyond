//! One pending, validated proposal per editor. The host can confirm a request
//! but cannot substitute a different operation list or a different baseline.
use serde::{Deserialize, Serialize};
use weft_engine::{scene, spatial};
use weft_spec::{EntityKind, GameSpec, Item, Mode, Scene3dSpec, SceneRule, SceneSpec, Theme};

const STALE: &str = "草稿或选区已更新，预演已失效。请重新预演。";
const INVALID: &str = "这项操作不适用于当前草稿，整条要求未应用。";

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Draft {
    Classic(GameSpec),
    Scene(SceneSpec),
    Spatial(Scene3dSpec),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Region {
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
    All,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(untagged, deny_unknown_fields)]
pub enum Selection {
    Entity { id: String },
    Area { region: Region },
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Context {
    pub base_revision: u32,
    pub selection: Option<Selection>,
    pub old: Draft,
}

impl Draft {
    fn validate(&self) -> Result<(), String> {
        match self {
            Self::Classic(c) => weft_rules::validate(c),
            Self::Scene(c) => scene::validate(c),
            Self::Spatial(c) => spatial::validate(c),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(tag = "op", rename_all = "camelCase")]
enum Operation {
    SetTheme { value: Theme },
    SetMode { value: Mode },
    SetTime { value: i32 },
    SetTarget { value: i32 },
    SetLives { value: i32 },
    SetSpeed { value: i32 },
    SetItem { value: Item },
    MoveEntity { id: String, x: i32, y: i32 },
    SetKind { id: String, value: EntityKind },
    StartScene { value: SceneSpec },
}

fn goal(rules: &[SceneRule]) -> Option<i32> {
    rules.iter().find_map(|r| match r {
        SceneRule::Count { value, .. } => Some(*value),
        _ => None,
    })
}

impl Operation {
    fn execute(&self, draft: &mut Draft) -> Result<(), String> {
        use Draft::*;
        use Operation::*;
        match (self, draft) {
            (SetTheme { value }, Classic(c)) => c.theme = *value,
            (SetTheme { value }, Scene(c)) => c.theme = *value,
            (SetTheme { value }, Spatial(c)) => c.theme = *value,
            (SetMode { value }, Classic(c)) => c.mode = *value,
            (SetTime { value }, Classic(c)) => c.time = *value,
            (SetTime { value }, Scene(c)) => c.time = *value,
            (SetTime { value }, Spatial(c)) => c.time = *value,
            (SetLives { value }, Classic(c)) => c.lives = *value,
            (SetSpeed { value }, Classic(c)) => c.speed = *value,
            (SetItem { value }, Classic(c)) => c.item = *value,
            (SetTarget { value }, Classic(c)) => c.target = *value,
            (
                SetTarget { value },
                Scene(SceneSpec { rules, .. }) | Spatial(Scene3dSpec { rules, .. }),
            ) => {
                for rule in rules {
                    if let SceneRule::Count { value: count, .. } = rule {
                        *count = *value
                    }
                }
            }
            (MoveEntity { id, x, y }, Scene(c)) => {
                let e = c.entities.iter_mut().find(|e| &e.id == id).ok_or(STALE)?;
                (e.x, e.y) = (*x, *y);
            }
            (SetKind { id, value }, Scene(c)) => {
                c.entities
                    .iter_mut()
                    .find(|e| &e.id == id)
                    .ok_or(STALE)?
                    .kind = *value;
            }
            (StartScene { value }, d @ Classic(_)) => *d = Scene(value.clone()),
            _ => return Err(INVALID.into()),
        }
        Ok(())
    }
}

fn operations(old: &Draft, next: &Draft) -> Result<Vec<Operation>, String> {
    use Draft::*;
    use Operation::*;
    let mut ops = Vec::new();
    macro_rules! set {
        ($op:ident, $a:expr, $b:expr) => {
            if $a != $b {
                ops.push($op { value: $b });
            }
        };
    }
    match (old, next) {
        (Classic(a), Classic(b)) => {
            set!(SetTheme, a.theme, b.theme);
            set!(SetMode, a.mode, b.mode);
            set!(SetTime, a.time, b.time);
            set!(SetTarget, a.target, b.target);
            set!(SetLives, a.lives, b.lives);
            set!(SetSpeed, a.speed, b.speed);
            set!(SetItem, a.item, b.item);
        }
        (Classic(_), Scene(value)) => ops.push(StartScene {
            value: value.clone(),
        }),
        (Scene(a), Scene(b)) => {
            set!(SetTheme, a.theme, b.theme);
            set!(SetTime, a.time, b.time);
            set!(
                SetTarget,
                goal(&a.rules).ok_or(INVALID)?,
                goal(&b.rules).ok_or(INVALID)?
            );
            for (from, to) in a.entities.iter().zip(&b.entities) {
                if (from.x, from.y) != (to.x, to.y) {
                    ops.push(MoveEntity {
                        id: from.id.clone(),
                        x: to.x,
                        y: to.y,
                    });
                }
                if from.kind != to.kind {
                    ops.push(SetKind {
                        id: from.id.clone(),
                        value: to.kind,
                    });
                }
            }
        }
        (Spatial(a), Spatial(b)) => {
            set!(SetTheme, a.theme, b.theme);
            set!(SetTime, a.time, b.time);
            set!(
                SetTarget,
                goal(&a.rules).ok_or(INVALID)?,
                goal(&b.rules).ok_or(INVALID)?
            );
        }
        _ => return Err(INVALID.into()),
    }
    Ok(ops)
}

fn selection_ops(
    scene: &SceneSpec,
    selection: &Selection,
    text: &str,
) -> Result<Vec<Operation>, String> {
    let selected = scene
        .entities
        .iter()
        .filter(|e| match selection {
            Selection::Entity { id } => e.id == *id,
            Selection::Area { region } => match region {
                Region::TopLeft => e.x < 480 && e.y < 270,
                Region::TopRight => e.x >= 480 && e.y < 270,
                Region::BottomLeft => e.x < 480 && e.y >= 270,
                Region::BottomRight => e.x >= 480 && e.y >= 270,
                Region::All => true,
            },
        })
        .collect::<Vec<_>>();
    if selected.is_empty() {
        return Err("选区里没有对象，请重新选择。".into());
    }
    let mut ops = Vec::new();
    let mut moved = false;
    let mut styled = false;
    let prompt: String = text.chars().filter(|ch| !ch.is_whitespace()).collect();
    for part in prompt
        .split(['，', ',', '。', '；', ';', '并'])
        .filter(|s| !s.is_empty())
    {
        let part = part.strip_prefix('请').unwrap_or(part);
        let part = part.strip_prefix(['把', '将']).unwrap_or(part);
        let part = [
            "这个对象",
            "这个区域",
            "选中的对象",
            "这个",
            "这些",
            "它们",
            "它",
            "这里",
        ]
        .iter()
        .find_map(|p| part.strip_prefix(p))
        .unwrap_or(part);
        if let Some(kind) = ["改成", "改为", "换成", "变成"]
            .iter()
            .find_map(|p| part.strip_prefix(p))
        {
            if styled {
                return Err("一次只能选择一种外观，整条要求未应用。".into());
            }
            styled = true;
            let value = match kind {
                "星星" => EntityKind::Star,
                "宝石" => EntityKind::Gem,
                "钥匙" => EntityKind::Key,
                "灯塔" => EntityKind::Beacon,
                "救援船" => EntityKind::Boat,
                "门" | "大门" => EntityKind::Door,
                _ => return Err(format!("不支持外观“{kind}”，整条要求未应用。")),
            };
            for e in &selected {
                if e.kind != value {
                    ops.push(Operation::SetKind {
                        id: e.id.clone(),
                        value,
                    })
                }
            }
        } else if let Some(place) = ["移到", "移动到", "放到", "放在", "移至"]
            .iter()
            .find_map(|p| part.strip_prefix(p))
        {
            if moved || selected.len() != 1 {
                return Err("移动时请选择单个对象和一个位置。".into());
            }
            moved = true;
            let (x, y) = match place {
                "左上角" => (120, 132),
                "右上角" => (840, 132),
                "左下角" => (120, 410),
                "右下角" => (840, 410),
                "中间" | "中心" => (480, 270),
                _ => return Err(format!("不支持位置“{place}”，整条要求未应用。")),
            };
            let e = selected[0];
            if (e.x, e.y) != (x, y) {
                ops.push(Operation::MoveEntity {
                    id: e.id.clone(),
                    x,
                    y,
                })
            }
        } else {
            return Err(format!("选区不支持“{part}”，整条要求未应用。"));
        }
    }
    Ok(ops)
}

#[derive(Debug)]
struct Proposal {
    id: u32,
    context: Context,
    operations: Vec<Operation>,
}

impl Proposal {
    fn execute(&self) -> Result<Draft, String> {
        if self.operations.is_empty() {
            return Err("这组设置已在使用中。".into());
        }
        let mut result = self.context.old.clone();
        for op in &self.operations {
            op.execute(&mut result)?
        }
        result.validate()?;
        Ok(result)
    }
}

#[derive(Default)]
pub struct Assistant {
    serial: u32,
    pending: Option<Proposal>,
}

impl Assistant {
    pub fn preview(
        &mut self,
        context: Context,
        candidate: Option<Draft>,
        text: Option<String>,
    ) -> Result<serde_json::Value, String> {
        self.pending = None;
        context.old.validate()?;
        let operations = match (
            &context.old,
            &context.selection,
            &candidate,
            text.as_deref(),
        ) {
            (Draft::Scene(c), Some(selection), None, Some(prompt)) => {
                selection_ops(c, selection, prompt)?
            }
            (old, None, Some(next), None) => {
                next.validate()?;
                operations(old, next)?
            }
            _ => return Err(INVALID.into()),
        };
        self.serial = self.serial.checked_add(1).ok_or(STALE)?;
        let proposal = Proposal {
            id: self.serial,
            context,
            operations,
        };
        let cfg = proposal.execute()?;
        // Require a lossless round trip. This also rejects attempts to slip in
        // unrelated changes to scene IDs, event bindings, visibility or models.
        if candidate.is_some_and(|requested| requested != cfg) {
            return Err(INVALID.into());
        }
        let response = serde_json::json!({
            "requestId":proposal.id, "baseRevision":proposal.context.base_revision,
            "operations":proposal.operations, "cfg":cfg, "error":""
        });
        self.pending = Some(proposal);
        Ok(response)
    }

    pub fn apply(&mut self, id: u32, context: Context) -> Result<Draft, String> {
        if !self.pending.as_ref().is_some_and(|p| p.id == id) {
            return Err(STALE.into());
        }
        let p = self.pending.take().ok_or(STALE)?;
        if p.context.base_revision != context.base_revision
            || p.context.old != context.old
            || p.context.selection != context.selection
        {
            return Err(STALE.into());
        }
        p.execute()
    }

    pub fn cancel(&mut self, id: u32) {
        if self.pending.as_ref().is_some_and(|p| p.id == id) {
            self.pending = None
        }
    }
}
