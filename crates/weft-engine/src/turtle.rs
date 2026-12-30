//! Side-scrolling beach race. World x is relative to the turtle's feet, y is upwards.
//! All timers, motion, poses, collisions and checkpoint state use the same fixed clock.
use serde::{Deserialize, Serialize};

const HZ: f64 = 60.;
const SECTOR: f64 = 7200.;
const FINISH: f64 = 3. * SECTOR;
const BOOST: u16 = 138;
const RECOVERY: u16 = 144;
const CHARGE: u8 = 10;

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Menu,
    Run,
    Pause,
    Lost,
    Splash,
    Won,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    Start,
    Jump,
    Dash,
    Pause,
    Retry,
    Home,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Star,
    Crab,
    Castle,
    Gull,
    Ball,
}
use Kind::*;

#[derive(Clone, Copy, Debug, Serialize)]
pub struct Item {
    pub kind: Kind,
    pub x: f64,
    pub y: f64,
    pub angle: f64,
    #[serde(skip)]
    phase: f64,
}

impl Item {
    fn new(kind: Kind, x: f64, y: f64, phase: f64) -> Self {
        Self {
            kind,
            x,
            y,
            angle: 0.,
            phase,
        }
    }

    fn place(&mut self, t: f64) {
        let a = self.phase + t * 5.;
        match self.kind {
            Star => self.angle = a.sin() * 0.16,
            Crab => self.angle = (a * 2.).sin() * 0.09,
            Castle => (),
            Gull => {
                self.y = 49. + a.sin() * 5.;
                self.angle = a.sin();
            }
            Ball => {
                let u = (t * 0.97 + self.phase).fract();
                self.y = 4. * u * (1. - u) * 112.;
                self.angle = -a;
            }
        }
    }

    fn overlaps(&self, y: f64) -> bool {
        let (reach, height) = match self.kind {
            Star => (44., 21.),
            Crab => (53., 46.),
            Castle => (55., 82.),
            Gull => (56., 47.),
            Ball => (47., 51.),
        };
        self.x.abs() < reach && self.y + height > y + 7. && self.y < y + 72.
    }
}

// Each sector starts with a clear runway, then a set of hand-placed encounters.
// The same seed repeats the timing of the swinging and bouncing obstacles.
fn course(seed: u32, sector: usize) -> Vec<Item> {
    let mut items = vec![];
    let mut rng = seed;
    let mut add = |kind, x, y| {
        rng = rng.wrapping_mul(1664525).wrapping_add(1013904223);
        items.push(Item::new(kind, x, y, f64::from(rng) / f64::from(u32::MAX)));
    };
    for i in 0..4 {
        add(Star, 290. + i as f64 * 72., 31.);
    }
    let plans: [&[(i32, Kind)]; 3] = [
        &[
            (970, Crab),
            (1730, Crab),
            (2480, Castle),
            (3270, Gull),
            (4120, Crab),
            (4250, Crab),
            (5010, Castle),
            (5860, Gull),
            (6580, Crab),
        ],
        &[
            (860, Ball),
            (1610, Castle),
            (2250, Gull),
            (2880, Crab),
            (3010, Crab),
            (3690, Ball),
            (4340, Castle),
            (5070, Gull),
            (5210, Gull),
            (5860, Crab),
            (6540, Ball),
        ],
        &[
            (830, Gull),
            (1430, Castle),
            (2000, Crab),
            (2150, Castle),
            (2800, Ball),
            (3440, Gull),
            (3990, Castle),
            (4550, Crab),
            (4690, Crab),
            (5290, Ball),
            (5820, Gull),
            (6380, Castle),
            (6510, Crab),
        ],
    ];
    let mut previous = 0;
    for &(x, kind) in plans[sector] {
        add(kind, x as f64, 0.);
        if x - previous > 300 {
            let trail = match kind {
                Crab | Castle => [91., 144., 157., 144., 91.],
                Ball => [110., 177., 209., 177., 110.],
                Gull => [26., 26., 26., 26., 26.],
                Star => unreachable!(),
            };
            for (i, y) in trail.into_iter().enumerate() {
                add(Star, x as f64 + (i as f64 - 2.) * 76., y);
            }
        }
        previous = x;
    }
    items.sort_by(|a, b| a.x.total_cmp(&b.x));
    items
}

#[derive(Clone, Copy, Default)]
struct Bank {
    score: u32,
    stars: u32,
    smashed: u32,
}

#[derive(Clone, Copy, Serialize)]
pub struct Burst {
    pub label: &'static str,
    pub kind: Option<Kind>,
    pub age: u8,
    pub x: f64,
    pub y: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Race {
    pub phase: Phase,
    pub section: usize,
    pub tick: u32,
    pub distance: f64,
    pub finish: f64,
    pub y: f64,
    pub jumps: u8,
    pub hearts: u8,
    pub stars: u32,
    pub smashed: u32,
    pub score: u32,
    pub charge: u8,
    pub charge_max: u8,
    pub dash: u16,
    pub turbo: u16,
    pub shield: u16,
    pub cooldown: u16,
    pub recovery: u16,
    pub stun: u16,
    pub banner: u16,
    pub splash: u16,
    pub effects: Vec<Burst>,
    #[serde(skip)]
    seed: u32,
    #[serde(skip)]
    rest: f64,
    #[serde(skip)]
    vy: f64,
    #[serde(skip)]
    stride: f64,
    #[serde(skip)]
    bank: Bank,
    #[serde(skip)]
    track: Vec<Item>,
}

#[derive(Serialize)]
pub struct Frame<'a> {
    #[serde(flatten)]
    race: &'a Race,
    pub items: &'a [Item],
    pub roll: bool,
    pub swing: f64,
    pub bounce: f64,
    pub tilt: f64,
    pub progress: f64,
    pub meters: u32,
}

impl Race {
    pub fn new(seed: u32) -> Self {
        Self {
            phase: Phase::Menu,
            section: 0,
            tick: 0,
            distance: 0.,
            finish: FINISH,
            y: 0.,
            jumps: 0,
            hearts: 3,
            stars: 0,
            smashed: 0,
            score: 0,
            charge: 0,
            charge_max: CHARGE,
            dash: 0,
            turbo: 0,
            shield: 0,
            cooldown: 0,
            recovery: RECOVERY,
            stun: 0,
            banner: 0,
            splash: 0,
            effects: vec![],
            seed,
            rest: 0.,
            vy: 0.,
            stride: 0.,
            bank: Bank::default(),
            track: vec![],
        }
    }

    pub fn snapshot(&self) -> Frame<'_> {
        let swing = if self.jumps > 0 {
            1.
        } else {
            self.stride.sin()
        };
        let tilt = if self.stun > 0 {
            -0.4
        } else if self.jumps > 0 {
            -self.vy * 0.00042
        } else {
            (self.stride * 2.).cos() * 0.04
        };
        Frame {
            race: self,
            items: &self.track[..self.track.partition_point(|i| i.x <= 1460.)],
            roll: self.dash > 0 || self.turbo > 0,
            swing,
            bounce: swing.abs(),
            tilt,
            progress: self.distance / FINISH,
            meters: ((FINISH - self.distance) / 24.).ceil() as u32,
        }
    }

    fn reset(&mut self, section: usize, bank: Bank) {
        *self = Self {
            phase: Phase::Run,
            section,
            distance: SECTOR * section as f64,
            bank,
            stars: bank.stars,
            score: bank.score,
            smashed: bank.smashed,
            track: course(self.seed, section),
            ..Self::new(self.seed)
        };
    }

    fn effect(&mut self, label: &'static str, kind: Option<Kind>, x: f64, y: f64) {
        self.effects.push(Burst {
            label,
            kind,
            age: 0,
            x,
            y,
        });
    }

    fn command(&mut self, action: Action) {
        use Action::*;
        use Phase::{Pause as Paused, Run};
        match action {
            Home => *self = Self::new(self.seed),
            Start => self.reset(0, Bank::default()),
            Retry if self.phase == Phase::Lost => self.reset(self.section, self.bank),
            Pause if self.phase == Run => self.phase = Paused,
            Pause if self.phase == Paused => self.phase = Run,
            Jump if self.phase == Run && self.jumps < 2 && self.dash == 0 && self.stun == 0 => {
                self.vy = if self.jumps == 0 { 680. } else { 610. };
                self.jumps += 1;
                self.effect(
                    if self.jumps == 2 { "再蹦！" } else { "" },
                    None,
                    0.,
                    self.y,
                );
            }
            Dash if self.phase == Run
                && self.cooldown == 0
                && self.turbo == 0
                && self.stun == 0 =>
            {
                self.dash = 33;
                self.cooldown = RECOVERY;
                self.vy = -860.;
                self.effect("开溜！", None, 0., self.y + 68.);
            }
            _ => (),
        }
    }

    pub fn advance(&mut self, seconds: f64, action: Option<Action>) {
        if let Some(a) = action {
            self.command(a);
        }
        if !seconds.is_finite() || matches!(self.phase, Phase::Lost | Phase::Won | Phase::Pause) {
            return;
        }
        self.rest += seconds.clamp(0., 0.06) * HZ;
        while self.rest + 1e-9 >= 1. {
            self.rest -= 1.;
            match self.phase {
                Phase::Menu => {
                    self.tick += 1;
                    self.stride += 0.082;
                }
                Phase::Run => self.step(),
                Phase::Splash => {
                    self.tick += 1;
                    self.splash += 1;
                    if self.splash >= 96 {
                        self.phase = Phase::Won;
                    }
                }
                _ => {
                    self.rest = 0.;
                    break;
                }
            }
        }
    }

    fn collide(&mut self, item: Item) {
        if item.kind == Star {
            self.stars += 1;
            self.score += if self.turbo > 0 { 20 } else { 10 };
            self.effect("", Some(Star), item.x, item.y);
            if self.turbo == 0 {
                self.charge += 1;
                if self.charge == CHARGE {
                    self.charge = 0;
                    self.turbo = BOOST;
                    self.dash = 0;
                    self.cooldown = 0;
                    self.effect("龟速暴走！", None, 0., self.y + 92.);
                }
            }
        } else if self.turbo > 0 || self.dash > 0 {
            self.smashed += 1;
            self.score += 100;
            self.effect("走你！", Some(item.kind), item.x, item.y);
        } else if self.shield == 0 {
            self.hearts -= 1;
            self.stun = 17;
            self.shield = 98;
            let label = match item.kind {
                Crab => "夹到腚了！",
                Gull => "别薅头发！",
                Ball => "谁发的球？",
                _ => "脸刹成功！",
            };
            self.effect(label, Some(item.kind), item.x, item.y);
            if self.hearts == 0 {
                self.phase = Phase::Lost;
            }
        }
    }

    fn step(&mut self) {
        self.tick += 1;
        for n in [
            &mut self.cooldown,
            &mut self.dash,
            &mut self.turbo,
            &mut self.shield,
            &mut self.stun,
            &mut self.banner,
        ] {
            *n = n.saturating_sub(1);
        }
        let speed = [335., 380., 430.][self.section];
        let dx = speed / HZ
            * if self.stun > 0 {
                0.28
            } else if self.turbo > 0 {
                1.6
            } else if self.dash > 0 {
                1.86
            } else {
                1.
            };
        self.distance += dx;
        self.stride += dx * 0.044;
        self.vy -= 1660. / HZ;
        self.y += self.vy / HZ;
        if self.y <= 0. {
            if self.jumps != 0 {
                self.effect("", None, 0., 0.);
            }
            self.y = 0.;
            self.vy = 0.;
            self.jumps = 0;
        }
        self.effects.retain_mut(|e| {
            e.age += 1;
            e.x -= dx * 0.28;
            e.age < if e.label.is_empty() { 23 } else { 45 }
        });
        let mut i = 0;
        while i < self.track.len() {
            let item = &mut self.track[i];
            item.x -= dx;
            if item.x < -560. {
                self.track.remove(i);
                continue;
            }
            if item.x < 1500. {
                item.place(self.tick as f64 / HZ);
                if item.overlaps(self.y) {
                    let hit = self.track.remove(i);
                    self.collide(hit);
                    if self.phase == Phase::Lost {
                        return;
                    }
                    continue;
                }
            }
            i += 1;
        }
        if self.distance >= FINISH {
            self.distance = FINISH;
            self.score += 300 * u32::from(self.hearts);
            self.phase = Phase::Splash;
        } else if self.distance >= SECTOR * (self.section + 1) as f64 {
            self.section += 1;
            self.bank = Bank {
                score: self.score,
                stars: self.stars,
                smashed: self.smashed,
            };
            self.track = course(self.seed, self.section);
            self.hearts = (self.hearts + 1).min(3);
            self.banner = 97;
        }
    }
}
