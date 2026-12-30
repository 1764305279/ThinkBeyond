use super::{EPS, Hit, Point, Random};
use serde::Serialize;

const RADIUS: f64 = 11.;
const HALF_WIDTH: f64 = 95.;
const PADDLE_TOP: f64 = 470.;
const LEFT: f64 = 36.;
const RIGHT: f64 = 924.;
const CEILING: f64 = 80.;

#[derive(Debug, PartialEq, Serialize)]
pub struct Brick {
    pub x: f64,
    pub y: f64,
    pub row: usize,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Bricks {
    pub wall: Vec<Brick>,
    pub ball: Point,
    pub paddle: f64,
    pub serve: f64,
    #[serde(skip)]
    velocity: Point,
    #[serde(skip)]
    speed: f64,
}

impl Bricks {
    pub(super) fn new(speed: usize, rng: &mut Random) -> Self {
        let mut board = Self {
            wall: (0..50)
                .map(|i| Brick {
                    x: 84. + (i % 10) as f64 * 88.,
                    y: 103. + (i / 10) as f64 * 33.,
                    row: i / 10,
                })
                .collect(),
            ball: Point {
                x: 480.,
                y: PADDLE_TOP - RADIUS,
            },
            paddle: 480.,
            serve: 0.65,
            velocity: Point { x: 0., y: 0. },
            speed: [390., 480., 570.][speed],
        };
        let initial = rng.range(0.26, 0.44);
        board.launch(if rng.range(0., 1.) < 0.5 {
            initial
        } else {
            -initial
        });
        board
    }

    pub(super) fn aim(&mut self, x: f64) {
        self.paddle = x.clamp(LEFT + HALF_WIDTH, RIGHT - HALF_WIDTH);
        if self.serve > 0. {
            self.ball.x = self.paddle;
        }
    }

    fn launch(&mut self, horizontal: f64) {
        self.velocity.x = self.speed * horizontal;
        self.velocity.y = -self.speed * (1. - horizontal * horizontal).sqrt();
    }

    pub(super) fn step(&mut self, dt: f64, dx: i32, touch: Option<(f64, f64)>) -> Option<Hit> {
        self.aim(touch.map_or(self.paddle + dt * f64::from(dx) * 780., |p| p.0));
        let moving = (dt - self.serve).max(0.);
        self.serve = (self.serve - dt).max(0.);
        if moving <= EPS {
            return None;
        }
        // At maximum speed each substep travels under 3 pixels, even for a 60 ms frame.
        let steps = (moving * 200.).ceil() as usize;
        let mut hit = None;
        for _ in 0..steps {
            let old = self.ball;
            let tick = moving / steps as f64;
            self.ball.x += self.velocity.x * tick;
            self.ball.y += self.velocity.y * tick;
            if self.ball.x <= LEFT + RADIUS || self.ball.x >= RIGHT - RADIUS {
                self.ball.x = self.ball.x.clamp(LEFT + RADIUS, RIGHT - RADIUS);
                self.velocity.x *= -1.;
            }
            if self.ball.y <= CEILING + RADIUS {
                self.ball.y = CEILING + RADIUS;
                self.velocity.y = self.velocity.y.abs();
            }
            let contact = PADDLE_TOP - RADIUS;
            if old.y < contact
                && self.ball.y >= contact
                && (self.ball.x - self.paddle).abs() <= HALF_WIDTH + RADIUS
            {
                let offset = ((self.ball.x - self.paddle) / HALF_WIDTH).clamp(-1., 1.);
                let angle = if offset.abs() < 0.15 {
                    self.velocity.x.signum() * 0.14
                } else {
                    offset * 0.85
                };
                self.ball.y = contact;
                self.launch(angle);
            }
            if self.ball.y > 540. + RADIUS {
                let x = self.ball.x;
                self.ball = Point {
                    x: self.paddle,
                    y: contact,
                };
                self.serve = 1.;
                self.launch(if self.paddle > 480. { -0.35 } else { 0.35 });
                return Some(Hit {
                    x,
                    y: 517.,
                    bad: true,
                });
            }
            if hit.is_none()
                && let Some(i) = self.wall.iter().position(|b| {
                    let dx = ((self.ball.x - b.x).abs() - 40.).max(0.);
                    let dy = ((self.ball.y - b.y).abs() - 13.).max(0.);
                    dx * dx + dy * dy <= RADIUS * RADIUS
                })
            {
                let b = self.wall.swap_remove(i);
                if (old.x - b.x).abs() - 40. > (old.y - b.y).abs() - 13. {
                    self.velocity.x *= -1.;
                } else {
                    self.velocity.y *= -1.;
                }
                self.ball = old;
                hit = Some(Hit {
                    x: b.x,
                    y: b.y,
                    bad: false,
                });
            }
        }
        hit
    }
}
