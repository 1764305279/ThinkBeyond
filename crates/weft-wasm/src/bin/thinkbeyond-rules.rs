//! JSON transport for the PHP service. Gameplay stays in the existing Rust bridge.
use std::io::{self, Read};
use weft_wasm::bridge::Bridge;

// Only the native service supports the former Node account format. Read secrets
// over stdin, returning a boolean and never a reusable password hash.
#[cfg(all(feature = "php-service", not(target_arch = "wasm32")))]
fn verify_legacy(request: &[u8]) -> Option<bool> {
    use subtle::ConstantTimeEq;
    let input: serde_json::Value = serde_json::from_slice(request).ok()?;
    let password = input["password"].as_str()?;
    let (salt, hash) = input["verifier"].as_str()?.split_once('.')?;
    if salt.len() != 64 || hash.len() != 128 || !hash.is_ascii() || password.len() > 512 {
        return None;
    }
    let mut expected = [0; 64];
    for (i, byte) in expected.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&hash[i * 2..i * 2 + 2], 16).ok()?;
    }
    let params = scrypt::Params::new(17, 8, 1, 32).ok()?;
    let mut actual = [0; 64];
    scrypt::scrypt(password.as_bytes(), salt.as_bytes(), &params, &mut actual).ok()?;
    Some(bool::from(actual.ct_eq(&expected)))
}

fn main() -> io::Result<()> {
    let mut request = Vec::new();
    io::stdin().take(65_537).read_to_end(&mut request)?;
    if request.len() > 65_536 {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    #[cfg(all(feature = "php-service", not(target_arch = "wasm32")))]
    if std::env::args().nth(1).as_deref() == Some("verify-legacy") {
        println!("{}", verify_legacy(&request).unwrap_or(false));
        return Ok(());
    }
    println!("{}", Bridge::default().call(&request));
    Ok(())
}
