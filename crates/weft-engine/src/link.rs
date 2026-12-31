//! Star chart v1. A pair clears immediately. Neither automatic shuffling nor
//! visual feedback consumes an input, changes the timer, or awards points.
use crate::grid::{Cell, Grid};
use crate::{Hit, Point, Random, grid_path};
use serde::Serialize;

const SYMBOLS: usize = 8;

#[derive(Debug, PartialEq, Serialize)]
pub struct Star {
    pub x: f64,
    pub y: f64,
    pub pattern: Option<u8>,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Notice {
    Mismatch,
    Blocked,
    Shuffled,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Link {
    pub version: u8,
    pub rows: usize,
    pub cols: usize,
    pub pitch: f64,
    pub stars: Vec<Star>,
    pub selected: Option<usize>,
    pub path: Vec<Point>,
    pub notice: Option<Notice>,
    #[serde(skip)]
    feedback_left: f64,
}

impl Link {
    pub(super) fn new(pairs: usize, rng: &mut Random) -> Self {
        let rows = match pairs {
            1 => 1,
            2..=6 => 2,
            7..=9 => 3,
            _ => 4,
        };
        let cols = (2 * pairs).div_ceil(rows);
        let grid = Grid { rows, cols };
        // Keep even the outer lane within the 960x540 world below the HUD.
        let pitch = (440. / (rows + 1) as f64).min(112.);
        let mut patterns = (0..pairs)
            .flat_map(|p| [Some((p % SYMBOLS) as u8); 2])
            .collect::<Vec<_>>();
        patterns.resize(rows * cols, None);
        rng.shuffle(&mut patterns);
        let stars = patterns
            .into_iter()
            .enumerate()
            .map(|(i, pattern)| {
                let Cell { row, col } = grid.cell(i).unwrap();
                Star {
                    x: 480. + (col as f64 - (cols - 1) as f64 / 2.) * pitch,
                    y: 296. + (row as f64 - (rows - 1) as f64 / 2.) * pitch,
                    pattern,
                }
            })
            .collect();
        let mut board = Self {
            version: 1,
            rows,
            cols,
            pitch,
            stars,
            selected: None,
            path: vec![],
            notice: None,
            feedback_left: 0.,
        };
        board.ensure_move(rng);
        board
    }

    fn occupied(&self) -> Vec<bool> {
        self.stars.iter().map(|s| s.pattern.is_some()).collect()
    }

    fn connection(&self, mask: &[bool], a: usize, b: usize) -> Option<Vec<Cell>> {
        if self.stars[a].pattern != self.stars[b].pattern {
            return None;
        }
        grid_path::route(
            Grid {
                rows: self.rows,
                cols: self.cols,
            },
            mask,
            a,
            b,
        )
    }

    fn first_move(&self) -> Option<(usize, usize)> {
        let mask = self.occupied();
        for a in 0..mask.len() {
            if !mask[a] {
                continue;
            }
            for b in a + 1..mask.len() {
                if self.connection(&mask, a, b).is_some() {
                    return Some((a, b));
                }
            }
        }
        None
    }

    /// Permute only the live symbols. The first two occupied positions in
    /// row-major order are always connected: straight in one row, otherwise
    /// across the empty part of the first row and down to the second star.
    /// Placing a pair there guarantees progress without a random retry loop.
    fn ensure_move(&mut self, rng: &mut Random) -> bool {
        if self.first_move().is_some() {
            return false;
        }
        let mut remaining: Vec<_> = self.stars.iter().filter_map(|s| s.pattern).collect();
        if remaining.is_empty() {
            return false;
        }
        rng.shuffle(&mut remaining);
        let mate = (1..remaining.len())
            .find(|&i| remaining[i] == remaining[0])
            .expect("pairs are removed together");
        remaining.swap(1, mate);
        for (s, pattern) in self
            .stars
            .iter_mut()
            .filter(|s| s.pattern.is_some())
            .zip(remaining)
        {
            s.pattern = Some(pattern);
        }
        true
    }

    pub(super) fn step(&mut self, dt: f64) {
        if self.feedback_left > 0. {
            self.feedback_left -= dt;
            if self.feedback_left <= 0. {
                self.path.clear();
                self.notice = None;
            }
        }
    }

    pub(super) fn tap(&mut self, x: f64, y: f64, rng: &mut Random) -> Option<Hit> {
        let half = self.pitch / 2.;
        let i = self.stars.iter().position(|s| {
            s.pattern.is_some()
                && (s.x - half..s.x + half).contains(&x)
                && (s.y - half..s.y + half).contains(&y)
        })?;
        self.path.clear();
        self.notice = None;
        let Some(a) = self.selected.take() else {
            self.selected = Some(i);
            return None;
        };
        if a == i {
            return None;
        }
        let Some(route) = self.connection(&self.occupied(), a, i) else {
            self.notice = Some(if self.stars[a].pattern == self.stars[i].pattern {
                Notice::Blocked
            } else {
                Notice::Mismatch
            });
            self.feedback_left = 1.;
            return None;
        };
        let origin = &self.stars[0];
        self.path = route
            .into_iter()
            .map(|c| Point {
                x: origin.x + (c.col as f64 - 1.) * self.pitch,
                y: origin.y + (c.row as f64 - 1.) * self.pitch,
            })
            .collect();
        self.stars[a].pattern = None;
        self.stars[i].pattern = None;
        self.feedback_left = 0.45;
        if self.ensure_move(rng) {
            self.notice = Some(Notice::Shuffled);
            self.feedback_left = 1.25;
        }
        Some(Hit {
            x: self.stars[i].x,
            y: self.stars[i].y,
            bad: false,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Arcade, Game, Outcome};
    use weft_spec::{GameSpec, LINK_MAX_PAIRS, Mode};

    fn game(target: i32, seed: u32) -> Game {
        Game::new(
            GameSpec {
                mode: Mode::Link,
                target,
                time: 10,
                ..GameSpec::default()
            },
            seed,
        )
    }

    fn board(g: &Game) -> &Link {
        let Some(Arcade::Link(b)) = &g.arcade else {
            panic!()
        };
        b
    }

    fn arrange(g: &mut Game, tiles: &[u8]) {
        let Some(Arcade::Link(b)) = &mut g.arcade else {
            panic!()
        };
        assert_eq!(b.stars.len(), tiles.len());
        for (s, &p) in b.stars.iter_mut().zip(tiles) {
            s.pattern = Some(p)
        }
    }

    fn tap(g: &mut Game, index: usize) {
        let s = &board(g).stars[index];
        g.tap(s.x, s.y)
    }

    fn multiset(g: &Game) -> Vec<u8> {
        let mut patterns: Vec<_> = board(g).stars.iter().filter_map(|s| s.pattern).collect();
        patterns.sort_unstable();
        patterns
    }

    #[test]
    fn only_distinct_matching_reachable_stars_clear_once() {
        let mut g = game(2, 9);
        arrange(&mut g, &[0, 1, 1, 0]);
        tap(&mut g, 0);
        g.tap(f64::NAN, 0.);
        g.tap(0., 0.);
        assert_eq!(board(&g).selected, Some(0));
        tap(&mut g, 0);
        assert_eq!(board(&g).selected, None);
        tap(&mut g, 0);
        tap(&mut g, 1);
        assert_eq!(board(&g).notice, Some(Notice::Mismatch));
        tap(&mut g, 0);
        tap(&mut g, 3);
        assert_eq!(board(&g).notice, Some(Notice::Blocked));
        assert_eq!(multiset(&g), [0, 0, 1, 1]);
        assert!(g.snapshot().events.is_empty());
        assert_eq!((g.count, g.hp), (0, 3));
        g.step(0., 0, 0, None);
        assert!(board(&g).notice.is_some());
        for _ in 0..21 {
            g.step(0.05, 0, 0, None);
        }
        assert!(board(&g).notice.is_none());
    }

    #[test]
    fn outer_lane_is_visible_and_empty_tiles_are_inert() {
        let mut g = game(3, 7);
        arrange(&mut g, &[0, 1, 0, 2, 1, 2]);
        tap(&mut g, 0);
        tap(&mut g, 2);
        let b = board(&g);
        assert_eq!(b.path.len(), 4);
        assert_eq!(b.path[1].y, b.stars[0].y - b.pitch);
        assert_eq!(b.path[2].x, b.stars[2].x);
        assert_eq!(b.notice, None);
        assert_eq!(g.snapshot().events.len(), 1);
        assert_eq!(g.count, 1);
        tap(&mut g, 0);
        assert!(board(&g).selected.is_none());
        assert_eq!(multiset(&g), [1, 1, 2, 2]);
        for _ in 0..10 {
            g.step(0.05, 0, 0, None);
        }
        assert!(board(&g).path.is_empty());
        tap(&mut g, 1);
        tap(&mut g, 4);
        tap(&mut g, 3);
        tap(&mut g, 5);
        assert_eq!(board(&g).path.len(), 2);
        assert_eq!((g.count, g.outcome), (3, Outcome::Won));
        assert_eq!(board(&g).notice, None);
        assert!(multiset(&g).is_empty());
    }

    #[test]
    fn deadlock_after_a_match_reshuffles_only_live_pairs_and_guarantees_a_move() {
        for seed in 0..64 {
            let mut g = game(3, seed);
            arrange(&mut g, &[0, 1, 2, 1, 0, 2]);
            tap(&mut g, 2);
            tap(&mut g, 5);
            let b = board(&g);
            assert_eq!(b.notice, Some(Notice::Shuffled));
            assert_eq!(b.occupied(), [true, true, false, true, true, false]);
            assert_eq!(multiset(&g), [0, 0, 1, 1]);
            assert!(b.first_move().is_some());
            assert_eq!((g.count, g.time, g.outcome), (1, 0., Outcome::Running));
            assert_eq!(b.selected, None);
            assert_eq!(g.snapshot().events.len(), 1);
        }
    }

    #[test]
    fn all_pair_counts_play_to_completion_and_replay_exactly() {
        for pairs in 1..=LINK_MAX_PAIRS {
            for seed in 0..32 {
                let (mut a, mut b) = (game(pairs, seed), game(pairs, seed));
                assert_eq!(a.snapshot(), b.snapshot());
                for n in 0..pairs {
                    let symbols = multiset(&a);
                    assert_eq!(symbols.len(), (pairs - n) as usize * 2);
                    assert!(symbols.as_chunks::<2>().0.iter().all(|p| p[0] == p[1]));
                    let (i, j) = board(&a).first_move().expect("stuck board");
                    for index in [i, j] {
                        for g in [&mut a, &mut b] {
                            g.step(0.05, 0, 0, None);
                            tap(g, index);
                        }
                        assert_eq!(a.snapshot(), b.snapshot());
                    }
                    assert_eq!(a.count, n + 1);
                    assert!(
                        board(&a)
                            .path
                            .iter()
                            .all(|p| (0.0..960.).contains(&p.x) && (70.0..540.).contains(&p.y))
                    );
                }
                assert_eq!(a.outcome, Outcome::Won);
                assert!(multiset(&a).is_empty());
            }
        }
    }

    #[test]
    fn final_pair_before_deadline_wins_but_timeout_and_results_are_final() {
        assert_eq!(
            multiset(&game(i32::MAX, 0)).len(),
            2 * LINK_MAX_PAIRS as usize
        );
        for finish in [false, true] {
            let mut g = game(0, 123);
            tap(&mut g, 0);
            g.time = 9.999;
            if finish {
                tap(&mut g, 1)
            }
            g.step(0.05, 0, 0, None);
            tap(&mut g, 1);
            assert_eq!(g.outcome, if finish { Outcome::Won } else { Outcome::Lost });
            assert_eq!(g.count, i32::from(finish));
            assert_eq!(multiset(&g).len(), if finish { 0 } else { 2 });
            assert!(g.snapshot().events.is_empty());
        }
    }
}
