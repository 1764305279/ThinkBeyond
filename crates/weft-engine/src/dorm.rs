//! Deterministic 20 Hz dorm defense. The host only supplies commands and tick counts.
use crate::Outcome;
use serde::{Deserialize, Serialize};

pub const DAWN: u16 = 2400;
const ARRIVALS: [u16; 5] = [200, 640, 1080, 1520, 1960];
const INCOME: [u16; 5] = [5, 9, 15, 24, 36];
const WALL: [u16; 6] = [150, 320, 570, 900, 1350, 1900];

#[derive(Debug, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase", deny_unknown_fields)]
pub enum Action {
    Bed,
    Door,
    Build { slot: usize, item: usize },
    Upgrade { slot: usize },
    Sell { slot: usize },
    Repair,
    Block,
    Take { gift: u8 },
}

#[derive(Debug, Serialize, Clone, Copy, Default, PartialEq, Eq)]
pub struct Cost {
    pub gold: u16,
    pub power: u16,
}

const fn price(gold: u16, power: u16) -> Cost {
    Cost { gold, power }
}
const BED_COST: [Cost; 4] = [price(55, 0), price(130, 0), price(255, 24), price(440, 70)];
const DOOR_COST: [Cost; 5] = [
    price(65, 0),
    price(125, 0),
    price(210, 18),
    price(320, 40),
    price(440, 75),
];
// Slipper, soda, battery, keyboard. The same table drives quotes and charges.
const COST: [[Cost; 4]; 4] = [
    [price(40, 0), price(80, 0), price(155, 12), price(285, 35)],
    [price(65, 0), price(95, 0), price(165, 18), price(260, 28)],
    [price(70, 0), price(115, 0), price(210, 0), price(320, 0)],
    [
        price(100, 20),
        price(150, 32),
        price(265, 48),
        price(380, 66),
    ],
];

#[derive(Debug, Serialize, Default, Clone, Copy)]
pub struct Tower {
    pub item: usize,
    pub level: usize,
    #[serde(skip)]
    reload: u16,
    pub next: Option<Cost>,
    pub refund: Cost,
}

impl Tower {
    fn new(item: usize, level: usize) -> Self {
        let sum = COST[item][..level]
            .iter()
            .fold(Cost::default(), |mut total, c| {
                total.gold += c.gold;
                total.power += c.power;
                total
            });
        Self {
            item,
            level,
            reload: 0,
            next: COST[item].get(level).copied(),
            refund: price(sum.gold * 3 / 4, sum.power * 3 / 4),
        }
    }
}

#[derive(Debug, Serialize, Clone, Copy)]
pub struct Shot {
    pub slot: usize,
    pub item: usize,
    pub damage: u16,
}

#[derive(Debug, Serialize, Clone)]
pub struct Dorm {
    pub stage: usize,
    pub tick: u16,
    pub outcome: Outcome,
    pub gold: u16,
    pub power: u16,
    pub bed: usize,
    pub door: usize,
    pub hp: u16,
    pub max_hp: u16,
    pub income: u16,
    pub charge: u16,
    pub next_bed: Option<Cost>,
    pub next_door: Option<Cost>,
    pub shop: [Cost; 4],
    pub slots: [Option<Tower>; 6],
    pub wave: usize,
    pub defeated: u16,
    pub arrival: u16,
    pub boss: u16,
    pub max_boss: u16,
    pub attack: u16,
    pub interval: u16,
    pub heavy: bool,
    pub slow: u16,
    pub guard: u16,
    pub repair_cd: u16,
    pub block_cd: u16,
    pub perks: [bool; 4],
    pub offer: Vec<usize>,
    pub shots: Vec<Shot>,
    pub hit: u16,
    pub reflect: u16,
    #[serde(skip)]
    swings: u16,
    #[serde(skip)]
    seed: u32,
}

impl Dorm {
    pub fn new(stage: usize, seed: u32) -> Result<Self, &'static str> {
        if stage > 2 {
            return Err("没有这间寝室");
        }
        Ok(Self {
            stage,
            tick: 0,
            outcome: Outcome::Running,
            gold: 105,
            power: 0,
            bed: 1,
            door: 1,
            hp: WALL[0],
            max_hp: WALL[0],
            income: INCOME[0],
            charge: 0,
            next_bed: Some(BED_COST[0]),
            next_door: Some(DOOR_COST[0]),
            shop: COST.map(|levels| levels[0]),
            slots: [None; 6],
            wave: 0,
            defeated: 0,
            arrival: ARRIVALS[0],
            boss: 0,
            max_boss: 0,
            attack: 0,
            interval: 0,
            heavy: false,
            slow: 0,
            guard: 0,
            repair_cd: 0,
            block_cd: 0,
            perks: [false; 4],
            offer: Vec::new(),
            shots: Vec::new(),
            hit: 0,
            reflect: 0,
            swings: 0,
            seed,
        })
    }

    fn pay(&mut self, cost: Option<Cost>) -> Result<(), &'static str> {
        let cost = cost.ok_or("已经满级啦")?;
        if cost.gold > self.gold {
            return Err("金币不够，再睡一会儿");
        }
        if cost.power > self.power {
            return Err("电力不够，建个充电宝");
        }
        self.gold -= cost.gold;
        self.power -= cost.power;
        Ok(())
    }

    pub fn act(&mut self, action: Action) -> Result<(), &'static str> {
        if self.outcome != Outcome::Running {
            return Err("本局已结束");
        }
        if !self.offer.is_empty() && !matches!(action, Action::Take { .. }) {
            return Err("先选一份外卖");
        }
        let tower = |s: &Self, i: usize| s.slots.get(i).copied().flatten().ok_or("这里还没建东西");
        match action {
            Action::Bed => {
                self.pay(self.next_bed)?;
                self.next_bed = BED_COST.get(self.bed).copied();
                self.bed += 1;
            }
            Action::Door => {
                self.pay(self.next_door)?;
                self.hp += WALL[self.door] - self.max_hp;
                self.max_hp = WALL[self.door];
                self.next_door = DOOR_COST.get(self.door).copied();
                self.door += 1;
            }
            Action::Build { slot, item } => {
                if !matches!(self.slots.get(slot), Some(None)) || item >= COST.len() {
                    return Err("请选择空地");
                }
                self.pay(Some(self.shop[item]))?;
                self.slots[slot] = Some(Tower::new(item, 1));
            }
            Action::Upgrade { slot } => {
                let old = tower(self, slot)?;
                self.pay(old.next)?;
                self.slots[slot] = Some(Tower::new(old.item, old.level + 1));
            }
            Action::Sell { slot } => {
                let refund = tower(self, slot)?.refund;
                self.gold += refund.gold;
                self.power += refund.power;
                self.slots[slot] = None;
            }
            Action::Repair => {
                if self.repair_cd != 0 {
                    return Err("胶带还没到货");
                }
                if self.hp == self.max_hp {
                    return Err("门已经很结实了");
                }
                self.hp = self.max_hp.min(self.hp + self.max_hp * 2 / 5);
                self.repair_cd = if self.perks[2] { 240 } else { 400 };
            }
            Action::Block => {
                if self.boss == 0 {
                    return Err("等宿管敲门再用");
                }
                if self.block_cd != 0 {
                    return Err("演技恢复中");
                }
                self.guard = 40;
                self.block_cd = 280;
            }
            Action::Take { gift } => {
                let i = gift as usize;
                if !self.offer.contains(&i) {
                    return Err("请选择一份外卖");
                }
                self.perks[i] = true;
                if i == 2 {
                    self.repair_cd = 0
                }
                if i == 3 {
                    self.power += 50
                }
                self.offer.clear();
            }
        }
        self.income = INCOME[self.bed - 1] + if self.perks[0] { 5 } else { 0 };
        self.charge = self
            .slots
            .iter()
            .flatten()
            .filter(|t| t.item == 2)
            .map(|t| [2, 4, 7, 11][t.level - 1])
            .sum();
        Ok(())
    }

    pub fn advance(&mut self, ticks: u8) {
        self.shots.clear();
        self.hit = 0;
        self.reflect = 0;
        for _ in 0..ticks.min(5) {
            if self.outcome != Outcome::Running || !self.offer.is_empty() {
                break;
            }
            self.step();
        }
    }

    fn step(&mut self) {
        self.tick += 1;
        if self.tick == DAWN {
            self.outcome = Outcome::Won;
            return;
        }
        self.repair_cd = self.repair_cd.saturating_sub(1);
        self.block_cd = self.block_cd.saturating_sub(1);
        self.slow = self.slow.saturating_sub(1);
        if self.tick.is_multiple_of(20) {
            self.gold += self.income;
            self.power += self.charge;
        }
        if self.tick == self.arrival {
            let base = [155, 395, 830, 1550, 2650][self.wave];
            self.boss = (base as u32 * [78, 106, 126][self.stage] / 100) as u16;
            self.max_boss = self.boss;
            self.wave += 1;
            self.arrival = ARRIVALS.get(self.wave).copied().unwrap_or(DAWN);
            self.swings = 0;
            self.slow = 0;
            self.prepare_attack();
        }
        if self.boss > 0 {
            self.fire();
            // A killing shot on the impact tick cancels the swing.
            if self.boss > 0 && (self.slow == 0 || !self.tick.is_multiple_of(3)) {
                self.attack -= 1;
                if self.attack == 0 {
                    self.strike();
                }
            }
            if self.boss == 0 {
                self.defeated += 1;
                self.gold += 30 + self.wave as u16 * 10;
                self.power += 5;
                if self.wave == 5 {
                    self.outcome = Outcome::Won
                } else if self.wave == 2 || self.wave == 4 {
                    self.delivery()
                }
            }
        }
        self.guard = self.guard.saturating_sub(1);
    }

    fn prepare_attack(&mut self) {
        self.heavy = self.swings % 3 == 2;
        let rage = self.stage == 1 && self.boss < self.max_boss / 2;
        self.interval = if self.heavy {
            38
        } else if rage {
            15
        } else {
            26
        };
        self.attack = self.interval;
    }

    fn strike(&mut self) {
        let base = [14, 22, 32, 51, 78][self.wave - 1];
        let multiplier = if !self.heavy {
            1
        } else if self.stage == 2 {
            3
        } else {
            2
        };
        let damage = base * multiplier;
        if self.guard > 0 {
            self.reflect += damage;
            self.boss = self.boss.saturating_sub(damage);
        } else {
            self.hit += damage;
            self.hp = self.hp.saturating_sub(damage);
            if self.hp == 0 {
                self.outcome = Outcome::Lost
            }
        }
        self.swings += 1;
        self.prepare_attack();
    }

    fn fire(&mut self) {
        for (slot, t) in self.slots.iter_mut().enumerate() {
            let Some(t) = t else { continue };
            if t.item == 2 {
                continue;
            }
            t.reload = t.reload.saturating_sub(1);
            if t.reload > 0 {
                continue;
            }
            let lv = t.level - 1;
            let mut damage = match t.item {
                0 => {
                    t.reload = 18;
                    [9, 18, 35, 64][lv]
                }
                1 => {
                    t.reload = 36;
                    self.slow = [22, 32, 42, 52][lv];
                    [6, 14, 30, 56][lv]
                }
                _ => {
                    t.reload = 10;
                    [13, 25, 45, 76][lv]
                }
            };
            if self.perks[1] {
                damage = damage * 13 / 10;
            }
            if self.perks[3] && t.item == 3 {
                damage = damage * 3 / 2;
            }
            self.shots.push(Shot {
                slot,
                item: t.item,
                damage,
            });
            self.boss = self.boss.saturating_sub(damage);
            if self.boss == 0 {
                break;
            }
        }
    }

    fn delivery(&mut self) {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        let first = (self.seed >> 28) as usize;
        self.offer = (0..4)
            .map(|i| (i + first) % 4)
            .filter(|&i| !self.perks[i])
            .take(3)
            .collect();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Action::*;

    #[test]
    fn prices_and_rejected_operations_are_atomic() {
        let mut d = Dorm::new(0, 0).unwrap();
        assert!(Dorm::new(3, 0).is_err());
        for invalid in [
            Build { slot: 6, item: 1 },
            Build { slot: 1, item: 99 },
            Build { slot: 1, item: 3 },
            Upgrade { slot: 7 },
            Sell { slot: 0 },
            Repair,
            Block,
            Take { gift: 0 },
        ] {
            assert!(d.act(invalid).is_err());
        }
        assert_eq!((d.gold, d.power), (105, 0));
        d.act(Build { slot: 1, item: 2 }).unwrap();
        assert!(d.act(Build { slot: 1, item: 0 }).is_err());
        assert!(d.act(Upgrade { slot: 1 }).is_err());
        for _ in 0..4 {
            d.advance(5);
        }
        assert_eq!((d.gold, d.power), (40, 2));
        d.act(Sell { slot: 1 }).unwrap();
        assert_eq!((d.gold, d.charge), (92, 0));
        assert!(d.act(Sell { slot: 1 }).is_err());
        assert_eq!(d.gold, 92);
    }

    #[test]
    fn no_input_loses_and_freezes() {
        let mut d = Dorm::new(0, 0).unwrap();
        d.advance(255);
        assert_eq!(d.tick, 5);
        for _ in 0..500 {
            d.advance(5);
        }
        assert_eq!((d.outcome, d.hp, d.wave), (Outcome::Lost, 0, 1));
        let tick = d.tick;
        assert!(d.act(Door).is_err());
        d.advance(1);
        assert_eq!(d.tick, tick);
    }

    #[test]
    fn simultaneous_defense_precedes_damage_and_dawn_ends_play() {
        let mut d = Dorm::new(0, 123).unwrap();
        d.act(Build { slot: 0, item: 0 }).unwrap();
        d.tick = DAWN - 2;
        d.hp = 1;
        d.boss = 1;
        d.wave = 5;
        d.attack = 1;
        let mut dawn = d.clone();
        dawn.tick = DAWN - 1;
        dawn.slots = [None; 6];
        dawn.advance(5);
        assert_eq!((dawn.outcome, dawn.tick, dawn.hp), (Outcome::Won, DAWN, 1));
        d.advance(5);
        assert_eq!(
            (d.outcome, d.tick, d.hp, d.defeated),
            (Outcome::Won, DAWN - 1, 1, 1)
        );
    }

    #[test]
    fn parry_heal_and_pause() {
        let mut d = Dorm::new(2, 0).unwrap();
        for _ in 0..40 {
            d.advance(5);
        }
        assert_eq!(d.attack, 25);
        d.act(Block).unwrap();
        assert!(d.act(Block).is_err());
        for _ in 0..5 {
            d.advance(5);
        }
        assert_eq!((d.hp, d.reflect), (150, 14));
        for _ in 0..6 {
            d.advance(5);
        }
        assert_eq!(d.hp, 136);
        d.act(Repair).unwrap();
        assert_eq!(d.hp, 150);
        assert!(d.act(Repair).is_err());
        let before = (d.tick, d.repair_cd, d.gold, d.attack);
        d.advance(0);
        assert_eq!(before, (d.tick, d.repair_cd, d.gold, d.attack));
    }

    fn play(stage: usize, seed: u32, batch: u8) -> Dorm {
        let mut d = Dorm::new(stage, seed).unwrap();
        let build = |slot, item| Build { slot, item };
        let up = |slot| Upgrade { slot };
        let plan = [
            Bed,
            build(0, 0),
            up(0),
            Door,
            Bed,
            build(1, 2),
            build(2, 1),
            build(3, 3),
            Door,
            Bed,
            Door,
            up(3),
            up(1),
            up(0),
            up(3),
            up(2),
            Door,
            up(0),
            up(3),
            Door,
            build(4, 0),
        ];
        let mut at = 0;
        while d.outcome == Outcome::Running {
            if !d.offer.is_empty() {
                let tick = d.tick;
                d.advance(5);
                assert_eq!(d.tick, tick);
                assert!(d.act(Bed).is_err());
                let gift = *[3, 1, 0, 2].iter().find(|i| d.offer.contains(i)).unwrap() as u8;
                d.act(Take { gift }).unwrap();
                assert!(d.act(Take { gift }).is_err());
            }
            if d.tick.is_multiple_of(10) {
                if at < plan.len() && d.act(plan[at]).is_ok() {
                    at += 1;
                }
                if d.heavy && d.attack <= 18 && d.boss > 0 && d.block_cd == 0 {
                    d.act(Block).unwrap();
                }
                if d.hp * 5 < d.max_hp * 3 && d.repair_cd == 0 {
                    d.act(Repair).unwrap();
                }
            }
            d.advance(batch.min(10 - (d.tick % 10) as u8));
        }
        d
    }

    #[test]
    fn three_nights_are_winnable_with_repeatable_inputs() {
        for stage in 0..3 {
            for seed in [0, 12, 83, 650, 1176, 2384, 542345, u32::MAX] {
                let d = play(stage, seed, 1);
                let a = play(stage, seed, 5);
                assert_eq!(
                    d.outcome,
                    Outcome::Won,
                    "{stage} {seed} tick {} wave {} hp {} boss {}",
                    d.tick,
                    d.wave,
                    d.hp,
                    d.boss
                );
                assert_eq!(
                    (d.tick, d.hp, d.gold, d.perks),
                    (a.tick, a.hp, a.gold, a.perks)
                );
            }
        }
    }
}
