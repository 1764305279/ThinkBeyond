//! A dive advances in 60 Hz ticks. Only a settled catch changes the saved profile.
use serde::{Deserialize, Serialize};

pub const WIDTH: f64 = 1440.;
pub const BOTTOM: f64 = 1800.;
pub const PRICES: [u32; 9] = [12, 15, 20, 28, 34, 42, 55, 72, 188];
const HP: [u8; 9] = [1, 1, 1, 2, 2, 2, 3, 3, 12];
pub const COSTS: [u32; 3] = [55, 145, 300];
const BOSS: usize = 8;
const JELLY: usize = 9;
const AIR: usize = 10;
const CHEST: usize = 11;

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(default, deny_unknown_fields)]
pub struct Profile {
    pub coins: u32,
    pub trips: u32,
    pub gear: [u8; 3],
    pub book: [u32; 9],
    pub best: u32,
}

impl Profile {
    pub fn valid(&self) -> bool {
        self.gear.iter().all(|&level| level <= 3)
    }
    pub fn cost(&self, index: usize) -> Option<u32> {
        COSTS.get(*self.gear.get(index)? as usize).copied()
    }
    pub fn buy(&mut self, index: usize) -> bool {
        if let Some(price) = self.cost(index)
            && self.coins >= price
        {
            self.coins -= price;
            self.gear[index] += 1;
            return true;
        }
        false
    }
}

#[derive(Clone, Copy, Debug, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Controls {
    pub dx: f64,
    pub dy: f64,
    pub fire: bool,
    pub boost: bool,
    pub aim: Option<[f64; 2]>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Diving,
    Cooking,
    Dock,
    Rescued,
}

#[derive(Debug, Serialize)]
pub struct Actor {
    pub kind: usize,
    pub x: f64,
    pub y: f64,
    pub facing: i8,
    pub hp: u8,
    pub max: u8,
    pub flash: u8,
    #[serde(skip)]
    home: [f64; 2],
    #[serde(skip)]
    offset: f64,
}

#[derive(Debug, Serialize)]
pub struct Ink {
    pub x: f64,
    pub y: f64,
    vx: f64,
    vy: f64,
    life: u8,
}

#[derive(Debug, Serialize)]
pub struct Shot {
    pub x: f64,
    pub y: f64,
    target: Option<usize>,
    end: [f64; 2],
}

#[derive(Debug, Serialize)]
pub struct Dive {
    pub profile: Profile,
    pub phase: Phase,
    pub tick: u32,
    pub x: f64,
    pub y: f64,
    pub facing: i8,
    pub air: u32,
    pub tank: u32,
    pub bag: Vec<usize>,
    pub capacity: usize,
    pub treasure: u32,
    pub order: usize,
    pub total: u32,
    pub bonus: u32,
    pub spice: u32,
    pub grade: u8,
    pub actors: Vec<Actor>,
    pub ink: Vec<Ink>,
    pub shot: Option<Shot>,
    pub lock: Option<usize>,
    pub reload: u8,
    pub dash: u8,
    pub cooldown: u8,
    pub hurt: u8,
    pub range: f64,
    pub warning: u8,
    #[serde(skip)]
    vx: f64,
    #[serde(skip)]
    vy: f64,
}

struct Seed(u32);
impl Seed {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_mul(1664525).wrapping_add(1013904223);
        self.0 as f64 / u32::MAX as f64
    }
}

impl Dive {
    pub fn new(seed: u32, profile: Profile) -> Self {
        let mut rng = Seed(seed);
        let mut actors = vec![];
        let mut spawn = |kind, x, y, offset| {
            let hp = HP.get(kind).copied().unwrap_or(1);
            actors.push(Actor {
                kind,
                x,
                y,
                home: [x, y],
                hp,
                max: hp,
                facing: 1,
                flash: 0,
                offset,
            });
        };
        // Each reef has a guaranteed school. The starter fish stays in reach.
        spawn(0, 855., 197., 0.);
        for zone in 0..3 {
            for n in 0..15 {
                let kind = zone * 3 + n % if zone == 2 { 2 } else { 3 };
                let x = 150. + 280. * (n % 5) as f64 + rng.next() * 88.;
                let y = 148. + 560. * zone as f64 + 154. * (n / 5) as f64 + rng.next() * 108.;
                if zone == 0 && n == 2 {
                    continue;
                }
                spawn(kind, x, y, rng.next() * std::f64::consts::TAU);
            }
            for n in 0..(3 + zone * 2) {
                let x = 120. + 1200. * (n as f64 + 0.2) / (3 + zone * 2) as f64;
                spawn(
                    JELLY,
                    x,
                    345. + zone as f64 * 550. + rng.next() * 240.,
                    rng.next() * std::f64::consts::TAU,
                );
            }
            let left = rng.next() < 0.5;
            let y = 506. + 542. * zone as f64;
            spawn(AIR, if left { 350. } else { 1090. }, y, 0.);
            spawn(CHEST, if left { 1130. } else { 310. }, y + 32., 0.);
        }
        spawn(BOSS, 720., 1580., 0.);
        let tank = 60 * (45 + profile.gear[0] as u32 * 12);
        let mut dive = Self {
            profile,
            phase: Phase::Diving,
            tick: 0,
            x: 720.,
            y: 155.,
            facing: 1,
            vx: 0.,
            vy: 0.,
            air: tank,
            tank,
            bag: vec![],
            capacity: 6 + profile.gear[1] as usize * 2,
            treasure: 0,
            order: (profile.trips % 8) as usize,
            total: 0,
            bonus: 0,
            spice: 0,
            grade: 0,
            actors,
            ink: vec![],
            shot: None,
            lock: None,
            reload: 0,
            dash: 0,
            cooldown: 0,
            hurt: 0,
            range: 225. + 34. * profile.gear[2] as f64,
            warning: 0,
        };
        dive.swim();
        dive.lock = dive.choose(None);
        dive
    }

    pub fn advance(&mut self, steps: u8, controls: Controls) {
        for _ in 0..steps.min(6) {
            match self.phase {
                Phase::Diving => self.step(controls),
                Phase::Cooking => self.spice = (self.spice + 1) % 120,
                _ => break,
            }
        }
    }

    fn swim(&mut self) {
        let time = self.tick as f64 / 60.;
        for a in &mut self.actors {
            if a.hp == 0 {
                continue;
            }
            a.flash = a.flash.saturating_sub(1);
            let (speed, width, height) = match a.kind {
                BOSS => (0.75, 215., 95.),
                JELLY => (0.68, 48., 87.),
                AIR | CHEST => (1.8, 0., 6.),
                _ => (0.75 + (a.kind % 3) as f64 * 0.25, 108., 46.),
            };
            let angle = time * speed + a.offset;
            a.x = (a.home[0] + width * angle.sin()).clamp(45., WIDTH - 45.);
            a.y = (a.home[1] + height * (angle * 1.45).sin()).min(BOTTOM - 42.);
            a.facing = if angle.cos() > 0. { 1 } else { -1 };
        }
    }

    fn choose(&self, aim: Option<[f64; 2]>) -> Option<usize> {
        if self.bag.len() >= self.capacity {
            return None;
        }
        let [x, y] = aim.unwrap_or([self.x, self.y]);
        self.actors
            .iter()
            .enumerate()
            .filter(|(_, a)| {
                a.kind <= BOSS && a.hp > 0 && (a.x - self.x).hypot(a.y - self.y) <= self.range
            })
            .min_by(|(_, a), (_, b)| {
                let distance = |fish: &Actor| (fish.x - x).hypot(fish.y - y);
                distance(a).total_cmp(&distance(b))
            })
            .map(|(i, _)| i)
    }

    fn shoot(&mut self, fire: bool) {
        if fire && self.reload == 0 && self.bag.len() < self.capacity {
            self.reload = 27 - self.profile.gear[2] * 3;
            let end = self
                .lock
                .map_or([self.x + self.facing as f64 * self.range, self.y], |i| {
                    [self.actors[i].x, self.actors[i].y]
                });
            self.facing = if end[0] >= self.x { 1 } else { -1 };
            self.shot = Some(Shot {
                x: self.x,
                y: self.y,
                target: self.lock,
                end,
            });
        }
        let Some(shot) = &mut self.shot else { return };
        if let Some(i) = shot.target {
            shot.end = [self.actors[i].x, self.actors[i].y];
        }
        let dx = shot.end[0] - shot.x;
        let dy = shot.end[1] - shot.y;
        let distance = dx.hypot(dy);
        if distance > 22. {
            shot.x += 22. * dx / distance;
            shot.y += 22. * dy / distance;
            return;
        }
        if let Some(index) = shot.target {
            let fish = &mut self.actors[index];
            fish.flash = 9;
            fish.hp = fish.hp.saturating_sub(1 + self.profile.gear[2] / 2);
            if fish.hp == 0 {
                self.bag.push(fish.kind);
                self.total += PRICES[fish.kind] * if fish.kind == self.order { 2 } else { 1 };
                if fish.kind == BOSS {
                    self.ink.clear();
                    self.warning = 0;
                }
            }
        }
        self.shot = None;
    }

    fn hazards(&mut self) {
        let mut hit = false;
        for a in &mut self.actors {
            if a.hp == 0 || a.kind < BOSS {
                continue;
            }
            let distance = (a.x - self.x).hypot(a.y - self.y);
            if a.kind == BOSS {
                let countdown = 150 - self.tick % 150;
                self.warning = if countdown <= 45 && distance < 500. {
                    countdown as u8
                } else {
                    0
                };
                if countdown == 1 && distance < 500. {
                    let angle = (self.y - a.y).atan2(self.x - a.x);
                    for n in -2..=2 {
                        let dir = angle + n as f64 * 0.42;
                        self.ink.push(Ink {
                            x: a.x,
                            y: a.y,
                            vx: dir.cos() * 3.7,
                            vy: dir.sin() * 3.7,
                            life: 145,
                        });
                    }
                }
                hit |= distance < 65.;
            } else if distance < 44. {
                match a.kind {
                    AIR if self.air < self.tank => {
                        self.air = (self.air + 60 * 14).min(self.tank);
                        a.hp = 0;
                    }
                    CHEST => {
                        self.treasure += 35;
                        self.total += 35;
                        a.hp = 0;
                    }
                    JELLY => hit = true,
                    _ => (),
                }
            }
        }
        self.ink.retain_mut(|p| {
            p.x += p.vx;
            p.y += p.vy;
            p.life -= 1;
            let touch = (p.x - self.x).hypot(p.y - self.y) < 32.;
            hit |= touch;
            !touch && p.life > 0
        });
        if hit && self.hurt == 0 && self.dash == 0 {
            self.hurt = 90;
            self.air = self.air.saturating_sub(6 * 60);
        }
    }

    fn step(&mut self, c: Controls) {
        self.tick += 1;
        self.reload = self.reload.saturating_sub(1);
        self.dash = self.dash.saturating_sub(1);
        self.cooldown = self.cooldown.saturating_sub(1);
        self.hurt = self.hurt.saturating_sub(1);
        let length = c.dx.hypot(c.dy).max(1.);
        if c.dx.abs() > 0.08 {
            self.facing = if c.dx > 0. { 1 } else { -1 };
        }
        if c.boost && self.cooldown == 0 {
            self.dash = 16;
            self.cooldown = 90;
        }
        let speed = if self.dash > 0 { 10. } else { 4.1 };
        let dx = if self.dash > 0 && c.dx == 0. && c.dy == 0. {
            self.facing as f64
        } else {
            c.dx
        };
        self.vx += (speed * dx / length - self.vx) * 0.23;
        self.vy += (speed * c.dy / length - self.vy) * 0.23;
        self.x = (self.x + self.vx).clamp(52., WIDTH - 52.);
        self.y = (self.y + self.vy).clamp(0., BOTTOM - 36.);
        self.swim();
        self.lock = self.choose(c.aim);
        self.shoot(c.fire);
        if self.shot.is_none() {
            self.lock = self.choose(c.aim);
        }
        // Breaching the surface wins a tie with the last tick of oxygen.
        if self.y <= 12. {
            self.phase = if self.total > 0 {
                Phase::Cooking
            } else {
                Phase::Dock
            };
            return;
        }
        self.hazards();
        self.air = self.air.saturating_sub(1);
        if self.air == 0 {
            self.phase = Phase::Rescued;
            self.total = 0;
            self.bag.clear();
            self.treasure = 0;
        }
    }

    // The spice marker sweeps from 0 to 60 and back in two seconds.
    pub fn serve(&mut self) {
        if self.phase != Phase::Cooking {
            return;
        }
        let error = (self.spice.abs_diff(60)).abs_diff(30);
        self.grade = if error <= 5 {
            2
        } else if error <= 14 {
            1
        } else {
            0
        };
        self.bonus = (self.total - self.treasure) * self.grade as u32 / 4;
        self.total += self.bonus;
        let p = &mut self.profile;
        p.coins = p.coins.saturating_add(self.total);
        p.best = p.best.max(self.total);
        p.trips = p.trips.saturating_add(1);
        for &kind in &self.bag {
            p.book[kind] = p.book[kind].saturating_add(1);
        }
        self.phase = Phase::Dock;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ticks(d: &mut Dive, count: u32, controls: Controls) {
        for _ in 0..count {
            d.advance(1, controls);
        }
    }

    #[test]
    fn replay_from_spawn_to_perfect_sale_and_back() {
        let mut a = Dive::new(76, Profile::default());
        let mut b = Dive::new(76, Profile::default());
        for d in [&mut a, &mut b] {
            ticks(
                d,
                20,
                Controls {
                    fire: true,
                    ..Controls::default()
                },
            );
            assert_eq!(d.bag, [0]);
            ticks(
                d,
                48,
                Controls {
                    dy: -1.,
                    ..Controls::default()
                },
            );
            assert_eq!(d.phase, Phase::Cooking);
            assert_eq!(d.total, 24);
            assert_eq!(d.profile.coins, 0);
            ticks(d, 30 - d.spice, Controls::default());
            d.serve();
            d.serve();
            assert_eq!(d.profile.coins, 36);
            assert_eq!(d.profile.book[0], 1);
            assert_eq!(d.profile.trips, 1);
        }
        assert_eq!(
            serde_json::to_string(&a).unwrap(),
            serde_json::to_string(&b).unwrap()
        );
    }

    #[test]
    fn rescued_dive_does_not_sell_and_last_tick_can_land() {
        let mut d = Dive::new(4, Profile::default());
        ticks(
            &mut d,
            100,
            Controls {
                fire: true,
                ..Default::default()
            },
        );
        assert!(d.total > 0);
        d.air = 1;
        d.advance(1, Controls::default());
        d.serve();
        assert_eq!(d.phase, Phase::Rescued);
        assert_eq!(d.total, 0);
        assert_eq!(d.profile, Profile::default());
        let mut last = Dive::new(4, Profile::default());
        last.air = 1;
        last.y = 12.5;
        last.advance(
            1,
            Controls {
                dy: -1.,
                ..Default::default()
            },
        );
        assert_eq!(last.phase, Phase::Dock);
    }

    #[test]
    fn purchases_obey_balance_and_level_caps() {
        let mut p = Profile {
            coins: 500,
            ..Default::default()
        };
        assert!(!p.buy(3));
        for _ in 0..3 {
            assert!(p.buy(1));
        }
        assert_eq!(p.coins, 0);
        assert!(!p.buy(0));
        p.coins = 999;
        assert!(!p.buy(1));
        assert_eq!(Dive::new(9, p).capacity, 12);
        p.gear[1] = 4;
        assert!(!p.valid());
    }

    #[test]
    fn jelly_is_dodgeable_and_air_and_loot_are_single_use() {
        let mut d = Dive::new(7, Profile::default());
        for kind in [JELLY, JELLY, CHEST, CHEST, AIR, AIR] {
            let a = d.actors.iter().find(|a| a.kind == kind).unwrap();
            d.x = a.x;
            d.y = a.y;
            let before = d.air;
            d.hazards();
            match kind {
                JELLY => assert_eq!(d.air, d.tank - 360),
                CHEST => assert_eq!(d.treasure, 35),
                AIR => assert_eq!(d.air, d.tank),
                _ => unreachable!(),
            }
            if kind == JELLY && before != d.tank {
                d.hurt = 0;
                d.dash = 5;
                d.hazards();
                assert_eq!(d.air, before);
            }
        }
    }

    #[test]
    fn full_bag_stops_firing_and_zero_steps_freeze() {
        let mut d = Dive::new(2, Profile::default());
        d.bag = vec![0; d.capacity];
        let fire = Controls {
            fire: true,
            ..Default::default()
        };
        d.advance(0, fire);
        assert_eq!(d.tick, 0);
        d.advance(6, fire);
        assert!(d.shot.is_none() && d.lock.is_none());
        assert_eq!(d.air, d.tank - 6);
    }

    #[test]
    fn reach_squid_from_spawn_catch_and_return_with_starter_gear() {
        for seed in [0, 1234, 9999] {
            let mut d = Dive::new(seed, Profile::default());
            for _ in 0..1800 {
                let squid = d.actors.last().unwrap();
                if squid.hp == 0 {
                    break;
                }
                let offset = if d.x < squid.x { -125. } else { 125. };
                let dx = (squid.x + offset - d.x) / 48.;
                let dy = (squid.y - d.y) / 48.;
                let aim = Some([squid.x, squid.y]);
                let fire = (squid.x - d.x).hypot(squid.y - d.y) < d.range - 6.;
                d.advance(
                    1,
                    Controls {
                        dx,
                        dy,
                        fire,
                        aim,
                        boost: false,
                    },
                );
            }
            assert!(d.bag.contains(&BOSS));
            for _ in 0..600 {
                if d.phase != Phase::Diving {
                    break;
                }
                d.advance(
                    1,
                    Controls {
                        dy: -1.,
                        boost: true,
                        ..Default::default()
                    },
                );
            }
            d.serve();
            assert_eq!(d.profile.book[BOSS], 1);
        }
    }
}
