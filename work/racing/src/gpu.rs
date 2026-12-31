//! The host only binds buffers and issues the specified WebGL2 commands.
//! All world transforms, cameras, viewports and scene selection live here.
use crate::race::Snapshot;
use weft_model::Model;

#[link(wasm_import_module = "gpu")]
unsafe extern "C" {
    fn init(vertex: *const u8, len: usize, fragment: *const u8, size: usize);
    fn mesh(id: usize, data: *const f32, size: usize);
    fn view(x: i32, y: i32, w: i32, h: i32, camera: *const f32, light: *const f32);
    fn draw(id: usize, coordinates: *const f32, angles: *const f32);
}

const VERTEX: &str = include_str!("scene.vert");
const FRAGMENT: &str = include_str!("scene.frag");
type Point = [f32; 3];

pub fn setup() {
    unsafe {
        init(
            VERTEX.as_ptr(),
            VERTEX.len(),
            FRAGMENT.as_ptr(),
            FRAGMENT.len(),
        )
    }
}

pub fn load(slot: usize, bytes: &[u8]) -> Result<(), String> {
    let model = Model::from_glb(bytes)?;
    let names = model.node_names();
    if slot == 0 {
        if names != ["prop", "car1", "car2"] {
            return Err("车库模型不匹配".to_owned());
        }
    } else if slot > 3 || names != ["ground"] {
        return Err("赛道模型不匹配".to_owned());
    }
    // Avoid keeping CPU copies of the scenery after transfer to the GPU.
    for i in 0..names.len() {
        let vertices: Vec<f32> = model.triangles(i).unwrap().flatten().collect();
        let id = if slot == 0 { i } else { slot + 2 };
        unsafe { mesh(id, vertices.as_ptr(), vertices.len()) }
    }
    Ok(())
}

struct Camera {
    eye: Point,
    yaw: f32,
    pitch: f32,
    lens: f32,
    stage: f32,
    fx: f32,
    clock: f32,
}

impl Camera {
    fn bind(self, rect: [i32; 4]) {
        let [x, y, w, h] = rect;
        let [a, b, c] = self.eye;
        let camera = [
            a,
            b,
            c,
            self.yaw,
            self.pitch,
            self.lens,
            w as f32 / h as f32,
            self.stage,
        ];
        let fx = [self.fx, self.clock];
        unsafe { view(x, y, w, h, camera.as_ptr(), fx.as_ptr()) }
    }
}

fn place(id: usize, pos: Point, yaw: f32, pitch: f32, kind: f32, fx: f32) {
    let angles = [yaw, pitch, kind, fx];
    unsafe { draw(id, pos.as_ptr(), angles.as_ptr()) }
}

pub fn garage(rect: [i32; 4], id: usize, spin: f32) {
    let [_, _, w, h] = rect;
    if w <= 0 || h <= 0 || id > 2 {
        return;
    }
    let yaw = 2.22 + spin;
    let (s, c) = yaw.sin_cos();
    let distance = 9.2;
    let pitch = -0.253_f32;
    let d = distance * pitch.cos();
    let lens = 6.48_f32.min((w as f32 / h as f32) * 3.80);
    Camera {
        eye: [d * s, 0.64 - distance * pitch.sin(), d * c],
        yaw,
        pitch,
        lens,
        stage: -1.,
        fx: 0.,
        clock: 0.,
    }
    .bind(rect);
    place(id, [0.; 3], 0., 0., 1., 0.);
}

pub fn render(state: &Snapshot, stage: usize, pvp: bool, w: i32, h: i32) {
    if w <= 0 || h <= 0 {
        return;
    }
    let vertical = pvp && w > h;
    let width = if vertical { w / 2 } else { w };
    let height = if pvp && !vertical { h / 2 } else { h };
    for index in 0..if pvp { 2 } else { 1 } {
        let car = &state.cars[index];
        let speed = (car.speed / 230.).min(1.);
        let boost = (car.boost * 4.).min(1.);
        let yaw = car.road_yaw;
        let (sin, cos) = yaw.sin_cos();
        let [x, y, z] = car.pos;
        let aspect = width as f32 / height as f32;
        let dist = 6.5 + speed * 0.65 + boost * 0.45 + (1. - aspect).max(0.) * 3.4;
        let kick = car.hit.min(0.3) * (state.time * 71.).sin() * 0.35;
        let lens = (1.88 - speed * 0.21 - boost * 0.14) * (aspect / 0.95).clamp(0.69, 1.);
        let eye = [
            x + sin * dist + kick,
            y + 3.12 + kick - car.road_pitch * dist,
            z + cos * dist,
        ];
        Camera {
            eye,
            yaw,
            pitch: car.road_pitch - 0.166,
            lens,
            stage: stage as f32,
            fx: boost,
            clock: state.time,
        }
        .bind([
            if vertical { width * index as i32 } else { 0 },
            if vertical {
                0
            } else {
                h - height * (index as i32 + 1)
            },
            width,
            height,
        ]);
        // Full screen sky via gl_VertexID, then track and cars.
        place(6, [0.; 3], 0., 0., -1., 0.);
        place(3 + stage, [0.; 3], 0., 0., 0., 0.);
        for other in &state.cars {
            let [ox, _, oz] = other.pos;
            if (ox - x).hypot(oz - z) > 190. {
                continue;
            }
            place(other.model, other.pos, other.yaw, other.pitch, 2., 0.);
            place(
                other.model,
                other.pos,
                other.yaw,
                other.pitch,
                1.,
                other.drift,
            );
        }
    }
}
