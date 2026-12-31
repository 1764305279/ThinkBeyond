//! Flower garden v1. Only a finished, fully refilled board reaches the host.
use crate::grid::{Cell, Grid};
use crate::{Hit, Random};
use serde::Serialize;
use weft_spec::{GARDEN_POINTS, GARDEN_SIDE as SIDE};

const GRID: Grid = Grid {
    rows: SIDE,
    cols: SIDE,
};
const PITCH: f64 = 74.;
const LEFT: f64 = 480. - SIDE as f64 * PITCH / 2.;
const TOP: f64 = 76.;

#[derive(Debug, PartialEq, Serialize)]
pub struct Flower {
    pub x: f64,
    pub y: f64,
    pub color: u8,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Garden {
    pub version: u8,
    pub side: usize,
    pub pitch: f64,
    pub colors: u8,
    pub points: i32,
    pub flowers: Vec<Flower>,
    pub playable: bool,
}

impl Garden {
    pub(super) fn new(colors: u8, rng: &mut Random) -> Self {
        let flowers = (0..SIDE * SIDE)
            .map(|i| {
                let Cell { row, col } = GRID.cell(i).unwrap();
                Flower {
                    x: LEFT + (col as f64 + 0.5) * PITCH,
                    y: TOP + (row as f64 + 0.5) * PITCH,
                    color: rng.range(0., colors.into()) as u8,
                }
            })
            .collect();
        let mut board = Self {
            version: 1,
            side: SIDE,
            pitch: PITCH,
            colors,
            points: GARDEN_POINTS,
            flowers,
            playable: true,
        };
        // Never start a game with no moves. Later dead ends are part of play.
        if !board.has_move() {
            board.flowers[1].color = board.flowers[0].color;
        }
        board
    }

    fn adjacent(index: usize) -> impl Iterator<Item = usize> {
        GRID.neighbors(GRID.cell(index).unwrap())
            .map(|c| GRID.index(c).unwrap())
    }

    fn has_move(&self) -> bool {
        self.flowers
            .iter()
            .enumerate()
            .any(|(i, f)| Self::adjacent(i).any(|j| j > i && self.flowers[j].color == f.color))
    }

    pub(super) fn tap(&mut self, x: f64, y: f64, rng: &mut Random) -> Option<(Hit, i32)> {
        let i = self.flowers.iter().position(|f| {
            (f.x - PITCH / 2. ..f.x + PITCH / 2.).contains(&x)
                && (f.y - PITCH / 2. ..f.y + PITCH / 2.).contains(&y)
        })?;
        let mut removed = [false; SIDE * SIDE];
        let mut pending = vec![i];
        removed[i] = true;
        let mut count = 0;
        while let Some(current) = pending.pop() {
            count += 1;
            for next in Self::adjacent(current) {
                if !removed[next] && self.flowers[next].color == self.flowers[i].color {
                    removed[next] = true;
                    pending.push(next);
                }
            }
        }
        if count < 2 {
            return None;
        }
        let hit = Hit {
            x: self.flowers[i].x,
            y: self.flowers[i].y,
            bad: false,
        };
        // Stable gravity, then refill from the top. No intermediate loss or chain score.
        for col in 0..SIDE {
            let mut empty = SIDE;
            for row in (0..SIDE).rev() {
                let src = row * SIDE + col;
                if !removed[src] {
                    empty -= 1;
                    self.flowers[empty * SIDE + col].color = self.flowers[src].color;
                }
            }
            for row in 0..empty {
                self.flowers[row * SIDE + col].color = rng.range(0., self.colors.into()) as u8;
            }
        }
        self.playable = self.has_move();
        Some((hit, count * GARDEN_POINTS))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Arcade, Game, GameSpec, Mode, Outcome};

    fn game(target: i32, seed: u32) -> Game {
        Game::new(
            GameSpec {
                mode: Mode::Garden,
                target,
                lives: 3,
                ..GameSpec::default()
            },
            seed,
        )
    }
    fn garden(g: &mut Game) -> &mut Garden {
        let Some(Arcade::Garden(b)) = &mut g.arcade else {
            panic!()
        };
        b
    }
    fn checked(g: &mut Game) {
        for (i, f) in garden(g).flowers.iter_mut().enumerate() {
            f.color = ((i / SIDE + i % SIDE) % 2) as u8;
        }
    }
    fn tap(g: &mut Game, i: usize) {
        let f = &garden(g).flowers[i];
        let (x, y) = (f.x, f.y);
        g.tap(x, y);
    }

    #[test]
    fn diagonal_singletons_and_outside_taps_do_not_change_the_game_or_rng() {
        let mut a = game(120, 5);
        let mut b = game(120, 5);
        checked(&mut a);
        checked(&mut b);
        tap(&mut a, 7);
        for (x, y) in [
            (LEFT - 0.01, TOP),
            (LEFT, TOP - 0.01),
            (LEFT + 6. * PITCH, TOP),
            (LEFT, TOP + 6. * PITCH),
            (f64::NAN, 100.),
        ] {
            a.tap(x, y);
        }
        assert_eq!(a.snapshot(), b.snapshot());
        assert_eq!(a.rng.0, b.rng.0);
        assert_eq!(a.outcome, Outcome::Running);
    }

    #[test]
    fn flood_fill_scores_each_flower_once_and_falls_in_column_order() {
        let mut g = game(120, 2);
        checked(&mut g);
        for i in [12, 13, 18, 19, 20, 27] {
            garden(&mut g).flowers[i].color = 2;
        }
        tap(&mut g, 12);
        assert_eq!(g.count, 50); // 27 only touches diagonally.
        let b = garden(&mut g);
        assert_eq!(b.flowers[27].color, 2);
        assert_eq!((b.flowers[12].color, b.flowers[18].color), (0, 1));
        assert_eq!(b.flowers.len(), 36);
        assert!(b.flowers.iter().all(|f| f.color < 3));
    }

    #[test]
    fn only_the_refilled_board_decides_dead_ends_and_goal_takes_priority() {
        // Remove the only pair. A top-up can either restore a move or leave
        // the checkerboard unplayable. The same move wins at a 20-point goal.
        let mut outcomes = [false; 2];
        for seed in 0..64 {
            for target in [20, 30] {
                let mut g = game(target, seed);
                checked(&mut g);
                garden(&mut g).flowers[0].color = 2;
                garden(&mut g).flowers[1].color = 2;
                tap(&mut g, 1);
                assert_eq!(g.count, 20);
                let playable = garden(&mut g).playable;
                outcomes[playable as usize] = true;
                assert_eq!(
                    g.outcome,
                    if target == 20 {
                        Outcome::Won
                    } else if playable {
                        Outcome::Running
                    } else {
                        Outcome::Lost
                    }
                );
                if g.outcome != Outcome::Running {
                    let state = garden(&mut g)
                        .flowers
                        .iter()
                        .map(|f| f.color)
                        .collect::<Vec<_>>();
                    tap(&mut g, 1);
                    assert_eq!(g.count, 20);
                    assert!(garden(&mut g).flowers.iter().map(|f| f.color).eq(state));
                }
            }
        }
        assert_eq!(outcomes, [true, true]);
    }

    #[test]
    fn seeded_play_restarts_identically_and_timeout_blocks_harvest() {
        for colors in 2..=6 {
            for seed in 0..20 {
                let cfg = GameSpec {
                    mode: Mode::Garden,
                    lives: colors,
                    target: 360,
                    ..GameSpec::default()
                };
                let mut a = Game::new(cfg, seed);
                let mut b = Game::new(cfg, seed);
                for _ in 0..18 {
                    assert_eq!(a.snapshot(), b.snapshot());
                    if a.outcome != Outcome::Running {
                        break;
                    }
                    let flowers = &garden(&mut a).flowers;
                    let i = (0..36)
                        .find(|&i| {
                            Garden::adjacent(i).any(|j| flowers[i].color == flowers[j].color)
                        })
                        .unwrap();
                    for g in [&mut a, &mut b] {
                        g.step(0.05, 0, 0, None);
                        tap(g, i);
                    }
                }
                assert_eq!(a.snapshot(), b.snapshot());
                assert_ne!(a.outcome, Outcome::Running);
            }
        }
        let mut g = game(10, 5);
        g.time = 44.99;
        g.step(0.05, 0, 0, None);
        for i in 0..36 {
            tap(&mut g, i);
        }
        assert_eq!((g.count, g.outcome), (0, Outcome::Lost));
    }
}
