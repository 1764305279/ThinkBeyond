//! Orthographic orbit around the board, independent of simulation and replay.
use crate::render::Camera;
use serde::Deserialize;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CameraAction {
    Left,
    Right,
    Closer,
    Farther,
    Reset,
}

#[derive(Default)]
pub(super) struct Orbit {
    // Discrete stops avoid numerical drift after a complete revolution.
    turn: i8,
    zoom: i8,
}

impl Orbit {
    const STOPS: i8 = 24;

    pub(super) fn adjust(&mut self, action: CameraAction) {
        match action {
            CameraAction::Left => self.turn = (self.turn - 1).rem_euclid(Self::STOPS),
            CameraAction::Right => self.turn = (self.turn + 1) % Self::STOPS,
            CameraAction::Closer => self.zoom = (self.zoom + 1).min(4),
            CameraAction::Farther => self.zoom = (self.zoom - 1).max(-3),
            CameraAction::Reset => *self = Self::default(),
        }
    }

    pub(super) fn camera(&self, [x, z]: [f32; 2]) -> Camera {
        let yaw = f32::from(self.turn) * std::f32::consts::TAU / f32::from(Self::STOPS);
        // Keep the original vertical margin as the board's projected depth changes.
        let pitch = 0.93_f32;
        let [half_x, half_z] = super::STAGE_HALF;
        let (sin, cos) = yaw.sin_cos();
        let depth = half_x * sin.abs() + half_z * cos.abs();
        let height = 8.35 + 2. * (depth - half_z) * pitch.sin();
        // Track the player by the fraction cropped from the full view.
        let scale = 0.84_f32.powi(i32::from(self.zoom));
        let follow = (1.0 - scale).max(0.0);
        Camera {
            focus: [x * follow, 0.4, z * follow],
            height: height * scale,
            pitch,
            yaw,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{CameraAction::*, Orbit};
    use crate::render::Camera;

    #[test]
    fn orbit_preserves_the_original_projection_and_wraps_exactly() {
        let mut view = Orbit::default();
        let home = view.camera([0., 0.]);
        assert_eq!(
            home,
            Camera {
                focus: [0., 0.4, 0.],
                height: 8.35,
                pitch: 0.93,
                yaw: 0.
            }
        );
        view.adjust(Left);
        assert_ne!(view.camera([0., 0.]), home);
        view.adjust(Right);
        for _ in 0..Orbit::STOPS {
            view.adjust(Right);
        }
        assert_eq!(view.camera([4., -3.]), home);
    }

    #[test]
    fn player_stays_in_frame_at_every_corner_turn_and_zoom() {
        for zoom in -3..=4 {
            for turn in 0..Orbit::STOPS {
                for x in [-6., 6.] {
                    for z in [-4., 4.] {
                        let cam = Orbit { turn, zoom }.camera([x, z]);
                        let dx = x - cam.focus[0];
                        let dz = z - cam.focus[2];
                        let (sin, cos) = cam.yaw.sin_cos();
                        let half = cam.height * 0.5;
                        let screen_x = dx * cos + dz * sin;
                        let depth = dz * cos - dx * sin;
                        assert!(screen_x.abs() <= half * 16. / 9.);
                        for y in [0., 1.] {
                            let screen_y =
                                depth * cam.pitch.sin() - (y - cam.focus[1]) * cam.pitch.cos();
                            assert!(screen_y.abs() <= half, "turn={turn} zoom={zoom} at {x},{z}");
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn orbit_limits_zoom_follows_only_when_close_and_resets() {
        let mut view = Orbit::default();
        let home = view.camera([4., 2.]);
        for _ in 0..200 {
            view.adjust(Closer);
        }
        let close = view.camera([4., 2.]);
        assert!(close.height > 4. && close.height < home.height);
        assert!(close.focus[0] > 0. && close.focus[2] > 0.);
        view.adjust(Closer);
        assert_eq!(view.camera([4., 2.]), close);
        for _ in 0..200 {
            view.adjust(Farther);
        }
        let far = view.camera([4., 2.]);
        assert!(far.height > home.height && far.height < 15.);
        assert_eq!(far.focus, home.focus);
        view.adjust(Left);
        view.adjust(Reset);
        assert_eq!(view.camera([4., 2.]), home);
    }
}
