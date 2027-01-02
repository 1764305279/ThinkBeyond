//! Side-view half court. Positions are in court units, velocities in units/s.
use crate::fixed::STEP as DT;
use weft_spec::PhysicsDifficulty;

const START: [f64; 2] = [144., 340.];
const GRAVITY: f64 = 960.;
const EDGE: f64 = 3.;

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct Basketball {
    x: f64,
    y: f64,
    vx: f64,
    vy: f64,
    radius: f64,
    rim: [f64; 3],
    board: [f64; 3],
    floor: f64,
    #[serde(skip)]
    baskets: u16,
    #[serde(skip)]
    scored: bool,
    #[serde(skip)]
    flight: Option<u16>,
    #[serde(skip)]
    landed: bool,
}

impl Basketball {
    pub(super) fn new(difficulty: PhysicsDifficulty) -> Self {
        let half = match difficulty {
            PhysicsDifficulty::Easy => 54.,
            PhysicsDifficulty::Normal => 46.,
            PhysicsDifficulty::Hard => 38.,
        };
        Self {
            x: START[0],
            y: START[1],
            vx: 0.,
            vy: 0.,
            radius: 14.,
            rim: [624. - half, 624. + half, 180.],
            board: [714., 55., 210.],
            floor: 414.,
            baskets: 0,
            scored: false,
            flight: None,
            landed: false,
        }
    }

    pub(super) fn ready(&self) -> bool {
        self.flight.is_none()
    }

    pub(super) fn score(&self) -> u16 {
        self.baskets
    }

    pub(super) fn shoot(&mut self, dx: f64, dy: f64) -> bool {
        if !self.ready() {
            return false;
        }
        self.flight = Some(180);
        self.scored = false;
        self.landed = false;
        self.vx = dx * 5.;
        self.vy = dy * 5.;
        true
    }

    pub(super) fn guide(&self, dx: f64, dy: f64) -> Vec<[f64; 2]> {
        let mut trial = self.clone();
        let mut points = Vec::new();
        if trial.shoot(dx, dy) {
            for tick in 1..=60 {
                trial.step();
                if trial.ready() || trial.landed {
                    break;
                }
                if tick % 3 == 0 {
                    points.push([trial.x, trial.y]);
                }
            }
        }
        points
    }

    pub(super) fn step(&mut self) {
        let Some(mut remaining) = self.flight else {
            return;
        };
        // Half kicks keep the free-flight parabola exact at tick boundaries.
        self.vy += GRAVITY * DT * 0.5;
        let mut time = DT;
        // Stop at the last safe contact if trapped between two surfaces.
        for _ in 0..4 {
            let hit = self.first_contact(time);
            let travel = hit.map_or(time, |h| h.time);
            self.advance(travel);
            let Some(hit) = hit else { break };
            time -= travel;
            let speed = self.vx * hit.nx + self.vy * hit.ny;
            self.vx -= (1. + hit.restitution) * speed * hit.nx;
            self.vy -= (1. + hit.restitution) * speed * hit.ny;
            if hit.floor {
                self.landed = true;
                self.vx *= 0.76;
                remaining = remaining.min(13);
            }
        }
        self.vy += GRAVITY * DT * 0.5;
        if remaining == 1 || self.x < -self.radius || self.x > 800. + self.radius {
            [self.x, self.y] = START;
            self.vx = 0.;
            self.vy = 0.;
            self.flight = None;
        } else {
            self.flight = Some(remaining - 1);
        }
    }

    // Check the swept segment *before* each reflection, even on a bank shot.
    fn advance(&mut self, time: f64) {
        let [left, right, height] = self.rim;
        if !self.scored && !self.landed && self.vy > 0. && self.y < height {
            let crossing = (height - self.y) / self.vy;
            let x = self.x + self.vx * crossing;
            let margin = self.radius + EDGE;
            if crossing <= time + 1e-10 && (left + margin..=right - margin).contains(&x) {
                self.baskets += 1;
                self.scored = true;
            }
        }
        self.x += self.vx * time;
        self.y += self.vy * time;
    }

    // Sweep the centre against the expanded rim ends and board capsule.
    fn first_contact(&self, dt: f64) -> Option<Contact> {
        let [bx, top, bottom] = self.board;
        let [left, right, height] = self.rim;
        let mut first = None;
        let mut limit = dt;
        let mut check = |time: f64, nx, ny, restitution, floor| {
            if time >= -1e-10 && time <= limit {
                limit = time.max(0.);
                first = Some(Contact {
                    time: limit,
                    nx,
                    ny,
                    restitution,
                    floor,
                });
            }
        };
        if self.vy > 0. {
            check(
                (self.floor - self.radius - self.y) / self.vy,
                0.,
                -1.,
                0.45,
                true,
            );
        }
        let r = self.radius + EDGE;
        if self.vx != 0. {
            let nx = -self.vx.signum();
            let t = (bx + nx * r - self.x) / self.vx;
            if (top..=bottom).contains(&(self.y + self.vy * t)) {
                check(t, nx, 0., 0.68, false);
            }
        }
        let speed2 = self.vx * self.vx + self.vy * self.vy;
        for (x, y, bounce) in [
            (left, height, 0.54),
            (right, height, 0.54),
            (bx, top, 0.68),
            (bx, bottom, 0.68),
        ] {
            let dx = self.x - x;
            let dy = self.y - y;
            let dot = dx * self.vx + dy * self.vy;
            let disc = dot * dot - speed2 * (dx * dx + dy * dy - r * r);
            if dot < 0. && disc > 0. {
                let t = (-dot - disc.sqrt()) / speed2;
                check(
                    t,
                    (dx + self.vx * t) / r,
                    (dy + self.vy * t) / r,
                    bounce,
                    false,
                );
            }
        }
        first
    }
}

#[derive(Clone, Copy)]
struct Contact {
    time: f64,
    nx: f64,
    ny: f64,
    restitution: f64,
    floor: bool,
}

#[cfg(test)]
mod tests {
    use super::*;
    use PhysicsDifficulty::*;

    #[test]
    fn eight_baskets_fit_in_thirty_seconds_at_every_difficulty() {
        for difficulty in [Easy, Normal, Hard] {
            let mut ball = Basketball::new(difficulty);
            let mut ticks = 0;
            for n in 1..=8 {
                let guide = ball.guide(96., -128.);
                assert_eq!(guide.len(), 20);
                assert!(ball.shoot(96., -128.));
                assert!(!ball.shoot(96., -128.));
                for tick in 1..=180 {
                    ball.step();
                    ticks += 1;
                    if tick <= 60 && tick % 3 == 0 {
                        assert_eq!([ball.x, ball.y], guide[tick / 3 - 1]);
                    }
                    assert_eq!(ball.score(), if tick < 60 { n - 1 } else { n });
                    if ball.ready() {
                        break;
                    }
                }
                assert_eq!(ticks, usize::from(n) * 84);
                assert!(ball.ready());
                assert_eq!([ball.x, ball.y], START);
            }
            assert!(ticks < 30 * 60);
        }
    }

    #[test]
    fn full_power_directions_do_not_tunnel_or_stall() {
        for angle in 0..360 {
            let mut ball = Basketball::new(Easy);
            let (dy, dx) = f64::from(angle).to_radians().sin_cos();
            assert!(ball.shoot(160. * dx, 160. * dy));
            for tick in 1..=180 {
                ball.step();
                let [x, y] = [ball.x, ball.y];
                let [bx, top, bottom] = ball.board;
                let [left, right, h] = ball.rim;
                let separation = ball.radius + EDGE - 1e-6;
                for (cx, cy) in [(left, h), (right, h), (bx, y.clamp(top, bottom))] {
                    assert!(
                        (x - cx).hypot(y - cy) >= separation,
                        "angle={angle} tick={tick} contact=({cx},{cy})"
                    );
                }
                assert!(y + ball.radius <= ball.floor + 1e-6);
                if ball.ready() {
                    break;
                }
            }
            assert!(ball.ready() && ball.score() <= 1);
        }
    }

    #[test]
    fn only_the_first_downward_crossing_scores() {
        let mut ball = Basketball::new(Normal);
        assert!(ball.shoot(0., -100.));
        ball.x = 624.;
        ball.y = 181.;
        ball.step();
        assert!(ball.y < 180.);
        assert_eq!(ball.score(), 0);
        for _ in 0..2 {
            ball.y = 179.;
            ball.vy = 500.;
            ball.step();
            assert_eq!(ball.score(), 1);
        }
    }

    #[test]
    fn glancing_rim_hit_deflects_and_board_and_floor_bounce() {
        let mut ball = Basketball::new(Normal);
        assert!(ball.shoot(0., 160.));
        ball.x = ball.rim[0] - 8.;
        ball.y = 160.;
        ball.step();
        assert!(ball.vx < 0. && ball.vy < 0.);
        assert_eq!(ball.score(), 0);
        ball.x = 690.;
        ball.y = 110.;
        ball.vx = 800.;
        ball.vy = 0.;
        ball.step();
        assert!(ball.vx < 0. && ball.x < 697.);
        ball.y = 398.;
        ball.vy = 500.;
        ball.step();
        assert!(ball.vy < 0. && ball.y < 400.);
    }
}
