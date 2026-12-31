//! Side-view reef. The renderer receives body sizes and the current danger
//! flags, so it never needs to infer eligibility from a sprite or its colour.
use super::{Hit, Point, Random};
use serde::Serialize;

const INITIAL: f64 = 33.;
const MAX_SIZE: f64 = 66.;
const HUNTER: f64 = 79.;

#[derive(Debug, PartialEq, Serialize)]
pub struct Fish {
    pub x: f64,
    pub y: f64,
    pub size: f64,
    pub right: bool,
    pub danger: bool,
    pub phase: f64,
    #[serde(skip)]
    lane: f64,
    #[serde(skip)]
    pace: f64,
}

impl Fish {
    fn at(x: f64, y: f64, size: f64, right: bool, rng: &mut Random) -> Self {
        Self {
            x,
            y,
            size,
            right,
            danger: size >= INITIAL,
            phase: rng.range(0., std::f64::consts::TAU),
            lane: y,
            pace: rng.range(0.84, 1.16),
        }
    }

    fn advance(&mut self, dt: f64, speed: f64, player: Point) {
        let dir = if self.right { 1. } else { -1. };
        self.x += dir * self.pace * speed * dt;
        let ahead = (player.x - self.x) * dir;
        // Only the largest hunter tracks prey, and cannot turn around.
        if self.size == HUNTER && (0.0..340.0).contains(&ahead) {
            self.lane =
                (self.lane + (player.y - self.lane).clamp(-48., 48.) * dt).clamp(155., 450.);
        }
        let old_wave = self.phase.sin();
        self.phase += dt * self.pace * 2.;
        self.y += (self.lane - self.y) * dt + (self.phase.sin() - old_wave) * 17.;
    }

    fn touches(&self, player: Point, size: f64) -> bool {
        // Use the body ellipse, excluding ornamental fins, tails and halos.
        let dx = (self.x - player.x) / (size + self.size);
        let dy = (self.y - player.y) / (size + self.size);
        (dx / 0.92).powi(2) + (dy / 0.56).powi(2) <= 1.
    }
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Reef {
    pub school: Vec<Fish>,
    pub size: f64,
    pub right: bool,
    pub bite: f64,
    #[serde(skip)]
    speed: f64,
    #[serde(skip)]
    destination: Option<Point>,
}

impl Reef {
    pub(super) fn new(speed: usize, rng: &mut Random) -> Self {
        // Leave a safe circle around the player and a small fish just ahead.
        let school = [
            (375., 267., 21., false),
            (135., 133., 19., true),
            (508., 392., 24., true),
            (680., 200., 18., false),
            (310., 468., 22., true),
            (846., 315., 23., false),
            (53., 365., 17., true),
            (430., 130., 41., true),
            (764., 437., 41., false),
            (205., 403., 55., true),
            (843., 166., HUNTER, false),
        ]
        .into_iter()
        .map(|(x, y, size, right)| Fish::at(x, y, size, right, rng))
        .collect();
        Self {
            school,
            speed: [84., 118., 161.][speed],
            size: INITIAL,
            right: true,
            bite: 0.,
            destination: None,
        }
    }

    pub(super) fn aim(&mut self, x: f64, y: f64) {
        self.destination = Some(Point { x, y });
    }

    pub(super) fn swim(
        &mut self,
        player: &mut Point,
        dt: f64,
        dx: i32,
        dy: i32,
        touch: Option<(f64, f64)>,
    ) {
        if let Some((x, y)) = touch {
            self.aim(x, y);
        } else if dx != 0 || dy != 0 {
            self.destination = None;
        }
        let margin = 1.36 * self.size;
        let clamp = |p: Point| Point {
            x: p.x.clamp(margin, 960. - margin),
            y: p.y.clamp(68. + self.size * 0.8, 528. - self.size * 0.8),
        };
        let mut step = dt * 355.;
        let (vx, vy) = if let Some(target) = self.destination {
            let target = clamp(target);
            let (x, y) = (target.x - player.x, target.y - player.y);
            let distance = x.hypot(y);
            if distance <= step {
                self.destination = None;
                step = distance;
            }
            (x, y)
        } else {
            (f64::from(dx.signum()), f64::from(dy.signum()))
        };
        let length = vx.hypot(vy);
        if length > 0. {
            if vx.abs() > length * 0.05 {
                self.right = vx > 0.;
            }
            player.x += vx / length * step;
            player.y += vy / length * step;
        }
        *player = clamp(*player);
    }

    fn replace(&mut self, index: usize, rng: &mut Random) {
        let size = self.school[index].size;
        let right = rng.range(0., 1.) < 0.5;
        let x = if right { -size } else { 960. + size };
        let mut lane = 0.;
        for _ in 0..12 {
            lane = rng.range(110. + size * 0.6, 493. - size * 0.6);
            if self.school.iter().all(|other| {
                (x - other.x).abs() > size + other.size + 45.
                    || (lane - other.y).abs() > (size + other.size) * 0.75
            }) {
                break;
            }
        }
        let mut replacement = Fish::at(x, lane, size, right, rng);
        replacement.danger = size >= self.size;
        self.school[index] = replacement;
    }

    pub(super) fn step(
        &mut self,
        player: Point,
        dt: f64,
        protected: bool,
        rng: &mut Random,
    ) -> Option<Hit> {
        self.bite = (self.bite - dt).max(0.);
        for i in 0..self.school.len() {
            let fish = &mut self.school[i];
            fish.advance(dt, self.speed, player);
            if fish.x < -1.4 * fish.size || fish.x > 960. + 1.4 * fish.size {
                self.replace(i, rng);
            }
        }
        // One event per step. Prefer food in a tie, even at the deadline.
        let (index, fish) = self
            .school
            .iter()
            .enumerate()
            .filter(|(_, fish)| (!protected || !fish.danger) && fish.touches(player, self.size))
            .min_by_key(|(_, fish)| fish.danger)?;
        let event = Hit {
            x: fish.x,
            y: fish.y,
            bad: fish.danger,
        };
        self.replace(index, rng);
        if !event.bad {
            self.bite = 0.22;
            self.size = (self.size + 3.).min(MAX_SIZE);
            for fish in &mut self.school {
                fish.danger = fish.size >= self.size;
            }
        }
        Some(event)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Arcade, Game, GameSpec, Mode, Outcome};

    fn game() -> Game {
        Game::new(
            GameSpec {
                mode: Mode::Fish,
                target: 20,
                ..GameSpec::default()
            },
            7,
        )
    }

    fn reef(g: &mut Game) -> &mut Reef {
        let Some(Arcade::Fish(r)) = g.arcade.as_mut() else {
            unreachable!()
        };
        r
    }

    fn contact(g: &mut Game, size: f64) {
        let fish = Fish::at(g.player.x, g.player.y, size, true, &mut g.rng);
        let r = reef(g);
        r.school[0] = Fish {
            danger: size >= r.size,
            ..fish
        };
        g.step(0.016, 0, 0, None);
    }

    #[test]
    fn coral_bay_unlocks_prey_on_bites_three_and_eight_but_never_the_hunter() {
        let mut g = game();
        g.spec.target = 12;
        for eaten in 0..12 {
            let r = reef(&mut g);
            assert_eq!(r.school.len(), 11);
            assert_eq!(r.school[7].danger, eaten < 3);
            assert_eq!(r.school[8].danger, eaten < 3);
            assert_eq!(r.school[9].danger, eaten < 8);
            assert!(r.school[10].danger);
            if eaten == 11 {
                assert_eq!(r.size, MAX_SIZE);
                contact(&mut g, HUNTER);
                assert_eq!((g.count, g.hp), (11, 2));
            }
            let food = match eaten {
                3 => 41.,
                8 => 55.,
                _ => 20.,
            };
            contact(&mut g, food);
            assert_eq!(g.count, eaten + 1);
        }
        assert_eq!(g.outcome, Outcome::Won);
        assert!(reef(&mut g).school[10].danger);
    }

    #[test]
    fn equal_size_is_dangerous_and_protection_still_allows_eating() {
        let mut g = game();
        contact(&mut g, INITIAL);
        assert_eq!((g.hp, g.inv), (2, crate::INVINCIBILITY));
        contact(&mut g, HUNTER);
        assert!(g.events.is_empty());
        contact(&mut g, 20.);
        assert_eq!((g.count, g.hp), (1, 2));
        g.inv = 0.;
        g.hp = 1;
        contact(&mut g, HUNTER);
        assert_eq!(g.outcome, Outcome::Lost);
        let time = g.time;
        g.step(0.05, 1, 1, None);
        assert_eq!((g.time, g.hp), (time, 0));
    }

    #[test]
    fn final_bite_wins_a_tie_with_the_clock_and_a_predator() {
        let mut g = game();
        g.spec.target = 1;
        g.time = f64::from(g.spec.time) - 0.01;
        let predator = Fish::at(g.player.x, g.player.y, HUNTER, true, &mut g.rng);
        reef(&mut g).school.insert(0, predator);
        let prey = Fish::at(g.player.x, g.player.y, 17., true, &mut g.rng);
        reef(&mut g).school.push(prey);
        g.step(0.06, 0, 0, None);
        assert_eq!(
            (g.outcome, g.count, g.hp, g.time),
            (Outcome::Won, 1, 3, 45.)
        );
        assert_eq!(g.events.len(), 1);
    }

    #[test]
    fn tap_moves_at_swimming_speed_and_keyboard_takes_over() {
        let mut g = game();
        let start = g.player;
        g.tap(800., start.y);
        assert_eq!(g.player, start);
        g.step(0.05, 0, 0, None);
        assert!(g.player.x > start.x && g.player.x < start.x + 20.);
        g.step(0.05, -1, 0, None);
        assert_eq!(g.player, start);
        assert!(!reef(&mut g).right);
        g.step(0.05, 0, 0, None);
        assert_eq!(g.player, start);
        g.step(0.05, 0, 0, Some((f64::NAN, 2.)));
        assert_eq!(g.player, start);
        for _ in 0..24 {
            g.step(0.06, 0, 0, Some((-1e300, -1e300)));
        }
        assert!(g.player.x >= INITIAL && g.player.y > 65.);
        assert!(g.player.x < 60. && g.player.y < 110.);
    }
}
