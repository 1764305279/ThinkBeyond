//! Casual eight-ball. Distances are metres, angles are radians from -Z toward +X.
//! Input and the computer use the same shot, collision and scoring paths.

pub const R: f32 = 0.028575;
pub const X: f32 = 0.635;
pub const Z: f32 = 1.27;
pub const POCKETS: [[f32; 2]; 6] = [[-X, -Z], [X, -Z], [-X, 0.0], [X, 0.0], [-X, Z], [X, Z]];
const HOLE: f32 = 0.062;
const DIAMETER: f32 = R * 2.0;
const HEAD: Point = [0.0, Z * 0.5];
const STEPS: usize = 4;
const DT: f32 = 1.0 / (120 * STEPS) as f32;
const FRICTION: f32 = 0.47;
const DRAG: f32 = 0.20;
const MAX_SPEED: f32 = 6.2;
const SIDE_GAIN: f32 = 0.27;
const FOLLOW_GAIN: f32 = 0.39;
const SIDE_DECAY: f32 = 0.7;
const FOLLOW_DECAY: f32 = 1.25;
type Point = [f32; 2];

fn sub(a: Point, b: Point) -> Point {
    [a[0] - b[0], a[1] - b[1]]
}
fn add(a: Point, b: Point, factor: f32) -> Point {
    [a[0] + b[0] * factor, a[1] + b[1] * factor]
}
fn dot(a: Point, b: Point) -> f32 {
    a[0] * b[0] + a[1] * b[1]
}
fn length(a: Point) -> f32 {
    dot(a, a).sqrt()
}
fn unit(a: Point) -> Point {
    let d = length(a).max(1e-7);
    [a[0] / d, a[1] / d]
}
fn angle(p: Point) -> f32 {
    p[0].atan2(-p[1])
}
fn group(id: usize) -> u8 {
    match id {
        1..=7 => 1,
        9..=15 => 2,
        _ => 0,
    }
}
fn in_pocket(p: Point) -> bool {
    let z = p[1].abs();
    let delta = [X - p[0].abs(), z.min(Z - z)];
    dot(delta, delta) <= HOLE * HOLE
}

// Velocity changes for equal masses. Residual top/back spin acts along the
// impact normal, and side spin introduces a small tangential throw.
fn impact([nx, nz]: Point, closing: f32, side: f32, follow: f32) -> (Point, Point) {
    let impulse = closing * 0.982;
    let extra = follow.clamp(-closing * 0.48, closing * 0.48);
    let throw = (side * 0.14).clamp(-closing * 0.05, closing * 0.05);
    let push = add([impulse * nx, impulse * nz], [nz, -nx], throw);
    ([nx * extra - push[0], nz * extra - push[1]], push)
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Ball {
    pub x: f32,
    pub z: f32,
    pub vx: f32,
    pub vz: f32,
    pub sunk: bool,
}
impl Ball {
    fn at([x, z]: Point) -> Self {
        Self {
            x,
            z,
            ..Self::default()
        }
    }
    fn pos(self) -> Point {
        [self.x, self.z]
    }
    fn speed(self) -> f32 {
        length([self.vx, self.vz])
    }
}

pub struct Prediction {
    pub end: Point,
    pub target: Option<usize>,
    pub object: Point,
    pub cue: Point,
}

pub struct Game {
    pub balls: [Ball; 16],
    pub cpu: bool,
    pub cpu_wait: u16,
    pub turn: usize,
    pub group: [u8; 2],
    pub winner: Option<usize>,
    pub moving: bool,
    pub angle: f32,
    pub power: f32,
    pub sx: f32,
    pub sy: f32,
    pub shots: u32,
    pub message: &'static str,
    /// Per-tick sound intensities.
    pub hit: f32,
    pub rail: f32,
    pub pot: f32,
    // Record legality at contact, before subsequent pots can change the group.
    first: Option<bool>,
    on_black: bool,
    first_group: u8,
    potted: [bool; 3],
    side: f32,
    follow: f32,
}

impl Game {
    pub fn new(cpu: bool) -> Self {
        let mut balls = [Ball::default(); 16];
        balls[0] = Ball::at(HEAD);
        let ids = [1, 10, 3, 5, 8, 12, 14, 2, 9, 6, 7, 11, 4, 15, 13];
        let spacing = DIAMETER + 0.00015;
        let mut ids = ids.into_iter();
        for row in 0..5 {
            for col in 0..=row {
                let x = (col as f32 - 0.5 * row as f32) * spacing;
                let z = -Z * 0.5 - row as f32 * spacing * 0.866_025_4;
                balls[ids.next().unwrap()] = Ball::at([x, z]);
            }
        }
        Self {
            balls,
            cpu,
            cpu_wait: 0,
            turn: 0,
            group: [0; 2],
            winner: None,
            moving: false,
            angle: 0.0,
            power: 0.85,
            sx: 0.0,
            sy: 0.0,
            shots: 0,
            message: "开球 · 自由选色",
            hit: 0.0,
            rail: 0.0,
            pot: 0.0,
            first: None,
            on_black: false,
            first_group: 0,
            potted: [false; 3],
            side: 0.0,
            follow: 0.0,
        }
    }

    pub fn ready(&self) -> bool {
        !self.moving && self.winner.is_none() && !(self.cpu && self.turn == 1)
    }

    pub fn set_aim(&mut self, angle: f32, power: f32, sx: f32, sy: f32) {
        if !self.ready() || ![angle, power, sx, sy].iter().all(|v| v.is_finite()) {
            return;
        }
        self.angle = angle % std::f32::consts::TAU;
        self.power = power.clamp(0.0, 1.0);
        let norm = length([sx, sy]).max(1.0);
        self.sx = sx / norm;
        self.sy = sy / norm;
    }

    pub fn score(&self, player: usize) -> u8 {
        let g = self.group[player];
        (1..16)
            .filter(|&id| g != 0 && group(id) == g && self.balls[id].sunk)
            .count() as u8
    }

    fn can_play_black(&self) -> bool {
        let g = self.group[self.turn];
        (1..16).all(|id| id == 8 || self.balls[id].sunk || (g != 0 && group(id) != g))
    }

    pub fn legal(&self, id: usize) -> bool {
        if id == 0 || id >= 16 || self.balls[id].sunk {
            return false;
        }
        if id == 8 {
            return self.can_play_black();
        }
        let g = self.group[self.turn];
        g == 0 || group(id) == g
    }

    pub fn shoot(&mut self) -> bool {
        if !self.ready() || self.power <= 0.0 {
            return false;
        }
        self.strike();
        true
    }

    fn strike(&mut self) {
        self.shots += 1;
        self.first = None;
        self.on_black = self.can_play_black();
        self.first_group = 0;
        self.potted.fill(false);
        self.moving = true;
        self.message = "击球中";
        let v = self.speed();
        self.balls[0].vx = self.angle.sin() * v;
        self.balls[0].vz = -self.angle.cos() * v;
        self.side = self.sx * v * SIDE_GAIN;
        self.follow = self.sy * v * FOLLOW_GAIN;
    }

    fn speed(&self) -> f32 {
        0.15 + self.power * (MAX_SPEED - 0.15)
    }

    /// 120 Hz. Subdivide so the fastest ball travels under half a radius per step.
    pub fn step(&mut self) {
        self.hit = 0.0;
        self.rail = 0.0;
        self.pot = 0.0;
        if self.cpu_wait > 0 {
            self.cpu_wait -= 1;
            if self.cpu_wait == 0 {
                self.strike();
            }
        }
        if !self.moving {
            return;
        }
        for _ in 0..STEPS {
            self.advance();
            self.collide();
        }
        if self.balls.iter().all(|b| b.vx == 0.0 && b.vz == 0.0) {
            self.resolve();
        }
    }

    fn advance(&mut self) {
        self.side *= 1.0 - SIDE_DECAY * DT;
        self.follow *= 1.0 - FOLLOW_DECAY * DT;
        for (id, b) in self.balls.iter_mut().enumerate() {
            if b.sunk {
                continue;
            }
            let speed = b.speed();
            b.x += b.vx * DT;
            b.z += b.vz * DT;
            if in_pocket(b.pos()) {
                b.sunk = true;
                b.vx = 0.0;
                b.vz = 0.0;
                self.pot = self.pot.max((0.45 + speed * 0.25).min(1.0));
                let g = group(id);
                self.potted[g as usize] = true;
                if self.first_group == 0 {
                    self.first_group = g;
                }
                continue;
            }
            if speed > 0.0 {
                let factor = if speed < 0.018 {
                    0.0
                } else {
                    1.0 - (FRICTION / speed + DRAG) * DT
                };
                b.vx *= factor;
                b.vz *= factor;
            }
            // The cue's English transfers into tangential motion at a cushion.
            for x_axis in [true, false] {
                let (p, v, tangent, limit) = if x_axis {
                    (&mut b.x, &mut b.vx, &mut b.vz, X - R)
                } else {
                    (&mut b.z, &mut b.vz, &mut b.vx, Z - R)
                };
                if p.abs() > limit {
                    let sign = p.signum();
                    *p = sign * limit;
                    if *v * sign > 0.0 {
                        self.rail = self.rail.max((*v * 0.34).abs().min(1.0));
                        *v *= -0.81;
                        *tangent *= 0.96;
                        if id == 0 {
                            *tangent += sign * self.side * if x_axis { 1.0 } else { -1.0 };
                            self.side *= 0.34;
                            self.follow *= 0.55;
                        }
                    }
                }
            }
        }
    }

    fn collide(&mut self) {
        for i in 0..15 {
            let (left, right) = self.balls.split_at_mut(i + 1);
            let a = &mut left[i];
            if a.sunk {
                continue;
            }
            for (k, b) in right.iter_mut().enumerate() {
                if b.sunk {
                    continue;
                }
                let delta = sub(b.pos(), a.pos());
                let d2 = dot(delta, delta);
                if d2 >= DIAMETER * DIAMETER {
                    continue;
                }
                // Recover the contact normal at impact, not at the end of the
                // substep. Using the latter biases cuts at high stroke speeds.
                let rel = [a.vx - b.vx, a.vz - b.vz];
                let speed2 = dot(rel, rel);
                let approach = dot(delta, rel);
                let rewind = if speed2 > 1e-8 && approach > 0.0 {
                    let disc = approach * approach + speed2 * (DIAMETER * DIAMETER - d2);
                    ((disc.sqrt() - approach) / speed2).clamp(0.0, DT)
                } else {
                    0.0
                };
                let contact = add(delta, rel, rewind);
                let [nx, nz] = unit(contact);
                let overlap = (DIAMETER - length(contact)).max(0.0) * 0.5;
                a.x -= nx * overlap;
                a.z -= nz * overlap;
                b.x += nx * overlap;
                b.z += nz * overlap;
                let closing = dot(rel, [nx, nz]);
                if closing <= 0.0 {
                    continue;
                }
                self.hit = self.hit.max((closing * 0.38).min(1.0));
                let (side, follow) = if i == 0 && self.first.is_none() {
                    let id = k + 1;
                    let g = self.group[self.turn];
                    self.first = Some(if id == 8 {
                        self.on_black
                    } else {
                        g == 0 || group(id) == g
                    });
                    let side = self.side;
                    self.side *= 0.85;
                    (side, self.follow)
                } else {
                    (0.0, 0.0)
                };
                let ([ax, az], push) = impact([nx, nz], closing, side, follow);
                a.vx += ax;
                a.vz += az;
                b.vx += push[0];
                b.vz += push[1];
                a.x += ax * rewind;
                a.z += az * rewind;
                b.x += push[0] * rewind;
                b.z += push[1] * rewind;
            }
        }
    }

    fn respot(&mut self) {
        // These 18 positions are over two diameters apart, so at least one is free.
        for z in [HEAD[1], HEAD[1] - 0.13] {
            for col in [0, 1, -1, 2, -2, 3, -3, 4, -4] {
                let p = [col as f32 * 0.13, z];
                if self.balls[1..]
                    .iter()
                    .all(|b| b.sunk || length(sub(b.pos(), p)) > DIAMETER)
                {
                    self.balls[0] = Ball::at(p);
                    return;
                }
            }
        }
    }

    fn resolve(&mut self) {
        self.moving = false;
        let scratched = self.balls[0].sunk;
        let foul = scratched || self.first != Some(true);
        if self.balls[8].sunk {
            self.winner = Some(if self.on_black && !foul {
                self.turn
            } else {
                1 - self.turn
            });
            self.message = if !self.on_black {
                "提前打进黑八"
            } else if foul {
                "黑八犯规"
            } else {
                "黑八入袋"
            };
            return;
        }
        if scratched {
            self.respot();
        }
        if !foul && self.group[self.turn] == 0 && self.first_group > 0 {
            self.group[self.turn] = self.first_group;
            self.group[1 - self.turn] = 3 - self.first_group;
        }
        if !foul && self.group[self.turn] != 0 && self.potted[self.group[self.turn] as usize] {
            self.message = "进球 · 继续击球";
        } else {
            self.turn = 1 - self.turn;
            self.message = if scratched {
                "白球落袋 · 复位换手"
            } else if self.first.is_none() {
                "未碰球 · 换手"
            } else if self.first == Some(false) {
                "碰错球 · 换手"
            } else {
                "换手"
            };
        }
        self.sx = 0.0;
        self.sy = 0.0;
        self.power = 0.55;
        self.angle = self.nearest_aim();
        if self.cpu && self.turn == 1 {
            self.plan();
            self.cpu_wait = 180;
        }
    }

    /// First contact of the cue centre, before any reflection.
    fn trace(&self, direction: Point) -> (Point, Option<usize>) {
        let origin = self.balls[0].pos();
        let mut distance = rail_distance(origin, direction);
        let mut target = None;
        for (id, b) in self.balls.iter().enumerate().skip(1) {
            if b.sunk {
                continue;
            }
            let d = sub(b.pos(), origin);
            let forward = dot(d, direction);
            let lateral = d[0] * direction[1] - d[1] * direction[0];
            if forward > 0.0 && lateral.abs() < DIAMETER {
                let contact = (forward - (DIAMETER * DIAMETER - lateral * lateral).sqrt()).max(0.0);
                if contact < distance {
                    distance = contact;
                    target = Some(id);
                }
            }
        }
        (add(origin, direction, distance), target)
    }

    pub fn predict(&self) -> Prediction {
        let dir = [self.angle.sin(), -self.angle.cos()];
        let (end, target) = self.trace(dir);
        if let Some(id) = target {
            let center = self.balls[id].pos();
            let normal = unit(sub(center, end));
            let cosine = dot(normal, dir).max(0.0);
            let v = self.speed();
            let t = length(sub(end, self.balls[0].pos())) / v;
            let follow = self.sy * FOLLOW_GAIN * (-FOLLOW_DECAY * t).exp();
            let side = self.sx * SIDE_GAIN * (-SIDE_DECAY * t).exp();
            let (delta, push) = impact(normal, cosine, side, follow);
            let residual = add(dir, delta, 1.0);
            let object_dir = unit(push);
            let cue_dir = unit(residual);
            let cue_len = if length(residual) < 0.04 {
                0.0
            } else {
                (0.10 + 0.21 * length(residual)).min(rail_distance(end, cue_dir))
            };
            Prediction {
                end,
                target,
                object: add(
                    center,
                    object_dir,
                    (0.14 + 0.31 * cosine).min(rail_distance(center, object_dir)),
                ),
                cue: add(end, cue_dir, cue_len),
            }
        } else {
            let mut out = dir;
            if end[0].abs() > X - R - 1e-5 {
                out[0] *= -0.81;
                out[1] += self.sx * SIDE_GAIN * end[0].signum();
            } else {
                out[1] *= -0.81;
                out[0] -= self.sx * SIDE_GAIN * end[1].signum();
            }
            let bounce = unit(out);
            let len = if in_pocket(end) {
                0.0
            } else {
                0.22f32.min(rail_distance(end, bounce))
            };
            Prediction {
                end,
                target,
                object: end,
                cue: add(end, bounce, len),
            }
        }
    }

    fn nearest_aim(&self) -> f32 {
        let origin = self.balls[0].pos();
        let mut best = (f32::INFINITY, self.angle);
        for id in 1..16 {
            if !self.legal(id) {
                continue;
            }
            let delta = sub(self.balls[id].pos(), origin);
            let clear = self.trace(unit(delta)).1 == Some(id);
            let score = length(delta) + if clear { 0.0 } else { 4.0 };
            if score < best.0 {
                best = (score, angle(delta));
            }
        }
        best.1
    }

    fn path_clear(&self, id: usize, pocket: Point) -> bool {
        let center = self.balls[id].pos();
        let path = sub(pocket, center);
        self.balls.iter().enumerate().skip(1).all(|(other, b)| {
            if other == id || b.sunk {
                return true;
            }
            let t = (dot(sub(b.pos(), center), path) / dot(path, path)).clamp(0.0, 1.0);
            length(sub(b.pos(), add(center, path, t))) > DIAMETER
        })
    }

    /// Aim through a ghost ball one diameter behind the target along the pocket line.
    fn plan(&mut self) {
        let origin = self.balls[0].pos();
        let mut best = f32::INFINITY;
        for id in 1..16 {
            if !self.legal(id) {
                continue;
            }
            let center = self.balls[id].pos();
            for pocket in POCKETS {
                let out = sub(pocket, center);
                let normal = unit(out);
                let ghost = add(center, normal, -DIAMETER);
                let path = sub(ghost, origin);
                let dir = unit(path);
                let cosine = dot(dir, normal);
                if cosine < 0.48 || self.trace(dir).1 != Some(id) || !self.path_clear(id, pocket) {
                    continue;
                }
                let cost = length(path) + length(out) * 1.3 + 2.6 * (1.0 - cosine);
                if cost < best {
                    best = cost;
                    self.angle = angle(path);
                    let object_speed = 0.65 + (1.5 * length(out)).sqrt();
                    let cue_speed = ((object_speed / cosine).powi(2) + 2.0 * length(path)).sqrt();
                    self.power = (cue_speed / MAX_SPEED).clamp(0.24, 0.82);
                }
            }
        }
        // Small deterministic aiming errors. Harder cuts and longer paths are less reliable.
        let n = (self.shots.wrapping_mul(13).wrapping_add(2) % 23) as f32 - 11.0;
        self.angle += if best.is_finite() {
            0.00063 * n * best
        } else {
            0.001 * n
        };
    }
}

fn rail_distance([x, z]: Point, [dx, dz]: Point) -> f32 {
    let tx = (X - R - x * dx.signum()) / dx.abs().max(1e-8);
    let tz = (Z - R - z * dz.signum()) / dz.abs().max(1e-8);
    tx.min(tz).max(0.0)
}

#[cfg(test)]
mod tests;
