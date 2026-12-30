//! 菜鸡起飞！ Logical playfield: 480 × 800, 60 fixed simulation ticks per second.
use serde::{Deserialize, Serialize};
#[cfg(test)]
#[path = "chick_tests.rs"]
mod tests;
use std::f64::consts::TAU;

const W: f64 = 480.;
const APPROACH: u32 = 1800;
const HIT: f64 = 10.;

#[derive(Clone, Copy, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Pilot {
    pub dx: f64,
    pub dy: f64,
    pub goal: Option<[f64; 2]>,
    pub boom: bool,
}

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
enum Phase {
    Wave,
    Warning,
    Boss,
    Clear,
    Won,
    Lost,
}

#[derive(Serialize)]
struct Plane {
    x: f64,
    y: f64,
    hull: u8,
    hp: u8,
    power: u8,
    charge: u16,
    safe: u32,
    shield: bool,
    tilt: f64,
    blast: u32,
}

#[derive(Serialize, Clone, Copy)]
struct Target {
    kind: u8,
    x: f64,
    y: f64,
    hp: i32,
    max: i32,
    age: u32,
    flash: u8,
    #[serde(skip)]
    base: f64,
    #[serde(skip)]
    pattern: u8,
}

impl Target {
    fn radius(&self) -> f64 {
        match self.kind {
            0 => 21.,
            1 => 24.,
            2 => 23.,
            3 => 20.,
            _ => 66.,
        }
    }
}

#[derive(Serialize)]
struct Shot {
    x: f64,
    y: f64,
    vx: f64,
    vy: f64,
    kind: u8,
    #[serde(skip)]
    damage: i32,
}

#[derive(Serialize)]
struct Prize {
    x: f64,
    y: f64,
    kind: u8,
    age: u32,
}

#[derive(Serialize)]
struct Effect {
    x: f64,
    y: f64,
    kind: &'static str,
    value: u32,
}

fn near(x: f64, y: f64, r: f64) -> bool {
    x * x + y * y <= r * r
}

#[derive(Serialize)]
pub struct Chick {
    phase: Phase,
    stage: u8,
    tick: u32,
    elapsed: u32,
    score: u32,
    kills: u32,
    chain: u32,
    best: u32,
    streak: u32,
    revived: bool,
    plane: Plane,
    enemies: Vec<Target>,
    shots: Vec<Shot>,
    bullets: Vec<Shot>,
    prizes: Vec<Prize>,
    effects: Vec<Effect>,
    #[serde(skip)]
    rng: u32,
    #[serde(skip)]
    time: f64,
    #[serde(skip)]
    cool: u32,
    #[serde(skip)]
    resume: Option<Phase>,
    #[serde(skip)]
    queued: bool,
}

impl Chick {
    pub fn new(hull: u8, seed: u32) -> Option<Self> {
        if hull > 2 {
            return None;
        }
        Some(Self {
            phase: Phase::Wave,
            stage: 1,
            tick: 0,
            elapsed: 0,
            score: 0,
            kills: 0,
            chain: 0,
            best: 0,
            streak: 0,
            revived: false,
            plane: Plane {
                x: 240.,
                y: 664.,
                hull,
                hp: 5,
                power: 1,
                charge: 55,
                safe: 0,
                shield: false,
                tilt: 0.,
                blast: 0,
            },
            enemies: vec![],
            shots: vec![],
            bullets: vec![],
            prizes: vec![],
            effects: vec![],
            rng: seed,
            time: 0.,
            cool: 0,
            resume: None,
            queued: false,
        })
    }

    pub fn step(&mut self, dt: f64, input: Pilot) {
        if matches!(self.phase, Phase::Lost | Phase::Won) {
            return;
        }
        self.effects.clear();
        if !dt.is_finite() || dt <= 0. {
            return;
        }
        self.queued |= input.boom;
        self.time += dt.min(0.06) * 60.;
        while self.time + 1e-8 >= 1. && !matches!(self.phase, Phase::Lost | Phase::Won) {
            self.time -= 1.;
            self.advance(input);
        }
    }

    pub fn revive(&mut self) -> bool {
        if self.revived || self.phase != Phase::Lost {
            return false;
        }
        self.phase = self.resume.take().unwrap();
        self.revived = true;
        self.plane.hp = 3;
        self.plane.safe = 150;
        self.plane.charge = 100;
        self.plane.x = 240.;
        self.plane.y = 664.;
        self.time = 0.;
        self.queued = false;
        self.bullets.clear();
        self.effects.clear();
        true
    }

    fn effect(&mut self, x: f64, y: f64, kind: &'static str, value: u32) {
        self.effects.push(Effect { x, y, kind, value })
    }

    fn change(&mut self, phase: Phase) {
        self.phase = phase;
        self.elapsed = 0;
    }

    fn advance(&mut self, input: Pilot) {
        self.tick += 1;
        self.elapsed += 1;
        self.streak = self.streak.saturating_sub(1);
        if self.streak == 0 {
            self.chain = 0
        }
        self.pilot(input);
        match self.phase {
            Phase::Clear => {
                if self.elapsed >= 150 {
                    if self.stage == 3 {
                        self.change(Phase::Won)
                    } else {
                        self.stage += 1;
                        self.change(Phase::Wave)
                    }
                }
                return;
            }
            Phase::Wave => {
                if self.elapsed >= APPROACH {
                    self.enemies.clear();
                    self.bullets.clear();
                    self.change(Phase::Warning);
                } else if self.elapsed % 216 == 1 {
                    self.formation()
                }
            }
            Phase::Warning if self.elapsed >= 105 => {
                self.change(Phase::Boss);
                let hp = [395, 620, 840][self.stage as usize - 1];
                self.enemies.push(Target {
                    kind: self.stage + 3,
                    x: 240.,
                    y: -85.,
                    hp,
                    max: hp,
                    age: 0,
                    flash: 0,
                    base: 0.,
                    pattern: 0,
                });
            }
            _ => {}
        }
        self.fly();
        self.fire();
        self.resolve();
        self.collect();
        if self.phase != Phase::Clear && self.plane.hp == 0 {
            self.resume = Some(self.phase);
            self.phase = Phase::Lost;
        }
    }

    fn pilot(&mut self, input: Pilot) {
        let p = &mut self.plane;
        p.safe = p.safe.saturating_sub(1);
        p.blast = p.blast.saturating_sub(1);
        let (dx, dy) = if let Some([x, y]) = input.goal {
            let (u, v) = (x - p.x, y - p.y);
            let k = 18. / u.hypot(v).max(18.);
            (u * k, v * k)
        } else {
            let (u, v) = (input.dx.clamp(-1., 1.), input.dy.clamp(-1., 1.));
            let k = 6.5 / u.hypot(v).max(1.);
            (u * k, v * k)
        };
        let x = (p.x + dx).clamp(27., W - 27.);
        p.tilt += ((x - p.x).clamp(-7., 7.) / 7. - p.tilt) * 0.22;
        p.x = x;
        p.y = (p.y + dy).clamp(95., 748.);
        if std::mem::take(&mut self.queued)
            && p.charge == 100
            && matches!(self.phase, Phase::Boss | Phase::Wave)
        {
            p.charge = 0;
            p.blast = 82;
            p.safe = p.safe.max(100);
            self.bullets.clear();
            self.effects.push(Effect {
                x: p.x,
                y: p.y,
                kind: "boom",
                value: 0,
            });
        }
    }

    // Alternate V formations, staggered convoys and hovering gunners.
    fn formation(&mut self) {
        let wave = self.elapsed / 216;
        let stage = self.stage as u32;
        self.rng = self.rng.wrapping_mul(1664525).wrapping_add(1013904223);
        let flip = self.rng >> 31 == 1;
        for i in 0..(if wave.is_multiple_of(3) { 5 } else { 6 }) {
            let (x, y, kind, pattern) = match wave % 3 {
                0 => (
                    80. + 80. * i as f64,
                    -30. - (i as f64 - 2.).abs() * 48.,
                    if wave > 0 && i == 2 { 1 } else { 0 },
                    0,
                ),
                1 => (
                    80. + 62. * i as f64,
                    -38. - 60. * i as f64,
                    if i % 3 == 0 { 2 } else { 0 },
                    1,
                ),
                _ => (
                    65. + (i % 3) as f64 * 175.,
                    -38. - (i / 3) as f64 * 126.,
                    if i < 3 { 1 } else { 3 },
                    2,
                ),
            };
            let x = if flip { W - x } else { x };
            let hp = [3, 8, 5, 4][kind as usize] + (stage as i32 - 1) * 2;
            self.enemies.push(Target {
                kind,
                x,
                y,
                hp,
                max: hp,
                age: 0,
                flash: 0,
                base: x,
                pattern,
            });
        }
    }

    fn fly(&mut self) {
        let s = self.stage as u32;
        for e in &mut self.enemies {
            e.age += 1;
            e.flash = e.flash.saturating_sub(1);
            let a = e.age as f64;
            let mut volley =
                |x: f64, y: f64, n: u32, spread: f64, center: f64, speed: f64, kind: u8| {
                    for j in 0..n {
                        let dir = center + spread * (j as f64 - (n - 1) as f64 / 2.);
                        self.bullets.push(Shot {
                            x,
                            y,
                            vx: dir.sin() * speed,
                            vy: dir.cos() * speed,
                            kind,
                            damage: 1,
                        });
                    }
                };
            let aim = |x: f64, y: f64| (self.plane.x - x).atan2(self.plane.y - y);
            if e.kind < 4 {
                let speed = 2.45 + s as f64 * 0.34;
                e.x = e.base
                    + match e.pattern {
                        1 => (a / 31.).sin() * 51.,
                        2 => (a / 39.).sin() * 26.,
                        _ => (a / 46.).sin() * 38.,
                    };
                e.y += match e.kind {
                    1 if e.y > 148. && e.age < 190 => 0.26,
                    3 => speed * 1.46,
                    _ => speed,
                };
                let period = if e.kind == 1 { 73 } else { 132 };
                if e.y > 26. && e.y < 510. && e.age % period == 52 && (e.kind != 0 || e.age == 52) {
                    let count = if e.kind == 1 {
                        3
                    } else if e.kind == 2 {
                        2
                    } else {
                        1
                    };
                    volley(
                        e.x,
                        e.y + 13.,
                        count,
                        0.37,
                        aim(e.x, e.y),
                        2.85 + s as f64 * 0.36,
                        e.kind % 2,
                    );
                }
                continue;
            }
            if e.age <= 60 {
                e.y = -85. + a * 4.;
                continue;
            }
            let rage = e.hp * 2 <= e.max;
            e.x = 240. + ((a - 60.) / if rage { 51. } else { 68. }).sin() * 132.;
            e.y = 155. + ((a - 60.) / 44.).sin() * 32.;
            let t = e.age - 60;
            let rate = if rage { 36 } else { 52 };
            match s {
                1 if t % rate == 1 => volley(
                    e.x,
                    e.y + 37.,
                    7,
                    0.30,
                    aim(e.x, e.y) + 0.28 * (a / 35.).sin(),
                    3.7,
                    0,
                ),
                2 if t % (rate + 12) == 1 => {
                    for d in [-1., 1.] {
                        let x = e.x + d * 58.;
                        volley(x, e.y + 16., 4, 0.23, aim(x, e.y), 4.2, 0);
                    }
                }
                3 if t % 8 == 1 => volley(e.x, e.y, 5, TAU / 5., a / 26., 3.25, 1),
                _ => {}
            }
            if (s == 2 || (rage && s == 1)) && t % 120 == 12 {
                volley(e.x, e.y, 16, TAU / 16., a / 21., 2.65, 1);
            }
            if s == 3 && t % rate == 20 {
                volley(
                    e.x,
                    e.y + 32.,
                    if rage { 7 } else { 5 },
                    0.19,
                    aim(e.x, e.y),
                    4.7,
                    0,
                );
            }
        }
        self.enemies.retain(|e| e.y < 855.);
    }

    fn fire(&mut self) {
        let p = &self.plane;
        self.cool = self.cool.saturating_sub(1);
        if self.cool == 0 {
            let mut fire = |x: f64, vx: f64, kind: u8, damage: i32| {
                self.shots.push(Shot {
                    x: p.x + x,
                    y: p.y - 22.,
                    vx,
                    vy: -13.,
                    kind,
                    damage,
                })
            };
            match p.hull {
                0 => {
                    // twin egg cannons
                    self.cool = 8;
                    for d in [-1., 1.] {
                        fire(12. * d, 0., 0, 2);
                        if p.power >= 2 {
                            fire(20. * d, d * 1.6, 0, 1)
                        }
                    }
                    if p.power >= 3 {
                        fire(0., 0., 1, 2)
                    }
                }
                1 => {
                    // heavy central shot, side escorts
                    self.cool = 6;
                    fire(0., 0., 1, 4);
                    if p.power >= 2 {
                        for d in [-1., 1.] {
                            fire(24. * d, d * 0.38, 1, p.power as i32 - 1)
                        }
                    }
                }
                _ => {
                    // guided chili rockets
                    self.cool = 10;
                    fire(0., 0., 2, 2);
                    for d in [-1., 1.] {
                        fire(19. * d, d * 2.5, 2, 1);
                        if p.power >= 2 {
                            fire(26. * d, d * 4., 2, p.power as i32 - 1)
                        }
                    }
                }
            }
        }
        for b in &mut self.shots {
            if b.kind == 2
                && let Some(target) = self
                    .enemies
                    .iter()
                    .filter(|e| e.y < b.y && e.y > 0.)
                    .min_by_key(|e| ((e.x - b.x).abs() * 0.72 + b.y - e.y) as i32)
            {
                let vx = (target.x - b.x) * 13. / (b.y - target.y).max(12.);
                b.vx += (vx.clamp(-7., 7.) - b.vx) * 0.19;
            }
            b.x += b.vx;
            b.y += b.vy;
        }
        self.shots
            .retain(|b| b.y >= -20. && b.x >= -12. && b.x < W + 12.);
        for b in &mut self.bullets {
            b.x += b.vx;
            b.y += b.vy
        }
        self.bullets
            .retain(|b| p.blast == 0 && b.x >= -10. && b.x < W + 10. && b.y >= -10. && b.y < 814.);
    }

    fn resolve(&mut self) {
        let p = &mut self.plane;
        for e in &mut self.enemies {
            if e.y < 0. {
                continue;
            }
            if p.blast > 0 && p.blast.is_multiple_of(4) {
                e.hp -= 3;
                e.flash = 2
            }
            if e.kind >= 4 && e.age <= 60 {
                continue;
            }
            for b in &mut self.shots {
                if e.hp > 0 && b.damage > 0 && near(b.x - e.x, b.y - e.y, e.radius() + 6.) {
                    let before = e.hp;
                    e.hp -= b.damage;
                    b.damage = 0;
                    e.flash = 4;
                    if e.kind >= 4 && p.blast == 0 && e.hp.div_euclid(5) != before.div_euclid(5) {
                        p.charge = (p.charge + 1).min(100);
                    }
                    self.effects.push(Effect {
                        x: b.x,
                        y: b.y,
                        kind: "spark",
                        value: 0,
                    });
                }
            }
        }
        self.shots.retain(|b| b.damage != 0);
        while let Some(index) = self.enemies.iter().position(|e| e.hp <= 0) {
            let e = self.enemies.remove(index);
            self.kills += 1;
            self.chain += 1;
            self.best = self.best.max(self.chain);
            self.streak = 135;
            let bonus = if e.kind >= 4 {
                5000 * self.stage as u32
            } else {
                100 + 20 * e.kind as u32 + 10 * self.chain.min(30)
            };
            self.score += bonus;
            self.effect(e.x, e.y, "pop", bonus);
            if e.kind >= 4 {
                self.change(Phase::Clear);
                self.plane.hp = (self.plane.hp + 1).min(5);
                self.bullets.clear();
                self.prizes.clear();
                self.shots.clear();
                self.plane.blast = 0;
                return;
            }
            if self.plane.blast == 0 {
                self.plane.charge = (self.plane.charge + 5).min(100)
            }
            if self.kills % 4 == 2 {
                let kind = match self.kills % 20 {
                    10 => 1,
                    18 => 2,
                    _ => 0,
                };
                self.prizes.push(Prize {
                    x: e.x,
                    y: e.y,
                    kind,
                    age: 0,
                })
            }
        }
        let p = &mut self.plane;
        if p.safe > 0 {
            return;
        }
        let before = self.bullets.len();
        self.bullets
            .retain(|b| !near(b.x - p.x, b.y - p.y, HIT + 6.));
        if self.bullets.len() != before
            || self
                .enemies
                .iter()
                .any(|e| near(p.x - e.x, p.y - e.y, HIT + e.radius() * 0.82))
        {
            p.safe = 102;
            if p.shield {
                p.shield = false
            } else {
                p.hp -= 1;
                self.chain = 0;
                if p.power > 1 {
                    p.power -= 1
                }
            }
            self.effects.push(Effect {
                x: p.x,
                y: p.y,
                kind: "ouch",
                value: p.hp as u32,
            });
        }
    }

    fn collect(&mut self) {
        let p = &mut self.plane;
        if p.hp == 0 {
            return;
        }
        self.prizes.retain_mut(|g| {
            g.age += 1;
            g.y += 2.9;
            let (u, v) = (p.x - g.x, p.y - g.y);
            if near(u, v, 115.) {
                g.x += u * 0.135;
                g.y += v * 0.135
            }
            if near(u, v, 34.) {
                let message = match g.kind {
                    0 if p.power < 3 => {
                        p.power += 1;
                        "power"
                    }
                    1 if p.hp < 5 => {
                        p.hp += 1;
                        "heart"
                    }
                    2 if !p.shield => {
                        p.shield = true;
                        "shield"
                    }
                    _ => {
                        p.charge = (p.charge + 15).min(100);
                        self.score += 350;
                        "extra"
                    }
                };
                self.effects.push(Effect {
                    x: g.x,
                    y: g.y,
                    kind: message,
                    value: 0,
                });
                return false;
            }
            g.y < 830.
        });
    }
}
