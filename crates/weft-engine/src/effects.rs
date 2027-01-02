//! The event list is ordered by emission and then by the author's layer order.
use super::{EPS, Hit, Point, Random, motifs::Mark};
use serde::Serialize;
use weft_spec::effects::{Effects, Event, Layer, MAX_PARTICLES, Shape, Style};

const STILL: Point = Point { x: 0., y: 0. };
const SCREEN: Point = Point { x: 480., y: 270. };

#[derive(Debug, PartialEq, Serialize)]
pub struct Particle {
    pub x: f64,
    pub y: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub angle: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    #[serde(skip)]
    velocity: Point,
}

#[derive(Debug, PartialEq)]
struct Clock {
    age: f64,
    duration: f64,
}

impl Clock {
    fn new(delay: u16, duration: u16) -> Self {
        Self {
            age: -f64::from(delay) / 1000.,
            duration: f64::from(duration) / 1000.,
        }
    }
    fn tick(&mut self, dt: f64) -> bool {
        self.age += dt;
        self.age + EPS < self.duration
    }
    fn progress(&self) -> Option<f64> {
        (self.age + EPS >= 0.).then(|| self.age.max(0.) / self.duration)
    }
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Cloud {
    pub color: String,
    pub alpha: f64,
    pub particles: Vec<Particle>,
    pub shape: Shape,
    pub confetti: bool,
    #[serde(skip)]
    clock: Clock,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Light {
    pub center: Point,
    pub color: String,
    pub alpha: f64,
    pub radius: f64,
    pub width: u8,
    #[serde(skip)]
    clock: Clock,
    #[serde(skip)]
    reach: f64,
    #[serde(skip)]
    intensity: f64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Illustration {
    pub center: Point,
    pub radius: u16,
    pub color: String,
    pub accent: String,
    pub alpha: f64,
    pub marks: Vec<Mark>,
    #[serde(skip)]
    style: Style,
    #[serde(skip)]
    clock: Clock,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Sprite {
    pub center: Point,
    pub radius: u16,
    pub asset: String,
    pub frame: u16,
    pub alpha: f64,
    #[serde(skip)]
    frames: u16,
    #[serde(skip)]
    clock: Clock,
}

// Draw particles and lights in one pass without duplicating the v1 particle payload.
// Each Burst consumes the next cloud in feedback.bursts, including delayed clouds.
#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Draw {
    Burst,
    Ring(Light),
    Glow(Light),
    Motif(Illustration),
    Sprite(Sprite),
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Feedback {
    pub bursts: Vec<Cloud>,
    pub layers: Vec<Draw>,
    pub offset: Point,
    #[serde(skip)]
    shakes: Vec<Tremor>,
}

#[derive(Debug, PartialEq)]
struct Tremor {
    clock: Clock,
    amplitude: f64,
}

impl Feedback {
    pub fn active(&self) -> bool {
        !self.layers.is_empty() || !self.shakes.is_empty()
    }

    // Reserve a hit marker even when older decorations have exhausted the budget.
    fn space(&mut self, requested: u8, hit: bool) -> usize {
        let used: usize = self.bursts.iter().map(|b| b.particles.len()).sum();
        if used == MAX_PARTICLES
            && hit
            && let Some(b) = self.bursts.iter_mut().find(|b| b.particles.len() > 1)
        {
            b.particles.pop();
            return 1;
        }
        usize::from(requested).min(MAX_PARTICLES - used)
    }
}

pub(super) struct EffectPlayer {
    bindings: [Vec<Layer>; 4],
    rng: Random,
    reduced: bool,
    frame: Feedback,
}

/// A standalone, fixed-seed preview with no gameplay, inputs or score.
pub struct Preview(EffectPlayer);

impl Preview {
    pub fn new(config: Effects, event: Event, reduced: bool) -> Result<Self, String> {
        let mut player = EffectPlayer::new(42, config, reduced)?;
        player.trigger(event, SCREEN);
        Ok(Self(player))
    }

    pub fn advance(&mut self, dt: f64) -> &Feedback {
        if dt.is_finite() && dt > 0. {
            self.0.advance(dt.min(super::MAX_STEP));
        }
        self.0.frame()
    }
}

impl EffectPlayer {
    pub fn new(seed: u32, config: Effects, reduced: bool) -> Result<Self, String> {
        Ok(Self {
            bindings: config.resolve()?,
            rng: Random(u64::from(seed) ^ 0x4558_5452_4100_0000),
            reduced,
            frame: Feedback {
                bursts: vec![],
                layers: vec![],
                offset: STILL,
                shakes: vec![],
            },
        })
    }

    pub fn frame(&self) -> &Feedback {
        &self.frame
    }

    pub fn emit(&mut self, hit: Hit) {
        self.trigger(
            if hit.bad {
                Event::Damage
            } else {
                Event::Pickup
            },
            Point { x: hit.x, y: hit.y },
        );
    }

    pub fn finish(&mut self, won: bool) {
        self.trigger(if won { Event::Win } else { Event::Loss }, SCREEN);
    }

    fn trigger(&mut self, event: Event, point: Point) {
        let hit = matches!(event, Event::Pickup | Event::Damage);
        for layer in &self.bindings[event as usize] {
            let frame = &mut self.frame;
            let rng = &mut self.rng;
            let reduced = self.reduced;
            let marker = |color: &str, delay: u16, duration: u16| Cloud {
                color: color.into(),
                alpha: 0.,
                shape: Shape::Square,
                confetti: false,
                particles: vec![Particle {
                    x: point.x,
                    y: point.y,
                    angle: None,
                    color: None,
                    velocity: STILL,
                }],
                clock: Clock::new(delay, duration),
            };
            let cloud = match layer {
                Layer::Sprite {
                    delay_ms, params, ..
                } => {
                    if !reduced {
                        frame.layers.push(Draw::Sprite(Sprite {
                            center: point,
                            radius: params.radius_px,
                            asset: params.asset.clone(),
                            frame: 0,
                            frames: params.frames,
                            alpha: 0.,
                            clock: Clock::new(*delay_ms, params.duration_ms),
                        }));
                        continue;
                    }
                    if frame.space(1, hit) == 0 {
                        continue;
                    }
                    marker("#fff6a6", *delay_ms, params.duration_ms)
                }
                Layer::Motif {
                    delay_ms, params, ..
                } => {
                    if !reduced {
                        frame.layers.push(Draw::Motif(Illustration {
                            center: point,
                            radius: params.radius_px,
                            color: params.color.clone(),
                            accent: params.accent.clone(),
                            alpha: 0.,
                            marks: vec![],
                            style: params.style,
                            clock: Clock::new(*delay_ms, params.duration_ms),
                        }));
                        continue;
                    }
                    if frame.space(1, hit) == 0 {
                        continue;
                    }
                    marker(&params.color, *delay_ms, params.duration_ms)
                }
                Layer::Shake {
                    delay_ms, params, ..
                } => {
                    if !reduced {
                        frame.shakes.push(Tremor {
                            clock: Clock::new(*delay_ms, params.duration_ms),
                            amplitude: f64::from(params.amplitude_px),
                        });
                    }
                    continue;
                }
                Layer::Ring {
                    delay_ms, params, ..
                } => {
                    if !reduced {
                        frame.layers.push(Draw::Ring(Light {
                            center: point,
                            color: params.color.clone(),
                            alpha: 0.,
                            radius: 0.,
                            width: params.line_width_px,
                            clock: Clock::new(*delay_ms, params.duration_ms),
                            reach: f64::from(params.radius_px),
                            intensity: 1.,
                        }));
                        continue;
                    }
                    if frame.space(1, hit) == 0 {
                        continue;
                    }
                    marker(&params.color, *delay_ms, params.duration_ms)
                }
                Layer::Glow {
                    delay_ms, params, ..
                } => {
                    if !reduced {
                        frame.layers.push(Draw::Glow(Light {
                            center: point,
                            color: params.color.clone(),
                            alpha: 0.,
                            radius: f64::from(params.radius_px),
                            width: 0,
                            clock: Clock::new(*delay_ms, params.duration_ms),
                            reach: 0.,
                            intensity: f64::from(params.intensity) / 100.,
                        }));
                        continue;
                    }
                    if frame.space(1, hit) == 0 {
                        continue;
                    }
                    marker(&params.color, *delay_ms, params.duration_ms)
                }
                Layer::Burst {
                    delay_ms, params, ..
                } => {
                    let count = frame.space(if reduced { 1 } else { params.count }, hit);
                    if count == 0 {
                        continue;
                    }
                    let speed = f64::from(params.speed_px_per_sec);
                    let particles = (0..count)
                        .map(|_| Particle {
                            x: point.x,
                            y: point.y,
                            angle: None,
                            color: None,
                            velocity: if reduced {
                                STILL
                            } else {
                                Point {
                                    x: rng.range(-speed, speed),
                                    y: rng.range(-speed, speed * 10. / 13.),
                                }
                            },
                        })
                        .collect();
                    Cloud {
                        color: params.color.clone(),
                        alpha: 0.,
                        particles,
                        shape: params.shape,
                        confetti: false,
                        clock: Clock::new(*delay_ms, params.duration_ms),
                    }
                }
                Layer::Confetti {
                    delay_ms, params, ..
                } => {
                    if reduced {
                        continue;
                    }
                    let count = frame.space(params.count, false);
                    if count == 0 {
                        continue;
                    }
                    let speed = f64::from(params.speed_px_per_sec);
                    let particles = (0..count)
                        .map(|i| Particle {
                            x: rng.range(8., 952.),
                            y: rng.range(-75., 92.),
                            angle: Some(rng.range(0., std::f64::consts::TAU)),
                            color: Some(params.colors[i % params.colors.len()].clone()),
                            velocity: Point {
                                x: rng.range(-34., 34.),
                                y: rng.range(speed * 0.72, speed),
                            },
                        })
                        .collect();
                    Cloud {
                        color: params.colors[0].clone(),
                        alpha: 0.,
                        particles,
                        shape: Shape::Square,
                        confetti: true,
                        clock: Clock::new(*delay_ms, params.duration_ms),
                    }
                }
            };
            frame.layers.push(Draw::Burst);
            frame.bursts.push(cloud);
        }
        self.advance(0.);
    }

    pub fn advance(&mut self, dt: f64) {
        if !self.frame.active() {
            return;
        }
        let mut clouds = self.frame.bursts.iter_mut();
        self.frame.layers.retain_mut(|draw| {
            match draw {
                Draw::Sprite(layer) => {
                    if !layer.clock.tick(dt) {
                        return false;
                    }
                    if let Some(t) = layer.clock.progress() {
                        layer.frame =
                            (((t + EPS) * f64::from(layer.frames)) as u16).min(layer.frames - 1);
                        layer.alpha = ((1. - t) * 5.).min(1.);
                    }
                }
                Draw::Motif(layer) => {
                    if !layer.clock.tick(dt) {
                        return false;
                    }
                    if let Some(t) = layer.clock.progress() {
                        layer.alpha = (t * 12.).min(1.) * ((1. - t) * 2.2).min(1.);
                        super::motifs::draw(&mut layer.marks, layer.style, t);
                    }
                }
                Draw::Burst => {
                    let b = clouds.next().expect("one cloud per particle command");
                    if !b.clock.tick(dt) {
                        return false;
                    }
                    if let Some(t) = b.clock.progress() {
                        b.alpha = if b.confetti {
                            (4. * (1. - t)).min(1.)
                        } else {
                            1. - t
                        };
                        let elapsed = b.clock.age.clamp(0., dt);
                        for p in &mut b.particles {
                            p.x += p.velocity.x * elapsed;
                            p.y += p.velocity.y * elapsed;
                            if let Some(angle) = &mut p.angle {
                                *angle += elapsed * 6.;
                            }
                        }
                    }
                }
                Draw::Ring(light) => {
                    if !light.clock.tick(dt) {
                        return false;
                    }
                    if let Some(t) = light.clock.progress() {
                        light.radius = light.reach * (1. - 0.9 * (1. - t).powi(2));
                        light.alpha = 1. - t;
                    }
                }
                Draw::Glow(light) => {
                    if !light.clock.tick(dt) {
                        return false;
                    }
                    if let Some(t) = light.clock.progress() {
                        light.alpha = light.intensity * (t * 5.).min(1.) * (1. - t);
                    }
                }
            }
            true
        });
        self.frame
            .bursts
            .retain(|b| b.clock.age + EPS < b.clock.duration);
        self.frame.shakes.retain_mut(|s| s.clock.tick(dt));
        let amplitude = self
            .frame
            .shakes
            .iter()
            .filter(|s| s.clock.progress().is_some())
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
