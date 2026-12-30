//! Office shooter. Positions and aiming points refer to hit box centres.
//! Simulation, including upgrade rolls and AI, uses only the replay clock and seed.
use super::{MAX_STEP, Point, Random};
use serde::{Deserialize, Serialize};
use std::f64::consts::TAU;

const PLAYER: f64 = 14.;
const START: Point = Point { x: 480., y: 352. };

#[derive(Clone, Copy, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Input {
    dx: f64,
    dy: f64,
    /// Zero aim locks onto the closest visible enemy.
    ax: f64,
    ay: f64,
    fire: bool,
    dash: bool,
}

#[derive(Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Phase {
    Fight,
    Pick,
    Won,
    Lost,
}

#[derive(Clone, Copy, Serialize)]
struct Desk {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

#[derive(Serialize)]
struct Enemy {
    id: u32,
    kind: u8,
    pos: Point,
    hp: i32,
    max: i32,
    warm: f64,
    timer: f64,
    flash: f64,
    angle: f64,
    rush: f64,
    #[serde(skip)]
    pattern: u32,
}

impl Enemy {
    fn radius(&self) -> f64 {
        if self.kind == 3 { 35. } else { 17. }
    }
}

#[derive(Serialize)]
struct Shot {
    pos: Point,
    vel: Point,
    hostile: bool,
    #[serde(skip)]
    power: i32,
    #[serde(skip)]
    hits: Vec<u32>,
}

#[derive(Serialize)]
struct Effect {
    kind: &'static str,
    pos: Point,
    value: i32,
}

#[derive(Serialize)]
pub struct Overtime {
    stamp: Option<Point>,
    countdown: f64,
    hero: u8,
    floor: u8,
    wave: u8,
    phase: Phase,
    time: f64,
    elapsed: f64,
    pos: Point,
    hp: i32,
    max: i32,
    facing: f64,
    inv: f64,
    dash: f64,
    cooldown: f64,
    reload: f64,
    kills: u32,
    desks: Vec<Desk>,
    enemies: Vec<Enemy>,
    shots: Vec<Shot>,
    effects: Vec<Effect>,
    perks: Vec<usize>,
    choices: Vec<usize>,
    #[serde(skip)]
    dash_dir: Point,
    #[serde(skip)]
    next_id: u32,
    #[serde(skip)]
    rng: Random,
}

fn xy(x: f64, y: f64) -> Point {
    Point { x, y }
}
fn towards(from: Point, to: Point) -> Point {
    xy(to.x - from.x, to.y - from.y)
}
fn length(v: Point) -> f64 {
    v.x.hypot(v.y)
}
fn angle(v: Point) -> f64 {
    v.y.atan2(v.x)
}
fn ray(a: f64, scale: f64) -> Point {
    xy(a.cos() * scale, a.sin() * scale)
}
fn add(p: Point, v: Point, t: f64) -> Point {
    xy(p.x + v.x * t, p.y + v.y * t)
}

fn legal(p: Point, desks: &[Desk], r: f64) -> bool {
    p.x >= 28. + r
        && p.x <= 932. - r
        && p.y >= 132. + r
        && p.y <= 513. - r
        && !desks
            .iter()
            .any(|b| (p.x - b.x).abs() < b.w / 2. + r && (p.y - b.y).abs() < b.h / 2. + r)
}

fn slide(p: &mut Point, v: Point, dt: f64, desks: &[Desk], r: f64) {
    let next = add(*p, v, dt);
    if legal(xy(next.x, p.y), desks, r) {
        p.x = next.x
    }
    if legal(xy(p.x, next.y), desks, r) {
        p.y = next.y
    }
}

// Segment vs expanded AABBs. Auto aim skips blocked targets. Enemies use
// the same test with a larger clearance to navigate around office furniture.
fn visible(a: Point, b: Point, desks: &[Desk], r: f64) -> bool {
    !desks.iter().any(|d| {
        let mut lo: f64 = 0.;
        let mut hi: f64 = 1.;
        for (p, delta, extent) in [
            (a.x - d.x, b.x - a.x, d.w / 2. + r),
            (a.y - d.y, b.y - a.y, d.h / 2. + r),
        ] {
            if delta.abs() < 1e-8 {
                if p.abs() > extent {
                    return false;
                }
            } else {
                let x = (-extent - p) / delta;
                let y = (extent - p) / delta;
                lo = lo.max(x.min(y));
                hi = hi.min(x.max(y));
            }
        }
        lo <= hi
    })
}

// Shortest routes from the player via desk corners, shared by the entire wave.
fn routes(mut goal: Point, desks: &[Desk]) -> Vec<(Point, f64)> {
    // A smaller player can hug a desk closer than a pursuer can.
    for d in desks {
        let v = towards(xy(d.x, d.y), goal);
        let dx = v.x.abs() - d.w / 2.;
        let dy = v.y.abs() - d.h / 2.;
        if dx.max(dy) < 18. {
            if dx > dy {
                goal.x += v.x.signum() * (18. - dx)
            } else {
                goal.y += v.y.signum() * (18. - dy)
            }
        }
    }
    let mut points = vec![(goal, 0.)];
    for b in desks {
        for sx in [-1., 1.] {
            for sy in [-1., 1.] {
                let corner = xy(b.x + sx * (b.w / 2. + 20.), b.y + sy * (b.h / 2. + 20.));
                if legal(corner, desks, 17.) {
                    points.push((corner, f64::INFINITY));
                }
            }
        }
    }
    for i in 0..points.len() {
        let j = (i..points.len())
            .min_by(|&a, &b| points[a].1.total_cmp(&points[b].1))
            .unwrap();
        points.swap(i, j);
        let (p, cost) = points[i];
        for (q, next) in &mut points[i + 1..] {
            let dist = cost + length(towards(p, *q));
            if dist < *next && visible(p, *q, desks, 17.) {
                *next = dist
            }
        }
    }
    points
}

fn steer(from: Point, path: &[(Point, f64)], desks: &[Desk]) -> Point {
    let mut best = f64::INFINITY;
    let mut goal = path[0].0;
    for &(p, cost) in path {
        let dist = length(towards(from, p));
        if dist > 0.1 && dist + cost < best && visible(from, p, desks, 17.) {
            best = dist + cost;
            goal = p;
        }
    }
    goal
}

fn layout(floor: u8, mirror: bool) -> Vec<Desk> {
    let blocks: &[(i32, i32, i32, i32)] = match floor {
        5 => &[(280, 265, 106, 48), (680, 365, 106, 48)],
        4 => &[
            (278, 330, 86, 100),
            (660, 250, 128, 48),
            (660, 412, 128, 48),
        ],
        3 => &[
            (253, 234, 88, 46),
            (707, 234, 88, 46),
            (253, 408, 88, 46),
            (707, 408, 88, 46),
            (480, 256, 122, 48),
        ],
        2 => &[
            (268, 286, 96, 114),
            (692, 352, 96, 114),
            (480, 202, 86, 44),
            (480, 447, 86, 44),
        ],
        _ => &[],
    };
    blocks
        .iter()
        .map(|&(x, y, w, h)| Desk {
            x: f64::from(if mirror { 960 - x } else { x }),
            y: y.into(),
            w: w.into(),
            h: h.into(),
        })
        .collect()
}

fn volley(shots: &mut Vec<Shot>, p: Point, a: f64, count: i32, gap: f64, speed: f64, power: i32) {
    for i in 0..count {
        let dir = a + gap * (f64::from(i) - f64::from(count - 1) * 0.5);
        shots.push(Shot {
            pos: p,
            vel: ray(dir, speed),
            hostile: power == 0,
            power,
            hits: Vec::new(),
        })
    }
}

impl Overtime {
    pub fn new(hero: u8, seed: u32) -> Option<Self> {
        if hero > 2 {
            return None;
        }
        let max = [6, 7, 5][hero as usize];
        let mut game = Self {
            stamp: None,
            countdown: 0.,
            hero,
            floor: 5,
            wave: 0,
            phase: Phase::Fight,
            time: 0.,
            elapsed: 0.,
            pos: START,
            hp: max,
            max,
            facing: 0.,
            inv: 0.,
            dash: 0.,
            cooldown: 0.,
            reload: 0.,
            kills: 0,
            desks: vec![],
            enemies: vec![],
            shots: vec![],
            effects: vec![],
            perks: vec![],
            choices: vec![],
            dash_dir: xy(0., 0.),
            next_id: 0,
            rng: Random(seed.into()),
        };
        game.enter();
        Some(game)
    }

    fn enter(&mut self) {
        self.phase = Phase::Fight;
        self.elapsed = 0.;
        self.wave = 0;
        self.countdown = 2.;
        self.pos = if self.floor == 1 {
            xy(480., 430.)
        } else {
            START
        };
        self.desks = layout(self.floor, self.rng.range(0., 1.) < 0.5);
        self.inv = 0.;
        self.dash = 0.;
        self.cooldown = 0.;
        self.reload = 0.;
        self.facing = -TAU / 4.;
        self.spawn();
    }

    fn spawn(&mut self) {
        self.wave += 1;
        let roster: &[u8] = match (self.floor, self.wave) {
            (5, 1) => &[0, 1, 0, 0],
            (5, _) => &[1, 0, 0, 1, 0],
            (4, 1) => &[2, 0, 1, 0, 2],
            (4, _) => &[2, 1, 0, 0, 1, 0],
            (3, 1) => &[1, 0, 2, 1, 0, 1],
            (3, _) => &[2, 1, 2, 0, 1, 2, 0],
            (2, 1) => &[2, 2, 0, 1, 0, 1, 2],
            (2, _) => &[1, 2, 0, 2, 1, 0, 2, 1],
            (1, 1) => &[3],
            _ => &[0, 2, 0, 2],
        };
        let mut slots = Vec::new();
        for x in [90., 870.] {
            for y in [178., 274., 366., 464.] {
                slots.push(xy(x, y))
            }
        }
        for x in [367., 593.] {
            for y in [174., 470.] {
                slots.push(xy(x, y))
            }
        }
        slots.retain(|p| length(towards(self.pos, *p)) > 182.);
        for &kind in roster {
            let pos = if kind == 3 {
                xy(480., 212.)
            } else {
                let i = self.rng.range(0., slots.len() as f64) as usize;
                slots.swap_remove(i)
            };
            let hp = match kind {
                0 => 7,
                1 => 12,
                2 => 11,
                _ => 390,
            };
            self.next_id += 1;
            self.enemies.push(Enemy {
                id: self.next_id,
                kind,
                pos,
                hp,
                max: hp,
                warm: if self.wave == 1 { 0.65 } else { 1. },
                timer: self.rng.range(0.8, 1.8),
                flash: 0.,
                angle: angle(towards(pos, self.pos)),
                rush: 0.,
                pattern: 0,
            })
        }
    }

    pub fn pick(&mut self, perk: usize) -> bool {
        if self.phase != Phase::Pick || !self.choices.contains(&perk) {
            return false;
        }
        self.perks.push(perk);
        self.choices.clear();
        if perk == 3 {
            self.max += 2
        }
        self.hp = (self.hp + if perk == 3 { 4 } else { 1 }).min(self.max);
        self.floor -= 1;
        self.effects.clear();
        self.enter();
        true
    }

    pub fn step(&mut self, dt: f64, input: Input) {
        if self.phase != Phase::Fight || dt <= 0. {
            return;
        }
        self.effects.clear();
        // Keep even a fast shot's travel below the smallest collision diameter.
        let dt = dt.min(MAX_STEP);
        let n = (dt * 120.).ceil() as i32;
        for i in 0..n {
            self.tick(
                dt / f64::from(n),
                Input {
                    dash: input.dash && i == 0,
                    ..input
                },
            );
            if self.phase != Phase::Fight {
                break;
            }
        }
    }

    fn tick(&mut self, dt: f64, input: Input) {
        self.time += dt;
        self.elapsed += dt;
        self.player(dt, input);
        // A stationary hero is vulnerable to the director's rubber stamp.
        if self.floor == 1 {
            self.countdown -= dt;
            if self.countdown <= 0. {
                if let Some(p) = self.stamp.take() {
                    self.effect("stamp", p, 0);
                    if length(towards(self.pos, p)) < 66. {
                        self.hurt();
                    }
                    self.countdown = if self.wave == 1 { 1.55 } else { 0.85 };
                } else {
                    self.stamp = Some(self.pos);
                    self.countdown = 0.95;
                }
            }
        }
        self.advance_enemies(dt);
        self.bullets(dt);
        if self.hp <= 0 {
            self.phase = Phase::Lost;
            return;
        }
        self.enemies.retain(|e| e.hp > 0);
        if self.floor == 1 {
            let boss = self.enemies.iter().find(|e| e.kind == 3);
            if boss.is_none() {
                self.phase = Phase::Won;
                self.shots.clear();
                self.enemies.clear();
            } else if self.wave == 1 && boss.is_some_and(|e| e.hp <= e.max / 2) {
                self.spawn()
            }
        } else if self.enemies.is_empty() {
            self.shots.clear();
            if self.wave == 1 {
                self.spawn()
            } else {
                self.phase = Phase::Pick;
                let mut bag: Vec<_> = (0..9)
                    .filter(|n| !(self.perks.contains(n) || self.hero == 2 && *n == 5))
                    .collect();
                for _ in 0..3 {
                    let i = self.rng.range(0., bag.len() as f64) as usize;
                    self.choices.push(bag.swap_remove(i));
                }
            }
        }
    }

    fn effect(&mut self, kind: &'static str, pos: Point, value: i32) {
        self.effects.push(Effect { kind, pos, value })
    }

    fn player(&mut self, dt: f64, input: Input) {
        for t in [
            &mut self.inv,
            &mut self.dash,
            &mut self.cooldown,
            &mut self.reload,
        ] {
            *t = (*t - dt).max(0.);
        }
        let dir = xy(input.dx.clamp(-1., 1.), input.dy.clamp(-1., 1.));
        let aim = xy(input.ax.clamp(-2000., 2000.), input.ay.clamp(-2000., 2000.));
        let mut locked = true;
        if length(aim) > 0.01 {
            self.facing = angle(aim)
        } else if let Some(e) = self
            .enemies
            .iter()
            .filter(|e| e.warm <= 0. && visible(self.pos, e.pos, &self.desks, 4.))
            .min_by(|a, b| {
                length(towards(self.pos, a.pos)).total_cmp(&length(towards(self.pos, b.pos)))
            })
        {
            self.facing = angle(towards(self.pos, e.pos))
        } else {
            locked = false
        }
        if input.dash && self.cooldown <= 0. {
            self.cooldown = if self.perks.contains(&4) { 0.8 } else { 1.6 };
            self.inv = self.inv.max(0.29);
            self.dash = 0.16;
            self.dash_dir = ray(
                if length(dir) > 0.1 {
                    angle(dir)
                } else {
                    self.facing
                },
                740.,
            );
            self.effect("dash", self.pos, 0);
            if self.perks.contains(&6) {
                volley(&mut self.shots, self.pos, 0., 16, TAU / 16., 510., 5);
            }
        }
        let speed = if self.hero == 2 { 242. } else { 210. };
        let v = if self.dash > 0. {
            self.dash_dir
        } else {
            add(xy(0., 0.), dir, speed / length(dir).max(1.))
        };
        slide(&mut self.pos, v, dt, &self.desks, PLAYER);
        if input.fire && self.reload <= 0. && locked {
            let (reload, count, damage) = match self.hero {
                0 => (0.145, 1, 2),
                1 => (0.46, 5, 3),
                _ => (0.28, 1, 4),
            };
            self.reload = reload * if self.perks.contains(&1) { 0.72 } else { 1. };
            let power = damage + i32::from(self.perks.contains(&0));
            volley(
                &mut self.shots,
                self.pos,
                self.facing,
                count,
                0.135,
                650.,
                power,
            );
            if self.perks.contains(&2) {
                volley(
                    &mut self.shots,
                    self.pos,
                    self.facing,
                    2,
                    if count == 1 { 0.24 } else { 0.82 },
                    630.,
                    power,
                );
            }
            self.effect("fire", self.pos, power);
        }
    }

    fn hurt(&mut self) {
        if self.inv <= 0. {
            self.hp -= 1;
            self.inv = 1.12;
            self.effect("hurt", self.pos, 1);
        }
    }

    fn advance_enemies(&mut self, dt: f64) {
        let path = routes(self.pos, &self.desks);
        let mut contact = false;
        for e in &mut self.enemies {
            e.flash = (e.flash - dt).max(0.);
            e.warm = (e.warm - dt).max(0.);
            if e.warm > 0. {
                continue;
            }
            let v = towards(e.pos, self.pos);
            let dist = length(v);
            let sight = visible(e.pos, self.pos, &self.desks, 4.);
            let radius = e.radius();
            if e.rush > 0. {
                slide(&mut e.pos, ray(e.angle, 460.), dt, &self.desks, radius);
                e.rush = (e.rush - dt).max(0.);
            } else {
                e.timer -= dt;
                if e.timer > 0.4 || e.kind == 0 {
                    e.angle = angle(v)
                }
                let chase = angle(towards(e.pos, steer(e.pos, &path, &self.desks)));
                let enraged = e.hp * 2 <= e.max;
                let speed = match e.kind {
                    0 => 108. + f64::from(5 - self.floor) * 9.,
                    1 if sight && dist < 320. => 0.,
                    2 => 65.,
                    3 if dist < 200. => 0.,
                    _ => 60.,
                };
                if e.kind == 0 || e.timer > 0.4 {
                    slide(&mut e.pos, ray(chase, speed), dt, &self.desks, radius);
                }
                if e.timer <= 0. && e.kind != 0 {
                    match e.kind {
                        1 => {
                            volley(&mut self.shots, e.pos, e.angle, 3, 0.23, 208., 0);
                            e.timer = 1.92;
                        }
                        2 => {
                            e.rush = 0.46;
                            e.timer = 1.62;
                        }
                        _ => {
                            match e.pattern % 3 {
                                0 => volley(&mut self.shots, e.pos, e.angle, 7, 0.20, 268., 0),
                                1 => {
                                    let n = if enraged { 20 } else { 14 };
                                    volley(
                                        &mut self.shots,
                                        e.pos,
                                        e.angle,
                                        n,
                                        TAU / f64::from(n),
                                        168.,
                                        0,
                                    )
                                }
                                _ => e.rush = 0.42,
                            }
                            e.pattern += 1;
                            e.timer = if enraged { 0.77 } else { 1.13 };
                        }
                    }
                }
            }
            contact |= length(towards(e.pos, self.pos)) < radius + PLAYER;
        }
        if contact {
            self.hurt()
        }
        // Give overlapping pursuers space without pushing them through desks.
        for i in 0..self.enemies.len() {
            let (left, right) = self.enemies.split_at_mut(i + 1);
            let a = &mut left[i];
            for b in right {
                let d = towards(a.pos, b.pos);
                let gap = a.radius() + b.radius() + 4. - length(d);
                if gap > 0. && a.warm == 0. && b.warm == 0. {
                    let push = ray(angle(d), gap * 0.5);
                    let (ra, rb) = (a.radius(), b.radius());
                    slide(&mut a.pos, push, -1., &self.desks, ra);
                    slide(&mut b.pos, push, 1., &self.desks, rb);
                }
            }
        }
    }

    fn strike(&mut self, i: usize, power: i32) {
        let e = &mut self.enemies[i];
        e.hp -= power;
        e.flash = 0.085;
        let (p, kind, dead) = (e.pos, e.kind, e.hp <= 0);
        self.effect("hit", p, power);
        if dead {
            self.kills += 1;
            self.effect("ko", p, kind.into());
            if self.perks.contains(&8) && self.kills.is_multiple_of(7) && self.hp < self.max {
                self.hp += 1;
                self.effect("heal", self.pos, 1);
            }
        }
    }

    fn bullets(&mut self, dt: f64) {
        let mut i = 0;
        while i < self.shots.len() {
            let s = &mut self.shots[i];
            let p = add(s.pos, s.vel, dt);
            s.pos = p;
            let mut remove = !legal(p, &self.desks, 4.);
            if remove {
                self.effect("spark", p, 0);
            } else if s.hostile {
                if length(towards(p, self.pos)) < PLAYER + 5. {
                    self.hurt();
                    remove = true;
                }
            } else if let Some(target) = self.enemies.iter().position(|e| {
                e.hp > 0
                    && e.warm == 0.
                    && !s.hits.contains(&e.id)
                    && length(towards(e.pos, p)) < e.radius() + 5.
            }) {
                let mut power = s.power;
                s.hits.push(self.enemies[target].id);
                if self.perks.contains(&7) && self.rng.range(0., 1.) < 0.25 {
                    power *= 2
                }
                remove = self.hero != 2 && !self.perks.contains(&5);
                self.strike(target, power);
            }
            if remove {
                self.shots.swap_remove(i);
            } else {
                i += 1
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::to_string;

    #[test]
    fn seeded_waves_fit_all_rooms() {
        for seed in 0..64 {
            let mut g = Overtime::new(0, seed).unwrap();
            for floor in (1..=5).rev() {
                g.floor = floor;
                g.enemies.clear();
                g.enter();
                g.spawn();
                assert!(legal(g.pos, &g.desks, PLAYER));
                for e in &g.enemies {
                    assert!(legal(e.pos, &g.desks, e.radius()));
                    assert!(length(towards(e.pos, g.pos)) > 182.);
                }
            }
        }
        assert!(Overtime::new(3, 0).is_none());
    }

    #[test]
    fn corner_shield_dash_and_contact_grace() {
        let mut g = Overtime::new(0, 9).unwrap();
        g.desks = layout(5, false);
        g.pos = xy(180., 260.);
        assert!(!visible(g.pos, xy(400., 260.), &g.desks, 4.));
        g.step(
            0.05,
            Input {
                dx: 1.,
                dash: true,
                ..Input::default()
            },
        );
        assert!(g.pos.x <= 213.);
        g.hurt();
        assert_eq!(g.hp, 6);
        g.inv = 0.;
        g.hurt();
        g.hurt();
        assert_eq!(g.hp, 5);
    }

    #[test]
    fn piercing_hits_each_enemy_once_and_choice_is_atomic() {
        let mut g = Overtime::new(2, 20).unwrap();
        g.desks.clear();
        g.wave = 2;
        g.enemies.truncate(2);
        for (i, e) in g.enemies.iter_mut().enumerate() {
            e.pos = xy(520. + i as f64 * 70., 352.);
            e.hp = 5;
            e.warm = 0.;
        }
        volley(&mut g.shots, g.pos, 0., 1, 0., 650., 4);
        for _ in 0..40 {
            g.bullets(0.005);
        }
        assert!(g.enemies.iter().all(|e| e.hp == 1));
        volley(&mut g.shots, g.pos, 0., 1, 0., 650., 4);
        for _ in 0..40 {
            g.bullets(0.005);
        }
        g.step(0.01, Input::default());
        let frozen = to_string(&g).unwrap();
        assert!(!g.pick(123));
        g.step(0.06, Input::default());
        assert_eq!(to_string(&g).unwrap(), frozen);
        assert_eq!(g.choices.len(), 3);
        let perk = g.choices[0];
        assert!(g.pick(perk));
        assert!(!g.pick(perk));
        assert_eq!(g.floor, 4);
        assert_eq!(g.kills, 2);
    }

    #[test]
    fn replay_loss_freezes_and_restart_resets() {
        let run = || {
            let mut g = Overtime::new(1, 7).unwrap();
            for _ in 0..650 {
                g.step(0.04, Input::default())
            }
            assert!(g.phase == Phase::Lost);
            let end = to_string(&g).unwrap();
            g.step(
                0.04,
                Input {
                    fire: true,
                    ..Input::default()
                },
            );
            assert_eq!(to_string(&g).unwrap(), end);
            end
        };
        assert_eq!(run(), run());
    }
}
