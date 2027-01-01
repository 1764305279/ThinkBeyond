//! Side-view badminton. One tick is 1/60 s and all distances are design pixels.
use serde::{Deserialize, Serialize};
use weft_spec::BadmintonSpec;

const NET: f64 = 480.0;
const TAPE: f64 = 284.0;
const FLOOR: f64 = 420.0;
const BASELINE: f64 = 60.0;
const GRAVITY: f64 = 0.3125;
const FORWARD: [f64; 2] = [1.0, -1.0];
const START: [f64; 2] = [220.0, 740.0];

#[derive(Clone, Copy, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Input {
    pub dx: i8,
    pub hit: bool,
    pub smash: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Serve,
    Rally,
    Point,
    Over,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Reason {
    Landed,
    Net,
    Out,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Player {
    pub x: f64,
    pub y: f64,
    pub step: f64,
    pub swing: f64,
    pub smash: bool,
}

impl Player {
    fn new(x: f64) -> Self {
        Self {
            x,
            y: FLOOR,
            step: 0.0,
            swing: 0.0,
            smash: false,
        }
    }

    fn advance(&mut self, side: usize, motion: f64, serving: bool) {
        // Keep the server far enough from the tape to lift the serve over it.
        let gap = if serving { 145.0 } else { 40.0 };
        let x = if side == 0 {
            (self.x + motion).clamp(BASELINE, NET - gap)
        } else {
            (self.x + motion).clamp(NET + gap, 2.0 * NET - BASELINE)
        };
        self.step = if x == self.x {
            0.0
        } else {
            (x % 96.0 / 24.0 - 2.0).abs() - 1.0
        };
        self.x = x;
        self.swing = (self.swing - 1.0 / 16.0).max(0.0);
        self.smash &= self.swing > 0.0;
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Shuttle {
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
}

impl Shuttle {
    fn ready(server: usize, x: f64) -> Self {
        Self {
            x: x + FORWARD[server] * 50.0,
            y: FLOOR - 90.0,
            vx: 0.0,
            vy: 0.0,
        }
    }

    fn height_at(&self, ticks: f64) -> f64 {
        self.y + ticks * (self.vy + GRAVITY * ticks * 0.5)
    }

    // Evaluate the exact crossing, including when it falls between two ticks.
    fn net_collision(&self) -> Option<(f64, f64)> {
        let ticks = (NET - self.x) / self.vx;
        if ticks < 0.0 {
            return None;
        }
        let y = self.height_at(ticks);
        (y >= TAPE).then_some((ticks, y))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Landing {
    pub x: f64,
    pub y: f64,
    pub out: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub players: [Player; 2],
    pub shuttle: Shuttle,
    pub score: [u32; 2],
    /// The point winner serves next.
    pub server: usize,
    pub phase: Phase,
    pub outcome: &'static str,
    pub rally: u32,
    pub best: u32,
    pub reason: Option<Reason>,
    pub can_hit: [bool; 2],
    /// Projected floor contact if the shuttle clears the net and goes unreturned.
    pub landing: Option<Landing>,
}

pub struct Badminton {
    spec: BadmintonSpec,
    players: [Player; 2],
    shuttle: Shuttle,
    score: [u32; 2],
    server: usize,
    phase: Phase,
    ticks: u32,
    rally: u32,
    best: u32,
    reason: Option<Reason>,
    landing: f64,
}

impl Badminton {
    /// The host validates the editable spec before play.
    pub fn new(spec: BadmintonSpec) -> Self {
        Self {
            spec,
            players: START.map(Player::new),
            shuttle: Shuttle::ready(0, START[0]),
            score: [0; 2],
            server: 0,
            phase: Phase::Serve,
            ticks: 0,
            rally: 0,
            best: 0,
            reason: None,
            landing: 0.0,
        }
    }

    pub fn snapshot(&self) -> Snapshot {
        Snapshot {
            players: self.players,
            shuttle: self.shuttle,
            score: self.score,
            server: self.server,
            phase: self.phase,
            outcome: if self.phase == Phase::Over {
                ["p1", "p2"][self.server]
            } else {
                "running"
            },
            rally: self.rally,
            best: self.best,
            reason: self.reason,
            can_hit: [self.can_hit(0), self.can_hit(1)],
            landing: (self.phase == Phase::Rally && self.shuttle.net_collision().is_none())
                .then(|| self.floor_contact()),
        }
    }

    fn floor_contact(&self) -> Landing {
        Landing {
            x: self.landing,
            y: FLOOR,
            out: !(BASELINE..=2.0 * NET - BASELINE).contains(&self.landing),
        }
    }

    fn can_hit(&self, side: usize) -> bool {
        let ball = self.shuttle;
        let forward = FORWARD[side];
        match self.phase {
            Phase::Serve => side == self.server,
            Phase::Rally => {
                ball.vx * forward < 0.0
                    && (ball.x - NET) * forward < 0.0
                    && (40.0..=160.0).contains(&(FLOOR - ball.y))
                    && (-35.0..=92.0).contains(&((ball.x - self.players[side].x) * forward))
            }
            _ => false,
        }
    }

    fn computer(&self) -> Input {
        if self.phase == Phase::Serve {
            return Input {
                hit: self.ticks >= 42,
                ..Input::default()
            };
        }
        // The opponent has a reaction delay, runs at limited speed, and must
        // reach the same contact window as either human player.
        if self.shuttle.vx < 0.0 || self.ticks < 16 {
            return Input::default();
        }
        if self.can_hit(1) {
            let deep = self.players[0].x > 270.0;
            return Input {
                dx: if deep { -1 } else { 1 },
                hit: true,
                smash: deep && self.shuttle.y <= 280.0,
            };
        }
        let distance = self.landing + 25.0 - self.players[1].x;
        Input {
            dx: if distance.abs() > 3.0 {
                distance.signum() as i8
            } else {
                0
            },
            ..Input::default()
        }
    }

    fn strike(&mut self, side: usize, input: Input) {
        let smash = self.phase == Phase::Rally && input.smash;
        self.players[side].swing = 1.0;
        self.players[side].smash = smash;
        let ball = &mut self.shuttle;
        // Backpedal for a drop, stand for midcourt or advance for a clear.
        // Driving forward with a late contact can carry the shuttle long.
        let depth = match f64::from(input.dx) * FORWARD[side] {
            d if d < 0.0 => 130.0,
            d if d > 0.0 => 395.0 + (ball.y - 334.0).max(0.0),
            _ => 280.0,
        };
        self.landing = NET + FORWARD[side] * depth;
        // Solve y(t) = floor. The shorter smash arc risks clipping the tape.
        let duration = if smash { 50.0 } else { 76.0 };
        ball.vx = (self.landing - ball.x) / duration;
        ball.vy = (FLOOR - ball.y) / duration - GRAVITY * duration * 0.5;
        self.phase = Phase::Rally;
        self.ticks = 0;
        self.rally = self.rally.saturating_add(1);
        self.best = self.best.max(self.rally);
    }

    fn award(&mut self, winner: usize, reason: Reason) {
        self.score[winner] += 1;
        self.server = winner;
        self.reason = Some(reason);
        self.phase = if self.score[winner] >= self.spec.target {
            Phase::Over
        } else {
            Phase::Point
        };
        self.ticks = 0;
        self.shuttle.vx = 0.0;
        self.shuttle.vy = 0.0;
        for player in &mut self.players {
            player.step = 0.0;
        }
    }

    fn fly(&mut self) {
        let ball = &mut self.shuttle;
        let receiver = usize::from(ball.vx > 0.0);
        if let Some((ticks, y)) = ball.net_collision()
            && ticks <= 1.0
        {
            ball.x = NET;
            ball.y = y;
            self.award(receiver, Reason::Net);
            return;
        }
        ball.x += ball.vx;
        ball.y = ball.height_at(1.0);
        ball.vy += GRAVITY;
        if ball.y >= FLOOR - 1e-8 {
            let contact = self.floor_contact();
            self.shuttle.x = contact.x;
            self.shuttle.y = contact.y;
            if contact.out {
                self.award(receiver, Reason::Out);
            } else {
                self.award(1 - receiver, Reason::Landed);
            }
        }
    }

    pub fn step(&mut self, mut inputs: [Input; 2]) -> Snapshot {
        if self.phase == Phase::Over {
            return self.snapshot();
        }
        self.ticks = self.ticks.saturating_add(1);
        if self.phase == Phase::Point {
            if self.ticks == 60 {
                self.players = START.map(Player::new);
                self.shuttle = Shuttle::ready(self.server, START[self.server]);
                self.phase = Phase::Serve;
                self.reason = None;
                self.rally = 0;
                self.ticks = 0;
            }
            return self.snapshot();
        }
        let solo = self.spec.players == 1;
        if solo {
            inputs[1] = self.computer();
        }
        let mut struck = false;
        for (side, input) in inputs.into_iter().enumerate() {
            let speed = if solo && side == 1 { 3.0 } else { 5.5 };
            let serving = self.phase == Phase::Serve && side == self.server;
            let contact = (input.hit || input.smash) && self.can_hit(side);
            self.players[side].advance(side, f64::from(input.dx.signum()) * speed, serving);
            if serving {
                self.shuttle = Shuttle::ready(side, self.players[side].x);
            }
            if contact {
                self.strike(side, input);
                struck = true;
            }
        }
        if self.phase == Phase::Rally && !struck {
            self.fly();
        }
        self.snapshot()
    }
}
