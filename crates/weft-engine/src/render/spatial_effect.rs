//! Translucent effects are depth-tested against the opaque scene, never written
//! back into it. A frame is a pure function of world placement and effect age.
use super::{Camera, Frame, Projection, Vec3};
use std::f32::consts::TAU;
use weft_spec::SpatialStyle;

// Decoded straight-alpha RGBA, row stride in pixels, columns, used frames.
type Atlas<'a> = (&'a [u8], usize, usize, usize);

struct Light<'a> {
    frame: &'a mut Frame,
    view: Projection,
    color: Vec3,
    opacity: f32,
}

impl Frame {
    pub(crate) fn spatial_effect(
        &mut self,
        cam: Camera,
        position: Vec3,
        style: SpatialStyle,
        progress: f32,
        reduced: bool,
        atlas: Option<Atlas<'_>>,
    ) {
        if !(0.0..1.0).contains(&progress) {
            return;
        }
        let t = if reduced { 0.5 } else { progress };
        let mut light = Light {
            view: Projection::new(cam, self),
            frame: self,
            color: match style {
                SpatialStyle::Nova => [1., 0.63, 0.09],
                SpatialStyle::Helix => [0.07, 1., 0.81],
                SpatialStyle::Fountain => [0.09, 0.58, 1.],
                SpatialStyle::Orbit => [0.77, 0.34, 1.],
            },
            opacity: ((1. - t) * 4.).min(1.),
        };
        // An expanding wave at floor height also locates a vanished pickup.
        let [x, y, z] = position;
        let ease = 1. - (1. - t).powi(3);
        let radius = 0.31 + 0.97 * ease;
        light.trail(64, 0.017, 0.6 - 0.4 * t, |u| {
            let (s, c) = (TAU * u).sin_cos();
            [x + radius * c, 0.045, z + radius * s]
        });
        if let Some(atlas) = atlas {
            light.billboard(position, atlas, t);
        }
        if reduced {
            return;
        }
        match style {
            SpatialStyle::Nova => {
                // Uneven launch elevations and gravity give the burst a hollow centre.
                for i in 0..18 {
                    let (s, c) = (i as f32 * 2.4).sin_cos();
                    let lift = (i % 5) as f32 * 0.35 + 0.1;
                    let path = |u: f32| {
                        let age = (t - (1. - u) * 0.12).max(0.);
                        let r = (1. - (1. - age).powi(3)) * (1.48 - 0.28 * lift);
                        [x + r * c, y + age * (lift - 0.98 * age), z + r * s]
                    };
                    light.trail(3, 0.018, 0.55, path);
                    light.spark(path(1.), if i % 3 == 0 { 0.09 } else { 0.045 });
                }
            }
            SpatialStyle::Helix => {
                for i in 0..3 {
                    let path = |u: f32| {
                        let age = t + 0.36 * (u - 1.);
                        let (s, c) = (TAU * (i as f32 / 3. + age * 1.55)).sin_cos();
                        let r = 0.77 - 0.32 * age;
                        [x + c * r, 0.53 + (y + 1.) * age, z + s * r]
                    };
                    light.trail(30, 0.026, 0.6, path);
                    let [a, h, b] = path(1.);
                    light.trail(1, 0.03, 0.3, |u| [a, h + (u - 0.5) * 0.87, b]);
                    light.spark([a, h, b], 0.11);
                }
            }
            SpatialStyle::Fountain => {
                // Each jet follows a parabola and returns to the waterline.
                for i in 0..14 {
                    let (s, c) = (TAU * i as f32 / 14.).sin_cos();
                    let height = if i % 2 == 0 { y + 0.78 } else { y + 0.21 };
                    let path = |u: f32| {
                        let age = (t - (1. - u) * 0.24).max(0.);
                        let r = 0.23 + (1.55 - height * 0.22) * age;
                        [x + c * r, 0.09 + height * 4. * age * (1. - age), z + s * r]
                    };
                    light.trail(9, 0.021, 0.42, path);
                    light.spark(path(1.), 0.058);
                }
            }
            SpatialStyle::Orbit => {
                // Two inclined paths weave in front of and behind the subject.
                for direction in [-1., 1.] {
                    let path = |u: f32| {
                        let angle = TAU * (1.32 * t + 0.74 * u);
                        let (s, c) = angle.sin_cos();
                        let r = 0.75 + 0.41 * (t * TAU * 0.5).sin();
                        [x + r * c * direction, y + 0.65 * c, z + r * s]
                    };
                    light.trail(48, 0.02, 0.6, path);
                    light.spark(path(1.), 0.105);
                    light.spark(path(0.66), 0.046);
                }
            }
        }
    }
}

impl Light<'_> {
    /// Sample only the chosen square tile. The camera-facing plane stays at
    /// its anchor's depth, so walls or the player can cover part of the image.
    fn billboard(&mut self, position: Vec3, (pixels, width, cols, frames): Atlas<'_>, t: f32) {
        if cols == 0 || width == 0 || !width.is_multiple_of(cols) || frames == 0 {
            return;
        }
        let tile = width / cols;
        if frames.div_ceil(cols) > pixels.len() / 4 / width / tile {
            return;
        }
        let index = ((frames as f32 * t) as usize).min(frames - 1);
        let offset = (index / cols * width + index % cols) * tile;
        let [cx, cy, depth] = self.view.point(position);
        let side = 2.1 * self.view.scale;
        let left = cx - side * 0.5;
        let top = cy - side * 0.5;
        let frame = &mut self.frame;
        let texel = |d: f32| ((d * tile as f32 / side) as usize).min(tile - 1);
        for y in top.round() as usize..frame.height.min((top + side).round() as usize) {
            let row = offset + texel(y as f32 + 0.5 - top) * width;
            for x in left.round() as usize..frame.width.min((left + side).round() as usize) {
                let i = y * frame.width + x;
                if depth <= frame.depth[i] {
                    continue;
                }
                let j = 4 * (row + texel(x as f32 + 0.5 - left));
                let alpha = pixels[j + 3] as f32 * self.opacity / 255.;
                for channel in 0..3 {
                    let dst = &mut frame.pixels[4 * i + channel];
                    *dst = (*dst as f32 + alpha * (pixels[j + channel] as f32 - *dst as f32)) as u8;
                }
            }
        }
    }

    fn trail(&mut self, steps: usize, size: f32, strength: f32, path: impl Fn(f32) -> Vec3) {
        let mut start = self.view.point(path(0.));
        for step in 1..=steps {
            let u = step as f32 / steps as f32;
            let end = self.view.point(path(u));
            self.stroke(start, end, size, strength * (0.3 + 0.7 * u));
            start = end;
        }
    }

    fn spark(&mut self, at: Vec3, radius: f32) {
        let p = self.view.point(at);
        self.stroke(p, p, radius, 1.);
        if radius > 0.07 {
            let [x, y, z] = p;
            let r = radius * self.view.scale;
            self.stroke([x - 1.5 * r, y, z], [x + 1.5 * r, y, z], 0.013, 0.9);
            self.stroke([x, y - 2. * r, z], [x, y + 2. * r, z], 0.013, 0.9);
        }
    }

    // A soft halo and a hot centre in one bounded pass. Interpolate segment
    // depth per pixel, leaving the solid depth buffer intact for other lights.
    fn stroke(&mut self, [ax, ay, az]: Vec3, [bx, by, bz]: Vec3, size: f32, strength: f32) {
        let radius = (size * self.view.scale).max(0.75);
        let halo = 3. * radius;
        let frame = &mut self.frame;
        let dx = bx - ax;
        let dy = by - ay;
        let inv_length_sq = 1. / (dx * dx + dy * dy).max(0.00001);
        let right = frame.width.min((ax.max(bx) + halo).ceil() as usize);
        let bottom = frame.height.min((ay.max(by) + halo).ceil() as usize);
        for y in (ay.min(by) - halo) as usize..bottom {
            let py = y as f32 + 0.5 - ay;
            for x in (ax.min(bx) - halo) as usize..right {
                let px = x as f32 + 0.5 - ax;
                let u = ((px * dx + py * dy) * inv_length_sq).clamp(0., 1.);
                let i = y * frame.width + x;
                if az + u * (bz - az) <= frame.depth[i] {
                    continue;
                }
                let d2 = ((px - u * dx).powi(2) + (py - u * dy).powi(2)) / (radius * radius);
                if d2 >= 9. {
                    continue;
                }
                let core = (1. - d2).max(0.);
                let glow = 0.29 * (1. - d2 / 9.).powi(2);
                for (j, tint) in self.color.iter().enumerate() {
                    let dst = &mut frame.pixels[4 * i + j];
                    let light =
                        (core * (0.52 + tint * 0.48) + glow * tint) * strength * self.opacity;
                    *dst = (*dst as f32 + (255. - *dst as f32) * light).round() as u8;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const CAM: Camera = Camera {
        focus: [0., 1., 0.],
        height: 4.,
        pitch: 0.93,
        yaw: 0.27,
    };

    fn frame() -> Frame {
        let mut frame = Frame::default();
        frame.begin(160, 120).unwrap();
        frame
    }

    #[test]
    fn styles_have_distinct_paths_and_never_overwrite_opaque_depth() {
        use SpatialStyle::*;
        let base = frame();
        let mut silhouettes = Vec::new();
        for style in [Nova, Helix, Fountain, Orbit] {
            let mut view = frame();
            // Place a foreground wall over the left half of the effect.
            for row in view.depth.chunks_exact_mut(view.width) {
                row[..80].fill(10.);
            }
            let before = view.depth.clone();
            view.spatial_effect(CAM, CAM.focus, style, 0.45, false, None);
            assert_eq!(view.depth, before);
            let changed: Vec<_> = view
                .pixels
                .as_chunks::<4>()
                .0
                .iter()
                .zip(base.pixels.as_chunks::<4>().0)
                .enumerate()
                .filter_map(|(i, (a, b))| (a != b).then_some(i))
                .collect();
            assert!(changed.len() > 80);
            assert!(changed.iter().all(|i| i % view.width >= 80));
            assert!(!silhouettes.contains(&changed));
            silhouettes.push(changed);
        }
    }

    #[test]
    fn atlas_uses_row_major_frames_and_reduced_motion_holds_the_middle() {
        // 2 x 2 atlas with a spare, unused tile at the bottom right.
        let rgba = [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0];
        let draw = |t, reduced| {
            let mut view = frame();
            view.spatial_effect(
                CAM,
                CAM.focus,
                SpatialStyle::Nova,
                t,
                reduced,
                Some((&rgba, 2, 2, 3)),
            );
            view.pixels
        };
        let center = 4 * (60 * 160 + 80);
        for (i, t) in [0.18, 0.5, 0.74].into_iter().enumerate() {
            let pixels = draw(t, false);
            assert!(pixels[center + i] > 180);
            assert!(pixels[center + (i + 1) % 3] < 130);
        }
        let still = draw(0.1, true);
        assert_eq!(still, draw(0.95, true));
        assert!(still[center + 1] > 180);
        assert_eq!(draw(1., false), frame().pixels);
    }

    #[test]
    fn atlas_clips_at_edges_and_blends_only_in_front_of_the_scene() {
        let mut view = frame();
        let mut light = Light {
            view: Projection::new(CAM, &view),
            frame: &mut view,
            color: [1.; 3],
            opacity: 1.,
        };
        let center = 60 * 160 + 80;
        let before = light.frame.pixels.clone();
        light.frame.depth[center] = 0.1;
        let half = [255, 0, 0, 128];
        let atlas = (&half[..], 1, 1, 1);
        light.billboard(CAM.focus, (&half, 1, 1, 2), 0.9);
        light.billboard([20., 1., 0.], atlas, 0.);
        assert_eq!(light.frame.pixels, before);
        light.billboard(CAM.focus, atlas, 0.);
        let i = center * 4;
        assert_eq!(light.frame.pixels[i..i + 4], before[i..i + 4]);
        assert_eq!(
            light.frame.pixels[i + 4],
            (before[i + 4] as f32 + (255. - before[i + 4] as f32) * (128. / 255.)) as u8
        );
        assert_eq!(light.frame.pixels[i + 7], 255);
        light.billboard([-2.8, 1., 0.], atlas, 0.);
        assert_ne!(light.frame.pixels[80 * 160 * 4], before[80 * 160 * 4]);
    }
}
