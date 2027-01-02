//! Original vector artwork in a 100-unit radius around the event. No game RNG,
//! wall time or external assets. The browser only rasterizes the resulting marks.
use serde::Serialize;
use std::f64::consts::{PI, TAU};
use weft_spec::effects::Style;

const MAIN: u8 = 0;
const EDGE: u8 = 1;
const WHITE: u8 = 2;
const DARK: u8 = 3;
type Pos = [f64; 2];
const O: Pos = [0., 0.];
const SPARK: &str = "M0 -12 Q1 -1 9 0 Q1 1 0 12 Q-1 1 -9 0 Q-1 -1 0 -12Z";
const STAR: &str = "M0 -11 3 -4 11 -3 5 2 7 10 0 6 -7 10 -5 2 -11 -3 -3 -4Z";
const CIRCLE: &str = "M-10 0A10 10 0 1 0 10 0A10 10 0 1 0 -10 0Z";
const OVAL: &str = "M-50 0A50 12 0 1 0 50 0A50 12 0 1 0 -50 0Z";
const SHARD: &str = "M-13 0 1 -2 8 0 1 2Z";
const SWEEP: &str = "M-100 25Q-34 -65 102 -12 Q-32 -43 -100 25Z";
const SWORD: &str =
    "M-53 -2 -30 -2 -35 -11 -25 -7 -22 -4 42 -4 59 0 42 4 -22 4 -25 7 -35 11 -30 2 -53 2 -56 0Z";
const BOLT: &str = "M-14 -60 7 -19 -3 -14 17 8 8 11 24 56 -7 9 2 6 -20 -20 -6 -24Z";
const BLOOM: &str = "M0 0Q-21 -21 0 -52 Q21 -21 0 0Z";
const CHEVRON: &str = "M-21 6 0 -9 21 6 21 14 0 3 -21 14Z";
const CROSS: &str = "M-4 -12H4V-4H12V4H4V12H-4V4H-12V-4H-4Z";
const HEX: &str = "M0 -38 33 -19 33 19 0 38 -33 19 -33 -19Z";
const DROP: &str = "M0 -14Q16 10 0 11Q-16 10 0 -14Z";

#[derive(Debug, PartialEq, Serialize)]
pub struct Mark {
    path: &'static str,
    ink: u8,
    opacity: f64,
    width: f64,
    at: Pos,
    angle: f64,
    scale: f64,
}

struct Brush<'a>(&'a mut Vec<Mark>);

fn polar(angle: f64, r: f64) -> Pos {
    [r * angle.cos(), r * angle.sin()]
}

impl Brush<'_> {
    fn fill(&mut self, path: &'static str, ink: u8, opacity: f64, at: Pos, angle: f64, scale: f64) {
        self.0.push(Mark {
            path,
            ink,
            opacity: opacity.clamp(0., 1.),
            width: 0.,
            at,
            angle,
            scale,
        });
    }

    fn line(&mut self, path: &'static str, ink: u8, at: Pos, angle: f64, scale: f64, width: f64) {
        self.fill(path, ink, 1., at, angle, scale);
        self.0.last_mut().unwrap().width = width;
    }

    fn halo(&mut self, at: Pos, radius: f64, ink: u8, alpha: f64) {
        self.fill("", ink, alpha, at, 0., radius);
    }

    fn glint(&mut self, at: Pos, scale: f64) {
        self.halo(at, scale * 19., EDGE, 0.85);
        self.fill(SPARK, WHITE, 1., at, 0., scale);
    }

    fn sword(&mut self, at: Pos, angle: f64, scale: f64) {
        self.fill(SWORD, MAIN, 1., at, angle, scale * 1.04);
        self.fill(SWORD, EDGE, 1., at, angle, scale);
        self.fill("M-23 -3 43 -3 56 0 -23 1Z", WHITE, 1., at, angle, scale);
        self.fill("M-34 0 -26 -5 -19 0 -26 5Z", MAIN, 1., at, angle, scale);
    }

    fn seal(&mut self, at: Pos, t: f64, scale: f64) {
        self.line(CIRCLE, MAIN, at, 0., 4.6 * scale, 0.5);
        self.line(CIRCLE, EDGE, at, 0., 4.2 * scale, 0.18);
        for i in 0..2 {
            self.line(HEX, EDGE, at, PI * (t + i as f64 / 6.), scale, 1.);
        }
        for i in 0..6 {
            let a = TAU * (i as f64 / 6. - t * 0.3);
            self.fill(
                SPARK,
                WHITE,
                1.,
                [at[0] + a.cos() * 46. * scale, at[1] + a.sin() * 46. * scale],
                a,
                scale * 0.55,
            );
        }
    }

    fn spray(&mut self, t: f64, radius: f64, path: &'static str, count: usize) {
        for i in 0..count {
            let a = i as f64 * 2.4;
            let r = (0.2 + 0.85 * t) * (0.62 + 0.09 * (i % 5) as f64) * radius;
            let [x, y] = polar(a, r);
            self.fill(
                path,
                (i % 3) as u8,
                1. - 0.5 * t,
                [x, y * 0.68],
                a,
                0.26 + (i % 4) as f64 * 0.12,
            );
        }
    }
}

pub fn draw(marks: &mut Vec<Mark>, style: Style, t: f64) {
    use Style::*;
    marks.clear();
    let mut p = Brush(marks);
    let ease = 1. - (1. - t).powi(3);
    let swell = 0.74 + 0.27 * (PI * t).sin();
    let rise = 16. - 32. * ease;
    p.halo(O, 82. * swell, MAIN, 0.33);
    match style {
        Crosscut => {
            // The second edge catches the first just as the sparks leave the crossing.
            for (delay, angle, ink) in [(0., -0.56, MAIN), (0.16, 0.56, EDGE)] {
                let u = ((t - delay) / 0.28).clamp(0., 1.);
                if u == 0. {
                    continue;
                }
                let tip = 1. - (1. - u).powi(2);
                let at = polar(angle, 92. * (tip - 1.));
                let size = tip * (1. - 0.28 * (t - delay));
                p.fill(
                    "M-104 1Q-7 -20 108 0Q6 13 -104 1Z",
                    ink,
                    1.,
                    at,
                    angle,
                    size,
                );
                p.fill("M-99 1Q4 -7 108 0Q16 5 -99 1Z", WHITE, 1., at, angle, size);
                p.line("M-72 7Q0 17 74 6", ink, at, angle, size, 2.);
                p.glint(polar(angle, 92. * (2. * tip - 1.)), 0.9);
            }
            p.glint(O, 0.7 + 1.4 * (PI * t).sin());
            p.spray(t, 90., SHARD, 14);
        }
        BladeDance => {
            let radius = 36. * swell;
            for i in 0..5 {
                let angle = TAU * (i as f64 / 5. + t * 0.9 + ease * 0.3);
                let at = polar(angle, radius);
                p.fill(
                    "M-7 -20Q33 0 5 37L6 18L-6 23Q4 3 -7 -20Z",
                    MAIN,
                    1.,
                    at,
                    angle,
                    swell,
                );
                p.fill(
                    "M-4 -16Q26 4 5 37Q12 13 -4 -16Z",
                    EDGE,
                    1.,
                    at,
                    angle,
                    swell,
                );
                p.line("M-5 -19Q23 -2 13 20", WHITE, at, angle, swell, 1.8);
                p.fill("M-15 -10L-3 -1L-15 9L-10 -1Z", EDGE, 1., at, angle, swell);
            }
            p.line(CIRCLE, MAIN, O, 0., radius / 1.95, 0.14);
            p.line(CIRCLE, EDGE, O, 0., 1.65, 1.1);
            p.glint(O, 1.28);
        }
        Swordfall => {
            let drop = (t / 0.33).min(1.);
            let strike = ((t - 0.33) / 0.67).max(0.);
            let y = -42. + 30. * drop.powi(2);
            p.line(OVAL, MAIN, [0., 37.], 0., 0.55 + 1.45 * strike.sqrt(), 2.);
            for side in [-1., 1.] {
                p.fill(
                    "M0 -58L8 31L-1 27Z",
                    MAIN,
                    0.72 * (1. - strike),
                    [side * 12., 0.],
                    0.,
                    1.,
                );
                for j in 0..5 {
                    let a = -PI / 2. + side * (0.32 + j as f64 * 0.28);
                    let [x, dy] = polar(a, (79. + 12. * (j % 2) as f64) * strike.sqrt());
                    p.fill(
                        SHARD,
                        j % 2,
                        1.,
                        [x, 37. + dy + 30. * strike * strike],
                        a,
                        1.3 * strike.sqrt(),
                    );
                }
            }
            p.sword([0., y], PI / 2., 0.83 * drop);
            p.glint([0., y + 49. * drop], 1. + 1.25 * drop);
        }
        Ricochet => {
            let route: [Pos; 4] = [[-112., 12.], [-45., -43.], [31., 39.], [114., -28.]];
            for (i, pair) in route.windows(2).enumerate() {
                let u = (3. * t - i as f64).clamp(0., 1.);
                if u == 0. {
                    break;
                }
                let [x, y] = pair[0];
                let dx = pair[1][0] - x;
                let dy = pair[1][1] - y;
                let angle = dy.atan2(dx);
                let size = u * dx.hypot(dy) / 100.;
                let tip = [x + dx * u, y + dy * u];
                p.fill("M0 0L98 -4L100 0L98 4Z", MAIN, 1., [x, y], angle, size);
                p.line("M0 0H100", EDGE, [x, y], angle, size, 1.9);
                p.glint(tip, if u < 1. { 1.34 } else { 0.77 });
                if u == 1. && i < 2 {
                    for j in 0..7 {
                        let a = TAU * j as f64 / 7.;
                        let [rx, ry] = polar(a, 18. * swell);
                        p.fill(SHARD, j % 3, 0.95, [tip[0] + rx, tip[1] + ry], a, 0.78);
                    }
                }
            }
        }
        Railgun => {
            let head = -93. + 203. * (t / 0.29).min(1.);
            let size = (head + 114.) / 224.;
            let at = [head, 0.];
            p.fill(
                "M-224 -18H-70L0 0L-70 18H-224Z",
                MAIN,
                0.72 * swell,
                at,
                0.,
                size,
            );
            p.fill("M-224 -7H-46L0 0L-46 7H-224Z", EDGE, 1., at, 0., size);
            p.fill("M-224 -3L0 -1V1L-224 3Z", WHITE, 1., at, 0., size);
            for i in 0..4 {
                let phase = (i as f64 * 0.25 + t).fract();
                let x = -92. + phase * 175.;
                let s = 0.53 + 0.64 * phase;
                p.line(OVAL, MAIN, [x - 5., 0.], 1.39, s, 3.);
                p.line(OVAL, EDGE, [x, 0.], 1.39, s, 1.8);
                p.glint([x - 9. * s, 49. * s], 0.58);
            }
            p.glint(at, 1.48);
        }
        Barrage => {
            // Stagger the arcs so one impact blooms beneath the following shell.
            for i in 0..3 {
                let phase = (t - i as f64 * 0.155).max(0.);
                if phase == 0. {
                    continue;
                }
                let u = (phase / 0.36).min(1.);
                let origin = -114. + 31. * i as f64;
                let arc = |v: f64| [origin + 128. * v, 26. - 292. * v * (1. - v)];
                let at = arc(u);
                if u < 1. {
                    for j in 1..=6 {
                        let k = j as f64;
                        p.fill(
                            CIRCLE,
                            MAIN,
                            1. - 0.14 * k,
                            arc((u - k * 0.035).max(0.)),
                            0.,
                            0.78 - k * 0.084,
                        );
                    }
                    p.fill(CIRCLE, EDGE, 1., at, 0., 0.87);
                    p.glint(at, 0.86);
                } else {
                    let shock = ((phase - 0.36) / 0.64).sqrt();
                    p.fill(
                        "M-30 7L-40 -18L-14 -8L-19 -39L0 -22L14 -46L16 -13L41 -23L26 7Z",
                        MAIN,
                        1. - shock,
                        at,
                        0.,
                        0.45 + shock,
                    );
                    p.fill(
                        "M-19 9L-26 -13L-6 -5L4 -27L13 -7L24 -11L15 9Z",
                        EDGE,
                        1. - shock,
                        at,
                        0.,
                        0.61 + shock,
                    );
                    p.line(OVAL, EDGE, at, 0., 0.33 + 0.65 * shock, 1.75);
                    p.glint(at, 1.66 - shock);
                }
            }
        }
        Talisman => {
            let paper = "M-21 -46H21V46H-21Z";
            let rune = "M-13 -31L-7 -36L0 -31L7 -36L13 -31M-13 -25H13M-10 -19H10L-9 -7L8 -1L-10 8L8 14M0 -23V17L-7 12M-12 -11L11 -12M-12 1L12 6";
            for side in [-1., 1.] {
                let at = [side * (24. + 40. * ease), rise * 0.53];
                let angle = side * (0.23 + 0.45 * ease);
                p.fill(paper, MAIN, 0.66, at, angle, 0.74);
                p.line(paper, EDGE, at, angle, 0.74, 2.);
                p.line(rune, EDGE, at, angle, 0.74, 2.);
            }
            let angle = 0.27 * (1. - ease);
            p.fill(paper, EDGE, 1., O, angle, 1.14);
            p.line(paper, MAIN, O, angle, 1.04, 1.9);
            p.line(rune, DARK, O, angle, 1., 2.9);
            let stamp = [0., 31.];
            let size = ((t - 0.21) * 7.).clamp(0., 1.);
            p.fill("M-10 -10H10V10H-10Z", MAIN, 1., stamp, -0.12, size);
            p.line(
                "M-6 -5H-2V5H-6ZM2 6V-5H6V1H3",
                EDGE,
                stamp,
                -0.12,
                size,
                1.7,
            );
            p.glint([13. * (TAU * t).sin(), -41. + 82. * ease], 0.95);
        }
        Ascend => {
            let feather = "M0 23Q-15 -2 -3 -16L-4 -8L1 -18L8 -23Q12 -7 4 1L10 -1Q8 11 0 23Z";
            p.fill("M-34 44L-17 -70H17L34 44Z", MAIN, 0.45, O, 0., swell);
            p.fill("M-11 44L-3 -70H3L11 44Z", EDGE, 0.92, O, 0., swell);
            p.line(OVAL, EDGE, [0., 44.], 0., 1.37 * swell, 1.4);
            p.line(OVAL, WHITE, [0., 39. - 88. * ease], 0., 0.7 + 0.28 * t, 1.6);
            for i in 0..8 {
                let side = if i % 2 == 0 { -1. } else { 1. };
                let u = (i as f64 * 0.137 + 0.83 * t).fract();
                let at = [side * (29. + 56. * u + 8. * (TAU * u).sin()), 49. - 97. * u];
                let angle = side * (0.92 - 0.58 * (TAU * u).cos());
                let size = 0.24 + 0.71 * (PI * u).sin();
                p.fill(feather, EDGE, 1., at, angle, size);
                p.line("M0 23Q0 -1 7 -19", MAIN, at, angle, size, 1.85);
                p.fill(
                    SPARK,
                    WHITE,
                    0.88,
                    [at[0] + 13. * side, at[1] + 13.],
                    0.,
                    0.47,
                );
            }
            p.glint([0., 39. - 88. * ease], 1.5);
        }
        Taiji => {
            let angle = t * PI * 1.5;
            let fish = "M0 -39A39 39 0 0 1 0 39A19.5 19.5 0 0 1 0 0A19.5 19.5 0 0 0 0 -39Z";
            for i in 0..2 {
                let a = angle + i as f64 * PI;
                let ink = if i == 0 { DARK } else { EDGE };
                let eye = if i == 0 { EDGE } else { DARK };
                p.fill(fish, ink, 1., O, a, swell);
                p.fill(
                    CIRCLE,
                    eye,
                    1.,
                    polar(a + PI / 2., 19.5 * swell),
                    0.,
                    0.55 * swell,
                );
            }
            p.line(CIRCLE, MAIN, O, 0., 4.1 * swell, 0.47);
            p.line(CIRCLE, EDGE, O, 0., 4.5 * swell, 0.22);
            for i in 0..8 {
                let a = i as f64 * PI / 4. - 0.6 * t;
                for bit in 0..3 {
                    let path = if i & (1 << bit) == 0 {
                        "M-12 0H-3M3 0H12"
                    } else {
                        "M-12 0H12"
                    };
                    let at = polar(a, (51. + 5. * bit as f64) * swell);
                    p.line(
                        path,
                        if bit == 1 { MAIN } else { EDGE },
                        at,
                        a + PI / 2.,
                        swell,
                        2.6,
                    );
                }
            }
        }
        Blink => {
            let runner = "M-5 -18L9 -25L24 -16L35 -25L39 -21L27 -7L12 -11L6 5L27 17L18 44L10 42L14 23L-3 16L-17 34L-44 28L-44 22L-23 24L-12 5L-6 -9L-20 -6L-30 4L-35 0L-24 -14Z";
            for i in 0..7 {
                let x = -80. + 99. * (i as f64 * 0.373 + t).fract();
                p.fill(
                    "M-42 0L36 -2L52 0L32 2Z",
                    i % 2,
                    0.67,
                    [x, (i as f64 - 3.) * 12.],
                    -0.06,
                    1.,
                );
            }
            for i in (0..3).rev() {
                let phase = ((t - 0.13 * i as f64) / 0.61).clamp(0., 1.);
                let x = -73. * (PI * phase).cos();
                let y = -13. * (PI * phase).sin();
                let alpha = 1. - i as f64 * 0.35;
                let ink = if i == 0 { EDGE } else { MAIN };
                p.fill(runner, ink, alpha, [x, y], 0., 1.);
                p.fill(CIRCLE, ink, alpha, [x + 13., y - 36.], 0., 0.98);
                if i == 0 {
                    p.line(
                        "M3 -20L-25 -23L-52 -12M17 43L25 17L5 5",
                        WHITE,
                        [x, y],
                        0.,
                        1.,
                        2.,
                    );
                    p.glint([x + 19., y - 35.], 0.65);
                }
            }
        }
        Roar => {
            let mane = "M0 -32L17 -48L20 -36L41 -43L35 -25L48 -14L36 -10L44 14L27 9L28 28L0 47L-28 28L-27 9L-44 14L-36 -10L-48 -14L-35 -25L-41 -43L-20 -36L-17 -48Z";
            let s = 0.89 + 0.09 * (2. * TAU * t).sin();
            p.fill(mane, MAIN, 1., O, 0., s);
            p.line(mane, EDGE, O, 0., s, 1.7);
            p.fill(
                "M-31 -28L0 -12L31 -28L19 -7L22 20L0 35L-22 20L-19 -7Z",
                DARK,
                0.97,
                O,
                0.,
                s,
            );
            p.fill(
                "M-23 -19L-6 -11L-16 -10ZM23 -19L6 -11L16 -10Z",
                WHITE,
                1.,
                O,
                0.,
                s,
            );
            p.fill(
                "M-10 -9H10L0 1ZM-21 6L-10 5L-15 21ZM21 6L10 5L15 21Z",
                EDGE,
                1.,
                O,
                0.,
                s,
            );
            p.halo([0., 18.], 23. * swell, EDGE, 1.);
            p.glint([0., 18.], 1.14 * swell);
            for side in [-1., 1.] {
                for i in 0..3 {
                    let u = (i as f64 / 3. + t * 1.28).fract();
                    let at = [side * (45. + 57. * u), 6.];
                    p.fill(
                        "M-2 -43Q32 0 -2 43Q17 0 -2 -43Z",
                        i % 2,
                        1. - u * u,
                        at,
                        if side < 0. { PI } else { 0. },
                        0.7 + 0.65 * u,
                    );
                }
            }
        }
        Revive => {
            let heart = "M0 38C-11 27 -45 8 -42 -16C-39 -40 -13 -43 0 -22C13 -43 39 -40 42 -16C45 8 11 27 0 38Z";
            let pulse = 0.86 + 0.23 * (TAU * (t - 0.39)).cos().max(0.).powi(4);
            for side in [-1., 1.] {
                for i in 0..4 {
                    let angle = side * (1.02 + 0.27 * i as f64 - 0.2 * (TAU * t).sin());
                    let at = [side * 29., 6. + 5. * i as f64];
                    let size = 1.44 - 0.18 * i as f64;
                    p.fill(BLOOM, EDGE, 0.93, at, angle, size);
                    p.line(BLOOM, MAIN, at, angle, size, 1.3);
                }
            }
            p.fill(heart, MAIN, 1., O, 0., pulse);
            p.line(heart, EDGE, O, 0., pulse, 2.);
            let ecg = "M-56 4H-18L-10 -7L-3 15L6 -18L13 4H56";
            p.line(ecg, DARK, O, 0., 1., 6.);
            p.line(ecg, WHITE, O, 0., 1., 3.);
            p.glint([0., -16. - 43. * ease], 1.03);
            p.fill(CROSS, EDGE, 1., [0., -16. - 43. * ease], 0., swell);
        }
        Slash => {
            let a = -1.35 + 2.2 * ease;
            for (shift, ink, size) in [(-0.24, MAIN, 0.88), (-0.1, EDGE, 1.), (0., WHITE, 0.99)] {
                p.fill(
                    "M-102 18 C-43 -77 88 -57 100 11 Q92 -26 44 -30 Q-36 -47 -102 18Z",
                    ink,
                    1.,
                    [0., 10.],
                    a + shift,
                    size,
                );
            }
            p.line("M-75 -27 Q-6 -67 68 -30", EDGE, [0., 10.], a, 1.08, 1.);
            p.glint([90. * a.cos(), 10. + 90. * a.sin()], 1.25);
            p.spray(t, 118., SHARD, 16);
        }
        Wave => {
            for i in 0..3 {
                let y = 33. - i as f64 * 18. - 28. * t;
                p.fill(SWEEP, i, 1., [0., y], -0.34, 0.8 + i as f64 * 0.1);
                p.fill(SWEEP, MAIN, 0.55, [0., y + 6.], -0.34, 0.95);
            }
            p.spray(t, 120., SPARK, 12);
        }
        Spear | Arrow | Flight | Fire => {
            let x = -74. + 145. * ease;
            let y = -x * 0.18;
            for i in 0..5 {
                let j = i as f64 - 2.;
                p.fill(
                    "M-153 0Q-72 -13 0 -2L0 2Q-45 -4 -153 0Z",
                    i % 2,
                    0.8,
                    [x, y + j * 5.],
                    -0.18 + j * 0.045,
                    1.,
                );
            }
            p.halo([x, y], 34., MAIN, 0.9);
            match style {
                Spear => {
                    p.fill(
                        "M-153 0 -25 -3 -31 -12 29 0 -31 12 -25 3Z",
                        EDGE,
                        1.,
                        [x, y],
                        -0.18,
                        1.,
                    );
                    p.fill("M-68 0 -32 -6 28 0Z", WHITE, 1., [x, y], -0.18, 1.);
                    p.line(OVAL, MAIN, [x - 28., y + 4.], 1.38, 0.78, 2.);
                    p.glint([x + 24., y - 4.], 1.);
                }
                Arrow => {
                    for i in [-1.0_f64, 0., 1.] {
                        p.fill("M-76 -2H-65L-76 -10H-56L-48 -2H0L-7 -9 21 0 -7 9 0 2H-48L-56 10H-76L-65 2H-76Z",
                            if i==0. {WHITE} else {EDGE},1.,[x-22.*i.abs(),y+i*23.],-0.18+i*0.08,0.9);
                    }
                }
                Flight => {
                    p.fill(
                        "M-122 -2 Q-58 -59 -16 -17 T36 -8 Q-9 -3 -32 -22 T-122 -2Z",
                        MAIN,
                        0.95,
                        [x - 30., y + 2.],
                        -0.16,
                        0.9,
                    );
                    p.sword([x - 39., y + 7.], -0.18, 1.13);
                    p.glint([x + 22., y - 4.], 1.45);
                    p.spray(t, 125., SPARK, 14);
                }
                _ => {
                    p.fill("M-107 -26Q-76 -23 -63 -7L-70 -21Q-52 -11 -33 -13L-42 -29Q-27 -28 3 -24A26 26 0 1 1 -5 26Q-41 24 -68 14L-49 12Q-88 7 -107 -26Z",MAIN,1.,[x,y],-0.2,swell);
                    p.fill(
                        "M-63 -3Q-29 3 -25 -15L-16 -10Q15 -25 19 1Q18 27 -20 13Z",
                        EDGE,
                        1.,
                        [x, y],
                        -0.2,
                        swell,
                    );
                    p.halo([x, y], 20., WHITE, 1.);
                    p.spray(t, 114., SHARD, 14);
                }
            }
        }
        Muzzle => {
            let base = [-44., 0.];
            p.fill("M-54 -10H0V10H-54Z", MAIN, 0.48, base, 0., 1.);
            p.line("M-18 -10V10 M-9 -10V10 M0 -12V12", EDGE, base, 0., 1., 3.);
            for i in 0..13 {
                let a = (i as f64 - 6.) * 0.19;
                let size = if i == 6 {
                    1.35
                } else {
                    0.24 + (i % 3) as f64 * 0.24
                };
                p.fill("M0 -8 107 0 0 8Z", i % 2, 0.96, base, a, size * swell);
            }
            p.fill("M0 -6 99 0 0 6Z", WHITE, 1., base, 0., swell);
            p.glint(base, 2.2);
        }
        Cannon | Critical | Firework => {
            let hot = style == Cannon;
            if hot {
                for i in 0..10 {
                    let [x, y] = polar(i as f64 * 2.4, ease * 40.);
                    p.fill(CIRCLE, MAIN, 0.85, [x, y], 0., 1.3 + swell);
                    p.halo([x, y], 26., EDGE, 0.95);
                }
                p.line(OVAL, EDGE, [0., 26.], 0., 1.98 * ease, 2.);
            } else if style == Critical {
                for i in 0..9 {
                    p.fill(
                        "M-20 -12 69 0 -20 12Z",
                        i % 2,
                        0.93,
                        O,
                        i as f64 * TAU / 9. + 0.2 * t,
                        if i % 2 == 0 { swell } else { 0.58 },
                    );
                }
                p.fill(SPARK, WHITE, 0.93, O, 0.71, 4.3);
            } else {
                for i in 0..18 {
                    let a = i as f64 * TAU / 18.;
                    let [x, y] = polar(a, (42. + (i % 2) as f64 * 24.) * ease);
                    p.fill(
                        "M-32 0Q-9 -4 0 0Q-9 1 -32 0Z",
                        i % 2,
                        1.,
                        [x, y + t * t * 31.],
                        a,
                        swell,
                    );
                }
            }
            p.glint(O, 2.4);
            p.spray(
                ease,
                108.,
                if style == Firework { SPARK } else { SHARD },
                22,
            );
        }
        Wings => {
            for side in [-1., 1.] {
                for i in 0..7 {
                    let a = side * (0.83 + i as f64 * 0.17 - 0.48 * ease);
                    let len = 1.82 - i as f64 * 0.14;
                    p.fill(
                        "M0 0Q-9 -35 0 -61 Q20 -20 0 0Z",
                        MAIN,
                        0.9,
                        [side * 6., 14.],
                        a,
                        len,
                    );
                    p.fill(
                        "M1 0Q-3 -20 0 -60 Q12 -19 1 0Z",
                        EDGE,
                        1.,
                        [side * 6., 14.],
                        a,
                        len * 0.95,
                    );
                }
            }
            p.glint([0., 9.], 2.);
        }
        Lotus => {
            p.line(OVAL, MAIN, [0., 28.], 0., 1.68 * swell, 1.4);
            for i in -4..=4 {
                let a = i as f64 * (0.2 + 0.19 * ease);
                let pos = [i as f64 * 3., 24.];
                p.fill(BLOOM, MAIN, 0.65, pos, a, 1.22);
                p.line(BLOOM, EDGE, pos, a, 1.22, 1.4);
            }
            p.glint([0., 10.], 2.2);
            p.spray(t, 125., SPARK, 10);
        }
        Swords => {
            p.seal(O, t, 1.22);
            for i in 0..8 {
                let a = i as f64 * PI / 4. + t * 1.4;
                p.sword(polar(a, 54. + 10. * swell), a + PI, 0.54);
            }
            p.glint(O, 1.9);
        }
        Tribulation | Bolt => {
            if style == Tribulation {
                p.line(OVAL, EDGE, [0., 44.], 0., 1.3 * swell, 2.);
                for i in [-1., 1.] {
                    p.fill(BOLT, MAIN, 0.92, [40. * i, -2.], 0.3 + i * 0.52, 0.93);
                }
            }
            let angle = if style == Bolt { -0.93 } else { 0.32 };
            p.fill(BOLT, MAIN, 1., O, angle, 1.);
            p.fill(BOLT, EDGE, 1., [2., -1.], angle, 0.95);
            p.line(
                "M-14 -60 1 -20 -12 -17 10 7 0 11 24 56",
                WHITE,
                O,
                angle,
                0.97,
                2.8,
            );
            p.line(
                "M-11 -17 -42 -6 -36 0 -61 7 M11 5 42 -7 37 -14 63 -24",
                EDGE,
                O,
                angle,
                swell,
                1.7,
            );
            p.glint(polar(angle + 1.19, 50.), swell * 1.5);
            p.spray(t, 110., SHARD, 12);
        }
        Quest | Complete | Target | Guide | Portal => {
            match style {
                Quest => {
                    p.line(OVAL, MAIN, [0., 36.], 0., swell, 2.8);
                    p.fill(
                        "M-9 -39 Q0 -46 9 -39 L5 0 Q0 6 -5 0Z",
                        EDGE,
                        1.,
                        [0., rise],
                        0.,
                        1.,
                    );
                    p.fill(CIRCLE, EDGE, 1., [0., rise + 15.], 0., 0.75);
                    p.glint([6., rise - 33.], 0.94);
                }
                Complete => {
                    p.seal(O, t, swell);
                    p.fill(CIRCLE, DARK, 0.92, O, 0., 3.15);
                    p.line("M-18 0 -5 13 22 -14", EDGE, O, 0., swell, 7.);
                    p.glint([22., -14.], 1.2);
                }
                Target => {
                    p.line(CIRCLE, MAIN, O, 0., 3.3 * swell, 0.76);
                    p.line(CIRCLE, EDGE, O, 0., 1.4, 0.95);
                    for i in 0..4 {
                        p.line(
                            "M21 0H49 M29 -23H41V-11",
                            EDGE,
                            O,
                            i as f64 * PI / 2. + t * 0.75,
                            1.,
                            2.7,
                        );
                    }
                    p.glint(O, 1.);
                }
                Guide => {
                    p.line("M-92 28C-56 -24 7 43 63 -18", MAIN, O, 0., 1., 3.);
                    for i in 0..7 {
                        let u = (i as f64 / 7. + t).fract();
                        p.fill(
                            CHEVRON,
                            EDGE,
                            1.,
                            [u * 155. - 92., 28. - u * 46. - 18. * (TAU * u).sin()],
                            PI / 2.,
                            0.32,
                        );
                    }
                    p.fill(
                        "M0 20C-3 13 -19 0 -19 -14A19 19 0 1 1 19 -14C19 0 3 13 0 20Z",
                        MAIN,
                        1.,
                        [63., -24.],
                        0.,
                        1.,
                    );
                    p.glint([63., -37.], 0.92);
                }
                _ => {
                    p.line(OVAL, MAIN, [0., 45.], 0., 1.54 * swell, 1.7);
                    for i in 0..6 {
                        let a = i as f64 * PI / 3. + t * 3.;
                        p.fill(
                            "M-49 0Q-43 -72 40 -27Q-26 -54 -49 0Z",
                            i % 2,
                            1.,
                            O,
                            a,
                            swell,
                        );
                    }
                    p.halo(O, 38., EDGE, 0.8);
                }
            }
            p.spray(t, 142., SPARK, 11);
        }
        Frost => {
            for i in 0..6 {
                let a = i as f64 * PI / 3. + 0.45 * t;
                p.fill("M0 0 -8 -22 0 -57 8 -22Z", MAIN, 1., O, a, swell);
                p.fill("M0 0 0 -57 7 -22Z", EDGE, 1., O, a, swell);
                p.line("M-13 -35 0 -22 13 -35", WHITE, O, a, swell, 1.7);
            }
            p.glint(O, 1.6);
            p.spray(t, 110., SHARD, 14);
        }
        Wind | Tide => {
            if style == Wind {
                for i in 0..5 {
                    let f = (i as f64 / 5. + t).fract();
                    let pos = [10. * (f * TAU).sin(), 39. - f * 77.];
                    p.fill(SWEEP, i % 2, 1., pos, -0.16, 0.37 + 0.58 * f);
                    p.line(OVAL, EDGE, pos, -0.16, 0.62 + f, 0.9);
                }
            } else {
                p.fill("M-93 32Q-52 29 -34 -11Q-5 -67 55 -40 Q13 -37 20 -5 Q25 28 90 31 Q-6 46 -93 32Z",MAIN,0.96,O,0.,swell);
                p.fill(
                    "M-69 26Q-17 -65 55 -40Q20 -41 10 -18Q13 -38 -20 -16Z",
                    EDGE,
                    1.,
                    O,
                    0.,
                    swell,
                );
                for i in 0..7 {
                    p.fill(
                        DROP,
                        EDGE,
                        0.9,
                        [
                            26. + i as f64 * 9.,
                            -10. - 37. * (t * PI + i as f64 * 0.53).sin(),
                        ],
                        0.8,
                        0.45,
                    );
                }
            }
            p.spray(t, 120., SPARK, 10);
        }
        Shield | Heal | Poison | Stun => {
            match style {
                Shield => {
                    let path = "M0 -43Q20 -29 39 -30Q40 21 0 47 Q-40 21 -39 -30 Q-20 -29 0 -43Z";
                    p.fill(path, MAIN, 0.43, O, 0., swell);
                    p.line(path, EDGE, O, 0., swell, 3.);
                    p.fill("M0 -36 0 38Q30 17 32 -23Z", EDGE, 0.65, O, 0., swell);
                    p.glint([28., -28.], 1.2);
                }
                Heal => {
                    p.line(OVAL, MAIN, [0., 31.], 0., 1.38 * swell, 2.);
                    p.fill(CROSS, EDGE, 1., [0., rise], 0., 2.45 * swell);
                    for i in 0..8 {
                        let f = (i as f64 / 8. + t).fract();
                        p.fill(
                            CROSS,
                            MAIN,
                            1. - f * f,
                            [
                                (32. + (i % 4) as f64 * 12.) * if i % 2 == 0 { 1. } else { -1. },
                                40. - 90. * f,
                            ],
                            0.,
                            0.6,
                        );
                    }
                }
                Poison => {
                    p.fill(
                        "M-16 25V13 A29 26 0 1 1 16 13 V25H9V18H4V25H-4V18H-9V25Z",
                        EDGE,
                        1.,
                        O,
                        0.,
                        swell,
                    );
                    for x in [-11., 11.] {
                        p.fill(CIRCLE, DARK, 1., [x, -5.], 0., 0.68);
                    }
                    for i in 0..8 {
                        let f = (i as f64 / 8. + t).fract();
                        p.line(
                            CIRCLE,
                            MAIN,
                            [
                                (35. + (i % 3) as f64 * 9.) * if i % 2 == 0 { 1. } else { -1. },
                                35. - 75. * f,
                            ],
                            0.,
                            0.32 + f * 0.5,
                            2.,
                        );
                    }
                }
                _ => {
                    p.line(OVAL, MAIN, O, -0.16, 1.41, 2.);
                    p.line(OVAL, EDGE, O, 0.16, 1.25, 1.);
                    for i in 0..4 {
                        let a = TAU * (t + i as f64 / 4.);
                        p.fill(STAR, EDGE, 1., [68. * a.cos(), 23. * a.sin()], 2. * a, 1.35);
                    }
                }
            }
            p.spray(t, 110., SPARK, 12);
        }
        Dash | Boost | Jump | Land => {
            if style == Dash || style == Boost {
                for i in 0..11 {
                    let f = (i as f64 * 0.41 + t).fract();
                    p.fill(
                        SHARD,
                        i % 2,
                        0.8,
                        [-82. + 82. * f, (i as f64 - 5.) * 6.],
                        0.,
                        1.45 + 2.6 * f,
                    );
                }
                if style == Boost {
                    for i in [-1., 1.] {
                        p.fill(
                            "M-96 0 2 -11 12 0 2 11Z",
                            EDGE,
                            1.,
                            [22., i * 15.],
                            0.,
                            swell,
                        );
                        p.glint([25., i * 15.], 1.65);
                    }
                }
                for i in 0..3 {
                    p.fill(
                        CHEVRON,
                        if i == 2 { WHITE } else { MAIN },
                        1.,
                        [-20. + 29. * i as f64 + 25. * ease, 0.],
                        PI / 2.,
                        1.53,
                    );
                }
            } else {
                for i in 0..3 {
                    p.line(
                        OVAL,
                        i % 2,
                        [0., 26. + 9. * i as f64],
                        0.,
                        (0.3 + ease) * (1.52 - i as f64 * 0.33),
                        1.6,
                    );
                }
                if style == Jump {
                    for i in 0..2 {
                        p.fill(
                            CHEVRON,
                            i,
                            1.,
                            [0., 19. - i as f64 * 22. - 33. * ease],
                            0.,
                            1.37,
                        );
                    }
                } else {
                    for i in -5..=5 {
                        let a = i as f64 * 0.27 - PI / 2.;
                        let [x, y] = polar(a, 74. * ease);
                        p.fill(SHARD, EDGE, 1., [x, 29. + y + 35. * t * t], a, 1.28);
                    }
                    p.glint([0., 24.], 1.7);
                }
            }
        }
        Snow | Rain | Petals | Fireflies | Meteor => {
            for i in 0..26 {
                let n = i as f64;
                let f = (n * 0.618 + t * (0.6 + (i % 5) as f64 * 0.15)).fract();
                let x = (n * 73.).rem_euclid(192.) - 96.;
                let y = f * 116. - 58.;
                let alpha = (PI * f).sin();
                let size = 0.26 + 0.15 * (i % 4) as f64;
                let drift = [x + 10. * (t * TAU + n).sin(), y];
                match style {
                    Snow => p.fill("M-2 -12H2V-3L10 -8L12 -5L4 0L12 5L10 8L2 3V12H-2V3L-10 8L-12 5L-4 0L-12 -5L-10 -8L-2 -3Z",i%2,alpha,drift,n+t,size),
                    Petals => p.fill("M0 12Q-16 4 -7 -12L0 -7L6 -13Q15 1 0 12Z",i%2,alpha,drift,n+3.*t,1.28*size),
                    Rain => p.fill("M0 -22L1 9Q0 14 -1 9Z",i%2,alpha,[x-y*0.45,y],0.42,size*1.8),
                    Fireflies => {
                        p.halo(drift,32.*size,MAIN,alpha);
                        p.fill(CIRCLE,EDGE,alpha,drift,0.,size*0.5);
                    }
                    _ if i%5==0 => {
                        let at=[x-y,y];
                        p.fill("M0 -3L85 0 0 3Z",MAIN,alpha,at,-0.76,size*1.6);
                        p.glint(at,alpha*size*1.65);
                    }
                    _ => p.fill(SPARK,EDGE,alpha,[x,y*0.8],0.,size),
                }
            }
        }
        Coin | Chest | Level | Match => {
            match style {
                Coin => {
                    for i in [-1.0_f64, 1., 0.] {
                        let at = [i * 44., rise + i.abs() * 15.];
                        let s = if i == 0. { 3.1 } else { 1.81 };
                        p.fill(CIRCLE, MAIN, 1., at, 0., s);
                        p.line(CIRCLE, EDGE, at, 0., s * 0.81, 1.15);
                        p.fill("M0 -6 4 0 0 6 -4 0Z", EDGE, 1., at, 0., s);
                    }
                    p.glint([19., rise - 19.], 1.46);
                }
                Chest => {
                    for i in -4..=4 {
                        p.fill(
                            "M0 0 -6 -60 6 -60Z",
                            EDGE,
                            0.5,
                            [0., 6.],
                            i as f64 * 0.29,
                            swell,
                        );
                    }
                    p.fill(
                        "M-36 0Q-39 -21 -23 -21 H23 Q39 -21 36 0Z",
                        MAIN,
                        1.,
                        [0., -12. - ease * 8.],
                        -0.15,
                        1.,
                    );
                    p.fill("M-36 0 H36 V33 H-36Z", MAIN, 1., O, 0., 1.);
                    p.line("M-36 0H36V33H-36Z M-24 0V33 M24 0V33", EDGE, O, 0., 1., 3.);
                    p.fill("M-8 -3H8V12H-8Z", EDGE, 1., O, 0., 1.);
                    p.glint([0., -11.], 2.3);
                }
                Level => {
                    for i in 0..3 {
                        p.fill(CHEVRON, i, 1., [0., 32. - i as f64 * 27. + rise], 0., 1.72);
                    }
                    p.line(OVAL, MAIN, [0., 36.], 0., 1.54, 1.5);
                }
                _ => {
                    for i in -1..=1 {
                        let at = [i as f64 * 46. * swell, 0.];
                        p.fill("M-22 -6 -12 -19 12 -19 22 -6 0 20Z", MAIN, 1., at, 0., 1.);
                        p.line(
                            "M-22 -6H22 M-12 -19 -6 -6 0 20 6 -6 12 -19",
                            EDGE,
                            at,
                            0.,
                            1.,
                            2.,
                        );
                        p.glint([at[0] - 11., -13.], 0.92);
                    }
                }
            }
            p.spray(ease, 117., SPARK, 16);
        }
    }
}
