//! Three gates per chapter. All distances use the 960 x 540 view, all timers
//! count 60 Hz ticks. Animation and screen shake never feed back into combat.
use serde::Serialize;

const LEFT: u16 = 1;
const RIGHT: u16 = 2;
const ATTACK: u16 = 4;
const JUMP: u16 = 8;
const DASH: u16 = 16;
const SPIN: u16 = 32;
const WAVE: u16 = 64;
const BURST: u16 = 128;
const SPAN: f32 = 840.;
const FLOOR: f32 = 408.;

#[derive(Serialize, PartialEq, Eq, Debug, Clone, Copy)]
#[serde(rename_all = "lowercase")]
enum Phase {
    Fight,
    Blessing,
    Travel,
    Won,
    Lost,
}

#[derive(Serialize)]
pub struct Cloudstride {
    level: u8,
    ordeal: bool,
    phase: Phase,
    ticks: u32,
    room: u8,
    left: f32,
    right: f32,
    hero: Hero,
    foes: Vec<Foe>,
    shots: Vec<Shot>,
    events: Vec<Event>,
    perks: [u8; 3],
    combo: i32,
    best: i32,
    kills: i32,
    damage: i32,
    stars: u8,
    #[serde(skip)]
    fraction: f64,
    #[serde(skip)]
    pending: u16,
    #[serde(skip)]
    combo_time: i32,
    #[serde(skip)]
    rng: u32,
    #[serde(skip)]
    freeze: u8,
}

#[derive(Serialize)]
struct Hero {
    x: f32,
    y: f32,
    vy: f32,
    dir: f32,
    run: bool,
    jumps: i32,
    hp: i32,
    max: i32,
    mp: i32,
    fury: i32,
    inv: i32,
    hurt: i32,
    dash: i32,
    // 1-3 staff chain, 4 whirlwind, 5 crescent, 6 awakening.
    action: u8,
    age: i32,
    cd: [i32; 3],
    #[serde(skip)]
    chain: u8,
    #[serde(skip)]
    window: i32,
}

#[derive(Serialize)]
struct Foe {
    kind: u8,
    x: f32,
    y: f32,
    dir: f32,
    hp: i32,
    max: i32,
    mode: &'static str,
    timer: i32,
    wind: i32,
    aim: f32,
    flash: i32,
    mad: bool,
    moving: bool,
    #[serde(skip)]
    cooldown: i32,
    #[serde(skip)]
    cycle: usize,
    #[serde(skip)]
    knock: f32,
    #[serde(skip)]
    stun: i32,
}

#[derive(Serialize)]
struct Shot {
    x: f32,
    y: f32,
    vx: f32,
    vy: f32,
    friendly: bool,
    #[serde(skip)]
    power: i32,
    // A wave pierces each target once. Indices are stable within an encounter.
    #[serde(skip)]
    hit: u16,
}
#[derive(Serialize)]
struct Event {
    kind: &'static str,
    x: f32,
    y: f32,
    value: i32,
}

fn event(events: &mut Vec<Event>, kind: &'static str, x: f32, y: f32, value: i32) {
    events.push(Event { kind, x, y, value });
}
fn dec(n: &mut i32) {
    *n = (*n - 1).max(0)
}
fn face(from: f32, to: f32) -> f32 {
    if to < from { -1. } else { 1. }
}

impl Cloudstride {
    pub fn new(level: u8, ordeal: bool, seed: u32) -> Option<Self> {
        if !(1..=3).contains(&level) {
            return None;
        }
        let max = if level > 1 { 145 } else { 120 };
        let mut game = Self {
            level,
            ordeal,
            phase: Phase::Fight,
            ticks: 0,
            room: 1,
            left: 0.,
            right: SPAN,
            hero: Hero {
                x: 148.,
                y: FLOOR,
                vy: 0.,
                dir: 1.,
                run: false,
                jumps: 0,
                hp: max,
                max,
                mp: 75,
                fury: if level == 3 { 35 } else { 0 },
                inv: 0,
                hurt: 0,
                dash: 0,
                action: 0,
                age: 0,
                cd: [0; 3],
                chain: 0,
                window: 0,
            },
            foes: vec![],
            shots: vec![],
            events: vec![],
            perks: [0; 3],
            combo: 0,
            best: 0,
            kills: 0,
            damage: 0,
            stars: 0,
            fraction: 0.,
            pending: 0,
            combo_time: 0,
            rng: seed,
            freeze: 0,
        };
        game.spawn();
        Some(game)
    }

    fn spawn(&mut self) {
        // Hound, wisp, guard, then three distinct gate keepers.
        let group: &[u8] = match (self.level, self.room) {
            (1, 1) => &[0, 0, 0],
            (1, 2) => &[2, 0, 1],
            (2, 1) => &[0, 1, 0, 1],
            (2, 2) => &[2, 1, 2, 0],
            (3, 1) => &[2, 0, 1, 2],
            (3, 2) => &[0, 1, 2, 1, 2],
            (1, _) => &[3],
            (2, _) => &[4],
            _ => &[5],
        };
        self.foes.clear();
        self.phase = Phase::Fight;
        for (i, &kind) in group.iter().enumerate() {
            self.rng = self.rng.wrapping_mul(1664525).wrapping_add(1013904223);
            let offset = (self.rng >> 24) as i32 % 20;
            let base = [60, 46, 94, 500, 680, 860][kind as usize];
            let max = if self.ordeal { base * 3 / 2 } else { base };
            let x = self.left
                + if kind >= 3 {
                    660.
                } else {
                    422. + 88. * i as f32 + offset as f32
                };
            self.foes.push(Foe {
                kind,
                x,
                y: if kind == 1 { FLOOR - 58. } else { FLOOR },
                dir: -1.,
                hp: max,
                max,
                mode: "idle",
                timer: 0,
                wind: 0,
                aim: x,
                flash: 0,
                mad: false,
                moving: false,
                cooldown: 35 + offset + 12 * i as i32,
                cycle: 0,
                knock: 0.,
                stun: 0,
            });
        }
    }

    pub fn choose(&mut self, perk: usize) -> bool {
        if self.phase != Phase::Blessing || perk >= 3 {
            return false;
        }
        self.perks[perk] += 1;
        let h = &mut self.hero;
        if perk == 1 {
            h.max += 30;
        }
        h.hp = (h.hp + if perk == 1 { 70 } else { 22 }).min(h.max);
        h.mp = 100;
        h.cd = [0; 3];
        self.phase = Phase::Travel;
        self.events.clear();
        self.right += SPAN;
        true
    }

    // Direction and normal attack are held. Other bits are discrete press
    // events, latched even across sub-frame calls and short hit stops.
    pub fn step(&mut self, dt: f64, input: u16) {
        if !matches!(self.phase, Phase::Fight | Phase::Travel) || !dt.is_finite() || dt <= 0. {
            return;
        }
        self.events.clear();
        self.pending |= input & !(LEFT | RIGHT | ATTACK);
        self.fraction += dt.min(0.06) * 60.;
        while self.fraction + 1e-9 >= 1. {
            self.fraction -= 1.;
            if self.freeze > 0 {
                self.freeze -= 1;
                continue;
            }
            let presses = std::mem::take(&mut self.pending);
            self.tick((input & (LEFT | RIGHT | ATTACK)) | presses);
            if !matches!(self.phase, Phase::Fight | Phase::Travel) {
                self.fraction = 0.;
                self.pending = 0;
                self.freeze = 0;
                break;
            }
        }
    }

    fn tick(&mut self, input: u16) {
        self.ticks += 1;
        dec(&mut self.combo_time);
        if self.combo_time == 0 {
            self.combo = 0;
        }
        self.control(input);
        if self.phase == Phase::Travel {
            if self.hero.x >= self.left + SPAN + 65. {
                self.room += 1;
                self.left += SPAN;
                self.shots.clear();
                self.spawn();
                event(
                    &mut self.events,
                    "gate",
                    self.hero.x,
                    FLOOR,
                    self.room.into(),
                );
            }
            return;
        }
        self.strike();
        self.projectiles();
        self.monsters();
        if self.hero.hp == 0 {
            self.phase = Phase::Lost;
        } else if self.foes.iter().all(|f| f.hp == 0) {
            self.shots.clear();
            if self.room == 3 {
                self.phase = Phase::Won;
                self.stars =
                    1 + u8::from(self.hero.hp * 2 >= self.hero.max) + u8::from(self.best >= 18);
            } else {
                self.phase = Phase::Blessing;
            }
        }
    }

    fn control(&mut self, input: u16) {
        let h = &mut self.hero;
        let dx = (i32::from(input & RIGHT != 0) - i32::from(input & LEFT != 0)) as f32;
        for cd in &mut h.cd {
            dec(cd)
        }
        for timer in [&mut h.hurt, &mut h.inv, &mut h.window, &mut h.dash] {
            dec(timer)
        }
        if self.ticks.is_multiple_of(10) {
            h.mp = (h.mp + 1).min(100)
        }
        if h.window == 0 {
            h.chain = 0
        }
        if h.action != 0 {
            h.age += 1;
            if h.age >= [0, 16, 16, 24, 34, 24, 52][h.action as usize] {
                h.action = 0;
                h.age = 0;
            }
        }
        if h.action == 0 && h.dash == 0 && dx != 0. {
            h.dir = dx
        }
        if input & DASH != 0 && h.cd[0] == 0 && h.action != 6 {
            if dx != 0. {
                h.dir = dx
            }
            h.dash = 12;
            h.inv = h.inv.max(19);
            h.cd[0] = 48;
            h.hurt = 0;
            h.action = 0;
            h.vy = 0.;
            event(&mut self.events, "dash", h.x, h.y, 0);
        }
        h.run = false;
        if h.dash > 0 {
            h.x += h.dir * 13.;
        } else if h.hurt > 0 {
            h.x -= h.dir * 2.8;
        } else {
            if input & JUMP != 0 && h.jumps < 2 && h.action != 6 {
                h.vy = if h.jumps == 0 { -12. } else { -10. };
                h.jumps += 1;
                event(&mut self.events, "jump", h.x, h.y, h.jumps);
            }
            // Special techniques can cancel the recovery of a normal blow.
            if h.action == 0 || (h.action <= 3 && h.age >= 7) {
                let next = if input & BURST != 0 && h.fury >= 100 {
                    6
                } else if input & SPIN != 0 && h.cd[1] == 0 && h.mp >= 25 {
                    4
                } else if input & WAVE != 0 && h.cd[2] == 0 && h.mp >= 35 {
                    5
                } else if h.action == 0 && input & ATTACK != 0 {
                    h.chain % 3 + 1
                } else {
                    0
                };
                if next != 0 {
                    h.action = next;
                    h.age = 0;
                    // Assist close strikes against enemies that crossed behind us.
                    if let Some(foe) = self
                        .foes
                        .iter()
                        .filter(|f| f.hp > 0)
                        .min_by_key(|f| (f.x - h.x).abs() as i32)
                        && (dx == 0. || (foe.x - h.x).abs() < 125.)
                    {
                        h.dir = face(h.x, foe.x);
                    }
                    let discount = i32::from(self.perks[2]) * 30;
                    match next {
                        4 => {
                            h.mp -= 25;
                            h.inv = h.inv.max(23);
                            h.cd[1] = 150 - discount;
                        }
                        5 => {
                            h.mp -= 35;
                            h.cd[2] = 210 - discount;
                        }
                        6 => {
                            h.fury = 0;
                            h.inv = 58;
                            h.vy = 0.;
                        }
                        _ => {
                            h.chain = next;
                            h.window = 42;
                        }
                    }
                    event(&mut self.events, "swing", h.x, h.y - 44., next.into());
                }
            }
            h.run = dx != 0. && h.action == 0;
            h.x += dx
                * match h.action {
                    0 => 5.1,
                    4 => 4.,
                    5 | 6 => 0.,
                    _ => 2.25,
                };
            if (1..=3).contains(&h.action) && (3..7).contains(&h.age) {
                h.x += h.dir * 2.1
            }
        }
        h.x = h.x.clamp(self.left + 35., self.right - 35.);
        if h.dash == 0 && h.action != 6 {
            h.vy += 0.58;
            h.y = (h.y + h.vy).min(FLOOR);
            if h.y >= FLOOR {
                h.jumps = 0;
                h.vy = 0.;
            }
        }
    }

    fn strike(&mut self) {
        let h = &self.hero;
        let (range, behind, power) = match (h.action, h.age) {
            (1, 5) => (116., 26., 16),
            (2, 5) => (128., 40., 19),
            (3, 8) => (155., 55., 32),
            (4, 4 | 11 | 18 | 25 | 31) => (148., 148., 14),
            (5, 8) => {
                self.shots.push(Shot {
                    x: h.x,
                    y: h.y - 51.,
                    vx: h.dir * 13.,
                    vy: 0.,
                    friendly: true,
                    power: 64,
                    hit: 0,
                });
                return;
            }
            (6, 10 | 17 | 24 | 31 | 38 | 45) => (1050., 1050., 30),
            _ => return,
        };
        let action = h.action;
        let (x, y, dir) = (h.x, h.y, h.dir);
        for i in 0..self.foes.len() {
            let f = &self.foes[i];
            let dx = (f.x - x) * dir;
            let vertical = if f.kind >= 3 { 155. } else { 96. };
            if action == 6 || (dx >= -behind && dx <= range && (f.y - y).abs() <= vertical) {
                self.hit(i, power, if action == 3 { 8. } else { 2. });
            }
        }
    }

    fn hit(&mut self, i: usize, power: i32, force: f32) {
        let f = &mut self.foes[i];
        if f.hp <= 0 {
            return;
        }
        let h = &mut self.hero;
        let n = power * (100 + 25 * i32::from(self.perks[0])) / 100;
        f.hp = (f.hp - n).max(0);
        f.flash = 7;
        if f.kind < 3 {
            f.knock = face(h.x, f.x) * force;
            if f.mode == "idle" {
                f.stun = 7;
            }
        }
        self.combo += 1;
        self.combo_time = 108;
        self.best = self.best.max(self.combo);
        if h.action != 6 {
            h.fury = (h.fury + 5).min(100);
        }
        if h.action < 4 {
            h.mp = (h.mp + 4).min(100);
        }
        self.freeze = self.freeze.max(if force > 5. { 4 } else { 1 });
        event(
            &mut self.events,
            "hit",
            f.x,
            f.y - if f.kind >= 3 { 96. } else { 50. },
            n,
        );
        if f.hp == 0 {
            self.kills += 1;
            event(&mut self.events, "vanish", f.x, f.y - 48., f.kind.into());
        }
    }

    fn hurt(&mut self, base: i32, source: f32) {
        let h = &mut self.hero;
        if h.hp == 0 || h.inv > 0 {
            return;
        }
        let damage = if self.ordeal { base * 3 / 2 } else { base };
        h.hp = (h.hp - damage).max(0);
        self.damage += damage;
        self.combo = 0;
        h.action = 0;
        h.inv = 46;
        h.hurt = 12;
        h.dir = face(h.x, source);
        h.fury = (h.fury + 14).min(100);
        self.freeze = 3;
        event(&mut self.events, "hurt", h.x, h.y - 60., damage);
    }

    fn projectiles(&mut self) {
        for j in 0..self.shots.len() {
            let s = &mut self.shots[j];
            s.x += s.vx;
            s.y += s.vy;
            let (x, y, power) = (s.x, s.y, s.power);
            if s.friendly {
                for i in 0..self.foes.len() {
                    let f = &self.foes[i];
                    if self.shots[j].hit & (1 << i) == 0
                        && (f.x - x).abs() < 46.
                        && y >= f.y - if f.kind >= 3 { 190. } else { 118. }
                        && y <= f.y + 52.
                    {
                        self.shots[j].hit |= 1 << i;
                        self.hit(i, power, 5.);
                    }
                }
            } else if (self.hero.x - x).abs() < 32. && (self.hero.y - 42. - y).abs() < 48. {
                s.power = 0;
                self.hurt(power, x);
            }
        }
        self.shots.retain(|s| {
            s.power > 0
                && s.x >= self.left - 20.
                && s.x <= self.right + 20.
                && s.y > 0.
                && s.y < 450.
        });
    }

    fn monsters(&mut self) {
        for i in 0..self.foes.len() {
            let f = &mut self.foes[i];
            if f.hp == 0 {
                continue;
            }
            dec(&mut f.flash);
            dec(&mut f.stun);
            dec(&mut f.cooldown);
            f.moving = false;
            let boss = f.kind >= 3;
            let hx = self.hero.x;
            let hy = self.hero.y;
            let dist = (hx - f.x).abs();
            let mut damage = 0;
            f.x = (f.x + f.knock).clamp(self.left + 50., self.right - 50.);
            f.knock *= 0.76;
            if boss && !f.mad && f.hp * 2 <= f.max {
                f.mad = true;
                event(&mut self.events, "rage", f.x, f.y - 120., 0);
            }
            match f.mode {
                "idle" => {
                    f.dir = face(f.x, hx);
                    let (skill, reach, time) = match f.kind {
                        0 => ("claw", 85., 25),
                        1 => ("orb", 460., 44),
                        2 => ("cut", 124., 38),
                        _ => {
                            let moves = match f.kind {
                                3 => ["rush", "cut", "pillar", "rush"],
                                4 => ["fan", "pillar", "fan", "cut"],
                                _ => ["pillar", "rush", "fan", "pillar"],
                            };
                            match moves[f.cycle % 4] {
                                "cut" => ("cut", 150., 35),
                                "rush" => ("rush", 900., 45),
                                "fan" => ("fan", 900., 40),
                                _ => ("pillar", 900., 52),
                            }
                        }
                    };
                    if f.cooldown == 0 && dist <= reach && (f.stun == 0 || boss) {
                        f.mode = skill;
                        f.cycle += 1;
                        f.wind = time - if f.mad { 9 } else { 0 };
                        f.timer = f.wind;
                        f.aim = hx;
                    } else if f.stun == 0 && dist > reach * 0.66 {
                        f.x += f.dir
                            * if boss {
                                3.2
                            } else if f.kind == 0 {
                                2.35
                            } else {
                                1.65
                            };
                        f.moving = true;
                    }
                }
                "charge" => {
                    f.x += f.dir * 13.;
                    if (f.x - hx).abs() < 75. && hy > FLOOR - 95. {
                        damage = 24
                    }
                    dec(&mut f.timer);
                    if f.timer == 0 || f.x <= self.left + 50. || f.x >= self.right - 50. {
                        f.mode = "idle";
                        f.cooldown = if f.mad { 24 } else { 48 };
                    }
                    f.x = f.x.clamp(self.left + 50., self.right - 50.);
                }
                _ => {
                    dec(&mut f.timer);
                    if f.timer > 0 {
                        continue;
                    }
                    let skill = f.mode;
                    f.mode = "idle";
                    f.cooldown = if f.mad {
                        25
                    } else if boss {
                        48
                    } else {
                        65
                    };
                    event(&mut self.events, skill, f.x, f.y, f.dir as i32);
                    match skill {
                        "rush" => {
                            f.mode = "charge";
                            f.timer = 45;
                        }
                        "orb" | "fan" => {
                            let y = if boss { FLOOR - 88. } else { f.y - 30. };
                            let angle = (hy - 42. - y).atan2(hx - f.x);
                            let count = if !boss {
                                0
                            } else if f.mad {
                                2
                            } else {
                                1
                            };
                            for k in -count..=count {
                                let a = angle + k as f32 * 0.31;
                                let speed = if boss { 5.5 } else { 4. };
                                self.shots.push(Shot {
                                    x: f.x,
                                    y,
                                    vx: a.cos() * speed,
                                    vy: a.sin() * speed,
                                    friendly: false,
                                    power: if boss { 18 } else { 10 },
                                    hit: 0,
                                });
                            }
                        }
                        "pillar" => {
                            let count = if f.mad { 1 } else { 0 };
                            for k in -count..=count {
                                let x = f.aim + k as f32 * 178.;
                                if (hx - x).abs() < 56. {
                                    damage = 25
                                }
                                event(&mut self.events, "lightning", x, FLOOR, 0);
                            }
                        }
                        _ => {
                            let reach = if skill == "claw" {
                                96.
                            } else if boss {
                                176.
                            } else {
                                142.
                            };
                            if (hx - f.x) * f.dir >= -28. && dist <= reach && hy > FLOOR - 92. {
                                damage = if boss {
                                    26
                                } else if skill == "claw" {
                                    10
                                } else {
                                    16
                                };
                            }
                        }
                    }
                }
            }
            let x = f.x;
            if damage > 0 {
                self.hurt(damage, x)
            }
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    const DT: f64 = 1. / 60.;
    fn drive(g: &mut Cloudstride) -> u16 {
        if g.phase == Phase::Travel {
            return RIGHT;
        }
        let h = &g.hero;
        let foe = g
            .foes
            .iter()
            .filter(|f| f.hp > 0)
            .min_by_key(|f| (f.x - h.x).abs() as i32)
            .unwrap();
        let dx = foe.x - h.x;
        let mut mask = ATTACK;
        if dx.abs() > 75. {
            mask |= if dx < 0. { LEFT } else { RIGHT }
        }
        if g.foes
            .iter()
            .any(|f| f.hp > 0 && f.mode != "idle" && f.timer == 6)
        {
            mask |= DASH
        }
        if dx.abs() < 110. {
            mask |= SPIN
        } else {
            mask |= WAVE
        }
        if h.fury >= 100 {
            mask |= BURST
        }
        mask
    }
    #[test]
    fn replay_three_chapters_and_ordeal() {
        for level in 1..=3 {
            for ordeal in [false, true] {
                let mut g = Cloudstride::new(level, ordeal, 2026).unwrap();
                let mut replay = Cloudstride::new(level, ordeal, 2026).unwrap();
                for _ in 0..6000 {
                    if g.phase == Phase::Won || g.phase == Phase::Lost {
                        break;
                    }
                    if g.phase == Phase::Blessing {
                        assert!(!g.choose(3));
                        assert!(g.choose(0));
                        assert!(replay.choose(0));
                        assert!(!g.choose(1));
                    } else {
                        let input = drive(&mut g);
                        g.step(DT, input);
                        replay.step(DT, input);
                    }
                }
                assert_eq!(
                    g.phase,
                    Phase::Won,
                    "chapter {level} ordeal {ordeal}, kills {}",
                    g.kills
                );
                assert_eq!(g.room, 3);
                assert!(g.stars > 0 && g.stars <= 3);
                let snapshot = serde_json::to_string(&g).unwrap();
                g.step(DT, ATTACK);
                assert_eq!(snapshot, serde_json::to_string(&g).unwrap());
                assert_eq!(snapshot, serde_json::to_string(&replay).unwrap());
            }
        }
    }
    #[test]
    fn invalid_start_idle_defeat_and_restart() {
        assert!(Cloudstride::new(0, false, 0).is_none());
        assert!(Cloudstride::new(4, false, 0).is_none());
        let mut g = Cloudstride::new(1, false, 15).unwrap();
        assert!(!g.choose(0));
        for _ in 0..3000 {
            g.step(DT, 0)
        }
        assert_eq!(g.phase, Phase::Lost);
        let end = g.ticks;
        g.step(DT, JUMP);
        assert_eq!(end, g.ticks);
        let mut fresh = Cloudstride::new(1, false, 15).unwrap();
        assert_eq!(fresh.hero.hp, 120);
        fresh.step(0., JUMP);
        fresh.step(f64::NAN, RIGHT);
        fresh.step(-1., WAVE);
        assert_eq!(fresh.ticks, 0);
        fresh.step(70., 0);
        assert_eq!(fresh.ticks, 3);
    }
    #[test]
    fn jump_edges_dash_and_cooldown() {
        let mut g = Cloudstride::new(1, false, 7).unwrap();
        g.step(DT / 2., JUMP);
        g.step(DT / 2., 0);
        assert_eq!(g.hero.jumps, 1);
        g.step(DT, JUMP);
        g.step(DT, JUMP);
        assert_eq!(g.hero.jumps, 2);
        assert!(g.hero.vy > -9.);
        let x = g.hero.x;
        g.step(DT, DASH | RIGHT);
        g.hurt(60, 10.);
        assert_eq!(g.hero.hp, 120);
        for _ in 0..24 {
            g.step(DT, 0)
        }
        g.step(DT, DASH);
        assert_eq!(g.hero.x, x + 156.);
        g.hurt(30, 10.);
        g.hurt(30, 10.);
        assert_eq!(g.hero.hp, 90);
    }
    #[test]
    fn staff_chain_and_piercing_wave() {
        let mut g = Cloudstride::new(1, false, 5).unwrap();
        g.foes[0].x = 210.;
        for _ in 0..48 {
            g.step(DT, ATTACK)
        }
        assert_eq!(g.kills, 1);
        assert!(g.best >= 3);
        let mut wave = Cloudstride::new(1, false, 4).unwrap();
        wave.step(DT, WAVE);
        assert_eq!(wave.hero.mp, 40);
        for _ in 0..60 {
            wave.step(DT, WAVE)
        }
        assert_eq!(wave.phase, Phase::Blessing);
        assert_eq!(wave.best, 3);
        let t = wave.ticks;
        wave.step(DT, RIGHT);
        assert_eq!(wave.ticks, t);
        assert!(wave.choose(1));
        assert_eq!(wave.hero.max, 150);
    }
    #[test]
    fn pillar_dodge_and_enraged_flanks() {
        let mut g = Cloudstride::new(3, false, 9).unwrap();
        g.room = 3;
        g.spawn();
        let f = &mut g.foes[0];
        f.hp = 220;
        f.mode = "pillar";
        f.timer = 1;
        f.aim = g.hero.x + 178.;
        g.step(DT, 0);
        assert!(g.foes[0].mad);
        assert_eq!(g.damage, 25);
        assert_eq!(g.events.iter().filter(|e| e.kind == "lightning").count(), 3);
        g.hero.inv = 0;
        g.foes[0].timer = 1;
        g.foes[0].mode = "pillar";
        g.step(DT, DASH);
        assert_eq!(g.damage, 25);
    }
}
