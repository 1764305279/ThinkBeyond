//! Headless simulation in a 960 x 540 or 540 x 960 world. Time and player input come only
//! from the host. Replaying the same seed and sequence of calls reproduces a run.

pub mod badminton;
pub mod bubble;
pub mod cow_run;
pub mod dive;
pub mod dorm;
pub mod duel;
pub mod duo;
pub mod field2d;
mod fixed;
pub mod heist;
pub mod hotpot;
pub mod model;
pub mod physics;
pub mod playtest;
pub mod render;
pub mod rules;
pub mod run;
pub mod sausage;
pub mod scene;
pub mod ski;
pub mod snack;
pub mod spatial;
pub mod starfall;
mod starfall_maps;
pub mod terrain;
pub mod turtle;
pub mod village;
pub mod water;

pub mod capy;
mod capy_physics;
pub mod chick;
pub mod cloudstride;
pub mod fish;
pub mod flight;
pub mod legday;
mod levels;
pub mod overtime;
pub mod platform;

use platform::Stage;
use serde::{Deserialize, Serialize};
use weft_spec::{GameSpec, MAX_STAGES, Mode};

mod arcade;
mod bricks;
pub mod garden;
pub mod grid;
pub mod grid_path;
pub mod link;
mod memory;
mod mole;
mod reef;
pub mod salvage;
mod snake;
pub use arcade::Arcade;

mod effects;
mod motifs;
use effects::EffectPlayer;
pub use effects::{Draw, Feedback, Preview};
use weft_spec::effects::Effects;

const MAX_STEP: f64 = 0.06;
const INVINCIBILITY: f64 = 1.1;
const TAP_LIFETIME: f64 = 3.7;
const EPS: f64 = 1e-9;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Outcome {
    Running,
    Won,
    Lost,
    Draw,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Object {
    pub x: f64,
    pub y: f64,
    pub bad: bool,
    /// Bobbing and rotation phase, in radians.
    pub seed: f64,
    #[serde(skip)]
    base: f64,
    #[serde(skip)]
    ttl: f64,
}

impl Object {
    fn within(&self, x: f64, y: f64, radius: f64) -> bool {
        let dx = self.x - x;
        let dy = self.y - y;
        dx * dx + dy * dy < radius * radius
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Hit {
    pub x: f64,
    pub y: f64,
    pub bad: bool,
}

/// Read-only view. Objects and events are not duplicated on every frame.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Snapshot<'a> {
    /// Additional drawing data for arcade boards. Legacy snapshots are unchanged.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub arcade: Option<&'a Arcade>,
    pub player: Point,
    pub objects: &'a [Object],
    pub time: f64,
    pub count: i32,
    pub hp: i32,
    pub inv: f64,
    pub outcome: Outcome,
    /// Hits caused by the most recent step or tap. Reading does not drain them.
    pub events: &'a [Hit],
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stage: Option<&'a Stage>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fish: Option<&'a fish::Fish>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub arena: Option<&'a bubble::Arena>,
}

// SplitMix64 keeps object placement independent of cosmetic randomness in the UI.
struct Random(u64);

impl Random {
    fn shuffle<T>(&mut self, values: &mut [T]) {
        for i in (1..values.len()).rev() {
            let j = self.range(0., (i + 1) as f64) as usize;
            values.swap(i, j);
        }
    }

    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    fn range(&mut self, low: f64, high: f64) -> f64 {
        let unit = (self.next_u64() >> 11) as f64 / (1_u64 << 53) as f64;
        low + unit * (high - low)
    }
}

pub struct Game {
    portrait: bool,
    spec: GameSpec,
    arcade: Option<Arcade>,
    rng: Random,
    effects: EffectPlayer,
    player: Point,
    objects: Vec<Object>,
    next_good: f64,
    next_bad: f64,
    time: f64,
    count: i32,
    hp: i32,
    inv: f64,
    outcome: Outcome,
    events: Vec<Hit>,
    stage: Option<Stage>,
    fish: Option<fish::Fish>,
    arena: Option<bubble::Arena>,
}

/// Digital controls sampled for this simulation tick. An empty pad reproduces
/// legacy keyboard and drag input exactly. The host never supplies a speed.
#[derive(Clone, Copy, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct PadInput {
    pub left: bool,
    pub right: bool,
    pub up: bool,
    pub down: bool,
    pub boost: bool,
    pub precision: bool,
}

impl PadInput {
    fn axis(key: i32, negative: bool, positive: bool) -> f64 {
        f64::from(i32::from(positive || key > 0) - i32::from(negative || key < 0))
    }

    fn rate(self) -> f64 {
        if self.precision {
            0.5
        } else if self.boost {
            1.5
        } else {
            1.0
        }
    }
}

impl Game {
    /// Starts immediately. Hosts should validate drafts before constructing a game.
    pub fn new(spec: GameSpec, seed: u32) -> Self {
        Self::with_effects(spec, seed, Effects::default(), false)
            .expect("built-in feedback is valid")
    }

    pub fn with_effects(
        spec: GameSpec,
        seed: u32,
        effects: Effects,
        reduced_motion: bool,
    ) -> Result<Self, String> {
        Self::with_layout(spec, seed, effects, reduced_motion, false)
    }
    pub fn new_portrait(spec: GameSpec, seed: u32) -> Self {
        Self::with_layout(spec, seed, Effects::default(), false, true)
            .expect("built-in feedback is valid")
    }
    fn with_layout(
        mut spec: GameSpec,
        seed: u32,
        effects: Effects,
        reduced_motion: bool,
        portrait: bool,
    ) -> Result<Self, String> {
        let portrait = portrait && matches!(spec.mode, Mode::Collect | Mode::Avoid | Mode::Tap);
        // Keep the low-level simulation bounded even for direct Rust callers.
        spec.speed = spec.speed.clamp(1, 3);
        spec.time = spec.time.clamp(10, 120);
        spec.target = spec.target.clamp(
            1,
            if spec.mode.is_platform() {
                MAX_STAGES
            } else if spec.mode == Mode::Salvage {
                weft_spec::salvage_total()
            } else if spec.mode == Mode::Garden {
                weft_spec::GARDEN_MAX
            } else if spec.mode == Mode::Link {
                weft_spec::LINK_MAX_PAIRS
            } else {
                50
            },
        );
        spec.lives = if spec.mode == Mode::Garden {
            spec.lives.clamp(
                *weft_spec::GARDEN_COLORS.start(),
                *weft_spec::GARDEN_COLORS.end(),
            )
        } else {
            spec.lives.clamp(1, 9)
        };
        let mut game = Self {
            spec,
            arcade: None,
            rng: Random(seed.into()),
            effects: EffectPlayer::new(seed, effects, reduced_motion)?,
            portrait,
            player: if portrait {
                Point { x: 267.0, y: 760.0 }
            } else {
                Point { x: 200.0, y: 267.0 }
            },
            objects: Vec::with_capacity(16),
            next_good: 0.1,
            next_bad: 1.3,
            time: 0.0,
            count: 0,
            hp: spec.lives,
            inv: 0.0,
            outcome: Outcome::Running,
            events: Vec::new(),
            stage: None,
            fish: None,
            arena: None,
        };

        if spec.mode == Mode::Bubble {
            game.player = Point { x: 0., y: 0. };
            game.arena = Some(bubble::Arena::new(spec, &mut game.rng));
            return Ok(game);
        }
        if spec.mode == Mode::Chop {
            game.fish = Some(fish::Fish::new(&mut game.rng));
            return Ok(game);
        }
        if spec.mode.is_platform() {
            game.stage = Some(levels::load(spec.mode, 1));
            return Ok(game);
        }
        game.arcade = Arcade::new(spec, &mut game.rng);
        if game.arcade.is_some() {
            return Ok(game);
        }
        let avoid = spec.mode == Mode::Avoid;
        let initial = if spec.mode == Mode::Tap {
            [(290., 280., false), (720., 177., false), (456., 368., true)]
        } else {
            [(485., 250., avoid), (780., 145., avoid), (930., 370., true)]
        };
        for (x, y, bad) in initial {
            let object = game.object(x, y, bad);
            game.objects.push(object);
        }
        Ok(game)
    }

    /// Read-only drawing data. A second read cannot replay a hit.
    pub fn feedback(&self) -> &Feedback {
        self.effects.frame()
    }

    /// Finish an existing animation behind the result without advancing game time.
    pub fn settle(&mut self, dt: f64) {
        if self.outcome != Outcome::Running && dt.is_finite() && dt > 0.0 {
            self.effects.advance(dt.min(MAX_STEP));
        }
    }

    pub fn snapshot(&self) -> Snapshot<'_> {
        let first = self.stage.as_ref().map(|stage| &stage.actors[0]);
        Snapshot {
            arcade: self.arcade.as_ref(),
            player: first.map_or(self.player, |a| Point { x: a.x, y: a.y }),
            objects: &self.objects,
            time: self.time,
            count: self.count,
            hp: self.hp,
            inv: first.map_or(self.inv, |a| a.inv),
            outcome: self.outcome,
            events: &self.events,
            stage: self.stage.as_ref(),
            fish: self.fish.as_ref(),
            arena: self.arena.as_ref(),
        }
    }

    /// Legacy bounded single step. Timed hosts use Run::frame. Delta is in seconds, direction components
    /// are in -1..=1, and the optional drag target is in world coordinates.
    pub fn step(&mut self, dt: f64, dx: i32, dy: i32, touch: Option<(f64, f64)>) {
        self.step_with_pad(dt, dx, dy, touch, PadInput::default());
    }

    /// The modifiers affect steering only, never the game clock or object motion.
    pub fn step_with_pad(
        &mut self,
        dt: f64,
        dx: i32,
        dy: i32,
        touch: Option<(f64, f64)>,
        pad: PadInput,
    ) {
        if self.arena.is_some() {
            let dir = match (dx.signum(), dy.signum()) {
                (1, _) => 1,
                (-1, _) => 3,
                (_, 1) => 2,
                (_, -1) => 4,
                _ => 0,
            };
            self.step_bubble(dt, bubble::Input { dir, drop: false }, None);
            return;
        }
        if self.stage.is_some() {
            self.step_platform(dt, dx, dy < 0, 0, false);
            return;
        }
        let Some(dt) = self.begin_step(dt) else {
            return;
        };
        if self.fish.is_some() {
            self.step_fish();
            self.check_deadline();
            return;
        }
        self.inv -= dt;
        if self.inv < EPS {
            self.inv = 0.0;
        }
        if self.arcade.is_some() {
            self.advance_arcade(dt, dx, dy, touch);
        } else {
            if self.spec.mode != Mode::Tap {
                self.move_player(
                    dt * pad.rate(),
                    PadInput::axis(dx, pad.left, pad.right),
                    PadInput::axis(dy, pad.up, pad.down),
                    touch,
                );
            }
            self.spawn_due();
            self.advance_objects(dt);
        }
        self.check_deadline();
    }

    fn begin_step(&mut self, dt: f64) -> Option<f64> {
        self.events.clear();
        if self.outcome != Outcome::Running || !dt.is_finite() || dt <= 0.0 {
            return None;
        }
        let dt = dt.min(MAX_STEP).min(f64::from(self.spec.time) - self.time);
        self.effects.advance(dt);
        self.time += dt;
        Some(dt)
    }

    // A hit at the deadline takes precedence over the clock.
    fn check_deadline(&mut self) {
        let deadline = f64::from(self.spec.time);
        if self.time + EPS >= deadline {
            self.time = deadline;
            if self.outcome == Outcome::Running {
                self.finish(self.spec.mode == Mode::Avoid);
            }
        }
    }

    /// A cleaver lands after its wind-up. Other tap targets resolve immediately.
    pub fn tap(&mut self, x: f64, y: f64) {
        self.events.clear();
        if self.outcome != Outcome::Running || !x.is_finite() || !y.is_finite() {
            return;
        }
        if let Some(board) = &mut self.arcade {
            if let Some((event, points)) = board.tap(x, y, self.time, &mut self.rng) {
                let stuck = matches!(board,Arcade::Garden(b) if !b.playable);
                self.resolve_points(event, points);
                if stuck && self.outcome == Outcome::Running {
                    self.outcome = Outcome::Lost;
                }
            }
            return;
        }
        if let Some(fish) = &mut self.fish {
            fish.chop(self.time, Point { x, y }, self.spec.speed, &mut self.rng);
            return;
        }
        if self.spec.mode != Mode::Tap {
            return;
        }
        let selected = self
            .objects
            .iter()
            .enumerate()
            .filter(|(_, obj)| obj.within(x, y, 45.0))
            .min_by_key(|(_, obj)| obj.bad);
        if let Some((i, _)) = selected {
            self.hit(i);
            self.objects.retain(|obj| obj.ttl > EPS);
        }
    }

    fn move_player(&mut self, dt: f64, dx: f64, dy: f64, touch: Option<(f64, f64)>) {
        let p = &mut self.player;
        if let Some((x, y)) = touch.filter(|(x, y)| x.is_finite() && y.is_finite()) {
            let follow = 1.0 - (-14.0 * dt).exp();
            p.x += (x - p.x) * follow;
            p.y += (y - p.y) * follow;
        }
        let ((left, right), (top, bottom)) = if self.portrait {
            ((57., 505.), (45., 915.))
        } else {
            ((45., 915.), (57., 505.))
        };
        p.x = (p.x + 440.0 * dt * dx).clamp(left, right);
        p.y = (p.y + 440.0 * dt * dy).clamp(top, bottom);
    }

    fn object(&mut self, x: f64, y: f64, bad: bool) -> Object {
        Object {
            x: if self.portrait { y } else { x },
            y: if self.portrait { 960. - x } else { y },
            bad,
            base: y,
            seed: self.rng.range(0., 6.),
            ttl: TAP_LIFETIME,
        }
    }

    fn spawn_due(&mut self) {
        let mode = self.spec.mode;
        if mode != Mode::Avoid && self.time + EPS >= self.next_good {
            self.spawn(false);
            self.next_good = self.time
                + if mode == Mode::Tap {
                    0.62
                } else {
                    (f64::from(self.spec.time - 3) / (f64::from(self.spec.target) * 1.5)).min(1.15)
                };
        }
        if self.time + EPS >= self.next_bad {
            self.spawn(true);
            let speed = f64::from(self.spec.speed);
            self.next_bad = self.time
                + match mode {
                    Mode::Avoid => 1.05 - speed * 0.15,
                    Mode::Tap => 1.9,
                    Mode::Collect => 2.3 - speed * 0.21,
                    Mode::Jump
                    | Mode::Traps
                    | Mode::Duo
                    | Mode::Snake
                    | Mode::Bricks
                    | Mode::Memory
                    | Mode::Garden
                    | Mode::Link
                    | Mode::Salvage
                    | Mode::Mole
                    | Mode::Fish
                    | Mode::Bubble
                    | Mode::Chop => unreachable!(),
                };
        }
    }

    fn spawn(&mut self, bad: bool) {
        let tap = self.spec.mode == Mode::Tap;
        let (preferred, minimum) = if tap { (118., 76.) } else { (90., 60.) };
        for attempt in 1..=14 {
            let x = if tap { self.rng.range(64., 896.) } else { 990. };
            let y = self.rng.range(100., 470.);
            let candidate = self.object(x, y, bad);
            // Only relax the spacing on the final attempt.
            let spacing = if attempt == 14 { minimum } else { preferred };
            if !self
                .objects
                .iter()
                .any(|obj| obj.within(candidate.x, candidate.y, spacing))
            {
                self.objects.push(candidate);
                break;
            }
        }
    }

    fn advance_objects(&mut self, dt: f64) {
        let speed = [150., 205., 270.][(self.spec.speed - 1) as usize];
        for i in 0..self.objects.len() {
            let obj = &mut self.objects[i];
            let (across, along) = if self.portrait {
                (&mut obj.x, &mut obj.y)
            } else {
                (&mut obj.y, &mut obj.x)
            };
            if self.spec.mode == Mode::Tap {
                *across =
                    obj.base + (obj.seed + self.time * f64::from(self.spec.speed)).sin() * 19.;
                obj.ttl -= dt;
            } else {
                *along += if self.portrait {
                    speed * dt
                } else {
                    -speed * dt
                };
                *across = obj.base + (obj.seed + self.time * 2.).sin() * 16.;
                let radius = if obj.bad { 31. } else { 44. };
                if obj.within(self.player.x, self.player.y, radius) {
                    self.hit(i);
                    if self.outcome != Outcome::Running {
                        break;
                    }
                }
            }
        }
        self.objects.retain(|obj| {
            obj.ttl > EPS
                && if self.portrait {
                    obj.y < 1000.
                } else {
                    obj.x > -40.
                }
        });
    }

    fn finish(&mut self, won: bool) {
        if self.outcome == Outcome::Running {
            self.outcome = if won { Outcome::Won } else { Outcome::Lost };
            if matches!(self.spec.mode, Mode::Collect | Mode::Avoid | Mode::Tap) {
                self.effects.finish(won);
            }
        }
    }

    fn hit(&mut self, i: usize) {
        let obj = &mut self.objects[i];
        if obj.bad && self.inv > 0.0 {
            return;
        }
        obj.ttl = 0.0;
        let event = Hit {
            x: obj.x,
            y: obj.y,
            bad: obj.bad,
        };
        self.resolve(event);
    }

    fn resolve(&mut self, event: Hit) {
        self.resolve_points(event, 1)
    }

    fn resolve_points(&mut self, event: Hit, points: i32) {
        if event.bad {
            self.hp -= 1;
            if self.arcade.is_none() || self.spec.mode == Mode::Fish {
                self.inv = INVINCIBILITY;
            }
        } else {
            self.count += points;
        }
        self.events.push(event);
        if matches!(self.spec.mode, Mode::Collect | Mode::Avoid | Mode::Tap) {
            self.effects.emit(event);
        }
        if self.hp == 0 {
            self.finish(false);
        } else if self.spec.mode != Mode::Avoid && self.count >= self.spec.target {
            self.finish(true);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn overlapping_targets_favor_good_over_bad() {
        let mut game = Game::new(
            GameSpec {
                mode: Mode::Tap,
                ..GameSpec::default()
            },
            0,
        );
        game.objects = vec![
            game.object(100., 100., true),
            game.object(180., 100., false),
        ];
        game.tap(140., 100.);
        assert_eq!(game.count, 1);
        assert_eq!(game.hp, 3);
        assert!(game.objects[0].bad);
    }

    #[test]
    fn simultaneous_flight_collisions_cost_only_one_life() {
        let mut game = Game::new(
            GameSpec {
                mode: Mode::Avoid,
                ..GameSpec::default()
            },
            0,
        );
        game.objects = vec![game.object(200., 267., true), game.object(210., 267., true)];
        game.step(0.01, 0, 0, None);
        assert_eq!(game.hp, 2);
        assert_eq!(game.events.len(), 1);
        assert_eq!(game.objects.len(), 1);
        assert_eq!(game.feedback().bursts.len(), 1);
        game.step(0.01, 0, 0, None);
        assert_eq!(game.hp, 2);
        assert!(game.events.is_empty());
        assert_eq!(game.feedback().bursts.len(), 1);
    }

    #[test]
    fn collision_at_deadline_precedes_timeout() {
        for (mode, bad, expected) in [
            (Mode::Avoid, true, Outcome::Lost),
            (Mode::Collect, false, Outcome::Won),
        ] {
            let mut game = Game::new(
                GameSpec {
                    mode,
                    lives: 1,
                    target: 1,
                    ..GameSpec::default()
                },
                1,
            );
            game.time = f64::from(game.spec.time) - 0.01;
            game.objects = vec![game.object(200., 267., bad)];
            game.step(0.02, 0, 0, None);
            assert_eq!(game.outcome, expected);
            assert_eq!(game.events.len(), 1);
        }
    }
}
