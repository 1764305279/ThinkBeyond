//! Camera-space distances in metres. Sensor and focal length in mm.
//! The same ray basis drives picking, oblique focus, and the GPU projection.
use serde::{Deserialize, Serialize};
#[cfg(target_arch = "wasm32")]
mod stage;

pub type V = [f32; 3];
fn add(a: V, b: V) -> V {
    std::array::from_fn(|i| a[i] + b[i])
}
fn sub(a: V, b: V) -> V {
    std::array::from_fn(|i| a[i] - b[i])
}
fn mul(a: V, k: f32) -> V {
    a.map(|v| v * k)
}
fn dot(a: V, b: V) -> f32 {
    a.into_iter().zip(b).map(|(x, y)| x * y).sum()
}
fn cross([x, y, z]: V, [u, v, w]: V) -> V {
    [y * w - z * v, z * u - x * w, x * v - y * u]
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Camera {
    pub target: V,
    pub radius: f32,
    pub yaw: f32,
    pub pitch: f32,
    pub roll: f32,
    pub lens: f32,
    pub aperture: f32,
    pub focus: f32,
    pub tilt: f32,
    pub swing: f32,
    pub shift_x: f32,
    pub shift_y: f32,
    pub ev: f32,
    pub scale: f32,
}
impl Default for Camera {
    fn default() -> Self {
        Self {
            target: [0., -1.45, 0.],
            radius: 52.,
            yaw: 30.,
            pitch: 23.,
            roll: 0.,
            lens: 40.,
            aperture: 2.8,
            focus: 50.,
            tilt: 0.,
            swing: 0.,
            shift_x: 0.,
            shift_y: 0.,
            ev: 0.,
            scale: 16.,
        }
    }
}

pub struct View {
    pub eye: V,
    pub right: V,
    pub up: V,
    pub forward: V,
    pub tan_x: f32,
    pub tan_y: f32,
    pub offset: [f32; 2],
    pub plane: V,
}
impl View {
    /// NDC, positive Y points up. The ray parameter is linear camera depth.
    pub fn ray(&self, x: f32, y: f32) -> V {
        add(
            self.forward,
            add(
                mul(self.right, (x - self.offset[0]) * self.tan_x),
                mul(self.up, (y - self.offset[1]) * self.tan_y),
            ),
        )
    }
    pub fn coordinates(&self, point: V) -> V {
        let p = sub(point, self.eye);
        [self.right, self.up, self.forward].map(|v| dot(p, v))
    }
    pub fn project(&self, point: V) -> [f32; 2] {
        let [x, y, z] = self.coordinates(point);
        [
            x / (z * self.tan_x) + self.offset[0],
            y / (z * self.tan_y) + self.offset[1],
        ]
    }
    pub fn hit(&self, x: f32, y: f32, triangles: impl Iterator<Item = [V; 3]>) -> Option<V> {
        let ray = self.ray(x, y);
        let mut closest = 240.;
        for [a, b, c] in triangles {
            let (e, f) = (sub(b, a), sub(c, a));
            let p = cross(ray, f);
            let d = dot(e, p);
            if d.abs() < 1e-8 {
                continue;
            }
            let delta = sub(self.eye, a);
            let u = dot(delta, p) / d;
            if !(0.0..=1.0).contains(&u) {
                continue;
            }
            let q = cross(delta, e);
            let v = dot(ray, q) / d;
            let t = dot(f, q) / d;
            if v >= 0. && u + v <= 1. && t >= 0.05 && t < closest {
                closest = t;
            }
        }
        (closest < 240.).then(|| add(self.eye, mul(ray, closest)))
    }
}
impl Camera {
    pub fn valid(&self) -> bool {
        let check = |v: f32, a, b| (a..=b).contains(&v);
        self.target.iter().all(|v| v.abs() <= 80.)
            && check(self.radius, 1., 150.)
            && check(self.yaw, -180., 180.)
            && check(self.pitch, -85., 89.)
            && check(self.roll, -90., 90.)
            && check(self.lens, 14., 200.)
            && check(self.aperture, 0.7, 22.)
            && check(self.focus, 0.25, 220.)
            && check(self.tilt, -75., 75.)
            && check(self.swing, -75., 75.)
            && check(self.shift_x, -12., 12.)
            && check(self.shift_y, -12., 12.)
            && check(self.ev, -4., 4.)
            && check(self.scale, 1., 64.)
    }
    pub fn view(&self, aspect: f32) -> View {
        let (a, b) = self.yaw.to_radians().sin_cos();
        let (p, q) = self.pitch.to_radians().sin_cos();
        let (s, c) = self.roll.to_radians().sin_cos();
        let forward = [-a * q, -p, -b * q];
        let horizontal = [b, 0., -a];
        let vertical = cross(horizontal, forward);
        let right = add(mul(horizontal, c), mul(vertical, s));
        let up = add(mul(vertical, c), mul(horizontal, -s));
        let eye = sub(self.target, mul(forward, self.radius));
        // 36 mm horizontal gate, overscan on narrow screens to keep the island framed.
        let width = 36. * (aspect / 1.32).max(1.);
        let height = width / aspect;
        let tan_x = width / (2. * self.lens);
        let tan_y = height / (2. * self.lens);
        let offset = [2. * self.shift_x / width, 2. * self.shift_y / height];
        View {
            eye,
            right,
            up,
            forward,
            tan_x,
            tan_y,
            offset,
            plane: [
                self.swing.to_radians().tan(),
                self.tilt.to_radians().tan(),
                1.,
            ],
        }
    }
    pub fn orbit(&mut self, dx: f32, dy: f32) {
        self.yaw = (self.yaw - dx * 180. + 180.).rem_euclid(360.) - 180.;
        self.pitch = (self.pitch + dy * 130.).clamp(-85., 89.);
    }
    pub fn pan(&mut self, aspect: f32, dx: f32, dy: f32) {
        let v = self.view(aspect);
        self.target = add(
            self.target,
            mul(
                sub(mul(v.up, v.tan_y * dy), mul(v.right, v.tan_x * dx)),
                2. * self.radius,
            ),
        )
        .map(|x| x.clamp(-80., 80.));
    }
    pub fn dolly(&mut self, factor: f32) {
        let r = (self.radius * factor).clamp(1., 150.);
        self.focus = (self.focus + r - self.radius).clamp(0.25, 220.);
        self.radius = r;
    }
    pub fn focus_at(&mut self, aspect: f32, point: V, zoom: bool) -> bool {
        let view = self.view(aspect);
        let mut next = *self;
        if zoom {
            next.radius = (view.coordinates(point)[2] * 0.48).clamp(1., 150.);
            // Centre the hit even with a shifted sensor.
            next.target = sub(point, mul(sub(view.ray(0., 0.), view.forward), next.radius));
        }
        let v = next.view(aspect);
        next.focus = dot(v.plane, v.coordinates(point));
        if !next.valid() {
            return false;
        }
        *self = next;
        true
    }
    /// Signed radius in pixels. Scale=1 is full size, 16 simulates a 1:16 maquette.
    pub fn blur_factor(&self, view: &View, width: f32) -> f32 {
        let f = self.lens / 1000.;
        let px_per_m = width / (2. * f * view.tan_x);
        0.5 * px_per_m * f * f * self.scale / (self.aperture * (self.focus - f).max(0.05))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn round_trip_rays_and_oblique_focus() {
        for aspect in [0.45, 1., 1.9] {
            for zoom in [false, true] {
                let mut c = Camera {
                    roll: 23.,
                    shift_x: 4.,
                    shift_y: -2.,
                    tilt: 25.,
                    swing: 17.,
                    ..Camera::default()
                };
                let v = c.view(aspect);
                let p = add(v.eye, mul(v.ray(-0.25, 0.18), 42.));
                let [x, y] = v.project(p);
                assert!((x + 0.25).abs() + (y - 0.18).abs() < 1e-5);
                assert!(c.focus_at(aspect, p, zoom));
                let v = c.view(aspect);
                assert!((dot(v.coordinates(p), v.plane) - c.focus).abs() < 1e-4);
                if zoom {
                    assert!(v.project(p).iter().all(|v| v.abs() < 1e-4));
                }
            }
        }
    }
    #[test]
    fn picking_respects_occlusion_and_misses() {
        let c = Camera {
            target: [0.; 3],
            pitch: 0.,
            yaw: 0.,
            radius: 10.,
            ..Camera::default()
        };
        let v = c.view(1.);
        let tris = [0., 4., 11.].map(|z| [[-1., -1., z], [1., -1., z], [0., 1., z]]);
        assert_eq!(v.hit(0., 0., tris.into_iter()), Some([0., 0., 4.]));
        assert!(v.hit(1., 1., tris.into_iter()).is_none());
    }
    #[test]
    fn aperture_and_lens_change_defocus() {
        let mut c = Camera::default();
        let k = |c: Camera| c.blur_factor(&c.view(1.5), 1600.);
        let initial = k(c);
        c.aperture *= 2.;
        assert!((2. * k(c) - initial).abs() < 1e-5);
        c.lens *= 2.;
        assert!(k(c) > initial * 1.99);
        c.tilt = f32::NAN;
        assert!(!c.valid());
    }
    #[test]
    fn gesture_limits_and_storage() {
        let mut c = Camera::default();
        c.orbit(5., -20.);
        c.pan(0.5, 10., -10.);
        c.dolly(0.001);
        assert!(c.valid());
        assert_eq!(
            serde_json::from_str::<Camera>(&serde_json::to_string(&c).unwrap()).unwrap(),
            c
        );
        c.focus = -1.;
        assert!(!c.valid());
    }
}
