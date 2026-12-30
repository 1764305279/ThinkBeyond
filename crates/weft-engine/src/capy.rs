//! Standalone slingshot campaign. Art and the frame clock live in the browser.
use crate::capy_physics::{Body, Kind, V, resolve, v};
use Kind::{Boom, Frog, Ground, Gull, Ice, Puff, Stone, Wood};
use serde::Serialize;

const STEP: f64 = 1. / 120.;
const GRAVITY: f64 = 920.;
const FLOOR: f64 = 590.;
const ORIGIN: V = V { x: 236., y: 423. };
const RADIUS: f64 = 33.;
const PULL: f64 = 120.;
pub const LEVELS: u8 = 6;

#[derive(Serialize)]
pub struct Aim {
    pull: V,
    velocity: V,
    dots: Vec<V>,
    ready: bool,
}

/// Pull is measured from the pouch towards the player's finger (down is positive).
pub fn aim(x: f64, y: f64) -> Aim {
    let length = x.hypot(y).min(PULL);
    let angle = y.atan2(-x).clamp(-0.25, 1.05);
    let pull = v(-angle.cos(), angle.sin()) * length;
    let velocity = -pull * (980. / PULL);
    let mut dots = Vec::new();
    for i in 1..=34 {
        // Sample the same semi-implicit Euler trajectory as the live simulation.
        let t = (i * 5) as f64 * STEP;
        let p = ORIGIN + velocity * t + v(0., GRAVITY * t * (t + STEP) * 0.5);
        if p.y > FLOOR - RADIUS || p.x > 1270. {
            break;
        }
        dots.push(p);
    }
    Aim {
        pull,
        velocity,
        dots,
        ready: x <= -8. && length >= 18.,
    }
}

#[derive(Serialize)]
struct Event {
    kind: &'static str,
    p: V,
    material: Kind,
}

#[derive(Serialize, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
enum Phase {
    Ready,
    Flying,
    Won,
    Lost,
}

#[derive(Serialize)]
pub struct Capy {
    level: u8,
    levels: u8,
    phase: Phase,
    origin: V,
    bodies: Vec<Body>,
    queue: Vec<Kind>,
    hero: Option<usize>,
    skill: bool,
    remaining: usize,
    total: usize,
    stars: u8,
    score: u32,
    shots: u8,
    events: Vec<Event>,
    #[serde(skip)]
    clock: f64,
    #[serde(skip)]
    elapsed: f64,
    #[serde(skip)]
    still: f64,
    #[serde(skip)]
    diving: bool,
}

impl Capy {
    pub fn new(level: u8) -> Option<Self> {
        let mut g = Self {
            level,
            levels: LEVELS,
            phase: Phase::Ready,
            origin: ORIGIN,
            bodies: vec![Body::new(Ground, v(640., FLOOR + 75.), 1600., 150.)],
            queue: vec![Kind::Capy, Puff, Frog],
            hero: None,
            skill: false,
            remaining: 0,
            total: 0,
            stars: 0,
            score: 0,
            shots: 0,
            events: vec![],
            clock: 0.,
            elapsed: 0.,
            still: 0.,
            diving: false,
        };
        match level {
            1 => {
                for x in [812, 1108] {
                    g.crate_at(x, 0, Wood);
                }
                g.crate_at(960, 0, Boom);
                g.gull(881, 0);
                g.gull(1039, 0);
                g.plank(960, 74, 388);
                for x in [897, 1023] {
                    g.crate_at(x, 102, Wood);
                }
                g.plank(960, 176, 236);
                g.gull(960, 204);
            }
            2 => {
                g.queue = vec![Frog, Kind::Capy, Puff];
                for (x, n) in [(752, 1), (940, 2), (1128, 3)] {
                    for i in 0..n {
                        g.crate_at(x, i * 74, if i % 2 == 0 { Ice } else { Wood });
                    }
                    g.plank(x, 74 * n, 136);
                    g.gull(x, 74 * n + 28);
                }
            }
            3 => {
                g.queue = vec![Puff, Frog, Kind::Capy];
                for x in [810, 1098] {
                    for offset in [-56, 56] {
                        g.crate_at(x + offset, 0, Wood);
                    }
                    g.plank(x, 74, 216);
                    g.gull(x, 102);
                }
                g.crate_at(954, 0, Wood);
                g.plank(954, 74, 74);
                for x in [898, 1010] {
                    g.crate_at(x, 102, Ice);
                    g.crate_at(x, 176, Wood);
                }
                g.plank(954, 250, 216);
                g.gull(954, 278);
            }
            4 => {
                g.queue = vec![Kind::Capy, Frog, Puff, Kind::Capy];
                g.block(Stone, 826, 0, 60, 150);
                g.gull(826, 150);
                g.gull(929, 0);
                g.crate_at(1062, 0, Boom);
                for x in [1000, 1124] {
                    g.block(Wood, x, 0, 44, 126);
                }
                g.plank(1062, 126, 212);
                g.crate_at(1062, 154, Ice);
                g.plank(1062, 228, 168);
                g.gull(1062, 256);
                g.gull(1190, 0);
            }
            5 => {
                g.queue = vec![Frog, Puff, Kind::Capy, Frog];
                g.block(Stone, 716, 0, 90, 188);
                g.gull(716, 188);
                g.gull(1194, 0);
                g.block(Stone, 954, 0, 220, 90);
                for x in [884, 1024] {
                    g.crate_at(x, 90, Wood);
                }
                g.gull(954, 90);
                g.plank(954, 164, 244);
                g.crate_at(954, 192, Boom);
                for x in [872, 1036] {
                    g.gull(x, 192);
                }
            }
            6 => {
                g.queue = vec![Kind::Capy, Puff, Frog, Kind::Capy];
                for x in [786, 1118] {
                    g.block(Stone, x, 0, 180, 60);
                    g.crate_at(x - 47, 60, Wood);
                    g.crate_at(x + 47, 60, Ice);
                    g.plank(x, 134, 196);
                    g.gull(x, 162);
                }
                g.block(Stone, 952, 0, 114, 212);
                g.crate_at(952, 212, Wood);
                g.crate_at(952, 286, Boom);
                g.gull(952, 360);
                g.gull(657, 0);
                g.gull(1231, 0);
            }
            _ => return None,
        }
        g.total = g.remaining;
        Some(g)
    }
    fn block(&mut self, kind: Kind, x: i32, base: i32, w: i32, h: i32) {
        self.bodies.push(Body::new(
            kind,
            v(x as f64, FLOOR - base as f64 - h as f64 / 2.),
            w as f64,
            h as f64,
        ));
    }
    fn crate_at(&mut self, x: i32, base: i32, kind: Kind) {
        self.block(kind, x, base, 74, 74);
    }
    fn plank(&mut self, x: i32, base: i32, w: i32) {
        self.block(Wood, x, base, w, 28);
    }
    fn gull(&mut self, x: i32, base: i32) {
        self.block(Gull, x, base, 54, 54);
        self.remaining += 1;
    }

    pub fn launch(&mut self, x: f64, y: f64) -> bool {
        let shot = aim(x, y);
        if self.phase != Phase::Ready || !shot.ready {
            return false;
        }
        self.events.clear();
        let mut ball = Body::new(self.queue.remove(0), ORIGIN, RADIUS * 2., RADIUS * 2.);
        ball.vel = shot.velocity;
        ball.spin = 2.5;
        self.hero = Some(self.bodies.len());
        self.bodies.push(ball);
        self.phase = Phase::Flying;
        self.shots += 1;
        self.elapsed = 0.;
        self.clock = 0.;
        self.still = 0.;
        self.skill = true;
        self.diving = false;
        true
    }

    fn emit(&mut self, i: usize, kind: &'static str) {
        self.events.push(Event {
            kind,
            p: self.bodies[i].p,
            material: self.bodies[i].kind,
        });
    }

    fn trigger(&mut self) {
        let Some(i) = self.hero else { return };
        if !self.skill || self.bodies[i].dead {
            return;
        }
        self.skill = false;
        self.emit(i, "skill");
        let hero = &mut self.bodies[i];
        match hero.kind {
            Kind::Capy => {
                hero.vel = v(hero.vel.x * 0.14, 1130.);
                hero.spin = 10.;
                self.diving = true;
            }
            Puff => {
                hero.dead = true;
                self.blast(i, 185.);
            }
            Frog => {
                hero.vel = v(1320., -32.);
                hero.spin = 15.;
            }
            _ => unreachable!(),
        }
    }

    fn blast(&mut self, i: usize, radius: f64) {
        self.emit(i, "blast");
        let center = self.bodies[i].p;
        for j in 1..self.bodies.len() {
            let b = &mut self.bodies[j];
            if j == i || b.dead || b.fixed() || self.hero == Some(j) {
                continue;
            }
            let d = b.p - center;
            let r = d.len();
            if r < radius {
                self.destroy(j);
            } else if r < radius * 1.34 {
                b.vel = b.vel + d * (310. / r) + v(0., -145.);
                b.spin += d.x.signum() * 3.;
            }
        }
    }
    fn destroy(&mut self, i: usize) {
        if self.bodies[i].dead {
            return;
        }
        self.bodies[i].dead = true;
        self.emit(i, "break");
        match self.bodies[i].kind {
            Boom => {
                self.score += 250;
                self.blast(i, 163.);
            }
            Gull => {
                self.score += 1000;
                self.remaining -= 1;
            }
            _ => self.score += 100,
        }
    }
    fn damage(&mut self, i: usize, speed: f64) {
        let threshold = match self.bodies[i].kind {
            Gull => 94.,
            Ice => 127.,
            Wood => {
                if self.bodies[i].h == 28. {
                    395.
                } else {
                    308.
                }
            }
            Boom => 109.,
            _ => return,
        };
        if speed > threshold {
            self.destroy(i)
        }
    }

    fn simulate(&mut self, hero: usize) {
        for b in &mut self.bodies {
            if !b.dead && !b.fixed() {
                b.advance(STEP, GRAVITY);
            }
        }
        for _ in 0..6 {
            for a in 0..self.bodies.len() {
                if self.bodies[a].dead {
                    continue;
                }
                for b in a + 1..self.bodies.len() {
                    if self.bodies[a].dead {
                        break;
                    }
                    if self.bodies[b].dead || (self.bodies[a].fixed() && self.bodies[b].fixed()) {
                        continue;
                    }
                    let (first, rest) = self.bodies.split_at_mut(b);
                    let old = rest[0].vel;
                    let hit = resolve(&mut first[a], &mut rest[0]);
                    if hit < 75. {
                        continue;
                    }
                    self.damage(a, hit);
                    self.damage(b, hit);
                    if b == hero {
                        if self.bodies[a].dead {
                            // A shattered support only absorbs part of the shot's momentum.
                            let carry = match self.bodies[a].kind {
                                Wood => 0.46,
                                Ice => 0.68,
                                _ => 0.81,
                            };
                            self.bodies[b].vel = old * carry + self.bodies[b].vel * 0.12;
                        }
                        if self.diving {
                            self.diving = false;
                            self.blast(b, 134.);
                        } else if hit > 220. {
                            self.emit(b, "thud");
                        }
                    }
                }
            }
        }
        for i in 1..self.bodies.len() {
            let b = &self.bodies[i];
            if !b.dead && (b.p.x < -70. || b.p.x > 1350. || b.p.y > 700.) {
                if i == hero {
                    self.bodies[i].dead = true;
                    self.skill = false;
                } else {
                    self.destroy(i);
                }
            }
        }
        let ball = &self.bodies[hero];
        if self.elapsed > 0.48 && ball.p.y > FLOOR - RADIUS - 2. && ball.vel.y.abs() < 25. {
            self.skill = false;
            self.bodies[hero].vel.x *= 0.95;
        }
        let moving = self
            .bodies
            .iter()
            .any(|b| !b.dead && (b.vel.len() > 48. || b.spin.abs() > 1.8));
        if moving {
            self.still = 0.;
        } else {
            self.still += STEP;
        }
        if self.remaining == 0 || self.still > 0.32 || self.elapsed >= 4.8 {
            self.bodies.pop();
            self.skill = false;
            self.hero = None;
            if self.remaining == 0 {
                self.phase = Phase::Won;
                self.stars = 1 + self.queue.len().min(2) as u8;
                self.score += self.queue.len() as u32 * 500;
            } else if self.queue.is_empty() {
                self.phase = Phase::Lost;
            } else {
                self.phase = Phase::Ready;
            }
        }
    }
    pub fn step(&mut self, dt: f64, use_skill: bool) {
        self.events.clear();
        if self.phase != Phase::Flying {
            return;
        }
        if use_skill {
            self.trigger();
        }
        self.clock += dt.clamp(0., 0.06);
        while self.clock + 1e-10 >= STEP && self.phase == Phase::Flying {
            self.clock -= STEP;
            self.elapsed += STEP;
            self.simulate(self.hero.unwrap());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shoot(g: &mut Capy, x: f64, y: f64, trigger: Option<usize>) {
        assert!(g.launch(x, y));
        for tick in 0..100 {
            g.step(0.05, Some(tick) == trigger);
            for b in &g.bodies {
                assert!(b.p.len().is_finite() && b.angle.is_finite());
            }
            if g.phase != Phase::Flying {
                return;
            }
        }
        panic!("shot did not settle");
    }

    #[test]
    fn six_three_star_replays_including_each_skill() {
        let routes: &[&[(f64, Option<usize>)]] = &[
            &[(75., None)],
            &[(20., Some(5))],
            &[(26., Some(12))],
            &[(45., None)],
            &[(55., None)],
            &[(40., None), (65., None)],
        ];
        assert_eq!(routes.len(), LEVELS as usize);
        for (i, shots) in routes.iter().enumerate() {
            let mut g = Capy::new(i as u8 + 1).unwrap();
            for &(y, tick) in *shots {
                shoot(&mut g, -120., y, tick);
            }
            assert_eq!(g.phase, Phase::Won, "level {}", i + 1);
            assert_eq!((g.remaining, g.stars), (0, 3));
            assert!(!g.launch(-120., 50.));
            let score = g.score;
            g.step(0.06, true);
            assert_eq!(g.score, score);
        }
        let mut g = Capy::new(1).unwrap();
        shoot(&mut g, -120., 30., Some(10));
        assert_eq!(g.phase, Phase::Won);
    }
    #[test]
    fn unsupported_inputs_and_idle_towers() {
        assert!(Capy::new(0).is_none() && Capy::new(LEVELS + 1).is_none());
        for level in 1..=LEVELS {
            let mut g = Capy::new(level).unwrap();
            assert!(!g.launch(40., 120.) && !g.launch(-12., 0.));
            let attempts = g.queue.len();
            for _ in 0..attempts {
                shoot(&mut g, -27., 10., None);
            }
            assert_eq!(g.phase, Phase::Lost);
            assert_eq!(g.score, 0, "unhit structures fell on level {level}");
            assert_eq!(g.remaining, g.total);
            assert_eq!(g.stars, 0);
        }
    }
    #[test]
    fn preview_matches_fixed_steps_and_last_shot_can_win() {
        let mut g = Capy::new(1).unwrap();
        for _ in 0..2 {
            shoot(&mut g, -30., 0., None);
        }
        let a = aim(-120., 20.);
        assert!((a.pull.len() - PULL).abs() < 1e-6);
        assert!(g.launch(-120., 20.));
        assert!(!g.launch(-120., 20.));
        for dot in a.dots.iter().take(10) {
            g.step(STEP * 5., false);
            assert!((g.bodies[g.hero.unwrap()].p - *dot).len() < 1e-6);
        }
        for _ in 0..100 {
            g.step(0.05, false);
        }
        assert_eq!((g.phase, g.stars), (Phase::Won, 1));
    }
    #[test]
    fn one_use_per_shot_and_frame_independent_simulation() {
        for level in 1..=LEVELS {
            let mut a = Capy::new(level).unwrap();
            let mut b = Capy::new(level).unwrap();
            for g in [&mut a, &mut b] {
                assert!(g.launch(-115., 52.));
            }
            for i in 0..40 {
                a.step(0.05, i == 8);
                for _ in 0..6 {
                    b.step(STEP, i >= 8);
                }
            }
            a.step(0., false);
            b.step(0., false);
            assert_eq!(
                serde_json::to_string(&a).unwrap(),
                serde_json::to_string(&b).unwrap()
            );
        }
    }
}
