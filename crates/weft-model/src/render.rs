//! Orthographic software preview. The visible ID buffer doubles as the picker,
//! so covered surfaces are never selected through the object in front of them.
use crate::{Model, Vec3, Vertex};

#[derive(Default)]
pub struct Frame {
    width: usize,
    height: usize,
    rgba: Vec<[u8; 4]>,
    depth: Vec<f32>,
    ids: Vec<u8>,
    camera: Camera,
}

#[derive(Default)]
struct Camera {
    right: Vec3,
    down: Vec3,
    forward: Vec3,
    offset: [f32; 2],
    scale: f32,
}

fn dot(a: Vec3, b: Vec3) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

impl Camera {
    fn fit(model: &Model, width: usize, height: usize, yaw: f32, pitch: f32, zoom: f32) -> Self {
        let (sy, cy) = yaw.sin_cos();
        let (sp, cp) = pitch.sin_cos();
        let right = [cy, 0., -sy];
        let down = [sy * sp, -cp, cy * sp];
        let forward = [sy * cp, sp, cy * cp];
        // Fit the bounding box rather than the silhouette. Moving an object
        // within the site then leaves the drag origin and scale stable.
        let size = model.dimensions();
        let center = std::array::from_fn(|i| (model.min[i] + model.max[i]) * 0.5);
        let fit_x = width as f32 / dot(size, right.map(f32::abs)).max(0.001);
        let fit_y = height as f32 / dot(size, down.map(f32::abs)).max(0.001);
        let scale = fit_x.min(fit_y) * zoom * 0.88;
        let offset = [
            width as f32 * 0.5 - dot(center, right) * scale,
            height as f32 * 0.5 - dot(center, down) * scale,
        ];
        Self {
            right,
            down,
            forward,
            offset,
            scale,
        }
    }

    fn project(&self, point: Vec3) -> Vec3 {
        [
            dot(point, self.right) * self.scale + self.offset[0],
            dot(point, self.down) * self.scale + self.offset[1],
            dot(point, self.forward),
        ]
    }
}

fn shade(v: Vertex, eye: Vec3) -> Vec3 {
    // Warm key, cool sky fill, and a soft edge light for the silhouette.
    let key = dot(v.normal, [-0.51, 0.75, 0.42]).max(0.);
    let sky = 0.48 + v.normal[1] * 0.15;
    let rim = (1. - dot(v.normal, eye).abs()).powi(3) * 0.064;
    let light = [sky + key * 0.82, sky + key * 0.74, sky + 0.09 + key * 0.55];
    std::array::from_fn(|i| {
        let linear = v.color[i] * light[i] + rim;
        let srgb = if linear <= 0.0031308 {
            linear * 12.92
        } else {
            1.055 * linear.powf(1. / 2.4) - 0.055
        };
        srgb * 255. + 0.5
    })
}

// Projected positions contain screen x/y and depth towards the eye. The
// same coverage convention is used for silhouettes, shadows and picking.
fn rasterize(
    [a, b, c]: [Vec3; 3],
    width: usize,
    height: usize,
    budget: &mut usize,
    mut plot: impl FnMut(usize, Vec3),
) -> Result<(), &'static str> {
    let bx = b[0] - a[0];
    let by = b[1] - a[1];
    let cx = c[0] - a[0];
    let cy = c[1] - a[1];
    let area = bx * cy - by * cx;
    if area >= -0.0001 {
        return Ok(());
    }
    let left = a[0].min(b[0]).min(c[0]) as usize;
    let top = a[1].min(b[1]).min(c[1]) as usize;
    let right = (a[0].max(b[0]).max(c[0]).ceil() as usize).min(width);
    let bottom = (a[1].max(b[1]).max(c[1]).ceil() as usize).min(height);
    if left >= right || top >= bottom {
        return Ok(());
    }
    *budget = budget
        .checked_sub((right - left) * (bottom - top))
        .ok_or("模型投影过于复杂")?;
    let inv = 1. / area;
    for y in top..bottom {
        let dy = y as f32 + 0.5 - a[1];
        for x in left..right {
            let dx = x as f32 + 0.5 - a[0];
            let u = (dx * cy - dy * cx) * inv;
            let v = (dy * bx - dx * by) * inv;
            let w = 1. - u - v;
            if u >= -0.000001 && v >= -0.000001 && w >= -0.000001 {
                plot(y * width + x, [w, u, v]);
            }
        }
    }
    Ok(())
}

impl Frame {
    pub fn pick(&self, x: usize, y: usize) -> usize {
        if x >= self.width || y >= self.height {
            return 0;
        }
        self.ids[y * self.width + x] as usize
    }

    pub fn ground_delta(&self, dx: f32, dy: f32) -> [f32; 2] {
        let camera = &self.camera;
        let sin_pitch = camera.forward[1];
        if camera.scale == 0. || sin_pitch.abs() < 0.001 {
            return [0.; 2];
        }
        let depth = dy / sin_pitch;
        let [cos, _, neg_sin] = camera.right;
        [
            (dx * cos - depth * neg_sin) / camera.scale,
            (dx * neg_sin + depth * cos) / camera.scale,
        ]
    }

    pub fn render(
        &mut self,
        model: &Model,
        size: [usize; 2],
        view: [f32; 3],
        selected: usize,
    ) -> Result<&[u8], &'static str> {
        let [width, height] = size;
        let [yaw, pitch, zoom] = view;
        if !(1..=2048).contains(&width)
            || !(1..=2048).contains(&height)
            || !yaw.is_finite()
            || !pitch.is_finite()
            || !(0.01..=20.).contains(&zoom)
        {
            return Err("预览尺寸、角度或缩放无效");
        }
        self.width = width;
        self.height = height;
        self.camera = Camera::fit(model, width, height, yaw, pitch, zoom);
        if let Err(error) = self.draw(model, selected) {
            // A rejected projection must never expose a partial ID buffer.
            *self = Self::default();
            return Err(error);
        }
        Ok(self.rgba.as_flattened())
    }

    fn draw(&mut self, model: &Model, selected: usize) -> Result<(), &'static str> {
        let (width, height) = (self.width, self.height);
        let count = width * height;
        self.rgba.clear();
        self.rgba.resize(count, [0; 4]);
        self.ids.clear();
        self.ids.resize(count, 0);
        self.depth.clear();
        self.depth.resize(count, f32::NEG_INFINITY);
        // Bound work even for a file made entirely of overlapping polygons.
        let mut budget = (count * 60).max(16_000_000);
        let scene = model.names[0] == "ground";
        if !scene {
            self.contact_shadow(model);
        }
        for (index, vertices) in model.objects.iter().enumerate() {
            for &[a, b, c] in vertices.as_chunks::<3>().0 {
                let points = [a, b, c].map(|v| self.camera.project(v.position));
                let colors = [a, b, c].map(|v| shade(v, self.camera.forward));
                let depths = points.map(|p| p[2]);
                rasterize(points, width, height, &mut budget, |pixel, weights| {
                    let z = dot(depths, weights);
                    if z <= self.depth[pixel] {
                        return;
                    }
                    self.depth[pixel] = z;
                    self.ids[pixel] = (index + 1) as u8;
                    let channel = |i: usize| dot(colors.map(|c| c[i]), weights) as u8;
                    self.rgba[pixel] = [channel(0), channel(1), channel(2), 255];
                })?;
            }
        }
        if scene && self.camera.forward[1] > 0. {
            self.cast_shadows(model, &mut budget)?;
        }
        if (1..=model.objects.len()).contains(&selected) {
            self.outline(selected as u8);
        }
        Ok(())
    }

    fn contact_shadow(&mut self, model: &Model) {
        if self.camera.forward[1] < 0. {
            return;
        }
        let [x, y, _] = self.camera.project([0., model.min[1], 0.]);
        let radius = model.dimensions()[0] * self.camera.scale * 0.56;
        let height = radius * self.camera.forward[1].max(0.14);
        for row in (y - height) as usize..((y + height) as usize).min(self.height) {
            for col in (x - radius) as usize..((x + radius) as usize).min(self.width) {
                let d = ((col as f32 - x) / radius).powi(2) + ((row as f32 - y) / height).powi(2);
                self.rgba[row * self.width + col] =
                    [13, 17, 42, (126. * (1. - d).max(0.).powi(2)) as u8];
            }
        }
    }

    fn cast_shadows(&mut self, model: &Model, budget: &mut usize) -> Result<(), &'static str> {
        for vertices in &model.objects[1..] {
            for &triangle in vertices.as_chunks::<3>().0 {
                let projected = triangle.map(|v| {
                    let [x, y, z] = v.position;
                    self.camera.project([x + y * 0.68, 0., z - y * 0.56])
                });
                rasterize(projected, self.width, self.height, budget, |pixel, _| {
                    // Mark shaded ground pixels in the now-unused depth buffer.
                    if self.ids[pixel] == 1 && self.depth[pixel].is_finite() {
                        self.depth[pixel] = f32::NEG_INFINITY;
                        let [r, g, b, _] = self.rgba[pixel];
                        self.rgba[pixel] = [
                            (r as f32 * 0.66) as u8,
                            (g as f32 * 0.71) as u8,
                            (b as f32 * 0.82) as u8,
                            255,
                        ];
                    }
                })?;
            }
        }
        Ok(())
    }

    fn outline(&mut self, selected: u8) {
        let thickness = (self.width.min(self.height) / 300).clamp(1, 4);
        for (offset, &id) in self.ids.iter().enumerate() {
            if id != selected {
                continue;
            }
            let x = offset % self.width;
            let y = offset / self.width;
            if x < thickness
                || y < thickness
                || x + thickness >= self.width
                || y + thickness >= self.height
            {
                continue;
            }
            for step in [thickness, thickness * self.width] {
                if self.ids[offset - step] != id || self.ids[offset + step] != id {
                    self.rgba[offset] = [147, 239, 255, 255];
                    break;
                }
            }
        }
    }
}
