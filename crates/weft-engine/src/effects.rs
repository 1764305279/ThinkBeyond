//! Bounded, deterministic feedback. Only Game::hit emits, after collision checks.
use super::{EPS, Hit, Point, Random};
use serde::Serialize;
use weft_spec::effects::{Effects, Layer, MAX_PARTICLES};

const STILL: Point = Point { x: 0., y: 0. };

#[derive(Debug, PartialEq, Serialize)]
pub struct Particle {
    pub x: f64,
    pub y: f64,
    #[serde(skip)]
    velocity: Point,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Cloud {
    pub color: String,
    pub alpha: f64,
    pub particles: Vec<Particle>,
    #[serde(skip)]
    age: f64,
    #[serde(skip)]
    duration: f64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Feedback {
    pub bursts: Vec<Cloud>,
    pub offset: Point,
    #[serde(skip)]
    shakes: Vec<Tremor>,
}

impl Feedback {
    pub fn active(&self) -> bool {
        !self.bursts.is_empty() || !self.shakes.is_empty()
    }
}

#[derive(Debug, PartialEq)]
struct Tremor {
    age: f64,
    duration: f64,
    amplitude: f64,
}

pub(super) struct EffectPlayer {
    bindings: [Vec<Layer>; 2],
    rng: Random,
    reduced: bool,
    frame: Feedback,
}

fn seconds(ms: u16) -> f64 {
    f64::from(ms) / 1000.
}

impl EffectPlayer {
    pub fn new(seed: u32, config: Effects, reduced: bool) -> Result<Self, String> {
        Ok(Self {
            bindings: config.resolve()?,
            rng: Random(u64::from(seed) ^ 0x4558_5452_4100_0000),
            reduced,
            frame: Feedback {
                bursts: Vec::new(),
                offset: STILL,
                shakes: Vec::new(),
            },
        })
    }

    pub fn frame(&self) -> &Feedback {
        &self.frame
    }

    pub fn emit(&mut self, hit: Hit) {
        let used: usize = self.frame.bursts.iter().map(|b| b.particles.len()).sum();
        let mut available = MAX_PARTICLES - used;
        for layer in &self.bindings[usize::from(hit.bad)] {
            match layer {
                Layer::Burst {
                    delay_ms, params, ..
                } if available > 0 => {
                    // Reduced motion retains a stationary hit marker.
                    let count = if self.reduced {
                        1
                    } else {
                        usize::from(params.count).min(available)
                    };
                    available -= count;
                    let speed = f64::from(params.speed_px_per_sec);
                    let particles = (0..count)
                        .map(|_| Particle {
                            x: hit.x,
                            y: hit.y,
                            velocity: if self.reduced {
                                STILL
                            } else {
                                Point {
                                    x: self.rng.range(-speed, speed),
                                    y: self.rng.range(-speed, speed * 10. / 13.),
                                }
                            },
                        })
                        .collect();
                    self.frame.bursts.push(Cloud {
                        color: params.color.clone(),
                        particles,
                        age: -seconds(*delay_ms),
                        duration: seconds(params.duration_ms),
                        alpha: if *delay_ms == 0 { 1. } else { 0. },
                    });
                }
                Layer::Shake {
                    delay_ms, params, ..
                } if !self.reduced => {
                    self.frame.shakes.push(Tremor {
                        age: -seconds(*delay_ms),
                        duration: seconds(params.duration_ms),
                        amplitude: f64::from(params.amplitude_px),
                    });
                }
                _ => {}
            }
        }
        if hit.bad {
            self.shake();
        }
    }

    pub fn advance(&mut self, dt: f64) {
        if !self.frame.active() {
            return;
        }
        self.frame.bursts.retain_mut(|burst| {
            burst.age += dt;
            if burst.age + EPS >= burst.duration {
                return false;
            }
            if burst.age + EPS >= 0. {
                let elapsed = burst.age.clamp(0., dt);
                burst.alpha = 1. - burst.age.max(0.) / burst.duration;
                for p in &mut burst.particles {
                    p.x += p.velocity.x * elapsed;
                    p.y += p.velocity.y * elapsed;
                }
            }
            true
        });
        self.frame.shakes.retain_mut(|shake| {
            shake.age += dt;
            shake.age + EPS < shake.duration
        });
        self.shake();
    }

    fn shake(&mut self) {
        let amplitude = self
            .frame
            .shakes
            .iter()
            .filter(|s| s.age + EPS >= 0.)
            .map(|s| s.amplitude)
            .fold(0.0_f64, f64::max);
        self.frame.offset = if amplitude > 0. {
            Point {
                x: self.rng.range(-amplitude, amplitude),
                y: self.rng.range(-amplitude * 0.8, amplitude * 0.8),
            }
        } else {
            STILL
        };
    }
}
