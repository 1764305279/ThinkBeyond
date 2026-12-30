//! JSON transport for the PHP service. Gameplay stays in the existing Rust bridge.
use std::io::{self, Read};
use weft_wasm::bridge::Bridge;

fn main() -> io::Result<()> {
    let mut request = Vec::new();
    io::stdin().take(65_537).read_to_end(&mut request)?;
    if request.len() > 65_536 {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    println!("{}", Bridge::default().call(&request));
    Ok(())
}
