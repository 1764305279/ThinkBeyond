//! Small fixed-step rigid body solver for the beach levels. Units are pixels and seconds.
use serde::Serialize;
use std::ops::{Add, Mul, Neg, Sub};

#[derive(Clone, Copy, Default, Debug, Serialize)]
pub(crate) struct V {
    pub x: f64,
    pub y: f64,
}

pub(crate) fn v(x: f64, y: f64) -> V {
    V { x, y }
}
impl Add for V {
    type Output = Self;
    fn add(self, b: Self) -> Self {
        v(self.x + b.x, self.y + b.y)
    }
}
impl Sub for V {
    type Output = Self;
    fn sub(self, b: Self) -> Self {
        self + -b
    }
}
impl Neg for V {
    type Output = Self;
    fn neg(self) -> Self {
        v(-self.x, -self.y)
    }
}
impl Mul<f64> for V {
    type Output = Self;
    fn mul(self, k: f64) -> Self {
        v(self.x * k, self.y * k)
    }
}
impl V {
    fn dot(self, b: Self) -> f64 {
        self.x * b.x + self.y * b.y
    }
    fn perp(self) -> Self {
        v(-self.y, self.x)
    }
    fn cross(self, b: Self) -> f64 {
        self.perp().dot(b)
    }
    pub fn len(self) -> f64 {
        self.dot(self).sqrt()
    }
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Kind {
    Ground,
    Wood,
    Ice,
    Stone,
    Boom,
    Gull,
    Capy,
    Puff,
    Frog,
}
use Kind::*;

#[derive(Clone, Debug, Serialize)]
pub(crate) struct Body {
    pub kind: Kind,
    pub p: V,
    pub w: f64,
    pub h: f64,
    pub angle: f64,
    pub vel: V,
    pub dead: bool,
    #[serde(skip)]
    pub spin: f64,
    #[serde(skip)]
    mass_inv: f64,
    #[serde(skip)]
    moment_inv: f64,
    #[serde(skip)]
    axes: [V; 2],
    #[serde(skip)]
    reach: f64,
}

impl Body {
    pub fn new(kind: Kind, p: V, w: f64, h: f64) -> Self {
        let mut b = Self {
            kind,
            p,
            w,
            h,
            angle: 0.,
            vel: V::default(),
            spin: 0.,
            mass_inv: 0.,
            moment_inv: 0.,
            axes: [v(1., 0.), v(0., 1.)],
            reach: w.hypot(h) * 0.5,
            dead: false,
        };
        b.mass_inv = match kind {
            Ground | Stone => 0.,
            Gull => 1.4,
            Capy | Puff | Frog => 0.39,
            _ => 3900. / (w * h),
        };
        b.moment_inv = b.mass_inv
            * if b.round() {
                8. / (w * w)
            } else {
                12. / (w * w + h * h)
            };
        b
    }
    fn round(&self) -> bool {
        matches!(self.kind, Gull | Capy | Puff | Frog)
    }
    pub fn fixed(&self) -> bool {
        self.mass_inv == 0.
    }
    pub fn advance(&mut self, dt: f64, gravity: f64) {
        self.vel.y += gravity * dt;
        self.p = self.p + self.vel * dt;
        self.angle += self.spin * dt;
        self.spin *= 0.994;
        let (s, c) = self.angle.sin_cos();
        self.axes = [v(c, s), v(-s, c)];
    }
    fn halves(&self) -> [f64; 2] {
        [self.w * 0.5, self.h * 0.5]
    }
    fn extent(&self, axis: V) -> f64 {
        self.axes[0].dot(axis).abs() * self.w * 0.5 + self.axes[1].dot(axis).abs() * self.h * 0.5
    }
    fn speed_at(&self, offset: V) -> V {
        self.vel + offset.perp() * self.spin
    }
    fn weight(&self, offset: V, axis: V) -> f64 {
        self.mass_inv + self.moment_inv * offset.cross(axis).powi(2)
    }
    fn impulse(&mut self, r: V, force: V) {
        self.vel = self.vel + force * self.mass_inv;
        self.spin += self.moment_inv * r.cross(force);
    }
}

// Normal points from a to b. Two contacts keep long bridges on their supports.
struct Contact {
    n: V,
    depth: f64,
    points: [V; 2],
    count: usize,
}
impl Contact {
    fn one(n: V, depth: f64, p: V) -> Self {
        Self {
            n,
            depth,
            points: [p, p],
            count: 1,
        }
    }
    fn reversed(mut self) -> Self {
        self.n = -self.n;
        self
    }
}

fn rectangle_circle(a: &Body, b: &Body) -> Option<Contact> {
    let d = b.p - a.p;
    let [u, t] = a.axes;
    let [w, h] = a.halves();
    let (x, y) = (u.dot(d), t.dot(d));
    let q = a.p + u * x.clamp(-w, w) + t * y.clamp(-h, h);
    let delta = b.p - q;
    let dist = delta.len();
    let r = b.w * 0.5;
    if dist >= r {
        return None;
    }
    if dist > 1e-7 {
        return Some(Contact::one(delta * (1. / dist), r - dist, q));
    }
    let (n, face) = if w - x.abs() < h - y.abs() {
        (u * x.signum(), w - x.abs())
    } else {
        (t * y.signum(), h - y.abs())
    };
    Some(Contact::one(n, r + face, b.p + n * face))
}

fn rectangles(a: &Body, b: &Body) -> Option<Contact> {
    // Separating axes select the reference face. Clip the opposing edge to its span.
    let delta = b.p - a.p;
    let mut best = f64::INFINITY;
    let mut axis = 0;
    for (i, n) in a.axes.into_iter().chain(b.axes).enumerate() {
        let depth = a.extent(n) + b.extent(n) - delta.dot(n).abs();
        if depth <= 0. {
            return None;
        }
        if depth < best {
            best = depth;
            axis = i
        }
    }
    let (face, other) = if axis < 2 { (a, b) } else { (b, a) };
    let u = face.axes[axis % 2];
    let n = u * (other.p - face.p).dot(u).signum();
    let t = n.perp();
    let idx = usize::from(other.axes[1].dot(n).abs() > other.axes[0].dot(n).abs());
    let incident = other.axes[idx];
    let mid = other.p - incident * (incident.dot(n).signum() * other.halves()[idx]);
    let offset = other.axes[1 - idx] * other.halves()[1 - idx];
    let mut points = [mid; 2];
    let mut count = 0;
    let along = (mid - face.p).dot(t);
    let extent = face.halves()[1 - axis % 2];
    for sign in [-1., 1.] {
        let end = (along + sign * offset.dot(t)).clamp(-extent, extent);
        let q = mid + offset * ((end - along) / offset.dot(t));
        if (q - face.p).dot(n) <= face.halves()[axis % 2] + 1e-6 {
            points[count] = q;
            count += 1;
        }
    }
    Some(Contact {
        n: if axis < 2 { n } else { -n },
        depth: best,
        points,
        count: count.max(1),
    })
}

fn overlap(a: &Body, b: &Body) -> Option<Contact> {
    let d = b.p - a.p;
    if d.dot(d) > (a.reach + b.reach).powi(2) {
        return None;
    }
    match (a.round(), b.round()) {
        (false, false) => rectangles(a, b),
        (false, true) => rectangle_circle(a, b),
        (true, false) => rectangle_circle(b, a).map(Contact::reversed),
        (true, true) => {
            let dist = d.len();
            let depth = (a.w + b.w) * 0.5 - dist;
            if depth <= 0. {
                return None;
            }
            let n = if dist < 1e-7 {
                v(1., 0.)
            } else {
                d * (1. / dist)
            };
            Some(Contact::one(n, depth, a.p + n * (a.w * 0.5)))
        }
    }
}

/// Return the maximum incoming normal speed, independently of mass or solver pass.
pub(crate) fn resolve(a: &mut Body, b: &mut Body) -> f64 {
    let Some(c) = overlap(a, b) else { return 0. };
    let fix = c.n * ((c.depth - 0.06).max(0.) * 0.55 / (a.mass_inv + b.mass_inv));
    a.p = a.p - fix * a.mass_inv;
    b.p = b.p + fix * b.mass_inv;
    let mut hit = 0.0_f64;
    for p in &c.points[..c.count] {
        let (ra, rb) = (*p - a.p, *p - b.p);
        let speed = (a.speed_at(ra) - b.speed_at(rb)).dot(c.n);
        if speed <= 0. {
            continue;
        }
        hit = hit.max(speed);
        let bounce = if speed < 65. {
            0.
        } else if a.round() || b.round() {
            0.32
        } else {
            0.08
        };
        let j = speed * (1. + bounce) / (a.weight(ra, c.n) + b.weight(rb, c.n));
        a.impulse(ra, -c.n * j);
        b.impulse(rb, c.n * j);
        let t = c.n.perp();
        let slide = (a.speed_at(ra) - b.speed_at(rb)).dot(t);
        let friction = (slide / (a.weight(ra, t) + b.weight(rb, t))).clamp(-0.62 * j, 0.62 * j);
        a.impulse(ra, -t * friction);
        b.impulse(rb, t * friction);
    }
    hit
}
