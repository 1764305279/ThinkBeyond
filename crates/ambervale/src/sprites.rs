use crate::{art::*, *};
use Kind::*;
impl Paint {
    pub fn hero(&mut self, x: i32, y: i32, f: P, walk: i32, t: i32) {
        let step = match (walk / 4) % 4 {
            1 => 1,
            3 => -1,
            _ => 0,
        };
        let b = if f.0.abs() > 0.5 {
            f.0.signum() as i32
        } else {
            0
        };
        let back = f.1 < -0.6;
        for s in [-1, 1] {
            let h = y - 2 + step * s;
            self.boxy(x + 4 * s - 3, h - 6, 6, 8, 0x3c5772, DARK);
            self.boxy(x + 4 * s - 3, h - 2, 7, 5, 0x884735, DARK);
            self.rect(x + 4 * s - 2, h - 1, 3, 1, TAN);
        }
        let y = y - step.abs();
        self.boxy(x - 6, y - 15, 13, 12, 0x346e93, DARK);
        self.rect(x - 4, y - 13, 6, 7, 0x57b7c2);
        self.rect(x - 6, y - 7, 13, 2, WOOD);
        self.rect(x - 1, y - 7, 3, 2, LIGHT);
        for s in [-1, 1] {
            let ty = y - 13 + step * s;
            self.boxy(x + 7 * s - 2, ty, 6, 8, CREAM, DARK);
            self.boxy(x + 7 * s - 2, ty + 4, 6, 5, 0xffb678, DARK);
        }
        self.boxy(x - 7, y - 16, 16, 5, RED, DARK);
        self.rect(x - 6, y - 14, 12, 1, 0xff8240);
        self.line(x - 6, y - 13, x - 13, y - 10 + step, DARK);
        self.line(x - 6, y - 14, x - 13, y - 11 + step, RED);
        self.line(x - 6, y - 15, x - 12, y - 12 + step, RED);
        if back {
            self.boxy(x - 6, y - 15, 13, 10, BARK, DARK);
            self.boxy(x - 5, y - 14, 11, 5, TAN, WOOD);
            self.rect(x - 1, y - 11, 3, 3, LIGHT)
        }
        self.disk(x, y - 21, 10, 8, DARK);
        self.rect(x - 9, y - 25, 19, 10, DARK);
        self.disk(x, y - 21, 9, 7, 0x853d24);
        if !back {
            let a = x + b * 2;
            self.disk(a, y - 20, 7, 5, 0xffc180);
            self.rect(a - 6, y - 23, 13, 6, 0xffd69a);
            for i in [-4, 3] {
                let k = a + i + b;
                self.rect(k, y - 21, 2, if t % 123 < 3 { 1 } else { 4 }, DARK);
                self.dot(k, y - 21, 0x543334);
                self.rect(a + i + i.signum(), y - 17, 2, 1, 0xf18561);
            }
            self.rect(a, y - 16, 2, 1, 0x874334);
            for (i, h) in [(-8, 5), (-6, 3), (-3, 2), (-1, 3), (2, 1), (5, 2), (7, 4)] {
                self.rect(a + i, y - 25, 2, h, 0x843b23);
                self.dot(a + i, y - 26 + h, 0xb2562e);
            }
        }
        self.disk(x, y - 26, 15, 4, DARK);
        self.disk(x, y - 27, 14, 3, 0xd48637);
        self.disk(x, y - 28, 14, 3, 0xffd861);
        self.rect(x - 11, y - 27, 22, 1, 0xffec9a);
        self.disk(x, y - 31, 10, 6, DARK);
        self.rect(x - 10, y - 32, 21, 5, DARK);
        self.disk(x, y - 31, 9, 5, TAN);
        self.rect(x - 9, y - 32, 19, 4, TAN);
        self.disk(x - 1, y - 33, 8, 3, LIGHT);
        self.rect(x - 6, y - 35, 9, 2, 0xffef95);
        self.rect(x - 9, y - 30, 19, 3, 0xb22f29);
        self.rect(x - 8, y - 30, 13, 2, RED);
        self.rect(x + 5, y - 31, 3, 2, 0x832d26);
        self.line(x + 6, y - 31, x + 12, y - 36, 0x38673e);
        self.rect(x + 9, y - 35, 4, 2, 0x7eb332);
        self.gleam(x + 8, y - 32, 2, CREAM);
        self.dot(x + 8, y - 32, 0xff9b28);
    }
    pub fn chicken(&mut self, x: i32, y: i32, t: i32) {
        let b = if t % 117 < 25 { 3 } else { 0 };
        for i in [-3, 3] {
            self.rect(x + i, y - 4, 1, 5, BARK);
            self.rect(x + i - 1, y, 3, 1, TAN)
        }
        self.disk(x - 6, y - 9, 3, 4, WOOD);
        self.disk(x - 6, y - 10, 2, 3, CREAM);
        self.disk(x, y - 7, 8, 5, WOOD);
        self.disk(x, y - 7, 7, 4, 0xf6c981);
        self.disk(x - 1, y - 8, 6, 3, 0xfffbe4);
        self.disk(x - 2, y - 7, 4, 2, 0xffe7b1);
        self.disk(x + 5, y - 11 + b, 5, 5, WOOD);
        self.disk(x + 5, y - 11 + b, 4, 4, CREAM);
        self.rect(x + 3, y - 17 + b, 5, 3, RED);
        self.rect(x + 4, y - 18 + b, 2, 2, RED);
        self.rect(x + 6, y - 12 + b, 2, 2, DARK);
        self.rect(x + 9, y - 10 + b, 3, 2, 0xff9433);
        self.rect(x + 7, y - 7 + b, 2, 3, RED)
    }
    pub fn fruit(&mut self, x: i32, y: i32, k: usize) {
        match k {
            0 => {
                self.disk(x, y, 6, 5, 0x723435);
                self.disk(x, y, 5, 4, 0xe73a38);
                self.disk(x - 1, y - 1, 4, 3, 0xff5741);
                self.rect(x - 3, y - 2, 3, 2, 0xffb185);
                self.rect(x - 1, y + 3, 3, 2, CREAM);
                self.line(x, y + 5, x - 2, y + 7, CREAM);
            }
            1 => {
                self.disk(x, y, 9, 6, 0x7f4029);
                for i in [-5, 5, 0] {
                    self.disk(x + i, y, 3, 5, 0xe46624);
                    self.disk(x + i - 1, y - 1, 2, 4, 0xffab24);
                    self.rect(x + i - 1, y - 4, 2, 2, LIGHT);
                }
            }
            _ => {
                self.disk(x, y, 9, 6, GREEN);
                self.disk(x, y - 2, 8, 6, 0x5ca93b);
                for (i, j) in [(-5, -2), (1, -4), (5, 1), (-2, 2)] {
                    self.disk(x + i, y + j, 3, 3, 0x433765);
                    self.disk(x + i, y + j - 1, 2, 2, 0x6b6ce2);
                    self.dot(x + i - 1, y + j - 2, 0xe6dfff);
                }
            }
        }
        self.sprout(x, y - 4);
    }
    pub fn sprout(&mut self, x: i32, y: i32) {
        self.rect(x, y - 6, 2, 7, GREEN);
        for i in [-1, 1] {
            self.disk(x + 3 * i, y - 3, 3, 2, GREEN);
            self.disk(x + 4 * i, y - 4, 2, 2, 0x7dbb35);
            self.rect(x + 3 * i, y - 5, 2, 1, 0xd8ed5a)
        }
        self.disk(x, y - 6, 2, 3, GREEN);
        self.rect(x - 1, y - 8, 2, 4, 0x96d942);
    }
    pub fn enemy(&mut self, x: i32, y: i32, m: &Mob, t: i32) {
        let b = (t as f32 * 0.18).sin() * 2.;
        let h = y - b.round() as i32;
        let col = if m.hit > 1 {
            0xffe0da
        } else {
            [0x65d588, 0x9487bf, 0x9952a5, 0x553658][m.ty]
        };
        match m.ty {
            0 => {
                self.disk(x, h - 8, 12, 10, DARK);
                self.disk(x, h - 8, 11, 9, 0x218e6b);
                self.disk(x - 1, h - 10, 9, 7, col);
                self.disk(x - 4, h - 13, 3, 2, 0xc6ff9a);
                self.sprout(x, h - 17)
            }
            1 => {
                self.rock(x, h);
                self.disk(x, h - 9, 12, 8, DARK);
                self.disk(x, h - 10, 11, 6, col);
                for i in [-10, -4, 2, 8] {
                    self.disk(x + i, h - 15, 3, 5, DARK);
                    self.disk(x + i, h - 16, 2, 4, 0x8d72bc)
                }
            }
            2 => {
                for i in [-1, 1] {
                    let a = (b * 3.) as i32;
                    for n in 4..20 {
                        self.line(
                            x + i * n,
                            h - 14 - a + (n - 12).abs() / 2,
                            x + i * n,
                            h - 6 - a - (n % 5),
                            0x472759,
                        );
                    }
                }
                self.disk(x, h - 11, 9, 8, DARK);
                self.disk(x, h - 11, 8, 7, col);
                for i in [-6, 6] {
                    self.disk(x + i, h - 17, 2, 5, 0x673052)
                }
            }
            _ => {
                for i in [-1, 1] {
                    for j in -2..=2 {
                        self.line(x + i * 7 + j, h - 29, x + i * 26 + j, h - 48, LIGHT);
                        self.line(x + i * 19 + j, h - 42, x + i * 17 + j, h - 57, 0xffb540);
                        self.line(x + i * 24 + j, h - 46, x + i * 33 + j, h - 48, LIGHT);
                    }
                    self.disk(x + i * 13, h - 8, 5, 10, DARK);
                }
                self.disk(x, h - 19, 24, 19, DARK);
                self.disk(x, h - 20, 22, 17, col);
                self.disk(x, h - 24, 16, 15, 0x321e4c);
                for i in [-1, 1] {
                    self.line(x + i * 13, h - 28, x + i * 4, h - 18, 0xff6250);
                    self.disk(x + i * 8, h - 22, 3, 2, 0xffb32c);
                }
                self.gleam(x, h - 32, 4, SKY);
            }
        }
        if m.ty != 3 {
            for i in [-5, 4] {
                self.rect(x + i, h - 11, 3, 5, DARK);
                self.rect(x + i + 1, h - 10, 1, 2, 0xffda82)
            }
            self.rect(x - 1, h - 6, 3, 1, DARK)
        }
        let w = if m.ty == 3 { 64 } else { 26 };
        let top = if m.ty == 3 { h - 65 } else { h - 32 };
        self.rect(x - w / 2 - 1, top, w + 2, 4, DARK);
        self.rect(x - w / 2, top + 1, w * m.hp / m.max, 2, 0xff6153)
    }
    pub fn object(&mut self, x: i32, y: i32, o: Obj, n: i32, g: &Game) {
        let t = g.fx.frame;
        if !o.active() && matches!(o.kind, Oak | Pine | Maple | Rock) {
            self.post(x, y, 3);
            return;
        }
        match o.kind {
            House => self.house(x, y, t),
            Oak | Maple | Pine => self.tree(x, y, o.kind, n),
            Stall => self.stall(x, y),
            Lamp | Post => self.lamp(x, y),
            Berry => self.bush(x, y, o.active()),
            Rock => self.rock(x, y),
            Fence => {
                for j in [-11, -5] {
                    self.boxy(x - 10, y + j, 21, 5, BARK, DARK);
                    self.rect(x - 9, y + j + 1, 19, 1, TAN)
                }
                self.post(x - 7, y, 14);
                self.dot(x - 7, y - 7, DARK);
            }
            Sign => {
                self.post(x, y, 20);
                for j in [0, 1] {
                    self.boxy(x - 13 + j * 4, y + j * 8 - 22, 24, 8, TAN, DARK);
                    self.rect(x - 11 + j * 4, y + j * 8 - 21, 20, 1, LIGHT);
                }
                self.line(x - 6, y - 18, x + 4, y - 18, WOOD);
                self.line(x + 4, y - 18, x + 1, y - 20, WOOD);
                self.line(x - 2, y - 10, x + 8, y - 10, WOOD);
                self.line(x - 2, y - 10, x + 1, y - 8, WOOD);
            }
            Chest => {
                self.boxy(x - 10, y - 13, 21, 14, BARK, DARK);
                self.boxy(
                    x - 10,
                    y - 16,
                    21,
                    9,
                    if o.active() { TAN } else { WOOD },
                    DARK,
                );
                self.boxy(x - 3, y - 10, 7, 6, LIGHT, DARK);
                if o.active() {
                    self.gleam(x, y - 20, 3, CREAM)
                }
            }
            Well => {
                self.disk(x, y - 5, 14, 7, DARK);
                self.rect(x - 14, y - 12, 29, 9, 0x917a71);
                for i in 0..6 {
                    self.boxy(x - 14 + i * 5, y - 9, 6, 7, 0xbfa690, 0x75554d)
                }
                self.disk(x, y - 12, 14, 5, DARK);
                self.disk(x, y - 12, 13, 4, 0xeccea2);
                self.disk(x, y - 12, 10, 3, 0x345563);
                for i in [-10, 10] {
                    self.post(x + i, y - 10, 16)
                }
                self.boxy(x - 14, y - 25, 29, 4, TAN, DARK);
                self.rect(x, y - 22, 1, 8, WOOD);
                self.boxy(x - 4, y - 18, 9, 6, TAN, DARK);
            }
            Hen => {
                self.chicken(x, y, t);
                self.chicken(x - 24, y - 7, t + 34)
            }
            Fire => {
                self.disk(x, y - 3, 12, 5, DARK);
                self.disk(x, y - 4, 10, 4, BARK);
                for i in -2..=2 {
                    let h = rand(t / 4, i, 7);
                    self.disk(x + i * 3, y - 7, 3, 6 + h, RED);
                    self.disk(x + i * 2, y - 5, 2, 4 + h, LIGHT);
                }
                self.glow(x, y - 8, 25, 0xffbf33, 78);
            }
            Beacon => {
                for i in 0..3 {
                    self.boxy(x - 24 + i * 4, y - i * 7 - 7, 49 - i * 8, 9, 0x6e7782, DARK);
                    self.rect(x - 22 + i * 4, y - i * 7 - 6, 45 - i * 8, 2, 0xc6c6ac);
                }
                for i in [-1, 1] {
                    self.boxy(x + i * 15 - 5, y - 39, 11, 25, 0x806488, DARK);
                    self.rect(x + i * 15 - 3, y - 37, 4, 21, 0xb49c98)
                }
                let c = if g.quests >= 3 { SKY } else { 0x978196 };
                let h = y - 38 + ((t as f32 / 16.).sin() * 3.) as i32;
                for j in -14i32..=14 {
                    let r = (14 - j.abs()) * 2 / 3;
                    self.rect(x - r, h + j, 2 * r + 1, 1, c);
                    self.rect(x - r, h + j, r, 1, mix(c, DARK, 80));
                }
                if g.quests >= 3 {
                    self.glow(x, h, 45, SKY, 120);
                    self.gleam(x + 2, h - 5, 4, CREAM)
                }
            }
        }
    }
    pub fn icon(&mut self, x: i32, y: i32, k: usize) {
        match k {
            0 | 1 | 4 | 5 => {
                let (a, b) = if k == 0 {
                    (x - 9, y + 9)
                } else {
                    (x - 9, y + 10)
                };
                for j in -2i32..=2 {
                    self.line(
                        a + j,
                        b,
                        x + 7 + j,
                        y - 8,
                        if j.abs() == 2 { DARK } else { BARK },
                    );
                }
                if k == 0 {
                    for j in -4i32..=4 {
                        self.line(
                            x + j - 3,
                            y + 3,
                            x + 9 + j / 3,
                            y - 10,
                            if j.abs() == 4 {
                                DARK
                            } else if j >= 0 {
                                0x7ea8c8
                            } else {
                                0xe5fbff
                            },
                        );
                    }
                    self.line(x - 10, y, x, y + 10, DARK);
                    self.line(x - 9, y - 1, x + 1, y + 9, TAN);
                    self.line(x - 8, y - 2, x + 2, y + 8, LIGHT);
                    self.disk(x - 4, y + 4, 2, 2, DARK);
                    self.disk(x - 4, y + 4, 1, 1, SKY);
                } else if k == 5 {
                    self.line(x + 6, y - 9, x + 10, y - 5, DARK);
                    self.line(x + 10, y - 5, x + 9, y + 6, DARK);
                    self.disk(x + 9, y + 6, 2, 3, RED);
                    self.rect(x + 7, y + 5, 5, 2, CREAM)
                } else {
                    for i in 0..10 {
                        let a = x - 2 + i;
                        let b = y - 10 + i;
                        self.line(
                            a,
                            b,
                            a + if k == 4 { 5 } else { -6 },
                            b + if k == 4 { 0 } else { 6 },
                            if i == 0 || i == 9 {
                                DARK
                            } else if i < 4 {
                                0xe4faff
                            } else {
                                0x8198b1
                            },
                        )
                    }
                }
            }
            2 | 8..=10 => {
                self.boxy(x - 8, y - 8, 17, 19, 0xcf783c, DARK);
                self.rect(x - 7, y - 6, 15, 10, LIGHT);
                self.boxy(x - 8, y - 11, 17, 5, TAN, DARK);
                self.sprout(x, y + 4);
                self.disk(
                    x + 4,
                    y + 4,
                    3,
                    3,
                    if k == 10 {
                        0x876bea
                    } else if k == 9 {
                        0xff9820
                    } else {
                        RED
                    },
                )
            }
            3 => {
                self.boxy(x + 2, y - 6, 10, 12, 0x528db8, DARK);
                self.boxy(x + 4, y - 4, 6, 8, LIGHT, DARK);
                for i in -2..=3 {
                    self.line(
                        x - 5,
                        y + i + 3,
                        x - 12,
                        y + i - 4,
                        if i == 3 || i == -2 { DARK } else { 0x599fca },
                    )
                }
                self.boxy(x - 8, y - 4, 16, 13, 0x4281ae, DARK);
                self.rect(x - 6, y - 2, 9, 9, 0x65bee3);
                self.rect(x - 5, y - 1, 3, 6, 0xb0f1ff);
                self.boxy(x - 9, y - 6, 18, 4, SKY, DARK);
                self.boxy(x - 5, y - 11, 11, 7, 0x7cbee0, DARK);
                self.rect(x - 3, y - 9, 7, 3, LIGHT);
            }
            6 | 19 => {
                self.disk(x, y + 3, 10, 7, DARK);
                self.disk(x, y + 3, 9, 6, 0xa8472e);
                self.disk(x, y, 10, 5, CREAM);
                self.disk(x, y, 8, 4, 0xf99430);
                self.rect(x + 1, y - 2, 3, 3, GREEN);
                self.rect(x - 5, y - 1, 4, 2, RED);
                for i in [-3, 3] {
                    self.line(x + i, y - 6, x + i + 2, y - 10, CREAM)
                }
            }
            7 => {
                self.boxy(x - 4, y - 11, 9, 8, TAN, DARK);
                self.boxy(x - 7, y - 6, 15, 16, LIGHT, DARK);
                self.boxy(x - 8, y - 8, 17, 5, BARK, DARK);
                self.boxy(x - 8, y + 7, 17, 4, BARK, DARK);
                self.disk(x, y + 2, 3, 4, 0xff9132);
                self.gleam(x, y + 2, 2, CREAM);
            }
            11..=13 => self.fruit(x, y + 3, k - 11),
            14 => {
                for i in [-3, 3] {
                    self.boxy(x - 10, y + i - 3, 18, 8, BARK, DARK);
                    self.disk(x + 7, y + i, 4, 4, DARK);
                    self.disk(x + 7, y + i, 3, 3, LIGHT);
                    self.dot(x + 7, y + i, BARK)
                }
            }
            15 => self.rock(x, y + 10),
            16 => {
                self.disk(x, y, 8, 9, 0xeb8635);
                self.disk(x, y, 6, 7, 0xffd441);
                self.gleam(x, y - 2, 4, CREAM);
            }
            17 => {
                self.disk(x, y, 7, 7, DARK);
                self.disk(x, y, 6, 6, 0xd83557);
                self.sprout(x, y - 3)
            }
            18 => {
                self.disk(x, y, 9, 6, DARK);
                self.disk(x, y - 1, 8, 5, 0x59bde1);
                self.disk(x - 3, y - 2, 2, 2, DARK);
                self.line(x + 4, y, x + 10, y - 5, 0x4782bc);
                self.line(x + 4, y, x + 10, y + 5, 0x4782bc)
            }
            20 => {
                self.disk(x, y, 7, 9, BARK);
                self.disk(x, y - 1, 6, 8, CREAM)
            }
            21 => self.hero(x, y + 19, P(0., 1.), 0, 8),
            22 => {
                self.boxy(x - 5, y - 12, 11, 7, BARK, DARK);
                self.boxy(x - 10, y - 8, 21, 20, 0xbe5c2e, DARK);
                self.boxy(x - 9, y - 9, 19, 10, TAN, DARK);
                self.rect(x - 7, y - 7, 15, 2, LIGHT);
                self.boxy(x - 6, y + 2, 13, 8, TAN, DARK);
                self.boxy(x - 2, y - 2, 5, 6, LIGHT, DARK)
            }
            23 => {
                self.disk(x, y, 10, 10, WOOD);
                self.disk(x, y, 9, 9, 0xf09f21);
                self.disk(x - 1, y - 1, 7, 7, 0xffdb38);
                self.disk(x, y, 5, 5, 0xe88921);
                self.rect(x - 1, y - 4, 3, 9, LIGHT);
                self.gleam(x - 5, y - 5, 2, CREAM)
            }
            24 => {
                for i in -1..=1 {
                    let a = x + i * 7;
                    self.boxy(
                        a - 4,
                        y - 8 - i.abs() * 2,
                        9,
                        19,
                        if i == 0 { 0xe2ae62 } else { LIGHT },
                        DARK,
                    );
                    self.line(a - 3, y + 5, a + 2, y - 1, GREEN);
                }
                self.disk(x + 4, y - 4, 4, 4, RED);
                self.disk(x + 4, y - 5, 2, 2, CREAM)
            }
            25 => {
                for i in 0..8 {
                    let a = i as f32 * std::f32::consts::FRAC_PI_4;
                    self.disk(
                        x + (a.cos() * 9.) as i32,
                        y + (a.sin() * 9.) as i32,
                        2,
                        2,
                        0xf99a26,
                    );
                }
                self.disk(x, y, 7, 7, 0xda6331);
                self.disk(x, y, 6, 6, 0xffcf2d);
                self.disk(x - 2, y - 2, 3, 3, 0xffec75)
            }
            26 => {
                self.boxy(x - 9, y - 10, 19, 21, 0x914333, DARK);
                self.boxy(x - 7, y - 9, 17, 17, LIGHT, WOOD);
                self.rect(x - 5, y - 6, 11, 2, WOOD);
                self.rect(x - 5, y - 2, 8, 1, WOOD);
                self.rect(x - 5, y + 1, 10, 1, WOOD);
                self.rect(x + 2, y + 4, 4, 7, RED)
            }
            _ => {
                self.disk(x - 4, y - 1, 6, 7, RED);
                self.disk(x + 4, y - 1, 6, 7, RED);
                for i in 0..9 {
                    self.rect(x - 8 + i, y + 2 + i, 17 - i * 2, 1, RED)
                }
                self.rect(x - 6, y - 5, 4, 2, 0xffb5a2)
            }
        }
    }
}
