//! Endless forward runner. Distance and height are metres, x is in lanes.
//! The renderer bends the road and poses the character without affecting hits.
use serde::{Deserialize, Serialize};

const DT: f64 = 1. / 120.;
const FUEL: u8 = 30;
const FLIGHT: u16 = 420;

#[derive(Clone, Copy, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Command {
    /// An edge, not a held direction. Supports two quick swipes in a frame.
    pub side: i8,
    pub jump: bool,
    pub slide: bool,
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Hazard {
    Clear,
    Fence,
    Gate,
    Van,
    Gap,
}

#[derive(Serialize, Clone, Debug)]
struct Row {
    s: f64,
    lanes: [Hazard; 3],
    #[serde(skip)]
    judged: bool,
    broken: bool,
}

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
enum Item {
    Coin,
    Magnet,
    Shield,
}

#[derive(Serialize, Clone, Debug)]
struct Pickup {
    s: f64,
    lane: i8,
    height: f64,
    kind: Item,
}

#[derive(Serialize, Clone)]
pub struct Run {
    ticks: u64,
    distance: f64,
    speed: f64,
    x: f64,
    lane: i8,
    y: f64,
    vy: f64,
    jumps: u8,
    slide: u16,
    hearts: u8,
    safe: u16,
    shield: bool,
    magnet: u16,
    fuel: u8,
    flight: u16,
    coins: u64,
    chain: u32,
    score: u64,
    passed: u64,
    rows: Vec<Row>,
    items: Vec<Pickup>,
    #[serde(skip)]
    seed: u32,
    #[serde(skip)]
    next: f64,
    #[serde(skip)]
    index: u64,
    #[serde(skip)]
    fraction: f64,
    #[serde(skip)]
    streak: u16,
}

impl Run {
    pub fn new(seed: u32) -> Self {
        let mut run = Self {
            ticks: 0,
            distance: 0.,
            speed: 12.,
            x: 0.,
            lane: 0,
            y: 0.,
            vy: 0.,
            jumps: 0,
            slide: 0,
            hearts: 3,
            safe: 0,
            shield: false,
            magnet: 0,
            fuel: 0,
            flight: 0,
            coins: 0,
            chain: 0,
            score: 0,
            passed: 0,
            rows: vec![],
            items: vec![],
            seed,
            next: 44.,
            index: 0,
            fraction: 0.,
            streak: 0,
        };
        for i in 0..6 {
            run.items.push(Pickup {
                s: 10. + i as f64 * 2.8,
                lane: 0,
                height: 1.,
                kind: Item::Coin,
            });
        }
        run.extend();
        run
    }

    fn random(&mut self, max: u32) -> usize {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        ((self.seed as u64 * max as u64) >> 32) as usize
    }

    // Each row has a suggested lane. The first four introduce one action each.
    // Later rows mix actions but never force a blind jump or a blocked landing.
    fn extend(&mut self) {
        use Hazard::*;
        while self.next < self.distance + 112. {
            let s = self.next;
            let n = self.index;
            let route = match n {
                0 | 1 => 1,
                2 | 3 => 2,
                _ => self.random(3),
            };
            let pattern = match n {
                0 => 0,
                1 => 1,
                2 => 2,
                3 => 3,
                4 => 4,
                _ => self.random(8),
            };
            let mut lanes = match pattern {
                0 => [Fence; 3],
                1 => [Gate; 3],
                3 => [Gap; 3],
                4 => [Clear; 3],
                5 => [Gate, Fence, Gate],
                6 => [Fence, Gate, Fence],
                _ => [Van; 3],
            };
            match pattern {
                2 => lanes[route] = Clear,
                4 => lanes[route] = Van,
                7 => lanes[route] = if self.random(2) == 1 { Gate } else { Fence },
                _ => {}
            }
            self.rows.push(Row {
                s,
                lanes,
                judged: false,
                broken: false,
            });
            let speed = pace(s);
            for j in -5..=4 {
                let offset = j as f64 * 2.25;
                let t = offset / speed;
                let height = match lanes[route] {
                    Fence | Gap => 1. + (2.15 - 13. * t * t).max(0.),
                    Van => 1. + (4. - 13. * t * t).max(0.),
                    Gate => 0.56,
                    Clear => 1.,
                };
                let kind = match (n % 9, j) {
                    (2, -5) => Item::Shield,
                    (5, -5) => Item::Magnet,
                    _ => Item::Coin,
                };
                self.items.push(Pickup {
                    s: s + offset,
                    lane: route as i8 - 1,
                    height,
                    kind,
                });
            }
            self.index += 1;
            self.next += if n < 4 {
                34.
            } else {
                27. + self.random(5) as f64
            };
        }
    }

    pub fn step(&mut self, dt: f64, input: Command) {
        if self.hearts == 0 || !dt.is_finite() || dt <= 0. {
            return;
        }
        self.lane = self.lane.saturating_add(input.side).clamp(-1, 1);
        if self.flight == 0 {
            if input.slide {
                self.slide = 103;
                self.vy = -19.;
            } else if input.jump && self.jumps < 2 {
                self.slide = 0;
                self.jumps += 1;
                self.vy = 10.7;
            }
        }
        self.fraction += dt.min(0.1);
        while self.fraction + 1e-10 >= DT && self.hearts > 0 {
            self.fraction -= DT;
            self.tick();
        }
    }

    fn tick(&mut self) {
        self.ticks += 1;
        self.slide = self.slide.saturating_sub(1);
        self.safe = self.safe.saturating_sub(1);
        self.magnet = self.magnet.saturating_sub(1);
        self.streak = self.streak.saturating_sub(1);
        if self.streak == 0 {
            self.chain = 0;
        }
        self.flight = self.flight.saturating_sub(1);
        self.x += (self.lane as f64 - self.x).clamp(-5.6 * DT, 5.6 * DT);
        if self.flight > 0 {
            self.y += (3.8 - self.y) * 0.11;
            self.vy = 0.;
            self.jumps = 0;
            self.slide = 0;
            self.safe = 128;
        } else {
            self.vy -= 26. * DT;
            self.y += self.vy * DT;
            if self.y <= 0. {
                self.vy = 0.;
                self.y = 0.;
                self.jumps = 0;
            }
        }
        self.speed = pace(self.distance) * if self.flight > 0 { 1.65 } else { 1. };
        let old = self.distance as u64;
        self.distance += self.speed * DT;
        self.score += self.distance as u64 - old;
        self.collect();
        self.collisions();
        self.rows.retain(|r| r.s > self.distance - 14.);
        self.extend();
    }

    fn collect(&mut self) {
        self.items.retain(|p| {
            let boost = self.flight > 0;
            let d = p.s - self.distance;
            let near =
                (p.lane as f64 - self.x).abs() < 0.51 && (p.height - (self.y + 1.)).abs() < 1.15;
            let reach = if boost || self.magnet > 0 {
                3.5
            } else if near {
                0.82
            } else {
                0.
            };
            if d < -1. || d > reach || reach == 0. {
                return d >= -1.;
            }
            match p.kind {
                Item::Magnet => self.magnet = 840,
                Item::Shield => self.shield = true,
                Item::Coin => {
                    self.coins += 1;
                    self.streak = 260;
                    self.chain += 1;
                    self.score += 10 * (1 + (self.chain / 12).min(3)) as u64;
                    if !boost {
                        self.fuel += 1;
                        if self.fuel == FUEL {
                            self.fuel = 0;
                            self.flight = FLIGHT;
                        }
                    }
                }
            }
            false
        });
    }

    fn collisions(&mut self) {
        use Hazard::*;
        for row in &mut self.rows {
            if row.judged {
                continue;
            }
            let delta = self.distance - row.s;
            if delta < -2.6 {
                continue;
            }
            let hit = row.lanes.iter().enumerate().any(|(i, kind)| {
                if (self.x - (i as f64 - 1.)).abs() > 0.55 {
                    return false;
                }
                match kind {
                    Clear => false,
                    Gap => delta.abs() <= 2.6 && self.y < 0.08,
                    Fence => delta.abs() <= 0.55 && self.y < 1.12,
                    Van => delta.abs() <= 1.65 && self.y < 2.94,
                    Gate => delta.abs() <= 0.58 && (self.slide == 0 || self.y > 0.1),
                }
            });
            if self.flight > 0 && delta >= -2.6 {
                row.judged = true;
                row.broken = true;
                self.passed += 1;
                self.score += 150;
            } else if hit {
                row.judged = true;
                row.broken = true;
                if self.safe == 0 {
                    if self.shield {
                        self.shield = false;
                    } else {
                        self.hearts -= 1;
                        self.streak = 0;
                        self.chain = 0;
                    }
                    self.safe = 180;
                }
                if row.lanes[0] == Gap {
                    self.y = 0.1;
                    self.vy = 9.;
                    self.jumps = 1;
                    self.slide = 0;
                }
            } else if delta > 2.6 {
                row.judged = true;
                self.passed += 1;
                self.score += 50;
            }
        }
    }
}

fn pace(s: f64) -> f64 {
    12. + (s / 140.).min(10.)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn act(run: &mut Run, jump: bool, slide: bool, side: i8) {
        run.step(1. / 60., Command { jump, slide, side });
    }

    #[test]
    fn discrete_edges_and_fixed_steps() {
        let mut a = Run::new(99);
        let mut b = a.clone();
        let edge = Command {
            jump: true,
            side: -1,
            slide: false,
        };
        a.step(0., edge);
        a.step(f64::NAN, edge);
        assert_eq!(a.ticks, 0);
        a.step(0.1, edge);
        b.step(DT, edge);
        for _ in 1..12 {
            b.step(DT, Command::default());
        }
        assert_eq!(
            serde_json::to_string(&a).unwrap(),
            serde_json::to_string(&b).unwrap()
        );
        assert_eq!(a.jumps, 1);
        assert!(a.x < 0.);
        for _ in 0..14 {
            act(&mut a, false, false, 0);
        }
        act(&mut a, true, false, 1);
        let vy = a.vy;
        act(&mut a, true, false, 1);
        assert_eq!(a.jumps, 2);
        assert!(a.vy < vy);
        for _ in 0..24 {
            act(&mut a, false, false, 0);
        }
        assert!(a.y > 4.);
        assert_eq!(a.x, 1.);
        act(&mut a, false, true, 0);
        for _ in 0..15 {
            act(&mut a, false, false, 0);
        }
        assert_eq!(a.y, 0.);
        assert!(a.slide > 0);
    }

    #[test]
    fn no_input_loses_once_and_freezes() {
        let mut game = Run::new(3);
        for _ in 0..200 {
            game.step(0.1, Command::default());
        }
        assert_eq!(game.hearts, 0);
        assert!(game.coins >= 8);
        assert!((109. ..113.).contains(&game.distance));
        let end = game.ticks;
        act(&mut game, true, false, -1);
        assert_eq!(end, game.ticks);
    }

    #[test]
    fn shield_absorbs_one_hit_and_flight_collects_adjacent_lanes() {
        let mut game = Run::new(0);
        game.distance = 43.;
        game.shield = true;
        game.step(0.1, Command::default());
        assert!(!game.shield);
        assert_eq!(game.hearts, 3);
        assert!(game.safe > 0);
        game.magnet = 120;
        game.fuel = FUEL - 1;
        game.items.push(Pickup {
            s: 46.,
            lane: 1,
            height: 4.,
            kind: Item::Coin,
        });
        act(&mut game, false, false, 0);
        assert!(game.flight > 0);
        assert_eq!(game.fuel, 0);
        for _ in 0..36 {
            game.step(0.1, Command::default());
        }
        assert_eq!(game.flight, 0);
        assert!(game.coins > 15 && game.shield && game.passed >= 2);
        assert!(game.safe > 0);
    }

    #[test]
    fn routes_are_passable_at_top_speed_without_boosts() {
        for seed in [0, 12, 76, u32::MAX] {
            let mut game = Run::new(seed);
            while game.distance < 2600. {
                game.items.clear();
                let row = game.rows.iter().find(|r| !r.judged).unwrap();
                let lane = row
                    .lanes
                    .iter()
                    .enumerate()
                    .min_by_key(|(_, h)| match h {
                        Hazard::Clear => 0,
                        Hazard::Van => 2,
                        _ => 1,
                    })
                    .unwrap()
                    .0;
                let kind = row.lanes[lane];
                let side = lane as i8 - 1 - game.lane;
                let eta = (row.s - game.distance) / game.speed;
                let jump = matches!(kind, Hazard::Fence | Hazard::Gap)
                    && (0.0..0.42).contains(&eta)
                    && game.jumps == 0;
                let slide = kind == Hazard::Gate && (0.0..0.45).contains(&eta) && game.slide == 0;
                act(&mut game, jump, slide, side);
                assert_eq!(game.hearts, 3, "{seed} at {}m, {kind:?}", game.distance);
                assert!(game.rows.len() <= 6);
            }
            assert_eq!(game.speed, 22.);
            assert!(game.passed > 80);
        }
    }

    #[test]
    fn two_jumps_clear_the_van_but_one_hits_it() {
        for twice in [true, false] {
            let mut game = Run::new(5);
            game.rows[0].lanes = [Hazard::Van; 3];
            game.items.clear();
            game.distance = 34.3;
            for frame in 0..69 {
                act(&mut game, frame == 0 || twice && frame == 23, false, 0);
            }
            assert_eq!(game.hearts, if twice { 3 } else { 2 });
        }
    }
}
