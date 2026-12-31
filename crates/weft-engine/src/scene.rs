//! Bounded, data-driven scenes. Resolve all references before exposing a game.
//! Artwork and theme have no effect on the actions assigned to an entity.

mod behavior;
use crate::{EPS, Outcome};
pub use behavior::BehaviorSnapshot;
use serde::Serialize;
use std::collections::BTreeMap;
use weft_spec::{
    BehaviorSpec, BehaviorTrigger, CountAction, CountGroup, SceneEntity, SceneRule, SceneSpec,
    TapAction, input::TICKS_PER_SECOND,
};

const RADIUS: i32 = 44;

fn check_entities(entities: &[SceneEntity]) -> Result<(), String> {
    if entities.is_empty() || entities.len() > 32 {
        return Err("场景需要 2 到 32 个对象。".into());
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
    RuleState::compile(
        &objects,
        &spec.rules,
        spec.time,
        None,
        spec.behaviors.as_ref(),
    )
}

// The wire ID is the only persistent identity. Slots are local to a single
// compilation and never cross a draft, replay or instance boundary.
#[derive(Default)]
struct EntityIds(BTreeMap<String, usize>);

pub(crate) fn validate_id(id: &str) -> Result<(), String> {
    if !weft_rules::behavior::valid_id(id) {
        return Err("对象编号需由 1 到 32 位英文字母、数字、下划线或短横线组成。".into());
    }
    Ok(())
}

impl EntityIds {
    fn insert(&mut self, id: &str, slot: usize) -> Result<(), String> {
        validate_id(id)?;
        if self.0.contains_key(id) {
            return Err(format!("对象编号 {id} 重复。"));
        }
        self.0.insert(id.to_owned(), slot);
        Ok(())
    }

    fn resolve(&self, id: &str, rule: &str) -> Result<usize, String> {
        self.0
            .get(id)
            .copied()
            .ok_or_else(|| format!("{rule}引用的对象 {id} 不存在。"))
    }
}

impl RuleState {
    pub(crate) fn compile(
        entities: &[RuleObject<'_>],
        rules: &[SceneRule],
        time: i32,
        group: Option<&CountGroup>,
        behaviors: Option<&BehaviorSpec>,
    ) -> Result<Self, String> {
        if !(10..=120).contains(&time) {
            return Err("游戏时长需要在 10 到 120 秒之间。".into());
        }
        if behaviors.is_some() && !(2..=32).contains(&entities.len()) {
            return Err("行为场景需要 2 到 32 个对象。".into());
        }
        if behaviors.is_none() && !(2..=12).contains(&entities.len()) {
            return Err("场景需要 2 到 12 个对象，包含一个通关对象。".into());
        }
        let mut ids = EntityIds::default();
        for (i, e) in entities.iter().enumerate() {
            ids.insert(e.id, i)?;
        }
        let mut states: Vec<_> = entities
            .iter()
            .map(|e| EntityState {
                id: e.id.to_owned(),
                visible: e.visible,
                enabled: e.enabled,
                active: false,
            })
            .collect();
        let mut outcome = Outcome::Running;
        let program = if let Some(spec) = behaviors {
            if !rules.is_empty() || group.is_some() {
                return Err("使用行为事件时请清空旧规则并移除第二组计数。".into());
            }
            weft_rules::behavior::validate(spec, entities.iter().map(|e| e.id))?;
            let mut runtime = Box::new(behavior::Runtime::new(spec));
            runtime.start(behavior::World {
                ids: &ids,
                entities: &mut states,
                outcome: &mut outcome,
            });
            Program::Behavior(runtime)
        } else {
            Program::legacy(&ids, entities, rules, group)?
        };
        Ok(Self {
            ids,
            entities: states,
            program,
            deadline: time.into(),
            time: 0.,
            outcome,
        })
    }
}

enum Program {
    Legacy {
        taps: Vec<(TapAction, bool)>,
        primary: Counter,
        secondary: Option<Counter>,
        exit: usize,
    },
    Behavior(Box<behavior::Runtime>),
}

impl Program {
    fn legacy(
        ids: &EntityIds,
        entities: &[RuleObject<'_>],
        rules: &[SceneRule],
        group: Option<&CountGroup>,
    ) -> Result<Self, String> {
        if rules.len() > 13 {
            return Err("场景最多支持 12 条点击规则和一条计数规则。".into());
        }
        let mut actions = vec![None; entities.len()];
        let mut activation = None;
        for rule in rules {
            match rule {
                SceneRule::Tap { source, action } => {
                    let i = ids.resolve(source, "点击规则")?;
                    if actions[i].replace(*action).is_some() {
                        return Err(format!("对象 {source} 的点击规则重复。"));
                    }
                }
                SceneRule::Count {
                    value,
                    target,
                    action: CountAction::Activate,
                } => {
                    let exit = ids.resolve(target, "计数规则")?;
                    if activation.replace((*value, exit)).is_some() {
                        return Err("场景只允许一条计数规则。".into());
                    }
                }
            }
        }
        let (threshold, exit) = activation.ok_or("场景缺少计数规则。")?;
        let mut in_secondary = vec![false; entities.len()];
        let secondary = if let Some(group) = group {
            if group.sources.len() >= entities.len() {
                return Err("第二组需要为第一组和通关对象保留位置。".into());
            }
            for source in &group.sources {
                let i = ids.resolve(source, "第二组计数规则")?;
                if i == exit {
                    return Err(format!("通关对象 {source} 不能参与自身激活计数。"));
                }
                if std::mem::replace(&mut in_secondary[i], true) {
                    return Err(format!("第二组计数对象 {source} 重复。"));
                }
            }
            Some(Counter::new("第二组", group.value, group.sources.len())?)
        } else {
            None
        };
        let remaining = entities.len() - 1 - in_secondary.iter().filter(|&&member| member).count();
        let primary = Counter::new("第一组", threshold, remaining)?;
        let taps = actions
            .into_iter()
            .zip(entities)
            .map(|(action, entity)| {
                action.ok_or_else(|| format!("对象 {} 缺少点击规则。", entity.id))
            })
            .collect::<Result<Vec<_>, _>>()?;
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
        Ok(Self::Legacy {
            taps: taps.into_iter().zip(in_secondary).collect(),
            primary,
            secondary,
            exit,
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
}

#[derive(Debug, PartialEq, Serialize)]
pub struct SceneSnapshot<'a> {
    pub entities: &'a [EntityState],
    pub time: f64,
    pub count: i32,
    #[serde(rename = "secondaryCount", skip_serializing_if = "Option::is_none")]
    pub secondary_count: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub behaviors: Option<&'a BehaviorSnapshot>,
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

struct Counter {
    count: i32,
    threshold: i32,
}

impl Counter {
    fn new(name: &str, threshold: i32, capacity: usize) -> Result<Self, String> {
        if capacity == 0 {
            return Err(format!("{name}至少需要一个可交互的计数对象。"));
        }
        if !(1..=capacity as i32).contains(&threshold) {
            return Err(format!("{name}目标数量应在 1 到 {capacity} 之间。"));
        }
        Ok(Self {
            count: 0,
            threshold,
        })
    }

    fn reached(&self) -> bool {
        self.count >= self.threshold
    }
}

pub(crate) struct RuleState {
    ids: EntityIds,
    entities: Vec<EntityState>,
    deadline: f64,
    program: Program,
    time: f64,
    outcome: Outcome,
}

impl SceneGame {
    /// Spatial validation provides an independent layout and an explicit exit.
    /// These entities have no 2D hit regions and never receive screen taps.
    pub(super) fn spatial(spec: &weft_spec::Scene3dSpec, exit: usize) -> Self {
        Self {
            entities: spec
                .objects
                .iter()
                .map(|e| EntityState {
                    id: e.id.clone(),
                    visible: e.visible,
                    enabled: e.action != TapAction::Win,
                    active: false,
                    x: f64::NAN,
                    y: f64::NAN,
                    action: e.action,
                })
                .collect(),
            deadline: spec.time.into(),
            threshold: spec.target,
            exit,
            time: 0.,
            count: 0,
            outcome: Outcome::Running,
        }
    }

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
        self.hit(x, y);
    }

    pub(crate) fn finish_tick(&mut self) {
        self.state.finish_tick();
    }

    pub(crate) fn hit(&mut self, x: f64, y: f64) -> Option<&str> {
        if !x.is_finite() || !y.is_finite() {
            return None;
        }
        // Validated circles have disjoint interiors, even when their edges touch.
        if let Some(area) = self.areas.iter().find(|area| {
            let dx = area.x - x;
            let dy = area.y - y;
            dx * dx + dy * dy < f64::from(RADIUS * RADIUS)
        }) && self.state.interact(&area.id)
        {
            return Some(&area.id);
        }
        None
    }
}

impl RuleState {
    pub(crate) fn entity(&self, id: &str) -> &EntityState {
        &self.entities[self.ids.0[id]]
    }

    pub(crate) fn snapshot(&self) -> SceneSnapshot<'_> {
        let (count, secondary_count, behaviors) = match &self.program {
            Program::Legacy {
                primary, secondary, ..
            } => (primary.count, secondary.as_ref().map(|c| c.count), None),
            Program::Behavior(runtime) => (runtime.count(), None, Some(&runtime.state)),
        };
        SceneSnapshot {
            entities: &self.entities,
            time: self.time,
            count,
            secondary_count,
            behaviors,
            outcome: self.outcome,
        }
    }

    /// Direct step callers may supply fractional or multi-tick intervals.
    /// Advance whole behavior ticks after input, before the global deadline.
    pub(crate) fn step(&mut self, dt: f64) {
        if self.outcome != Outcome::Running || !dt.is_finite() || dt <= 0. {
            return;
        }
        self.time = (self.time + dt).min(self.deadline);
        if let Program::Behavior(runtime) = &mut self.program {
            let hz = f64::from(TICKS_PER_SECOND);
            let ticks = ((self.time + EPS) * hz).floor() as u32;
            while runtime.ticks < ticks {
                runtime.tick(behavior::World {
                    ids: &self.ids,
                    entities: &mut self.entities,
                    outcome: &mut self.outcome,
                });
                if self.outcome != Outcome::Running {
                    self.time = f64::from(runtime.ticks) / hz;
                    return;
                }
            }
        }
        if self.time + EPS >= self.deadline {
            self.time = self.deadline;
            self.outcome = Outcome::Lost;
        }
    }

    // Called exactly once for a tick which began in Running. An interaction
    // may have ended play during this tick, in which case time still advances.
    pub(crate) fn finish_tick(&mut self) {
        if self.outcome != Outcome::Running {
            self.time = (self.time + crate::fixed::STEP).min(self.deadline);
        } else {
            self.step(crate::fixed::STEP);
        }
    }

    /// Only engine-side hit tests may select the target of an interaction.
    pub(crate) fn interact(&mut self, id: &str) -> bool {
        if self.outcome != Outcome::Running {
            return false;
        }
        let Some(&slot) = self.ids.0.get(id) else {
            return false;
        };
        let entity = &mut self.entities[slot];
        if !entity.visible || !entity.enabled {
            return false;
        }
        let (action, in_secondary, primary, secondary, exit) = match &mut self.program {
            Program::Behavior(runtime) => {
                return runtime.dispatch(
                    BehaviorTrigger::Interact {
                        entity: id.to_owned(),
                    },
                    &mut behavior::World {
                        ids: &self.ids,
                        entities: &mut self.entities,
                        outcome: &mut self.outcome,
                    },
                );
            }
            Program::Legacy {
                taps,
                primary,
                secondary,
                exit,
            } => (taps[slot].0, taps[slot].1, primary, secondary, *exit),
        };
        match action {
            TapAction::Take => entity.visible = false,
            TapAction::Light => entity.active = true,
            TapAction::Win => {
                self.outcome = Outcome::Won;
                return true;
            }
        }
        entity.enabled = false;
        if in_secondary {
            secondary.as_mut().expect("validated secondary group").count += 1;
        } else {
            primary.count += 1;
        }
        if primary.reached() && secondary.as_ref().is_none_or(Counter::reached) {
            let exit = &mut self.entities[exit];
            exit.visible = true;
            exit.enabled = true;
            exit.active = true;
        }
        true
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
            behaviors: None,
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
    fn both_groups_must_reach_their_own_threshold_in_either_order() {
        let mut spec = fixture(TapAction::Light, 3);
        let SceneRule::Count { value, .. } = spec.rules.last_mut().unwrap() else {
            unreachable!()
        };
        *value = 1;
        let entities = spec
            .entities
            .iter()
            .map(|e| RuleObject {
                id: &e.id,
                visible: e.visible,
                enabled: e.enabled,
            })
            .collect::<Vec<_>>();
        let group = CountGroup {
            sources: vec!["item-2".into()],
            value: 1,
        };
        for order in [
            ["item-1", "item-3", "item-2"],
            ["item-2", "item-1", "item-3"],
        ] {
            let mut state =
                RuleState::compile(&entities, &spec.rules, spec.time, Some(&group), None).unwrap();
            for id in order {
                assert!(state.interact(id));
                assert!(!state.interact(id));
                let snap = state.snapshot();
                assert_eq!(
                    snap.entities[0].enabled,
                    snap.count >= 1 && snap.secondary_count == Some(1)
                );
                assert_eq!(snap.outcome, Outcome::Running);
            }
            assert_eq!(state.snapshot().count, 2);
            assert_eq!(state.snapshot().secondary_count, Some(1));
            assert!(state.interact("exit"));
            assert_eq!(state.snapshot().outcome, Outcome::Won);
        }
    }

    #[test]
    fn duplicate_ids_never_replace_a_resolved_slot() {
        let mut ids = EntityIds::default();
        ids.insert("a-1", 2).unwrap();
        assert!(ids.insert("a-1", 5).is_err());
        assert_eq!(ids.resolve("a-1", "点击规则"), Ok(2));
        assert!(ids.resolve("A-1", "点击规则").is_err());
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
