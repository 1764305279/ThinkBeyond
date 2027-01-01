//! A battle is a deterministic sequence of commands and 30 Hz ticks.
//! Coordinates use the same 1280 x 720 artboard as the ground painting.
use serde::Serialize;

pub type Point = [f32; 2];
pub const PRICE: [i32; 4] = [70, 90, 110, 80];
pub const REACH: [f32; 4] = [182., 154., 207., 149.];
pub const SKILL_CD: [u32; 2] = [540, 690];
pub const NAMES: [&str; 4] = ["嘴替鸭", "摆烂豚", "键盘喵", "保安鸡"];
pub const LEVELS: [&str; 3] = ["摸鱼溪谷", "奶茶沙洲", "晚霞打卡口"];
pub const PLANS: [[&str; 6]; 3] = [
    [
        "00000000",
        "0100100110",
        "200200210021",
        "11110303001110",
        "20221003321120",
        "201203502310",
    ],
    [
        "110001001101",
        "0020020022111",
        "31103031101130",
        "22102211202222",
        "1031131313202211",
        "2203125013321200",
    ],
    [
        "02111102110200",
        "311031111303103",
        "202210220222120",
        "3311312213031210",
        "221113301222111222",
        "23203501123231322",
    ],
];
const PATHS: [&[Point]; 3] = [
    &[
        [27., 236.],
        [290., 236.],
        [290., 484.],
        [606., 484.],
        [606., 174.],
        [904., 174.],
        [904., 445.],
        [1160., 445.],
    ],
    &[
        [27., 445.],
        [211., 445.],
        [211., 172.],
        [508., 172.],
        [508., 493.],
        [820., 493.],
        [820., 235.],
        [1160., 235.],
    ],
    &[
        [27., 195.],
        [360., 195.],
        [360., 387.],
        [161., 387.],
        [161., 538.],
        [678., 538.],
        [678., 165.],
        [957., 165.],
        [957., 405.],
        [1160., 405.],
    ],
];
const PLOTS: [[Point; 8]; 3] = [
    [
        [168., 357.],
        [411., 301.],
        [462., 589.],
        [477., 164.],
        [736., 326.],
        [765., 488.],
        [1023., 236.],
        [1051., 558.],
    ],
    [
        [95., 289.],
        [338., 307.],
        [375., 505.],
        [628., 179.],
        [651., 368.],
        [688., 591.],
        [949., 386.],
        [1059., 483.],
    ],
    [
        [203., 298.],
        [479., 192.],
        [466., 422.],
        [60., 474.],
        [549., 302.],
        [804., 294.],
        [851., 482.],
        [1081., 241.],
    ],
];
pub fn dist(a: Point, b: Point) -> f32 {
    (a[0] - b[0]).hypot(a[1] - b[1])
}
fn mix(a: Point, b: Point, t: f32) -> Point {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}
#[derive(Clone, Debug)]
pub struct Road {
    pub points: Vec<Point>,
    pub length: f32,
}
impl Road {
    fn new(level: usize) -> Self {
        let anchors = PATHS[level];
        let mut points = vec![anchors[0]];
        for w in anchors.windows(3) {
            let from = mix(w[1], w[0], 70. / dist(w[0], w[1]));
            let to = mix(w[1], w[2], 70. / dist(w[1], w[2]));
            for i in 0..=12 {
                let t = i as f32 / 12.;
                points.push(mix(mix(from, w[1], t), mix(w[1], to, t), t));
            }
        }
        points.push(*anchors.last().unwrap());
        let length = points.windows(2).map(|w| dist(w[0], w[1])).sum();
        Self { points, length }
    }
    pub fn at(&self, mut d: f32) -> Point {
        for w in self.points.windows(2) {
            let len = dist(w[0], w[1]);
            if d <= len {
                return mix(w[0], w[1], d / len);
            }
            d -= len;
        }
        *self.points.last().unwrap()
    }
    pub fn rally(&self, p: Point) -> Point {
        (0..=(self.length / 5.) as usize)
            .map(|i| self.at(i as f32 * 5.))
            .min_by_key(|&q| dist(p, q) as u32)
            .unwrap()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum Phase {
    Ready,
    Fight,
    Won,
    Lost,
}
#[derive(Debug, Clone, Copy, Serialize)]
pub struct Tower {
    pub kind: usize,
    pub rank: u32,
    pub paid: i32,
    pub wait: u32,
    pub direction: f32,
    pub kick: u32,
    pub rally: Point,
    pub stamina: u32,
    pub rest: u32,
}
impl Tower {
    pub fn reach(&self) -> f32 {
        REACH[self.kind] + (self.rank - 1) as f32 * 15.
    }
    pub fn upgrade(&self) -> i32 {
        PRICE[self.kind] + self.rank as i32 * 35
    }
    pub fn refund(&self) -> i32 {
        self.paid * 3 / 4
    }
    pub fn endurance(&self) -> u32 {
        100 + self.rank * 52
    }
}
#[derive(Debug, Clone)]
pub struct Enemy {
    pub id: u32,
    pub kind: usize,
    pub hp: i32,
    pub max: i32,
    pub d: f32,
    pub pos: Point,
    pub slow: u32,
    pub flash: u32,
    pub stopped: bool,
}
#[derive(Debug, Clone, Serialize)]
pub struct Effect {
    pub kind: usize,
    pub a: Point,
    pub b: Point,
    pub age: u32,
    pub life: u32,
    pub value: i32,
}
#[derive(Debug, Clone)]
pub struct Game {
    pub level: usize,
    pub phase: Phase,
    pub wave: usize,
    pub tick: u32,
    pub coins: i32,
    pub life: i32,
    pub killed: u32,
    pub skills: [u32; 2],
    pub freeze: u32,
    pub road: Road,
    pub plots: [Point; 8],
    pub towers: [Option<Tower>; 8],
    pub enemies: Vec<Enemy>,
    pub fx: Vec<Effect>,
    pub pending: usize,
    spawn: u32,
    serial: u32,
    pub speed: u32,
    pub paused: bool,
    pub sounds: u32,
    pub selected: Option<usize>,
    pub purchase: Option<usize>,
    pub aiming: bool,
    pub notice: (&'static str, u32),
}
impl Game {
    pub fn new(level: usize) -> Self {
        let level = level.min(2);
        Self {
            level,
            phase: Phase::Ready,
            wave: 0,
            tick: 0,
            coins: [270, 300, 325][level],
            life: 10,
            killed: 0,
            skills: [0; 2],
            freeze: 0,
            road: Road::new(level),
            plots: PLOTS[level],
            towers: [None; 8],
            enemies: vec![],
            fx: vec![],
            pending: 0,
            spawn: 0,
            serial: 0,
            speed: 1,
            paused: false,
            sounds: 0,
            selected: None,
            purchase: None,
            aiming: false,
            notice: ("", 0),
        }
    }
    pub fn stars(&self) -> u8 {
        if self.phase != Phase::Won {
            0
        } else if self.life == 10 {
            3
        } else if self.life >= 6 {
            2
        } else {
            1
        }
    }
    pub fn finished(&self) -> bool {
        matches!(self.phase, Phase::Won | Phase::Lost)
    }
    pub fn idle(&self) -> bool {
        self.paused || self.finished()
    }
    pub fn plan(&self) -> &'static str {
        PLANS[self.level][self.wave.min(5)]
    }
    pub fn clear(&mut self) {
        self.selected = None;
        self.purchase = None;
        self.aiming = false;
        self.notice = ("", 0);
    }
    fn warn(&mut self, msg: &'static str) {
        self.notice = (msg, 65);
        self.sounds |= 1 << 8
    }
    fn effect(&mut self, kind: usize, a: Point, b: Point, life: u32, value: i32) {
        self.fx.push(Effect {
            kind,
            a,
            b,
            age: 0,
            life,
            value,
        })
    }
    /// Actions are sent as intentions only. Costs, legality and target selection live here.
    pub fn action(&mut self, code: u32, index: usize, p: Point) {
        if self.finished() {
            return;
        }
        if code == 8 {
            self.paused = !self.paused;
            return;
        }
        if self.paused {
            return;
        }
        self.notice = ("", 0);
        match code {
            0 => self.clear(),
            1 if index < 8 => {
                self.aiming = false;
                if self.towers[index].is_none()
                    && let Some(kind) = self.purchase
                {
                    self.build(index, kind);
                    return;
                }
                self.purchase = None;
                self.selected = if self.selected == Some(index) {
                    None
                } else {
                    Some(index)
                };
            }
            2 if index < 4 => {
                self.aiming = false;
                if let Some(i) = self.selected
                    && self.towers[i].is_none()
                {
                    self.build(i, index);
                    return;
                }
                self.selected = None;
                self.purchase = if self.purchase == Some(index) {
                    None
                } else {
                    Some(index)
                };
            }
            3 | 4 => {
                let Some(i) = self.selected else { return };
                let Some(mut t) = self.towers[i] else { return };
                if code == 3 {
                    if t.rank >= 3 {
                        return;
                    }
                    if self.coins < t.upgrade() {
                        self.warn("摸鱼币不够啦");
                        return;
                    }
                    self.coins -= t.upgrade();
                    t.paid += t.upgrade();
                    t.rank += 1;
                    t.stamina = t.endurance();
                    t.rest = 0;
                    self.towers[i] = Some(t);
                } else {
                    self.coins += t.refund();
                    self.towers[i] = None;
                    self.clear()
                }
                self.effect(6, self.plots[i], self.plots[i], 12, 0);
                self.sounds |= 1;
            }
            5 if self.phase == Phase::Ready => {
                self.clear();
                self.phase = Phase::Fight;
                self.spawn = 0;
                self.pending = self.plan().len();
                self.wave += 1;
                self.sounds |= 2;
            }
            6 if self.phase == Phase::Fight && index < 2 && self.skills[index] == 0 => {
                let aiming = self.aiming;
                self.clear();
                if index == 0 {
                    self.aiming = !aiming;
                } else {
                    self.skills[1] = SKILL_CD[1];
                    self.freeze = 106;
                    self.sounds |= 1 << 7;
                }
            }
            7 if self.aiming && p[0] >= 0. && p[0] <= 1280. && p[1] >= 0. && p[1] <= 720. => {
                self.clear();
                self.skills[0] = SKILL_CD[0];
                self.sounds |= 1 << 6;
                self.effect(4, p, p, 21, 0);
                for e in &mut self.enemies {
                    if dist(e.pos, p) <= 137. {
                        e.hp -= 148;
                        e.flash = 6
                    }
                }
                self.reap();
            }
            9 => self.speed = if self.speed == 1 { 2 } else { 1 },
            _ => {}
        }
    }
    fn build(&mut self, i: usize, kind: usize) {
        if self.coins < PRICE[kind] {
            self.warn("摸鱼币不够啦");
            return;
        }
        self.coins -= PRICE[kind];
        self.towers[i] = Some(Tower {
            kind,
            rank: 1,
            paid: PRICE[kind],
            wait: 0,
            direction: 0.,
            kick: 0,
            rally: self.road.rally(self.plots[i]),
            stamina: 152,
            rest: 0,
        });
        self.clear();
        self.effect(6, self.plots[i], self.plots[i], 14, 0);
        self.sounds |= 1;
    }
    fn arrive(&mut self) {
        if self.pending == 0 {
            return;
        }
        if self.spawn > 0 {
            self.spawn -= 1;
            return;
        }
        let plan = PLANS[self.level][self.wave - 1].as_bytes();
        let k = (plan[plan.len() - self.pending] - b'0') as usize;
        self.pending -= 1;
        self.serial += 1;
        self.spawn = if k == 5 {
            40
        } else {
            24 - (self.wave as u32) * 2
        };
        let hp = ([36, 25, 99, 43, 0, 510][k]
            * (100 + (self.wave as i32 - 1) * 13 + self.level as i32 * 33))
            / 100;
        self.enemies.push(Enemy {
            id: self.serial,
            kind: k,
            hp,
            max: hp,
            d: 0.,
            pos: self.road.points[0],
            slow: 0,
            flash: 0,
            stopped: false,
        });
    }
    fn combat(&mut self) {
        for i in 0..self.towers.len() {
            let Some(mut t) = self.towers[i] else {
                continue;
            };
            let p = self.plots[i];
            t.wait = t.wait.saturating_sub(1);
            t.kick = t.kick.saturating_sub(1);
            if t.rest > 0 {
                t.rest -= 1;
                if t.rest == 0 {
                    t.stamina = t.endurance();
                }
            }
            let melee = t.kind == 3;
            let origin = if melee { t.rally } else { p };
            let reach = if melee { 49. } else { t.reach() };
            let candidate = self
                .enemies
                .iter()
                .enumerate()
                .filter(|(_, e)| {
                    e.hp > 0
                        && (!melee || (e.kind != 3 && t.rest == 0))
                        && dist(origin, e.pos) <= reach
                })
                .max_by(|(_, a), (_, b)| a.d.total_cmp(&b.d))
                .map(|(idx, _)| idx);
            if let Some(idx) = candidate {
                let enemy = &mut self.enemies[idx];
                let aim = enemy.pos;
                t.direction = ((aim[0] - origin[0]) / reach).clamp(-1., 1.);
                if melee {
                    enemy.stopped = true;
                    if self.freeze == 0 {
                        t.stamina = t
                            .stamina
                            .saturating_sub(if enemy.kind == 5 { 5 } else { 1 });
                        if t.stamina == 0 {
                            t.rest = 125;
                        }
                    }
                }
                if t.wait == 0 {
                    t.wait = [11, 31, 47, 17][t.kind] - (t.rank - 1) * 2;
                    t.kick = 7;
                    let damage = [10, 10, 32, 15][t.kind] * [0, 10, 17, 26][t.rank as usize] / 10;
                    for (j, e) in self.enemies.iter_mut().enumerate() {
                        if j != idx
                            && (t.kind == 0
                                || melee
                                || dist(e.pos, aim) > [0., 62., 82., 0.][t.kind])
                        {
                            continue;
                        }
                        e.hp -= if e.kind == 2 && t.kind == 0 {
                            damage / 2
                        } else {
                            damage
                        };
                        e.flash = 4;
                        if t.kind == 1 {
                            e.slow = 55 + t.rank * 7
                        }
                    }
                    self.effect(t.kind, origin, aim, 8, 0);
                    self.sounds |= 1 << (2 + t.kind);
                }
            }
            self.towers[i] = Some(t)
        }
    }
    fn reap(&mut self) {
        let fx = &mut self.fx;
        self.enemies.retain(|e| {
            if e.hp > 0 {
                return true;
            }
            let pay = [9, 7, 15, 10, 0, 90][e.kind];
            self.coins += pay;
            self.killed += 1;
            fx.push(Effect {
                kind: 5,
                a: e.pos,
                b: e.pos,
                age: 0,
                life: 19,
                value: pay,
            });
            false
        });
    }
    pub fn step(&mut self) {
        if self.idle() {
            return;
        }
        self.tick += 1;
        self.notice.1 = self.notice.1.saturating_sub(1);
        self.fx.retain_mut(|f| {
            f.age += 1;
            f.age < f.life
        });
        if self.phase == Phase::Ready {
            return;
        }
        self.arrive();
        for e in &mut self.enemies {
            e.stopped = false;
            e.flash = e.flash.saturating_sub(1);
            e.slow = e.slow.saturating_sub(1);
        }
        self.combat();
        self.reap();
        for e in &mut self.enemies {
            if self.freeze == 0 && !e.stopped {
                let speed = [64., 110., 47., 85., 0., 40.][e.kind];
                e.d += speed / 30. * if e.slow > 0 { 0.47 } else { 1. };
                e.pos = self.road.at(e.d);
            }
            if e.d >= self.road.length {
                self.life = (self.life - [1, 1, 2, 1, 0, 10][e.kind]).max(0);
                self.sounds |= 1 << 8;
                self.fx.push(Effect {
                    kind: 7,
                    a: e.pos,
                    b: e.pos,
                    age: 0,
                    life: 22,
                    value: 0,
                })
            }
        }
        self.enemies.retain(|e| e.d < self.road.length);
        for time in &mut self.skills {
            *time = time.saturating_sub(1)
        }
        self.freeze = self.freeze.saturating_sub(1);
        if self.life == 0 {
            self.phase = Phase::Lost;
            self.clear();
            self.sounds |= 1 << 10;
        } else if self.enemies.is_empty() && self.pending == 0 {
            self.clear();
            self.freeze = 0;
            if self.wave == 6 {
                self.phase = Phase::Won;
                self.sounds |= 1 << 9
            } else {
                self.phase = Phase::Ready;
                self.coins += 40;
                self.sounds |= 1;
                for t in self.towers.iter_mut().flatten() {
                    t.wait = 0;
                    t.kick = 0;
                    t.rest = 0;
                    t.stamina = t.endurance();
                }
            }
        }
    }
}
