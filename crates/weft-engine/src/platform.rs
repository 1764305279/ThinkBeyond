//! Single-screen, one-way platforms. Positions are in design pixels. Actors,
//! switches and exits use bottom-centre anchors, pickups use their centres.
use crate::{EPS, Game, Hit, Outcome, Point, levels};
use serde::Serialize;

const RUN_SPEED: f64 = 280.;
const JUMP_SPEED: f64 = 640.;
const GRAVITY: f64 = 1650.;
const RESPAWN_GRACE: f64 = 0.9;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Stage {
    pub number: i32,
    pub actors: Vec<Actor>,
    pub platforms: Vec<Platform>,
    pub hazards: Vec<Hazard>,
    pub tokens: Vec<Token>,
    pub pads: Vec<Pad>,
    pub exit: Exit,
    #[serde(skip)]
    pub(crate) elapsed: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Actor {
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub grounded: bool,
    pub facing: i32,
    pub inv: f64,
    #[serde(skip)]
    start: Point,
    #[serde(skip)]
    jump_held: bool,
    #[serde(skip)]
    buffer: f64,
    #[serde(skip)]
    coyote: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Platform {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub bridge: bool,
    pub active: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum HazardKind {
    Spikes,
    Saw,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Hazard {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub kind: HazardKind,
    #[serde(skip)]
    pub(crate) origin: Point,
    #[serde(skip)]
    pub(crate) swing: Point,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Token {
    pub x: f64,
    pub y: f64,
    pub taken: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Pad {
    pub x: f64,
    pub y: f64,
    pub active: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Exit {
    pub x: f64,
    pub y: f64,
    pub open: bool,
}

impl Actor {
    pub(crate) fn new(x: f64, y: f64) -> Self {
        Self {
            x,
            y,
            vx: 0.,
            vy: 0.,
            grounded: true,
            facing: if x < 480. { 1 } else { -1 },
            inv: 0.,
            start: Point { x, y },
            jump_held: false,
            buffer: 0.,
            coyote: 0.,
        }
    }

    pub(crate) fn advance(&mut self, dt: f64, dx: i32, jump: bool, floors: &[Platform]) {
        self.inv = (self.inv - dt).max(0.);
        if jump && !self.jump_held {
            self.buffer = 0.12;
        }
        self.jump_held = jump;
        // A moment to regain one's footing. A sustained direction must not
        // immediately carry a respawned actor into the same trap.
        if self.inv > 0.60 {
            self.buffer = 0.;
            return;
        }

        // Approach the requested speed in ~85 ms, brake a little faster.
        let target = f64::from(dx.signum()) * RUN_SPEED;
        let change = if dx == 0 { 4600. } else { 3300. } * dt;
        self.vx += (target - self.vx).clamp(-change, change);
        if dx != 0 {
            self.facing = dx.signum();
        }
        self.x = (self.x + self.vx * dt).clamp(16., 944.);
        if self.x == 16. || self.x == 944. {
            self.vx = 0.;
        }

        // Coyote time for late jumps and a buffered press just before landing.
        if self.grounded {
            self.coyote = 0.1;
        }
        if self.buffer > EPS && self.coyote > EPS {
            self.vy = -JUMP_SPEED;
            self.buffer = 0.;
            self.coyote = 0.;
        }
        self.buffer = (self.buffer - dt).max(0.);
        self.coyote = (self.coyote - dt).max(0.);

        let previous = self.y;
        self.y += (self.vy + GRAVITY * dt * 0.5) * dt;
        self.vy += GRAVITY * dt;
        self.grounded = false;
        if self.vy < 0. {
            return;
        }
        // Cross a ledge only from above. Keep the highest landing if two
        // surfaces coincide at an edge, independent of their draw order.
        for floor in floors {
            if floor.active
                && self.x + 12. > floor.x
                && self.x - 12. < floor.x + floor.w
                && previous <= floor.y + EPS
                && self.y >= floor.y - EPS
            {
                self.y = floor.y;
                self.vy = 0.;
                self.grounded = true;
            }
        }
    }

    fn standing_at(&self, x: f64, y: f64, radius: f64) -> bool {
        self.grounded && (self.x - x).abs() <= radius && (self.y - y).abs() < EPS
    }

    pub(crate) fn respawn(&mut self) {
        let held = self.jump_held;
        *self = Self::new(self.start.x, self.start.y);
        self.jump_held = held;
        self.inv = RESPAWN_GRACE;
    }
}

impl Hazard {
    fn hits(&self, a: &Actor) -> bool {
        // A slightly inset body leaves a margin at the edge of the sprite.
        if self.kind == HazardKind::Spikes {
            return a.x + 11. > self.x + 3.
                && a.x - 11. < self.x + self.w - 3.
                && a.y - 3. > self.y
                && a.y - 38. < self.y + self.h;
        }
        // Nearest point on the body rectangle to the centre of the saw.
        let radius = self.w / 2.;
        let dx = ((self.x + radius - a.x).abs() - 11.).max(0.);
        let dy = ((self.y + radius - (a.y - 20.)).abs() - 17.).max(0.);
        dx * dx + dy * dy < (radius - 2.).powi(2)
    }
}

impl Stage {
    fn advance(&mut self, dt: f64, controls: [(i32, bool); 2], events: &mut Vec<Hit>) -> bool {
        self.elapsed += dt;
        for hazard in &mut self.hazards {
            if hazard.kind == HazardKind::Saw {
                let offset = (self.elapsed * 2.4).sin();
                hazard.x = hazard.origin.x + offset * hazard.swing.x;
                hazard.y = hazard.origin.y + offset * hazard.swing.y;
            }
        }
        let mut hurt = false;
        for (index, (actor, (dx, jump))) in self.actors.iter_mut().zip(controls).enumerate() {
            actor.advance(dt, dx, jump, &self.platforms);
            if actor.y > 554. || (actor.inv <= EPS && self.hazards.iter().any(|h| h.hits(actor))) {
                events.push(Hit {
                    x: actor.x,
                    y: actor.y.min(532.) - 16.,
                    bad: true,
                });
                actor.respawn();
                hurt = true;
                continue;
            }

            for token in &mut self.tokens {
                if !token.taken
                    && (actor.x - token.x).abs() <= 32.
                    && (actor.y - 22. - token.y).abs() <= 38.
                {
                    token.taken = true;
                    events.push(Hit {
                        x: token.x,
                        y: token.y,
                        bad: false,
                    });
                }
            }
            // Each pad latches once, and only for its matching player.
            if let Some(pad) = self.pads.get_mut(index)
                && !pad.active
                && actor.standing_at(pad.x, pad.y, 34.)
            {
                pad.active = true;
                events.push(Hit {
                    x: pad.x,
                    y: pad.y,
                    bad: false,
                });
            }
        }
        if !self.exit.open
            && self.tokens.iter().all(|t| t.taken)
            && self.pads.iter().all(|p| p.active)
        {
            self.exit.open = true;
            for floor in &mut self.platforms {
                if floor.bridge {
                    floor.active = true;
                }
            }
        }
        hurt
    }

    fn complete(&self) -> bool {
        self.exit.open
            && self
                .actors
                .iter()
                .all(|a| a.standing_at(self.exit.x, self.exit.y, 42.))
    }
}

impl Game {
    /// Advance both controllers together. Jump is the current held state; a
    /// new press is required for each jump. Positive horizontal input is right.
    pub fn step_platform(&mut self, dt: f64, dx: i32, jump: bool, dx2: i32, jump2: bool) {
        if self.stage.is_none() {
            self.events.clear();
            return;
        }
        let Some(dt) = self.begin_step(dt) else {
            return;
        };
        let stage = self.stage.as_mut().unwrap();
        let controls = [(dx, jump), (dx2, jump2)];
        // Scale the world, not the shared deadline. All speeds preserve jump
        // distance. Substeps keep relative movement well below hazard widths.
        let elapsed = dt * [0.84, 1., 1.18][(self.spec.speed - 1) as usize];
        let steps = (elapsed * 120.).ceil().max(1.) as u32;
        for _ in 0..steps {
            if stage.advance(elapsed / f64::from(steps), controls, &mut self.events) {
                self.hp -= 1;
                if self.hp == 0 {
                    self.outcome = Outcome::Lost;
                    break;
                }
            }
            if stage.complete() {
                self.count += 1;
                if self.count >= self.spec.target {
                    self.outcome = Outcome::Won;
                } else if self.time + EPS < f64::from(self.spec.time) {
                    *stage = levels::load(self.spec.mode, self.count + 1);
                    for (actor, (_, held)) in stage.actors.iter_mut().zip(controls) {
                        actor.jump_held = held;
                    }
                }
                break;
            }
        }
        self.check_deadline();
    }
}
