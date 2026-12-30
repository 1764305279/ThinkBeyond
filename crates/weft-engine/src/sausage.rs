//! Standalone route defense. Positions, prices, attack events and wave outcomes
//! all come from this simulation. The renderer may rotate the entire playfield.
use serde::{Deserialize, Serialize};

type Point = [f64; 2];
const LIFE: u8 = 6;
const COST: [u32; 4] = [80, 100, 140, 160];
const COOLDOWN: [f64; 4] = [0.38, 0.78, 1.45, 0.95];
const REACH: [f64; 4] = [178., 165., 195., 172.];
const POWER: [f64; 4] = [12., 15., 38., 24.];
const CHILI: f64 = 24.;

#[derive(Deserialize, Debug, Clone, Copy)]
#[serde(tag = "type", rename_all = "camelCase", deny_unknown_fields)]
pub enum Order {
    Start,
    Build { slot: usize, kind: usize },
    Upgrade { slot: usize },
    Sell { slot: usize },
    Chili,
    Focus { target: u32 },
}

#[derive(Serialize)]
pub struct Nest {
    pos: Point,
    tower: Option<Tower>,
}

#[derive(Serialize)]
pub struct Tower {
    kind: usize,
    level: u8,
    range: f64,
    price: u32,
    refund: u32,
    #[serde(skip)]
    paid: u32,
    #[serde(skip)]
    wait: f64,
}

impl Tower {
    fn new(kind: usize) -> Self {
        let cost = COST[kind];
        Self {
            kind,
            level: 1,
            range: REACH[kind],
            price: cost,
            refund: cost * 3 / 4,
            paid: cost,
            wait: 0.,
        }
    }

    fn upgrade(&mut self) {
        self.paid += self.price;
        self.refund = self.paid * 3 / 4;
        self.level += 1;
        self.range += 14.;
        self.price = if self.level == 3 {
            0
        } else {
            COST[self.kind] * 3 / 2
        };
    }
}

#[derive(Serialize)]
struct Diner {
    id: u32,
    kind: usize,
    pos: Point,
    hp: f64,
    max: f64,
    slow: f64,
    #[serde(skip)]
    distance: f64,
}

#[derive(Serialize)]
pub struct Shot {
    slot: usize,
    kind: usize,
    hits: Vec<Point>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
enum Phase {
    Ready,
    Running,
    Won,
    Lost,
}

#[derive(Serialize)]
pub struct Defense {
    map: u8,
    path: Vec<Point>,
    nests: Vec<Nest>,
    cost: [u32; 4],
    ranges: [f64; 4],
    phase: Phase,
    lives: u8,
    gold: u32,
    wave: u8,
    waves: u8,
    kills: u32,
    chili: f64,
    focus: Option<u32>,
    enemies: Vec<Diner>,
    queue: Vec<usize>,
    shots: Vec<Shot>,
    #[serde(skip)]
    seed: u32,
    #[serde(skip)]
    serial: u32,
    #[serde(skip)]
    timer: f64,
}

fn dist(a: Point, b: Point) -> f64 {
    (a[0] - b[0]).hypot(a[1] - b[1])
}

// Round the corners of each route with quadratic arcs. The sampled line is
// shared with Canvas so targeting, path length and artwork agree at bends.
fn route(points: &[Point]) -> Vec<Point> {
    let mut path = vec![points[0]];
    for p in points.windows(3) {
        let bend = p[1];
        let control = |end: Point| {
            let t = (100. / dist(end, bend)).min(0.5);
            [
                bend[0] + t * (end[0] - bend[0]),
                bend[1] + t * (end[1] - bend[1]),
            ]
        };
        let a = control(p[0]);
        let b = control(p[2]);
        for n in 0..=12 {
            let t = n as f64 / 12.;
            path.push(std::array::from_fn(|i| {
                (1. - t).powi(2) * a[i] + 2. * t * (1. - t) * bend[i] + t * t * b[i]
            }));
        }
    }
    path.push(*points.last().unwrap());
    path
}

fn on_path(path: &[Point], mut d: f64) -> Option<Point> {
    for ends in path.windows(2) {
        let length = dist(ends[0], ends[1]);
        if length > d {
            return Some(std::array::from_fn(|i| {
                ends[0][i] + (ends[1][i] - ends[0][i]) * d / length
            }));
        }
        d -= length;
    }
    None
}

impl Defense {
    pub fn new(map: u8, seed: u32) -> Option<Self> {
        let (path, slots) = match map {
            0 => (
                route(&[
                    [92., 162.],
                    [1060., 162.],
                    [1060., 350.],
                    [215., 350.],
                    [215., 538.],
                    [1170., 538.],
                ]),
                [
                    [330., 256.],
                    [515., 256.],
                    [706., 256.],
                    [895., 256.],
                    [1190., 292.],
                    [89., 410.],
                    [370., 444.],
                    [557., 444.],
                    [746., 444.],
                    [940., 444.],
                ],
            ),
            1 => (
                route(&[
                    [92., 530.],
                    [370., 530.],
                    [370., 162.],
                    [900., 162.],
                    [900., 530.],
                    [1168., 530.],
                ]),
                [
                    [235., 418.],
                    [235., 236.],
                    [496., 270.],
                    [642., 270.],
                    [780., 270.],
                    [495., 457.],
                    [640., 508.],
                    [780., 457.],
                    [1030., 236.],
                    [1030., 413.],
                ],
            ),
            2 => (
                route(&[
                    [92., 163.],
                    [390., 163.],
                    [390., 534.],
                    [108., 534.],
                    [108., 350.],
                    [1150., 350.],
                    [1150., 531.],
                    [862., 531.],
                    [862., 163.],
                    [1170., 163.],
                ]),
                [
                    [246., 256.],
                    [249., 445.],
                    [510., 216.],
                    [510., 466.],
                    [630., 218.],
                    [639., 478.],
                    [751., 216.],
                    [751., 466.],
                    [1007., 253.],
                    [1004., 445.],
                ],
            ),
            _ => return None,
        };
        let mut nests: Vec<_> = slots
            .into_iter()
            .map(|pos| Nest { pos, tower: None })
            .collect();
        nests[0].tower = Some(Tower::new(0));
        if map == 0 {
            nests[9].tower = Some(Tower::new(1));
        }
        let mut game = Self {
            map,
            path,
            nests,
            cost: COST,
            ranges: REACH,
            gold: 240 + map as u32 * 40,
            lives: LIFE,
            kills: 0,
            phase: Phase::Ready,
            wave: 1,
            waves: 6 + map,
            chili: 0.,
            focus: None,
            enemies: vec![],
            queue: vec![],
            shots: vec![],
            seed,
            serial: 0,
            timer: 0.,
        };
        game.prepare();
        Some(game)
    }

    fn prepare(&mut self) {
        let count = 5 + self.wave as usize * 2 + self.map as usize;
        for i in 0..count {
            self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let kind = if self.wave == self.waves && i == count / 3 {
                3
            } else if self.wave >= 3 && (i % 4 == 2 || (self.wave >= 5 && i % 4 == 3)) {
                2
            } else if self.wave >= 2 && (i % 3 == 1 || self.seed >> 30 == 1) {
                1
            } else {
                0
            };
            self.queue.push(kind);
        }
        self.queue.reverse();
        self.phase = Phase::Ready;
        self.timer = 0.;
        for nest in &mut self.nests {
            if let Some(t) = &mut nest.tower {
                t.wait = 0.;
            }
        }
    }

    fn spawn(&mut self) {
        let kind = self.queue.pop().unwrap();
        let factor = (1. + (self.wave - 1) as f64 * 0.39) * [1., 0.96, 1.34][self.map as usize];
        let max = ([65., 41., 131., [780., 420., 600.][self.map as usize]][kind] * factor).round();
        self.serial += 1;
        self.enemies.push(Diner {
            id: self.serial,
            kind,
            hp: max,
            max,
            distance: 0.,
            pos: self.path[0],
            slow: 0.,
        });
        self.timer = if kind == 3 {
            1.8
        } else {
            1.13 - 0.062 * self.wave as f64
        };
    }

    pub fn order(&mut self, order: Order) -> bool {
        if matches!(self.phase, Phase::Lost | Phase::Won) {
            return false;
        }
        self.shots.clear();
        match order {
            Order::Build { slot, kind } => {
                let Some(n) = self.nests.get_mut(slot) else {
                    return false;
                };
                if n.tower.is_some() || kind >= COST.len() || self.gold < COST[kind] {
                    return false;
                }
                self.gold -= COST[kind];
                n.tower = Some(Tower::new(kind));
            }
            Order::Upgrade { slot } => {
                let Some(t) = self.nests.get_mut(slot).and_then(|n| n.tower.as_mut()) else {
                    return false;
                };
                if t.price == 0 || t.price > self.gold {
                    return false;
                }
                self.gold -= t.price;
                t.upgrade();
            }
            Order::Sell { slot } => {
                let Some(t) = self.nests.get_mut(slot).and_then(|n| n.tower.take()) else {
                    return false;
                };
                self.gold += t.refund;
            }
            Order::Start if self.phase == Phase::Ready => {
                self.phase = Phase::Running;
                self.spawn();
            }
            Order::Focus { target } if self.enemies.iter().any(|e| e.id == target) => {
                self.focus = if self.focus == Some(target) {
                    None
                } else {
                    Some(target)
                };
            }
            Order::Chili
                if self.phase == Phase::Running && self.chili == 0. && !self.enemies.is_empty() =>
            {
                self.chili = CHILI;
                for e in &mut self.enemies {
                    e.hp -= 86. + self.wave as f64 * 14.;
                }
                self.settle();
            }
            _ => return false,
        }
        true
    }

    fn fire(&mut self, dt: f64) {
        for (slot, n) in self.nests.iter_mut().enumerate() {
            let Some(t) = &mut n.tower else { continue };
            t.wait -= dt;
            if t.wait > 0. {
                continue;
            }
            let Some((first, _)) = self
                .enemies
                .iter()
                .enumerate()
                .filter(|(_, e)| e.hp > 0. && dist(n.pos, e.pos) <= t.range)
                .max_by(|(_, a), (_, b)| {
                    (Some(a.id) == self.focus)
                        .cmp(&(Some(b.id) == self.focus))
                        .then(a.distance.total_cmp(&b.distance))
                })
            else {
                continue;
            };
            let k = t.kind;
            t.wait = COOLDOWN[k];
            let damage = POWER[k] * [1., 2.15, 4.][(t.level - 1) as usize];
            let center = self.enemies[first].pos;
            let mut hits = vec![center];
            self.enemies[first].hp -= damage;
            match k {
                1 => {
                    self.enemies[first].slow = 1.75 + t.level as f64 * 0.25;
                }
                2 => {
                    for (i, e) in self.enemies.iter_mut().enumerate() {
                        if i != first && e.hp > 0. && dist(e.pos, center) <= 112. {
                            e.hp -= damage;
                        }
                    }
                }
                3 => {
                    let mut targets = vec![first];
                    for _ in 0..(1 + t.level) {
                        let last = *hits.last().unwrap();
                        let Some((i, e)) = self
                            .enemies
                            .iter()
                            .enumerate()
                            .filter(|(i, e)| {
                                !targets.contains(i) && e.hp > 0. && dist(e.pos, last) <= 155.
                            })
                            .min_by(|(_, a), (_, b)| {
                                dist(last, a.pos).total_cmp(&dist(last, b.pos))
                            })
                        else {
                            break;
                        };
                        targets.push(i);
                        hits.push(e.pos);
                        self.enemies[i].hp -= damage * 0.8;
                    }
                }
                _ => (),
            }
            self.shots.push(Shot {
                slot,
                kind: k,
                hits,
            });
        }
    }

    fn settle(&mut self) {
        self.enemies.retain(|e| {
            if e.hp > 0. {
                return true;
            }
            self.gold += [8, 7, 12, 80][e.kind];
            self.kills += 1;
            false
        });
        if !self.enemies.iter().any(|e| Some(e.id) == self.focus) {
            self.focus = None;
        }
        if self.lives == 0 {
            self.phase = Phase::Lost;
        } else if self.queue.is_empty() && self.enemies.is_empty() {
            if self.wave == self.waves {
                self.phase = Phase::Won;
            } else {
                self.gold += 35;
                self.wave += 1;
                self.prepare();
            }
        }
    }

    pub fn step(&mut self, dt: f64) {
        if self.phase != Phase::Running || !dt.is_finite() || dt <= 0. {
            return;
        }
        let dt = dt.min(0.06);
        self.shots.clear();
        self.timer -= dt;
        self.chili = (self.chili - dt).max(0.);
        if self.timer <= 0. && !self.queue.is_empty() {
            self.spawn();
        }
        self.fire(dt);
        self.enemies.retain_mut(|e| {
            if e.hp <= 0. {
                return true;
            }
            let speed = [101., 168., 79., 62.][e.kind];
            e.distance += dt * speed * if e.slow > 0. { 0.48 } else { 1. };
            e.slow = (e.slow - dt).max(0.);
            if let Some(p) = on_path(&self.path, e.distance) {
                e.pos = p;
                true
            } else {
                self.lives = self
                    .lives
                    .saturating_sub(if e.kind == 3 { LIFE } else { 1 });
                false
            }
        });
        self.settle();
    }
}

#[cfg(test)]
mod tests {
    use super::{Order::*, *};

    #[test]
    fn economy_and_invalid_orders_are_atomic() {
        assert!(Defense::new(3, 1).is_none());
        let mut g = Defense::new(0, 6).unwrap();
        for o in [
            Sell { slot: 1 },
            Upgrade { slot: 10 },
            Build { slot: 0, kind: 0 },
            Build { slot: 1, kind: 4 },
            Chili,
        ] {
            assert!(!g.order(o));
        }
        assert_eq!(g.gold, 240);
        assert!(g.order(Build { slot: 1, kind: 0 }));
        assert!(g.order(Upgrade { slot: 1 }));
        assert!(!g.order(Upgrade { slot: 1 }));
        assert!(g.order(Sell { slot: 1 }));
        assert_eq!(g.gold, 200);
        assert!(g.order(Upgrade { slot: 0 }));
        assert!(g.order(Upgrade { slot: 0 }));
        g.gold = 500;
        assert!(!g.order(Upgrade { slot: 0 }));
        assert_eq!(g.gold, 500);
    }

    #[test]
    fn undefended_route_ends_in_frozen_defeat() {
        let mut g = Defense::new(0, 1).unwrap();
        g.order(Sell { slot: 0 });
        g.order(Sell { slot: 9 });
        g.step(1.);
        assert_eq!(g.phase, Phase::Ready);
        assert!(g.order(Start));
        assert!(!g.order(Start));
        g.step(f64::NAN);
        assert_eq!(g.enemies[0].distance, 0.);
        g.step(10.);
        assert!(g.enemies[0].distance < 7.);
        for _ in 0..1100 {
            g.step(0.05);
        }
        assert_eq!(g.phase, Phase::Lost);
        assert_eq!(g.lives, 0);
        assert!(!g.order(Build { slot: 2, kind: 0 }));
        let end = serde_json::to_string(&g).unwrap();
        g.step(0.05);
        assert_eq!(end, serde_json::to_string(&g).unwrap());
    }

    #[test]
    fn attacks_land_before_escape_and_chili_cannot_repeat() {
        let mut g = Defense::new(0, 1).unwrap();
        g.order(Start);
        assert!(g.order(Focus { target: 1 }));
        assert!(g.order(Chili));
        assert_eq!(g.focus, None);
        g.spawn();
        assert!(!g.order(Chili));
        let e = &mut g.enemies[0];
        e.pos = *g.path.last().unwrap();
        e.distance = 9999.;
        e.hp = 1.;
        g.nests[9].tower.as_mut().unwrap().range = 300.;
        g.step(0.05);
        assert_eq!((g.lives, g.kills), (6, 2));
    }

    #[test]
    fn cold_splash_and_lightning_hit_different_groups() {
        for kind in 0..4 {
            let mut g = Defense::new(0, 3).unwrap();
            g.nests[0].tower = Some(Tower::new(kind));
            g.order(Start);
            for _ in 0..3 {
                g.spawn();
            }
            for (i, e) in g.enemies.iter_mut().enumerate() {
                e.pos = [290. + i as f64 * 60., 160.];
            }
            g.order(Focus { target: 2 });
            g.step(0.05);
            assert_eq!(g.shots[0].hits[0], [350., 160.]);
            assert_eq!(
                g.enemies.iter().filter(|e| e.hp < e.max).count(),
                [1, 1, 3, 3][kind]
            );
            assert_eq!(g.enemies[1].slow > 0., kind == 1);
        }
    }

    #[test]
    fn full_campaign_is_replayable_and_winnable() {
        for map in 0..3 {
            let play = || {
                let mut g = Defense::new(map, 42).unwrap();
                let slots = match map {
                    1 => [2, 4, 3, 6, 9, 0, 1, 7, 8, 5],
                    2 => [0, 1, 9, 8, 2, 3, 4, 5, 6, 7],
                    _ => [1, 2, 6, 7, 3, 0, 4, 8, 9, 5],
                };
                let mut i = 0;
                for _ in 0..8 {
                    while i < slots.len() * 3 {
                        let slot = slots[i / 3];
                        if g.nests[slot].tower.as_ref().is_some_and(|t| t.level == 3) {
                            i = (i / 3 + 1) * 3;
                            continue;
                        }
                        let o = if g.nests[slot].tower.is_none() {
                            Build {
                                slot,
                                kind: [0, 3, 3, 1, 0, 0, 2, 3, 1, 0][slot],
                            }
                        } else {
                            Upgrade { slot }
                        };
                        if !g.order(o) {
                            break;
                        }
                        i += 1;
                    }
                    assert!(g.order(Start));
                    for _ in 0..1600 {
                        g.step(0.05);
                        if g.enemies.len() >= 6 {
                            g.order(Chili);
                        }
                        if g.phase != Phase::Running {
                            break;
                        }
                    }
                    if g.phase != Phase::Ready {
                        break;
                    }
                }
                assert_eq!(g.phase, Phase::Won);
                serde_json::to_string(&g).unwrap()
            };
            assert_eq!(play(), play());
        }
    }
}
