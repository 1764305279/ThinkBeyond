//! Single-threaded WebAssembly interface for the ThinkBeyond browser shell.
//! The caller owns no allocations. Input is writable until dispatch, output
//! is readable until the next request. Neither buffer is held across calls.
// The same dispatcher can be exercised from a native host and from WASM.
mod assistant;
pub mod bridge;
mod spatial;

#[cfg(target_arch = "wasm32")]
mod wasm {
    use crate::bridge::{Bridge, MAX_INPUT};
    use std::cell::RefCell;

    #[derive(Default)]
    struct Channel {
        input: Vec<u8>,
        asset: Vec<u8>,
        output: String,
        bridge: Bridge,
    }

    thread_local! {
        static CHANNEL: RefCell<Channel> = RefCell::default();
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn prepare(len: usize) -> *mut u8 {
        if len == 0 || len > MAX_INPUT {
            return std::ptr::null_mut();
        }
        CHANNEL.with_borrow_mut(|ch| {
            ch.input.resize(len, 0);
            ch.input.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn prepare_model(len: usize) -> *mut u8 {
        CHANNEL.with_borrow_mut(|ch| {
            ch.bridge
                .prepare_model(len)
                .map_or(std::ptr::null_mut(), |b| b.as_mut_ptr())
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn pixels() -> *const u8 {
        CHANNEL.with_borrow(|ch| ch.bridge.pixels().as_ptr())
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn dispatch() -> *const u8 {
        CHANNEL.with_borrow_mut(|ch| {
            ch.output = ch.bridge.call(&ch.input);
            ch.input.clear();
            ch.output.as_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn asset_prepare(len: usize) -> *mut u8 {
        CHANNEL.with_borrow_mut(|ch| {
            ch.asset.clear();
            if !(1..=weft_model::MAX_BYTES).contains(&len) {
                return std::ptr::null_mut();
            }
            ch.asset.resize(len, 0);
            ch.asset.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn asset_load(id: u32) -> u32 {
        CHANNEL.with_borrow_mut(|ch| {
            let bytes = std::mem::take(&mut ch.asset);
            match ch.bridge.load_asset(id, &bytes) {
                Ok(()) => 1,
                Err(message) => {
                    ch.output = message;
                    0
                }
            }
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn spatial_render(id: u32, w: usize, h: usize, overview: bool) -> *const u8 {
        CHANNEL.with_borrow_mut(|ch| match ch.bridge.draw(id, [w, h], overview) {
            Ok(image) => image.as_ptr(),
            Err(message) => {
                ch.output = message;
                std::ptr::null()
            }
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn spatial_error() -> *const u8 {
        CHANNEL.with_borrow(|ch| ch.output.as_ptr())
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn response_len() -> usize {
        CHANNEL.with_borrow(|ch| ch.output.len())
    }
}
