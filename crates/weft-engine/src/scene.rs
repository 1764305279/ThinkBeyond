//! Bounded, data-driven scenes. Resolve all references before exposing a game.
//! Artwork and theme have no effect on the actions assigned to an entity.

use crate::{EPS, Outcome};
use serde::Serialize;
use weft_spec::{CountAction, SceneEntity, SceneRule, SceneSpec, TapAction};

const RADIUS: i32 = 44;

fn check_entities(entities: &[SceneEntity]) -> Result<(), String> {
    if !(2..=12).contains(&entities.len()) {
        return Err("场景需要 2 到 12 个对象，包含一个通关对象。".into());
    }
    for (i, entity) in entities.iter().enumerate() {
        if !(60..=900).contains(&entity.x) || !(100..=470).contains(&entity.y) {
            return Err(format!("对象 {} 超出可点击范围，请移回场景。", entity.id));
        }
        // Coordinates of this object and all preceding objects are now bounded.
        for prev in &entities[..i] {
            let dx = prev.x - entity.x;
            let dy = prev.y - entity.y;
            if dx * dx + dy * dy < (2 * RADIUS).pow(2) {
                return Err(format!(
                    "对象 {} 与 {} 太近，中心至少相距 88 像素。",
                    prev.id, entity.id
                ));
            }
        }
    }
    Ok(())
}

pub(crate) struct RuleObject<'a> {
    pub id: &'a str,
    pub visible: bool,
    pub enabled: bool,
}

fn compile(spec: &SceneSpec) -> Result<RuleState, String> {
    if spec.version != 2 {
        return Err("暂不支持此场景版本。".into());
    }
    check_entities(&spec.entities)?;
    let objects = spec
        .entities
        .iter()
        .map(|e| RuleObject {
            id: &e.id,
            visible: e.visible,
            enabled: e.enabled,
        })
        .collect::<Vec<_>>();
    RuleState::compile(&objects, &spec.rules, spec.time)
}

impl RuleState {
    pub(crate) fn compile(
        entities: &[RuleObject<'_>],
        rules: &[SceneRule],
        time: i32,
    ) -> Result<Self, String> {
        if !(10..=120).contains(&time) {
            return Err("游戏时长需要在 10 到 120 秒之间。".into());
        }
        if !(2..=12).contains(&entities.len()) {
            return Err("场景需要 2 到 12 个对象，包含一个通关对象。".into());
        }
        for (i, e) in entities.iter().enumerate() {
            if !(1..=32).contains(&e.id.len())
                || !e
                    .id
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
            {
                return Err("对象编号需由 1 到 32 位英文字母、数字、下划线或短横线组成。".into());
            }
            if entities[..i].iter().any(|other| other.id == e.id) {
                return Err(format!("对象编号 {} 重复。", e.id));
            }
        }
        if rules.len() != entities.len() + 1 {
            return Err("每个对象需要一条点击规则，场景还需一条计数规则。".into());
        }
        let mut actions = vec![None; entities.len()];
        let mut activation = None;
        for rule in rules {
            match rule {
                SceneRule::Tap { source, action } => {
                    let i = entities
                        .iter()
                        .position(|e| e.id == *source)
                        .ok_or("点击规则引用的对象不存在。")?;
                    if actions[i].replace(*action).is_some() {
                        return Err(format!("对象 {source} 的点击规则重复。"));
                    }
                }
                SceneRule::Count {
                    value,
                    target,
                    action: CountAction::Activate,
                } => {
                    if activation.replace((*value, target)).is_some() {
                        return Err("场景只允许一条计数规则。".into());
                    }
                }
            }
        }
        let (threshold, target) = activation.ok_or("场景缺少计数规则。")?;
        if !(1..entities.len() as i32).contains(&threshold) {
            return Err(format!("目标数量应在 1 到 {} 之间。", entities.len() - 1));
        }
        let exit = entities
            .iter()
            .position(|e| e.id == *target)
            .ok_or("计数规则引用的通关对象不存在。")?;
        let taps = actions
            .into_iter()
            .collect::<Option<Vec<_>>>()
            .ok_or("有对象缺少点击规则。")?;
        for (i, e) in entities.iter().enumerate() {
            if (taps[i] == TapAction::Win) != (i == exit) {
                return Err("请设置唯一的通关对象，并让计数规则激活它。".into());
            }
            if i == exit {
                if e.enabled {
                    return Err("通关对象需要在达成目标后才可点击。".into());
                }
            } else if !e.visible || !e.enabled {
                return Err(format!("对象 {} 需要在开局时可见并可点击。", e.id));
            }
        }
        Ok(Self {
            entities: entities
                .iter()
                .zip(taps)
                .map(|(e, action)| EntityState {
                    id: e.id.to_owned(),
                    visible: e.visible,
                    enabled: e.enabled,
                    active: false,
                    action,
                })
                .collect(),
            threshold,
            exit,
            deadline: time.into(),
            time: 0.,
            count: 0,
            outcome: Outcome::Running,
        })
    }
}

pub fn validate(spec: &SceneSpec) -> Result<(), String> {
    compile(spec).map(drop)
}

#[derive(Debug, PartialEq, Serialize)]
pub struct EntityState {
    pub id: String,
    pub visible: bool,
    pub enabled: bool,
    pub active: bool,
    #[serde(skip)]
    action: TapAction,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct SceneSnapshot<'a> {
    pub entities: &'a [EntityState],
    pub time: f64,
    pub count: i32,
    pub outcome: Outcome,
}

pub struct SceneGame {
    areas: Vec<HitArea>,
    state: RuleState,
}

struct HitArea {
    id: String,
    x: f64,
    y: f64,
}

pub(crate) struct RuleState {
    entities: Vec<EntityState>,
    deadline: f64,
    threshold: i32,
    exit: usize,
    time: f64,
    count: i32,
    outcome: Outcome,
}

impl SceneGame {
    pub fn new(spec: SceneSpec) -> Result<Self, String> {
        let state = compile(&spec)?;
        let areas = spec
            .entities
            .iter()
            .map(|e| HitArea {
                id: e.id.clone(),
                x: e.x.into(),
                y: e.y.into(),
            })
            .collect();
        Ok(Self { areas, state })
    }

    pub fn snapshot(&self) -> SceneSnapshot<'_> {
        self.state.snapshot()
    }

    pub fn step(&mut self, dt: f64) {
        self.state.step(dt);
    }

    pub fn tap(&mut self, x: f64, y: f64) {
        if !x.is_finite() || !y.is_finite() {
            return;
        }
        // Validated circles have disjoint interiors, even when their edges touch.
        if let Some(area) = self.areas.iter().find(|area| {
            let dx = area.x - x;
            let dy = area.y - y;
            dx * dx + dy * dy < f64::from(RADIUS * RADIUS)
        }) {
            self.state.interact(&area.id);
        }
    }
}

impl RuleState {
    pub(crate) fn snapshot(&self) -> SceneSnapshot<'_> {
        SceneSnapshot {
            entities: &self.entities,
            time: self.time,
            count: self.count,
            outcome: self.outcome,
        }
    }

    /// Resolve inputs for a tick before advancing the clock. This scene has
    /// no motion to substep, so consume the entire elapsed interval.
    pub(crate) fn step(&mut self, dt: f64) {
        if self.outcome != Outcome::Running || !dt.is_finite() || dt <= 0. {
            return;
        }
        self.time += dt;
        if self.time + EPS >= self.deadline {
            self.time = self.deadline;
            self.outcome = Outcome::Lost;
        }
    }

    /// Only engine-side hit tests may select the target of an interaction.
    pub(crate) fn interact(&mut self, id: &str) {
        if self.outcome != Outcome::Running {
            return;
        }
        let Some(entity) = self
            .entities
            .iter_mut()
            .find(|e| e.id == id && e.visible && e.enabled)
        else {
            return;
        };
        match entity.action {
            TapAction::Take => entity.visible = false,
            TapAction::Light => entity.active = true,
            TapAction::Win => {
                self.outcome = Outcome::Won;
                return;
            }
        }
        entity.enabled = false;
        self.count += 1;
        if self.count == self.threshold {
            let exit = &mut self.entities[self.exit];
            exit.visible = true;
            exit.enabled = true;
            exit.active = true;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use weft_spec::{EntityKind, SceneMode, Theme};

    fn fixture(action: TapAction, count: i32) -> SceneSpec {
        let mut spec = SceneSpec {
            version: 2,
            mode: SceneMode::Scene,
            time: 10,
            theme: Theme::Wood,
            entities: vec![],
            rules: vec![SceneRule::Count {
                target: "exit".into(),
                value: count,
                action: CountAction::Activate,
            }],
        };
        for i in 0..=count {
            let id = if i == 0 {
                "exit".into()
            } else {
                format!("item-{i}")
            };
            spec.entities.push(SceneEntity {
                id: id.clone(),
                kind: EntityKind::Gem,
                x: 100 + 100 * i,
                y: 150,
                visible: i != 0 || action == TapAction::Take,
                enabled: i != 0,
            });
            spec.rules.push(SceneRule::Tap {
                source: id,
                action: if i == 0 { TapAction::Win } else { action },
            });
        }
        spec.rules.reverse();
        spec
    }

    fn interact_both(a: &mut SceneGame, b: &mut SceneGame, e: &SceneEntity) {
        a.tap(e.x.into(), e.y.into());
        b.state.interact(&e.id);
        assert_eq!(a.snapshot(), b.snapshot(), "interaction with {}", e.id);
    }

    #[test]
    fn clicks_and_resolved_ids_agree_before_at_and_after_deadline() {
        for spec in [fixture(TapAction::Take, 3), fixture(TapAction::Light, 2)] {
            let new = || SceneGame::new(spec.clone()).unwrap();
            let exit = &spec.entities[0];
            for late in [false, true] {
                let (mut a, mut b) = (new(), new());
                b.state.interact("missing");
                assert_eq!(a.snapshot(), b.snapshot());
                interact_both(&mut a, &mut b, exit);
                assert_eq!(b.snapshot(), new().snapshot());
                for item in spec.entities[1..].iter().rev() {
                    interact_both(&mut a, &mut b, item);
                    interact_both(&mut a, &mut b, item);
                }
                assert!(b.snapshot().entities[0].active);
                for _ in 0..if late { 600 } else { 599 } {
                    a.step(1. / 60.);
                    b.state.step(1. / 60.);
                    assert_eq!(a.snapshot(), b.snapshot());
                }
                interact_both(&mut a, &mut b, exit);
                let end = serde_json::json!(b.snapshot());
                a.step(1. / 60.);
                b.state.step(1. / 60.);
                interact_both(&mut a, &mut b, exit);
                assert_eq!(serde_json::json!(b.snapshot()), end);
                assert_eq!(
                    a.snapshot().outcome,
                    if late { Outcome::Lost } else { Outcome::Won }
                );
                let restarted = new();
                assert_eq!(restarted.snapshot().count, 0);
                assert_eq!(restarted.snapshot().time, 0.);
                assert_eq!(restarted.snapshot().outcome, Outcome::Running);
                assert!(restarted.snapshot().entities[1].enabled);
            }
        }
    }

    #[test]
    fn visibility_and_enabled_are_independent_guards() {
        for (visible, enabled) in [(false, true), (true, false)] {
            let mut game = SceneGame::new(fixture(TapAction::Take, 1)).unwrap();
            game.state.entities[1].visible = visible;
            game.state.entities[1].enabled = enabled;
            let before = serde_json::json!(game.snapshot());
            game.state.interact("item-1");
            assert_eq!(serde_json::json!(game.snapshot()), before);
        }
    }
}

#[cfg(test)]
#[path = "scene_fixtures.rs"]
mod fixtures;

#[cfg(test)]
mod interaction_tests {
    use super::fixtures::{island, room};
    use super::*;
    use serde_json::json;

    fn compare_inputs(spec: SceneSpec, inputs: &[&str]) {
        let mut tapped = SceneGame::new(spec.clone()).unwrap();
        let mut resolved = SceneGame::new(spec.clone()).unwrap();
        for &id in inputs {
            let target = spec.entities.iter().find(|e| e.id == id).unwrap();
            tapped.tap(target.x.into(), target.y.into());
            resolved.state.interact(id);
            assert_eq!(tapped.snapshot(), resolved.snapshot(), "interaction: {id}");
            tapped.step(0.5);
            resolved.step(0.5);
            assert_eq!(tapped.snapshot(), resolved.snapshot(), "tick after {id}");
        }
        assert_eq!(resolved.snapshot().outcome, Outcome::Won);
    }

    #[test]
    fn taps_and_resolved_ids_match_after_each_input_and_tick() {
        compare_inputs(
            room(),
            &["exit", "part_0", "part_0", "part_1", "part_2", "exit"],
        );
        compare_inputs(island(), &["exit", "part_0", "part_0", "part_1", "exit"]);
    }

    #[test]
    fn unknown_hidden_and_disabled_targets_are_inert() {
        let mut game = SceneGame::new(room()).unwrap();
        // Isolate visibility from the enabled flag, which a pickup also clears.
        game.state.entities[1].visible = false;
        let before = json!(game.snapshot());
        for id in ["unknown", "part_0", "exit"] {
            game.state.interact(id);
            assert_eq!(json!(game.snapshot()), before);
        }
    }

    #[test]
    fn resolved_exit_wins_on_the_last_tick_but_not_after_timeout() {
        for spec in [room(), island()] {
            let mut on_time = SceneGame::new(spec.clone()).unwrap();
            let mut late = SceneGame::new(spec.clone()).unwrap();
            for game in [&mut on_time, &mut late] {
                for part in &spec.entities[1..] {
                    game.state.interact(&part.id);
                }
                game.step(9.999);
            }
            on_time.state.interact("exit");
            on_time.step(0.001);
            assert_eq!(on_time.snapshot().outcome, Outcome::Won);
            assert_eq!(on_time.snapshot().time, 9.999);

            late.step(0.001);
            let end = json!(late.snapshot());
            assert_eq!(late.snapshot().outcome, Outcome::Lost);
            late.state.interact("exit");
            assert_eq!(json!(late.snapshot()), end);
        }
    }
}
