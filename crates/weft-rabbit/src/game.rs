use std::f32::consts::PI;

pub const WIDTH: f32 = 2.44;
pub const CHARGE: u32 = 8;
pub const GOAL: u32 = 12;
pub const PICK: u32 = 1;
pub const JUMP: u32 = 2;
pub const SLIDE: u32 = 4;
pub const CRASH: u32 = 8;
pub const BOUNCE: u32 = 16;
pub const ROCKET: u32 = 32;
pub const SMASH: u32 = 64;

#[repr(u32)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Mode {
    Lobby,
    Running,
    Paused,
    Lost,
    Won,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Prop {
    pub kind: u8,
    pub lane: i32,
    pub at: f32,
    pub spent: bool,
}
impl Prop {
    pub fn x(&self, time: f32) -> f32 {
        if self.kind == b'~' {
            (time * 2.28 + self.at * 0.4).sin() * WIDTH
        } else {
            self.lane as f32 * WIDTH
        }
    }
    pub fn height(&self, time: f32) -> f32 {
        match self.kind {
            b'+' => 3.74,
            b'*' => 0.79 + 0.12 * (time * 4. + self.at).sin(),
            _ => 0.,
        }
    }
}

// Triplets are left, middle, right. One beat is 18/16/15 metres. A '+' is
// an aerial carrot over the mandatory wall after a trampoline ('=').
const FRIES: &[&str] = &[
    ".*.", "^^^", ".*.", "vvv", "*##", "*..", ".~.", "#.*", "^^^", "##*", "===", "+++", ".*.",
    "v#v", "*.^", "---", ".*#", "vvv", "#.*", "^^^", ".*.",
];
const SODA: &[&str] = &[
    ".*.", ".##", "*#^", ".~.", "vvv", "##*", "---", "=#=", "+++", "^^^", ".~.", "v#*", "#*#",
    "---", ".*.", "vvv", "#^*", ".~.", "^^^", "===", "+++", ".~.", "*##", "vvv", "^^^", ".*.",
];
const DONUT: &[&str] = &[
    ".*.", "^^^", ".~.", "##*", "vvv", "---", "#*#", "===", "+++", ".~.", "^#v", "*##", "---",
    "vvv", ".~.", "#*#", "^^^", "##*", ".~.", "---", "vvv", "=#=", "+++", "^#^", ".~.", "v#v",
    "*##", "---", "^^^", "#*#", "vvv", ".*.",
];

fn course(level: usize) -> (Vec<Prop>, f32) {
    let rows = [FRIES, SODA, DONUT][level];
    let gap = [18., 16., 15.][level];
    let mut props = vec![];
    for (i, row) in rows.iter().enumerate() {
        let at = 13. + i as f32 * gap;
        for (j, kind) in row.bytes().enumerate() {
            let lane = j as i32 - 1;
            let mut add = |kind, at| {
                props.push(Prop {
                    lane,
                    kind,
                    at,
                    spent: false,
                })
            };
            match kind {
                b'.' => (),
                b'-' if lane != 0 => (),
                b'*' => {
                    for d in [-3., 0., 3.] {
                        add(kind, at + d)
                    }
                }
                b'+' => {
                    // Match the wall and pickup arc to the speed of this course.
                    let pace = [10., 11., 12.][level];
                    add(b'#', at - gap + pace * 0.62);
                    for d in [pace * 0.38, pace * 0.55, pace * 0.72] {
                        add(kind, at - gap + d)
                    }
                }
                _ => add(kind, at),
            }
        }
    }
    props.sort_by(|a, b| a.at.total_cmp(&b.at));
    (props, 15. + gap * rows.len() as f32)
}

#[derive(PartialEq, Debug)]
pub struct Run {
    pub props: Vec<Prop>,
    pub mode: Mode,
    pub level: usize,
    pub look: usize,
    pub lane: i32,
    pub x: f32,
    pub y: f32,
    pub vy: f32,
    pub distance: f32,
    pub length: f32,
    pub speed: f32,
    pub clock: u32,
    pub hearts: u32,
    pub carrots: u32,
    pub charge: u32,
    pub invul: u32,
    pub turbo: u32,
    pub crouch: u32,
    pub spring: bool,
    pub landing: u32,
    pub flags: u32,
    pub call: u32,
    pub call_time: u32,
    pub stars: u32,
    pub last_hit: u8,
    pub pending_jump: u32,
}

impl Run {
    pub fn new(level: usize, look: usize, mode: Mode) -> Self {
        let (props, length) = course(level);
        Self {
            props,
            mode,
            level,
            look,
            lane: 0,
            x: 0.,
            y: 0.,
            vy: 0.,
            distance: 0.,
            length,
            speed: [10., 11., 12.][level],
            clock: 0,
            hearts: 3,
            carrots: 0,
            charge: 0,
            invul: 0,
            turbo: 0,
            crouch: 0,
            spring: false,
            landing: 0,
            flags: 0,
            call: 0,
            call_time: 0,
            stars: 0,
            last_hit: 0,
            pending_jump: 0,
        }
    }
    pub fn time(&self) -> f32 {
        self.clock as f32 / 60.
    }
    pub fn command(&mut self, key: u32) {
        match (key, self.mode) {
            (0, _) => *self = Self::new(self.level, self.look, Mode::Lobby),
            (1, _) => *self = Self::new(self.level, self.look, Mode::Running),
            (2, Mode::Running) => self.mode = Mode::Paused,
            (3, Mode::Paused) => self.mode = Mode::Running,
            (4 | 5, Mode::Running) => {
                self.lane = (self.lane + if key == 4 { -1 } else { 1 }).clamp(-1, 1)
            }
            (6, Mode::Running) => {
                if self.y == 0. {
                    self.crouch = 0;
                    self.vy = 10.4;
                    self.flags |= JUMP;
                } else if self.vy < 0. && self.y < 0.98 {
                    self.pending_jump = 7
                }
            }
            (7, Mode::Running) => {
                self.pending_jump = 0;
                self.crouch = 54;
                self.flags |= SLIDE;
                if self.y > 0. {
                    self.vy = -16.
                }
            }
            (8, Mode::Won) if self.level < 2 => {
                *self = Self::new(self.level + 1, self.look, Mode::Running)
            }
            (10..=12, Mode::Lobby) => {
                *self = Self::new((key - 10) as usize, self.look, Mode::Lobby)
            }
            (13..=15, Mode::Lobby) => self.look = (key - 13) as usize,
            _ => (),
        }
    }
    fn shout(&mut self, call: u32, frames: u32) {
        self.call = call;
        self.call_time = frames;
    }
    fn pick(&mut self) {
        self.flags |= PICK;
        self.carrots += 1;
        if self.turbo == 0 {
            self.charge += 1;
            if self.charge == CHARGE {
                self.flags |= ROCKET;
                self.turbo = 150;
                self.charge = 0;
                self.shout(1, 74);
            }
        }
    }
    fn hit(&mut self, kind: u8) {
        if self.turbo > 0 || self.spring && self.y > 2.45 {
            self.flags |= SMASH;
            return;
        }
        if self.invul > 0 {
            return;
        }
        self.hearts -= 1;
        self.last_hit = kind;
        self.invul = 105;
        self.crouch = 0;
        self.flags |= CRASH;
        self.shout(2, 51);
        if self.hearts == 0 {
            self.mode = Mode::Lost;
        }
    }
    pub fn step(&mut self) {
        if self.mode != Mode::Running {
            return;
        }
        self.clock += 1;
        for t in [
            &mut self.invul,
            &mut self.crouch,
            &mut self.turbo,
            &mut self.landing,
            &mut self.call_time,
            &mut self.pending_jump,
        ] {
            *t = t.saturating_sub(1);
        }
        if self.call_time == 0 {
            self.call = 0
        }
        let speed = if self.invul > 88 {
            0.37
        } else if self.turbo > 0 {
            1.38
        } else {
            1.
        };
        let previous = self.distance;
        self.distance = (self.distance + self.speed * speed / 60.).min(self.length);
        let dx = self.lane as f32 * WIDTH - self.x;
        self.x += dx.clamp(-0.239, 0.239);
        if self.y > 0. || self.vy > 0. {
            self.vy -= 25. / 60.;
            self.y = (self.y + self.vy / 60.).max(0.);
            if self.y == 0. {
                self.spring = false;
                self.landing = 9;
                self.vy = 0.;
                if self.pending_jump > 0 {
                    self.command(6);
                    self.pending_jump = 0;
                }
            }
        }
        // Each row crosses the runner's plane exactly once. Even an accelerated
        // step cannot skip a thin obstacle or award a carrot more than once.
        let time = self.time();
        let first = self.props.partition_point(|p| p.at <= previous);
        for i in first..self.props.len() {
            let p = self.props[i];
            if p.at > self.distance {
                break;
            }
            if p.spent {
                continue;
            }
            self.props[i].spent = true;
            let dx = (p.x(time) - self.x).abs();
            match p.kind {
                b'*' | b'+' => {
                    if self.turbo > 0
                        || (dx < 1.025 && (self.y + 0.73 - p.height(time)).abs() < 1.27)
                    {
                        self.pick()
                    } else {
                        self.props[i].spent = false;
                    }
                }
                b'=' if dx <= WIDTH * 0.5 && self.y < 0.72 => {
                    self.crouch = 0;
                    self.spring = true;
                    self.vy = 13.76;
                    self.flags |= BOUNCE;
                    self.shout(3, 46);
                }
                b'-' if self.y < 0.78 => self.hit(p.kind),
                b'~' if dx < 1.146 && self.y < 2.15 => self.hit(p.kind),
                b'#' if dx <= WIDTH * 0.5 && self.y < 2.41 => self.hit(p.kind),
                b'^' if dx <= WIDTH * 0.5 && self.y < 0.85 => self.hit(p.kind),
                b'v' if dx <= WIDTH * 0.5 && (self.crouch == 0 || self.y > 0.18) => {
                    self.hit(p.kind)
                }
                _ => {
                    self.props[i].spent = false;
                }
            }
            if self.mode == Mode::Lost {
                return;
            }
        }
        if self.distance >= self.length {
            self.mode = Mode::Won;
            self.stars = 1 + u32::from(self.hearts == 3) + u32::from(self.carrots >= GOAL);
        }
    }

    pub fn cue(&self) -> (u8, u32) {
        let time = self.time();
        for p in &self.props {
            let gap = p.at - self.distance;
            if gap <= 0. || p.spent {
                continue;
            }
            if gap > self.speed * 1.6 {
                break;
            }
            if p.kind == b'~'
                || p.kind == b'-'
                || (p.x(time) - self.x).abs() <= WIDTH * 0.5 && !matches!(p.kind, b'*' | b'+')
            {
                if p.kind == b'#' && self.spring {
                    continue;
                }
                return (p.kind, gap.ceil() as u32);
            }
        }
        (0, 0)
    }
    pub fn roller(&self) -> f32 {
        self.time() * PI * 1.8
    }
}
