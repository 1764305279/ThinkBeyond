//! Local protocol tools only. No network, user identity, runtime or extraction.
use std::{
    env,
    fs::{self, File},
    io::{BufReader, Read},
    path::{Path, PathBuf},
    process::ExitCode,
};
use weft_spec::package::{
    self, EXTENSION, Error, FileEntry, Logic, MAX_MANIFEST, Manifest, Result,
};

fn manifest(path: &Path) -> Result<Manifest> {
    let file = File::open(path)?;
    let len = file.metadata()?.len();
    if len > MAX_MANIFEST as u64 {
        return Err(Error::new("MANIFEST_TOO_LARGE"));
    }
    let mut bytes = Vec::with_capacity(len as usize);
    file.take(MAX_MANIFEST as u64 + 1).read_to_end(&mut bytes)?;
    Manifest::parse(&bytes)
}

// Resolve only already enumerated, exact-case source entries. Never join a
// path taken from an archive onto a filesystem root or follow asset links.
fn source(root: &Path, file: &FileEntry) -> Result<File> {
    let missing = Error::new("MISSING_ASSET");
    let mut dir = root.to_owned();
    let mut components = file.path.split('/').peekable();
    while let Some(part) = components.next() {
        let entries = fs::read_dir(&dir).map_err(|_| Error::new("MISSING_ASSET"))?;
        let mut found = None;
        for entry in entries {
            let entry = entry?;
            if entry.file_name() == part {
                found = Some(entry);
                break;
            }
        }
        let Some(entry) = found else {
            return Err(missing);
        };
        let meta = entry.metadata()?;
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            if meta.file_attributes() & 0x400 != 0 {
                return Err(Error::new("INVALID_PATH"));
            }
        }
        if meta.is_symlink() {
            return Err(Error::new("INVALID_PATH"));
        }
        if components.peek().is_none() {
            if !meta.is_file() {
                return Err(missing);
            }
            return Ok(File::open(entry.path())?);
        }
        if !meta.is_dir() {
            return Err(missing);
        }
        dir = entry.path();
    }
    Err(missing)
}

fn data(path: &Path, out: Option<&Path>) -> Result<Manifest> {
    let m = manifest(path)?;
    let root = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let open = |f: &FileEntry| source(root, f);
    if let Some(out) = out {
        if out.extension().is_none_or(|ext| ext != EXTENSION) {
            return Err(Error::new("USAGE"));
        }
        // Do not leave a partially validated package or overwrite an existing file.
        let mut bytes = Vec::new();
        m.pack(&mut bytes, open)?;
        use std::io::Write;
        File::create_new(out)?.write_all(&bytes)?;
    } else {
        m.pack(std::io::sink(), open)?;
    }
    Ok(m)
}

fn archive(path: &Path) -> Result<Manifest> {
    if path.extension().is_none_or(|ext| ext != EXTENSION) {
        return Err(Error::new("USAGE"));
    }
    package::verify(BufReader::new(File::open(path)?))
}

fn run(args: &[PathBuf]) -> Result<()> {
    let (m, verified) = match args {
        [path] if path.extension().is_some_and(|ext| ext == "json") => (manifest(path)?, false),
        [path] => (archive(path)?, true),
        [cmd, path, flag] if cmd == "verify" && flag == "--offline" => (archive(path)?, true),
        [cmd, flag, path, profile, kind]
            if cmd == "check"
                && flag == "--manifest"
                && profile == "--profile"
                && kind == "data-v1" =>
        {
            (data(path, None)?, true)
        }
        [cmd, flag, path, output, out]
            if cmd == "build" && flag == "--manifest" && output == "--out" =>
        {
            (data(path, Some(out))?, true)
        }
        _ => return Err(Error::new("USAGE")),
    };
    let scope = if verified { "verified" } else { "declared" };
    println!("OK manifestHash={} files={scope}", m.manifest_hash());
    for file in &m.files {
        println!("{} sha256={}", file.path, file.sha256);
    }
    if matches!(m.logic, Logic::Guest { .. }) {
        println!("MODULE_RESTRICTED");
    }
    Ok(())
}

fn main() -> ExitCode {
    let args: Vec<_> = env::args_os().skip(1).map(PathBuf::from).collect();
    match run(&args) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            if error.code == "USAGE" {
                eprintln!(
                    "tbpack <manifest.json|game.tbpkg>\ntbpack check --manifest manifest.json --profile data-v1\ntbpack build --manifest manifest.json --out game.tbpkg\ntbpack verify game.tbpkg --offline"
                );
            }
            ExitCode::FAILURE
        }
    }
}
