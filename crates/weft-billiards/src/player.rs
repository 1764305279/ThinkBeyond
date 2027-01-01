//! One local match per offline WASM instance. Browser imports only submit
//! immutable geometry and Rust-authored draw commands to WebGL.
use crate::game::{Game, R};
use serde_json::json;
use std::cell::RefCell;
use weft_model::Model;

const NODES: [&str; 6] = ["ground", "room", "table", "felt", "cue", "ball"];
const VERT: &str = include_str!("club.vert");
const FRAG: &str = include_str!("club.frag");
const IDENTITY: [f32; 4] = [0., 0., 0., 1.];

#[link(wasm_import_module = "gpu")]
unsafe extern "C" {
    fn pipeline(v: *const u8, len_v: usize, f: *const u8, len_f: usize);
    fn upload(slot: usize, data: *const f32, count: usize);
    fn begin(camera: *const f32, guide: *const f32, balls: *const f32);
    fn draw(slot: usize, id: i32, pos: *const f32, rotation: *const f32);
}

// Unit quaternions, scalar last. The rolling axis is Y cross displacement.
fn roll(q: &mut [f32; 4], dx: f32, dz: f32) {
    let d = dx.hypot(dz);
    if !(0.0000001..0.08).contains(&d) {
        return;
    }
    let (s, c) = (d / (2. * R)).sin_cos();
    let (a, b) = (s * dz / d, -s * dx / d);
    let [x, y, z, w] = *q;
    *q = [
        c * x + a * w + b * z,
        c * y + b * w - a * z,
        c * z + a * y - b * x,
        c * w - a * x - b * y,
    ];
    let norm = q.iter().map(|n| n * n).sum::<f32>().sqrt();
    for n in q {
        *n /= norm;
    }
}

struct Player {
    game: Game,
    top: bool,
    // Last rendered camera. Screen taps use the same projection as the cloth.
    camera: [f32; 16],
    elevation: f32,
    rotation: [[f32; 4]; 16],
    tick: f32,
    windup: f32,
    keys: u32,
    input: Vec<u8>,
    state: Vec<u8>,
    sounds: [f32; 4],
    dirty: bool,
}

thread_local! {
    static PLAYER: RefCell<Player> = RefCell::new(Player::new(true));
}

impl Player {
    fn new(cpu: bool) -> Self {
        Self {
            game: Game::new(cpu),
            top: false,
            camera: [0.; 16],
            elevation: 0.282,
            rotation: [IDENTITY; 16],
            tick: 0.,
            windup: 0.,
            keys: 0,
            input: vec![],
            state: vec![],
            sounds: [0.; 4],
            dirty: true,
        }
    }
    fn can_play(&self) -> bool {
        self.game.ready() && self.windup == 0.
    }
    fn frame(&mut self, dt: f32) {
        let s = self.keys;
        if self.can_play() && s != 0 {
            let k = |n: u32| if s & n == 0 { 0. } else { 1. };
            let g = &mut self.game;
            let speed = if s & 16 != 0 { 0.052 } else { 0.46 };
            g.set_aim(
                g.angle + speed * dt * (k(2) - k(1)),
                (g.power + dt * 0.55 * (k(4) - k(8))).clamp(0.01, 1.),
                g.sx,
                g.sy,
            );
            self.dirty = true;
        }
        if self.windup > 0. {
            self.windup = (self.windup - dt).max(0.);
            self.dirty = true;
            if self.windup == 0. {
                self.sounds[0] = self.game.power;
                self.game.shoot();
            }
            return;
        }
        let g = &mut self.game;
        self.tick += dt * 120.;
        while self.tick >= 1. {
            self.tick -= 1.;
            if !g.moving && (g.ready() || g.winner.is_some()) {
                continue;
            }
            self.dirty = true;
            let prev = std::array::from_fn::<_, 16, _>(|i| (g.balls[i].x, g.balls[i].z));
            let shots = g.shots;
            g.step();
            if g.shots != shots {
                self.sounds[0] = g.power;
            }
            for (i, b) in g.balls.iter().enumerate() {
                if !b.sunk {
                    roll(&mut self.rotation[i], b.x - prev[i].0, b.z - prev[i].1);
                }
            }
            for (level, signal) in self.sounds[1..].iter_mut().zip([g.hit, g.rail, g.pot]) {
                *level = level.max(signal);
            }
        }
    }

    fn command(&mut self, id: u32, x: f32, y: f32) {
        if !x.is_finite() || !y.is_finite() {
            return;
        }
        self.dirty = true;
        match id {
            0 => *self = Self::new(x != 0.),
            1 => self.top = !self.top,
            2 => self.keys = x as u32,
            _ if !self.can_play() => (),
            _ => {
                let g = &mut self.game;
                let a = g.angle;
                match id {
                    3 => g.set_aim(a, x.clamp(0.01, 1.), g.sx, g.sy),
                    4 => g.set_aim(a, g.power, x, y),
                    5 => {
                        self.elevation = (self.elevation + y * 0.65).clamp(0.13, 0.73);
                        g.set_aim(a + x, g.power, g.sx, g.sy);
                    }
                    // Normalized screen coordinates, positive y up.
                    6 if self.top && self.camera[15] > 0. => {
                        let c = &self.camera;
                        let u = x * c[1] / c[7];
                        let v = (y - c[3]) * c[1] / c[11];
                        let dx = u * c[4] + v * c[8] - g.balls[0].x;
                        let dz = u * c[6] + v * c[10] - g.balls[0].z;
                        if dx.hypot(dz) > R {
                            g.set_aim(dx.atan2(-dz), g.power, g.sx, g.sy);
                        }
                    }
                    7 => {
                        self.windup = 0.26;
                        self.keys = 0;
                    }
                    8 => self.elevation = 0.282,
                    _ => (),
                }
            }
        }
    }

    fn render(&mut self, aspect: f32, available: f32, center: f32) {
        let g = &self.game;
        let b = &g.balls[0];
        let (sn, cs) = g.angle.sin_cos();
        let overview = self.top || g.moving || g.winner.is_some() || (g.cpu && g.turn == 1);
        let wide = aspect > 1.;
        // Four vec4s: eye, camera right/up/forward, zoom and optical centre.
        let camera = if overview {
            let (w, h) = if wide { (1.49, 0.855) } else { (0.855, 1.49) };
            let half = (h / available).max(w / aspect);
            let (u, v) = if wide { (0., -1.) } else { (1., 0.) };
            [
                0.,
                3.,
                0.,
                center,
                u,
                0.,
                v,
                3. / (half * aspect),
                v,
                0.,
                -u,
                3. / half,
                0.,
                -1.,
                0.,
                1.,
            ]
        } else {
            let pullback = if wide { 0.605 } else { 0.745 };
            let height = self.elevation;
            let tan = if wide { 0.358 } else { 0.438 };
            let pitch = ((height - R) / pullback).atan() - (tan * 0.34_f32).atan();
            let (s, c) = pitch.sin_cos();
            [
                b.x - sn * pullback,
                height,
                b.z + cs * pullback,
                if wide { 0. } else { 0.11 },
                cs,
                0.,
                sn,
                1. / (tan * aspect),
                sn * s,
                c,
                -cs * s,
                1. / tan,
                sn * c,
                -s,
                -cs * c,
                0.,
            ]
        };
        self.camera = camera;
        let mut guide = [0.; 16];
        let mut target = None;
        if !g.moving && g.winner.is_none() {
            let prediction = g.predict();
            target = prediction.target;
            guide[..4].copy_from_slice(&[b.x, b.z, prediction.end[0], prediction.end[1]]);
            guide[4..6].copy_from_slice(&prediction.end);
            guide[6..8].copy_from_slice(&prediction.cue);
            if let Some(i) = target {
                guide[8..10].copy_from_slice(&[g.balls[i].x, g.balls[i].z]);
                guide[10..12].copy_from_slice(&prediction.object);
                guide[13] = if g.legal(i) { 1. } else { -1. };
            }
            guide[12] = 1.;
            guide[14] = sn;
            guide[15] = -cs;
        }
        let points: [[_; 2]; 16] = std::array::from_fn(|i| {
            let ball = &g.balls[i];
            if ball.sunk {
                [9., 9.]
            } else {
                [ball.x, ball.z]
            }
        });
        // SAFETY: the platform bridge copies these fixed-size uniforms
        // synchronously and does not retain pointers into WASM memory.
        unsafe {
            begin(camera.as_ptr(), guide.as_ptr(), points.as_ptr().cast());
            for slot in 0..4 {
                draw(slot, -1, [0_f32; 3].as_ptr(), IDENTITY.as_ptr());
            }
            for (i, ball) in g.balls.iter().enumerate() {
                if !ball.sunk {
                    draw(
                        5,
                        i as i32,
                        [ball.x, R, ball.z].as_ptr(),
                        self.rotation[i].as_ptr(),
                    );
                }
            }
            if guide[12] > 0. {
                let progress = 1. - self.windup / 0.26;
                let gap = if self.windup > 0. {
                    if progress < 0.68 {
                        0.049 + g.power * 0.18 * progress / 0.68
                    } else {
                        (0.049 + g.power * 0.18) * (1. - progress) / 0.32
                    }
                } else {
                    0.049
                };
                let back = R + gap;
                let offset = [
                    b.x - sn * back + cs * g.sx * R * 0.77,
                    R + g.sy * R * 0.77 + gap * 0.096,
                    b.z + cs * back + sn * g.sx * R * 0.77,
                ];
                let (sy, cy) = (-g.angle * 0.5).sin_cos();
                let (sx, cx) = (-0.048_f32).sin_cos();
                draw(
                    4,
                    -1,
                    offset.as_ptr(),
                    [cy * sx, sy * cx, -sy * sx, cy * cx].as_ptr(),
                );
            }
        }
        let phase = if g.winner.is_some() {
            "over"
        } else if g.moving || self.windup > 0. {
            "moving"
        } else if !g.ready() {
            "cpu"
        } else {
            "ready"
        };
        self.state = serde_json::to_vec(&json!({
            "mode": if g.cpu {"cpu"} else {"pvp"}, "view": if self.top {"top"} else {"first"},
            "phase":phase,"turn":g.turn,"group":g.group,"winner":g.winner,"shots":g.shots,
            "power":g.power,"angle":g.angle,"sx":g.sx,"sy":g.sy,"score":[g.score(0),g.score(1)],
            "message":g.message,"sounds":self.sounds,"points":points,"target":target,
            "legal":guide[13]>=0.,"overview":overview
        }))
        .unwrap();
        self.sounds = [0.; 4];
        self.dirty = false;
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn prepare(len: usize) -> *mut u8 {
    PLAYER.with_borrow_mut(|p| {
        if len == 0 || len > weft_model::MAX_BYTES {
            return std::ptr::null_mut();
        }
        p.input.resize(len, 0);
        p.input.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn load() -> bool {
    PLAYER.with_borrow_mut(|p| {
        let Ok(model) = Model::from_glb(&std::mem::take(&mut p.input)) else {
            return false;
        };
        if NODES.len() != model.node_names().len()
            || !NODES
                .iter()
                .all(|name| model.node_names().iter().any(|s| s == name))
        {
            return false;
        }
        // SAFETY: each imported function consumes the slices during this call.
        unsafe {
            pipeline(VERT.as_ptr(), VERT.len(), FRAG.as_ptr(), FRAG.len());
            for (slot, name) in NODES.iter().enumerate() {
                let data = model.vertex_buffer(name).unwrap();
                upload(slot, data.as_ptr(), data.len());
            }
        }
        p.dirty = true;
        true
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn command(id: u32, x: f32, y: f32) {
    PLAYER.with_borrow_mut(|p| p.command(id, x, y))
}

#[unsafe(no_mangle)]
pub extern "C" fn frame(
    dt: f32,
    aspect: f32,
    available: f32,
    center: f32,
    force: bool,
) -> *const u8 {
    PLAYER.with_borrow_mut(|p| {
        p.frame(dt.clamp(0., 0.1));
        if !force && !p.dirty {
            return std::ptr::null();
        }
        p.render(aspect, available.clamp(0.25, 1.), center);
        p.state.as_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn state_len() -> usize {
    PLAYER.with_borrow(|p| p.state.len())
}
