//! Two local players share one 60 Hz clock. Positions, move timing and hit
//! resolution use integer ticks, independent of the host's display rate.
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use weft_spec::DuelSpec;

const HZ: i32 = 60;
const FLOOR: i32 = 394;
const LEFT: i32 = 38;
const RIGHT: i32 = 960 - LEFT;
const WIDTH: i32 = 54;
const MELEE_DAMAGE: [i32; 3] = [8, 9, 14];
const CAST_FRAME: i32 = 9;

#[derive(Clone, Copy, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Input {
    pub dx: i32,
    pub jump: bool,
    pub guard: bool,
    pub attack: bool,
    pub skill: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Outcome {
    Running,
    P1,
    P2,
    Draw,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Pose {
    Idle,
    Run,
    Jump,
    Guard,
    Attack,
    Skill,
    Hurt,
    Ko,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct FighterView {
    pub x: i32,
    pub y: i32,
    pub facing: i32,
    pub hp: i32,
    pub pose: Pose,
    pub phase: f64,
    pub combo: usize,
    pub cooldown: f64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Shot {
    pub owner: usize,
    pub x: i32,
    pub y: i32,
    pub facing: i32,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Hit {
    pub x: i32,
    pub y: i32,
    pub bad: bool,
    pub blocked: bool,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Snapshot<'a> {
    pub time: f64,
    pub outcome: Outcome,
    pub fighters: [FighterView; 2],
    pub shots: &'a [Shot],
    pub events: &'a [Hit],
}

struct Fighter {
    x: i32,
    y: i32,
    vy: i32,
    facing: i32,
    hp: i32,
    pose: Pose,
    frame: i32,
    combo: usize,
    cooldown: i32,
    knockback: i32,
}

impl Fighter {
    fn new(x: i32, facing: i32, hp: i32) -> Self {
        Self {
            x,
            y: FLOOR,
            vy: 0,
            facing,
            hp,
            pose: Pose::Idle,
            frame: 0,
            combo: 0,
            cooldown: 0,
            knockback: 0,
        }
    }

    fn duration(&self) -> i32 {
        match self.pose {
            Pose::Attack if self.combo == 3 => 24,
            Pose::Attack | Pose::Run => 16,
            Pose::Skill => 30,
            Pose::Jump => 37,
            Pose::Hurt => 13,
            _ => HZ,
        }
    }

    fn view(&self) -> FighterView {
        FighterView {
            x: self.x,
            y: self.y,
            facing: self.facing,
            hp: self.hp,
            pose: self.pose,
            phase: f64::from(self.frame) / f64::from(self.duration() - 1),
            combo: self.combo,
            cooldown: f64::from(self.cooldown) / f64::from(HZ),
        }
    }

    fn choose_move(&mut self, input: Input) -> Pose {
        if self.y == FLOOR {
            if input.guard {
                return Pose::Guard;
            }
            if input.jump {
                self.vy = -18;
            }
        }
        if input.skill && self.cooldown == 0 {
            self.cooldown = 2 * HZ;
            Pose::Skill
        } else if input.attack {
            Pose::Attack
        } else if self.y < FLOOR || self.vy < 0 {
            Pose::Jump
        } else if input.dx != 0 {
            Pose::Run
        } else {
            Pose::Idle
        }
    }

    fn advance(&mut self, input: Input) {
        self.cooldown = (self.cooldown - 1).max(0);
        self.frame += 1;
        let finished = self.frame == self.duration();
        if finished || !matches!(self.pose, Pose::Attack | Pose::Skill | Pose::Hurt) {
            let next = self.choose_move(input);
            if finished || self.pose != next {
                self.frame = 0;
                self.combo = if next == Pose::Attack {
                    self.combo % MELEE_DAMAGE.len() + 1
                } else {
                    0
                };
                self.pose = next;
            }
        }
        let dx = input.dx.clamp(-1, 1);
        let movement = match self.pose {
            Pose::Run | Pose::Jump => dx * 5,
            Pose::Attack => dx * 2,
            Pose::Hurt => self.knockback,
            _ => 0,
        };
        self.knockback -= self.knockback.signum();
        self.x = (self.x + movement).clamp(LEFT, RIGHT);
        self.y = (self.y + self.vy).min(FLOOR);
        self.vy = if self.y == FLOOR { 0 } else { self.vy + 1 };
    }

    fn strike(&self, target: &Self) -> Option<i32> {
        let distance = (target.x - self.x) * self.facing;
        let contact = if self.combo == 3 { 7 } else { 5 };
        if self.pose == Pose::Attack
            && self.frame == contact
            && (0..=118).contains(&distance)
            && (self.y - target.y).abs() <= 78
        {
            Some(MELEE_DAMAGE[self.combo - 1])
        } else {
            None
        }
    }

    fn receive(&mut self, damage: i32, direction: i32, projectile: bool) -> Hit {
        let blocked = self.pose == Pose::Guard;
        let loss = match (blocked, projectile) {
            (true, true) => 3,
            (true, false) => 0,
            _ => damage,
        };
        self.hp = (self.hp - loss).max(0);
        if !blocked || self.hp == 0 {
            self.pose = if self.hp == 0 { Pose::Ko } else { Pose::Hurt };
            self.frame = 0;
            self.combo = 0;
            self.knockback = direction * if damage >= 14 { 12 } else { 5 };
        }
        Hit {
            x: self.x - direction * 22,
            y: self.y - 58,
            bad: true,
            blocked,
        }
    }
}

pub struct Duel {
    fighters: [Fighter; 2],
    shots: Vec<Shot>,
    events: Vec<Hit>,
    ticks: i32,
    deadline: i32,
    outcome: Outcome,
}

impl Duel {
    /// The host validates the editable spec before starting the match.
    pub fn new(spec: DuelSpec) -> Self {
        Self {
            fighters: [
                Fighter::new(242, 1, spec.hp),
                Fighter::new(718, -1, spec.hp),
            ],
            shots: Vec::with_capacity(2),
            events: Vec::with_capacity(2),
            ticks: 0,
            deadline: spec.time.saturating_mul(HZ),
            outcome: Outcome::Running,
        }
    }

    pub fn snapshot(&self) -> Snapshot<'_> {
        Snapshot {
            time: f64::from(self.ticks) / f64::from(HZ),
            outcome: self.outcome,
            fighters: self.fighters.each_ref().map(Fighter::view),
            shots: &self.shots,
            events: &self.events,
        }
    }

    /// Advance exactly one tick. Compute both strikes before applying either
    /// hit, including on the final tick, so simultaneous knockouts are draws.
    pub fn step(&mut self, inputs: [Input; 2]) {
        self.events.clear();
        if self.outcome != Outcome::Running {
            return;
        }
        self.ticks += 1;
        for (fighter, input) in self.fighters.iter_mut().zip(inputs) {
            fighter.advance(input);
        }
        self.position_fighters();
        let [a, b] = &self.fighters;
        let strikes = [a.strike(b), b.strike(a)];
        for (owner, fighter) in self.fighters.iter().enumerate() {
            if fighter.pose == Pose::Skill && fighter.frame == CAST_FRAME {
                self.shots.push(Shot {
                    owner,
                    x: fighter.x + 30 * fighter.facing,
                    y: fighter.y - 58,
                    facing: fighter.facing,
                });
            }
        }
        for (owner, damage) in strikes.into_iter().enumerate() {
            if let Some(damage) = damage {
                let direction = self.fighters[owner].facing;
                self.events
                    .push(self.fighters[1 - owner].receive(damage, direction, false));
            }
        }
        self.shots.retain_mut(|shot| {
            shot.x += 11 * shot.facing;
            let target = &mut self.fighters[1 - shot.owner];
            if (shot.x - target.x).abs() <= 42 && (shot.y - target.y + 56).abs() <= 68 {
                self.events.push(target.receive(18, shot.facing, true));
                return false;
            }
            (-16..=976).contains(&shot.x)
        });
        let [a, b] = &self.fighters;
        if self.ticks >= self.deadline || a.hp == 0 || b.hp == 0 {
            self.outcome = match a.hp.cmp(&b.hp) {
                Ordering::Greater => Outcome::P1,
                Ordering::Less => Outcome::P2,
                Ordering::Equal => Outcome::Draw,
            };
        }
    }

    fn position_fighters(&mut self) {
        let [a, b] = &mut self.fighters;
        let (left, right) = if a.x <= b.x { (a, b) } else { (b, a) };
        // Fighters can cross over at the apex of a jump. Below that height,
        // separate overlapping bodies without pushing either past a wall.
        if (left.y - right.y).abs() < 92 && right.x - left.x < WIDTH {
            // Round half pixels towards centre so both sides push equally.
            let midpoint = 480 + (left.x + right.x - 960) / 2;
            left.x = (midpoint - WIDTH / 2).clamp(LEFT, RIGHT - WIDTH);
            right.x = left.x + WIDTH;
        }
        for (fighter, facing) in [(left, 1), (right, -1)] {
            if !matches!(fighter.pose, Pose::Attack | Pose::Skill) || fighter.frame == 0 {
                fighter.facing = facing;
            }
        }
    }
}
