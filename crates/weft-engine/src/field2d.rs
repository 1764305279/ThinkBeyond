//! Seeded, independent field of stationary, bobbing targets. This is the
//! legacy floating-point motion profile, including its RNG draw order.
use crate::{EPS, Hit, Object, Random};
use serde_json::{Value, json};
use weft_spec::package::{Error, Result};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Priority {
    GoodFirst,
    BadFirst,
    SpawnOrder,
}

#[derive(Clone, Debug)]
pub struct Spawn {
    pub initial: Vec<Hit>,
    /// Seconds, indexed by good (0) and bad (1).
    pub first: [f64; 2],
    pub interval: [f64; 2],
    pub lifetime: f64,
    pub attempts: u8,
    pub spacing: f64,
    pub minimum: f64,
    /// Minimum separation between unlike targets even on the last attempt.
    pub danger_clearance: f64,
    pub protection_seconds: f64,
    pub hit_radius: [f64; 2],
    pub priority: Priority,
}

impl Default for Spawn {
    fn default() -> Self {
        Self {
            initial: vec![
                Hit {
                    x: 290.,
                    y: 280.,
                    bad: false,
                },
                Hit {
                    x: 720.,
                    y: 177.,
                    bad: false,
                },
                Hit {
                    x: 456.,
                    y: 368.,
                    bad: true,
                },
            ],
            first: [0.1, 1.3],
            interval: [0.62, 1.9],
            lifetime: 3.7,
            attempts: 14,
            spacing: 118.,
            minimum: 76.,
            danger_clearance: 76.,
            protection_seconds: 1.1,
            hit_radius: [45., 45.],
            priority: Priority::GoodFirst,
        }
    }
}

pub struct Field2d {
    space: [u32; 2],
    theme: String,
    sprite: String,
    speed: i32,
    spawn: Spawn,
    rng: Random,
    pub(super) targets: Vec<Object>,
    next: [f64; 2],
    elapsed: f64,
    protection: f64,
}

impl Object {
    /// Remaining lifetime in seconds. Keep legacy snapshot serialization unchanged.
    pub fn lifetime(&self) -> f64 {
        self.ttl
    }
}

impl Field2d {
    pub fn new(
        seed: u32,
        space: [u32; 2],
        theme: String,
        sprite: String,
        speed: i32,
        spawn: Spawn,
    ) -> Result<Self> {
        let positive = |x: f64| x.is_finite() && x > 0.;
        let nonnegative = |x: f64| x.is_finite() && x >= 0.;
        if space.contains(&0)
            || speed <= 0
            || spawn.attempts == 0
            || !positive(spawn.lifetime)
            || !spawn.interval.into_iter().all(positive)
            || !spawn
                .hit_radius
                .into_iter()
                .all(|r| positive(r) && (r * r).is_finite())
            || !spawn.first.into_iter().all(nonnegative)
            || ![
                spawn.minimum,
                spawn.spacing,
                spawn.danger_clearance,
                spawn.protection_seconds,
            ]
            .into_iter()
            .all(nonnegative)
            || spawn.minimum > spawn.spacing
            || spawn.initial.len() > 2047
            || spawn.initial.iter().any(|h| !inside(space, h.x, h.y))
        {
            return Err(Error::new("INVALID_SCENE"));
        }
        let mut field = Self {
            space,
            theme,
            sprite,
            speed,
            next: spawn.first,
            spawn,
            rng: Random(seed.into()),
            targets: Vec::with_capacity(16),
            elapsed: 0.,
            protection: 0.,
        };
        for hit in std::mem::take(&mut field.spawn.initial) {
            let object = field.object(hit.x, hit.y, hit.bad);
            field.targets.push(object);
        }
        Ok(field)
    }

    pub fn targets(&self) -> &[Object] {
        &self.targets
    }

    pub fn protection(&self) -> f64 {
        self.protection
    }

    pub(crate) fn elapsed(&self) -> f64 {
        self.elapsed
    }

    fn object(&mut self, x: f64, y: f64, bad: bool) -> Object {
        Object {
            x,
            y,
            bad,
            base: y,
            seed: self.rng.range(0., 6.),
            ttl: self.spawn.lifetime,
        }
    }

    fn spawn_one(&mut self, bad: bool) {
        let sx = f64::from(self.space[0]) / 960.;
        let sy = f64::from(self.space[1]) / 540.;
        for attempt in 1..=self.spawn.attempts {
            let x = self.rng.range(64., 896.) * sx;
            let y = self.rng.range(100., 470.) * sy;
            // Even rejected candidates consumed a phase in the original field.
            let candidate = self.object(x, y, bad);
            let spacing = if attempt == self.spawn.attempts {
                self.spawn.minimum
            } else {
                self.spawn.spacing
            };
            if !self.targets.iter().any(|obj| {
                let radius = if obj.bad == bad {
                    spacing
                } else {
                    spacing.max(self.spawn.danger_clearance)
                };
                obj.within(x, y, radius)
            }) {
                self.targets.push(candidate);
                break;
            }
        }
    }

    pub fn advance(&mut self, dt: f64) {
        if !dt.is_finite() || dt <= 0. {
            return;
        }
        let dt = dt.min(crate::MAX_STEP);
        self.elapsed += dt;
        self.protection -= dt;
        if self.protection < EPS {
            self.protection = 0.;
        }
        for i in 0..2 {
            if self.elapsed + EPS >= self.next[i] && self.targets.len() < 2047 {
                self.spawn_one(i == 1);
                self.next[i] = self.elapsed + self.spawn.interval[i];
            }
        }
        let height = f64::from(self.space[1]);
        for obj in &mut self.targets {
            let wave = (obj.seed + self.elapsed * f64::from(self.speed)).sin();
            obj.y = (obj.base + wave * 19. * (height / 540.)).clamp(0., height);
            obj.ttl -= dt;
        }
        self.targets.retain(|obj| obj.ttl > EPS);
    }

    /// A protected hazard remains on the field. Ties use insertion order.
    pub fn pointer_down(&mut self, x: f64, y: f64) -> Option<Hit> {
        if !inside(self.space, x, y) {
            return None;
        }
        let (i, _) = self
            .targets
            .iter()
            .enumerate()
            .filter(|(_, o)| {
                (!o.bad || self.protection == 0.)
                    && o.within(x, y, self.spawn.hit_radius[usize::from(o.bad)])
            })
            .min_by_key(|(_, o)| match self.spawn.priority {
                Priority::GoodFirst => o.bad,
                Priority::BadFirst => !o.bad,
                Priority::SpawnOrder => false,
            })?;
        let obj = self.targets.remove(i);
        if obj.bad {
            self.protection = self.spawn.protection_seconds;
        }
        Some(Hit {
            x: obj.x,
            y: obj.y,
            bad: obj.bad,
        })
    }

    /// Draw in field coordinates. The session resolves permitted asset IDs.
    pub fn frame(&self) -> Vec<Value> {
        let color = match self.theme.as_str() {
            "wood" => "#102e28",
            "sea" => "#103656",
            "neon" => "#201736",
            _ => "#336899",
        };
        let mut frame = vec![json!(["clear", color])];
        for obj in &self.targets {
            let asset = if obj.bad { "bad" } else { &self.sprite };
            let diameter = 2. * self.spawn.hit_radius[usize::from(obj.bad)];
            frame.push(json!(["sprite", asset, obj.x, obj.y, diameter, diameter]));
        }
        frame
    }

    // Include future-affecting values skipped by Object's legacy serializer.
    pub(crate) fn replay_state(&self) -> Value {
        json!([
            self.rng.0,
            self.elapsed.to_bits(),
            self.next.map(f64::to_bits),
            self.protection.to_bits(),
            self.targets
                .iter()
                .map(|o| (
                    o.x.to_bits(),
                    o.y.to_bits(),
                    o.base.to_bits(),
                    o.seed.to_bits(),
                    o.ttl.to_bits(),
                    o.bad
                ))
                .collect::<Vec<_>>()
        ])
    }
}

fn inside(space: [u32; 2], x: f64, y: f64) -> bool {
    (0.0..=f64::from(space[0])).contains(&x) && (0.0..=f64::from(space[1])).contains(&y)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn field(spawn: Spawn) -> Field2d {
        Field2d::new(37, [960, 540], "wood".into(), "light".into(), 2, spawn).unwrap()
    }

    #[test]
    fn deterministic_generation_expiry_and_replay() {
        let (mut a, mut b) = (field(Spawn::default()), field(Spawn::default()));
        let initial = a.targets()[0].seed;
        for tick in 1..=1200 {
            for f in [&mut a, &mut b] {
                f.advance(1. / 60.);
                if tick % 100 == 0 {
                    let o = f.targets()[0];
                    assert!(f.pointer_down(o.x, o.y).is_some());
                }
            }
            assert_eq!(a.targets(), b.targets());
            assert_eq!(a.replay_state(), b.replay_state());
            assert!(a.targets().iter().all(|o| o.lifetime() > 0.));
        }
        assert!(a.targets().iter().all(|o| o.seed != initial));
    }

    #[test]
    fn hazard_clearance_survives_relaxed_spacing() {
        let mut f = field(Spawn {
            initial: vec![Hit {
                x: 110.,
                y: 100.,
                bad: false,
            }],
            first: [100., 0.],
            attempts: 1,
            minimum: 0.,
            danger_clearance: 1200.,
            ..Spawn::default()
        });
        f.advance(0.01);
        assert_eq!(f.targets().len(), 1);
        f.spawn.danger_clearance = 0.;
        f.next[1] = 0.;
        f.advance(0.01);
        assert_eq!(f.targets().len(), 2);
    }

    #[test]
    fn picks_one_in_priority_order_and_protects_hazards() {
        for priority in [
            Priority::SpawnOrder,
            Priority::GoodFirst,
            Priority::BadFirst,
        ] {
            let mut f = field(Spawn {
                initial: [true, false, true]
                    .map(|bad| Hit {
                        x: 100.,
                        y: 100.,
                        bad,
                    })
                    .to_vec(),
                priority,
                hit_radius: [10., 10.],
                ..Spawn::default()
            });
            assert!(f.pointer_down(110., 100.).is_none());
            assert!(f.pointer_down(f64::NAN, 100.).is_none());
            assert_eq!(
                f.pointer_down(101., 100.).unwrap().bad,
                priority != Priority::GoodFirst
            );
            assert_eq!(f.targets().len(), 2);
            assert!(f.pointer_down(100., 100.).is_some());
            assert!(f.pointer_down(100., 100.).is_none());
            assert_eq!(f.targets().len(), 1);
            for _ in 0..66 {
                f.advance(1. / 60.);
            }
            let o = f.targets()[0];
            assert!(f.pointer_down(o.x, o.y).unwrap().bad);
        }
    }
}
