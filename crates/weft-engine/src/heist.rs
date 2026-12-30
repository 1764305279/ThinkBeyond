//! Two walkable lanes. Time is counted in 60 Hz ticks. An interaction is a
//! destination, not a teleport: walk to a ladder, climb, then use the prop.
use crate::Outcome;
use serde::{Deserialize, Serialize};

pub const LEVELS: u8 = 6;
const CLIMB: i32 = 66;
const SPEED: i32 = 4;
const DISTRACT: u16 = 600;
const CAUGHT: u16 = 44;
const GAP: i32 = 75;

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Ladder,
    Food,
    Duck,
    Bell,
    Basket,
    Exit,
    Key,
    Crank,
    Plate,
    Bridge,
}
use Kind::*;

#[derive(Clone, Copy, Debug, Serialize)]
pub struct Spot {
    pub kind: Kind,
    pub x: i32,
    pub lane: u8,
}

fn at(kind: Kind, x: i32, lane: u8) -> Spot {
    Spot { kind, x, lane }
}

#[derive(Debug, Serialize)]
pub struct Cat {
    pub x: i32,
    pub lane: u8,
    pub dir: i32,
    pub range: i32,
    pub busy: u16,
    pub seek: i32,
    #[serde(skip)]
    patrol: (i32, i32),
    #[serde(skip)]
    rest: u16,
}

fn cat(lane: u8, left: i32, right: i32) -> Cat {
    Cat {
        x: (left + right) / 2,
        lane,
        dir: 1,
        range: 205,
        busy: 0,
        seek: 0,
        patrol: (left, right),
        rest: 0,
    }
}

impl Cat {
    fn tick(&mut self) {
        if self.busy > 0 {
            self.busy -= 1;
            let dx = self.seek - self.x;
            if dx != 0 {
                self.dir = dx.signum();
                self.x += dx.clamp(-5, 5);
            }
            if self.busy == 0 {
                self.dir = if self.x > (self.patrol.0 + self.patrol.1) / 2 {
                    -1
                } else {
                    1
                };
            }
        } else if self.rest > 0 {
            self.rest -= 1;
            if self.rest == 0 {
                self.dir = -self.dir;
            }
        } else {
            self.x += 2 * self.dir;
            if (self.dir == 1 && self.x >= self.patrol.1)
                || (self.dir == -1 && self.x <= self.patrol.0)
            {
                self.rest = 44;
            }
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase", deny_unknown_fields)]
pub enum Command {
    Walk { x: i32, lane: u8 },
    Use { index: usize },
    Stop,
}
#[derive(Debug, Clone, Copy, Serialize)]
pub struct Goal {
    pub x: i32,
    pub lane: u8,
    pub index: Option<usize>,
}

#[derive(Debug, Serialize)]
pub struct Heist {
    pub level: u8,
    pub spots: Vec<Spot>,
    pub cats: Vec<Cat>,
    pub tick: u32,
    pub x: i32,
    pub lane: u8,
    pub dir: i32,
    pub climb: i32,
    pub walking: bool,
    pub hidden: bool,
    pub key: bool,
    pub food: bool,
    pub duck: bool,
    pub open: bool,
    pub alert: u16,
    pub clean: bool,
    pub outcome: Outcome,
    pub stars: u8,
    pub goal: Option<Goal>,
    pub event: &'static str,
    pub serial: u32,
}

impl Heist {
    pub fn new(level: u8) -> Option<Self> {
        // 0 is the street, 1 the balcony. All scenery reads these same positions.
        let (spots, cats) = match level {
            1 => (
                vec![
                    at(Ladder, 300, 0),
                    at(Food, 995, 1),
                    at(Exit, 1155, 0),
                    at(Bell, 1170, 1),
                    at(Basket, 495, 1),
                    at(Duck, 730, 0),
                ],
                vec![cat(1, 566, 840)],
            ),
            2 => (
                vec![
                    at(Ladder, 300, 0),
                    at(Ladder, 940, 0),
                    at(Food, 1150, 0),
                    at(Exit, 85, 0),
                    at(Key, 110, 1),
                    at(Duck, 1150, 1),
                    at(Basket, 545, 0),
                    at(Bell, 770, 0),
                ],
                vec![cat(0, 452, 805)],
            ),
            3 => (
                vec![
                    at(Ladder, 1020, 0),
                    at(Food, 145, 1),
                    at(Exit, 1180, 1),
                    at(Bridge, 550, 1),
                    at(Crank, 740, 0),
                    at(Bell, 210, 0),
                    at(Basket, 460, 0),
                    at(Duck, 816, 1),
                ],
                vec![cat(0, 365, 866)],
            ),
            4 => (
                vec![
                    at(Ladder, 330, 0),
                    at(Food, 1100, 1),
                    at(Exit, 980, 0),
                    at(Bridge, 650, 1),
                    at(Plate, 1160, 0),
                    at(Bell, 1160, 0),
                    at(Key, 765, 0),
                    at(Basket, 535, 0),
                    at(Duck, 112, 1),
                ],
                vec![cat(0, 422, 881)],
            ),
            5 => (
                vec![
                    at(Ladder, 962, 0),
                    at(Food, 134, 1),
                    at(Exit, 396, 1),
                    at(Bridge, 630, 1),
                    at(Crank, 1155, 0),
                    at(Key, 1150, 1),
                    at(Basket, 390, 0),
                    at(Basket, 756, 0),
                    at(Duck, 586, 0),
                ],
                vec![cat(0, 452, 790)],
            ),
            6 => (
                vec![
                    at(Ladder, 1060, 0),
                    at(Food, 215, 1),
                    at(Exit, 83, 0),
                    at(Bridge, 533, 1),
                    at(Plate, 254, 0),
                    at(Bell, 254, 0),
                    at(Bell, 1200, 1),
                    at(Key, 646, 0),
                    at(Basket, 820, 0),
                    at(Basket, 728, 1),
                    at(Duck, 908, 1),
                ],
                vec![cat(0, 430, 903), cat(1, 681, 962)],
            ),
            _ => return None,
        };
        Some(Self {
            level,
            spots,
            cats,
            tick: 0,
            x: if level == 2 || level == 6 { 158 } else { 100 },
            lane: 0,
            dir: 1,
            climb: 0,
            walking: false,
            hidden: false,
            food: false,
            key: false,
            duck: false,
            open: false,
            alert: 0,
            clean: true,
            outcome: Outcome::Running,
            stars: 0,
            goal: None,
            event: "",
            serial: 0,
        })
    }

    fn say(&mut self, what: &'static str) {
        self.event = what;
        self.serial = self.serial.wrapping_add(1);
    }

    fn has(&self, kind: Kind) -> bool {
        self.spots.iter().any(|s| s.kind == kind)
    }

    fn passage(&self, from: i32, to: i32, lane: u8) -> bool {
        self.open
            || !self.spots.iter().any(|s| {
                s.kind == Bridge
                    && s.lane == lane
                    && from.min(to) < s.x + GAP
                    && from.max(to) > s.x - GAP
            })
    }

    fn ladder(&self, goal: Goal) -> Option<i32> {
        self.spots
            .iter()
            .filter(|s| {
                s.kind == Ladder
                    && self.passage(self.x, s.x, self.lane)
                    && self.passage(s.x, goal.x, goal.lane)
            })
            .min_by_key(|s| {
                (
                    (self.x - s.x).abs() + (goal.x - s.x).abs(),
                    (self.x - s.x).abs(),
                )
            })
            .map(|s| s.x)
    }

    pub fn command(&mut self, cmd: Command) {
        if self.outcome != Outcome::Running {
            return;
        }
        let lane = if self.climb != 0 {
            1 - self.lane
        } else {
            self.lane
        };
        let goal = match cmd {
            Command::Stop => {
                self.goal = None;
                self.walking = false;
                return;
            }
            Command::Walk { x, lane } if lane <= 1 => Goal {
                x: x.clamp(60, 1220),
                lane,
                index: None,
            },
            Command::Walk { .. } => return,
            Command::Use { index } => {
                let Some(&s) = self.spots.get(index) else {
                    return;
                };
                match s.kind {
                    Bell => {
                        if let Some(cat) = self.cats.iter_mut().find(|cat| cat.lane == s.lane) {
                            if cat.busy > 0 {
                                self.say("busy");
                                return;
                            }
                            cat.busy = DISTRACT;
                            cat.rest = 0;
                            cat.seek = s.x;
                            self.say("bell");
                        }
                        return;
                    }
                    Plate | Bridge => {
                        self.say(if self.open {
                            "open"
                        } else if self.has(Plate) {
                            "plate"
                        } else {
                            "gap"
                        });
                        return;
                    }
                    Basket if self.hidden && self.x == s.x && self.lane == s.lane => {
                        self.hidden = false;
                        self.say("out");
                        return;
                    }
                    Ladder if self.climb != 0 => return,
                    _ => {}
                }
                Goal {
                    x: s.x,
                    lane: if s.kind == Ladder { 1 - lane } else { s.lane },
                    index: Some(index),
                }
            }
        };
        // During a climb the next click queues a destination from the landing.
        if self.climb == 0
            && (if self.lane == goal.lane {
                !self.passage(self.x, goal.x, self.lane)
            } else {
                self.ladder(goal).is_none()
            })
        {
            self.say(if self.has(Plate) { "plate" } else { "gap" });
            return;
        }
        self.hidden = false;
        self.goal = Some(goal);
    }

    fn arrive(&mut self, index: usize) {
        match self.spots[index].kind {
            Basket => {
                self.hidden = true;
                self.say("hide")
            }
            Key if !self.key => {
                self.key = true;
                self.say("key")
            }
            Duck if !self.duck => {
                self.duck = true;
                self.say("duck")
            }
            Crank if !self.open => {
                self.open = true;
                self.say("open")
            }
            Food if self.has(Key) && !self.key => self.say("locked"),
            Food if !self.food => {
                self.food = true;
                self.say("food")
            }
            Exit if !self.food => self.say("hungry"),
            Exit => {
                self.outcome = Outcome::Won;
                self.stars = 1 + u8::from(self.duck) + u8::from(self.clean);
                self.say("won")
            }
            _ => {}
        }
    }

    fn move_mouse(&mut self) {
        self.walking = false;
        if self.climb > 0 {
            self.climb += 1;
            if self.climb == CLIMB {
                self.climb = 0;
                self.lane = 1 - self.lane;
            } else {
                return;
            }
        }
        let Some(goal) = self.goal else { return };
        let dest = if goal.lane == self.lane {
            self.passage(self.x, goal.x, self.lane).then_some(goal.x)
        } else {
            self.ladder(goal)
        };
        let Some(dest) = dest else {
            self.goal = None;
            self.say(if self.has(Plate) { "plate" } else { "gap" });
            return;
        };
        let dx = dest - self.x;
        if dx != 0 {
            self.dir = dx.signum();
            self.walking = true;
            self.x += dx.clamp(-SPEED, SPEED);
        }
        if self.x == dest {
            self.walking = false;
            if goal.lane != self.lane {
                self.climb = 1;
                return;
            }
            self.goal = None;
            if let Some(index) = goal.index {
                self.arrive(index);
            }
        }
    }

    fn advance(&mut self) {
        self.tick = self.tick.saturating_add(1);
        for cat in &mut self.cats {
            cat.tick();
        }
        if !self.open
            && self.spots.iter().any(|s| {
                s.kind == Plate
                    && self
                        .cats
                        .iter()
                        .any(|c| c.lane == s.lane && (c.x - s.x).abs() < 28)
            })
        {
            self.open = true;
            self.say("open")
        }
        self.move_mouse();
        if self.outcome != Outcome::Running {
            return;
        }
        let seen = !self.hidden
            && self.climb == 0
            && self.cats.iter().any(|cat| {
                let dx = (self.x - cat.x) * cat.dir;
                cat.lane == self.lane
                    && cat.busy == 0
                    && (-30..=cat.range).contains(&dx)
                    && self.passage(self.x, cat.x, self.lane)
            });
        if seen {
            self.alert += 1;
            self.clean = false;
            if self.alert >= CAUGHT {
                self.outcome = Outcome::Lost;
                self.say("caught");
            }
        } else {
            self.alert = self.alert.saturating_sub(3);
        }
    }

    pub fn step(&mut self, ticks: u8) {
        for _ in 0..ticks {
            if self.outcome != Outcome::Running {
                break;
            }
            self.advance();
        }
    }
}
