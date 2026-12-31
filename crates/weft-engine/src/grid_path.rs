//! Orthogonal connections on a rectangular board, with one empty border.
//! Inputs are indices in the original grid. The returned vertices include
//! both endpoints in the padded grid: (1, 1) is the first board cell.
use crate::grid::{Cell, Grid};

/// Find a clear path of at most three straight segments between two occupied
/// cells. Prefer fewer turns, then shorter paths. Tile identity is irrelevant.
pub fn route(grid: Grid, occupied: &[bool], from: usize, to: usize) -> Option<Vec<Cell>> {
    if grid.rows.checked_mul(grid.cols)? != occupied.len()
        || from == to
        || !*occupied.get(from)?
        || !*occupied.get(to)?
    {
        return None;
    }
    let padded = |i| {
        grid.cell(i).map(|c| Cell {
            row: c.row + 1,
            col: c.col + 1,
        })
    };
    let a = padded(from)?;
    let b = padded(to)?;
    let empty = |c: Cell| {
        c.row == 0
            || c.col == 0
            || c.row > grid.rows
            || c.col > grid.cols
            || !occupied[(c.row - 1) * grid.cols + c.col - 1]
    };
    let clear = |u: Cell, v: Cell| {
        if u.row == v.row {
            (u.col.min(v.col) + 1..u.col.max(v.col)).all(|col| empty(Cell { row: u.row, col }))
        } else {
            debug_assert_eq!(u.col, v.col);
            (u.row.min(v.row) + 1..u.row.max(v.row)).all(|row| empty(Cell { row, col: u.col }))
        }
    };
    if (a.row == b.row || a.col == b.col) && clear(a, b) {
        return Some(vec![a, b]);
    }
    // Every other route has a vertical middle column or a horizontal middle
    // row. A zero-length first or last segment gives the one-turn cases.
    let vertical = (0..=grid.cols + 1)
        .filter(|_| a.row != b.row)
        .map(|col| (Cell { col, ..a }, Cell { col, ..b }));
    let horizontal = (0..=grid.rows + 1)
        .filter(|_| a.col != b.col)
        .map(|row| (Cell { row, ..a }, Cell { row, ..b }));
    let (u, v) = vertical
        .chain(horizontal)
        .filter(|&(u, v)| {
            (u == a || empty(u))
                && (v == b || empty(v))
                && clear(a, u)
                && clear(u, v)
                && clear(v, b)
        })
        .min_by_key(|&(u, v)| {
            let distance = |x: Cell, y: Cell| x.col.abs_diff(y.col) + x.row.abs_diff(y.row);
            (
                u != a && v != b,
                distance(a, u) + distance(u, v) + distance(v, b),
            )
        })?;
    let mut path = vec![a, u, v, b];
    path.dedup();
    Some(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn path(lines: &[&str]) -> Option<Vec<Cell>> {
        let grid = Grid {
            rows: lines.len(),
            cols: lines[0].len(),
        };
        let board = lines.concat();
        let occupied = board.bytes().map(|c| c != b'.').collect::<Vec<_>>();
        route(grid, &occupied, board.find('A')?, board.find('B')?)
    }

    #[test]
    fn straight_and_one_turn_paths_have_no_redundant_corners() {
        assert_eq!(path(&["A..B"]).unwrap().len(), 2);
        assert_eq!(
            path(&["A#", ".B"]).unwrap(),
            [
                Cell { row: 1, col: 1 },
                Cell { row: 2, col: 1 },
                Cell { row: 2, col: 2 }
            ]
        );
    }

    #[test]
    fn two_turns_can_cross_only_empty_cells() {
        let p = path(&["#####", "#A.##", "##.B#", "#####"]).unwrap();
        assert_eq!(
            p,
            [
                Cell { row: 2, col: 2 },
                Cell { row: 2, col: 3 },
                Cell { row: 3, col: 3 },
                Cell { row: 3, col: 4 }
            ]
        );
        assert!(path(&["#####", "#A###", "##.B#", "#####"]).is_none());
        // The only corridor is right, down, right, down.
        assert!(path(&["#####", "#A.##", "##..#", "###B#", "#####"]).is_none());
    }

    #[test]
    fn outside_lane_is_one_cell_wide_on_all_four_sides() {
        for (lines, corner) in [
            (vec!["A#B", "###"], Cell { row: 0, col: 1 }),
            (vec!["###", "A#B"], Cell { row: 3, col: 1 }),
            (vec!["A#", "##", "B#"], Cell { row: 1, col: 0 }),
            (vec!["#A", "##", "#B"], Cell { row: 1, col: 3 }),
        ] {
            let p = path(&lines).unwrap();
            assert_eq!(p.len(), 4);
            assert_eq!(p[1], corner);
        }
        // Opposite corners on a full board require at least three turns.
        assert!(path(&["A##", "###", "##B"]).is_none());
    }

    #[test]
    fn endpoints_must_be_distinct_occupied_and_in_bounds() {
        let g = Grid { rows: 1, cols: 2 };
        for (mask, i, j) in [
            ([true, true], 0, 0),
            ([true, false], 0, 1),
            ([true, true], 0, 2),
        ] {
            assert!(route(g, &mask, i, j).is_none());
        }
        assert!(route(g, &[], 0, 1).is_none());
        assert!(
            route(
                Grid {
                    rows: usize::MAX,
                    cols: 2
                },
                &[],
                0,
                1
            )
            .is_none()
        );
    }

    // Independent oracle: walk the four neighbors one cell at a time, keeping
    // the best turn count per incoming axis. Include the border in the walk.
    fn walk(mask: &[bool], start: usize, end: usize) -> Option<usize> {
        let outer = Grid { rows: 5, cols: 5 };
        let inner = Grid { rows: 3, cols: 3 };
        let pad = |i: usize| Cell {
            row: i / 3 + 1,
            col: i % 3 + 1,
        };
        let mut best = [[3; 2]; 25];
        let mut pending = vec![(pad(start), 0, 0), (pad(start), 1, 0)];
        while let Some((p, axis, turns)) = pending.pop() {
            let seen = &mut best[outer.index(p).unwrap()][axis];
            if turns >= *seen {
                continue;
            }
            *seen = turns;
            if p == pad(end) {
                continue;
            }
            for n in outer.neighbors(p) {
                if n.row > 0
                    && n.col > 0
                    && inner
                        .index(Cell {
                            row: n.row - 1,
                            col: n.col - 1,
                        })
                        .is_some_and(|i| mask[i] && i != end)
                {
                    continue;
                }
                let next = usize::from(n.row != p.row);
                pending.push((n, next, turns + usize::from(next != axis)));
            }
        }
        best[outer.index(pad(end)).unwrap()]
            .into_iter()
            .min()
            .filter(|&t| t <= 2)
    }

    #[test]
    fn every_three_by_three_occupancy_matches_four_way_walk() {
        let g = Grid { rows: 3, cols: 3 };
        for bits in 0..512 {
            let mask: [bool; 9] = std::array::from_fn(|i| bits & (1 << i) != 0);
            for a in 0..9 {
                for b in a + 1..9 {
                    if !mask[a] || !mask[b] {
                        continue;
                    }
                    assert_eq!(
                        route(g, &mask, a, b).map(|p| p.len() - 2),
                        walk(&mask, a, b),
                        "{bits:b}: {a} -> {b}"
                    );
                }
            }
        }
    }
}
