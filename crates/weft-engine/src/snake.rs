use super::{EPS, Hit, Point, Random};
use serde::Serialize;

const COLS: i32 = 20;
const ROWS: i32 = 10;
const CELL: f64 = 44.;

fn point(col: i32, row: i32) -> Point {
    Point {
        x: 62. + f64::from(col) * CELL,
        y: 102. + f64::from(row) * CELL,
    }
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Snake {
    pub body: Vec<Point>,
    pub food: Vec<Point>,
    pub direction: (i32, i32),
    #[serde(skip)]
    queued: Option<(i32, i32)>,
    #[serde(skip)]
    period: f64,
    #[serde(skip)]
    remaining: f64,
}

impl Snake {
    pub(super) fn new(speed: usize, rng: &mut Random) -> Self {
        let period = [0.25, 0.19, 0.14][speed];
        let mut snake = Self {
            body: Vec::new(),
            food: Vec::new(),
            direction: (1, 0),
            queued: None,
            period,
            remaining: period,
        };
        snake.reset(rng);
        snake
    }

    fn reset(&mut self, rng: &mut Random) {
        self.body = (2..=6).rev().map(|col| point(col, 4)).collect();
        self.food = vec![point(10, 4)];
        self.direction = (1, 0);
        self.queued = None;
        self.remaining = self.period;
        self.feed(rng);
    }

    fn feed(&mut self, rng: &mut Random) {
        // A bounded scan avoids retries and never places a pickup inside the snake.
        let mut cells: Vec<_> = (0..COLS * ROWS)
            .map(|i| point(i % COLS, i / COLS))
            .filter(|p| !self.body.contains(p) && !self.food.contains(p) && p.y != self.body[0].y)
            .collect();
        rng.shuffle(&mut cells);
        self.food
            .extend(cells.into_iter().take(3 - self.food.len()));
    }

    pub(super) fn aim(&mut self, x: f64, y: f64) {
        let dx = x - self.body[0].x;
        let dy = y - self.body[0].y;
        if dx.abs() > dy.abs() {
            self.turn(dx.signum() as i32, 0);
        } else if dy != 0. {
            self.turn(0, dy.signum() as i32);
        }
    }

    fn turn(&mut self, dx: i32, dy: i32) {
        // Commit at most one perpendicular turn per grid step, including quick taps.
        if self.direction.0 != 0 && dy != 0 {
            self.queued = Some((0, dy));
        } else if self.direction.1 != 0 && dx != 0 {
            self.queued = Some((dx, 0));
        }
    }

    pub(super) fn step(&mut self, dt: f64, dx: i32, dy: i32, rng: &mut Random) -> Option<Hit> {
        self.turn(dx, dy);
        self.remaining -= dt;
        if self.remaining > EPS {
            return None;
        }
        self.remaining += self.period;
        if let Some(turn) = self.queued.take() {
            self.direction = turn;
        }
        let head = self.body[0];
        let col = ((head.x - 62.) / CELL) as i32 + self.direction.0;
        let row = ((head.y - 102.) / CELL) as i32 + self.direction.1;
        let next = point(col.rem_euclid(COLS), row.rem_euclid(ROWS));
        let food = self.food.iter().position(|p| *p == next);
        if food.is_none() {
            self.body.pop(); // The current tail vacates its cell on this tick.
        }
        if self.body.contains(&next) {
            self.reset(rng);
            return Some(Hit {
                x: next.x,
                y: next.y,
                bad: true,
            });
        }
        self.body.insert(0, next);
        self.food.swap_remove(food?);
        self.feed(rng);
        Some(Hit {
            x: next.x,
            y: next.y,
            bad: false,
        })
    }
}
