use serde_json::{Value, json};
use std::io::Cursor;
use weft_spec::package::*;

const A03: &[u8] = include_bytes!("fixtures/a03/manifest.json");
const COVER: &[u8] = include_bytes!("../../../work/art/wood.webp");

fn edit(change: impl FnOnce(&mut Value)) -> Result<Manifest> {
    let mut m: Value = serde_json::from_slice(A03).unwrap();
    change(&mut m);
    Manifest::parse(&serde_json::to_vec(&m).unwrap())
}

#[test]
fn strict_manifest_and_versions() {
    assert_eq!(
        Manifest::parse(&vec![0; MAX_MANIFEST + 1])
            .unwrap_err()
            .code,
        "MANIFEST_TOO_LARGE"
    );
    let mut padded = A03.to_vec();
    padded.resize(MAX_MANIFEST, b' ');
    Manifest::parse(&padded).unwrap();
    for (path, val) in [
        ("/format", json!("other")),
        ("/formatVersion", json!(2)),
        ("/requires/abi", json!(2)),
        ("/requires/api", json!("^1.0.0")),
        ("/requires/engine", json!(">=1.0.0 <2.0.1")),
        ("/requires/api", json!(">=2.0.0 <2.0.0")),
        ("/packageVersion", json!("01.2.3")),
        ("/gameId", json!("g_")),
        ("/gameId", json!("g_X")),
        ("/gameId", json!("g_中文")),
        ("/gameId", json!(format!("g_{}", "a".repeat(63)))),
        ("/meta/title", json!("字".repeat(25))),
        ("/meta/intro", json!("字".repeat(161))),
        ("/meta/author", json!(["a", "author"])),
        ("/meta/tags", json!(vec!["tag"; 9])),
        ("/meta/intro", json!("<script>")),
        ("/meta/author/name", json!("user@example.invalid")),
        ("/meta/cover", json!("COVER")),
        ("/policy/remix", json!("all")),
        ("/policy/export", json!("online")),
        ("/policy/play", json!("private")),
        ("/files/0/sha256", json!("F".repeat(64))),
    ] {
        assert!(
            edit(|v| *v.pointer_mut(path).unwrap() = val).is_err(),
            "{path}"
        );
    }
    for key in [
        "format",
        "formatVersion",
        "gameId",
        "packageVersion",
        "requires",
        "meta",
        "params",
        "logic",
        "files",
        "policy",
        "origin",
        "saveVersion",
    ] {
        assert_eq!(
            edit(|m| {
                m.as_object_mut().unwrap().remove(key);
            })
            .unwrap_err()
            .code,
            "MISSING_KEY",
            "{key}"
        );
    }
    edit(|m| {
        m["gameId"] = json!(format!("g_{}", "0".repeat(62)));
        m["packageVersion"] = json!("1.2.3-rc.1+build");
        m["meta"]["title"] = json!("字".repeat(24));
        m["meta"]["intro"] = json!("字".repeat(160));
    })
    .unwrap();
    assert_eq!(
        edit(|m| m["formatVersion"] = json!(3)).unwrap_err().code,
        "FORMAT_UNSUPPORTED"
    );
}

#[test]
fn closed_flat_schema_and_complete_values() {
    for invalid in [
        json!({"type":"boolean","pattern":"x"}),
        json!({"type":"object","properties":{}}),
        json!({"type":"integer","maximum":1}),
        json!({"type":"integer","minimum":2,"maximum":1}),
        json!({"type":"integer","minimum":0,"maximum":2147483648i64}),
        json!({"type":"string","enum":["a","a"]}),
        json!({"type":"string","enum":[]}),
        json!({"type":"string","enum":["a"],"const":"a"}),
        json!({"type":"string","const":null}),
        json!({"$ref":"https://example.invalid/defs"}),
        json!({"type":"string","const":"wood","code":"x"}),
    ] {
        assert!(edit(|m| m["params"]["schema"]["properties"]["theme"] = invalid).is_err());
    }
    assert!(edit(|m| m["params"]["schema"]["additionalProperties"] = json!(true)).is_err());
    assert!(edit(|m| m["params"]["schema"]["required"][1] = json!("theme")).is_err());
    assert!(edit(|m| m["params"]["values"]["extra"] = json!(1)).is_err());
    assert!(edit(|m| m["params"]["editor"]["time"]["script"] = json!("x")).is_err());
    assert!(edit(|m| m["params"]["values"]["mode"] = json!("collect")).is_err());
    for count in [32, 33] {
        let result = edit(|m| {
            let p = &mut m["params"];
            for i in 7..count {
                let name = format!("b{i}");
                p["schema"]["properties"][&name] = json!({"type":"boolean"});
                p["schema"]["required"]
                    .as_array_mut()
                    .unwrap()
                    .push(json!(name));
                p["values"][&name] = json!(true);
            }
        });
        assert_eq!(result.is_ok(), count == 32);
    }
}

#[test]
fn source_chain_and_controlled_module_are_distinct_from_public_data() {
    let origin = json!({"parentReleaseId":"r_12","rootReleaseId":"r_12","credits":[{"releaseId":"r_12","authorId":"a_demo","name":"示例作者甲"}]});
    edit(|m| m["origin"] = origin.clone()).unwrap();
    assert_eq!(
        edit(|m| {
            m["origin"] = origin.clone();
            m["origin"]["credits"]
                .as_array_mut()
                .unwrap()
                .push(origin["credits"][0].clone());
        })
        .unwrap_err()
        .code,
        "INVALID_ORIGIN"
    );
    let guest=edit(|m|{
        m["logic"]=json!({"kind":"guest.wasm.v1","module":"game_logic","input":["pointer.down"],"memoryPages":256,"fuelPerTick":100000});
        m["requires"]["features"]=json!(["guest.wasm.v1","input.pointer.v1"]);
        m["files"].as_array_mut().unwrap().push(json!({"id":"game_logic","path":"logic/game.wasm","mime":"application/wasm","bytes":8,"sha256":"0".repeat(64),"purpose":"logic","rights":"test"}));
    }).unwrap();
    assert_eq!(
        guest
            .pack(Vec::new(), |_| Ok(Cursor::new([])))
            .unwrap_err()
            .code,
        "MODULE_RESTRICTED"
    );
}

#[test]
fn paths_budgets_and_declared_assets() {
    for path in [
        "assets/../x.webp",
        "assets/./x.webp",
        "assets/A.webp",
        "assets//x.webp",
        "/assets/x.webp",
        "assets/con.webp",
        "assets/aux/ok.webp",
        "assets/com1.webp",
        "assets/lpt9.webp",
        "assets\\x.webp",
        "assets/a.b.webp",
        "assets/中文.webp",
        "logic/game.wasm",
        "assets/x.",
        "manifest.json",
        "https://example.invalid/image.webp",
    ] {
        let code = if path.starts_with("https://") {
            "EXTERNAL_URL"
        } else {
            "INVALID_PATH"
        };
        assert_eq!(
            edit(|v| v["files"][0]["path"] = json!(path))
                .unwrap_err()
                .code,
            code,
            "{path}"
        );
    }
    for n in [108, 109] {
        assert_eq!(
            edit(|v| v["files"][0]["path"] = json!(format!("assets/{}.webp", "a".repeat(n))))
                .is_ok(),
            n == 108
        );
    }
    assert_eq!(
        edit(|v| v["files"][0]["bytes"] = json!(MAX_ASSET + 1))
            .unwrap_err()
            .code,
        "ASSET_TOO_LARGE"
    );
    assert_eq!(
        edit(|v| v["files"][0]["bytes"] = json!(u64::MAX))
            .unwrap_err()
            .code,
        "ASSET_TOO_LARGE"
    );
    assert_eq!(
        edit(|v| v["files"] = json!([v["files"][0], v["files"][0]]))
            .unwrap_err()
            .code,
        "DUPLICATE_FILE"
    );
    for (n, code) in [
        (4, None),
        (5, Some("CONTENT_TOO_LARGE")),
        (257, Some("FILE_LIMIT")),
    ] {
        let result = edit(|v| {
            let mut file = v["files"][0].clone();
            let files = v["files"].as_array_mut().unwrap();
            files.clear();
            for i in 0..n {
                if i > 0 {
                    file["id"] = json!(i.to_string());
                }
                file["path"] = json!(format!("assets/{i}.webp"));
                file["bytes"] = json!(MAX_ASSET);
                files.push(file.clone());
            }
        });
        assert_eq!(result.err().map(|e| e.code), code);
    }
}

#[test]
fn canonical_zip_headers_offsets_and_integrity_are_mandatory() {
    let m = Manifest::parse(A03).unwrap();
    let mut zip = vec![];
    m.pack(&mut zip, |_| Ok(Cursor::new(COVER))).unwrap();
    let end = zip.len() - 22;
    let central = u32::from_le_bytes(zip[end + 16..end + 20].try_into().unwrap()) as usize;
    let second = central + 46 + "assets/cover.webp".len();
    // local flags/method/date/sizes/extras/name, central disk/mode/offset, EOCD
    for at in [
        0,
        4,
        6,
        8,
        10,
        12,
        14,
        18,
        22,
        26,
        28,
        30,
        central,
        central + 5,
        central + 8,
        central + 10,
        central + 12,
        central + 20,
        central + 24,
        central + 28,
        central + 30,
        central + 32,
        central + 34,
        central + 41,
        central + 42,
        second + 42,
        end + 4,
        end + 6,
        end + 8,
        end + 10,
        end + 12,
        end + 16,
        end + 20,
    ] {
        let mut bad = zip.clone();
        bad[at] ^= 1;
        assert!(verify(Cursor::new(&bad)).is_err(), "mutated byte {at}");
    }
    let mut link = zip.clone();
    link[central + 40..central + 42].copy_from_slice(&0o120777u16.to_le_bytes());
    assert!(verify(Cursor::new(&link)).is_err());
    for len in [0, 1, 21, 22, central, zip.len() - 1] {
        assert!(verify(Cursor::new(&zip[..len])).is_err());
    }
    let mut corrupt = zip.clone();
    corrupt[80] ^= 1;
    assert_eq!(verify(Cursor::new(corrupt)).unwrap_err().code, "BAD_DIGEST");
    zip.push(0);
    assert!(verify(Cursor::new(zip)).is_err());
}

#[test]
fn matching_hash_does_not_make_bad_content_valid() {
    for path in [
        "assets/hide.js",
        "assets/inner.zip",
        "assets/hide.wasm",
        "assets/hide.html",
    ] {
        assert_eq!(
            edit(|m| m["files"][0]["path"] = json!(path))
                .unwrap_err()
                .code,
            "ASSET_UNSUPPORTED"
        );
    }
    assert_eq!(
        edit(|m| m["files"][0]["mime"] = json!("text/html"))
            .unwrap_err()
            .code,
        "ASSET_UNSUPPORTED"
    );
    let mut huge = COVER.to_vec();
    huge[26..28].copy_from_slice(&2049u16.to_le_bytes());
    let oversized = edit(|m| m["files"][0]["sha256"] = json!(sha256(&huge))).unwrap();
    assert_eq!(
        oversized
            .pack(Vec::new(), |_| Ok(Cursor::new(&huge)))
            .unwrap_err()
            .code,
        "DECODE_LIMIT"
    );
    let mut corrupt = COVER.to_vec();
    corrupt[23] ^= 1;
    for bytes in [b"<html>active</html>".as_slice(), b"PK\x03\x04", &corrupt] {
        let m = edit(|m| {
            m["files"][0]["bytes"] = json!(bytes.len());
            m["files"][0]["sha256"] = json!(sha256(bytes));
        })
        .unwrap();
        assert_eq!(
            m.pack(Vec::new(), |_| Ok(Cursor::new(bytes)))
                .unwrap_err()
                .code,
            "INVALID_ASSET"
        );
    }
}
