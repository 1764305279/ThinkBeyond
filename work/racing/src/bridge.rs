use crate::{
    gpu,
    race::{Race, Track},
};
use std::cell::RefCell;

#[derive(Default)]
struct App {
    input: Vec<u8>,
    output: Vec<u8>,
    race: Option<Race>,
    stage: usize,
    pvp: bool,
}

thread_local! {static APP:RefCell<App>=RefCell::default();}

#[unsafe(no_mangle)]
pub extern "C" fn setup() {
    gpu::setup();
}

#[unsafe(no_mangle)]
pub extern "C" fn prepare(len: usize) -> *mut u8 {
    APP.with_borrow_mut(|app| {
        if !(1..=weft_model::MAX_BYTES).contains(&len) {
            return std::ptr::null_mut();
        }
        app.input.resize(len, 0);
        app.input.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn upload(slot: usize) -> bool {
    APP.with_borrow_mut(|app| match gpu::load(slot, &app.input) {
        Ok(()) => true,
        Err(error) => {
            app.output = error.into_bytes();
            false
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn menu(pvp: bool, completed: usize) {
    APP.with_borrow_mut(|app| {
        app.output = serde_json::to_vec(&crate::race::events(pvp, completed)).unwrap();
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn start(stage: usize, pvp: bool, first: usize, second: usize) -> bool {
    APP.with_borrow_mut(|app| {
        let Ok(track) = serde_json::from_slice::<Track>(&app.input) else {
            return false;
        };
        if stage > 2
            || first > 2
            || second > 2
            || !(64..=4096).contains(&track.points.len())
            || track
                .points
                .iter()
                .flatten()
                .any(|v| !v.is_finite() || v.abs() > 5000.)
            || track.points.windows(2).any(|pair| pair[0] == pair[1])
            || track
                .pads
                .iter()
                .any(|p| !(0.0..1.).contains(&p[0]) || p[1].abs() > 8.)
        {
            return false;
        }
        app.race = Some(Race::new(track, stage, pvp, [first, second]));
        app.stage = stage;
        app.pvp = pvp;
        true
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn frame(ticks: usize, a: u32, b: u32, w: i32, h: i32) {
    APP.with_borrow_mut(|app| {
        let Some(race) = app.race.as_mut() else {
            return;
        };
        for _ in 0..ticks.min(30) {
            race.step([a, b]);
        }
        let snapshot = race.snapshot();
        gpu::render(&snapshot, app.stage, app.pvp, w, h);
        app.output.clear();
        serde_json::to_writer(&mut app.output, &snapshot).unwrap();
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn garage(x: i32, y: i32, w: i32, h: i32, id: usize, spin: f32) {
    gpu::garage([x, y, w, h], id, spin);
}

#[unsafe(no_mangle)]
pub extern "C" fn output() -> *const u8 {
    APP.with_borrow(|app| app.output.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn size() -> usize {
    APP.with_borrow(|app| app.output.len())
}

#[unsafe(no_mangle)]
pub extern "C" fn leave() {
    APP.with_borrow_mut(|app| *app = App::default());
}
