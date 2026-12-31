//! A timed game owns its clock, device state and evidence. The host submits
//! events before drawing, once per event, without predicting ticks or targets.
use crate::{
    Game, Hit, Outcome, Snapshot,
    fixed::{Clock, STEP},
    scene::{SceneGame, SceneSnapshot},
    spatial::{SpatialGame, SpatialSnapshot},
};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use weft_spec::{
    GameSpec, Mode, Scene3dSpec, SceneSpec,
    input::{Device, Key, Phase, TICKS_PER_SECOND, TimedInput},
};

mod replay;
pub use replay::{Divergence, Replay};

#[derive(Clone, Serialize)]
#[serde(untagged)]
pub enum Project {
    Classic(GameSpec),
    Portrait { portrait: GameSpec },
    Scene(SceneSpec),
    Spatial(Scene3dSpec),
}

pub enum World {
    Classic(Box<Game>),
    Scene(SceneGame),
    Spatial(Box<SpatialGame>),
}

#[derive(Serialize)]
#[serde(untagged)]
pub enum State<'a> {
    Classic(Snapshot<'a>),
    Scene(SceneSnapshot<'a>),
    Spatial(SpatialSnapshot<'a>),
}

impl World {
    pub fn snapshot(&self) -> State<'_> {
        match self {
            Self::Classic(g) => State::Classic(g.snapshot()),
            Self::Scene(g) => State::Scene(g.snapshot()),
            Self::Spatial(g) => State::Spatial(g.snapshot()),
        }
    }

    fn running(&self) -> bool {
        (match self {
            Self::Classic(g) => g.outcome,
            Self::Scene(g) => g.snapshot().outcome,
            Self::Spatial(g) => g.snapshot().rules.outcome,
        }) == Outcome::Running
    }
}

#[derive(Serialize)]
pub struct Update<'a> {
    pub paused: bool,
    pub tick: u32,
    pub state: State<'a>,
    // Include effects from every tick since the previous draw, exactly once.
    pub hits: Vec<Hit>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub feedback: Option<&'a crate::Feedback>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Action {
    pub seq: u32,
    pub player: u8,
    pub device: Device,
}

#[derive(Default)]
struct Controls {
    held: Vec<(Key, bool)>,
    touch: Option<(f64, f64)>,
}

impl Controls {
    fn key(&mut self, code: Key, pad: bool, down: bool) -> bool {
        if !down {
            self.held.retain(|k| *k != (code, pad));
            return false;
        }
        if self.held.contains(&(code, pad)) {
            return false;
        }
        self.held.push((code, pad));
        self.touch = None;
        true
    }

    fn axes(&self, pulses: &[Key]) -> (i32, i32) {
        use Key::*;
        let held = |a, b| {
            i32::from(
                self.held.iter().any(|(k, _)| *k == a || *k == b)
                    || pulses.contains(&a)
                    || pulses.contains(&b),
            )
        };
        (
            held(KeyD, ArrowRight) - held(KeyA, ArrowLeft),
            held(KeyS, ArrowDown) - held(KeyW, ArrowUp),
        )
    }
}

#[derive(Default)]
struct Inputs {
    players: [Controls; 2],
}

impl Inputs {
    fn step(&mut self, world: &mut World, actions: &[Action], hits: &mut Vec<Hit>) -> Vec<String> {
        let mut ids = Vec::new();
        let mut uses = 0;
        let mut pulses = [Vec::new(), Vec::new()];
        for &Action { player, device, .. } in actions {
            let index = usize::from(player - 1);
            let controls = &mut self.players[index];
            match device {
                Device::Key { code, down } | Device::Pad { code, down } => {
                    if controls.key(code, matches!(device, Device::Pad { .. }), down) {
                        if code == Key::KeyE {
                            uses += 1;
                        } else {
                            // Preserve a short press even if released before the next tick.
                            pulses[index].push(code);
                        }
                    }
                }
                Device::Pointer { x, y, phase } => match world {
                    World::Spatial(_) if phase == Phase::Down => uses += 1,
                    World::Scene(g) if phase == Phase::Down => {
                        if let Some(id) = g.hit(x, y) {
                            ids.push(id.to_owned());
                            hits.push(Hit { x, y, bad: false });
                        }
                    }
                    World::Classic(g) => {
                        if phase == Phase::Down {
                            g.tap(x, y);
                            hits.extend_from_slice(&g.events);
                        }
                        if matches!(
                            g.spec.mode,
                            Mode::Avoid | Mode::Collect | Mode::Bricks | Mode::Fish
                        ) {
                            controls.touch = (phase != Phase::Up).then_some((x, y));
                        }
                    }
                    _ => {}
                },
            }
        }
        let (dx, dy) = self.players[0].axes(&pulses[0]);
        match world {
            World::Classic(g) => {
                if g.spec.mode.is_platform() {
                    let (dx2, dy2) = self.players[1].axes(&pulses[1]);
                    g.step_platform(STEP, dx, dy < 0, dx2, dy2 < 0);
                } else {
                    g.step(STEP, dx, dy, self.players[0].touch);
                }
                hits.extend_from_slice(&g.events);
            }
            World::Scene(g) => g.finish_tick(),
            World::Spatial(g) => g.fixed_step(dx as f32, dy as f32, uses, &mut ids),
        }
        ids
    }
}

pub struct Run {
    project: Project,
    world: World,
    clock: Clock,
    deadline: u32,
    inputs: Inputs,
    queue: VecDeque<(u32, Action)>,
    last_seq: u32,
    last_ms: f64,
    paused: bool,
    reset: bool,
    replay: Replay,
    legacy: bool,
}

impl Run {
    /// As with Game::new, validate seven-field drafts before construction.
    pub fn new(project: Project, seed: u32) -> Result<Self, String> {
        Self::with_effects(project, seed, Default::default(), false)
    }

    pub fn with_effects(
        project: Project,
        seed: u32,
        effects: weft_spec::effects::Effects,
        reduced_motion: bool,
    ) -> Result<Self, String> {
        let (world, seconds) = match &project {
            Project::Classic(cfg) | Project::Portrait { portrait: cfg } => (
                World::Classic(Box::new(Game::with_layout(
                    *cfg,
                    seed,
                    effects,
                    reduced_motion,
                    matches!(project, Project::Portrait { .. }),
                )?)),
                cfg.time.clamp(10, 120),
            ),
            Project::Scene(cfg) => (World::Scene(SceneGame::new(cfg.clone())?), cfg.time),
            Project::Spatial(cfg) => (
                World::Spatial(Box::new(SpatialGame::new(cfg.clone())?)),
                cfg.time,
            ),
        };
        Ok(Self {
            replay: Replay::new(&project, seed),
            project,
            world,
            deadline: seconds as u32 * TICKS_PER_SECOND,
            inputs: Inputs::default(),
            clock: Clock::default(),
            queue: VecDeque::new(),
            last_seq: 0,
            last_ms: 0.,
            paused: false,
            reset: false,
            legacy: false,
        })
    }

    pub fn world(&self) -> &World {
        &self.world
    }

    /// Advance cosmetic feedback separately from the recorded world state.
    pub fn settle(&mut self, dt: f64) -> Result<Option<&crate::Feedback>, String> {
        let World::Classic(game) = &mut self.world else {
            return Err("该场景不支持结算特效。".into());
        };
        game.settle(dt);
        Ok(game.feedback().active().then(|| game.feedback()))
    }

    pub fn spatial(&mut self) -> Result<&mut SpatialGame, String> {
        match &mut self.world {
            World::Spatial(g) => Ok(g),
            _ => Err("此场景不支持三维资源。".into()),
        }
    }

    /// Never interleave old direct mutations with a timed recording.
    pub fn legacy(&mut self) -> Result<&mut World, String> {
        if !self.replay.steps.is_empty() || self.last_seq != 0 || self.last_ms != 0. || self.paused
        {
            return Err("本局已使用定时输入。".into());
        }
        self.legacy = true;
        Ok(&mut self.world)
    }

    pub fn replay(&self) -> Result<&Replay, String> {
        if self.legacy {
            return Err("旧版单步接口不记录定时回放。".into());
        }
        Ok(&self.replay)
    }

    pub fn verify(&self) -> Result<Option<Divergence>, String> {
        self.replay()?.verify(&self.project)
    }

    fn valid(&self, action: &Action) -> bool {
        let duo = matches!(&self.project, Project::Classic(cfg) if cfg.mode == Mode::Duo);
        (action.player == 1 || (duo && action.player == 2))
            && match action.device {
                Device::Pointer { x, y, .. } => {
                    x.is_finite() && y.is_finite() && action.player == 1
                }
                _ => true,
            }
    }

    pub fn input(&mut self, event: TimedInput) -> Result<(), String> {
        self.replay()?;
        if self.paused || !self.world.running() {
            return Ok(());
        }
        let action = Action {
            seq: event.seq,
            player: event.player,
            device: event.device,
        };
        let tick = self.clock.event_tick(event.ms, self.deadline)?;
        if event.seq <= self.last_seq || event.ms < self.last_ms || !self.valid(&action) {
            return Err("请检查输入时间、序号和玩家。".into());
        }
        if self.queue.len() >= 1024 {
            return Err("单帧输入过多，请暂停后继续。".into());
        }
        self.last_seq = event.seq;
        self.last_ms = event.ms;
        self.queue.push_back((tick, action));
        Ok(())
    }

    pub fn pause(&mut self) {
        if self.legacy {
            if let World::Spatial(g) = &mut self.world {
                g.pause();
            }
            return;
        }
        self.paused = true;
        self.queue.clear();
        self.inputs = Inputs::default();
        self.clock.pause();
        self.last_ms = 0.;
        self.reset = true;
    }

    pub fn resume(&mut self) {
        self.paused = false;
    }

    /// Absolute milliseconds since start or resume. A background gap freezes
    /// the previous state, including its fractional tick, and clears all input.
    pub fn frame(&mut self, ms: f64) -> Result<Update<'_>, String> {
        self.replay()?;
        let mut hits = Vec::new();
        if !self.paused && self.world.running() {
            if ms < self.last_ms {
                return Err("帧时间早于输入。".into());
            }
            if let Some(target) = self.clock.frame(ms)? {
                self.last_ms = ms;
                while self.replay.tick() < target && self.world.running() {
                    let tick = self.replay.tick() + 1;
                    let mut actions = Vec::new();
                    while self.queue.front().is_some_and(|(t, _)| *t == tick) {
                        actions.push(self.queue.pop_front().unwrap().1);
                    }
                    let reset = std::mem::take(&mut self.reset);
                    self.commit(actions, reset, &mut hits);
                }
            } else {
                self.pause();
            }
        }
        Ok(Update {
            paused: self.paused,
            tick: self.replay.tick(),
            state: self.world.snapshot(),
            hits,
            feedback: match &self.world {
                World::Classic(g) if g.feedback().active() => Some(g.feedback()),
                _ => None,
            },
        })
    }

    /// Replay one accepted studio tick, without sampling a new device clock.
    pub fn play_recorded_tick(&mut self, reset: bool, actions: Vec<Action>) -> Result<(), String> {
        self.replay()?;
        let mut seq = self.last_seq;
        if !self.world.running()
            || actions.len() > 1024
            || actions.iter().any(|action| {
                let previous = seq;
                seq = action.seq;
                action.seq <= previous || !self.valid(action)
            })
        {
            return Err("回放输入无效。".into());
        }
        self.last_seq = seq;
        self.commit(actions, reset, &mut Vec::new());
        Ok(())
    }

    fn commit(&mut self, actions: Vec<Action>, reset: bool, hits: &mut Vec<Hit>) {
        if reset {
            self.inputs = Inputs::default();
        }
        let ids = self.inputs.step(&mut self.world, &actions, hits);
        self.replay
            .record(actions, reset, ids, self.world.snapshot());
    }
}
