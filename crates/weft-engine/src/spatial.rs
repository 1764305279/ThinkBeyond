//! 3D diorama with an optional orbit view. World units are metres. Actor motion
//! stays on the XZ plane until the player steps off the platform.
use crate::{
    Outcome,
    model::Model,
    render::{Camera, Frame, Placement},
    scene::{RuleObject, RuleState, SceneSnapshot},
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use weft_spec::{ModelRef, Scene3dSpec, SpatialEntity, SpatialWall};

#[path = "collisions.rs"]
mod collisions;
#[path = "orbit.rs"]
mod orbit;
pub use orbit::CameraAction;
use orbit::Orbit;
#[path = "spatial_fx.rs"]
mod spatial_fx;
pub use spatial_fx::{Cue, MAX_ATLAS_BYTES};
const SPAWN: [f32; 2] = [-4., 2.5];
const CHECKPOINT: [f32; 2] = [-3., 0.];
const STAGE_HALF: [f32; 2] = [6., 4.];
const WALL_HALF: [f32; 2] = [1.8, 0.2];
const RADIUS: f32 = 0.23;
#[cfg(test)]
use crate::fixed::STEP;
const REACH: f32 = 1.45;

fn point(e: &SpatialEntity) -> [f32; 2] {
    [e.x as f32 / 10., e.z as f32 / 10.]
}
fn distance([x, z]: [f32; 2], [a, b]: [f32; 2]) -> f32 {
    (x - a).hypot(z - b)
}
#[derive(Clone, Copy)]
struct Wall {
    center: [f32; 2],
}

impl Wall {
    fn compile(cfg: &Scene3dSpec) -> Result<Self, String> {
        match (cfg.version, &cfg.wall) {
            (3, None) if cfg.stage.id == "stage" && cfg.secondary.is_none() => {
                Ok(Self { center: [0.; 2] })
            }
            (4, Some(w)) if cfg.stage.id == "floor" && w.model.id == "wall" => {
                crate::scene::validate_id(&w.id)?;
                if cfg.entities.iter().any(|e| e.id == w.id) {
                    return Err(format!("墙体编号 {} 与互动对象重复。", w.id));
                }
                let wall = Self {
                    center: [w.x as f32 / 10., w.z as f32 / 10.],
                };
                if !(-41..=41).contains(&w.x)
                    || !(-37..=37).contains(&w.z)
                    || wall.contains(SPAWN, 0.5)
                    || wall.contains(CHECKPOINT, 0.5)
                {
                    return Err(format!("墙体 {} 超出场地或靠近出生点、检查点。", w.id));
                }
                Ok(wall)
            }
            _ => Err("三维场景版本与场地或墙体不匹配。".into()),
        }
    }

    fn contains(self, [x, z]: [f32; 2], padding: f32) -> bool {
        (x - self.center[0]).abs() <= WALL_HALF[0] + padding
            && (z - self.center[1]).abs() <= WALL_HALF[1] + padding
    }

    // Clip the finite segment against the same box as movement, including grazing.
    fn occludes(self, start: [f32; 2], end: [f32; 2]) -> bool {
        let (mut low, mut high) = (0f32, 1f32);
        for i in 0..2 {
            let origin = start[i] - self.center[i];
            let d = end[i] - start[i];
            if d.abs() < 1e-6 {
                if origin.abs() > WALL_HALF[i] {
                    return false;
                }
            } else {
                let a = (-WALL_HALF[i] - origin) / d;
                let b = (WALL_HALF[i] - origin) / d;
                low = low.max(a.min(b));
                high = high.min(a.max(b));
            }
        }
        low <= high
    }
}

/// Upgrade a validated copy. Old drafts and published v3 snapshots keep their
/// original resource list until the creator actually edits the wall.
pub fn upgrade(cfg: &Scene3dSpec) -> Result<Scene3dSpec, String> {
    validate(cfg)?;
    let mut next = cfg.clone();
    if cfg.version == 3 {
        let mut id = "wall".to_owned();
        let mut suffix = 0;
        while cfg.entities.iter().any(|e| e.id == id) {
            suffix += 1;
            id = format!("wall-{suffix}");
        }
        next.version = 4;
        next.stage = ModelRef {
            id: "floor".into(),
            version: 1,
        };
        next.wall = Some(SpatialWall {
            id,
            model: ModelRef {
                id: "wall".into(),
                version: 1,
            },
            x: 0,
            z: 0,
        });
        validate(&next)?;
    }
    Ok(next)
}

fn compile(cfg: &Scene3dSpec) -> Result<(RuleState, Wall), String> {
    spatial_fx::validate(cfg)?;
    let world = collisions::world(&cfg.entities)?;
    let wall = Wall::compile(cfg)?;
    for key in cfg.resources() {
        crate::model::validate_ref(key)?;
    }
    crate::model::manifest()
        .validate_scene("draft", "scene3d", cfg)
        .map_err(|e| e.to_string())?;
    if cfg.actor.id != "actor" || cfg.marker.id != "marker" {
        return Err("场地、角色或检查点资源类型不正确。".into());
    }
    let state = compile_rules(cfg)?;
    for (i, e) in world.iter().enumerate() {
        if !matches!(
            e.model.id.as_str(),
            "door" | "boat" | "key" | "beacon" | "starlight"
        ) {
            return Err(format!("资源 {} 不能用于互动对象。", e.model.id));
        }
        let p = point(e);
        if !(-51..=51).contains(&e.x)
            || !(-31..=31).contains(&e.z)
            || wall.contains(p, 0.5)
            || distance(p, SPAWN) < 1.
            || distance(p, CHECKPOINT) < 0.95
        {
            return Err(format!(
                "对象 {} 超出场地或靠近墙体、出生点、检查点。",
                e.id
            ));
        }
        if world[..i].iter().any(|o| distance(point(o), p) < 1.6) {
            return Err(format!("对象 {} 与其他对象太近，请间隔至少 1.6 米。", e.id));
        }
    }
    Ok((state, wall))
}

fn compile_rules(cfg: &Scene3dSpec) -> Result<RuleState, String> {
    let objects = cfg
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
        &cfg.rules,
        cfg.time,
        cfg.secondary.as_ref(),
        cfg.behaviors.as_ref(),
    )
}

pub fn validate(cfg: &Scene3dSpec) -> Result<(), String> {
    compile(cfg).map(drop)
}

#[derive(Default, Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Intent {
    pub dx: f32,
    pub dz: f32,
    pub interact: bool,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct SpatialSnapshot<'a> {
    #[serde(flatten)]
    pub rules: SceneSnapshot<'a>,
    pub player: [f32; 2],
    pub facing: [f32; 2],
    pub tick: u32,
    pub checkpoint: bool,
    pub falling: u32,
    pub nearby: Option<&'a str>,
}

pub struct SpatialGame {
    fx: spatial_fx::Playback,
    cfg: Scene3dSpec,
    state: RuleState,
    wall: Wall,
    contacts: Vec<bool>,
    models: BTreeMap<String, Model>,
    player: [f32; 2],
    facing: [f32; 2],
    checkpoint: bool,
    falling: u32,
    tick: u32,
    legacy_clock: crate::fixed::Clock,
    pending: u32,
    orbit: Orbit,
    stage_cache: std::cell::RefCell<(Option<Camera>, Frame)>,
}

impl SpatialGame {
    pub fn new(mut cfg: Scene3dSpec) -> Result<Self, String> {
        let (state, wall) = compile(&cfg)?;
        cfg.entities = collisions::world(&cfg.entities)?;
        let contacts = vec![false; cfg.entities.len()];
        Ok(Self {
            state,
            wall,
            contacts,
            fx: spatial_fx::Playback::new(&cfg),
            cfg,
            models: BTreeMap::new(),
            player: SPAWN,
            facing: [0., -1.],
            checkpoint: false,
            falling: 0,
            tick: 0,
            legacy_clock: crate::fixed::Clock::default(),
            pending: 0,
            orbit: Orbit::default(),
            stage_cache: std::cell::RefCell::default(),
        })
    }

    pub fn install(&mut self, key: &ModelRef, model: Model) -> Result<(), String> {
        if !self.cfg.resources().any(|r| r == key) {
            return Err(format!("资源 {} 未被此场景引用。", key.id));
        }
        if key == &self.cfg.stage {
            self.stage_cache = std::cell::RefCell::default();
        }
        self.models.insert(key.id.clone(), model);
        Ok(())
    }

    pub fn snapshot(&self) -> SpatialSnapshot<'_> {
        SpatialSnapshot {
            rules: self.state.snapshot(),
            player: self.player,
            facing: self.facing,
            tick: self.tick,
            checkpoint: self.checkpoint,
            falling: self.falling,
            nearby: self.nearest().map(|i| self.cfg.entities[i].id.as_str()),
        }
    }

    fn nearest(&self) -> Option<usize> {
        if self.falling != 0 || self.state.snapshot().outcome != Outcome::Running {
            return None;
        }
        self.cfg
            .entities
            .iter()
            .enumerate()
            .filter_map(|(i, e)| {
                let status = self.state.entity(&e.id);
                if !status.visible || !status.enabled {
                    return None;
                }
                let p = point(e);
                let d = distance(p, self.player);
                let dot = (p[0] - self.player[0]) * self.facing[0]
                    + (p[1] - self.player[1]) * self.facing[1];
                if e.components.as_ref().is_some_and(|c| c.sensor)
                    || d > collisions::reach(e)
                    || self.hidden_by_object(i, p)
                    || (d > 0.67 && dot < 0.15 * d)
                    || self.wall.occludes(self.player, p)
                {
                    return None;
                }
                Some((i, d))
            })
            .min_by(|a, b| {
                a.1.total_cmp(&b.1)
                    .then_with(|| self.cfg.entities[a.0].id.cmp(&self.cfg.entities[b.0].id))
            })
            .map(|(i, _)| i)
    }

    fn hidden_by_object(&self, target: usize, p: [f32; 2]) -> bool {
        self.cfg.entities.iter().enumerate().any(|(i, e)| {
            if i == target
                || !e
                    .components
                    .as_ref()
                    .and_then(|c| c.collider.as_ref())
                    .is_some_and(|c| c.opaque())
            {
                return false;
            }
            let s = self.state.entity(&e.id);
            s.visible && !s.active && collisions::intersects(e, self.player, p, 0.)
        })
    }

    fn enter_regions(&mut self, previous: [f32; 2], ids: &mut Vec<String>) {
        for (i, e) in self.cfg.entities.iter().enumerate() {
            if !e.components.as_ref().is_some_and(|c| c.sensor) {
                continue;
            }
            let s = self.state.entity(&e.id);
            // A single step can cross a narrow region with both endpoints outside.
            // Sweep for entries, but only persist contact at the final position.
            let crossed = s.visible
                && s.enabled
                && collisions::intersects(e, previous, self.player, 0.)
                && !self.wall.occludes(self.player, point(e))
                && !self.hidden_by_object(i, point(e));
            if crossed && !self.contacts[i] && self.state.interact(&e.id) {
                ids.push(e.id.clone());
            }
            self.contacts[i] = crossed && collisions::intersects(e, self.player, self.player, 0.);
        }
    }

    fn blocked(&self, p: [f32; 2]) -> bool {
        self.wall.contains(p, RADIUS)
            || self.cfg.entities.iter().any(|e| {
                let s = self.state.entity(&e.id);
                if let Some(shape) = e.components.as_ref().and_then(|c| c.collider.as_ref()) {
                    return s.visible
                        && !s.active
                        && shape.solid()
                        && collisions::blocks(e, self.player, p);
                }
                let [x, z] = point(e);
                s.visible
                    && !s.enabled
                    && !s.active
                    && (x - p[0]).abs() < 0.94
                    && (z - p[1]).abs() < 0.45
            })
    }

    /// Pause is a host scheduling boundary. Never carry a queued action through it.
    pub fn pause(&mut self) {
        self.pending = 0;
    }

    pub fn advance(&mut self, dt: f64, input: Intent) -> Result<(), String> {
        if !dt.is_finite()
            || !(0.0..=0.5).contains(&dt)
            || !(-1.0..=1.0).contains(&input.dx)
            || !(-1.0..=1.0).contains(&input.dz)
        {
            return Err("移动输入或时间间隔无效。".into());
        }
        if self.state.snapshot().outcome != Outcome::Running {
            return Ok(());
        }
        // Compatibility path for callers supplying an intent at interval start.
        let target = self.legacy_clock.delta(dt)?;
        self.pending = self.pending.saturating_add(u32::from(input.interact));
        while self.tick < target && self.state.snapshot().outcome == Outcome::Running {
            let uses = std::mem::take(&mut self.pending);
            self.fixed_step(input.dx, input.dz, uses, &mut Vec::new());
        }
        Ok(())
    }

    pub(crate) fn fixed_step(&mut self, dx: f32, dz: f32, uses: u32, ids: &mut Vec<String>) {
        let first_id = ids.len();
        let locked = self.fx.locked(&self.state);
        self.tick += 1;
        if self.falling > 0 {
            self.falling -= 1;
            if self.falling == 0 {
                self.player = if self.checkpoint { CHECKPOINT } else { SPAWN };
                self.facing = [0., -1.];
            }
        } else {
            let previous = self.player;
            let len = dx.hypot(dz);
            if len > 0.001 {
                self.facing = [dx / len, dz / len];
                for (axis, amount) in [dx, dz].into_iter().enumerate() {
                    let mut p = self.player;
                    p[axis] += amount / len.max(1.) * 0.05;
                    if !self.blocked(p) {
                        self.player = p;
                    }
                }
            }
            if distance(self.player, CHECKPOINT) < 0.52 {
                self.checkpoint = true;
            }
            if self.player[0].abs() > STAGE_HALF[0] || self.player[1].abs() > STAGE_HALF[1] {
                self.falling = 24;
            }
            if self.falling == 0 {
                self.enter_regions(previous, ids);
            } else {
                self.contacts.fill(false);
            }
            for _ in 0..uses {
                let Some(i) = self.nearest() else { break };
                let id = &self.cfg.entities[i].id;
                if self.state.interact(id) {
                    ids.push(id.clone());
                }
            }
        }
        self.state.finish_tick();
        self.fx
            .record(&self.cfg, &self.state, self.tick, locked, &ids[first_id..]);
    }

    /// Presentation only. Camera commands never enter the input or replay stream.
    pub fn adjust_camera(&mut self, action: CameraAction) {
        self.orbit.adjust(action);
    }

    pub fn draw(&self, frame: &mut Frame) -> Result<(), String> {
        self.draw_scene(frame, &self.state)?;
        self.fx
            .draw(&self.cfg, frame, self.orbit.camera(self.player), self.tick);
        Ok(())
    }

    fn draw_scene(&self, frame: &mut Frame, state: &RuleState) -> Result<(), String> {
        let camera = self.orbit.camera(self.player);
        // Reuse colour AND depth only for an identical projection and viewport.
        let mut cache = self.stage_cache.borrow_mut();
        let (projection, stage) = &mut *cache;
        if *projection != Some(camera) || stage.size() != frame.size() {
            let key = &self.cfg.stage;
            let model = self
                .models
                .get(&key.id)
                .ok_or_else(|| format!("资源 {} 尚未加载。", key.id))?;
            frame.draw(
                model,
                camera,
                Placement {
                    position: [0.; 3],
                    yaw: 0.,
                    scale: 1.,
                    lit: false,
                },
            );
            stage.copy_from(frame);
            *projection = Some(camera);
        } else {
            frame.copy_from(stage);
        }
        let mut draw = |key: &ModelRef, position, yaw, scale, lit, object| {
            let model = self
                .models
                .get(&key.id)
                .ok_or_else(|| format!("资源 {} 尚未加载。", key.id))?;
            frame.set_object(object);
            frame.draw(
                model,
                camera,
                Placement {
                    position,
                    yaw,
                    scale,
                    lit,
                },
            );
            Ok::<(), String>(())
        };
        if let Some(wall) = &self.cfg.wall {
            let [x, z] = self.wall.center;
            draw(&wall.model, [x, 0., z], 0., 1., false, 0)?;
        }
        draw(
            &self.cfg.marker,
            [CHECKPOINT[0], 0., CHECKPOINT[1]],
            0.,
            1.,
            self.checkpoint,
            0,
        )?;
        let time = self.tick as f32 / 60.;
        for (index, e) in self.cfg.entities.iter().enumerate() {
            let s = state.entity(&e.id);
            if !s.visible {
                continue;
            }
            let [x, z] = point(e);
            let floating = matches!(e.model.id.as_str(), "key" | "starlight");
            let y = if floating {
                0.76 + 0.07 * (time * 3.).sin()
            } else {
                0.
            };
            let yaw = if floating {
                0.65 * (time * 2.).sin()
            } else {
                0.
            };
            let (offset, scale) = e.components.as_ref().map_or((0., 1.), collisions::pose);
            draw(
                &e.model,
                [x, y, z],
                yaw + offset,
                scale,
                s.active,
                index as u8 + 1,
            )?;
        }
        let fall = if self.falling > 0 {
            (24 - self.falling) as f32 / 60.
        } else {
            0.
        };
        draw(
            &self.cfg.actor,
            [self.player[0], -4.9 * fall * fall, self.player[1]],
            self.facing[0].atan2(self.facing[1]),
            1.,
            false,
            0,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use weft_rules::spatial::preset;
    fn walk(g: &mut SpatialGame, x: f32, z: f32, ticks: u32) {
        for _ in 0..ticks {
            g.advance(
                STEP,
                Intent {
                    dx: x,
                    dz: z,
                    interact: false,
                },
            )
            .unwrap();
        }
    }
    fn use_item(g: &mut SpatialGame) {
        g.advance(
            STEP,
            Intent {
                interact: true,
                ..Intent::default()
            },
        )
        .unwrap();
    }
    fn room() -> SpatialGame {
        SpatialGame::new(preset(false)).unwrap()
    }

    #[test]
    fn two_routes_share_rules_and_require_a_separate_exit_action() {
        for island in [false, true] {
            let mut g = SpatialGame::new(preset(island)).unwrap();
            use_item(&mut g);
            assert_eq!(g.snapshot().rules.count, 0);
            walk(&mut g, 0., -1., 90);
            use_item(&mut g);
            use_item(&mut g);
            assert_eq!(g.snapshot().rules.count, 1);
            assert_eq!(g.snapshot().rules.entities[0].visible, island);
            assert_eq!(g.snapshot().rules.entities.last().unwrap().visible, !island);
            if !island {
                walk(&mut g, 1., 0., 80);
                walk(&mut g, 0., 1., 23);
                use_item(&mut g);
                assert_eq!(g.snapshot().rules.count, 2);
                walk(&mut g, 0., -1., 23);
                walk(&mut g, 1., 0., 52);
            } else {
                walk(&mut g, 1., 0., 132);
            }
            // Turn before the locked gate. The final target is on the near side.
            walk(&mut g, 0., 1., 90);
            walk(&mut g, 1., 0., 28);
            use_item(&mut g);
            assert!(g.snapshot().rules.entities.last().unwrap().active);
            assert_eq!(g.snapshot().rules.outcome, Outcome::Running);
            walk(&mut g, 0., -1., 90);
            use_item(&mut g);
            assert_eq!(g.snapshot().rules.outcome, Outcome::Won);
            let end = serde_json::json!(g.snapshot());
            use_item(&mut g);
            walk(&mut g, 1., 0., 100);
            assert_eq!(end, serde_json::json!(g.snapshot()));
        }
    }

    #[test]
    fn translated_wall_clips_only_the_segment_and_includes_grazing() {
        let wall = Wall { center: [2., -1.] };
        assert!(wall.occludes([2., -2.], [2., 0.]));
        assert!(wall.occludes([2., -1.], [2., -1.]));
        assert!(!wall.occludes([0., -1.], [0., -1.]));
        assert!(!wall.occludes([2., 0.], [2., 1.]));
        assert!(!wall.occludes([-1., 0.], [0., 0.]));
        let origin = Wall { center: [0.; 2] };
        assert!(origin.occludes([-3., 0.2], [3., 0.2]));
        assert!(!origin.occludes([-3., 0.201], [3., 0.201]));
    }

    #[test]
    fn wall_blocks_motion_and_reach_and_locked_exit_blocks_motion() {
        let mut g = room();
        walk(&mut g, 1., 0., 80);
        walk(&mut g, 0., -1., 70);
        assert!(g.player[1] > 0.42 && g.player[1] < 0.51);
        assert!(distance(g.player, [0., -0.8]) < REACH);
        use_item(&mut g);
        assert_eq!(g.snapshot().rules.count, 0);
        walk(&mut g, 1., 0., 80);
        walk(&mut g, 0., -1., 80);
        assert!(g.player[1] > -1.56);
        use_item(&mut g);
        assert_eq!(g.snapshot().rules.outcome, Outcome::Running);
    }

    #[test]
    fn checkpoint_recovers_without_resetting_rules_or_time() {
        let mut g = room();
        walk(&mut g, 0., -1., 90);
        use_item(&mut g);
        walk(&mut g, 0., 1., 40);
        walk(&mut g, 1., 0., 20);
        assert!(g.checkpoint);
        walk(&mut g, -1., 0., 62);
        assert!(g.falling > 0);
        let t = g.snapshot().rules.time;
        walk(&mut g, 0., 0., 24);
        assert_eq!(g.player, CHECKPOINT);
        assert!(g.snapshot().rules.time > t);
        assert_eq!(g.snapshot().rules.count, 1);
        assert!(!g.snapshot().rules.entities[0].visible);
    }

    #[test]
    fn replay_rates_pause_deadline_and_restart() {
        let mut replay = None;
        for hz in [10, 30, 60] {
            let mut g = room();
            for i in 0..5 * hz {
                g.advance(
                    1. / hz as f64,
                    Intent {
                        dx: 0.,
                        dz: if i < hz * 3 / 2 { -1. } else { 0. },
                        interact: i == hz * 3 / 2,
                    },
                )
                .unwrap();
            }
            assert_eq!(g.tick, 300);
            assert_eq!(g.snapshot().rules.count, 1);
            let state = serde_json::json!(g.snapshot());
            assert_eq!(replay.get_or_insert(state.clone()), &state);
            g.pause();
            assert!(g.advance(0.501, Intent::default()).is_err());
            assert_eq!(serde_json::json!(g.snapshot()), state);
        }
        for late in [false, true] {
            let mut g = room();
            for e in &g.cfg.entities[..3] {
                g.state.interact(&e.id);
            }
            g.player = [4., -1.];
            walk(&mut g, 0., 0., if late { 1800 } else { 1799 });
            use_item(&mut g);
            assert_eq!(
                g.snapshot().rules.outcome,
                if late { Outcome::Lost } else { Outcome::Won }
            );
            assert_eq!(g.tick, 1800);
        }
        assert_eq!(room().tick, 0);
    }

    #[test]
    fn invalid_spatial_edits_do_not_create_a_game() {
        let check = |change: fn(&mut Scene3dSpec)| {
            let mut spec = preset(false);
            change(&mut spec);
            assert!(validate(&spec).is_err());
            assert!(SpatialGame::new(spec).is_err());
        };
        check(|s| s.entities[0].x = i32::MAX);
        check(|s| s.entities[1].z = 0);
        check(|s| s.entities[1].id = s.entities[0].id.clone());
        check(|s| s.entities[1].model.version = 99);
        check(|s| s.entities[1].model.id = "absent".into());
        check(|s| s.entities[1].x = -40);
        check(|s| s.entities[2].enabled = false);
        check(|s| s.rules.clear());
    }
}
