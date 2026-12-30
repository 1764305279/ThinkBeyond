use super::{EPS, Hit, Random};
use serde::Serialize;

#[derive(Debug, PartialEq, Serialize)]
pub struct Burrow {
    pub x: f64,
    pub y: f64,
    pub open: bool,
    pub bad: bool,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Mole {
    pub holes: Vec<Burrow>,
    pub remaining: f64,
    pub period: f64,
    #[serde(skip)]
    occupied: [usize; 3],
}

impl Mole {
    pub(super) fn new(speed: usize, rng: &mut Random) -> Self {
        let period = [1.8, 1.4, 1.05][speed];
        let mut board = Self {
            holes: (0..9)
                .map(|i| Burrow {
                    x: 240. + 240. * f64::from(i % 3),
                    y: 151. + 142. * f64::from(i / 3),
                    open: false,
                    bad: false,
                })
                .collect(),
            remaining: period,
            period,
            occupied: [usize::MAX; 3],
        };
        board.pop(rng);
        board
    }

    fn pop(&mut self, rng: &mut Random) {
        // No instant repeat under the pointer, even after an early hit.
        let mut vacant: Vec<_> = (0..9).filter(|i| !self.occupied.contains(i)).collect();
        rng.shuffle(&mut vacant);
        for hole in &mut self.holes {
            hole.open = false;
            hole.bad = false;
        }
        self.occupied.copy_from_slice(&vacant[..3]);
        for (index, slot) in self.occupied.iter().enumerate() {
            self.holes[*slot].open = true;
            self.holes[*slot].bad = index == 2;
        }
    }

    pub(super) fn step(&mut self, dt: f64, rng: &mut Random) {
        self.remaining -= dt;
        if self.remaining < EPS {
            self.remaining += self.period;
            self.pop(rng);
        }
    }

    pub(super) fn tap(&mut self, x: f64, y: f64) -> Option<Hit> {
        let hole = self
            .holes
            .iter_mut()
            .find(|h| h.open && ((h.x - x) / 82.).powi(2) + ((h.y - y) / 68.).powi(2) <= 1.)?;
        hole.open = false;
        Some(Hit {
            x: hole.x,
            y: hole.y,
            bad: hole.bad,
        })
    }
}
