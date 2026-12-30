//! Two foods on a single kitchen counter. All coordinates are design pixels.
//! Plate i latches bit i. A steamer appears once every required bit is lit.
use crate::{
    MAX_STEP, Point,
    platform::{Actor, Platform},
};
use serde::Serialize;
use std::f64::consts::TAU;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Soup {
    Plain,
    Red,
    Blue,
}
use Soup::{Blue, Plain, Red};

#[derive(Debug, Serialize)]
pub struct Tray {
    #[serde(flatten)]
    pub floor: Platform,
    pub soup: Soup,
    pub needs: u8,
    pub swing: f64,
    pub origin: f64,
}

#[derive(Debug, Serialize)]
pub struct Switch {
    pub at: Point,
    pub owner: usize,
}

#[derive(Debug, Serialize)]
pub struct Catch {
    pub at: Point,
    pub taken: bool,
}

#[derive(Debug, Serialize)]
pub struct Urchin {
    pub at: Point,
    #[serde(skip)]
    base: f64,
}

#[derive(Debug, Serialize)]
pub struct Kitchen {
    pub level: u8,
    pub players: [Actor; 2],
    pub trays: Vec<Tray>,
    pub buttons: Vec<Switch>,
    pub stars: [Catch; 3],
    pub spikes: Vec<Urchin>,
    pub doors: [Point; 2],
    pub lit: u8,
    pub open: bool,
    pub ready: [bool; 2],
    pub won: bool,
    pub time: f64,
    pub spills: [u32; 2],
}

fn pt(x: i32, y: i32) -> Point {
    Point {
        x: x.into(),
        y: y.into(),
    }
}

fn tray(x: i32, y: i32, w: i32, soup: Soup, needs: u8) -> Tray {
    Tray {
        floor: Platform {
            x: x.into(),
            y: y.into(),
            w: w.into(),
            h: 24.,
            bridge: needs != 0,
            active: needs == 0,
        },
        soup,
        needs,
        origin: x.into(),
        swing: 0.,
    }
}

fn ferry(x: i32, y: i32, swing: f64) -> Tray {
    Tray {
        swing,
        ..tray(x, y, 124, Plain, 0)
    }
}

fn pad(x: i32, y: i32, owner: usize) -> Switch {
    Switch {
        at: pt(x, y),
        owner,
    }
}

fn urchin(x: i32, y: i32) -> Urchin {
    Urchin {
        at: pt(x, y),
        base: y.into(),
    }
}

fn standing(a: &Actor, p: Point, width: f64) -> bool {
    a.grounded && (a.x - p.x).abs() <= width && (a.y - p.y).abs() < 0.01
}

fn touches(a: &Actor, p: Point, r: f64) -> bool {
    let dx = ((a.x - p.x).abs() - 11.).max(0.);
    let dy = ((a.y - 21. - p.y).abs() - 17.).max(0.);
    dx * dx + dy * dy < r * r
}

impl Kitchen {
    pub fn new(level: u8) -> Option<Self> {
        let (starts, trays, buttons, stars, spikes, exits) = match level {
            1 => (
                [88, 872],
                vec![
                    tray(0, 454, 206, Plain, 0),
                    tray(754, 454, 206, Plain, 0),
                    tray(235, 358, 150, Red, 0),
                    tray(575, 358, 150, Blue, 0),
                    tray(394, 262, 172, Plain, 3),
                    tray(310, 166, 340, Plain, 0),
                ],
                vec![pad(310, 358, 0), pad(650, 358, 1)],
                [(190, 312), (770, 312), (480, 222)],
                vec![],
                [405, 555],
            ),
            2 => (
                [55, 133],
                vec![
                    tray(0, 454, 204, Plain, 0),
                    tray(204, 454, 140, Blue, 0),
                    tray(344, 454, 156, Plain, 0),
                    tray(500, 454, 140, Red, 0),
                    tray(640, 454, 320, Plain, 0),
                    tray(747, 358, 166, Plain, 2),
                    tray(532, 262, 156, Plain, 1),
                    tray(40, 166, 444, Plain, 0),
                ],
                vec![pad(274, 454, 1), pad(570, 454, 0)],
                [(270, 342), (440, 406), (872, 315)],
                vec![],
                [146, 256],
            ),
            3 => (
                [82, 878],
                vec![
                    tray(0, 454, 196, Plain, 0),
                    tray(764, 454, 196, Plain, 0),
                    tray(218, 358, 144, Red, 0),
                    tray(598, 358, 144, Blue, 1),
                    tray(51, 262, 158, Red, 2),
                    tray(751, 262, 158, Blue, 4),
                    tray(274, 166, 412, Plain, 8),
                ],
                vec![
                    pad(290, 358, 0),
                    pad(670, 358, 1),
                    pad(130, 262, 0),
                    pad(830, 262, 1),
                ],
                [(170, 322), (790, 322), (480, 117)],
                vec![],
                [562, 398],
            ),
            4 => (
                [438, 522],
                vec![
                    tray(376, 454, 208, Plain, 0),
                    ferry(184, 358, 64.),
                    ferry(652, 358, -64.),
                    tray(0, 262, 158, Red, 0),
                    tray(802, 262, 158, Blue, 0),
                    tray(190, 166, 290, Plain, 2),
                    tray(480, 166, 290, Plain, 1),
                ],
                vec![pad(89, 262, 0), pad(871, 262, 1)],
                [(265, 299), (695, 299), (480, 352)],
                vec![],
                [413, 547],
            ),
            5 => (
                [70, 890],
                vec![
                    tray(0, 454, 336, Plain, 0),
                    tray(401, 454, 158, Plain, 0),
                    tray(624, 454, 336, Plain, 0),
                    tray(60, 358, 160, Blue, 0),
                    tray(740, 358, 160, Red, 0),
                    tray(404, 358, 152, Plain, 3),
                    tray(245, 262, 142, Red, 3),
                    tray(573, 262, 142, Blue, 3),
                    tray(355, 166, 250, Plain, 12),
                ],
                vec![
                    pad(140, 358, 1),
                    pad(820, 358, 0),
                    pad(316, 262, 0),
                    pad(644, 262, 1),
                ],
                [(358, 335), (602, 393), (480, 216)],
                vec![urchin(504, 446)],
                [424, 536],
            ),
            6 => (
                [48, 123],
                vec![
                    tray(0, 454, 176, Plain, 0),
                    tray(176, 454, 128, Red, 0),
                    tray(304, 454, 155, Plain, 0),
                    tray(500, 454, 110, Blue, 0),
                    tray(610, 454, 350, Plain, 0),
                    tray(768, 358, 160, Plain, 3),
                    ferry(546, 262, 62.),
                    tray(330, 262, 136, Red, 0),
                    tray(163, 262, 167, Plain, 0),
                    tray(0, 262, 163, Blue, 0),
                    tray(200, 166, 352, Plain, 12),
                ],
                vec![
                    pad(240, 454, 0),
                    pad(555, 454, 1),
                    pad(398, 262, 0),
                    pad(94, 262, 1),
                ],
                [(459, 357), (875, 294), (608, 219)],
                vec![urchin(717, 442), urchin(200, 252)],
                [452, 302],
            ),
            _ => return None,
        };
        Some(Self {
            level,
            players: starts.map(|x| Actor::new(x as f64, 454.)),
            trays,
            buttons,
            stars: stars.map(|(x, y)| Catch {
                at: pt(x, y),
                taken: false,
            }),
            spikes,
            doors: exits.map(|x| pt(x, 166)),
            lit: 0,
            open: false,
            ready: [false; 2],
            won: false,
            time: 0.,
            spills: [0; 2],
        })
    }

    pub fn step(&mut self, dt: f64, input: [(i32, bool); 2]) {
        if !dt.is_finite() || dt <= 0. || self.won {
            return;
        }
        let dt = dt.min(MAX_STEP);
        let count = (dt * 120.).ceil() as usize;
        for _ in 0..count {
            self.advance(dt / count as f64, input);
            if self.won {
                break;
            }
        }
    }

    fn advance(&mut self, dt: f64, input: [(i32, bool); 2]) {
        self.time += dt;
        let mut floors = Vec::with_capacity(self.trays.len());
        for tray in &mut self.trays {
            let f = &mut tray.floor;
            if tray.swing != 0. {
                let x = tray.origin + tray.swing * (TAU * self.time / 3.6).sin();
                for a in &mut self.players {
                    if standing(
                        a,
                        Point {
                            x: f.x + f.w / 2.,
                            y: f.y,
                        },
                        f.w / 2. + 12.,
                    ) {
                        a.x += x - f.x;
                    }
                }
                f.x = x;
            }
            floors.push(f.clone());
        }
        for s in &mut self.spikes {
            s.at.y = s.base - (self.time * 1.75).sin().abs() * 59.;
        }
        for (i, a) in self.players.iter_mut().enumerate() {
            a.advance(dt, input[i].0, input[i].1, &floors);
            let wrong = self.trays.iter().any(|t| {
                t.floor.active
                    && t.soup == [Blue, Red][i]
                    && standing(
                        a,
                        Point {
                            x: t.floor.x + t.floor.w / 2.,
                            y: t.floor.y,
                        },
                        t.floor.w / 2. - 2.,
                    )
            });
            if a.y > 486. || wrong || self.spikes.iter().any(|s| touches(a, s.at, 15.)) {
                self.spills[i] += 1;
                a.respawn();
                continue;
            }
            for (n, b) in self.buttons.iter().enumerate() {
                if b.owner == i && standing(a, b.at, 27.) {
                    self.lit |= 1 << n;
                }
            }
            for star in &mut self.stars {
                if !star.taken && touches(a, star.at, 15.) {
                    star.taken = true;
                }
            }
        }
        for t in &mut self.trays {
            t.floor.active = self.lit & t.needs == t.needs;
        }
        self.open = self.lit == (1 << self.buttons.len()) - 1;
        self.ready =
            std::array::from_fn(|i| self.open && standing(&self.players[i], self.doors[i], 32.));
        self.won = self.ready == [true, true];
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const REST: [(i32, bool); 2] = [(0, false); 2];

    #[test]
    fn wrong_soup_resets_one_player_without_rolling_back_team_progress() {
        let mut kitchen = Kitchen::new(2).unwrap();
        for _ in 0..50 {
            kitchen.step(1. / 60., [(0, false), (1, false)]);
        }
        assert_eq!(kitchen.lit, 1);
        let blue = kitchen.players[1].clone();
        for _ in 0..60 {
            kitchen.step(1. / 60., [(1, false), (0, false)]);
            if kitchen.spills[0] > 0 {
                break;
            }
        }
        assert_eq!(kitchen.spills, [1, 0]);
        assert_eq!(kitchen.players[0].x, 55.);
        assert!(kitchen.players[1].x >= blue.x);
        assert_eq!(kitchen.lit, 1);
        assert!(!kitchen.open);
        assert!(kitchen.trays[6].floor.active);
        assert!(!kitchen.trays[5].floor.active);
    }

    #[test]
    fn falls_and_urchins_punish_both_colors_and_dt_is_bounded() {
        let mut kitchen = Kitchen::new(1).unwrap();
        for dt in [0., -1., f64::NAN] {
            kitchen.step(dt, REST);
        }
        assert_eq!(kitchen.time, 0.);
        kitchen.step(5., REST);
        assert!((kitchen.time - MAX_STEP).abs() < 1e-8);
        for _ in 0..50 {
            kitchen.step(1. / 60., [(1, false), (-1, false)]);
        }
        assert_eq!(kitchen.spills, [1, 1]);
        let mut last = Kitchen::new(6).unwrap();
        last.players[0].x = 717.;
        last.players[1].x = 200.;
        last.players[1].y = 262.;
        last.step(0.01, REST);
        assert_eq!(last.spills, [1, 1]);
    }

    #[test]
    fn switches_latch_but_both_foods_must_stand_at_their_own_doors() {
        let mut kitchen = Kitchen::new(1).unwrap();
        kitchen.players = [Actor::new(405., 166.), Actor::new(555., 166.)];
        kitchen.step(0.01, REST);
        assert!(!kitchen.won);
        kitchen.players = [Actor::new(310., 358.), Actor::new(650., 358.)];
        kitchen.step(0.01, REST);
        assert!(kitchen.open);
        kitchen.players = [Actor::new(555., 166.), Actor::new(405., 166.)];
        kitchen.step(0.01, REST);
        assert_eq!(kitchen.ready, [false, false]);
        kitchen.players[0] = Actor::new(405., 166.);
        kitchen.step(0.01, REST);
        assert_eq!(kitchen.ready, [true, false]);
        assert!(!kitchen.won);
        kitchen.players[1] = Actor::new(555., 166.);
        kitchen.step(0.01, REST);
        assert!(kitchen.won);
    }
}
