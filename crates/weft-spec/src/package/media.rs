//! Fail closed when a resource has no specified decoder in the data profile.
use super::{Error, FileEntry, Result};
use image_webp::WebPDecoder;
use std::io::Cursor;

/// Reject active and mismatched declarations even during metadata-only checks.
/// The controlled module is a descriptor only, never a data-v1 asset.
pub(super) fn check_declaration(file: &FileEntry) -> Result<()> {
    match (file.path.rsplit_once('.'), file.mime.as_str()) {
        (Some((_, "webp")), "image/webp") => Ok(()),
        (Some(("logic/game", "wasm")), "application/wasm") => Ok(()),
        _ => Err(Error::new("ASSET_UNSUPPORTED")),
    }
}

#[derive(Default)]
pub(super) struct Budget {
    textures: u64,
}

impl Budget {
    pub(super) fn decode(&mut self, file: &FileEntry, data: &[u8]) -> Result<()> {
        if file.mime != "image/webp" {
            return Err(Error::new("ASSET_UNSUPPORTED"));
        }
        // Require a complete RIFF WEBP, not just a filename or a matching digest.
        if data.len() < 12
            || &data[..4] != b"RIFF"
            || &data[8..12] != b"WEBP"
            || u32::from_le_bytes(data[4..8].try_into().unwrap()) as usize != data.len() - 8
        {
            return Err(Error::new("INVALID_ASSET"));
        }
        let mut decoder =
            WebPDecoder::new(Cursor::new(data)).map_err(|_| Error::new("INVALID_ASSET"))?;
        let (width, height) = decoder.dimensions();
        if !(1..=2048).contains(&width) || !(1..=2048).contains(&height) {
            return Err(Error::new("DECODE_LIMIT"));
        }
        if decoder.is_animated() {
            return Err(Error::new("ASSET_UNSUPPORTED"));
        }
        self.textures += u64::from(width) * u64::from(height) * 4;
        if self.textures > 32 * 1024 * 1024 {
            return Err(Error::new("DECODE_LIMIT"));
        }
        decoder.set_memory_limit(32 * 1024 * 1024);
        let size = decoder
            .output_buffer_size()
            .ok_or(Error::new("DECODE_LIMIT"))?;
        decoder
            .read_image(&mut vec![0; size])
            .map_err(|_| Error::new("INVALID_ASSET"))
    }
}
