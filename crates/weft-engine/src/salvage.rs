//! Cloud harbour v1. The hook sweeps a ray, then retraces it to the station.
use super::{EPS, Hit, Point, Serialize};
use weft_spec::SALVAGE_V1;

const ORIGIN: Point = Point { x: 480., y: 100. };
const RADIUS: f64 = 32.;
const REACH: f64 = 420.;
const OUT: f64 = 560.;
const BACK: f64 = 420.;

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Swing,
    Extend,
    Return,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Parcel {
    pub id: usize,
    pub x: f64,
    pub y: f64,
    pub value: i32,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Cast {
    pub id: u32,
    pub at: f64,
    pub angle: f64,
    pub target: Option<usize>,
    pub contact: Option<f64>,
    pub docked: Option<f64>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Salvage {
    pub version: u8,
    pub phase: Phase,
    pub origin: Point,
    pub hook: Point,
    pub angle: f64,
    pub parcels: Vec<Parcel>,
    pub cast: Option<Cast>,
    #[serde(skip)]
    length: f64,
    #[serde(skip)]
    swing: f64,
    #[serde(skip)]
    rate: f64,
}

impl Salvage {
    pub(super) fn new(speed: usize) -> Self {
        Self {
            version: 1,
            phase: Phase::Swing,
            origin: ORIGIN,
            hook: ORIGIN,
            angle: 0.,
            length: 0.,
            swing: 0.,
            rate: [0.86, 1.1, 1.35][speed],
            cast: None,
            parcels: SALVAGE_V1
                .into_iter()
                .enumerate()
                .map(|(id, (x, y, value))| Parcel {
                    id,
                    x: x.into(),
                    y: y.into(),
                    value,
                })
                .collect(),
        }
    }

    pub(super) fn cast(&mut self, now: f64) {
        if self.phase != Phase::Swing {
            return;
        }
        self.phase = Phase::Extend;
        self.cast = Some(Cast {
            id: self.cast.as_ref().map_or(1, |c| c.id + 1),
            at: now,
            angle: self.angle,
            target: None,
            contact: None,
            docked: None,
        });
    }

    // Project every centre onto the fixed ray and order by circle entry distance,
    // not centre distance or array order. A single long frame cannot skip a box.
    fn first(&self, dx: f64, dy: f64) -> Option<(usize, f64)> {
        self.parcels
            .iter()
            .filter_map(|p| {
                let (x, y) = (p.x - ORIGIN.x, p.y - ORIGIN.y);
                let along = x * dx + y * dy;
                let side = x * dy - y * dx;
                if along < 0. || side.abs() > RADIUS {
                    return None;
                }
                let entry = (along - (RADIUS * RADIUS - side * side).sqrt()).max(0.);
                (entry <= REACH).then_some((p.id, entry))
            })
            .min_by(|a, b| a.1.total_cmp(&b.1).then(a.0.cmp(&b.0)))
    }

    pub(super) fn step(&mut self, dt: f64, now: f64) -> Option<(Hit, i32)> {
        let mut remaining = dt;
        let mut credit = None;
        let (dx, dy) = self.angle.sin_cos();
        if self.phase == Phase::Extend {
            let hit = self.first(dx, dy);
            let end = hit.map_or(REACH, |(_, d)| d);
            let travel = (end - self.length) / OUT;
            if travel <= remaining + EPS {
                remaining = (remaining - travel).max(0.);
                self.phase = Phase::Return;
                self.length = end;
                if let Some((id, _)) = hit {
                    let cast = self.cast.as_mut().unwrap();
                    cast.target = Some(id);
                    cast.contact = Some(now - remaining);
                }
            } else {
                self.length += remaining * OUT;
            }
        }
        if self.phase == Phase::Return {
            let travel = self.length / BACK;
            if travel <= remaining + EPS {
                remaining = (remaining - travel).max(0.);
                self.length = 0.;
                self.phase = Phase::Swing;
                let cast = self.cast.as_mut().unwrap();
                cast.docked = Some(now - remaining);
                if let Some(id) = cast.target {
                    let i = self.parcels.iter().position(|p| p.id == id).unwrap();
                    let parcel = self.parcels.remove(i);
                    credit = Some((
                        Hit {
                            x: ORIGIN.x,
                            y: ORIGIN.y,
                            bad: false,
                        },
                        parcel.value,
                    ));
                }
            } else {
                self.length -= remaining * BACK;
            }
        }
        if self.phase == Phase::Swing {
            self.swing += remaining * self.rate;
            self.angle = 1.30 * self.swing.sin();
        }
        self.hook = Point {
            x: ORIGIN.x + dx * self.length,
            y: ORIGIN.y + dy * self.length,
        };
        credit
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Arcade, Game, GameSpec, Mode, Outcome};

    fn game(target: i32) -> Game {
        Game::new(
            GameSpec {
                mode: Mode::Salvage,
                target,
                ..GameSpec::default()
            },
            17,
        )
    }
    fn board(g: &Game) -> &Salvage {
        let Some(Arcade::Salvage(b)) = g.snapshot().arcade else {
            panic!()
        };
        b
    }
    fn aim(g: &mut Game, angle: f64) {
        for _ in 0..400 {
            if board(g).phase == Phase::Swing && (board(g).angle - angle).abs() < 0.02 {
                return;
            }
            g.step(1. / 60., 0, 0, None);
        }
        panic!("missed angle {angle}");
    }
    fn collect(g: &mut Game, id: usize) {
        let (x, y, _) = SALVAGE_V1[id];
        aim(g, (x as f64 - ORIGIN.x).atan2(y as f64 - ORIGIN.y));
        let prior = g.count;
        g.tap(0., 0.);
        for _ in 0..130 {
            let serial = board(g).cast.as_ref().unwrap().id;
            g.tap(1., 2.);
            assert_eq!(board(g).cast.as_ref().unwrap().id, serial);
            assert_eq!(g.count, prior);
            g.step(1. / 60., 0, 0, None);
            if board(g).phase == Phase::Swing {
                let cast = board(g).cast.as_ref().unwrap();
                assert_eq!(cast.target, Some(id));
                assert!(cast.at < cast.contact.unwrap() && cast.contact < cast.docked);
                return;
            }
        }
        panic!("never docked");
    }
    #[test]
    fn all_parcels_reachable_and_third_delivery_wins() {
        let mut g = game(60);
        for (id, score) in [(0, 10), (1, 30), (2, 60)] {
            collect(&mut g, id);
            assert_eq!(g.count, score);
            assert_eq!(
                g.outcome,
                if score == 60 {
                    Outcome::Won
                } else {
                    Outcome::Running
                }
            );
        }
        g.tap(5., 5.);
        assert_eq!(board(&g).phase, Phase::Swing);
        let mut all = game(90);
        for id in 0..5 {
            collect(&mut all, id);
        }
        assert_eq!((all.count, all.outcome), (90, Outcome::Won));
    }
    #[test]
    fn replay_empty_and_nearest() {
        let mut s = Salvage::new(1);
        s.parcels.insert(
            0,
            Parcel {
                id: 8,
                x: 480.,
                y: 410.,
                value: 30,
            },
        );
        assert_eq!(s.first(0., 1.), Some((0, 168.)));
        let mut a = game(60);
        let mut b = game(60);
        for g in [&mut a, &mut b] {
            collect(g, 0);
            aim(g, 0.);
            g.tap(0., 0.);
            for _ in 0..110 {
                g.step(1. / 60., 0, 0, None);
            }
            assert_eq!(g.count, 10);
            assert_eq!(board(g).cast.as_ref().unwrap().target, None);
            assert_eq!(board(g).phase, Phase::Swing);
        }
        assert_eq!(a.snapshot(), b.snapshot());
    }
    #[test]
    fn return_on_deadline_scores_but_one_tick_late_does_not() {
        // Centre parcel is 168 units away, exactly 0.3 + 0.4 seconds of travel.
        for (late, expected) in [(0., Outcome::Won), (1. / 60., Outcome::Lost)] {
            let mut g = game(10);
            g.time = 45. - 0.7 + late;
            g.tap(0., 0.);
            for _ in 0..43 {
                g.step(1. / 60., 0, 0, None);
            }
            assert_eq!((g.time, g.outcome), (45., expected));
            assert_eq!(g.count, if late == 0. { 10 } else { 0 });
        }
    }
}
