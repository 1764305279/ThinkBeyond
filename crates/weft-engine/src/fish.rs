//! The renderer and collision test share the same bent spine, cross sections
//! and forked tail. A click fixes a point on the board, not a lock on the fish.
use super::{EPS, Game, Hit, Outcome, Point, Random};
use serde::Serialize;
use std::{collections::VecDeque, f64::consts::TAU};

const FALL: f64 = 0.155;
const HOME: Point = Point { x: 480., y: 283. };
// Arc length along the midline and half thickness, nose to caudal peduncle.
const PROFILE: [(f64, f64); 17] = [
    (-204., 1.),
    (-201., 16.),
    (-192., 32.),
    (-178., 46.),
    (-160., 58.),
    (-135., 68.),
    (-106., 74.),
    (-74., 77.),
    (-40., 76.),
    (-6., 71.),
    (26., 62.),
    (54., 50.),
    (78., 37.),
    (98., 26.),
    (113., 19.),
    (126., 16.),
    (136., 16.),
];

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    Rest,
    Head,
    Tail,
    Roll,
    Jump,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Rib {
    pub x: f64,
    pub y: f64,
    pub angle: f64,
    pub radius: f64,
}

impl Rib {
    fn offset(self, forward: f64, down: f64) -> Point {
        let (s, c) = self.angle.sin_cos();
        Point {
            x: self.x + c * forward - s * down,
            y: self.y + s * forward + c * down,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Blade {
    pub point: Point,
    pub at: f64,
    pub fall: f64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Fish {
    pub action: Action,
    pub progress: f64,
    pub roll: f64,
    pub lift: f64,
    pub ribs: [Rib; PROFILE.len()],
    pub tail: [Point; 11],
    pub blades: VecDeque<Blade>,
    pub combo: i32,
    pub best: i32,
    pub misses: i32,
    #[serde(skip)]
    from: Point,
    #[serde(skip)]
    to: Point,
    #[serde(skip)]
    started: f64,
    #[serde(skip)]
    duration: f64,
    #[serde(skip)]
    bag: [Action; 4],
    #[serde(skip)]
    remaining: usize,
    #[serde(skip)]
    bounce_start: f64,
}

impl Fish {
    pub(super) fn new(rng: &mut Random) -> Self {
        let mut fish = Self {
            action: Action::Rest,
            progress: 0.,
            roll: 0.,
            lift: 0.,
            ribs: PROFILE.map(|(x, radius)| Rib {
                x,
                y: 0.,
                angle: 0.,
                radius,
            }),
            tail: [HOME; 11],
            blades: VecDeque::new(),
            combo: 0,
            best: 0,
            misses: 0,
            from: HOME,
            to: HOME,
            started: 0.,
            duration: rng.range(0.72, 1.05),
            bag: [Action::Head, Action::Tail, Action::Roll, Action::Jump],
            remaining: 0,
            bounce_start: -1.,
        };
        fish.pose(0.);
        fish
    }

    // Draw without replacement so a quiet player can see all four moves.
    fn dodge(&mut self, now: f64, speed: i32, rng: &mut Random) {
        if self.remaining == 0 {
            self.remaining = self.bag.len();
        }
        let i = rng.range(0., self.remaining as f64) as usize;
        self.remaining -= 1;
        self.bag.swap(i, self.remaining);
        self.action = self.bag[self.remaining];
        self.started = now;
        self.duration = match self.action {
            Action::Roll => 0.84,
            Action::Jump => 0.79,
            _ => 0.72,
        } * [1.26, 1., 0.82][speed as usize - 1];
        let direction = if self.from.x > HOME.x { -1. } else { 1. };
        self.to = Point {
            x: HOME.x + direction * rng.range(72., 114.),
            y: if self.from.y >= HOME.y {
                rng.range(180., 208.)
            } else {
                rng.range(328., 346.)
            },
        };
    }

    fn recoil(&mut self, now: f64, speed: i32, rng: &mut Random) {
        // Keep the current arc continuous on rapid taps. The moving body is
        // always targetable, including during recoil and at the apex.
        if self.action == Action::Rest {
            self.dodge(now, speed, rng);
        }
        if now - self.bounce_start >= 0.52 && self.action != Action::Jump {
            self.bounce_start = now;
        }
    }

    pub(super) fn chop(&mut self, now: f64, point: Point, speed: i32, rng: &mut Random) {
        self.blades.push_back(Blade {
            point,
            at: now + FALL,
            fall: FALL,
        });
        // Allow a first strike and a short opening on landing. A fish that
        // has caught its breath reacts as soon as the next swing begins.
        if self.action == Action::Rest && now - self.started > 0.23 {
            self.dodge(now, speed, rng);
            self.pose(now);
        }
    }

    fn advance(&mut self, now: f64, speed: i32, rng: &mut Random) {
        let end = self.started + self.duration;
        if now >= end {
            if self.action == Action::Rest {
                self.dodge(end, speed, rng);
            } else {
                self.action = Action::Rest;
                self.from = self.to;
                self.started = end;
                self.duration = rng.range(0.56, 0.95) * [1.3, 1., 0.77][speed as usize - 1];
            }
        }
        self.pose(now);
    }

    fn pose(&mut self, now: f64) {
        self.progress = ((now - self.started) / self.duration).clamp(0., 1.);
        let p = self.progress;
        let wave = (TAU * 0.5 * p).sin();
        let ease = p * p * (3. - 2. * p);
        let interpolate = |a: f64, b: f64| a + (b - a) * ease;
        let mut centre = Point {
            x: interpolate(self.from.x, self.to.x),
            y: interpolate(self.from.y, self.to.y) + (now * 6.).sin() * 2.,
        };
        self.roll = 0.;
        self.lift = 0.;
        let mut head = 0.;
        let mut tail = 0.;
        let mut pitch = 0.;
        match self.action {
            Action::Head => head = wave.powf(0.85) * 0.89,
            Action::Tail => tail = wave.powf(0.85) * 1.08,
            Action::Jump => {
                self.lift = 4. * p * (1. - p) * (centre.y - 140.);
                centre.y -= self.lift;
                pitch = 0.28 * (TAU * p).sin();
            }
            Action::Roll => {
                self.roll = TAU * ease;
                centre.y -= (centre.y - 152.) * wave;
            }
            Action::Rest => {}
        }
        // Integrate unit tangents outward from the middle; bending preserves
        // length. Lift just one end, keeping the other side on the board.
        let angle = |x: f64| {
            let u = ((x + 80.) / 170.).clamp(0., 1.);
            let f = u * u * (3. - 2. * u);
            pitch + head * (1. - f) - tail * f + (now * 9. - x * 0.018).sin() * (0.025 + 0.12 * f)
        };
        let bend = head.max(tail);
        centre.y += (208. - centre.y) * bend;
        let phase = ((now - self.bounce_start) / 0.52).clamp(0., 1.);
        let recoil = 4. * phase * (1. - phase) * (centre.y - 146. - 39. * bend).clamp(0., 132.);
        centre.y -= recoil;
        self.lift += recoil;
        let mut pos = centre;
        let mut last = 0.;
        for i in (0..10).rev().chain(10..PROFILE.len()) {
            if i == 10 {
                pos = centre;
                last = 0.;
            }
            let (x, radius) = PROFILE[i];
            let (s, c) = angle((x + last) / 2.).sin_cos();
            pos.x += (x - last) * c;
            pos.y += (x - last) * s;
            last = x;
            let thickness = 1. - 0.45 * self.roll.sin().powi(2);
            self.ribs[i] = Rib {
                x: pos.x,
                y: pos.y,
                angle: angle(x),
                radius: radius * thickness,
            };
        }
        let mut root = self.ribs[16];
        root.angle += 0.19 * (now * 9. - 3.).sin();
        let span = 1. - 0.83 * self.roll.sin().powi(2);
        self.tail = [
            (-11., -13.),
            (9., -26.),
            (48., -57.),
            (74., -64.),
            (72., -41.),
            (50., 0.),
            (73., 38.),
            (78., 62.),
            (53., 57.),
            (11., 27.),
            (-11., 13.),
        ]
        .map(|(x, y)| root.offset(x, y * span));

        // Leave the HUD clear even at the end of a whip-like tail flick.
        // Translate the entire skeleton, so a curled tip never gets flattened.
        let top = self
            .ribs
            .iter()
            .map(|r| r.y - r.radius)
            .chain(self.tail.iter().map(|v| v.y))
            .fold(f64::INFINITY, f64::min);
        let shift = (74. - top).max(0.);
        if shift > 0. {
            for rib in &mut self.ribs {
                rib.y += shift;
            }
            for point in &mut self.tail {
                point.y += shift;
            }
            self.lift = (self.lift - shift).max(0.);
        }
    }

    fn contains(&self, p: Point) -> bool {
        // A little tolerance along the outline for touch screens.
        let edge = |r: Rib, side: f64| r.offset(0., side * (r.radius + 6.));
        let body = self
            .ribs
            .iter()
            .map(|&r| edge(r, -1.))
            .chain(self.ribs.iter().rev().map(|&r| edge(r, 1.)));
        inside(p, body) || inside(p, self.tail.into_iter())
    }
}

fn inside(p: Point, vertices: impl Iterator<Item = Point>) -> bool {
    let mut hit = false;
    let mut previous = None;
    let mut first = None;
    let mut cross = |a: Point, b: Point| {
        if (a.y > p.y) != (b.y > p.y) && p.x < a.x + (b.x - a.x) * (p.y - a.y) / (b.y - a.y) {
            hit = !hit;
        }
    };
    for v in vertices {
        if let Some(last) = previous {
            cross(last, v);
        } else {
            first = Some(v);
        }
        previous = Some(v);
    }
    if let (Some(last), Some(start)) = (previous, first) {
        cross(last, start);
    }
    hit
}

impl Game {
    pub(super) fn step_fish(&mut self) {
        let fish = self.fish.as_mut().unwrap();
        let speed = self.spec.speed;
        // Split the frame at *each* contact. A slow frame must not change
        // which side of the silhouette was under a knife when it landed.
        while let Some(&blade) = fish.blades.front().filter(|b| b.at <= self.time + EPS) {
            fish.blades.pop_front();
            let contact = blade.at.min(self.time);
            fish.advance(contact, speed, &mut self.rng);
            let bad = !fish.contains(blade.point);
            self.events.push(Hit {
                x: blade.point.x,
                y: blade.point.y,
                bad,
            });
            if bad {
                fish.combo = 0;
                fish.misses += 1;
            } else {
                fish.combo += 1;
                fish.best = fish.best.max(fish.combo);
                self.count += 1;
                if self.count >= self.spec.target {
                    self.outcome = Outcome::Won;
                    self.time = contact;
                    break;
                }
                fish.recoil(contact, speed, &mut self.rng);
            }
        }
        if self.time + EPS >= f64::from(self.spec.time) || self.outcome != Outcome::Running {
            fish.blades.clear();
        }
        fish.advance(self.time, speed, &mut self.rng);
    }
}
