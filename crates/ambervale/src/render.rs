use crate::{art::*, *};
use Kind::*;
pub struct View {
    pub ground: Paint,
    pub scene: Paint,
    pub icons: Paint,
    pub map: Paint,
    pub cam: P,
}
impl View {
    pub fn new() -> Self {
        let ground = Paint::floor();
        let mut icons = Paint::new(32 * 28, 40);
        for i in 0..28 {
            icons.icon(16 + i as i32 * 32, 19, i)
        }
        let mut map = Paint::new(400, 300);
        for y in 0..300 {
            for x in 0..400 {
                map.dot(
                    x,
                    y,
                    ground.v[((y * 4 + HEIGHT / 2 - 600) * TILE + x * 4 + TILE / 2 - 800) as usize],
                )
            }
        }
        for img in [&mut icons, &mut map] {
            for v in &mut img.v {
                if *v != 0 {
                    *v = rgba(*v)
                }
            }
        }
        Self {
            ground,
            icons,
            map,
            scene: Paint::default(),
            cam: SPAWN,
        }
    }
    pub fn draw(&mut self, g: &Game, w: i32, h: i32) {
        let t = g.fx.frame;
        let c = &mut self.scene;
        if w != c.w || h != c.h {
            *c = Paint::new(w, h)
        }
        let jolt = if g.fx.shake > 0 {
            rand(t, 17, 5) - 2
        } else {
            0
        };
        let left = g.p.0.round() as i32 - w / 2 + jolt;
        let top = g.p.1.round() as i32 - h / 2;
        self.cam = P(left as f32, top as f32);
        let xy = |p: P| (p.0.round() as i32 - left, p.1.round() as i32 - top);
        for y in 0..h {
            let a = ((top + y + HEIGHT / 2) * TILE + left + TILE / 2) as usize;
            c.v[(y * w) as usize..((y + 1) * w) as usize]
                .copy_from_slice(&self.ground.v[a..a + w as usize]);
        }
        for j in 0..h / 5 + 3 {
            for i in 0..w / 13 + 3 {
                let u = left.div_euclid(13) + i;
                let v = top.div_euclid(5) + j;
                let x = u * 13 + rand(u, v, 8);
                let y = v * 5 + rand(v, u, 4);
                if water(x, y) && !((x - river(y)).abs() < 50 && bridge(y + 6)) {
                    let a = x - left;
                    let b = y - top;
                    if rand(u, v, 23) == 1 {
                        c.disk(a, b, 4, 2, 0x299067);
                        c.rect(a - 2, b - 1, 6, 1, 0x84cf52);
                        c.flower(a, b, 2)
                    } else if (t / 8 + rand(u, v, 17)) % 8 < 3 {
                        c.rect(a + t / 8 % 3, b, rand(u, v, 6) + 1, 1, 0xb1f3e4)
                    }
                }
            }
        }
        for a in &g.plots {
            let (x, y) = xy(a.p);
            let soil = if a.wet { 0x874533 } else { 0xb96937 };
            c.boxy(x - 11, y - 10, 23, 22, soil, 0x793f2d);
            c.rect(x - 9, y - 9, 19, 1, 0xdd9351);
            for j in 0..3 {
                c.rect(x - 8, y - 6 + j * 6, 16, 3, mix(soil, 0xffbc66, 67));
                c.rect(x - 7, y - 3 + j * 6, 14, 1, 0x733e31);
            }
            for i in 0..11 {
                c.dot(x + rand(i, x, 18) - 9, y + rand(y, i, 16) - 8, 0x6b3e2c)
            }
        }
        let mut draw = vec![];
        let mut lights = vec![];
        for (i, o) in g.objs.iter().enumerate() {
            let (x, y) = xy(o.p);
            if x < -65 || x > w + 65 || y < -10 || y > h + 139 {
                continue;
            }
            let (a, b) = o.size();
            let w = match o.kind {
                Oak | Maple | Pine if o.active() => 24,
                Berry => 15,
                _ => (a as i32 + 3).max(7),
            };
            c.shadow(x + 3, y, w, (b as i32 / 3).max(w / 4).max(3));
            draw.push((y, 0, i));
            match o.kind {
                House => lights.extend([(x - 29, y - 18), (x + 29, y - 18), (x, y - 47)]),
                Lamp | Post => lights.push((x + 9, y - 18)),
                Fire => lights.push((x, y - 9)),
                _ => {}
            }
        }
        for (i, a) in g.plots.iter().enumerate() {
            let (_, y) = xy(a.p);
            if a.seed.is_some() {
                draw.push((y + 4, 1, i))
            }
        }
        for (i, m) in g.mobs.iter().enumerate() {
            if !m.alive() {
                continue;
            }
            let (x, y) = xy(m.p);
            if x < -70 || x > w + 70 || y < -60 || y > h + 80 {
                continue;
            }
            c.shadow(x, y, 13, 4);
            draw.push((y, 2, i));
            if m.attack > 0 {
                let (u, v) = xy(m.aim);
                let r = m.reach() as i32;
                c.glow(u, v, r, 0xff2921, 105);
                for a in 0..150 {
                    let d = a as f32 * 0.04189;
                    c.rect(
                        u + (d.cos() * r as f32) as i32,
                        v + (d.sin() * r as f32) as i32,
                        2,
                        2,
                        if t % 6 < 3 { 0xff5644 } else { 0xffb574 },
                    );
                }
            }
        }
        let (px, py) = xy(g.p);
        c.shadow(px, py, 11, 4);
        if let Some(p) = g.fx.focus {
            let (x, y) = xy(p);
            c.disk(x, y, 5, 3, CREAM);
            c.disk(x, y, 3, 2, 0x85c64d);
            for a in g.fx.route.iter().step_by(3) {
                let (x, y) = xy(*a);
                c.rect(x, y, 2, 2, CREAM)
            }
        }
        draw.push((py, 3, 0));
        draw.sort_unstable();
        let mut redraw = false;
        for (y, kind, i) in draw {
            match kind {
                0 => {
                    let o = g.objs[i];
                    let (x, _) = xy(o.p);
                    c.object(x, y, o, i as i32, g);
                    if y >= py
                        && y - py < 71
                        && (x - px).abs() < if o.kind == House { 60 } else { 30 }
                    {
                        redraw = true
                    }
                }
                1 => {
                    let a = &g.plots[i];
                    let (x, y) = xy(a.p);
                    let idx = a.seed.unwrap();
                    c.shadow(x, y + 4, 8, 3);
                    if a.ripe() {
                        c.fruit(x, y, idx);
                        if (t / 4 + i as i32 * 7) % 23 < 6 {
                            c.gleam(x + 6, y - 10, 2, CREAM)
                        }
                    } else if a.growth > GROW[idx] / 3 {
                        c.sprout(x, y + 1);
                        c.sprout(x - 3, y + 4)
                    } else if a.wet {
                        c.sprout(x, y + 3)
                    } else {
                        c.disk(x, y, 3, 2, LIGHT);
                        c.dot(x, y, WOOD);
                        c.disk(x + 5, y - 7, 2, 3, SKY)
                    }
                }
                2 => {
                    let m = &g.mobs[i];
                    let (x, _) = xy(m.p);
                    c.enemy(x, y, m, t)
                }
                _ => c.hero(
                    px,
                    py + if g.fx.action > 0 { 2 } else { 0 },
                    g.face,
                    g.fx.walk,
                    t,
                ),
            }
        }
        if redraw {
            c.hero(px, py, g.face, g.fx.walk, t)
        }
        if g.fx.invul > 0 && t % 5 < 3 {
            c.glow(px, py - 15, 24, 0xff9775, 117)
        }
        if g.fx.swing > 0 {
            let a = g.face.1.atan2(g.face.0) + (6 - g.fx.swing) as f32 * 0.21;
            for i in 0..32 {
                let d = a - 0.034 * i as f32;
                let r = 38. - i as f32 / 8.;
                c.disk(
                    px + (d.cos() * r) as i32,
                    py - 11 + (d.sin() * r) as i32,
                    if i < 10 { 2 } else { 1 },
                    1,
                    if i < 12 { CREAM } else { LIGHT },
                );
            }
            let x = px + (a.cos() * 35.) as i32;
            let y = py - 11 + (a.sin() * 35.) as i32;
            for i in -1..=1 {
                c.line(
                    px + i,
                    py - 11,
                    x + i,
                    y,
                    if i == 0 { CREAM } else { 0x74c2c5 },
                )
            }
            c.gleam(x, y, 3, CREAM);
        }
        if g.fx.fishing > 0 {
            let (x, y) = xy(g.fx.bobber);
            let k = (x - px).signum();
            c.line(px, py - 12, px + k * 17, py - 34, WOOD);
            c.line(px + k * 17, py - 34, x, y - 2, CREAM);
            c.disk(x, y, 3, 2, RED);
            c.rect(x - 2, y - 2, 5, 2, CREAM);
            if g.fx.fishing <= 61 {
                c.rect(x - 1, y - 18, 3, 8, LIGHT);
                c.rect(x - 1, y - 8, 3, 3, LIGHT)
            }
        }
        for (i, (p, life, col)) in g.fx.particles.iter().enumerate() {
            let (x, y) = xy(*p);
            let a = i as f32 * 2.4;
            let r = (29 - life) as f32;
            c.rect(
                x + (r * a.cos()) as i32,
                y - 8 + (r * a.sin()) as i32 - (r * 0.5) as i32,
                2,
                2,
                *col,
            );
        }
        let tm = g.time as i32;
        let dark = ((tm - 3070).min(6870 - tm).clamp(0, 650) / 4) as u32;
        if dark > 0 || g.rain() {
            for v in &mut c.v {
                *v = mix(
                    *v,
                    0x141643,
                    (dark + if g.rain() { 38 } else { 0 }).min(170),
                )
            }
            if dark > 0 {
                for (x, y) in lights {
                    c.glow(x, y, 42, 0xffb93c, dark * 3 / 4);
                    c.glow(x, y, 13, CREAM, dark)
                }
                c.glow(px, py - 12, 60, 0xffc461, dark / 2);
            }
        }
        for i in 0..if g.rain() { 190 } else { 37 } {
            let x = (rand(i, 77, w) + t / if g.rain() { 1 } else { 5 }) % w;
            let y = (rand(i, 17, h)
                + t * if g.rain() { 5 } else { 1 } / if g.rain() { 1 } else { 7 })
                % h;
            if g.rain() {
                c.line(x, y, x + 2, y + 6, 0x9ebfc7)
            } else if g.night() {
                c.glow(x, y, 5, 0xffe240, 144);
                c.rect(x, y, 2, 2, 0xfbf98f)
            } else if i % 5 == 0 {
                let x = x + ((t as f32 / 19. + i as f32).sin() * 10.) as i32;
                c.rect(x - 2, y, 2, 2, 0xffffb7);
                c.rect(x + 1, y - (t / 4) % 2, 2, 2, 0xfff8bb);
                c.dot(x, y, WOOD)
            } else {
                c.dot(x, y, 0xffef9a)
            }
        }
        for v in &mut c.v {
            *v = rgba(*v)
        }
    }
}
fn rgba(c: u32) -> u32 {
    0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16)
}
impl Default for View {
    fn default() -> Self {
        Self::new()
    }
}
