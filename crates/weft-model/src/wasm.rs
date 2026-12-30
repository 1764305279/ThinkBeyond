//! One preview per WASM instance. Input and output buffers are borrowed only
//! until the next call. Editors should reacquire memory.buffer after rendering.
use crate::{MAX_BYTES, Model, render::Frame};
use std::cell::RefCell;

#[derive(Default)]
struct Preview {
    input: Vec<u8>,
    model: Option<Model>,
    frame: Frame,
    error: String,
}

thread_local! {
    static PREVIEW: RefCell<Preview> = RefCell::default();
}

#[unsafe(no_mangle)]
pub extern "C" fn model_prepare(len: usize) -> *mut u8 {
    PREVIEW.with_borrow_mut(|preview| {
        preview.input.clear();
        if !(1..=MAX_BYTES).contains(&len) {
            preview.error = "模型为空或超出 16 MiB".into();
            return std::ptr::null_mut();
        }
        preview.input.resize(len, 0);
        preview.input.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn model_load() -> usize {
    PREVIEW.with_borrow_mut(|preview| {
        let result = Model::from_glb(&preview.input);
        preview.input.clear();
        match result {
            Ok(model) => {
                let count = model.node_names().len();
                preview.model = Some(model);
                preview.frame = Frame::default();
                preview.error.clear();
                count
            }
            Err(error) => {
                preview.error = error;
                0
            }
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn model_render(
    width: usize,
    height: usize,
    yaw: f32,
    pitch: f32,
    zoom: f32,
    selected: usize,
) -> *const u8 {
    PREVIEW.with_borrow_mut(|preview| {
        let Some(model) = &preview.model else {
            preview.error = "请先加载模型".into();
            return std::ptr::null();
        };
        match preview
            .frame
            .render(model, [width, height], [yaw, pitch, zoom], selected)
        {
            Ok(pixels) => {
                preview.error.clear();
                pixels.as_ptr()
            }
            Err(error) => {
                preview.error = error.into();
                std::ptr::null()
            }
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn model_pick(x: usize, y: usize) -> usize {
    PREVIEW.with_borrow(|preview| preview.frame.pick(x, y))
}

#[unsafe(no_mangle)]
pub extern "C" fn model_delta_x(dx: f32, dy: f32) -> f32 {
    PREVIEW.with_borrow(|preview| preview.frame.ground_delta(dx, dy)[0])
}

#[unsafe(no_mangle)]
pub extern "C" fn model_delta_z(dx: f32, dy: f32) -> f32 {
    PREVIEW.with_borrow(|preview| preview.frame.ground_delta(dx, dy)[1])
}

#[unsafe(no_mangle)]
pub extern "C" fn model_error() -> *const u8 {
    PREVIEW.with_borrow(|preview| preview.error.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn model_error_len() -> usize {
    PREVIEW.with_borrow(|preview| preview.error.len())
}

#[unsafe(no_mangle)]
pub extern "C" fn model_clear() {
    PREVIEW.with_borrow_mut(|preview| *preview = Preview::default());
}
