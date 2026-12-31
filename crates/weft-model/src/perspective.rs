//! CPU perspective renderer for the flat, unindexed game meshes. Clip in view
//! space before the divide. Interpolate reciprocal depth across each scanline.
use crate::{Model, Vec3};
const NEAR: f32 = 0.09;

pub struct Instance<'a> {
    pub node: &'a str,
    pub at: Vec3,
    pub yaw: f32,
    pub highlight: bool,
}

impl<'a> Instance<'a> {
    pub fn new(node: &'a str, at: Vec3, yaw: f32) -> Self {
        Self {
            node,
            at,
            yaw,
            highlight: false,
        }
    }
}

#[derive(Default)]
pub struct Perspective {
    rgba: Vec<[u8; 4]>,
    z: Vec<f32>,
    width: usize,
    height: usize,
}

fn dot(a: Vec3, b: Vec3) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn sub(a: Vec3, b: Vec3) -> Vec3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn unit(v: Vec3) -> Vec3 {
    let len = dot(v, v).sqrt().max(0.00001);
    v.map(|x| x / len)
}

struct Lens {
    eye: Vec3,
    right: Vec3,
    up: Vec3,
    forward: Vec3,
    center: [f32; 2],
    focal: f32,
}
impl Lens {
    fn new(eye: Vec3, aim: Vec3, width: usize, height: usize) -> Self {
        let forward = unit(sub(aim, eye));
        let right = unit([-forward[2], 0., forward[0]]);
        let up = [
            -right[2] * forward[1],
            right[2] * forward[0] - right[0] * forward[2],
            right[0] * forward[1],
        ];
        Self {
            eye,
            right,
            up,
            forward,
            center: [width as f32 * 0.5, height as f32 * 0.5],
            focal: height as f32 * 0.93,
        }
    }
    fn view(&self, p: Vec3) -> Vec3 {
        let q = sub(p, self.eye);
        [dot(q, self.right), dot(q, self.up), dot(q, self.forward)]
    }
    fn project(&self, p: Vec3) -> Vec3 {
        let z = p[2].recip();
        [
            self.center[0] + self.focal * p[0] * z,
            self.center[1] - self.focal * p[1] * z,
            z,
        ]
    }
}

fn lit(color: Vec3, n: Vec3, d: f32, highlight: bool) -> [u8; 4] {
    let sun = dot(n, [-0.51, 0.79, 0.34]).max(0.);
    let sky = 0.47 + n[1] * 0.14;
    let fog = ((d - 12.) * 0.027).clamp(0., 0.86);
    let mut rgba = [255; 4];
    for (i, intensity) in [sky + 0.73 * sun, sky + 0.62 * sun, sky + 0.14 + 0.44 * sun]
        .into_iter()
        .enumerate()
    {
        let c = (color[i] * intensity).sqrt() * 255.;
        let boost = if highlight { [45., 47., 36.][i] } else { 0. };
        rgba[i] = ((c + boost) * (1. - fog) + [199., 228., 238.][i] * fog) as u8;
    }
    rgba
}

fn intersection(a: Vec3, b: Vec3) -> Vec3 {
    let t = (NEAR - a[2]) / (b[2] - a[2]);
    [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), NEAR]
}

impl Perspective {
    pub fn render(
        &mut self,
        model: &Model,
        [width, height]: [usize; 2],
        eye: Vec3,
        aim: Vec3,
        instances: &[Instance<'_>],
    ) -> Result<&[u8], String> {
        if !(32..=1280).contains(&width)
            || !(32..=720).contains(&height)
            || instances.len() > 24
            || !eye.iter().chain(aim.iter()).all(|x| x.is_finite())
            || dot(sub(aim, eye), sub(aim, eye)) < 0.00001
        {
            return Err("3D 画面或镜头参数无效".into());
        }
        self.width = width;
        self.height = height;
        self.rgba.resize(width * height, [0; 4]);
        self.z.clear();
        self.z.resize(width * height, 0.);
        for (i, line) in self.rgba.chunks_exact_mut(width).enumerate() {
            let v = i as f32 / height as f32;
            line.fill([
                (93. + 142. * v) as u8,
                (185. + 64. * v) as u8,
                (230. + 18. * v) as u8,
                255,
            ]);
        }
        let lens = Lens::new(eye, aim, width, height);
        let mut budget = 300_000;
        for instance in instances {
            let i = model
                .names
                .iter()
                .position(|n| n == instance.node)
                .ok_or_else(|| format!("缺少 3D 模型节点 {}", instance.node))?;
            let faces = model.objects[i].as_chunks::<3>().0;
            if faces.len() > budget {
                return Err("3D 网格过于复杂".into());
            }
            budget -= faces.len();
            let (sin, cos) = instance.yaw.sin_cos();
            let rotate = |[x, y, z]: Vec3| [cos * x + sin * z, y, cos * z - sin * x];
            let at = instance.at;
            let shadow = !matches!(instance.node, "ground" | "pad" | "saved") && at[1] >= 0.;
            for &[a, b, c] in faces {
                let points = [a, b, c].map(|v| {
                    let [x, y, z] = rotate(v.position);
                    [x + at[0], y + at[1], z + at[2]]
                });
                let normal = rotate(a.normal);
                if dot(normal, sub(eye, points[0])) >= 0. {
                    let view = points.map(|v| lens.view(v));
                    if view.iter().any(|p| p[2] >= NEAR) {
                        let color = lit(
                            a.color,
                            normal,
                            (view[0][2] + view[1][2] + view[2][2]) / 3.,
                            instance.highlight,
                        );
                        self.clipped(&lens, view, color);
                    }
                }
                if shadow && dot(normal, [-0.51, 0.79, 0.34]) > 0. {
                    let projected = points.map(|[x, y, z]| [x + y * 0.62, 0.012, z - y * 0.43]);
                    // Shadow receivers are limited to the playable platform.
                    if projected
                        .iter()
                        .all(|v| v[0].abs() <= 7. && v[2].abs() <= 7.)
                    {
                        self.clipped(&lens, projected.map(|v| lens.view(v)), [0; 4])
                    }
                }
            }
        }
        Ok(self.rgba.as_flattened())
    }

    fn clipped(&mut self, lens: &Lens, vertices: [Vec3; 3], color: [u8; 4]) {
        if vertices.iter().all(|v| v[2] >= NEAR) {
            self.triangle(vertices.map(|p| lens.project(p)), color);
            return;
        }
        let mut polygon = [[0.; 3]; 4];
        let mut n = 0;
        let mut prev = vertices[2];
        for p in vertices {
            if (p[2] >= NEAR) != (prev[2] >= NEAR) {
                polygon[n] = lens.project(intersection(prev, p));
                n += 1;
            }
            if p[2] >= NEAR {
                polygon[n] = lens.project(p);
                n += 1
            }
            prev = p;
        }
        for i in 2..n {
            self.triangle([polygon[0], polygon[i - 1], polygon[i]], color)
        }
    }

    fn triangle(&mut self, mut v: [Vec3; 3], color: [u8; 4]) {
        if v.iter().all(|p| p[0] < 0.) || v.iter().all(|p| p[0] >= self.width as f32) {
            return;
        }
        if v[0][1] > v[1][1] {
            v.swap(0, 1)
        }
        if v[1][1] > v[2][1] {
            v.swap(1, 2)
        }
        if v[0][1] > v[1][1] {
            v.swap(0, 1)
        }
        let [a, b, c] = v;
        let row = |p: Vec3| ((p[1] - 0.5).ceil() as usize).min(self.height);
        let start = row(a);
        let end = row(c);
        if start >= end {
            return;
        }
        let mid = row(b);
        let ab = sub(b, a);
        let ac = sub(c, a);
        let bc = sub(c, b);
        let area = ab[0] * ac[1] - ac[0] * ab[1];
        if area.abs() < 0.00001 {
            return;
        }
        let dz = (ab[2] * ac[1] - ac[2] * ab[1]) / area;
        for y in start..end {
            let t = y as f32 + 0.5;
            let f = (t - a[1]) / ac[1];
            let x = a[0] + ac[0] * f;
            let to = if y < mid {
                a[0] + ab[0] * (t - a[1]) / ab[1]
            } else {
                b[0] + bc[0] * (t - b[1]) / bc[1]
            };
            let left = (x.min(to) - 0.5).ceil() as usize;
            let right = ((x.max(to) - 0.5).ceil() as usize).min(self.width);
            if left >= right {
                continue;
            }
            let mut depth = a[2] + ac[2] * f + dz * (left as f32 + 0.5 - x);
            let range = y * self.width + left..y * self.width + right;
            let pixels = &mut self.rgba[range.clone()];
            let depths = &mut self.z[range];
            if color[3] == 0 {
                for (pixel, z) in pixels.iter_mut().zip(depths) {
                    if depth > *z && *z > 0. {
                        *pixel = [
                            (pixel[0] as f32 * 0.62) as u8,
                            (pixel[1] as f32 * 0.73) as u8,
                            (pixel[2] as f32 * 0.84) as u8,
                            255,
                        ];
                        // A negative depth marks an already shaded receiver.
                        *z = -depth;
                    }
                    depth += dz;
                }
            } else {
                for (pixel, z) in pixels.iter_mut().zip(depths) {
                    if depth > z.abs() {
                        *pixel = color;
                        *z = depth
                    }
                    depth += dz;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn depth_order_and_near_clip() {
        let mut frame = Perspective {
            width: 100,
            height: 100,
            rgba: vec![[0; 4]; 10000],
            z: vec![0.; 10000],
        };
        let lens = Lens::new([0., 0., 1.], [0.; 3], 100, 100);
        let face = [[-0.2, -0.2, 1.], [0.2, -0.2, 1.], [0., 0.2, -0.1]];
        frame.clipped(&lens, face, [255; 4]);
        frame.clipped(
            &lens,
            [[-1., -1., 2.], [1., -1., 2.], [0., 1., 2.]],
            [10; 4],
        );
        assert_eq!(frame.rgba[5050], [255; 4]);
        assert_eq!(frame.rgba[0], [0; 4]);
        assert!(frame.z.iter().all(|x| x.is_finite()));
    }
}
