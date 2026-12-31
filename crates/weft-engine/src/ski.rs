//! Downhill coordinates in metres. X follows the centre of the piste, height
//! is relative to the local snowpack. Only simulation ticks consume input.
use crate::Outcome;
use serde::{Deserialize, Serialize};

const HZ: f64 = 120.0;
const DT: f64 = 1.0 / HZ;
const BRIDGE: f64 = 3.8;

#[derive(Clone, Copy, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct SkiInput {
    pub turn: f64,
    pub jump: bool,
    pub weave: bool,
    pub tuck: bool,
    pub brake: bool,
}

#[derive(Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Ring,
    Sky,
    Pine,
    Rock,
    Log,
    Rift,
}

#[derive(Clone, Copy, Serialize)]
pub struct Feature {
    pub at: f64,
    pub x: f64,
    pub kind: Kind,
    pub width: f64, // half width
    pub length: f64,
}

#[derive(Serialize)]
pub struct Course {
    pub level: u8,
    pub length: f64,
    pub features: Vec<Feature>,
    pub goal: u32,
}

impl Course {
    fn new(level: u8) -> Option<Self> {
        use Kind::*;
        // Ring/obstacle pairs define the slalom. Every rift has an open side.
        let (length, goal, layout): (u16, u32, &[(u16, i8, Kind)]) = match level {
            1 => (
                900,
                5,
                &[
                    (34, 0, Ring),
                    (93, -3, Ring),
                    (137, 2, Pine),
                    (163, -4, Ring),
                    (225, -3, Rift),
                    (234, -3, Sky),
                    (290, 3, Ring),
                    (336, -3, Rock),
                    (378, 0, Ring),
                    (433, 0, Log),
                    (476, 4, Ring),
                    (533, -2, Pine),
                    (570, 3, Ring),
                    (634, 3, Rift),
                    (642, 4, Sky),
                    (706, -4, Ring),
                    (752, 1, Rock),
                    (797, -2, Ring),
                    (847, 3, Ring),
                ],
            ),
            2 => (
                1260,
                7,
                &[
                    (34, 0, Ring),
                    (83, 3, Ring),
                    (126, -2, Pine),
                    (153, 4, Ring),
                    (211, 3, Rift),
                    (221, 3, Sky),
                    (271, 0, Ring),
                    (312, 3, Log),
                    (351, -4, Ring),
                    (395, -3, Pine),
                    (395, 6, Rock),
                    (438, 2, Ring),
                    (487, 0, Rock),
                    (534, -4, Ring),
                    (589, -3, Rift),
                    (597, -4, Sky),
                    (644, 2, Pine),
                    (696, -2, Ring),
                    (748, -3, Log),
                    (791, 4, Ring),
                    (838, -4, Pine),
                    (838, 3, Rock),
                    (887, 0, Ring),
                    (954, 3, Rift),
                    (963, 2, Sky),
                    (1012, -2, Ring),
                    (1061, 0, Log),
                    (1102, 4, Ring),
                    (1153, 2, Pine),
                    (1207, -2, Ring),
                ],
            ),
            3 => (
                1580,
                9,
                &[
                    (34, 0, Ring),
                    (80, -4, Ring),
                    (118, 0, Pine),
                    (144, -3, Ring),
                    (199, -3, Rift),
                    (208, -3, Sky),
                    (256, 2, Ring),
                    (301, 0, Log),
                    (342, -3, Ring),
                    (387, -2, Pine),
                    (387, 5, Rock),
                    (434, 2, Ring),
                    (491, 3, Rift),
                    (501, 4, Sky),
                    (552, 1, Pine),
                    (598, -3, Ring),
                    (638, -3, Rock),
                    (638, 5, Pine),
                    (677, 1, Ring),
                    (717, 1, Log),
                    (760, -4, Ring),
                    (814, -3, Rift),
                    (824, -4, Sky),
                    (868, 1, Ring),
                    (911, -3, Pine),
                    (911, 4, Pine),
                    (955, 0, Ring),
                    (993, 0, Rock),
                    (1038, 4, Ring),
                    (1097, 3, Rift),
                    (1106, 3, Sky),
                    (1150, -2, Ring),
                    (1194, -1, Pine),
                    (1194, 6, Rock),
                    (1237, 3, Ring),
                    (1278, 3, Log),
                    (1324, -2, Ring),
                    (1384, -3, Rift),
                    (1394, -2, Sky),
                    (1445, 1, Ring),
                    (1488, 0, Pine),
                    (1488, -6, Rock),
                    (1535, 4, Ring),
                ],
            ),
            _ => return None,
        };
        let features = layout
            .iter()
            .map(|&(at, x, kind)| Feature {
                at: at.into(),
                x: x.into(),
                kind,
                width: match kind {
                    Ring | Sky => 2.25,
                    Rock => 1.55,
                    Pine => 1.35,
                    Log => 4.4,
                    Rift => 6.0,
                },
                length: if kind == Rift {
                    12.0 + f64::from(level) * 2.0
                } else {
                    0.0
                },
            })
            .collect();
        Some(Self {
            level,
            length: length.into(),
            goal,
            features,
        })
    }
}

#[derive(Serialize)]
pub struct Ski {
    #[serde(skip)]
    pub course: Course,
    pub outcome: Outcome,
    pub ticks: u32,
    pub distance: f64,
    pub x: f64,
    pub vx: f64,
    pub height: f64,
    pub vy: f64,
    pub speed: f64,
    pub lead: f64,
    pub energy: u32,
    pub bridge: f64,
    pub stun: f64,
    pub hits: u32,
    pub rings: u32,
    pub sky: u32,
    pub combo: u32,
    pub score: u32,
    pub passed: usize,
    pub last_hit: Option<Kind>,
    #[serde(skip)]
    rift: Option<Feature>,
    #[serde(skip)]
    acc: f64,
    #[serde(skip)]
    held: SkiInput,
    #[serde(skip)]
    jump_pending: bool,
    #[serde(skip)]
    weave_pending: bool,
}

impl Ski {
    pub fn new(level: u8) -> Option<Self> {
        Some(Self {
            course: Course::new(level)?,
            outcome: Outcome::Running,
            ticks: 0,
            distance: 0.,
            x: 0.,
            vx: 0.,
            height: 0.,
            vy: 0.,
            speed: 9.,
            lead: 100.,
            energy: 40,
            bridge: 0.,
            stun: 0.,
            hits: 0,
            rings: 0,
            sky: 0,
            combo: 0,
            score: 0,
            passed: 0,
            last_hit: None,
            rift: None,
            acc: 0.,
            held: SkiInput::default(),
            jump_pending: false,
            weave_pending: false,
        })
    }

    pub fn step(&mut self, dt: f64, input: SkiInput) {
        if self.outcome != Outcome::Running
            || !dt.is_finite()
            || dt <= 0.
            || !input.turn.is_finite()
        {
            return;
        }
        self.jump_pending |= input.jump && !self.held.jump;
        self.weave_pending |= input.weave && !self.held.weave;
        self.held = input;
        self.acc += dt.min(crate::MAX_STEP);
        while self.acc + 1e-10 >= DT && self.outcome == Outcome::Running {
            self.acc -= DT;
            self.tick();
        }
    }

    fn tick(&mut self) {
        self.ticks += 1;
        self.stun = (self.stun - DT).max(0.);
        let input = self.held;
        if self.stun == 0. {
            if self.weave_pending && self.energy == 100 && self.bridge == 0. {
                self.energy = 0;
                self.bridge = BRIDGE;
                self.vy = 0.;
            } else if self.jump_pending && self.height == 0. && self.bridge == 0. {
                self.vy = 6.9;
            }
        }
        self.weave_pending = false;
        self.jump_pending = false;
        let on_bridge = self.bridge > 0.;
        if on_bridge {
            self.height = (self.height + 10. * DT).min(4.6);
            self.bridge = (self.bridge - DT).max(0.);
        } else {
            self.vy -= 11. * DT;
            self.height = (self.height + self.vy * DT).max(0.);
            if self.height == 0. {
                self.vy = 0.;
            }
        }
        let level = f64::from(self.course.level);
        let cruise = 17. + 2. * level;
        let turn = input.turn.clamp(-1., 1.);
        let target = if self.stun > 0. {
            9.
        } else if on_bridge {
            cruise + 10.
        } else if input.brake {
            12.
        } else if self.x.abs() > 8. {
            cruise - 5.
        } else if input.tuck {
            cruise + 6.
        } else {
            cruise - turn.abs() * 1.2
        };
        self.speed += (target - self.speed) * 2.3 * DT;
        let grip = if self.height > 0. && !on_bridge {
            4.
        } else {
            12.
        };
        self.vx += (turn * (10.5 + level) - self.vx) * grip * DT;
        self.x = (self.x + self.vx * DT).clamp(-8.8, 8.8);
        self.distance = (self.distance + self.speed * DT).min(self.course.length);
        self.lead = (self.lead + (self.speed - cruise + 1.5 - 0.48 * level) * DT).min(120.);
        self.cross_features(on_bridge);
        if self.lead <= 0. {
            self.lead = 0.;
            self.outcome = Outcome::Lost;
        } else if self.distance >= self.course.length {
            self.outcome = Outcome::Won;
            self.score += 1000 + self.lead as u32 * 5 + if self.hits == 0 { 500 } else { 0 };
        }
    }

    fn cross_features(&mut self, on_bridge: bool) {
        use Kind::*;

        while let Some(f) = self.course.features.get(self.passed).copied() {
            if self.distance < f.at {
                break;
            }
            self.passed += 1;
            if matches!(f.kind, Ring | Sky) {
                self.collect(f);
            } else if f.kind == Rift {
                self.rift = Some(f);
            } else if !on_bridge && (self.x - f.x).abs() <= f.width {
                if f.kind == Pine || self.height < (if f.kind == Rock { 1.15 } else { 0.85 }) {
                    self.crash(f.kind);
                } else {
                    self.score += 75;
                }
            }
        }
        // A rift has depth. A jump that lands inside still counts as a fall.
        if let Some(f) = self.rift {
            if self.distance >= f.at + f.length {
                self.rift = None;
            } else if !on_bridge && self.height < 0.05 && (self.x - f.x).abs() <= f.width {
                self.crash(Rift);
                self.rift = None;
            }
        }
    }

    fn crash(&mut self, kind: Kind) {
        if self.stun > 0. {
            return;
        }
        self.hits += 1;
        self.combo = 0;
        self.stun = 0.85;
        self.speed = 7.;
        self.last_hit = Some(kind);
        self.lead -= 32.;
    }

    fn collect(&mut self, f: Feature) {
        let high = f.kind == Kind::Sky;
        if (self.x - f.x).abs() <= f.width
            && if high {
                self.height >= 3.
            } else {
                self.height < 3.
            }
        {
            self.combo += 1;
            if high {
                self.sky += 1;
            } else {
                self.rings += 1;
            }
            self.energy = (self.energy + if high { 40 } else { 30 }).min(100);
            self.score += (if high { 500 } else { 100 }) * self.combo.min(5);
        } else if !high {
            self.combo = 0;
        }
    }
}
