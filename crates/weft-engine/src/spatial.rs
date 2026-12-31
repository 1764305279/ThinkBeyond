//! Fixed-layout 3D diorama, revision 1. World units are metres. Actor motion
//! stays on the XZ plane until the player steps off the platform.
use crate::{
    Outcome,
    model::Model,
    render::{Camera, Frame, Placement},
    scene::{RuleObject, RuleState, SceneSnapshot},
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use weft_spec::{ModelRef, Scene3dSpec, SpatialEntity};

const SPAWN: [f32; 2] = [-4., 2.5];
const CHECKPOINT: [f32; 2] = [-3., 0.];
const WALL: [f32; 2] = [1.8, 0.2];
const RADIUS: f32 = 0.23;
const STEP: f64 = 1. / 60.;
const REACH: f32 = 1.45;

fn point(e: &SpatialEntity) -> [f32; 2] {
    [e.x as f32 / 10., e.z as f32 / 10.]
}
fn distance([x, z]: [f32; 2], [a, b]: [f32; 2]) -> f32 {
    (x - a).hypot(z - b)
}
fn wall([x, z]: [f32; 2], padding: f32) -> bool {
    x.abs() <= WALL[0] + padding && z.abs() <= WALL[1] + padding
}

// Slab intersection clips the whole segment, including grazing the wall.
fn occluded(start: [f32; 2], end: [f32; 2]) -> bool {
    let (mut low, mut high) = (0f32, 1f32);
    for i in 0..2 {
        let d = end[i] - start[i];
        if d.abs() < 1e-6 {
            if start[i].abs() > WALL[i] {
                return false;
            }
        } else {
            let a = (-WALL[i] - start[i]) / d;
            let b = (WALL[i] - start[i]) / d;
            low = low.max(a.min(b));
            high = high.min(a.max(b));
        }
    }
    low <= high
}

fn compile(cfg: &Scene3dSpec) -> Result<RuleState, String> {
    if cfg.version != 3 {
        return Err("暂不支持此三维场景版本。".into());
    }
    for key in cfg.resources() {
        crate::model::validate_ref(key)?;
    }
    if cfg.stage.id != "stage" || cfg.actor.id != "actor" || cfg.marker.id != "marker" {
        return Err("场地、角色或检查点资源类型不正确。".into());
    }
    let objects = cfg
        .entities
        .iter()
        .map(|e| RuleObject {
            id: &e.id,
            visible: e.visible,
            enabled: e.enabled,
        })
        .collect::<Vec<_>>();
    let state = RuleState::compile(&objects, &cfg.rules, cfg.time)?;
    for (i, e) in cfg.entities.iter().enumerate() {
        if !matches!(e.model.id.as_str(), "door" | "boat" | "key" | "beacon") {
            return Err(format!("资源 {} 不能用于互动对象。", e.model.id));
        }
        let p = point(e);
        if !(-51..=51).contains(&e.x)
            || !(-31..=31).contains(&e.z)
            || wall(p, 0.5)
            || distance(p, SPAWN) < 1.
            || distance(p, CHECKPOINT) < 0.95
        {
            return Err(format!(
                "对象 {} 超出场地或靠近墙体、出生点、检查点。",
                e.id
            ));
        }
        if cfg.entities[..i]
            .iter()
            .any(|o| distance(point(o), p) < 1.6)
        {
            return Err(format!("对象 {} 与其他对象太近，请间隔至少 1.6 米。", e.id));
        }
    }
    Ok(state)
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
    cfg: Scene3dSpec,
    state: RuleState,
    models: BTreeMap<String, Model>,
    player: [f32; 2],
    facing: [f32; 2],
    checkpoint: bool,
    falling: u32,
    tick: u32,
    remainder: f64,
    pending: bool,
    stage_cache: std::cell::RefCell<Frame>,
}

impl SpatialGame {
    pub fn new(cfg: Scene3dSpec) -> Result<Self, String> {
        Ok(Self {
            state: compile(&cfg)?,
            cfg,
            models: BTreeMap::new(),
            player: SPAWN,
            facing: [0., -1.],
            checkpoint: false,
            falling: 0,
            tick: 0,
            remainder: 0.,
            pending: false,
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
                let status = &self.state.snapshot().entities[i];
                if !status.visible || !status.enabled {
                    return None;
                }
                let p = point(e);
                let d = distance(p, self.player);
                let dot = (p[0] - self.player[0]) * self.facing[0]
                    + (p[1] - self.player[1]) * self.facing[1];
                if d > REACH || (d > 0.67 && dot < 0.15 * d) || occluded(self.player, p) {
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

    fn blocked(&self, p: [f32; 2]) -> bool {
        wall(p, RADIUS)
            || self
                .cfg
                .entities
                .iter()
                .zip(self.state.snapshot().entities)
                .any(|(e, s)| {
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
        self.pending = false;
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
        self.pending |= input.interact;
        self.remainder += dt * 60.;
        while self.remainder >= 1. - 1e-9 && self.state.snapshot().outcome == Outcome::Running {
            self.remainder -= 1.;
            self.tick += 1;
            if self.falling > 0 {
                self.falling -= 1;
                if self.falling == 0 {
                    self.player = if self.checkpoint { CHECKPOINT } else { SPAWN };
                    self.facing = [0., -1.];
                }
            } else {
                let len = input.dx.hypot(input.dz);
                if len > 0.001 {
                    self.facing = [input.dx / len, input.dz / len];
                    for (axis, amount) in [input.dx, input.dz].into_iter().enumerate() {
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
                if self.player[0].abs() > 6. || self.player[1].abs() > 4. {
                    self.falling = 24;
                }
                if self.pending
                    && let Some(i) = self.nearest()
                {
                    self.state.interact(&self.cfg.entities[i].id);
                }
            }
            self.pending = false;
            self.state.step(STEP);
        }
        Ok(())
    }

    pub fn draw(&self, frame: &mut Frame) -> Result<(), String> {
        let camera = Camera {
            focus: [0., 0.4, 0.],
            height: 8.35,
            pitch: 0.93,
            yaw: 0.,
        };
        // Revision 1 has a fixed camera and exactly one immutable stage.
        // Keep a single size per game and discard it with the model on free.
        let mut stage = self.stage_cache.borrow_mut();
        if stage.size() != frame.size() {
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
        } else {
            frame.copy_from(&stage);
        }
        let mut draw = |key: &ModelRef, position, yaw, lit, object| {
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
                    scale: 1.,
                    lit,
                },
            );
            Ok::<(), String>(())
        };
        draw(
            &self.cfg.marker,
            [CHECKPOINT[0], 0., CHECKPOINT[1]],
            0.,
            self.checkpoint,
            0,
        )?;
        let time = self.tick as f32 / 60.;
        for (index, (e, s)) in self
            .cfg
            .entities
            .iter()
            .zip(self.state.snapshot().entities)
            .enumerate()
        {
            if !s.visible {
                continue;
            }
            let [x, z] = point(e);
            let floating = e.model.id == "key";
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
            // Validation limits a scene to 12 entities. Hidden entities retain their slot.
            draw(&e.model, [x, y, z], yaw, s.active, (index + 1) as u8)?;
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
