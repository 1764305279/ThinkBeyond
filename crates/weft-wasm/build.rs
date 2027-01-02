fn main() {
    if std::env::var("TARGET").as_deref() == Ok("wasm32-unknown-unknown") {
        // ABI 1: one private memory, at most 256 WebAssembly pages.
        println!("cargo:rustc-link-arg-cdylib=--max-memory=16777216");
    }
}
