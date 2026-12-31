//! Rigid scene graph, chase camera and shader program. The browser is only a
//! WebGL command sink: transforms, animation and visibility are produced here.
use super::assets::Models;
use super::game::{Mode, Run, WIDTH};
use std::f32::consts::{FRAC_PI_2, PI, TAU};

pub const VERT: &str = r#"#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 color;
uniform mat4 world;
uniform vec4 eye, lens, tint;
out vec3 N, C, V;
out float fog;
out vec2 local;
void main(){
    vec3 p=(world*vec4(pos+normal*(tint.w>1.5?.016:0.),1.)).xyz-eye.xyz;
    float s=sin(eye.w),c=cos(eye.w);
    float d=-p.z*c-p.y*s;
    vec2 xy=vec2(p.x,p.y*c-p.z*s);
    gl_Position=vec4(lens.xy*xy+lens.zw*d,1.002*d-.18,d);
    N=mat3(world)*normal;
    C=pow(color.rgb,vec3(.4545))*tint.rgb;
    V=-p; local=pos.xz;
    fog=smoothstep(10.,57.,d);
}"#;

pub const FRAG: &str = r#"#version 300 es
precision highp float;
uniform vec4 tint;
in vec3 N,C,V;
in float fog;
in vec2 local;
out vec4 pixel;
void main(){
    vec3 n=normalize(N),v=normalize(V);
    vec3 l=normalize(vec3(-.55,.87,.51));
    float wrap=dot(n,l)*.5+.5;
    float rim=pow(1.-max(dot(n,v),0.),3.);
    float gloss=pow(max(dot(n,normalize(l+v)),0.),36.);
    vec3 col=C*mix(vec3(.68,.6,.79),vec3(1.075,1.057,1.03),wrap);
    col+=vec3(.22,.21,.15)*gloss+rim*vec3(.21,.17,.23)*(.65+.35*n.y);
    col+=vec3(.14,.11,.15)*max(0.,dot(n,normalize(vec3(1.,.6,-.6))));
    if(tint.w>1.5){
        pixel=vec4(.21,.125,.28,1.);
    }else if(tint.w<0.){
        pixel=vec4(.125,.075,.29,-tint.w*(1.-smoothstep(.44,1.,length(local))));
    }else{
        pixel=vec4(mix(col,vec3(.91,.98,1.),fog*.96),tint.w);
    }
}"#;

type V = [f32; 3];
const ZERO: V = [0.; 3];
const ONE: V = [1.; 3];
const WHITE: u32 = 0xffffff;

#[derive(Clone, Copy)]
struct Pose([f32; 16]);
impl Pose {
    fn place(p: V, r: V, s: V) -> Self {
        let (a, b) = r[0].sin_cos();
        let (c, d) = r[1].sin_cos();
        let (e, f) = r[2].sin_cos();
        Self([
            (d * f + c * a * e) * s[0],
            b * e * s[0],
            (d * a * e - c * f) * s[0],
            0.,
            (c * a * f - d * e) * s[1],
            b * f * s[1],
            (c * e + d * a * f) * s[1],
            0.,
            c * b * s[2],
            -a * s[2],
            d * b * s[2],
            0.,
            p[0],
            p[1],
            p[2],
            1.,
        ])
    }
    fn at(self, p: V, r: V, s: V) -> Self {
        let m = Self::place(p, r, s).0;
        let mut out = [0.; 16];
        for i in 0..4 {
            for j in 0..4 {
                out[4 * i + j] = (0..4).map(|k| self.0[4 * k + j] * m[4 * i + k]).sum();
            }
        }
        Self(out)
    }
}

pub struct Frame<'a> {
    meshes: &'a Models,
    pub commands: Vec<f32>,
}

impl<'a> Frame<'a> {
    fn submit(&mut self, name: &str, pose: Pose, color: u32, alpha: f32) {
        let m = self.meshes[name];
        self.commands.extend(m.attrs.map(|v| v as f32));
        self.commands.push(m.count as f32);
        self.commands.extend(pose.0);
        self.commands.extend([
            ((color >> 16) & 255) as f32 / 255.,
            ((color >> 8) & 255) as f32 / 255.,
            (color & 255) as f32 / 255.,
            alpha,
        ]);
    }
    fn put(&mut self, name: &str, pose: Pose) {
        self.submit(name, pose, WHITE, 1.);
    }
    fn prop(&mut self, name: &str, p: V, r: V, s: f32) {
        self.put(name, Pose::place(p, r, [s; 3]));
    }
    fn tile(&mut self, p: V, s: V, c: u32) {
        self.submit("tile", Pose::place(p, ZERO, s), c, 1.);
    }
    fn shadow(&mut self, p: V, w: f32, d: f32) {
        self.submit("shadow", Pose::place(p, ZERO, [w, 0.28, d]), WHITE, -0.33);
    }
    fn party(&mut self, t: f32, level: usize, lobby: bool, dist: f32) {
        let sign = ["fries", "soda", "donut"][level];
        for i in 0..16 {
            let a = i as f32;
            let s = if i % 2 == 0 { 1. } else { -1. };
            let z = -10. - (a * 6.6 - dist * 0.48).rem_euclid(37.);
            let dy = (a * 6.51 + t * 0.33).sin();
            let x = s * (7. + (a * 1.51).sin().abs() * 12.);
            self.prop(
                "cloud",
                [x, if i % 4 < 2 { 6. + dy * 2. } else { -3. + dy }, z],
                ZERO,
                1.4 + a % 3.,
            );
            if i % 4 == 0 || i % 5 == 0 {
                self.prop(
                    "balloon",
                    [x * 0.82, 3. + dy * 2.1, z + 3.],
                    [0., -s * 0.4, dy * 0.26],
                    1.28,
                );
            }
        }
        for i in 0..10 {
            let a = i as f32;
            let s = if i % 2 == 0 { 1. } else { -1. };
            let z = 3. - (a * 5. - dist).rem_euclid(50.);
            let x = s * (8.32 + (a * 57.).cos() * 1.45);
            let h = if lobby {
                -2.54
            } else {
                -0.57 + (a * 43.).cos() * 1.42
            };
            let hue = [0xff93bb, 0x9078ff, 0x47dcb3, 0xffcd4f][(i + level) % 4];
            self.submit(
                "puff",
                Pose::place([x, -7.1, z], ZERO, [2.79, 7. + h, 2.78]),
                hue,
                1.,
            );
            self.prop("cloud", [x, h - 0.91, z], ZERO, 0.88);
            if i % 3 != 2 {
                self.prop(
                    sign,
                    [x, h + 1.58, z],
                    [0., -s * 0.39, s * 0.23 + (a + t * 1.31).sin() * 0.127],
                    1.46,
                );
            } else {
                self.tile([x, h + 0.6, z], [0.245, 3.5, 0.245], 0xffbc44);
                self.prop(
                    "mill",
                    [x, h + 2.08, z + 0.4],
                    [0., -s * 0.37, t * 1.58 + a],
                    1.29,
                );
            }
        }
    }
    fn track(&mut self, g: &Run, lobby: bool) {
        let palette = [
            [0x40d8e7, 0x53e6ed],
            [0x8681ff, 0x9993ff],
            [0xff91bd, 0xffa4c7],
        ][g.level];
        let start = (g.distance / 6.).floor() as i32;
        for j in -1..=9 {
            let row = start + j;
            let z = g.distance - row as f32 * 6.;
            let y = if lobby { -1.17 } else { 0. };
            self.tile(
                [0., y - 0.23, z],
                [7.74, 0.46, 6.002],
                palette[row.rem_euclid(2) as usize],
            );
            self.prop("rail", [0., y, z], ZERO, 1.);
            if j > 0 && row % 2 == 0 {
                for s in [-1., 1.] {
                    self.prop(
                        "flag",
                        [s * 3.9, y + 0.24, z],
                        [0., if s < 0. { PI } else { 0. }, -s * 0.15],
                        0.78,
                    );
                }
            }
        }
    }
    fn runner(&mut self, g: &Run, t: f32, lobby: bool) {
        let tick = if lobby { t * 2.2 } else { t * 15.4 };
        let run = tick.sin();
        let duck = g.crouch > 0 && g.y < 0.18;
        let hop = g.y > 0.;
        let ouch = (g.invul as f32 - 78.).max(0.) / 27.;
        let landing = (g.landing as f32 / 9. * PI).sin();
        let (scale, y, rot) = if lobby {
            (
                1.,
                0.13 + run * 0.082,
                [0., -0.29 + (t * 0.77).sin() * 0.14, 0.092 + 0.042 * run],
            )
        } else {
            let tilt = (g.lane as f32 * WIDTH - g.x) * 0.094;
            let spin = if g.spring {
                TAU * ((13.76 - g.vy) / 27.52).clamp(0., 1.)
            } else {
                0.
            };
            (
                0.747,
                g.y + 0.043 + run.abs() * 0.091 + (ouch * PI).sin() * 0.79,
                [
                    if duck { -0.42 } else { 0.158 + spin },
                    PI - tilt + TAU * ouch,
                    tilt + run * 0.06 + ouch * 0.72,
                ],
            )
        };
        self.shadow([g.x, 0.038, 0.], scale * 1.13, scale * 0.69);
        let vertical = if duck { 0.41 } else { 1. - landing * 0.16 };
        let root = Pose::place(
            [g.x, y + scale * vertical * 0.733, 0.],
            rot,
            [scale, scale * vertical, scale],
        );
        self.put("body", root);
        self.put(["suit0", "suit1", "suit2"][g.look], root);
        let face = root.at([0., 0.638, 0.079], [-0.097, 0., -0.04 * run], ONE);
        self.put("face", face);
        self.put(["hat0", "hat1", "hat2"][g.look], face);
        for s in [-1., 1.] {
            let bend = if lobby {
                0.23 + 0.117 * s + run * 0.086
            } else {
                0.64 + 0.267 * run + if duck { 0.89 } else { 0. }
            };
            self.put(
                "ear",
                face.at(
                    [s * 0.269, 0.45, -0.047],
                    [-bend, 0., -s * (0.24 + 0.1 * run) + 0.086],
                    ONE,
                ),
            );
            let stride = if lobby {
                0.776 + 0.073 * run
            } else if hop {
                0.65
            } else {
                run
            };
            let arm = if lobby {
                1.24 + s * 0.78 + 0.163 * run
            } else if hop {
                1.59
            } else {
                0.584
            };
            self.put(
                "paw",
                root.at([s * 0.4, 0.202, 0.], [stride * s, 0., s * arm], ONE),
            );
            self.put(
                ["shoe0", "shoe1", "shoe2"][g.look],
                root.at(
                    [s * 0.226, -0.333 + 0.059 * stride.abs(), stride * s * 0.304],
                    [-stride * s * 0.821, s * 0.153, s * 0.143],
                    ONE,
                ),
            );
        }
        if !lobby && !hop {
            for i in 0..8 {
                let s = if i % 2 == 0 { 1. } else { -1. };
                let part = (t * 2.94 + i as f32 * 0.183).fract();
                let tint = if g.turbo > 0 { 0xffed45 } else { WHITE };
                self.submit(
                    "puff",
                    Pose::place(
                        [
                            g.x + s * (0.18 + part * 0.44),
                            0.144 + part * 0.252,
                            0.31 + part * 1.39,
                        ],
                        ZERO,
                        [0.158 * (1. - part); 3],
                    ),
                    tint,
                    1.,
                );
            }
        }
        if g.turbo > 0 || g.invul > 78 {
            for i in 0..7 {
                let a = t * 9. + i as f32 * TAU / 7.;
                self.prop(
                    "star",
                    [
                        g.x + a.cos() * 0.868,
                        y + 1.08 + a.sin() * 0.55,
                        a.sin() * 0.789,
                    ],
                    [0., 0., a],
                    0.141,
                );
            }
        }
    }
    fn obstacles(&mut self, g: &Run, t: f32) {
        for p in &g.props {
            let z = g.distance - p.at;
            if z < -49. {
                break;
            }
            if p.spent || z > 0.42 {
                continue;
            }
            let x = p.x(t);
            let y = p.height(t);
            let pos = [x, y, z];
            match p.kind {
                b'*' | b'+' => {
                    self.prop("carrot", pos, [0., t * 2.14 + p.at * 0.146, -0.309], 1.24);
                    self.shadow([x, 0.03, z], 0.286, 0.194);
                }
                b'~' => {
                    self.tile([0., 0.03, z], [7.2, 0.021, 0.86], 0xffbd38);
                    for i in -7..=7 {
                        self.submit(
                            "tile",
                            Pose::place(
                                [i as f32 * 0.47, 0.056, z],
                                [0., 0.43, 0.],
                                [0.22, 0.028, 0.8],
                            ),
                            0x3c245d,
                            1.,
                        );
                    }
                    self.prop("bumper", pos, ZERO, 1.);
                    self.shadow([x, 0.069, z], 1.295, 0.927);
                }
                b'-' => {
                    let rotor = Pose::place([0., 0.47, z], [g.roller(), 0., 0.], ONE);
                    for i in -7..=7 {
                        let part = rotor.at([i as f32 * 0.49, 0., 0.], ZERO, [0.391, 0.402, 0.393]);
                        self.submit(
                            "puff",
                            part,
                            if i % 2 == 0 { 0xff3251 } else { 0xffed39 },
                            1.,
                        );
                    }
                    for side in [-1., 1.] {
                        self.put(
                            "mill",
                            rotor.at([side * 3.756, 0.06, 0.], [0., FRAC_PI_2, 0.], [0.552; 3]),
                        );
                    }
                    self.shadow([0., 0.04, z], 4.21, 0.57);
                }
                _ => {
                    let name = match p.kind {
                        b'=' => "spring",
                        b'^' => "hurdle",
                        b'v' => "gate",
                        _ => "block",
                    };
                    self.prop(name, pos, ZERO, 1.);
                    self.shadow([x, 0.034, z], 1.446, 1.18);
                }
            }
        }
        if g.length - g.distance < 49. {
            let z = g.distance - g.length;
            self.prop("finish", [0., 0., z], ZERO, 1.);
            for j in 0..16 {
                for k in 0..2 {
                    self.tile(
                        [(j as f32 - 7.5) * 0.46, 0.034, z + 0.46 * k as f32],
                        [0.461, 0.034, 0.461],
                        if (j + k) % 2 == 0 { 0x292345 } else { WHITE },
                    );
                }
            }
        }
    }
    pub fn draw(
        meshes: &'a Models,
        g: &Run,
        aspect: f32,
        wall: f32,
        mut commands: Vec<f32>,
    ) -> Vec<f32> {
        let lobby = g.mode == Mode::Lobby;
        let t = if lobby { wall } else { g.time() };
        let portrait = aspect < 1.04;
        let (eye, lens) = if lobby {
            let f = if portrait {
                (aspect * 4.1).min(2.12)
            } else {
                (aspect * 2.28).min(3.28)
            };
            let offset = if portrait { 0. } else { 0.426 };
            (
                [0., 3.25, 7.1, 0.232],
                [f / aspect, f, offset, if portrait { 0.041 } else { 0.028 }],
            )
        } else {
            let rush = (g.turbo.min(24) as f32 / 24.).min((150 - g.turbo) as f32 / 12.);
            let f = (aspect * 1.75 + 0.656).min(1.99) - 0.158 * rush;
            let bump = ((g.invul as f32 - 87.) / 18.).max(0.) * (t * 63.).sin() * 0.055;
            (
                [
                    g.x * if portrait { 0.66 } else { 0.38 } + bump,
                    4.12 + g.y * 0.303,
                    6.72,
                    0.274,
                ],
                [f / aspect, f, 0., if portrait { -0.013 } else { 0. }],
            )
        };
        commands.clear();
        commands.extend(eye);
        commands.extend(lens);
        let mut frame = Self { meshes, commands };
        frame.party(t, g.level, lobby, g.distance);
        frame.track(g, lobby);
        if lobby {
            frame.prop("podium", ZERO, ZERO, 1.);
            frame.prop(
                "balloon",
                [-3.83, 2.65 + (t * 1.4).sin() * 0.16, -5.21],
                [0., 0.3, -0.2],
                0.83,
            );
            for i in 0..9 {
                let a = i as f32 * 2.388 + t * 0.28;
                let h = (t * 1.79 + i as f32 * 2.3).sin();
                let star = i % 3 == 0;
                frame.prop(
                    if star { "star" } else { "carrot" },
                    [a.cos() * 2.23, 1.46 + 1.13 * h, -0.86 + a.sin() * 0.73],
                    [0., a * 0.67, 0.51 * a.sin()],
                    if star { 0.179 } else { 0.69 },
                );
            }
        } else {
            frame.obstacles(g, t);
        }
        // A narrow silhouette keeps white ears readable over distant clouds.
        // Draw the expanded hulls together behind the rigid pieces.
        let before = frame.commands.len();
        frame.runner(g, t, lobby);
        let pose = frame.commands.split_off(before);
        for part in pose.as_chunks::<25>().0 {
            if part[24] == 1. && part[4] >= 1900. {
                frame.commands.extend_from_slice(&part[..24]);
                frame.commands.push(2.);
            }
        }
        frame.commands.extend(pose);
        frame.commands
    }
}
