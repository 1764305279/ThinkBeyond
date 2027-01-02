// A fixed practice table. The first three shots aim toward the
// upper middle, lower middle and lower right pockets, in that order.
const CUE: [f64; 2] = [220., 225.];
const TARGETS: [[f64; 2]; 15] = [
    [310., 135.],
    [347., 278.],
    [550., 331.],
    [572., 156.],
    [655., 224.],
    [133., 322.],
    [482., 219.],
    [201., 112.],
    [614., 102.],
    [695., 316.],
    [425., 115.],
    [128., 205.],
    [253., 331.],
    [515., 132.],
    [590., 248.],
];
const RADIUS: f64 = 11.;
const POCKET_RADIUS: f64 = 21.;
const BOUNDS: [f64; 4] = [40., 760., 45., 405.];
const POCKETS: [[f64; 2]; 6] = [
    [40., 45.],
    [400., 45.],
    [760., 45.],
    [40., 405.],
    [400., 405.],
    [760., 405.],
];
const BALL_RESTITUTION: f64 = 0.97;
const RAIL_RESTITUTION: f64 = 0.84;
const DRAG: f64 = 190.;
const SUBSTEP: f64 = crate::fixed::STEP / SUBSTEPS as f64;
// The 800 px/s speed cap gives < 3.34 px of travel per substep, even
// before rolling resistance. Two approaching centres cannot swap sides.
const SUBSTEPS: usize = 4;

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct Ball {
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub potted: bool,
}

impl Ball {
    fn new(x: f64, y: f64) -> Self {
        Self {
            x,
            y,
            vx: 0.,
            vy: 0.,
            potted: false,
        }
    }

    fn distance_squared(&self, other: &Self) -> f64 {
        (self.x - other.x).powi(2) + (self.y - other.y).powi(2)
    }

    fn check_table(&mut self) {
        // Check the pocket mouth before the cushion can deflect the ball.
        if POCKETS
            .iter()
            .any(|[x, y]| (self.x - x).powi(2) + (self.y - y).powi(2) <= POCKET_RADIUS.powi(2))
        {
            self.potted = true;
            self.vx = 0.;
            self.vy = 0.;
            return;
        }
        let [left, right, top, bottom] = BOUNDS;
        rebound(&mut self.x, &mut self.vx, left, right);
        rebound(&mut self.y, &mut self.vy, top, bottom);
    }

    fn collide(&mut self, other: &mut Self) -> bool {
        let squared = self.distance_squared(other);
        if squared >= (2. * RADIUS).powi(2) {
            return false;
        }
        let distance = squared.sqrt();
        let (nx, ny) = if distance > 0. {
            ((other.x - self.x) / distance, (other.y - self.y) / distance)
        } else {
            (1., 0.)
        };
        let shift = (2. * RADIUS - distance) * 0.5;
        self.x -= nx * shift;
        self.y -= ny * shift;
        other.x += nx * shift;
        other.y += ny * shift;

        // Equal masses exchange the normal velocity only while approaching.
        let closing = (self.vx - other.vx) * nx + (self.vy - other.vy) * ny;
        if closing > 0. {
            let impulse = (1. + BALL_RESTITUTION) * 0.5 * closing;
            self.vx -= nx * impulse;
            self.vy -= ny * impulse;
            other.vx += nx * impulse;
            other.vy += ny * impulse;
        }
        shift > 1e-8 || closing > 0.
    }
}

fn rebound(position: &mut f64, velocity: &mut f64, min: f64, max: f64) {
    let clamped = position.clamp(min + RADIUS, max - RADIUS);
    if (*position - clamped) * *velocity > 0. {
        *velocity *= -RAIL_RESTITUTION;
    }
    *position = clamped;
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct Billiards {
    pub balls: Vec<Ball>,
    pub pockets: [[f64; 2]; 6],
    pub bounds: [f64; 4],
    pub radius: f64,
    pub pocket_radius: f64,
}

impl Billiards {
    pub(super) fn new(ball_count: u8) -> Self {
        let balls = std::iter::once(CUE)
            .chain(TARGETS)
            .take(usize::from(ball_count))
            .map(|[x, y]| Ball::new(x, y))
            .collect();
        Self {
            balls,
            pockets: POCKETS,
            bounds: BOUNDS,
            radius: RADIUS,
            pocket_radius: POCKET_RADIUS,
        }
    }

    pub(super) fn ready(&self) -> bool {
        !self.balls[0].potted && self.stopped()
    }

    fn stopped(&self) -> bool {
        self.balls.iter().all(|b| b.vx == 0. && b.vy == 0.)
    }

    pub(super) fn score(&self) -> u16 {
        self.balls[1..].iter().filter(|b| b.potted).count() as u16
    }

    pub(super) fn shoot(&mut self, dx: f64, dy: f64) -> bool {
        if !self.ready() {
            return false;
        }
        self.balls[0].vx = dx * 5.;
        self.balls[0].vy = dy * 5.;
        true
    }

    pub(super) fn step(&mut self) {
        for _ in 0..SUBSTEPS {
            for ball in self.balls.iter_mut().filter(|b| !b.potted) {
                ball.x += ball.vx * SUBSTEP;
                ball.y += ball.vy * SUBSTEP;
                ball.check_table();
            }
            // Fixed object order and bounded passes also cover a ball pinned
            // against the cushion and transfers through touching neighbours.
            for _ in 0..4 {
                let mut contact = false;
                for i in 1..self.balls.len() {
                    let (before, after) = self.balls.split_at_mut(i);
                    let ball = &mut after[0];
                    if !ball.potted {
                        for other in before.iter_mut().filter(|b| !b.potted) {
                            contact |= other.collide(ball);
                        }
                    }
                }
                if !contact {
                    break;
                }
                for ball in self.balls.iter_mut().filter(|b| !b.potted) {
                    ball.check_table();
                }
            }
        }
        for ball in &mut self.balls {
            let speed = (ball.vx * ball.vx + ball.vy * ball.vy).sqrt();
            if speed > 0. {
                let scale = (1. - DRAG * crate::fixed::STEP / speed).max(0.);
                ball.vx *= scale;
                ball.vy *= scale;
            }
        }
        if self.balls[0].potted && self.stopped() {
            // 16 spots at least two diameters apart. Each of the 15 possible
            // object balls can block at most one spot.
            for i in 0..16 {
                let cue = Ball::new(CUE[0] - (i % 4) as f64 * 50., CUE[1] - (i / 4) as f64 * 50.);
                if self.balls[1..]
                    .iter()
                    .all(|b| b.potted || cue.distance_squared(b) >= (2. * RADIUS).powi(2))
                {
                    self.balls[0] = cue;
                    break;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settle(table: &mut Billiards) -> usize {
        for tick in 1..=300 {
            table.step();
            if table.ready() {
                return tick;
            }
        }
        panic!("balls did not settle after five seconds");
    }

    #[test]
    fn default_goal_is_reachable_in_three_strokes() {
        for count in [8, 16] {
            let mut table = Billiards::new(count);
            for (dx, dy, ticks, score) in
                [(96., -96., 20, 1), (50., 121., 23, 2), (130., 45., 40, 3)]
            {
                assert!(table.shoot(dx, dy));
                assert_eq!(settle(&mut table), ticks);
                assert_eq!(table.score(), score);
            }
        }
    }

    #[test]
    fn opening_shot_pockets_once_and_rejects_extra_input() {
        for count in 2..=16 {
            let mut table = Billiards::new(count);
            assert!(table.shoot(96., -96.));
            let original = table.clone();
            assert!(!table.shoot(-100., 0.));
            assert_eq!(table, original);
            settle(&mut table);
            assert_eq!(table.score(), 1);
            assert!(table.balls[1].potted);
            let stopped = table.clone();
            table.step();
            assert_eq!(table, stopped);
        }
    }

    #[test]
    fn scratch_waits_for_rolling_balls_and_finds_clear_spot() {
        let mut table = Billiards::new(2);
        table.balls[0] = Ball::new(400., 67.);
        table.balls[1] = Ball::new(220., 225.);
        assert!(table.shoot(0., -160.));
        table.balls[1].vx = 40.;
        table.step();
        assert!(table.balls[0].potted);
        assert!(!table.ready());
        settle(&mut table);
        assert!(!table.balls[0].potted);
        assert_eq!(table.score(), 0);
        assert!(table.balls[0].distance_squared(&table.balls[1]) >= 22. * 22.);
    }

    #[test]
    fn pocket_boundary_is_inclusive_and_rail_rebounds_inward() {
        let mut table = Billiards::new(3);
        table.balls[1] = Ball::new(400., 66.);
        table.balls[2] = Ball::new(400., 383.99);
        table.balls[0] = Ball::new(51., 180.);
        assert!(table.shoot(-160., 0.));
        table.step();
        assert_eq!(table.score(), 1);
        assert!(table.balls[1].potted);
        assert!(table.balls[0].x >= 51.);
        assert!(table.balls[0].vx > 0. && table.balls[0].vx < 800.);
    }

    #[test]
    fn fast_break_transfers_momentum_through_a_touching_pair() {
        let mut table = Billiards::new(3);
        table.balls[1] = Ball::new(244., 225.);
        table.balls[2] = Ball::new(266., 225.);
        assert!(table.shoot(160., 0.));
        table.step();
        assert!(table.balls[2].vx > 700.);
        assert!(table.balls[0].x < table.balls[1].x);
        assert!(table.balls[1].x < table.balls[2].x);
        settle(&mut table);
    }
}
