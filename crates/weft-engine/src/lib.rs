//! Headless simulation in a 960 x 540 world. Time and player input come only
//! from the host. Replaying the same seed and sequence of calls reproduces a run.

mod effects;
use effects::EffectPlayer;
pub use effects::{Draw, Feedback, Preview};
use serde::Serialize;
use weft_spec::effects::Effects;
use weft_spec::{GameSpec, Mode};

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
    pub player: Point,
    pub objects: &'a [Object],
    pub time: f64,
    pub count: i32,
    pub hp: i32,
    pub inv: f64,
    pub outcome: Outcome,
    /// Hits caused by the most recent step or tap. Reading does not drain them.
    pub events: &'a [Hit],
}

// SplitMix64 keeps object placement independent of cosmetic randomness in the UI.
struct Random(u64);

impl Random {
    fn range(&mut self, low: f64, high: f64) -> f64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        let unit = ((z ^ (z >> 31)) >> 11) as f64 / (1_u64 << 53) as f64;
        low + unit * (high - low)
    }
}

pub struct Game {
    spec: GameSpec,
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
}

impl Game {
    /// Starts immediately. Hosts should validate drafts before constructing a game.
    pub fn new(spec: GameSpec, seed: u32) -> Self {
        Self::with_effects(spec, seed, Effects::default(), false)
            .expect("built-in feedback is valid")
    }

    pub fn with_effects(
        mut spec: GameSpec,
        seed: u32,
        effects: Effects,
        reduced_motion: bool,
    ) -> Result<Self, String> {
        // Keep the low-level simulation bounded even for direct Rust callers.
        spec.speed = spec.speed.clamp(1, 3);
        spec.time = spec.time.clamp(10, 120);
        spec.target = spec.target.clamp(1, 50);
        spec.lives = spec.lives.clamp(1, 9);
        let mut game = Self {
            spec,
            rng: Random(seed.into()),
            effects: EffectPlayer::new(seed, effects, reduced_motion)?,
            player: Point { x: 200.0, y: 267.0 },
            objects: Vec::with_capacity(16),
            next_good: 0.1,
            next_bad: 1.3,
            time: 0.0,
            count: 0,
            hp: spec.lives,
            inv: 0.0,
            outcome: Outcome::Running,
            events: Vec::new(),
        };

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
        Snapshot {
            player: self.player,
            objects: &self.objects,
            time: self.time,
            count: self.count,
            hp: self.hp,
            inv: self.inv,
            outcome: self.outcome,
            events: &self.events,
        }
    }

    /// Advances one browser frame. Delta is in seconds, direction components
    /// are in -1..=1, and the optional drag target is in world coordinates.
    pub fn step(&mut self, dt: f64, dx: i32, dy: i32, touch: Option<(f64, f64)>) {
        self.events.clear();
        if self.outcome != Outcome::Running || !dt.is_finite() || dt <= 0.0 {
            return;
        }
        let deadline = f64::from(self.spec.time);
        let dt = dt.min(MAX_STEP).min(deadline - self.time);
        self.effects.advance(dt);
        self.time += dt;
        self.inv -= dt;
        if self.inv < EPS {
            self.inv = 0.0;
        }
        if self.spec.mode != Mode::Tap {
            self.move_player(dt, dx, dy, touch);
        }
        self.spawn_due();
        self.advance_objects(dt);

        // A hit at the deadline takes precedence over the clock.
        if self.time + EPS >= deadline {
            self.time = deadline;
            if self.outcome == Outcome::Running {
                self.finish(self.spec.mode == Mode::Avoid);
            }
        }
    }

    /// Resolve a single tap immediately. A collectible takes precedence when
    /// the edges of two hit circles overlap.
    pub fn tap(&mut self, x: f64, y: f64) {
        self.events.clear();
        if self.spec.mode != Mode::Tap
            || self.outcome != Outcome::Running
            || !x.is_finite()
            || !y.is_finite()
        {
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

    fn move_player(&mut self, dt: f64, dx: i32, dy: i32, touch: Option<(f64, f64)>) {
        let p = &mut self.player;
        if let Some((x, y)) = touch.filter(|(x, y)| x.is_finite() && y.is_finite()) {
            let follow = 1.0 - (-14.0 * dt).exp();
            p.x += (x - p.x) * follow;
            p.y += (y - p.y) * follow;
        }
        p.x = (p.x + 440.0 * dt * f64::from(dx.clamp(-1, 1))).clamp(45.0, 915.0);
        p.y = (p.y + 440.0 * dt * f64::from(dy.clamp(-1, 1))).clamp(57.0, 505.0);
    }

    fn object(&mut self, x: f64, y: f64, bad: bool) -> Object {
        Object {
            x,
            y,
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
            if !self.objects.iter().any(|obj| obj.within(x, y, spacing)) {
                self.objects.push(candidate);
                break;
            }
        }
    }

    fn advance_objects(&mut self, dt: f64) {
        let speed = [150., 205., 270.][(self.spec.speed - 1) as usize];
        for i in 0..self.objects.len() {
            let obj = &mut self.objects[i];
            if self.spec.mode == Mode::Tap {
                obj.y = obj.base + (obj.seed + self.time * f64::from(self.spec.speed)).sin() * 19.;
                obj.ttl -= dt;
            } else {
                obj.x -= speed * dt;
                obj.y = obj.base + (obj.seed + self.time * 2.).sin() * 16.;
                let radius = if obj.bad { 31. } else { 44. };
                if obj.within(self.player.x, self.player.y, radius) {
                    self.hit(i);
                    if self.outcome != Outcome::Running {
                        break;
                    }
                }
            }
        }
        self.objects.retain(|obj| obj.ttl > EPS && obj.x > -40.);
    }

    fn finish(&mut self, won: bool) {
        if self.outcome == Outcome::Running {
            self.outcome = if won { Outcome::Won } else { Outcome::Lost };
            self.effects.finish(won);
        }
    }

    fn hit(&mut self, i: usize) {
        let obj = &mut self.objects[i];
        if obj.bad {
            if self.inv > 0.0 {
                return;
            }
            self.hp -= 1;
            self.inv = INVINCIBILITY;
        } else {
            self.count += 1;
        }
        obj.ttl = 0.0;
        let hit = Hit {
            x: obj.x,
            y: obj.y,
            bad: obj.bad,
        };
        self.events.push(hit);
        self.effects.emit(hit);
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
