use super::*;
use crate::{bricks::Bricks, memory::Memory, mole::Mole, reef::Reef, snake::Snake};

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Arcade {
    Snake(Snake),
    Bricks(Bricks),
    Memory(Memory),
    Mole(Mole),
    Fish(Reef),
    Salvage(salvage::Salvage),
    Garden(garden::Garden),
    Link(link::Link),
}

impl Arcade {
    pub(super) fn new(spec: GameSpec, rng: &mut Random) -> Option<Self> {
        let speed = (spec.speed - 1) as usize;
        Some(match spec.mode {
            Mode::Snake => Self::Snake(Snake::new(speed, rng)),
            Mode::Bricks => Self::Bricks(Bricks::new(speed, rng)),
            Mode::Memory => Self::Memory(Memory::new(speed, spec.target, rng)),
            Mode::Garden => Self::Garden(garden::Garden::new(spec.lives as u8, rng)),
            Mode::Salvage => Self::Salvage(salvage::Salvage::new(speed)),
            Mode::Fish => Self::Fish(Reef::new(speed, rng)),
            Mode::Mole => Self::Mole(Mole::new(speed, rng)),
            Mode::Link => Self::Link(link::Link::new(spec.target as usize, rng)),
            Mode::Chop
            | Mode::Bubble
            | Mode::Collect
            | Mode::Tap
            | Mode::Avoid
            | Mode::Jump
            | Mode::Traps
            | Mode::Duo => {
                return None;
            }
        })
    }

    pub(super) fn tap(&mut self, x: f64, y: f64, now: f64, rng: &mut Random) -> Option<(Hit, i32)> {
        match self {
            Self::Garden(b) => return b.tap(x, y, rng),
            Self::Link(b) => b.tap(x, y, rng),
            Self::Salvage(station) => {
                station.cast(now);
                None
            }
            Self::Snake(snake) => {
                snake.aim(x, y);
                None
            }
            Self::Bricks(bricks) => {
                bricks.aim(x);
                None
            }
            Self::Fish(reef) => {
                reef.aim(x, y);
                None
            }
            Self::Memory(memory) => memory.tap(x, y),
            Self::Mole(mole) => mole.tap(x, y),
        }
        .map(|hit| (hit, 1))
    }
}

impl Game {
    pub(super) fn advance_arcade(&mut self, dt: f64, dx: i32, dy: i32, touch: Option<(f64, f64)>) {
        let touch = touch.filter(|(x, y)| x.is_finite() && y.is_finite());
        let event = match self.arcade.as_mut() {
            Some(Arcade::Snake(snake)) => snake.step(dt, dx.signum(), dy.signum(), &mut self.rng),
            Some(Arcade::Bricks(bricks)) => bricks.step(dt, dx.signum(), touch),
            Some(Arcade::Fish(reef)) => {
                reef.swim(&mut self.player, dt, dx, dy, touch);
                reef.step(self.player, dt, self.inv > 0., &mut self.rng)
            }
            Some(Arcade::Memory(memory)) => {
                memory.step(dt, self.spec.target - self.count, &mut self.rng);
                None
            }
            Some(Arcade::Mole(mole)) => {
                mole.step(dt, &mut self.rng);
                None
            }
            Some(Arcade::Garden(_)) => None,
            Some(Arcade::Link(b)) => {
                b.step(dt);
                None
            }
            Some(Arcade::Salvage(station)) => {
                if let Some((hit, points)) = station.step(dt, self.time) {
                    self.resolve_points(hit, points);
                }
                return;
            }
            None => return,
        };
        if let Some(event) = event {
            self.resolve(event);
        }
    }
}
