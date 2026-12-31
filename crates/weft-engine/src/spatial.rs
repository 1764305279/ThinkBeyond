//! Single-player spatial input, third-person rig and non-penetrating movement.
//! Host time is accumulated here. Short impulses persist until a 60 Hz tick.
use crate::{
    Outcome,
    scene::{SceneGame, SceneSnapshot},
};
use serde::{Deserialize, Serialize};
use weft_spec::{GroundPoint as P, Scene3dSpec, TapAction};

const HALF: f32 = 7.;
const STEP: f64 = 1. / 60.;
const RADIUS: f32 = 0.37;
const WALL: [f32; 3] = [1.85, 2.10, 0.28];
const GATE: [f32; 3] = [1.15, 2.85, 0.36];

fn dist(a: P, b: P) -> f32 {
    ((a.x - b.x).powi(2) + (a.z - b.z).powi(2)).sqrt()
}
fn inside(a: P, b: P, size: [f32; 3], r: f32) -> bool {
    (a.x - b.x).abs() < size[0] + r && (a.z - b.z).abs() < size[2] + r
}
fn valid(p: P) -> bool {
    p.x.abs() <= 6.25 && p.z.abs() <= 6.25
}

fn compile(cfg: &Scene3dSpec) -> Result<usize, String> {
    if cfg.version != 1 {
        return Err("3D 工程版本不支持。".into());
    }
    if !(10..=120).contains(&cfg.time)
        || !(3.5..=8.).contains(&cfg.camera)
        || !(1.5..=2.5).contains(&cfg.reach)
    {
        return Err(
            "请检查限时（10–120 秒）、镜头距离（3.5–8 米）和交互范围（1.5–2.5 米）。".into(),
        );
    }
    if !(2..=12).contains(&cfg.objects.len())
        || !(1..cfg.objects.len() as i32).contains(&cfg.target)
    {
        return Err("请设置可完成的目标数量和唯一终点。".into());
    }
    // One freely movable wall with guaranteed bypasses on both ends.
    if cfg.walls.len() > 1
        || cfg
            .walls
            .iter()
            .any(|w| !(w.x.abs() <= 3.5 && w.z.abs() <= 4.5))
    {
        return Err("围墙需留出绕行空间，横向 ±3.5 米，纵向 ±4.5 米。".into());
    }
    let mut points = vec![cfg.spawn, cfg.checkpoint];
    let mut exit = None;
    for (i, e) in cfg.objects.iter().enumerate() {
        if !(1..=32).contains(&e.id.len())
            || !e
                .id
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
            || cfg.objects[..i].iter().any(|p| p.id == e.id)
        {
            return Err("3D 对象编号无效或重复。".into());
        }
        if e.action == TapAction::Win {
            if exit.replace(i).is_some() {
                return Err("只能有一个通关对象。".into());
            }
        } else if !e.visible {
            return Err(format!("{} 开局必须可见。", e.id));
        }
        points.push(e.at);
    }
    let index = exit.ok_or("场景需要一个通关对象。")?;
    let gate = cfg.objects[index].at;
    if cfg.walls.iter().any(|&w| inside(gate, w, WALL, 1.4)) {
        return Err("终点与围墙太近，请留出通路。".into());
    }
    for (i, &p) in points.iter().enumerate() {
        if !valid(p) {
            return Err("请把对象放在平台内，坐标范围 ±6.25 米。".into());
        }
        if cfg.walls.iter().any(|&w| inside(p, w, WALL, 0.64))
            || (i != index + 2 && inside(p, gate, GATE, 0.65))
            || points[..i].iter().any(|&o| dist(o, p) < 1.25)
        {
            return Err("位置重叠，请避开围墙、出生点和其他对象。".into());
        }
    }
    Ok(index)
}
pub fn validate(cfg: &Scene3dSpec) -> Result<(), String> {
    compile(cfg).map(drop)
}

#[derive(Default, Debug, Clone, Copy, Deserialize, Serialize)]
#[serde(default, deny_unknown_fields)]
pub struct Controls {
    pub right: f32,
    pub forward: f32,
    pub turn: f32,
    pub look: [f32; 2],
    pub jump: bool,
    pub use_item: bool,
    pub sprint: bool,
}

#[derive(Debug, Serialize)]
pub struct State<'a> {
    #[serde(flatten)]
    pub rules: SceneSnapshot<'a>,
    pub tick: u32,
    pub position: P,
    pub height: f32,
    pub yaw: f32,
    pub facing: f32,
    pub eye: [f32; 3],
    pub aim: [f32; 3],
    pub focus: Option<&'a str>,
    pub checkpoint: bool,
    pub resets: u32,
    pub stride: f32,
}

pub struct World {
    pub spec: Scene3dSpec,
    rules: SceneGame,
    exit: usize,
    position: P,
    height: f32,
    velocity: f32,
    yaw: f32,
    pitch: f32,
    facing: f32,
    stride: f32,
    checkpoint: bool,
    resets: u32,
    tick: u32,
    elapsed: f64,
    pending: Controls,
}

// Segment versus an expanded AABB. The same query resolves line of sight
// and the swept camera, including axis-aligned rays.
fn fraction(a: [f32; 3], b: [f32; 3], center: P, size: [f32; 3], padding: f32) -> f32 {
    let mut near = 0_f32;
    let mut far = 1_f32;
    for (i, mid) in [center.x, size[1] * 0.5, center.z].into_iter().enumerate() {
        let extent = if i == 1 { size[1] * 0.5 } else { size[i] } + padding;
        let d = b[i] - a[i];
        let p = mid - a[i];
        if d.abs() < 0.00001 {
            if p.abs() > extent {
                return 1.;
            }
        } else {
            let (l, h) = ((p - extent) / d, (p + extent) / d);
            near = near.max(l.min(h));
            far = far.min(l.max(h));
            if near > far {
                return 1.;
            }
        }
    }
    near
}

impl World {
    pub fn new(spec: Scene3dSpec) -> Result<Self, String> {
        let exit = compile(&spec)?;
        let rules = SceneGame::spatial(&spec, exit);
        Ok(Self {
            position: spec.spawn,
            spec,
            rules,
            exit,
            height: 0.,
            velocity: 0.,
            yaw: 0.,
            pitch: 0.49,
            facing: std::f32::consts::PI,
            stride: 0.,
            checkpoint: false,
            resets: 0,
            tick: 0,
            elapsed: 0.,
            pending: Controls::default(),
        })
    }
    fn solids(&self) -> impl Iterator<Item = (P, [f32; 3])> + '_ {
        let gate = &self.rules.snapshot().entities[self.exit];
        self.spec.walls.iter().map(|&p| (p, WALL)).chain(
            (gate.visible && !gate.active).then_some((self.spec.objects[self.exit].at, GATE)),
        )
    }
    fn clip(&self, a: [f32; 3], b: [f32; 3], radius: f32) -> f32 {
        self.solids()
            .map(|(p, s)| fraction(a, b, p, s, radius))
            .fold(1., f32::min)
    }
    fn focus(&self) -> Option<usize> {
        let state = self.rules.snapshot();
        if state.outcome != Outcome::Running || self.height < -0.01 {
            return None;
        }
        let p = self.position;
        let (s, c) = self.facing.sin_cos();
        let mut nearest = None;
        let mut best = f32::MAX;
        for (i, e) in self.spec.objects.iter().enumerate() {
            if !state.entities[i].enabled || !state.entities[i].visible {
                continue;
            }
            let q = e.at;
            let d = dist(q, p);
            if d > self.spec.reach || d >= best {
                continue;
            }
            if d > 0.72 && (q.x - p.x) * s + (q.z - p.z) * c < 0.28 * d {
                continue;
            }
            if self.clip([p.x, 1. + self.height, p.z], [q.x, 1., q.z], 0.) < 1. {
                continue;
            }
            nearest = Some(i);
            best = d;
        }
        nearest
    }
    pub fn snapshot(&self) -> State<'_> {
        let p = self.position;
        let aim = [p.x, 0.91 + self.height.max(0.), p.z];
        let (s, c) = self.yaw.sin_cos();
        let (v, h) = self.pitch.sin_cos();
        let offset = [-s * h, v, c * h].map(|x| x * self.spec.camera);
        let end = std::array::from_fn(|i| aim[i] + offset[i]);
        let limit = self.clip(aim, end, 0.18);
        let eye = std::array::from_fn(|i| aim[i] + offset[i] * limit);
        State {
            rules: self.rules.snapshot(),
            tick: self.tick,
            position: p,
            height: self.height,
            yaw: self.yaw,
            facing: self.facing,
            eye,
            aim,
            focus: self.focus().map(|i| self.spec.objects[i].id.as_str()),
            checkpoint: self.checkpoint,
            resets: self.resets,
            stride: self.stride,
        }
    }
    pub fn advance(&mut self, dt: f64, input: Controls) -> Result<(), String> {
        if !(0.0..=0.5).contains(&dt)
            || ![input.forward, input.right, input.turn]
                .into_iter()
                .all(|x| (-1.0..=1.).contains(&x))
            || !input.look.iter().all(|x| x.abs() <= 16.)
        {
            return Err("移动或镜头输入超出范围。".into());
        }
        if dt == 0. || self.rules.snapshot().outcome != Outcome::Running {
            return Ok(());
        }
        self.elapsed += dt;
        self.pending.jump |= input.jump;
        self.pending.use_item |= input.use_item;
        for (a, b) in self.pending.look.iter_mut().zip(input.look) {
            *a = (*a + b).clamp(-16., 16.)
        }
        while self.elapsed + 1e-9 >= STEP && self.rules.snapshot().outcome == Outcome::Running {
            self.elapsed -= STEP;
            let pending = std::mem::take(&mut self.pending);
            self.step(Controls {
                jump: pending.jump,
                use_item: pending.use_item,
                look: pending.look,
                ..input
            });
        }
        Ok(())
    }
    fn step(&mut self, input: Controls) {
        self.tick += 1;
        let rotate = input.turn * 0.045 + input.look[0];
        self.yaw = (self.yaw + rotate).rem_euclid(std::f32::consts::TAU);
        self.pitch = (self.pitch + input.look[1]).clamp(0.19, 1.14);
        let (s, c) = self.yaw.sin_cos();
        let speed = if input.sprint { 6.6 } else { 4.2 } / 60.;
        let magnitude = input.forward.hypot(input.right);
        let scale = speed / magnitude.max(1.);
        let dx = (c * input.right + s * input.forward) * scale;
        let dz = (s * input.right - c * input.forward) * scale;
        if magnitude > 0.01 {
            self.facing = dx.atan2(dz);
        } else if rotate.abs() > 0.00001 {
            self.facing = s.atan2(-c)
        }
        let prev = self.position;
        for next in 0..2 {
            let mut p = self.position;
            if next == 0 {
                p.x += dx
            } else {
                p.z += dz
            }
            let blocked = self.solids().any(|(at, size)| inside(p, at, size, RADIUS));
            if !blocked {
                self.position = p
            }
        }
        let d = dist(prev, self.position);
        self.stride = if d > 0.001 { self.stride + d * 3.8 } else { 0. };
        if input.jump && self.height == 0. {
            self.velocity = 5.35
        }
        self.velocity -= 14. / 60.;
        self.height += self.velocity / 60.;
        if self.position.x.abs() <= HALF
            && self.position.z.abs() <= HALF
            && self.height <= 0.
            && self.height >= -0.16
        {
            self.height = 0.;
            self.velocity = 0.;
            if dist(self.position, self.spec.checkpoint) < 0.84 {
                self.checkpoint = true
            }
        }
        if self.height < -2.8 {
            self.position = if self.checkpoint {
                self.spec.checkpoint
            } else {
                self.spec.spawn
            };
            self.velocity = 0.;
            self.height = 0.;
            self.resets += 1;
            self.yaw = 0.;
            self.facing = std::f32::consts::PI;
        } else if input.use_item
            && let Some(i) = self.focus()
        {
            self.rules.interact(&self.spec.objects[i].id);
        }
        self.rules.step(STEP);
    }
}

#[cfg(test)]
#[path = "spatial_tests.rs"]
mod tests;
