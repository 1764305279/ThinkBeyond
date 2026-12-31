//! A separate WASM instance owns each camera. The host translates these commands
//! into WebGL calls. Pass order, material selection and transforms stay in Rust.
use super::*;
use std::cell::RefCell;
use weft_model::{MAX_BYTES, Model};

#[link(wasm_import_module = "gpu")]
unsafe extern "C" {
    fn pipeline(id: u32, vert: *const u8, vl: usize, frag: *const u8, fl: usize);
    fn upload(vertices: *const f32, len: usize);
    fn target(id: u32, width: u32, height: u32, colors: u32, depth: u32);
    fn begin(id: u32, read_mask: u32, copy: u32);
    fn draw(program: u32, first: usize, count: usize, instances: usize, uniforms: *const f32);
}
#[derive(Default)]
struct Stage {
    camera: Camera,
    input: Vec<u8>,
    output: Vec<u8>,
    triangles: Vec<[V; 3]>,
    ranges: Vec<(usize, usize, u32)>,
    size: [u32; 2],
}
thread_local! {static STAGE:RefCell<Stage>=RefCell::default();}
fn program(id: u32, v: &str, f: &str) {
    let head = include_str!("common.glsl");
    let vert = format!("{head}\n{v}");
    let frag = format!("{head}\n{f}");
    // SAFETY: the synchronous imports only read their provided slices before returning.
    unsafe { pipeline(id, vert.as_ptr(), vert.len(), frag.as_ptr(), frag.len()) }
}
impl Stage {
    fn load(&mut self) -> Result<(), String> {
        let model = Model::from_glb(&self.input)?;
        self.input = Vec::new();
        let mut packed = Vec::with_capacity(model.triangle_count() * 27);
        let mut verts = Vec::new();
        self.triangles.clear();
        self.ranges.clear();
        for (id, vertices) in model.vertices() {
            let kind = match id {
                "light" => 1,
                "falls" => 2,
                "pond" => 3,
                "petal" => 4,
                _ => 0,
            };
            let first = packed.len() / 9;
            for [p, n, c] in vertices {
                if kind != 4 {
                    verts.push(p);
                }
                packed.extend(p);
                packed.extend(n);
                packed.extend(c);
            }
            self.ranges.push((first, packed.len() / 9 - first, kind));
        }
        self.triangles = verts.as_chunks::<3>().0.to_vec();
        let screen = include_str!("screen.vert");
        program(1, include_str!("world.vert"), include_str!("world.frag"));
        program(2, screen, include_str!("sky.frag"));
        program(3, screen, include_str!("bokeh.frag"));
        program(4, screen, include_str!("finish.frag"));
        unsafe {
            upload(packed.as_ptr(), packed.len());
            target(1, 2048, 2048, 0, 1);
        }
        self.size = [0; 2];
        Ok(())
    }
    fn frame(&mut self, w: u32, h: u32, seconds: f32, night: f32, overlay: f32) {
        if w == 0 || h == 0 || w > 4096 || h > 4096 {
            return;
        }
        let camera = self.camera;
        let v = camera.view(w as f32 / h as f32);
        let mut u = [0.; 36];
        for (j, row) in [v.eye, v.right, v.up, v.forward, v.plane]
            .iter()
            .enumerate()
        {
            u[j * 4..j * 4 + 3].copy_from_slice(row);
        }
        u[3] = v.tan_x;
        u[7] = v.tan_y;
        u[11] = v.offset[0];
        u[15] = v.offset[1];
        u[19] = camera.focus;
        u[20..24].copy_from_slice(&[w as f32, h as f32, seconds, night]);
        u[24..28].copy_from_slice(&[
            camera.blur_factor(&v, w as f32),
            camera.ev,
            overlay,
            (w as f32 / 64.).clamp(8., 32.),
        ]);
        // Shadow, reflected scene, opaque scene, transmissive water, two simultaneous
        // half-resolution bokeh attachments, then one tone map to the display.
        unsafe {
            let dirty = self.size != [w, h];
            if dirty {
                self.size = [w, h];
                target(2, w.div_ceil(2), h.div_ceil(2), 1, 1);
                target(3, w, h, 1, 1);
                target(4, w, h, 1, 1);
                target(5, w.div_ceil(2), h.div_ceil(2), 2, 0);
            }
            for (pass, mask, copy) in [(1, 0, 0), (2, 2, 0), (3, 2, 0), (4, 14, 3)] {
                if pass == 1 && !dirty {
                    continue;
                }
                begin(pass, mask, copy);
                u[28] = pass as f32;
                if pass == 2 || pass == 3 {
                    draw(2, 0, 3, 1, u.as_ptr());
                }
                for &(first, n, kind) in &self.ranges {
                    if (pass == 4) != (kind == 3) || (pass <= 2 && kind == 4) {
                        continue;
                    }
                    u[29] = kind as f32;
                    draw(1, first, n, if kind == 4 { 180 } else { 1 }, u.as_ptr());
                }
            }
            begin(5, 16, 0);
            draw(3, 0, 3, 1, u.as_ptr());
            begin(0, 48, 0);
            draw(4, 0, 3, 1, u.as_ptr());
        }
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn reserve(len: usize) -> *mut u8 {
    if !(1..=MAX_BYTES).contains(&len) {
        return std::ptr::null_mut();
    }
    STAGE.with_borrow_mut(|s| {
        s.input.resize(len, 0);
        s.input.as_mut_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn open() -> usize {
    STAGE.with_borrow_mut(|s| match s.load() {
        Ok(()) => s.triangles.len(),
        Err(e) => {
            s.output = e.into_bytes();
            0
        }
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn frame(w: u32, h: u32, t: f32, night: f32, overlay: f32) {
    STAGE.with_borrow_mut(|s| s.frame(w, h, t, night, overlay))
}
#[unsafe(no_mangle)]
pub extern "C" fn command(op: u32, aspect: f32, x: f32, y: f32) -> bool {
    if !aspect.is_finite() || aspect <= 0. || !x.is_finite() || !y.is_finite() {
        return false;
    }
    STAGE.with_borrow_mut(|s| {
        let mut c = s.camera;
        match op {
            0 => c = Camera::default(),
            1 => c.orbit(x, y),
            2 => c.pan(aspect, x, y),
            3 => c.dolly(x),
            4 | 5 => {
                let Some(p) = c.view(aspect).hit(x, y, s.triangles.iter().copied()) else {
                    return false;
                };
                if !c.focus_at(aspect, p, op == 5) {
                    return false;
                }
            }
            6 => {
                if s.input.len() > 4096 {
                    return false;
                }
                let Ok(value) = serde_json::from_slice(&s.input) else {
                    return false;
                };
                c = value;
            }
            7 => (),
            _ => return false,
        }
        if !c.valid() {
            return false;
        }
        s.camera = c;
        s.output = serde_json::to_vec(&c).unwrap_or_default();
        true
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn output() -> *const u8 {
    STAGE.with_borrow(|s| s.output.as_ptr())
}
#[unsafe(no_mangle)]
pub extern "C" fn length() -> usize {
    STAGE.with_borrow(|s| s.output.len())
}
