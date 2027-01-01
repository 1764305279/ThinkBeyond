use serde::{Deserialize, Serialize};
use std::collections::VecDeque;

pub const DAY: u32 = 7200;
pub const HOME: P = P(-73., -18.);
pub const SHOP: P = P(-365., 44.);
pub const BEACON: P = P(0., -392.);
pub const DEN: P = P(605., -390.);
pub const SPAWN: P = P(0., 14.);
pub const LURE: P = P(-30., 300.);
pub const MINE: P = P(475., 70.);
pub const FOREST: P = P(-476., -260.);
pub const NAMES: [&str; 3] = ["赤萝卜", "金南瓜", "蓝莓"];
pub const GROW: [u32; 3] = [30 * 28, 30 * 68, 30 * 110];
pub const PLACE: [&str; 7] = [
    "风铃农庄",
    "松果集市",
    "月镜湖",
    "琥珀矿坡",
    "青松林",
    "长明台",
    "暮影岭",
];
pub const DEST: [P; 7] = [SPAWN, SHOP, LURE, MINE, FOREST, BEACON, DEN];
pub const LIMIT: P = P(800., 600.);

#[derive(Debug, Default, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct P(pub f32, pub f32);
impl P {
    pub fn d(self, p: P) -> f32 {
        ((self.0 - p.0).powi(2) + (self.1 - p.1).powi(2)).sqrt()
    }
    pub fn offset(self, x: f32, y: f32) -> Self {
        P(self.0 + x, self.1 + y)
    }
    pub fn unit(self) -> P {
        let m = self.d(P::default()).max(0.0001);
        P(self.0 / m, self.1 / m)
    }
    pub fn toward(self, p: P) -> P {
        P(p.0 - self.0, p.1 - self.1).unit()
    }
    pub fn shift(self, v: P, k: f32) -> P {
        self.offset(v.0 * k, v.1 * k)
    }
    pub fn valid(self) -> bool {
        self.0.abs() <= LIMIT.0 + 80. && self.1.abs() <= LIMIT.1 + 80.
    }
    pub fn zone(self) -> usize {
        let P(x, y) = self;
        if x > 255. && y < -145. {
            6
        } else if x > 260. {
            3
        } else if y > 214. {
            2
        } else if x < -210. && y > -102. {
            1
        } else if x < -210. {
            4
        } else if y < -181. {
            5
        } else {
            0
        }
    }
    pub fn safe(self) -> bool {
        matches!(self.zone(), 0..=2)
    }
}

pub fn hash(x: i32, y: i32) -> u32 {
    let n = (x as u32)
        .wrapping_mul(374761393)
        .wrapping_add((y as u32).wrapping_mul(668265263));
    let n = (n ^ (n >> 13)).wrapping_mul(1274126177);
    n ^ (n >> 16)
}
pub fn rand(x: i32, y: i32, m: i32) -> i32 {
    (hash(x, y) % m as u32) as i32
}
pub fn river(y: i32) -> i32 {
    190 + ((y as f32 / 76.).sin() * 29.) as i32 + ((y as f32 / 29.).sin() * 7.) as i32
}
pub fn bridge(y: i32) -> bool {
    [34, -304, 356].iter().any(|h| (y - h).abs() < 17)
}
pub fn lake(x: i32, y: i32) -> bool {
    let r = x + 64;
    let v = y - 436;
    r * r * 5 + v * v * 10 < 148000 + (((x + y) as f32 / 24.).sin() * 13000.) as i32
}
pub fn water(x: i32, y: i32) -> bool {
    (x - river(y)).abs() < 29 && !bridge(y) || lake(x, y)
}
pub fn road(x: i32, y: i32) -> bool {
    let xf = x as f32;
    let yf = y as f32;
    ((y - 34 - ((xf / 55.).sin() * 5.) as i32).abs() < 13 && x > -534 && x < 577)
        || (x.abs_diff(((yf / 52.).sin() * 11.) as i32) < 12 && y > -400 && y < 343)
        || ((x + 73).abs() < 11 && y > -27 && y < 38)
        || ((y + 304 - ((xf / 29.).sin() * 4.) as i32).abs() < 9 && x > -470 && x < 615)
        || ((x - 605).abs() < 9 && y < -240 && y > -380)
        || ((x + 455).abs() < 9 && y > -305 && y < 37)
        || ((x - 468).abs() < 10 && y > -314 && y < 385)
        || ((y - 356).abs() < 11 && x > 84 && x < 480)
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub enum Kind {
    Oak,
    Pine,
    Maple,
    Rock,
    Berry,
    House,
    Stall,
    Beacon,
    Fence,
    Sign,
    Post,
    Chest,
    Fire,
    Lamp,
    Hen,
    Well,
}
use Kind::*;
#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub struct Obj {
    pub p: P,
    pub kind: Kind,
    pub cooldown: u32,
}
impl Obj {
    pub fn new(p: P, kind: Kind) -> Self {
        Self {
            p,
            kind,
            cooldown: 0,
        }
    }
    pub fn active(self) -> bool {
        self.cooldown == 0
    }
    pub fn size(self) -> (f32, f32) {
        match self.kind {
            House => (46., 31.),
            Stall => (29., 19.),
            Beacon => (21., 14.),
            Well => (12., 9.),
            Rock => (11., 8.),
            Fence => (10., 3.),
            Oak | Pine | Maple => (7., 5.),
            Lamp | Post | Sign => (4., 3.),
            Chest | Fire => (9., 6.),
            _ => (0., 0.),
        }
    }
    fn collides(self, p: P) -> bool {
        let (w, h) = self.size();
        self.active()
            && w > 0.
            && (self.p.0 - p.0).abs() < w + 4.
            && p.1 <= self.p.1 + 3.
            && p.1 > self.p.1 - h - 3.
    }
    pub fn usable(self) -> bool {
        self.active() && !matches!(self.kind, Fence | Post | Lamp)
    }
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Plot {
    pub p: P,
    pub seed: Option<usize>,
    pub growth: u32,
    pub wet: bool,
}
impl Plot {
    pub fn ripe(&self) -> bool {
        self.seed.is_some_and(|i| self.growth >= GROW[i])
    }
    pub fn label(&self, seed: usize) -> String {
        match self.seed {
            None => format!("播种{}", NAMES[seed]),
            Some(s) if self.ripe() => format!("收获{}", NAMES[s]),
            Some(_) if !self.wet => "浇水".into(),
            Some(s) => format!("{} · {} 秒", NAMES[s], (GROW[s] - self.growth).div_ceil(30)),
        }
    }
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Mob {
    pub p: P,
    pub home: P,
    pub ty: usize,
    pub hp: i32,
    pub max: i32,
    pub hit: i32,
    pub attack: i32,
    pub respawn: u32,
    pub aim: P,
}
impl Mob {
    pub fn new(home: P, ty: usize) -> Self {
        let hp = [36, 64, 88, 520][ty];
        Self {
            p: home,
            home,
            ty,
            hp,
            max: hp,
            hit: 0,
            attack: 0,
            respawn: 0,
            aim: home,
        }
    }
    pub fn reach(&self) -> f32 {
        [21., 24., 29., 52.][self.ty]
    }
    pub fn alive(&self) -> bool {
        self.hp > 0
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Game {
    pub version: u8,
    pub p: P,
    pub face: P,
    pub xp: i32,
    pub level: i32,
    pub hp: i32,
    pub energy: i32,
    pub time: u32,
    pub day: u32,
    pub gold: i32,
    pub bag: [i32; 13],
    pub seed: usize,
    pub tool: i32,
    pub plots: Vec<Plot>,
    pub objs: Vec<Obj>,
    pub mobs: Vec<Mob>,
    pub harvest: i32,
    pub kills: i32,
    pub fish: i32,
    pub quests: usize,
    pub sword: i32,
    pub coat: i32,
    pub orders: i32,
    pub sold: bool,
    pub fished: bool,
    pub peaceful: bool,
    #[serde(skip)]
    pub fx: Fx,
}
#[derive(Default, Clone)]
pub struct Fx {
    pub frame: i32,
    pub walk: i32,
    pub swing: i32,
    pub dash: i32,
    pub invul: i32,
    pub cooldown: i32,
    pub text: String,
    pub toast: i32,
    pub menu: i32,
    pub sound: i32,
    pub shake: i32,
    pub action: i32,
    pub route: VecDeque<P>,
    pub arrive: Option<Target>,
    pub particles: Vec<(P, i32, u32)>,
    pub floats: Vec<(P, i32, i32)>,
    pub fishing: i32,
    pub bobber: P,
    pub started: bool,
    pub focus: Option<P>,
}
#[derive(Clone, Copy, Debug)]
pub enum Target {
    Farm(usize),
    Object(usize),
    Enemy(usize),
    Pond(P),
    Dig(P),
}
impl Game {
    pub fn new() -> Self {
        let mut objs = vec![];
        let mut add = |p, k| objs.push(Obj::new(p, k));
        for (p, k) in [
            (HOME, House),
            (SHOP, Stall),
            (BEACON, Beacon),
            (P(29., -55.), Well),
            (P(-21., -7.), Post),
            (P(-33., 59.), Sign),
            (P(131., 20.), Post),
            (P(-134., 25.), Berry),
            (P(76., 87.), Berry),
            (P(-116., 75.), Hen),
            (P(-164., -4.), Oak),
            (P(-131., -74.), Maple),
            (P(91., -74.), Oak),
            (P(136., -55.), Maple),
            (P(139., -10.), Oak),
            (P(112., 97.), Oak),
            (P(-159., 115.), Pine),
            (P(-108., 126.), Oak),
            (P(-198., 62.), Maple),
            (P(28., 135.), Maple),
            (P(-590., -410.), Chest),
            (P(676., 294.), Chest),
            (P(-365., 454.), Chest),
            (P(118., -493.), Chest),
            (P(-424., -194.), Fire),
            (P(377., 69.), Fire),
            (P(540., -283.), Fire),
            (P(-58., 287.), Post),
            (P(248., 8.), Sign),
            (P(-399., 9.), Post),
        ] {
            add(p, k);
        }
        for (x, y, n) in [
            (-139, -5, 3),
            (-154, 60, 4),
            (-77, 92, 3),
            (45, 64, 4),
            (43, -57, 5),
            (-182, -92, 4),
        ] {
            for i in 0..n {
                add(P((x + i * 17) as f32, y as f32), Fence);
            }
        }
        for i in 0..2200 {
            let x = rand(i, 121, 1660) - 830;
            let y = rand(i, 33, 1260) - 630;
            let p = P(x as f32, y as f32);
            if x.abs() < 165 && y.abs() < 120
                || water(x, y)
                || road(x, y)
                || (x - river(y)).abs() < 40
                || DEST.iter().any(|q| p.d(*q) < 55.)
                || objs.iter().any(|o| o.p.d(p) < 36.)
            {
                continue;
            }
            let j = rand(i, 323, 10);
            let k = match p.zone() {
                3 => {
                    if j < 6 {
                        Rock
                    } else if j == 6 {
                        Berry
                    } else {
                        Maple
                    }
                }
                4 => {
                    if j < 6 {
                        Pine
                    } else if j < 8 {
                        Berry
                    } else {
                        Oak
                    }
                }
                6 => {
                    if j < 5 {
                        Pine
                    } else if j < 8 {
                        Rock
                    } else {
                        Maple
                    }
                }
                _ => [Oak, Oak, Oak, Pine, Maple, Maple, Rock, Berry, Berry, Pine][j as usize],
            };
            objs.push(Obj::new(p, k));
        }
        let mut plots = vec![];
        for i in 0..12 {
            let seed = match i {
                0 | 3 | 5 | 9 => Some(0),
                2 | 8 => Some(1),
                1 => Some(2),
                _ => None,
            };
            let growth = match i {
                0 | 5 | 9 => 900,
                2 => 2100,
                1 => 3330,
                8 => 800,
                _ => 0,
            };
            plots.push(Plot {
                p: P(35. + 22. * (i % 4) as f32, -32. + 22. * (i / 4) as f32),
                seed,
                growth,
                wet: growth > 0,
            });
        }
        let mut mobs = vec![];
        for (x, y, k) in [
            (294, 36, 0),
            (348, 14, 0),
            (436, 85, 1),
            (535, 5, 1),
            (450, 183, 1),
            (655, 150, 1),
            (-252, -126, 0),
            (-384, -193, 0),
            (-490, -226, 2),
            (-543, -304, 0),
            (-410, -382, 2),
            (-592, -422, 2),
            (-24, -222, 0),
            (61, -280, 0),
            (-59, -367, 2),
            (87, -451, 2),
            (308, -303, 1),
            (404, -285, 2),
            (481, -381, 2),
            (699, -437, 2),
        ] {
            let mut p = P(x as f32, y as f32);
            while objs.iter().any(|o| o.collides(p)) {
                p = p.offset(3., 4.)
            }
            mobs.push(Mob::new(p, k));
        }
        Self {
            version: 1,
            p: SPAWN,
            face: P(0., 1.),
            xp: 0,
            level: 1,
            hp: 100,
            energy: 100,
            time: 0,
            day: 1,
            gold: 120,
            bag: [10, 4, 2, 0, 0, 0, 3, 2, 0, 0, 0, 3, 0],
            seed: 0,
            tool: 0,
            plots,
            objs,
            mobs,
            harvest: 0,
            kills: 0,
            fish: 0,
            quests: 0,
            sword: 0,
            coat: 0,
            orders: 0,
            sold: false,
            fished: false,
            peaceful: false,
            fx: Fx::default(),
        }
    }
    pub fn ok(&self) -> bool {
        self.version == 1
            && self.p.valid()
            && self.face.valid()
            && self.time < DAY
            && (1..1000000).contains(&self.day)
            && self.seed < 3
            && (0..=7).contains(&self.tool)
            && self.quests <= 5
            && (1..=999).contains(&self.level)
            && (1..=100000).contains(&self.hp)
            && (0..=100).contains(&self.energy)
            && (0..=8).contains(&self.sword)
            && (0..=8).contains(&self.coat)
            && self
                .bag
                .iter()
                .chain([
                    &self.gold,
                    &self.xp,
                    &self.orders,
                    &self.kills,
                    &self.harvest,
                    &self.fish,
                ])
                .all(|v| (0..1000000000).contains(v))
            && self.plots.len() <= 128
            && self
                .plots
                .iter()
                .all(|a| a.seed.is_none_or(|i| i < 3) && a.growth < 10000 && a.p.valid())
            && self.objs.len() < 2500
            && self.objs.iter().all(|o| o.p.valid())
            && self.mobs.len() < 100
            && self.mobs.iter().all(|m| {
                m.ty <= 3
                    && m.max > 0
                    && m.max <= 10000
                    && m.hp <= m.max
                    && m.hp >= 0
                    && m.hit.abs_diff(0) < 1000
                    && m.attack.abs_diff(0) < 1000
                    && m.p.valid()
                    && m.aim.valid()
                    && m.home.valid()
            })
    }
    pub fn clear(&self, p: P) -> bool {
        p.0.abs() <= LIMIT.0
            && p.1.abs() <= LIMIT.1
            && !water(p.0 as i32, p.1 as i32)
            && !self
                .objs
                .iter()
                .any(|o| (o.p.0 - p.0).abs() < 52. && o.collides(p))
    }
    pub fn position(&self, t: Target) -> P {
        match t {
            Target::Farm(i) => self.plots[i].p,
            Target::Object(i) => self.objs[i].p,
            Target::Enemy(i) => self.mobs[i].p,
            Target::Pond(p) | Target::Dig(p) => p,
        }
    }
    pub fn at(&self, p: P) -> Option<Target> {
        for (i, m) in self.mobs.iter().enumerate() {
            if m.alive() && m.p.offset(0., -10.).d(p) < if m.ty == 3 { 34. } else { 17. } {
                return Some(Target::Enemy(i));
            }
        }
        if let Some(i) = self.plots.iter().position(|a| a.p.d(p) < 14.) {
            return Some(Target::Farm(i));
        }
        let obj = self
            .objs
            .iter()
            .enumerate()
            .filter(|(_, o)| {
                let (w, h) = o.size();
                let (x, y) = match o.kind {
                    Oak | Pine | Maple => (21., 51.),
                    Berry | Hen => (13., 18.),
                    House | Stall | Beacon => (w, h + 28.),
                    _ => (w.max(11.), h + 13.),
                };
                o.usable() && (p.0 - o.p.0).abs() < x && p.1 >= o.p.1 - y && p.1 < o.p.1 + 6.
            })
            .max_by_key(|(_, o)| o.p.1 as i32);
        if let Some((i, _)) = obj {
            return Some(Target::Object(i));
        }
        if water(p.0 as i32, p.1 as i32) {
            return Some(Target::Pond(p));
        }
        if self.tool == 1 {
            return Some(Target::Dig(p));
        }
        None
    }
    // Eight-pixel navigation cells keep the bridges and paths walkable on touch screens.
    pub fn travel(&mut self, dest: P, target: Option<Target>) {
        self.stop();
        let reach = match target {
            None => 8.,
            Some(Target::Dig(_)) => 24.,
            Some(Target::Enemy(_)) => 33.,
            _ => 26.,
        };
        if self.p.d(dest) <= reach
            && let Some(t) = target
        {
            self.use_target(t);
            return;
        }
        const W: usize = 201;
        const H: usize = 151;
        let index = |P(x, y): P| {
            ((x / 8.).round() as i32 + 100).clamp(0, 200) as usize
                + W * ((y / 8.).round() as i32 + 75).clamp(0, 150) as usize
        };
        let pos = |i: usize| P((i % W) as f32 * 8. - 800., (i / W) as f32 * 8. - 600.);
        let start = index(self.p);
        let mut prev = vec![usize::MAX; W * H];
        prev[start] = start;
        let mut q = VecDeque::from([start]);
        let mut best = start;
        let mut near = pos(start).d(dest);
        let mut open = vec![0i8; W * H];
        while let Some(i) = q.pop_front() {
            let a = pos(i);
            let dist = a.d(dest);
            if dist < near {
                near = dist;
                best = i;
            }
            if dist <= reach {
                best = i;
                break;
            }
            for (dx, dy) in [
                (0, 8),
                (0, -8),
                (8, 0),
                (-8, 0),
                (8, 8),
                (-8, 8),
                (-8, -8),
                (8, -8),
            ] {
                let b = a.offset(dx as f32, dy as f32);
                let j = index(b);
                if prev[j] != usize::MAX {
                    continue;
                }
                if open[j] == 0 {
                    open[j] = if self.clear(b) { 1 } else { -1 };
                }
                if open[j] < 0
                    || !self.clear(P((a.0 + b.0) / 2., (a.1 + b.1) / 2.))
                    || (dx != 0
                        && dy != 0
                        && (!self.clear(P(a.0, b.1)) || !self.clear(P(b.0, a.1))))
                {
                    continue;
                }
                prev[j] = i;
                q.push_back(j);
            }
        }
        while best != start {
            self.fx.route.push_front(pos(best));
            best = prev[best];
        }
        self.fx.arrive = target;
        self.fx.focus = Some(dest);
    }
    pub fn stop(&mut self) {
        self.fx.route.clear();
        self.fx.arrive = None;
        self.fx.focus = None;
        self.fx.fishing = 0;
    }
}
impl Default for Game {
    fn default() -> Self {
        Self::new()
    }
}
