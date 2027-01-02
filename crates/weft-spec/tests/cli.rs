use serde_json::{Value, json};
use std::{fs, path::Path, process::Command, time::SystemTime};

const MANIFEST: &str = include_str!("fixtures/a03/manifest.json");
const COVER: &[u8] = include_bytes!("../../../work/art/wood.webp");

fn cli(root: &Path, args: &[&str], error: Option<&str>) -> String {
    let output = Command::new(env!("CARGO_BIN_EXE_tbpack"))
        .current_dir(root)
        .args(args)
        .output()
        .unwrap();
    let out = String::from_utf8(output.stdout).unwrap();
    let err = String::from_utf8(output.stderr).unwrap();
    assert_eq!(
        output.status.success(),
        error.is_none(),
        "{args:?} {out} {err}"
    );
    assert_eq!(err.trim(), error.unwrap_or_default(), "{args:?}");
    if error.is_some() {
        assert!(out.is_empty());
    }
    out
}

#[test]
fn cli_distinguishes_declared_and_verified_files() {
    let root = std::env::temp_dir().join(format!(
        "tbpack-{}-{}",
        std::process::id(),
        SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&root).unwrap();
    let path = root.join("manifest.json");
    fs::write(&path, MANIFEST).unwrap();
    let info = cli(&root, &["manifest.json"], None);
    assert!(info.contains("OK manifestHash=7d35e7e73799aa1a8475712ae6b96ce9277459063051ad13c19462bbe5c015e7 files=declared"));
    assert!(info.contains(
        "assets/cover.webp sha256=010b81fcb392e3417627cb57436580a749c566edf88575c09be102c4be9006d3"
    ));
    let check = [
        "check",
        "--manifest",
        "manifest.json",
        "--profile",
        "data-v1",
    ];
    cli(&root, &check, Some("MISSING_ASSET"));
    fs::create_dir(root.join("assets")).unwrap();
    let cover = root.join("assets/cover.webp");
    fs::write(&cover, vec![0; COVER.len()]).unwrap();
    cli(&root, &check, Some("BAD_DIGEST"));
    fs::write(&cover, COVER).unwrap();
    let build = [
        "build",
        "--manifest",
        "manifest.json",
        "--out",
        "game.tbpkg",
    ];
    let verified = info.replace("declared", "verified");
    assert_eq!(cli(&root, &build, None), verified);
    assert_eq!(
        cli(&root, &["verify", "game.tbpkg", "--offline"], None),
        verified
    );
    cli(&root, &build, Some("IO_ERROR")); // Existing output is preserved.
    assert_eq!(cli(&root, &["game.tbpkg"], None), verified);
    for (data, code) in [
        (
            MANIFEST.replacen('{', r#"{"format":0,"#, 1),
            "DUPLICATE_KEY",
        ),
        (
            MANIFEST.replacen('{', r#"{"unrecognized":0,"#, 1),
            "UNKNOWN_KEY",
        ),
        (
            MANIFEST.replace("\"target\": 12", "\"target\": 51"),
            "PARAM_OUT_OF_RANGE field=target",
        ),
        (
            MANIFEST.replace("\"time\": 30", "\"time\": 30.0"),
            "NON_INTEGER",
        ),
        (
            format!("{}0{}", "[".repeat(17), "]".repeat(17)),
            "DEPTH_LIMIT",
        ),
    ] {
        fs::write(&path, data).unwrap();
        cli(&root, &["manifest.json"], Some(code));
    }
    let mut v: Value = serde_json::from_str(MANIFEST).unwrap();
    v["files"] = json!([]);
    fs::write(&path, v.to_string()).unwrap();
    cli(&root, &["manifest.json"], Some("MISSING_ASSET"));
    fs::remove_dir_all(&root).unwrap();
}
