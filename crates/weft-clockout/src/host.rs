//! One isolated instance per offline page. Never accepts a client-supplied outcome.
use crate::{
    assets::{self, Models},
    game::*,
    render,
};
use serde_json::json;
use std::cell::RefCell;
struct Host {
    bytes: Vec<u8>,
    models: Models,
    g: Game,
    cmd: Vec<f32>,
    json: Vec<u8>,
    menu: bool,
    portraits: bool,
    reduced: bool,
    clock: f64,
}
thread_local! {static INSTANCE:RefCell<Host>=RefCell::new(Host{bytes:vec![],models:Models::new(),
g:Game::new(0),cmd:vec![],json:vec![],menu:true,portraits:false,reduced:false,clock:0.});}
fn with<T>(f: impl FnOnce(&mut Host) -> T) -> T {
    INSTANCE.with_borrow_mut(f)
}
#[unsafe(no_mangle)]
pub extern "C" fn reserve(n: usize) -> *mut u8 {
    if n == 0 || n > assets::LIMIT {
        return std::ptr::null_mut();
    }
    with(|h| {
        h.bytes.resize(n, 0);
        h.bytes.as_mut_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn load() -> bool {
    with(|h| {
        if let Some(m) = assets::load(&h.bytes) {
            h.models = m;
            h.bytes = vec![];
            true
        } else {
            false
        }
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn shader(i: usize) -> *const u8 {
    render::SHADERS[i.min(1)].as_ptr()
}
#[unsafe(no_mangle)]
pub extern "C" fn shader_len(i: usize) -> usize {
    render::SHADERS[i.min(1)].len()
}
#[unsafe(no_mangle)]
pub extern "C" fn render(_: f32) -> *const f32 {
    with(|h| {
        let mode = if h.portraits { 2 } else { h.menu as u32 };
        render::scene(&h.models, &mut h.cmd, &h.g, mode, h.reduced);
        h.cmd.as_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn size() -> usize {
    with(|h| h.cmd.len())
}
#[unsafe(no_mangle)]
pub extern "C" fn input(code: u32, index: usize, x: f32, y: f32) {
    with(|h| match code {
        10 | 11 if index < 3 => {
            h.g = Game::new(index);
            h.menu = code == 11;
            h.clock = 0.;
        }
        12 => h.portraits = index != 0,
        13 => h.reduced = index != 0,
        _ if !h.menu => h.g.action(code, index, [x, y]),
        _ => {}
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn advance(ms: f64) -> u32 {
    with(|h| {
        if !ms.is_finite() || h.g.idle() {
            return 0;
        }
        h.clock += ms.clamp(0., 125.) * 30. * h.g.speed as f64;
        let mut count = 0;
        while h.clock >= 1000. {
            h.clock -= 1000.;
            h.g.step();
            count += 1
        }
        count
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn info() -> *const u8 {
    with(|h| {
        let g = &h.g;
        h.json = serde_json::to_vec(&json!({"plots":g.plots,"path":g.road.points,"prices":PRICE,
 "reach":REACH,"names":NAMES,"levels":LEVELS,"cooldowns":SKILL_CD}))
        .unwrap();
        h.json.as_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn snapshot() -> *const u8 {
    with(|h| {
        let g = &mut h.g;
        let actors = g
            .enemies
            .iter()
            .map(|e| {
                [
                    e.pos[0],
                    e.pos[1],
                    e.hp as f32 / e.max as f32,
                    e.kind as f32,
                    e.stopped as u8 as f32,
                ]
            })
            .collect::<Vec<_>>();
        let focus = g.selected.and_then(|i| g.towers[i]);
        let preview = if let Some(t) = focus {
            t.reach()
        } else {
            g.purchase.map_or(0., |i| REACH[i])
        };
        let next = g.plan().as_bytes().iter().fold([0; 6], |mut n, k| {
            n[(k - b'0') as usize] += 1;
            n
        });
        h.json=serde_json::to_vec(&json!({"menu":h.menu,"level":g.level,"phase":g.phase,"wave":g.wave,
 "coins":g.coins,"life":g.life,"tick":g.tick,"kills":g.killed,"stars":g.stars(),"speed":g.speed,
 "paused":g.paused,"towers":g.towers,"foes":actors,"fx":g.fx,"pending":g.pending,"selected":g.selected,
 "buy":g.purchase,"aim":g.aiming,"freeze":g.freeze,"skills":g.skills.map(|v|v.div_ceil(30)),
 "upgrade":focus.filter(|t|t.rank<3).map(|t|t.upgrade()),"refund":focus.map(|t|t.refund()),
 "radius":preview,"next":next,"sounds":g.sounds,"notice":if g.notice.1>0{g.notice.0}else{""}})).unwrap();
        g.sounds = 0;
        h.json.as_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn len() -> usize {
    with(|h| h.json.len())
}
#[test]
fn clock_is_independent_of_display_rate() {
    for rate in [10, 30, 60] {
        input(10, 0, 0., 0.);
        input(5, 0, 0., 0.);
        for _ in 0..5 * rate {
            advance(1000. / rate as f64);
        }
        with(|h| {
            assert!(h.g.tick.abs_diff(150) <= 1);
            assert_eq!(h.g.wave, 1);
        });
        input(8, 0, 0., 0.);
        assert_eq!(advance(30.), 0);
    }
}
