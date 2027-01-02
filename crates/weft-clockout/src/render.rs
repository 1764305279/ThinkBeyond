use crate::{assets::Models, game::Game};
pub const SHADERS: [&str; 2] = [
    r#"#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 color;
uniform mat4 world;
uniform vec4 eye,lens;
out vec3 N;
out vec3 albedo;
void main(){
 vec3 pivot=world[0].xyz;
 vec3 c=world[1].xyz,s=world[2].xyz;
 mat3 spin=mat3(c.x,0.,-s.x,0.,1.,0.,s.x,0.,c.x);
 mat3 lean=mat3(c.y,s.y,0.,-s.y,c.y,0.,0.,0.,1.);
 mat3 pitch=mat3(1.,0.,0.,0.,c.z,s.z,0.,-s.z,c.z);
 mat3 rot=pitch*lean*spin;
 vec3 p=rot*pos*world[0].w;
 vec2 screen=pivot.xy+vec2(p.x,-p.y);
 gl_Position=vec4(screen*eye.xy+eye.zw,-(pivot.z+p.z)*lens.x,1.);
 N=rot*normal;albedo=color.rgb;
}"#,
    r#"#version 300 es
precision highp float;
in vec3 N;
in vec3 albedo;
uniform vec4 tint;
out vec4 frag;
void main(){
 vec3 n=normalize(N), l=normalize(vec3(-.54,.84,.64));
 float d=dot(n,l);
 float edge=pow(1.-max(0.,n.z),3.);
 vec3 a=albedo*(vec3(.45,.44,.58)+vec3(.74,.69,.62)*max(0.,d)+.13*n.y);
 a+=vec3(.12,.075,.045)*pow(max(0.,dot(n,normalize(l+vec3(0.,0.,1.)))),24.);
 a+=edge*vec3(.63,.52,.34)*max(0.,n.y+.28);
 vec3 rgb=pow(max(a,vec3(0.)),vec3(.4545));
 frag=vec4(mix(rgb,tint.rgb,tint.a),1.);
}"#,
];
const CAST: [&str; 4] = ["duck", "capy", "cat", "chick"];
const BASE: [&str; 4] = ["squawk", "ice", "keys", "coop"];
const FOES: [&str; 6] = ["todo", "phone", "case", "mail", "todo", "boss"];
struct Frame<'a> {
    parts: &'a Models,
    cmd: &'a mut Vec<f32>,
}
impl Frame<'_> {
    fn pose(&mut self, name: &str, at: [f32; 3], size: f32, angles: [f32; 3], tint: [f32; 4]) {
        let Some(mesh) = self.parts.get(name) else {
            return;
        };
        self.cmd.extend(mesh);
        self.cmd.extend(at);
        self.cmd.push(size);
        self.cmd.extend(angles.map(f32::cos));
        self.cmd.push(0.);
        self.cmd.extend(angles.map(f32::sin));
        self.cmd.extend([0.; 5]);
        self.cmd.extend(tint);
    }
}
const NORMAL: [f32; 4] = [1., 1., 1., 0.];
pub fn scene(parts: &Models, cmd: &mut Vec<f32>, g: &Game, mode: u32, reduce: bool) {
    cmd.clear();
    cmd.extend([1. / 640., -1. / 360., -1., 1., 1. / 2048., 0., 0., 0.]);
    let mut f = Frame { parts, cmd };
    let t = if reduce { 0. } else { g.tick as f32 / 30. };
    if mode == 2 {
        for (i, model) in [
            "duck", "capy", "cat", "chick", "boss", "todo", "phone", "case", "mail", "gate",
        ]
        .iter()
        .enumerate()
        {
            let s = [98., 90., 96., 107., 73., 104., 97., 110., 101., 55.][i];
            f.pose(
                model,
                [
                    128. + (i % 5) as f32 * 256.,
                    286. + (i / 5) as f32 * 360.,
                    100.,
                ],
                s,
                [-0.15, 0., 0.14],
                NORMAL,
            );
        }
        return;
    }
    if mode == 1 {
        f.pose(
            "boss",
            [1066., 418. + 5. * t.sin(), 40.],
            111.,
            [-0.34, -0.14 + 0.026 * t.sin(), 0.08],
            NORMAL,
        );
        f.pose(
            "squawk",
            [797., 657., 341.],
            144.,
            [-0.12, 0., 0.18],
            NORMAL,
        );
        f.pose(
            "duck",
            [785., 485. + (t * 3.).sin() * 6., 377.],
            182.,
            [
                -0.29 + t.sin() * 0.075,
                0.135 + (t * 2.).cos() * 0.047,
                0.09,
            ],
            NORMAL,
        );
        f.pose(
            "capy",
            [1075., 691. + (t * 2.8).cos() * 5., 695.],
            130.,
            [-0.4, -0.095, 0.18],
            NORMAL,
        );
        f.pose(
            "chick",
            [627., 702. + (t * 3.2).sin() * 5., 709.],
            100.,
            [-0.31, 0.19, 0.19],
            NORMAL,
        );
        return;
    }
    let [x, y] = *g.road.points.last().unwrap();
    f.pose(
        "gate",
        [x + 42., y + 30., y - 45.],
        47.,
        [-0.27, 0., 0.29],
        NORMAL,
    );
    for (i, tower) in g.towers.iter().enumerate() {
        let Some(a) = tower else { continue };
        let [x, y] = g.plots[i];
        let scale = 37. + a.rank as f32 * 3.;
        f.pose(BASE[a.kind], [x, y + 11., y], scale, [0., 0., 0.35], NORMAL);
        let kick = if reduce { 0. } else { a.kick as f32 / 7. };
        let bob = (t * 3.8 + i as f32).sin();
        f.pose(
            CAST[a.kind],
            [x, y + 10. - scale * 1.14 - kick * 5. + bob * 1.8, y + 4.],
            scale * 0.91,
            [a.direction * 0.92, kick * a.direction * 0.2, 0.22],
            NORMAL,
        );
        if a.kind == 3 && a.rest == 0 {
            let [u, v] = a.rally;
            f.pose(
                "chick",
                [u, v + 7. - kick * 6., v],
                25.,
                [-0.37, -0.12 * kick, 0.25],
                NORMAL,
            );
        }
    }
    for e in &g.enemies {
        let [x, y] = e.pos;
        let dx = g.road.at(e.d + 3.)[0] - x;
        let walk = if reduce {
            0.
        } else {
            (e.d * 0.135 + e.id as f32).sin()
        };
        let fly = if e.kind == 3 {
            24. + (t * 4.).sin() * 4.
        } else {
            0.
        };
        let tint = if e.flash > 0 {
            [1., 0.96, 0.72, 0.57]
        } else if g.freeze > 0 || e.slow > 0 {
            [0.26, 0.88, 1., 0.46]
        } else {
            NORMAL
        };
        f.pose(
            FOES[e.kind],
            [x, y + 8. - walk.abs() * 5. - fly, y + 7.],
            [31., 29., 35., 32., 0., 39.][e.kind],
            [dx * 0.153, walk * 0.115, 0.21],
            tint,
        );
    }
}
