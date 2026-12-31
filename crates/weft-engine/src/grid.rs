//! Coordinates shared by rectangular board games. Rows grow downwards.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Cell {
    pub row: usize,
    pub col: usize,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Grid {
    pub rows: usize,
    pub cols: usize,
}

impl Grid {
    pub fn index(self, cell: Cell) -> Option<usize> {
        if cell.row >= self.rows || cell.col >= self.cols {
            return None;
        }
        cell.row.checked_mul(self.cols)?.checked_add(cell.col)
    }

    pub fn cell(self, index: usize) -> Option<Cell> {
        let row = index.checked_div(self.cols)?;
        (row < self.rows).then(|| Cell {
            row,
            col: index % self.cols,
        })
    }

    pub fn neighbors(self, cell: Cell) -> impl Iterator<Item = Cell> {
        let inside = self.index(cell).is_some();
        [(-1, 0), (0, -1), (0, 1), (1, 0)]
            .into_iter()
            .filter_map(move |(dr, dc)| {
                let next = Cell {
                    row: cell.row.checked_add_signed(dr)?,
                    col: cell.col.checked_add_signed(dc)?,
                };
                (inside && self.index(next).is_some()).then_some(next)
            })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn four_way_neighbors_do_not_wrap_or_include_diagonals() {
        let grid = Grid { rows: 3, cols: 5 };
        for (i, expected) in [
            (0, vec![1, 5]),
            (4, vec![3, 9]),
            (7, vec![2, 6, 8, 12]),
            (14, vec![9, 13]),
        ] {
            let cell = grid.cell(i).unwrap();
            assert_eq!(grid.index(cell), Some(i));
            assert_eq!(
                grid.neighbors(cell)
                    .map(|n| grid.index(n).unwrap())
                    .collect::<Vec<_>>(),
                expected
            );
        }
        assert_eq!(grid.cell(15), None);
        assert_eq!(grid.neighbors(Cell { row: 3, col: 0 }).count(), 0);
        assert_eq!(Grid { rows: 2, cols: 0 }.cell(0), None);
    }
}
