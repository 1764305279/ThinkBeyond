//! Small dedicated WASM entry point for the standalone release. Each page
//! owns one instance, with no user or editor data in the render buffer.
mod assets;
mod game;
mod render;
#[cfg(test)]
mod tests;

use game::{Mode, Run};
use render::Frame;
use std::cell::RefCell;

struct Session {
    bytes: Vec<u8>,
    parts: assets::Models,
    scene: Vec<f32>,
    ui: [u32; 22],
    run: Run,
    wall_ms: f64,
    fraction: f64,
}

thread_local! {
    static SESSION:RefCell<Session>=RefCell::new(Session{
        bytes:vec![],parts:assets::Models::new(),scene:vec![],ui:[0;22],
        run:Run::new(0,0,Mode::Lobby),wall_ms:0.,fraction:0.
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn reserve(size: usize) -> *mut u8 {
    SESSION.with_borrow_mut(|s| {
        if size > 4 * 1024 * 1024 {
            return std::ptr::null_mut();
        }
        s.bytes.resize(size, 0);
        s.bytes.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn load() -> bool {
    SESSION.with_borrow_mut(|s| {
        let Some(map) = assets::parse(&s.bytes) else {
            return false;
        };
        s.parts = map;
        true
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shader(fragment: bool) -> *const u8 {
    if fragment {
        render::FRAG.as_ptr()
    } else {
        render::VERT.as_ptr()
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn shader_len(fragment: bool) -> usize {
    if fragment {
        render::FRAG.len()
    } else {
        render::VERT.len()
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn action(id: u32) {
    SESSION.with_borrow_mut(|s| {
        s.run.command(id);
        if id <= 1 || id == 8 {
            s.fraction = 0.;
        }
    });
}
#[unsafe(no_mangle)]
pub extern "C" fn advance(ms: f64) {
    if !ms.is_finite() || ms < 0. {
        return;
    }
    SESSION.with_borrow_mut(|s| {
        if ms > 500. {
            s.run.command(2);
            return;
        }
        s.wall_ms += ms;
        if s.run.mode == Mode::Running {
            s.fraction += ms * 60.;
            while s.fraction >= 1000. {
                s.fraction -= 1000.;
                s.run.step();
            }
        }
    });
}
#[unsafe(no_mangle)]
pub extern "C" fn status() -> *const u32 {
    SESSION.with_borrow_mut(|s| {
        let g = &mut s.run;
        let (cue, meters) = g.cue();
        s.ui = [
            g.mode as u32,
            g.level as u32,
            g.look as u32,
            g.hearts,
            g.carrots,
            g.charge,
            g.turbo,
            g.distance as u32,
            g.length as u32,
            g.clock,
            g.stars,
            g.flags,
            g.call,
            cue.into(),
            meters,
            g.last_hit.into(),
            (g.lane + 1) as u32,
            (g.y * 100.) as u32,
            g.crouch,
            game::CHARGE,
            game::GOAL,
            g.invul,
        ];
        g.flags = 0;
        s.ui.as_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn render(aspect: f32) -> *const f32 {
    SESSION.with_borrow_mut(|s| {
        if s.parts.is_empty() || !aspect.is_finite() || aspect <= 0. {
            return std::ptr::null();
        }
        s.scene = Frame::draw(
            &s.parts,
            &s.run,
            aspect,
            (s.wall_ms / 1000.) as f32,
            std::mem::take(&mut s.scene),
        );
        s.scene.as_ptr()
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn size() -> usize {
    SESSION.with_borrow(|s| s.scene.len())
}
