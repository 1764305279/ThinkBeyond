//! A finite reservoir of water flows through channels dug in a 960 × 540 hillside.
use crate::{EPS, Point, Random, terrain::HeightMap};
use serde::Serialize;
use weft_spec::{TerrainSpec, WaterSpec};

const COLS: usize = 80;
const ROWS: usize = 45;
const CELL: usize = 12;
const BRUSH: f64 = 32.;
const FLOW_HZ: f64 = 30.;
const INTAKE_ROW: usize = 36;
const ROCK_ROWS: std::ops::Range<usize> = 13..39;
const HALF_WIDTH: usize = 7;

// Geometry is in cells. A pool is (center column, half-width, depth) and a
// rock is (left column, top row, width, height), with chamfered corners.
type Pool = (usize, usize, usize);

#[derive(Clone, Copy)]
struct Level<'a> {
    bath: usize,
    pools: &'a [Pool],
    rocks: &'static [(usize, usize, usize, usize)],
}

const LEVELS: [Level<'static>; 3] = [
    Level {
        bath: 55,
        pools: &[(22, 8, 6)],
        rocks: &[
            (4, 22, 16, 7),
            (46, 14, 18, 7),
            (25, 31, 13, 7),
            (67, 25, 9, 5),
        ],
    },
    Level {
        bath: 23,
        pools: &[(60, 8, 6)],
        rocks: &[(29, 16, 22, 7), (8, 15, 12, 8), (60, 28, 15, 6)],
    },
    Level {
        bath: 40,
        pools: &[(16, 5, 3), (64, 5, 3)],
        rocks: &[
            (20, 17, 12, 8),
            (48, 17, 12, 8),
            (35, 9, 10, 8),
            (4, 32, 13, 6),
            (63, 32, 13, 6),
        ],
    },
];

/// Temporary, immutable inputs to the same grid that digging and flow use.
/// Deriving each stage directly also lets a player retry or skip to stage 3.
struct Hillside {
    bath: usize,
    pools: Vec<Pool>,
    surface: HeightMap,
    rock_heights: HeightMap,
    level: i32,
}

impl Hillside {
    fn generate(seed: u32, level: i32) -> Self {
        let mut rng = Random((u64::from(seed) << 32) | level as u64);
        let terrain = TerrainSpec {
            version: 1,
            seed: rng.next_u64() as u32,
            width: COLS as u16,
            height: ROWS as u16,
            scale: 12,
            roughness: 36,
        };
        // Only row zero shapes the surface. Rocks use a separate band of
        // the same world, without drawing another seed for the second map.
        let surface = HeightMap::generate_region(terrain, 0..terrain.width, 0..1)
            .expect("surface fits the water grid");
        let rock_heights = HeightMap::generate_region(
            terrain,
            0..terrain.width,
            ROCK_ROWS.start as u16..ROCK_ROWS.end as u16,
        )
        .expect("rock rows fit the water grid");
        let mut pick = |choices| (rng.next_u64() % choices) as usize;
        let (bath, pools) = if level == 3 {
            let bath = 34 + pick(13);
            (
                bath,
                vec![(bath - 17 - pick(9), 5, 3), (bath + 17 + pick(9), 5, 3)],
            )
        } else {
            let source = 13 + pick(17);
            let goal = source + 20 + pick(13);
            let mirror = pick(2) == 1;
            let place = |x| if mirror { COLS - x } else { x };
            (place(goal), vec![(place(source), 8, 6)])
        };
        Self {
            bath,
            pools,
            surface,
            rock_heights,
            level,
        }
    }

    fn rock(&self, x: usize, y: usize) -> bool {
        if !ROCK_ROWS.contains(&y) {
            return false;
        }
        // Reserve a downhill band of diggable soil around each route. Cell
        // centers are offset by half a cell. Widen the horizontal clearance
        // on steep diagonals so a whole brush fits perpendicular to the path.
        for &(source, _, _) in &self.pools {
            let (top, bottom) = match self.level {
                1 => (8., 35.),
                2 => (20., 32.),
                _ => (6., 35.),
            };
            let t = ((y as f64 + 0.5 - top) / (bottom - top)).clamp(0., 1.);
            let center = source as f64 + t * (self.bath as f64 - source as f64);
            let slope = (self.bath as f64 - source as f64) / (bottom - top);
            let radius = BRUSH / CELL as f64 + 1.;
            if (x as f64 + 0.5 - center).powi(2) <= radius.powi(2) * (1. + slope * slope) {
                return false;
            }
            // A shelf in stage two makes the player dig down before turning.
            if self.level == 2
                && y <= 19
                && (source.min(self.bath)..source.max(self.bath)).contains(&x)
            {
                return true;
            }
        }
        self.rock_heights.heights()[(y - ROCK_ROWS.start) * COLS + x] >= 159
    }
}

impl Level<'_> {
    fn terrain(&self, x: usize, y: usize, hills: Option<&Hillside>) -> char {
        let surface = match hills {
            Some(h) => 4 + usize::from(h.surface.heights()[x]) / 40,
            None => [6, 5, 6, 7, 6, 6, 5, 6][(x / 4) % 8],
        };
        let lip = self
            .pools
            .iter()
            .any(|&(center, radius, _)| (center - radius - 3..center + radius + 3).contains(&x));
        if y < if lip { 4 } else { surface } {
            return '.';
        }
        if y >= INTAKE_ROW - 2 && (self.bath - 9..self.bath + 9).contains(&x) {
            return '.';
        }
        if let Some(h) = hills {
            return if h.rock(x, y) { '#' } else { 's' };
        }
        for &(left, top, width, height) in self.rocks {
            if (left..left + width).contains(&x) && (top..top + height).contains(&y) {
                let dx = (x - left).min(left + width - x - 1);
                let dy = (y - top).min(top + height - y - 1);
                if dx + dy >= 2 {
                    return '#';
                }
            }
        }
        's'
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum WaterOutcome {
    Running,
    Cleared,
    Won,
    Lost,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Bath {
    pub x: usize,
    pub y: usize,
    pub width: usize,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct WaterSnapshot<'a> {
    pub grid: &'a [String],
    pub drops: Vec<Point>,
    pub bath: Bath,
    pub level: i32,
    pub dug: usize,
    pub count: i32,
    pub time: f64,
    pub outcome: WaterOutcome,
    pub drained: bool,
}

pub struct WaterGame {
    spec: WaterSpec,
    grid: Vec<String>,
    water: Vec<[bool; COLS]>,
    bath: usize,
    dug: usize,
    count: i32,
    // Includes water that has already reached the bath. Only leaks reduce it.
    available: i32,
    time: f64,
    tick: usize,
    outcome: WaterOutcome,
}

fn center(cell: usize) -> f64 {
    (cell * CELL + CELL / 2) as f64
}

impl WaterGame {
    pub fn new(spec: WaterSpec) -> Result<Self, String> {
        spec.validate()?;
        Ok(Self::start(spec))
    }

    fn start(spec: WaterSpec) -> Self {
        let hills = spec
            .terrain_seed
            .map(|seed| Hillside::generate(seed, spec.level));
        let level = match &hills {
            Some(h) => Level {
                bath: h.bath,
                pools: &h.pools,
                rocks: &[],
            },
            None => LEVELS[spec.level as usize - 1],
        };
        let mut grid: Vec<String> = (0..ROWS)
            .map(|y| {
                (0..COLS)
                    .map(|x| level.terrain(x, y, hills.as_ref()))
                    .collect()
            })
            .collect();
        let mut water = vec![[false; COLS]; ROWS];
        let mut available = 0;
        for &(column, radius, depth) in level.pools {
            for y in 4..5 + depth {
                let inset = usize::from(y == 4 + depth);
                let span = column - radius + inset..column + radius - inset;
                grid[y].replace_range(span.clone(), &".".repeat(span.len()));
                if y >= 5 {
                    available += span.len() as i32;
                    water[y][span].fill(true);
                }
            }
        }
        Self {
            spec,
            grid,
            water,
            bath: level.bath,
            available,
            dug: 0,
            count: 0,
            time: 0.,
            tick: 0,
            outcome: WaterOutcome::Running,
        }
    }

    pub fn next_level(&mut self) {
        if self.outcome == WaterOutcome::Cleared {
            *self = Self::start(WaterSpec {
                level: self.spec.level + 1,
                ..self.spec
            });
        }
    }

    pub fn snapshot(&self) -> WaterSnapshot<'_> {
        let mut drops = Vec::with_capacity((self.available - self.count) as usize);
        for (y, row) in self.water.iter().enumerate() {
            for (x, &wet) in row.iter().enumerate() {
                if wet {
                    drops.push(Point {
                        x: center(x),
                        y: center(y),
                    });
                }
            }
        }
        WaterSnapshot {
            grid: &self.grid,
            drops,
            bath: Bath {
                x: self.bath * CELL,
                y: INTAKE_ROW * CELL,
                width: 2 * HALF_WIDTH * CELL,
            },
            level: self.spec.level,
            dug: self.dug,
            count: self.count,
            time: self.time,
            outcome: self.outcome,
            drained: self.available < self.spec.target,
        }
    }

    /// Sweep a circular brush along the full pointer segment, even at low input rates.
    pub fn dig(&mut self, x1: f64, y1: f64, x2: f64, y2: f64) {
        let dx = x2 - x1;
        let dy = y2 - y1;
        let length_sq = dx * dx + dy * dy;
        if self.outcome != WaterOutcome::Running || !length_sq.is_finite() {
            return;
        }
        for (row, cells) in self.grid.iter_mut().enumerate() {
            let y = center(row);
            if y < y1.min(y2) - BRUSH || y > y1.max(y2) + BRUSH {
                continue;
            }
            for col in 0..COLS {
                if cells.as_bytes()[col] != b's' {
                    continue;
                }
                let x = center(col);
                let t = (((x - x1) * dx + (y - y1) * dy) / length_sq.max(EPS)).clamp(0., 1.);
                if (x - x1 - t * dx).powi(2) + (y - y1 - t * dy).powi(2) <= BRUSH * BRUSH {
                    cells.replace_range(col..col + 1, ".");
                    self.dug += 1;
                }
            }
        }
    }

    pub fn step(&mut self, dt: f64) {
        if self.outcome != WaterOutcome::Running || !dt.is_finite() || dt <= 0. {
            return;
        }
        let deadline = f64::from(self.spec.time);
        self.time = (self.time + dt).min(deadline);
        let ticks = ((self.time + EPS) * FLOW_HZ) as usize;
        while self.tick < ticks {
            self.tick += 1;
            self.flow();
            if self.outcome != WaterOutcome::Running {
                self.time = self.tick as f64 / FLOW_HZ;
                return;
            }
        }
        if self.time + EPS >= deadline {
            self.time = deadline;
            self.outcome = WaterOutcome::Lost;
        }
    }

    fn empty(&self, x: usize, y: usize) -> bool {
        x < COLS && self.grid[y].as_bytes()[x] == b'.' && !self.water[y][x]
    }

    // Seek an outlet along a flat shelf. Drops travel just one column per tick
    // and settle when level, instead of jittering between two blocked cells.
    fn outlet(&self, x: usize, y: usize, direction: isize) -> usize {
        let mut col = x.wrapping_add_signed(direction);
        while self.empty(col, y) {
            if self.empty(col, y + 1) {
                return x.abs_diff(col);
            }
            col = col.wrapping_add_signed(direction);
        }
        COLS
    }

    fn destination(&self, x: usize, y: usize) -> (usize, usize) {
        if self.empty(x, y + 1) {
            return (x, y + 1);
        }
        let left = self.outlet(x, y, -1);
        let right = self.outlet(x, y, 1);
        let prefer_left = left < right || (left == right && (x + self.tick).is_multiple_of(2));
        let sides = if prefer_left { [-1, 1] } else { [1, -1] };
        let distance = left.min(right);
        if distance < COLS {
            return (
                x.wrapping_add_signed(sides[0]),
                y + usize::from(distance == 1),
            );
        }
        // A stack spreads sideways under its own weight until the surface is level.
        if y > 0 && self.water[y - 1][x] {
            for side in sides {
                let col = x.wrapping_add_signed(side);
                if self.empty(col, y) {
                    return (col, y);
                }
            }
        }
        (x, y)
    }

    fn flow(&mut self) {
        // Bottom first. Copy each original row so a sideways move cannot cause
        // the same drop to be visited twice. Alternate the scan to break ties.
        for y in (0..ROWS).rev() {
            let row = self.water[y];
            for i in 0..COLS {
                let x = if self.tick.is_multiple_of(2) {
                    i
                } else {
                    COLS - 1 - i
                };
                if !row[x] {
                    continue;
                }
                self.water[y][x] = false;
                if y == ROWS - 1 {
                    self.available -= 1;
                    if self.available < self.spec.target {
                        self.outcome = WaterOutcome::Lost;
                        return;
                    }
                    continue;
                }
                let (nx, ny) = self.destination(x, y);
                if ny == INTAKE_ROW
                    && (self.bath - HALF_WIDTH..self.bath + HALF_WIDTH).contains(&nx)
                {
                    self.count += 1;
                    if self.count == self.spec.target {
                        self.outcome = if self.spec.level as usize == LEVELS.len() {
                            WaterOutcome::Won
                        } else {
                            WaterOutcome::Cleared
                        };
                        return;
                    }
                } else {
                    self.water[ny][nx] = true;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seeded_hillsides_sample_only_the_original_surface_and_rock_rows() {
        for seed in [0, 42, 111111, 0x8000_0000, u32::MAX] {
            for level in 1..=3 {
                let hills = Hillside::generate(seed, level);
                // Reproduce the full map used by existing v2 saves.
                let mut rng = Random((u64::from(seed) << 32) | level as u64);
                let full = HeightMap::generate(TerrainSpec {
                    version: 1,
                    seed: rng.next_u64() as u32,
                    width: 80,
                    height: 45,
                    scale: 12,
                    roughness: 36,
                })
                .unwrap();
                assert_eq!(hills.surface.heights(), &full.heights()[..COLS]);
                assert_eq!(
                    hills.rock_heights.heights(),
                    &full.heights()[13 * COLS..39 * COLS]
                );

                // The outer columns are clear of the protected digging routes.
                for x in [0, COLS - 1] {
                    assert!(!hills.rock(x, 12));
                    assert!(!hills.rock(x, 39));
                    for y in 13..=38 {
                        assert_eq!(
                            hills.rock(x, y),
                            full.elevation(x, y).unwrap() >= 159,
                            "seed {seed}, level {level}, world ({x}, {y})"
                        );
                    }
                }
            }
        }
    }

    #[test]
    fn last_drop_at_the_deadline_counts_only_inside_the_bath_rim() {
        let spec = WaterSpec {
            level: 3,
            ..WaterSpec::default()
        };
        for (offset, expected) in [
            (-90, WaterOutcome::Lost),
            (-78, WaterOutcome::Won),
            (78, WaterOutcome::Won),
            (90, WaterOutcome::Lost),
        ] {
            let mut game = WaterGame::new(spec).unwrap();
            let bath = game.snapshot().bath;
            assert_eq!(bath.width, 168);
            let column = bath.x.checked_add_signed(offset).unwrap() / CELL;
            game.water.fill([false; COLS]);
            game.water[bath.y / CELL - 1][column] = true;
            game.available = spec.target;
            game.count = spec.target - 1;
            game.tick = (f64::from(spec.time) * FLOW_HZ) as usize - 1;
            game.time = game.tick as f64 / FLOW_HZ;
            game.step(1. / FLOW_HZ);
            let end = game.snapshot();
            assert_eq!(end.time, f64::from(spec.time));
            assert_eq!(end.outcome, expected, "offset {offset}");
        }
    }
}
