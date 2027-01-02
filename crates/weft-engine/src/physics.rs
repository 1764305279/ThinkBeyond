//! Fixed-step sports. Both solvers use an 800 × 450 logical surface.
pub mod basketball;
pub mod billiards;

use crate::fixed::Clock;
use basketball::Basketball;
use billiards::Billiards;
use serde::Serialize;
use weft_spec::{PhysicsParameters, PhysicsPresetRef, input::TICKS_PER_SECOND};

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(untagged)]
pub enum Court {
    Hoops(Basketball),
    Pool(Billiards),
}

impl Court {
    fn ready(&self) -> bool {
        match self {
            Self::Hoops(game) => game.ready(),
            Self::Pool(game) => game.ready(),
        }
    }

    fn score(&self) -> u16 {
        match self {
            Self::Hoops(game) => game.score(),
            Self::Pool(game) => game.score(),
        }
    }

    fn shoot(&mut self, [dx, dy]: [f64; 2]) -> bool {
        match self {
            Self::Hoops(game) => game.shoot(dx, dy),
            Self::Pool(game) => game.shoot(dx, dy),
        }
    }

    fn step(&mut self) {
        match self {
            Self::Hoops(game) => game.step(),
            Self::Pool(game) => game.step(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Outcome {
    Playing,
    Won,
    Timeout,
    OutOfStrokes,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Snapshot<'a> {
    pub court: &'a Court,
    pub tick: u32,
    pub seconds: u32,
    pub score: u16,
    pub goal: u16,
    pub shots: u16,
    pub limit: Option<u16>,
    pub ready: bool,
    pub paused: bool,
    pub outcome: Outcome,
}

#[derive(Serialize)]
pub struct Aim {
    dx: f64,
    dy: f64,
    points: Vec<[f64; 2]>,
}

fn direction([dx, dy]: [f64; 2]) -> Result<Option<[f64; 2]>, String> {
    let length = dx.hypot(dy);
    if !length.is_finite() {
        return Err("请检查拖动距离。".into());
    }
    if length < 4. {
        return Ok(None);
    }
    let scale = 160. / length.max(160.);
    Ok(Some([dx * scale, dy * scale]))
}

pub struct PhysicsGame {
    clock: Clock,
    court: Court,
    tick: u32,
    deadline: u32,
    goal: u16,
    shots: u16,
    limit: Option<u16>,
    paused: bool,
    outcome: Outcome,
}

impl PhysicsGame {
    pub fn new(spec: &PhysicsPresetRef) -> Result<Self, String> {
        spec.validate()?;
        let (court, seconds, goal, limit) = match &spec.parameters {
            PhysicsParameters::Basketball(p) => (
                Court::Hoops(Basketball::new(p.difficulty)),
                p.time_seconds,
                p.shot_count,
                None,
            ),
            PhysicsParameters::Billiards(p) => (
                Court::Pool(Billiards::new(p.ball_count)),
                p.time_seconds,
                u16::from(p.target_potted),
                Some(p.max_strokes),
            ),
        };
        Ok(Self {
            clock: Clock::default(),
            court,
            tick: 0,
            deadline: u32::from(seconds) * TICKS_PER_SECOND,
            shots: 0,
            goal,
            limit,
            paused: false,
            outcome: Outcome::Playing,
        })
    }

    fn ready(&self) -> bool {
        !self.paused && self.outcome == Outcome::Playing && self.court.ready()
    }

    pub fn snapshot(&self) -> Snapshot<'_> {
        Snapshot {
            court: &self.court,
            tick: self.tick,
            seconds: self
                .deadline
                .saturating_sub(self.tick)
                .div_ceil(TICKS_PER_SECOND),
            score: self.court.score(),
            goal: self.goal,
            limit: self.limit,
            shots: self.shots,
            ready: self.ready(),
            paused: self.paused,
            outcome: self.outcome,
        }
    }

    /// Preview uses a copy of the live solver. Never advance the clock here.
    pub fn aim(&self, delta: [f64; 2]) -> Result<Option<Aim>, String> {
        let Some([dx, dy]) = direction(delta)?.filter(|_| self.ready()) else {
            return Ok(None);
        };
        let points = match &self.court {
            Court::Hoops(game) => game.guide(dx, dy),
            Court::Pool(game) => {
                let mut trial = game.clone();
                trial.shoot(dx, dy);
                let mut points = Vec::new();
                for _ in 0..18 {
                    trial.step();
                    let cue = &trial.balls[0];
                    if cue.potted || trial.ready() {
                        break;
                    }
                    points.push([cue.x, cue.y]);
                }
                points
            }
        };
        Ok(Some(Aim { dx, dy, points }))
    }

    pub fn pause(&mut self) {
        if self.outcome == Outcome::Playing && !self.paused {
            self.clock.pause();
            self.paused = true;
        }
    }

    pub fn resume(&mut self) {
        self.paused = false;
    }

    /// Absolute milliseconds since start/resume. Advance through the event
    /// timestamp before accepting a release, so it cannot affect past ticks.
    pub fn frame(&mut self, ms: f64, shot: Option<[f64; 2]>) -> Result<Snapshot<'_>, String> {
        if self.paused || self.outcome != Outcome::Playing {
            return Ok(self.snapshot());
        }
        let shot = shot.map(direction).transpose()?.flatten();
        let Some(until) = self.clock.frame(ms)? else {
            self.pause();
            return Ok(self.snapshot());
        };
        while self.tick < until && self.outcome == Outcome::Playing {
            self.tick += 1;
            self.court.step();
            // Baskets count on crossing. Pool settles only after all balls stop.
            // A shot released before the buzzer is allowed to finish.
            let settled = self.court.ready();
            if (settled || self.limit.is_none()) && self.court.score() >= self.goal {
                self.outcome = Outcome::Won;
            } else if settled && self.tick >= self.deadline {
                self.outcome = Outcome::Timeout;
            } else if settled && self.limit == Some(self.shots) {
                self.outcome = Outcome::OutOfStrokes;
            }
        }
        if let Some(delta) = shot
            && self.ready()
            && self.court.shoot(delta)
        {
            self.shots += 1;
        }
        Ok(self.snapshot())
    }
}
