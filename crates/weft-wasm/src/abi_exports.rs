//! Per-wasm-instance transport. No imports, cross-instance handles or
//! allocations shared with prepare/dispatch.
use crate::bridge::{ABI_VERSION, MAX_REQUEST, SessionBridge};
use std::{cell::RefCell, mem, ptr};
use weft_spec::package::Manifest;

#[derive(Default)]
struct Channel {
    input: Vec<u8>,
    output: Vec<u8>,
    bridge: Option<SessionBridge>,
    closed: bool,
}

thread_local! {
    static ABI: RefCell<Channel> = RefCell::default();
}

impl Channel {
    fn consume(&mut self, len: usize) -> Option<Vec<u8>> {
        self.output.clear();
        let input = mem::take(&mut self.input);
        (!self.closed && len != 0 && len == input.len()).then_some(input)
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn tb_abi() -> u32 {
    ABI_VERSION
}

#[unsafe(no_mangle)]
pub extern "C" fn tb_reserve(len: usize) -> *mut u8 {
    ABI.with(|cell| {
        let Ok(mut ch) = cell.try_borrow_mut() else {
            return ptr::null_mut();
        };
        ch.output.clear();
        ch.input.clear();
        if ch.closed || !(1..=MAX_REQUEST).contains(&len) {
            return ptr::null_mut();
        }
        ch.input.resize(len, 0);
        ch.input.as_mut_ptr()
    })
}

/// Trusted outer host only, outside the guest ABI. Bind the checked manifest
/// once, before the first envelope. This never shares the old 16 KiB channel.
#[unsafe(no_mangle)]
pub extern "C" fn tb_bind_manifest(len: usize) -> u32 {
    ABI.with(|cell| {
        let Ok(mut ch) = cell.try_borrow_mut() else {
            return 0;
        };
        let Some(bytes) = ch.consume(len) else {
            return 0;
        };
        if ch.bridge.is_some() {
            return 0;
        }
        let Ok(bridge) = Manifest::parse(&bytes).and_then(SessionBridge::new) else {
            return 0;
        };
        ch.bridge = Some(bridge);
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn tb_call(len: usize) -> *const u8 {
    ABI.with(|cell| {
        let Ok(mut ch) = cell.try_borrow_mut() else {
            return ptr::null();
        };
        let Some(input) = ch.consume(len) else {
            return ptr::null();
        };
        let Some(bridge) = &mut ch.bridge else {
            return ptr::null();
        };
        ch.output = bridge.call(&input);
        ch.output.as_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn tb_len() -> usize {
    ABI.with(|cell| cell.try_borrow().map_or(0, |ch| ch.output.len()))
}

#[unsafe(no_mangle)]
pub extern "C" fn tb_drop() {
    ABI.with(|cell| {
        if let Ok(mut ch) = cell.try_borrow_mut() {
            *ch = Channel {
                closed: true,
                ..Channel::default()
            };
        }
    });
}
