//! Orthographic CPU renderer shared by native and WASM hosts. Coordinates in metres,
//! +Y up. The host only presents the resulting RGBA pixels.
use crate::model::{Model, Vec3};

#[derive(Default)]
pub struct Frame {
    width: usize,
    height: usize,
    pixels: Vec<u8>,
    depth: Vec<f32>,
    // Only editor frames carry an ID plane. Zero denotes scenery or the player.
    selection: Vec<u8>,
    object: u8,
}

#[derive(Clone, Copy)]
pub struct Camera {
    pub focus: Vec3,
    pub height: f32,
    pub pitch: f32,
    pub yaw: f32,
}

#[derive(Clone, Copy)]
pub struct Placement {
    pub position: Vec3,
    pub yaw: f32,
    pub scale: f32,
    pub lit: bool,
}

#[derive(Clone, Copy)]
struct Vertex {
    x: f32,
    y: f32,
    z: f32,
    color: Vec3,
}

fn rotate([x, y, z]: Vec3, (s, c): (f32, f32)) -> Vec3 {
    [c * x + s * z, y, c * z - s * x]
}

impl Frame {
    /// Copy depth as well as colour so dynamic objects stay behind static walls.
    pub(crate) fn copy_from(&mut self, source: &Frame) {
        self.width = source.width;
        self.height = source.height;
        self.pixels.clone_from(&source.pixels);
        self.depth.clone_from(&source.depth);
    }

    pub(crate) fn size(&self) -> (usize, usize) {
        (self.width, self.height)
    }

    pub fn pixels(&self) -> &[u8] {
        &self.pixels
    }

    pub fn selection(&self) -> &[u8] {
        &self.selection
    }

    pub fn begin_editor(&mut self, width: usize, height: usize) -> Result<(), String> {
        self.begin(width, height)?;
        self.selection.resize(width * height, 0);
        Ok(())
    }

    pub(crate) fn set_object(&mut self, object: u8) {
        self.object = object;
    }

    pub fn begin(&mut self, width: usize, height: usize) -> Result<(), String> {
        if !(32..=1920).contains(&width) || !(32..=1080).contains(&height) {
            return Err("画面尺寸超出范围。".into());
        }
        self.width = width;
        self.height = height;
        self.object = 0;
        self.selection.clear();
        self.depth.resize(width * height, 0.);
        self.depth.fill(f32::NEG_INFINITY);
        self.pixels.resize(width * height * 4, 0);
        for (y, line) in self.pixels.chunks_exact_mut(width * 4).enumerate() {
            let t = 1. - y as f32 / height as f32;
            let rgba = [
                (10. + 10. * t) as u8,
                (21. + 28. * t) as u8,
                (37. + 33. * t) as u8,
                255,
            ];
            line.as_chunks_mut::<4>().0.fill(rgba);
        }
        Ok(())
    }

    pub fn preview(&mut self, model: &Model, yaw: f32) {
        let [x, y, z] = model.size;
        let span = (x * x + z * z).sqrt().max(y);
        self.draw(
            model,
            Camera {
                focus: [0.; 3],
                height: span * 1.24,
                pitch: 0.08,
                yaw,
            },
            Placement {
                position: model.center.map(|n| -n),
                yaw: 0.,
                scale: 1.,
                lit: false,
            },
        );
    }

    pub fn draw(&mut self, model: &Model, cam: Camera, at: Placement) {
        let (s, c) = cam.pitch.sin_cos();
        let rotation = at.yaw.sin_cos();
        let orbit = cam.yaw.sin_cos();
        let px = self.height as f32 / cam.height;
        let (mid_x, mid_y) = (self.width as f32 * 0.5, self.height as f32 * 0.5);
        for surface in &model.surfaces {
            let vertex = |i: usize| {
                let local = rotate(surface.positions[i], rotation);
                let world =
                    std::array::from_fn(|j| local[j] * at.scale + at.position[j] - cam.focus[j]);
                let [x, y, z] = rotate(world, orbit);
                let [nx, ny, nz] = rotate(rotate(surface.normals[i], rotation), orbit);
                let (up, front) = (ny * c - nz * s, nz * c + ny * s);
                let diffuse = (-0.42 * nx + 0.74 * up + 0.52 * front).max(0.);
                let half = (-0.24 * nx + 0.43 * up + 0.87 * front).clamp(0., 1.);
                let glint = half.powi(16) * (1. - surface.rough) * (0.25 + surface.metal);
                let rim = (1. - front.abs()).max(0.).powi(3) * 0.18;
                let color = std::array::from_fn(|j| {
                    let base = surface.color[j] * (0.33 + 0.84 * diffuse);
                    let glow = if at.lit { [0.04, 0.65, 0.39][j] } else { 0. };
                    (base + glint + glow + rim * [0.38, 0.72, 1.][j]).sqrt() * 255.
                });
                Vertex {
                    x: mid_x + x * px,
                    y: mid_y + (s * z - c * y) * px,
                    z: z * c + y * s,
                    color,
                }
            };
            for i in (0..surface.positions.len()).step_by(3) {
                self.triangle(vertex(i), vertex(i + 1), vertex(i + 2));
            }
        }
    }

    fn triangle(&mut self, a: Vertex, b: Vertex, c: Vertex) {
        let (bx, by, cx, cy) = (b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y);
        let det = bx * cy - by * cx;
        if det >= -0.0001 {
            return;
        }
        let left = a.x.min(b.x).min(c.x) as usize;
        let right = (a.x.max(b.x).max(c.x).ceil() as usize).min(self.width);
        let top = a.y.min(b.y).min(c.y) as usize;
        let bottom = (a.y.max(b.y).max(c.y).ceil() as usize).min(self.height);
        for y in top..bottom {
            let dy = y as f32 + 0.5 - a.y;
            for x in left..right {
                let dx = x as f32 + 0.5 - a.x;
                let u = (dx * cy - dy * cx) / det;
                let v = (dy * bx - dx * by) / det;
                let w = 1. - u - v;
                if u.min(v).min(w) < -0.00001 {
                    continue;
                }
                let index = y * self.width + x;
                let z = a.z * w + b.z * u + c.z * v;
                if z <= self.depth[index] {
                    continue;
                }
                self.depth[index] = z;
                if let Some(owner) = self.selection.get_mut(index) {
                    *owner = self.object;
                }
                for j in 0..3 {
                    self.pixels[4 * index + j] =
                        (a.color[j] * w + b.color[j] * u + c.color[j] * v) as u8;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn editor_picks_only_the_front_surface_and_resets_on_normal_draw() {
        let mut frame = Frame::default();
        frame.begin_editor(64, 64).unwrap();
        for (id, z) in [(2, 1.), (1, 0.), (0, 2.)] {
            frame.set_object(id);
            let v = |x, y| Vertex {
                x,
                y,
                z,
                color: [1.; 3],
            };
            frame.triangle(v(0., 0.), v(0., 50.), v(50., 0.));
            assert_eq!(frame.selection()[0], if id == 0 { 0 } else { 2 });
            assert_eq!(frame.selection()[4095], 0);
        }
        frame.begin(64, 64).unwrap();
        assert!(frame.selection().is_empty());
    }

    #[test]
    fn rejects_unbounded_frames_and_depth_tests_in_both_orders() {
        let mut frame = Frame::default();
        assert!(frame.begin(usize::MAX, 32).is_err());
        for order in [[0., 1.], [1., 0.]] {
            frame.begin(64, 64).unwrap();
            for z in order {
                let v = |x, y| Vertex {
                    x,
                    y,
                    z,
                    color: [z * 255., 0., 0.],
                };
                frame.triangle(v(0., 0.), v(0., 50.), v(50., 0.));
            }
            assert_eq!(&frame.pixels()[..4], &[255, 0, 0, 255]);
        }
    }
}
