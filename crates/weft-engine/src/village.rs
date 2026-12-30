//! A tiny food feud. Only permanent village data is saved. Each raid owns a
//! separate copy of the buildings and consumes its own deployment allowance.
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

pub const SITES: [(f32, f32); 11] = [
    (0., -0.9),
    (-5.45, -2.05),
    (5.35, -2.15),
    (-7., 3.1),
    (6.9, 3.0),
    (3., 4.5),
    (-3., 4.5),
    (-3.1, -5.7),
    (3.1, -5.7),
    (-8.7, -5.),
    (8.7, -5.),
];
const TYPES: [usize; 9] = [0, 1, 2, 3, 4, 5, 4, 5, 2];
const MAX: u32 = 999999;
const STEP: f32 = 1. / 30.;
const HP: [f32; 6] = [950., 335., 335., 440., 460., 380.];
const UNIT_HP: [f32; 7] = [175., 350., 118., 135., 142., 455., 95.];
const SPEED: [f32; 7] = [2.55, 1.65, 1.95, 2.15, 1.85, 1.4, 1.7];
const REACH: [f32; 7] = [0.62, 0.68, 3.9, 4.3, 0.68, 0.85, 3.3];
const POWER: [f32; 7] = [35., 46., 37., 30., 25., 50., 22.];
const DELAY: [f32; 7] = [0.62, 1.1, 1.05, 1., 0.92, 1.23, 1.1];

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Save {
    gold: u32,
    rice: u32,
    stock: [u32; 2],
    built: [u8; 9],
    slots: [usize; 9],
    army: [u8; 4],
    stars: [u8; 12],
    quests: [u8; 5],
}
impl Default for Save {
    fn default() -> Self {
        Self {
            gold: 1280,
            rice: 860,
            stock: [120, 95],
            built: [1, 1, 1, 1, 1, 1, 0, 0, 0],
            slots: [0, 1, 2, 3, 4, 5, 6, 7, 8],
            army: [3, 2, 2, 1],
            stars: [0; 12],
            quests: [0; 5],
        }
    }
}
impl Save {
    fn valid(&self) -> bool {
        self.slots.iter().copied().collect::<BTreeSet<_>>().len() == 9
            && self.slots.iter().all(|&s| s < SITES.len())
            && self
                .built
                .iter()
                .enumerate()
                .all(|(i, &n)| n <= 5 && (i >= 6 || n >= 1))
            && self.stars.iter().all(|&s| s <= 3)
            && self.quests.iter().all(|&q| q <= 2)
            && self.gold <= MAX
            && self.rice <= MAX
            && self.stock.iter().all(|&n| n <= 5000)
            && self.army.iter().all(|&n| (1..=10).contains(&n))
            && self.size() <= self.capacity()
    }
    fn capacity(&self) -> u32 {
        7 + 3 * u32::from(self.built[3])
    }
    fn size(&self) -> u32 {
        self.army.iter().map(|&n| n as u32).sum()
    }
    fn cost(&self, i: usize) -> u32 {
        let l = self.built[i] as u32;
        if l == 0 {
            return [510, 460, 320][i - 6];
        }
        [470, 160, 160, 280, 215, 195][TYPES[i]] * l
    }
    fn price(&self, i: usize) -> u32 {
        [65, 130, 100, 115][i] * self.army[i] as u32
    }
    fn reward(&mut self, g: u32, r: u32) {
        self.gold = MAX.min(self.gold + g);
        self.rice = MAX.min(self.rice + r);
    }
    fn achieve(&mut self, i: usize) {
        self.quests[i] = self.quests[i].max(1);
    }
    fn income(&mut self, seconds: u32) {
        let rates = self.rates();
        for (v, rate) in self.stock.iter_mut().zip(rates) {
            *v = (*v + seconds.min(3600) * rate).min(rate * 120);
        }
    }
    fn rates(&self) -> [u32; 2] {
        [
            2 + self.built[1] as u32 * 2,
            2 + (self.built[2] + self.built[8]) as u32 * 2,
        ]
    }
    fn unlocked(&self, i: usize) -> bool {
        i < 12 && (i.is_multiple_of(6) || self.stars[i - 1] > 0)
    }
}

#[derive(Deserialize, Debug)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Action {
    Income { seconds: u32 },
    Collect,
    Build { i: usize },
    Move { i: usize, site: usize },
    Recruit { i: usize },
    Claim { i: usize },
    Start { stage: usize, seed: u32 },
    Deploy { kind: usize, x: f32, z: f32 },
    Rush,
    Rage,
    Time { dt: f32 },
    Leave,
    Finish,
}
#[derive(Serialize, Debug, Clone, Copy)]
struct Body {
    x: f32,
    z: f32,
    hp: f32,
    max: f32,
    kind: usize,
    cool: f32,
    face: f32,
    hit: f32,
    act: f32,
    id: u32,
}
impl Body {
    fn new(x: f32, z: f32, max: f32, kind: usize, id: u32) -> Self {
        Self {
            x,
            z,
            hp: max,
            max,
            kind,
            cool: 0.,
            face: 0.,
            hit: 0.,
            act: 0.,
            id,
        }
    }
    fn distance(&self, b: &Body) -> f32 {
        (self.x - b.x).hypot(self.z - b.z)
    }
    fn tick(&mut self) {
        self.cool = (self.cool - STEP).max(0.);
        self.act = (self.act - STEP).max(0.);
        self.hit = (self.hit - STEP).max(0.);
    }
    fn hurt(&mut self, damage: f32) {
        self.hp = (self.hp - damage).max(0.);
        self.hit = 0.16;
    }
    fn tower(&self) -> bool {
        self.kind == 4 || self.kind == 5
    }
}
#[derive(Serialize, Debug)]
struct Shot {
    x: f32,
    z: f32,
    tx: f32,
    tz: f32,
    kind: usize,
}
#[derive(Serialize, Debug)]
struct Battle {
    stage: usize,
    defense: bool,
    left: f32,
    elapsed: f32,
    wave: u32,
    pool: [u8; 4],
    rage: f32,
    used: bool,
    finished: bool,
    stars: u8,
    gold: u32,
    rice: u32,
    bases: Vec<Body>,
    units: Vec<Body>,
    shots: Vec<Shot>,
    #[serde(skip)]
    seed: u32,
    #[serde(skip)]
    serial: u32,
    #[serde(skip)]
    power: f32,
    #[serde(skip)]
    armor: f32,
}
impl Battle {
    fn new(save: &Save, stage: usize, seed: u32) -> Self {
        let defense = stage >= 6;
        let mut b = Self {
            stage,
            defense,
            left: 60.,
            elapsed: 0.,
            wave: 0,
            pool: save.army,
            rage: 0.,
            used: false,
            finished: false,
            stars: 0,
            gold: 0,
            rice: 0,
            bases: vec![],
            units: vec![],
            shots: vec![],
            seed,
            serial: 20,
            power: 1. + 0.14 * (save.built[0] - 1) as f32,
            armor: 1. + 0.17 * (stage % 6) as f32,
        };
        let layouts = [
            [0, 1, 2, 3, 4, 5, 6, 7, 8],
            [0, 2, 5, 1, 6, 3, 4, 8, 7],
            [0, 3, 4, 2, 7, 6, 5, 8, 1],
            [0, 7, 8, 5, 3, 2, 4, 6, 1],
            [0, 1, 6, 8, 4, 7, 3, 2, 5],
            [0, 3, 4, 7, 1, 2, 6, 5, 8],
        ];
        for (i, &kind) in TYPES.iter().enumerate() {
            if (defense && save.built[i] == 0) || (!defense && i >= [5, 6, 7, 8, 8, 9][stage]) {
                continue;
            }
            let (x, z) = SITES[if defense {
                save.slots[i]
            } else {
                layouts[stage][i]
            }];
            let level = if defense {
                1. + 0.4 * (save.built[i] - 1) as f32
            } else {
                b.armor * 1.42
            };
            b.bases
                .push(Body::new(x, z, HP[kind] * level, kind, i as u32));
        }
        if !defense {
            for n in 0..stage + 2 {
                let (x, z) = SITES[(n + 3) % 7];
                let k = if n == 0 && stage >= 2 {
                    5
                } else if n % 3 == 2 {
                    6
                } else {
                    4
                };
                b.spawn(k, x, z + 1.);
            }
        }
        b
    }
    fn random(&mut self) -> f32 {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        (self.seed >> 8) as f32 / 16777216.
    }
    fn spawn(&mut self, k: usize, x: f32, z: f32) {
        self.serial += 1;
        let hp = UNIT_HP[k] * if k >= 4 { self.armor } else { self.power };
        let mut u = Body::new(x, z, hp, k, self.serial);
        u.cool = self.random() * 0.35;
        self.units.push(u);
    }
    fn deploy(&mut self, k: usize, x: f32, z: f32) -> Result<(), String> {
        if k >= 4 || self.pool[k] == 0 {
            return Err("这队已经全上了".into());
        }
        if !x.is_finite()
            || !z.is_finite()
            || x.abs() > 12.
            || z.abs() > 9.
            || (!self.defense && x.abs() < 9.5 && z.abs() < 6.7)
        {
            return Err("请点亮色边线外的草地".into());
        }
        self.pool[k] -= 1;
        self.spawn(k, x, z);
        Ok(())
    }
    fn rush(&mut self) {
        for k in [1, 0, 2, 3] {
            while self.pool[k] > 0 {
                let x = (self.random() - 0.5) * 5.;
                let z = if self.defense { 1.5 } else { 7.2 };
                self.deploy(k, x, z + (k as f32) * 0.4).unwrap();
            }
        }
    }
    fn damage(&self, k: usize) -> f32 {
        POWER[k]
            * if k >= 4 {
                self.armor
            } else if self.rage > 0. {
                self.power * 1.85
            } else {
                self.power
            }
    }
    fn shot(&mut self, a: Body, b: Body, kind: usize) {
        self.shots.push(Shot {
            x: a.x,
            z: a.z,
            tx: b.x,
            tz: b.z,
            kind,
        });
    }
    fn towers(&mut self) {
        for i in 0..self.bases.len() {
            self.bases[i].tick();
            let base = self.bases[i];
            if !base.tower() || base.hp <= 0. || base.cool > 0. {
                continue;
            }
            let cannon = base.kind == 4;
            let range = if cannon { 6.2 } else { 7.6 };
            let Some((j, _)) = self
                .units
                .iter()
                .enumerate()
                .filter(|(_, u)| u.hp > 0. && (u.kind >= 4) == self.defense)
                .map(|(j, u)| (j, base.distance(u)))
                .filter(|&(_, d)| d <= range)
                .min_by(|a, b| a.1.total_cmp(&b.1))
            else {
                continue;
            };
            let u = self.units[j];
            self.bases[i].face = (u.x - base.x).atan2(u.z - base.z);
            self.bases[i].cool = if cannon { 1.58 } else { 0.84 };
            self.bases[i].act = 0.24;
            self.shot(base, u, if cannon { 7 } else { 8 });
            let damage = (if cannon { 40. } else { 19. }) * base.max / HP[base.kind]
                * if self.defense { 1. } else { 0.62 };
            for v in &mut self.units {
                if (v.kind >= 4) == self.defense && v.hp > 0. {
                    if v.id == u.id {
                        v.hurt(damage);
                    } else if cannon && v.distance(&u) < 1.35 {
                        v.hurt(damage * 0.38);
                    }
                }
            }
        }
    }
    fn unit(&mut self, i: usize) {
        let mut a = self.units[i];
        if a.hp <= 0. {
            return;
        }
        a.tick();
        let k = a.kind;
        let friendly = k < 4;
        let siege = friendly != self.defense;
        let heal = k == 3;
        // Healers follow the vanguard when everyone is healthy. A lone healer
        // can still fight. Demolition dogs prefer turrets over production huts.
        let patient = heal && self.units.iter().any(|u| u.kind < 3 && u.hp > 0.);
        let mut best = None;
        let mut score = f32::INFINITY;
        for (j, b) in self.units.iter().enumerate() {
            if b.hp <= 0.
                || if patient {
                    b.kind >= 3
                } else {
                    (b.kind < 4) == friendly
                }
            {
                continue;
            }
            let d = a.distance(b);
            if !patient && siege && d > 5. {
                continue;
            }
            let priority = if patient {
                d + if b.hp == b.max {
                    30.
                } else {
                    10. * b.hp / b.max
                }
            } else {
                d - 1.7
            };
            if priority < score {
                score = priority;
                best = Some((j, false, *b));
            }
        }
        if siege && !patient {
            for (j, b) in self.bases.iter().enumerate() {
                if b.hp <= 0. {
                    continue;
                }
                let d = a.distance(b) - if k == 1 && b.tower() { 4.5 } else { 1. };
                if d < score {
                    score = d;
                    best = Some((j, true, *b));
                }
            }
        }
        if let Some((j, building, b)) = best {
            let distance = a.distance(&b);
            let reach = REACH[k]
                + if building {
                    if b.kind == 0 { 1.65 } else { 1.15 }
                } else {
                    0.25
                };
            a.face = (b.x - a.x).atan2(b.z - a.z);
            if distance > reach || (patient && b.hp == b.max && distance > 2.4) {
                let step = STEP * SPEED[k] * if friendly && self.rage > 0. { 1.6 } else { 1. };
                a.x += step * a.face.sin();
                a.z += step * a.face.cos();
            } else if a.cool <= 0. && (!patient || b.hp < b.max) {
                a.cool = DELAY[k];
                a.act = 0.32;
                let dmg = self.damage(k);
                if matches!(k, 2 | 3 | 6) {
                    self.shot(a, b, k);
                }
                if building {
                    self.bases[j].hurt(if k == 1 { dmg * 1.7 } else { dmg });
                } else if patient {
                    self.units[j].hp = (b.hp + dmg).min(b.max);
                } else {
                    self.units[j].hurt(dmg);
                    if k == 2 {
                        for u in &mut self.units {
                            if u.kind >= 4 && u.id != b.id && u.distance(&b) < 1.65 {
                                u.hurt(dmg * 0.65);
                            }
                        }
                    }
                }
            }
        }
        // Soft local separation preserves a readable front line in crowds.
        for b in self.units.iter().chain(&self.bases) {
            if b.id == a.id || b.hp <= 0. {
                continue;
            }
            let limit = if b.id >= 20 {
                0.83
            } else if b.kind == 0 {
                1.9
            } else {
                1.25
            };
            let d = a.distance(b);
            if d < limit {
                let theta = if d < 0.001 {
                    a.id as f32 * 2.4
                } else {
                    (a.x - b.x).atan2(a.z - b.z)
                };
                let shift = (limit - d) * 0.20;
                a.x += theta.sin() * shift;
                a.z += theta.cos() * shift;
            }
        }
        a.x = a.x.clamp(-12., 12.);
        a.z = a.z.clamp(-9., 9.);
        self.units[i] = a;
    }
    fn step(&mut self) {
        if self.finished
            || (!self.defense && self.units.iter().all(|u| u.kind >= 4) && self.elapsed == 0.)
        {
            return;
        }
        self.elapsed += STEP;
        self.left = (60. - self.elapsed).max(0.);
        self.rage = (self.rage - STEP).max(0.);
        if self.defense && self.wave < 3 && self.elapsed >= 1. + self.wave as f32 * 9. {
            let level = self.stage - 6;
            for n in 0..(3 + level + self.wave as usize) {
                let angle = self.wave as f32 * 2.1 + 0.3 * (n as f32 - 1.5);
                let k = if n == 0 && self.wave == 2 {
                    5
                } else if n % 3 == 2 {
                    6
                } else {
                    4
                };
                self.spawn(k, 11. * angle.sin(), 8. * angle.cos());
            }
            self.wave += 1;
        }
        self.towers();
        for i in 0..self.units.len() {
            self.unit(i);
        }
        self.units.retain(|u| u.hp > 0.);
        let lost = self.bases[0].hp <= 0.;
        if self.defense {
            let clear = self.wave == 3 && self.units.iter().all(|u| u.kind < 4);
            self.finished = lost || clear || self.left <= 0.;
            if !lost && self.finished {
                self.stars = 1
                    + (self.bases[0].hp > self.bases[0].max * 0.5) as u8
                    + self.bases.iter().all(|b| b.hp > 0.) as u8;
            }
        } else {
            let down = self.bases.iter().filter(|b| b.hp <= 0.).count();
            self.finished = down == self.bases.len()
                || self.left <= 0.
                || (self.pool == [0; 4] && self.units.iter().all(|u| u.kind >= 4));
            if lost {
                self.stars = 1
                    + (down * 10 >= self.bases.len() * 7) as u8
                    + (down == self.bases.len()) as u8;
            }
        }
    }
}
#[derive(Serialize, Debug)]
pub struct Village {
    sites: &'static [(f32, f32); 11],
    types: &'static [usize; 9],
    save: Save,
    battle: Option<Battle>,
    costs: [u32; 9],
    prices: [u32; 4],
    rates: [u32; 2],
    capacity: u32,
    #[serde(skip)]
    remainder: f32,
}
impl Village {
    pub fn new(save: Option<Save>) -> Result<Self, String> {
        let save = save.unwrap_or_default();
        if !save.valid() {
            return Err("村庄存档异常".into());
        }
        let mut v = Self {
            sites: &SITES,
            types: &TYPES,
            save,
            battle: None,
            costs: [0; 9],
            prices: [0; 4],
            capacity: 0,
            rates: [0; 2],
            remainder: 0.,
        };
        v.refresh();
        Ok(v)
    }
    fn refresh(&mut self) {
        self.costs = std::array::from_fn(|i| self.save.cost(i));
        self.prices = std::array::from_fn(|i| self.save.price(i));
        self.capacity = self.save.capacity();
        self.rates = self.save.rates();
    }
    pub fn apply(&mut self, cmd: Action) -> Result<(), String> {
        use Action::*;
        let s = &mut self.save;
        if matches!(cmd, Leave) {
            self.battle = None;
            return Ok(());
        }
        if let Some(b) = &mut self.battle {
            if b.finished {
                return Err("战斗已结算".into());
            }
            b.shots.clear();
            match cmd {
                Deploy { kind, x, z } => b.deploy(kind, x, z)?,
                Rush => b.rush(),
                Rage if !b.used && (b.defense || b.units.iter().any(|u| u.kind < 4)) => {
                    b.used = true;
                    b.rage = 7.;
                    for u in &mut b.units {
                        if u.kind < 4 {
                            u.hp = u.max.min(u.hp + u.max * 0.25);
                        }
                    }
                }
                Time { dt } if dt.is_finite() && dt >= 0. => {
                    self.remainder += dt.min(0.25);
                    while self.remainder >= STEP {
                        self.remainder -= STEP;
                        b.step();
                    }
                }
                Finish if b.stars > 0 => b.finished = true,
                _ => return Err("暂时不能这样操作".into()),
            }
            if b.finished && b.stars > 0 {
                let bonus = if s.stars[b.stage] == 0 { 200 } else { 0 };
                b.gold = bonus + 120 + 40 * (b.stage as u32 % 6) + 50 * b.stars as u32;
                b.rice = b.gold * 3 / 4;
                s.reward(b.gold, b.rice);
                s.stars[b.stage] = s.stars[b.stage].max(b.stars);
                s.achieve(if b.defense { 4 } else { 3 });
            }
            return Ok(());
        }
        match cmd {
            Income { seconds } => s.income(seconds),
            Collect => {
                s.reward(s.stock[0], s.stock[1]);
                if s.stock != [0, 0] {
                    s.achieve(0);
                }
                s.stock = [0, 0];
            }
            Build { i } if i < 9 => {
                if s.built[i] >= 5 {
                    return Err("已经满级啦".into());
                }
                if i != 0 && s.built[i] > s.built[0] {
                    return Err("先升级村口大食堂".into());
                }
                if s.gold < s.cost(i) {
                    return Err("金币不足，去收菜或出征吧".into());
                }
                s.gold -= s.cost(i);
                s.built[i] += 1;
                s.achieve(1);
            }
            Move { i, site } if i < 9 && site < SITES.len() && s.built[i] > 0 => {
                if let Some(j) = s.slots.iter().position(|&n| n == site) {
                    s.slots.swap(i, j);
                } else {
                    s.slots[i] = site;
                }
            }
            Recruit { i } if i < 4 => {
                if s.size() >= s.capacity() {
                    return Err("队伍满了，先升级干饭营".into());
                }
                if s.army[i] >= 10 {
                    return Err("这队人数已满".into());
                }
                if s.rice < s.price(i) {
                    return Err("米饭不够，去收菜吧".into());
                }
                s.rice -= s.price(i);
                s.army[i] += 1;
                s.achieve(2);
            }
            Claim { i } if i < 5 && s.quests[i] == 1 => {
                s.quests[i] = 2;
                s.reward(150, 100);
            }
            Start { stage, seed } if s.unlocked(stage) => {
                self.battle = Some(Battle::new(s, stage, seed));
                self.remainder = 0.;
            }
            _ => return Err("这个操作还没解锁".into()),
        }
        self.refresh();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::{Action::*, *};
    fn fresh() -> Village {
        Village::new(None).unwrap()
    }
    fn fight(v: &mut Village, stage: usize) {
        v.apply(Start { stage, seed: 42 }).unwrap();
        v.apply(Rush).unwrap();
        for frame in 0..610 {
            if v.battle.as_ref().unwrap().finished {
                break;
            }
            if frame == 28 {
                v.apply(Rage).unwrap();
            }
            v.apply(Time { dt: 0.1 }).unwrap();
        }
        let b = v.battle.as_ref().unwrap();
        assert!(b.finished);
        println!(
            "stage {stage} stars {} time {} remaining buildings {}",
            b.stars,
            b.elapsed,
            b.bases.iter().filter(|b| b.hp > 0.).count()
        );
    }
    #[test]
    fn economy_and_layout_roundtrip() {
        let mut v = fresh();
        v.apply(Income { seconds: u32::MAX }).unwrap();
        assert_eq!(v.save.stock, [480; 2]);
        v.apply(Collect).unwrap();
        v.apply(Claim { i: 0 }).unwrap();
        assert!(v.apply(Claim { i: 0 }).is_err());
        assert_eq!(v.save.gold, 1910);
        v.apply(Build { i: 6 }).unwrap();
        v.apply(Move { i: 6, site: 0 }).unwrap();
        assert_eq!(v.save.slots[0], 6);
        v.apply(Recruit { i: 1 }).unwrap();
        v.apply(Recruit { i: 2 }).unwrap();
        assert!(v.apply(Recruit { i: 0 }).is_err());
        let saved: Save = serde_json::from_str(&serde_json::to_string(&v.save).unwrap()).unwrap();
        assert_eq!(Village::new(Some(saved.clone())).unwrap().save, saved);
        let mut broken = saved;
        broken.slots[0] = broken.slots[1];
        assert!(Village::new(Some(broken)).is_err());
    }
    #[test]
    fn opening_and_campaign() {
        let mut v = fresh();
        assert!(v.apply(Start { stage: 1, seed: 1 }).is_err());
        fight(&mut v, 0);
        assert!(v.save.stars[0] > 0);
        let gold = v.save.gold;
        assert!(v.apply(Time { dt: 0.15 }).is_err());
        assert_eq!(gold, v.save.gold);
        v.apply(Leave).unwrap();
        fight(&mut v, 6);
        assert!(v.save.stars[6] > 0);
        for stage in 0..12 {
            let mut v = fresh();
            v.save.stars = [1; 12];
            v.save.army = [6, 6, 6, 4];
            v.save.built = [5; 9];
            fight(&mut v, stage);
            assert!(v.battle.unwrap().stars > 0, "stage {stage}");
        }
    }
    #[test]
    fn fixed_step_replay_and_abandon() {
        let mut v = fresh();
        let saved = v.save.clone();
        v.apply(Start { stage: 0, seed: 3 }).unwrap();
        v.apply(Time { dt: 0.2 }).unwrap();
        assert_eq!(v.battle.as_ref().unwrap().elapsed, 0.);
        assert!(
            v.apply(Deploy {
                kind: 0,
                x: 0.,
                z: 0.
            })
            .is_err()
        );
        assert!(v.apply(Build { i: 2 }).is_err());
        let mut res = vec![];
        for (dt, n) in [(0.125, 160), (0.25, 80)] {
            v.apply(Leave).unwrap();
            v.apply(Start { stage: 0, seed: 3 }).unwrap();
            v.apply(Deploy {
                kind: 0,
                x: 11.,
                z: 0.,
            })
            .unwrap();
            for _ in 0..n {
                v.apply(Time { dt }).unwrap();
            }
            res.push(serde_json::to_string(&v.battle).unwrap());
        }
        assert_eq!(res[0], res[1]);
        for _ in 0..200 {
            if v.battle.as_ref().unwrap().finished {
                break;
            }
            v.apply(Time { dt: 0.25 }).unwrap();
        }
        assert!(v.battle.as_ref().unwrap().finished);
        v.apply(Leave).unwrap();
        assert_eq!(v.save, saved);
    }
}
