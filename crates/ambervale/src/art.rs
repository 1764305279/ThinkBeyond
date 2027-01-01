use crate::*;
use Kind::*;
pub type Ink = u32;
pub const DARK: Ink = 0x3e2732;
pub const WOOD: Ink = 0x774039;
pub const BARK: Ink = 0xa35a38;
pub const TAN: Ink = 0xe6964b;
pub const LIGHT: Ink = 0xffd881;
pub const CREAM: Ink = 0xfff3c2;
pub const RED: Ink = 0xe44d38;
pub const GREEN: Ink = 0x346045;
pub const SKY: Ink = 0x8debeb;
pub const TILE: i32 = 2240;
pub const HEIGHT: i32 = 1700;
pub fn mix(a: u32, b: u32, t: u32) -> u32 {
    let c = |s: u32| ((((a >> s) & 255) * (256 - t) + ((b >> s) & 255) * t) >> 8) << s;
    c(0) | c(8) | c(16)
}
#[derive(Default)]
pub struct Paint {
    pub w: i32,
    pub h: i32,
    pub v: Vec<u32>,
}
impl Paint {
    pub fn new(w: i32, h: i32) -> Self {
        Self {
            w,
            h,
            v: vec![0; (w * h) as usize],
        }
    }
    pub fn dot(&mut self, x: i32, y: i32, c: Ink) {
        if x >= 0 && x < self.w && y >= 0 && y < self.h {
            self.v[(x + y * self.w) as usize] = c;
        }
    }
    pub fn rect(&mut self, x: i32, y: i32, w: i32, h: i32, c: Ink) {
        let l = x.max(0);
        let r = (x + w).min(self.w);
        if r <= l {
            return;
        }
        for b in y.max(0)..(y + h).min(self.h) {
            self.v[(b * self.w + l) as usize..(b * self.w + r) as usize].fill(c)
        }
    }
    pub fn boxy(&mut self, x: i32, y: i32, w: i32, h: i32, c: Ink, d: Ink) {
        self.rect(x, y, w, h, d);
        self.rect(x + 1, y + 1, w - 2, h - 2, c);
    }
    pub fn disk(&mut self, x: i32, y: i32, w: i32, h: i32, c: Ink) {
        for i in -h..=h {
            let u = ((1. - (i * i) as f32 / ((h + 1) * (h + 1)) as f32).sqrt() * (w as f32 + 0.45))
                as i32;
            self.rect(x - u, y + i, u * 2 + 1, 1, c)
        }
    }
    pub fn line(&mut self, x: i32, y: i32, a: i32, b: i32, c: Ink) {
        let n = (x - a).abs().max((y - b).abs()).max(1);
        for i in 0..=n {
            self.dot(x + (a - x) * i / n, y + (b - y) * i / n, c)
        }
    }
    pub fn glow(&mut self, x: i32, y: i32, r: i32, c: Ink, t: u32) {
        for j in (y - r).max(0)..(y + r).min(self.h) {
            for i in (x - r).max(0)..(x + r).min(self.w) {
                let d = (i - x) * (i - x) + (j - y) * (j - y);
                if d < r * r {
                    let idx = (i + j * self.w) as usize;
                    let u = (r * r - d) as u32 * 256 / (r * r) as u32;
                    self.v[idx] = mix(self.v[idx], c, (t * u * u) >> 16);
                }
            }
        }
    }
    pub fn shadow(&mut self, x: i32, y: i32, w: i32, h: i32) {
        for j in (y - h).max(0)..=(y + h).min(self.h - 1) {
            for i in (x - w).max(0)..=(x + w).min(self.w - 1) {
                if (i - x) * (i - x) * h * h + (j - y) * (j - y) * w * w < w * w * h * h {
                    let z = (i + j * self.w) as usize;
                    self.v[z] = mix(self.v[z], 0x29213e, 85)
                }
            }
        }
    }
    pub fn gleam(&mut self, x: i32, y: i32, n: i32, c: Ink) {
        self.rect(x - n, y, 2 * n + 1, 1, c);
        self.rect(x, y - n, 1, n * 2 + 1, c);
        self.dot(x, y, 0xffffee);
    }
    pub fn flower(&mut self, x: i32, y: i32, k: i32) {
        let c = [0xffffdc, 0xffe65a, 0xff8593, 0xbfb0ff][k as usize % 4];
        self.line(x, y, x, y - 3, GREEN);
        self.dot(x + 1, y - 1, 0x386941);
        self.dot(x - 1, y - 2, 0x458642);
        self.rect(x - 1, y - 4, 3, 1, c);
        self.rect(x, y - 5, 1, 3, c);
        self.dot(x, y - 4, 0xffa532);
    }
    pub fn floor() -> Self {
        let mut s = Self::new(TILE, HEIGHT);
        let ox = TILE / 2;
        let oy = HEIGHT / 2;
        let palettes = [
            [0x91c858, 0x9dd35b, 0xa6d962, 0xb4dc62, 0x8ac555],
            [0x8fc87a, 0x8bd268, 0x93d376, 0xaedc74, 0x74bc66],
            [0xbca858, 0xccb962, 0xd7c36f, 0xe2c874, 0xbca45b],
            [0x648d55, 0x71a865, 0x7eb66a, 0x89bf61, 0x639b62],
            [0x647c77, 0x73897d, 0x788f85, 0x809687, 0x586f6d],
        ];
        for j in 0..HEIGHT {
            let y = j - oy;
            let r = river(y);
            for i in 0..TILE {
                let x = i - ox;
                let h = rand(i / 3, j / 2, 5);
                let a = x + h - 2;
                let b = y + rand(j / 3, i / 4, 5) - 2;
                let zone = match P(
                    (x + rand(i / 20, j / 20, 37) - 18) as f32,
                    (y + rand(j / 14, i / 14, 35) - 18) as f32,
                )
                .zone()
                {
                    3 => 2,
                    4 | 5 => 3,
                    6 => 4,
                    2 => 1,
                    _ => 0,
                };
                let pal = palettes[zone];
                let v = (x as f32 * 0.041 + (y as f32 * 0.05).sin()).cos()
                    + (y as f32 * 0.071).sin()
                    + ((a + b) as f32 * 0.116).cos();
                let mut color = pal[if v > 1.6 {
                    3
                } else if v > 0.1 {
                    2
                } else if v > -1.6 {
                    1
                } else {
                    0
                }];
                let shore = (x - r).abs();
                if shore <= 32 || lake(x, y) || lake(x, y + 4) || lake(x, y - 3) {
                    let deep = shore < 24 || lake(x, y + 6) && lake(x, y - 7);
                    color = if shore < 29 || lake(x, y) {
                        if deep {
                            [0x3ab7bd, 0x46c1c4, 0x4bc5c6, 0x41bcc1]
                                [rand(i / 13, j / 5, 4) as usize]
                        } else if shore == 28 || !lake(x, y + 1) && shore >= 29 {
                            0xb5f4dc
                        } else {
                            0x70dbca
                        }
                    } else if shore > 30 {
                        0xd5ae61
                    } else {
                        0x8c6244
                    };
                    if !deep && (shore == 29 || lake(x, y + 4) && !lake(x, y)) {
                        color = 0x8e6142
                    }
                } else if road(a, b) {
                    color = if road(a - 2, b - 2) && road(a + 2, b + 2) {
                        [0xefc37a, 0xf2c87f, 0xf4cc83][rand(i / 9, j / 6, 3) as usize]
                    } else {
                        0xdbae65
                    };
                } else if x.abs() > 802 || y.abs() > 602 {
                    color = pal[4]
                }
                s.dot(i, j, color);
            }
        }
        for n in 0..126000 {
            let i = rand(n, 0, TILE);
            let j = rand(0, n, HEIGHT);
            let x = i - ox;
            let y = j - oy;
            if (x - river(y)).abs() < 32 || lake(x, y) {
                continue;
            }
            let z = rand(i, j, 15);
            if road(x, y) {
                if z < 4 {
                    s.rect(i, j, 2 + z, 1, 0xdca765);
                    s.rect(i, j - 1, z + 1, 1, 0xffdc96);
                }
                continue;
            }
            let c = s.v[(j * TILE + i) as usize];
            if z < 8 {
                s.rect(i, j, 2 + z % 3, 1, mix(c, 0xfbff89, 80));
                s.dot(i + 2, j + 1, mix(c, 0x457234, 53));
            } else if z < 14 {
                let g = mix(c, 0x246740, 102);
                s.line(i - 2, j - 2, i, j, g);
                s.rect(i, j - 3, 1, 3, g);
                s.dot(i + 1, j - 1, g);
                s.dot(i + 2, j - 2, g);
                s.rect(i + 1, j, 2, 1, mix(c, 0xfffc97, 100));
            } else if rand(j, i, 5) == 0 {
                for k in 0..3 {
                    s.flower(i + rand(i, k, 15), j + rand(k, j, 9), rand(i, j, 4))
                }
            }
        }
        for y in [34, -304, 356] {
            let x = ox + river(y);
            let y = y + oy;
            s.rect(x - 42, y - 17, 85, 37, DARK);
            s.rect(x - 41, y - 16, 83, 34, BARK);
            for i in -5..=5 {
                let a = x + i * 8;
                s.boxy(a, y - 16, 9, 33, 0xc97f42, WOOD);
                s.rect(a + 2, y - 15, 2, 30, 0xe4984b);
                s.line(a + 5, y - 13, a + 6, y + 1, 0xad643e);
                s.rect(a + 4, y + 4, 1, 9, 0xad643e);
                for h in [-12, 12] {
                    s.rect(a + 4, y + h, 2, 2, WOOD)
                }
            }
            for h in [-17, 16] {
                s.boxy(x - 42, y + h - 6, 86, 5, TAN, DARK);
                for i in -2..=2 {
                    s.post(x + i * 20, y + h, 12)
                }
            }
        }
        s
    }
    pub fn post(&mut self, x: i32, y: i32, h: i32) {
        self.boxy(x - 3, y - h, 7, h + 2, BARK, DARK);
        self.rect(x - 2, y - h + 1, 2, h - 2, TAN);
        self.boxy(x - 4, y - h - 2, 9, 5, LIGHT, WOOD);
        self.rect(x - 2, y - h, 5, 1, TAN)
    }
    fn trunk(&mut self, x: i32, y: i32) {
        self.disk(x, y - 2, 11, 3, DARK);
        self.disk(x - 1, y - 3, 9, 2, BARK);
        for k in -5i32..=5 {
            let b = if k.abs() == 5 {
                DARK
            } else if k > 1 {
                WOOD
            } else if k == -3 {
                TAN
            } else {
                BARK
            };
            self.line(x + k, y - 30, x + k, y - 4, b);
            self.line(x + k, y - 7, x + k * 2, y - 2, b);
        }
        self.line(x - 4, y - 12, x - 1, y - 19, WOOD);
        self.line(x + 3, y - 14, x + 10, y - 23, DARK);
        self.line(x + 4, y - 14, x + 11, y - 23, WOOD);
        self.line(x + 2, y - 14, x + 9, y - 23, BARK);
    }
    pub fn leaves(&mut self, x: i32, y: i32, r: i32, c: &[u32; 6], seed: i32) {
        self.disk(x, y, r, r * 3 / 4, c[0]);
        self.disk(x, y - 1, r - 1, r * 3 / 4 - 1, c[1]);
        for i in 0..11 {
            let a = i as f32 * 0.571;
            let dx = (a.cos() * r as f32 * 0.78) as i32;
            let dy = (a.sin() * r as f32 * 0.55) as i32;
            let w = r / 3 + rand(seed, i, 3);
            self.disk(x + dx, y + dy, w, w - 1, c[0]);
            self.disk(x + dx, y + dy - 1, w - 1, w - 2, c[1]);
        }
        self.disk(x, y - 2, r - 1, r * 3 / 5, c[2]);
        for i in 0..r * 3 {
            let dx = rand(i, seed, 2 * r) - r;
            let dy = rand(seed, i, r * 3 / 2) - r * 3 / 4;
            if dx * dx + dy * dy * 2 > r * r {
                continue;
            }
            let z = if dy + dx / 3 > r / 3 {
                1
            } else if dy + dx / 3 > -r / 4 {
                2
            } else {
                3
            };
            let k = z + rand(i + 7, seed, 2) as usize;
            self.disk(x + dx, y + dy, 3, 2, c[k]);
            self.rect(x + dx - 2, y + dy - 2, 3, 1, c[k + 1]);
            self.dot(x + dx + 2, y + dy - 1, c[k + 1]);
        }
        for i in 0..r * 2 {
            let a = rand(i, seed, 2 * r) - r;
            let b = rand(seed + 9, i, r) - r / 2;
            if a * a + b * b * 2 < r * r {
                self.rect(x + a, y + b, 2, 1, c[if i % 3 == 0 { 1 } else { 4 }]);
                self.dot(x + a - 1, y + b + 1, c[3]);
            }
        }
    }
    pub fn tree(&mut self, x: i32, y: i32, k: Kind, n: i32) {
        let c = match k {
            Maple => [0x653743, 0xa64e32, 0xd96a2c, 0xf79831, 0xffc544, 0xffeb7b],
            Pine => [0x1c3d3c, 0x1c5350, 0x23695b, 0x308768, 0x52a96d, 0x94cf71],
            _ => [0x214737, 0x276044, 0x388341, 0x60aa39, 0x96cc42, 0xc9ec60],
        };
        self.trunk(x, y);
        if k == Pine {
            for b in 0..4 {
                let w = 25 - b * 4;
                let h = y - 16 - b * 12;
                for j in (0..w + 9).rev() {
                    let t = j * w / (w + 9);
                    self.rect(x - t, h + j - w - 9, t * 2 + 1, 2, c[0]);
                    self.rect(x - t + 1, h + j - w - 9, t * 2 - 1, 1, c[2]);
                    self.rect(x - t + 1, h + j - w - 9, t - 1, 1, c[3]);
                }
                for i in 0..w * 3 {
                    let a = rand(n, i, w * 2) - w;
                    let u = rand(i, n, 12);
                    let d = (a.abs() * 8 / w) - u;
                    self.line(
                        x + a,
                        h + d - 7,
                        x + a + a.signum() * 2,
                        h + d - 4,
                        c[if a < 0 { 4 } else { 1 }],
                    );
                }
                for i in -3i32..=3 {
                    let a = x + i * (w / 4);
                    self.line(a, h - 4, a + i, h + 2 - i.abs(), c[1]);
                }
            }
        } else {
            let y = y - 28 - n % 6;
            for (i, (u, v, r)) in [
                (0, -3, 22),
                (15, 2, 13),
                (-15, 3, 14),
                (2, 7, 13),
                (12, -11, 14),
                (-9, -10, 16),
                (0, -20, 14),
            ]
            .iter()
            .enumerate()
            {
                self.leaves(x + u, y + v, *r, &c, n + i as i32 * 5);
            }
            if k == Oak && n % 3 != 1 {
                for (a, b) in [(-13, -8), (7, -15), (18, 1), (-4, 8), (-21, 0), (5, -24)] {
                    self.disk(x + a, y + b, 3, 3, 0x70322a);
                    self.disk(x + a, y + b - 1, 2, 2, 0xf45034);
                    self.dot(x + a - 1, y + b - 2, LIGHT);
                    self.line(x + a, y + b - 3, x + a + 2, y + b - 5, GREEN);
                }
            }
        }
    }
    pub fn bush(&mut self, x: i32, y: i32, fruit: bool) {
        let c = [0x234738, 0x2b653e, 0x449549, 0x66b443, 0x9ed341, 0xd3eb6a];
        for (i, j) in [(-7, -6), (6, -6), (0, -11)] {
            self.leaves(x + i, y + j, 8, &c, 53 + i);
        }
        if fruit {
            for (i, j) in [(-8, -8), (1, -12), (9, -7), (-2, -5), (-5, -15)] {
                self.disk(x + i, y + j, 2, 2, 0x932f40);
                self.rect(x + i - 1, y + j - 2, 3, 3, 0xfb4461);
                self.dot(x + i - 1, y + j - 2, 0xffc1a2);
            }
        }
    }
    fn window(&mut self, x: i32, y: i32) {
        self.boxy(x - 10, y - 10, 21, 22, WOOD, DARK);
        self.boxy(x - 8, y - 9, 17, 19, 0xff9b40, DARK);
        self.rect(x - 7, y - 8, 14, 11, LIGHT);
        self.rect(x - 6, y - 7, 13, 5, CREAM);
        self.rect(x - 1, y - 9, 2, 19, WOOD);
        self.rect(x - 8, y - 1, 17, 2, WOOD);
        self.boxy(x - 12, y + 8, 25, 5, TAN, DARK);
        self.rect(x - 10, y + 9, 20, 1, LIGHT);
        for i in 0..8 {
            self.flower(x + i * 3 - 10, y + 10, i % 3);
        }
    }
    fn roof(&mut self, x: i32, y: i32, w: i32, h: i32) {
        for j in 0..h {
            let t = w - (h - j) / 4;
            self.rect(x - t, y + j, t * 2, 3, DARK);
            let mut a = -t + 2;
            while a < t - 1 {
                let len = (t - 1 - a).min(8);
                let m = rand((a + t) / 8, j / 6, 3);
                let c = match j % 6 {
                    0 => 0x8e3632,
                    1 => 0xff9960,
                    5 => 0xb83e2d,
                    _ => [0xe45330, 0xed602f, 0xd64b32][m as usize],
                };
                self.rect(x + a, y + j, len, 1, c);
                if len > 1 {
                    self.dot(x + a, y + j, 0xab3930);
                    self.dot(x + a + 1, y + j, 0xfe8244);
                }
                a += len;
            }
        }
        self.boxy(x - w + h / 4 - 2, y - 4, w * 2 - h / 2 + 4, 6, RED, DARK);
        self.rect(x - w + h / 4, y - 3, w * 2 - h / 2, 2, 0xff9750);
        self.boxy(x - w - 1, y + h, 2 * w + 2, 6, WOOD, DARK);
        self.rect(x - w, y + h + 1, 2 * w, 1, TAN);
    }
    pub fn house(&mut self, x: i32, y: i32, t: i32) {
        self.boxy(x - 46, y - 48, 93, 48, 0xf5c679, DARK);
        for j in 0..6 {
            let h = y - 43 + 6 * j;
            self.rect(x - 44, h, 89, 1, 0xd28856);
            self.rect(x - 43, h + 1, 88, 1, 0xffdd95);
        }
        for i in [-43, -15, 15, 43] {
            self.boxy(x + i - 3, y - 41, 7, 39, BARK, DARK);
            self.rect(x + i - 2, y - 39, 2, 36, TAN)
        }
        for i in 0..10 {
            self.boxy(x - 46 + i * 9, y - 6, 10, 7, 0x92716a, DARK);
            self.rect(x - 44 + i * 9, y - 5, 7, 2, 0xd2ac82);
        }
        for i in [-29, 29] {
            self.window(x + i, y - 18)
        }
        self.boxy(x - 37, y - 89, 13, 28, 0x9b5752, DARK);
        self.boxy(x - 39, y - 93, 17, 7, 0xc58461, DARK);
        for j in 0..5 {
            self.rect(x - 36, y - 86 + j * 4, 11, 1, WOOD);
            self.rect(x - 34 + j % 2 * 4, y - 86 + j * 4, 1, 4, WOOD)
        }
        for i in 0..4 {
            let a = (t / 3 + i * 9) % 36;
            self.disk(
                x - 31 + a / 3 + (a as f32 * 0.3).sin() as i32 * 2,
                y - 98 - a,
                3 + a / 8,
                2 + a / 9,
                0xf5ebd1,
            );
        }
        self.roof(x, y - 78, 55, 38);
        self.disk(x, y - 24, 12, 12, DARK);
        self.rect(x - 12, y - 24, 25, 25, DARK);
        self.disk(x, y - 24, 10, 10, BARK);
        self.rect(x - 10, y - 24, 21, 23, BARK);
        for i in -2..=2 {
            self.rect(x + i * 4, y - 26, 1, 24, WOOD);
            self.rect(x + i * 4 + 1, y - 25, 1, 22, 0xca7641)
        }
        self.boxy(x - 6, y - 27, 13, 10, LIGHT, DARK);
        self.rect(x, y - 26, 1, 8, WOOD);
        self.rect(x - 5, y - 22, 11, 1, WOOD);
        self.disk(x + 6, y - 10, 2, 2, DARK);
        self.disk(x + 6, y - 11, 1, 1, LIGHT);
        for i in 0..2 {
            self.boxy(x - 14 - i * 2, y + i * 4, 29 + i * 4, 5, TAN, DARK);
            self.rect(x - 12 - i * 2, y + 1 + i * 4, 24 + i * 4, 1, LIGHT)
        }
        for i in 0..32 {
            let w = 2 + i;
            self.rect(
                x - w,
                y - 64 + i,
                2 * w + 1,
                1,
                if i % 5 == 1 { 0xc88352 } else { 0xffd98d },
            );
        }
        for i in [-1, 1] {
            for j in -4..=4 {
                self.line(
                    x,
                    y - 67 + j,
                    x + 35 * i,
                    y - 32 + j,
                    match j {
                        -4 | 4 => DARK,
                        -3 | 0 => TAN,
                        _ => BARK,
                    },
                );
            }
        }
        self.disk(x, y - 45, 9, 9, DARK);
        self.disk(x, y - 45, 7, 7, 0xffab4e);
        self.disk(x - 1, y - 46, 5, 5, 0xffea97);
        self.rect(x - 1, y - 53, 3, 17, WOOD);
        self.rect(x - 8, y - 46, 17, 3, WOOD);
        self.bush(x - 46, y + 4, false);
        self.bush(x + 44, y + 3, false);
        for i in 0..13 {
            for d in [-1, 1] {
                self.flower(x + d * (34 + rand(i, d, 22)), y + rand(d, i, 8), i % 3)
            }
        }
        for side in [-1, 1] {
            for j in 0..26 {
                let px = x + side * (45 + j / 5 - rand(j, side, 8));
                let py = y - 65 + j + rand(11, j, 16);
                self.disk(px, py, 3, 2, 0x3b6c33);
                self.disk(px, py - 1, 2, 2, 0x77aa39);
                self.dot(px, py - 2, 0xc5dc44);
                if j % 5 == 0 {
                    self.disk(px + 1, py, 1, 1, 0xffda80)
                }
            }
        }
    }
    pub fn stall(&mut self, x: i32, y: i32) {
        for i in [-26, 26] {
            self.post(x + i, y, 39)
        }
        self.boxy(x - 31, y - 13, 63, 15, BARK, DARK);
        for j in 0..12 {
            self.rect(x - 29 + j * 5, y - 12, 2, 12, TAN)
        }
        self.boxy(x - 33, y - 15, 66, 5, TAN, DARK);
        self.disk(x, y - 23, 9, 10, DARK);
        self.disk(x, y - 22, 8, 8, 0xffce89);
        for i in [-3, 3] {
            self.rect(x + i, y - 24, 2, 3, DARK)
        }
        for j in 0..14 {
            self.disk(
                x - 28 + j * 4,
                y - 15,
                2,
                3,
                if j % 2 == 0 { RED } else { 0x92c53d },
            )
        }
        for j in 0..9 {
            let a = x + j * 8 - 32;
            let c = if j % 2 == 0 { 0xed5539 } else { CREAM };
            self.disk(a, y - 31, 4, 4, DARK);
            self.disk(a, y - 32, 4, 4, c);
            self.rect(a - 4, y - 50, 8, 18, c);
            self.rect(
                a - 3,
                y - 49,
                2,
                16,
                if j % 2 == 0 { 0xff9065 } else { 0xfffcdf },
            )
        }
        self.boxy(x - 37, y - 53, 74, 5, TAN, DARK);
    }
    pub fn lamp(&mut self, x: i32, y: i32) {
        self.post(x, y, 29);
        self.boxy(x - 5, y - 31, 18, 4, TAN, DARK);
        self.line(x + 9, y - 29, x + 9, y - 24, DARK);
        self.boxy(x + 5, y - 24, 9, 12, 0xf48b30, DARK);
        self.rect(x + 6, y - 22, 7, 7, LIGHT);
        self.rect(x + 7, y - 21, 4, 5, CREAM);
        self.boxy(x + 4, y - 26, 11, 4, BARK, DARK);
    }
    pub fn rock(&mut self, x: i32, y: i32) {
        for (i, j, r) in [(3, -8, 10), (-6, -6, 8), (8, -4, 5)] {
            self.disk(x + i, y + j, r, r - 1, DARK);
            self.disk(x + i, y + j - 1, r - 1, r - 2, 0x62587a);
            self.disk(x + i - 1, y + j - 3, r - 2, r - 4, 0x9187a1);
            self.rect(x + i - r + 3, y + j - r + 2, r, 2, 0xc7b5b5);
        }
        for (a, b) in [(-5, -7), (0, -10), (5, -6)] {
            self.disk(x + a, y + b - 5, 3, 5, 0x155267);
            self.disk(x + a, y + b - 6, 2, 4, 0x37c4cc);
            self.rect(x + a - 1, y + b - 8, 1, 5, 0xc6ffec);
        }
    }
}
