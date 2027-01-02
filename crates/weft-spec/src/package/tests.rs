use super::*;
use serde_json::json;
use std::io::Cursor;

const COVER: &[u8] = include_bytes!("../../../../work/art/wood.webp");

fn packed() -> Vec<u8> {
    let mut bytes = vec![];
    Manifest::parse(A03)
        .unwrap()
        .pack(&mut bytes, |f| {
            assert_eq!(f.path, "assets/cover.webp");
            Ok(Cursor::new(COVER))
        })
        .unwrap();
    bytes
}

#[test]
fn zip_and_objects_have_identical_verified_content() {
    let first = packed();
    assert_eq!(first, packed());
    let m = verify(Cursor::new(&first)).unwrap();
    assert_eq!(m.manifest_hash(), VECTOR);
    assert_eq!(m.files[0].sha256, sha256(COVER));
    m.verify_objects(|digest| {
        assert_eq!(digest, sha256(COVER));
        Ok(Cursor::new(COVER))
    })
    .unwrap();
    let err = m
        .verify_objects::<Cursor<&[u8]>>(|_| Err(Error::new("MISSING_ASSET")))
        .unwrap_err();
    assert_eq!(err.code, "MISSING_ASSET");
    let err = m
        .verify_objects(|_| Ok(Cursor::new(&COVER[1..])))
        .unwrap_err();
    assert_eq!(err.code, "SIZE_MISMATCH");
    let mut corrupt = COVER.to_owned();
    corrupt[100] ^= 1;
    assert_eq!(
        m.verify_objects(|_| Ok(Cursor::new(&corrupt)))
            .unwrap_err()
            .code,
        "BAD_DIGEST"
    );
}

const A03: &[u8] = include_bytes!("../../tests/fixtures/a03/manifest.json");
const VECTOR: &str = "7d35e7e73799aa1a8475712ae6b96ce9277459063051ad13c19462bbe5c015e7";

fn edited(change: impl FnOnce(&mut Value)) -> Result<Manifest> {
    let mut v: Value = serde_json::from_slice(A03).unwrap();
    change(&mut v);
    Manifest::parse(&serde_json::to_vec(&v).unwrap())
}

fn invalid(path: &str, value: Value, code: &str) {
    let err = edited(|v| *v.pointer_mut(path).unwrap() = value).unwrap_err();
    assert_eq!(err.code, code, "{path}");
}

#[test]
fn a03_interop_vector_and_legacy_values() {
    let original = Manifest::parse(A03).unwrap();
    assert_eq!(original.manifest_hash(), VECTOR);
    assert_eq!(
        Manifest::parse(original.canonical_json())
            .unwrap()
            .manifest_hash(),
        VECTOR
    );
    assert_eq!(edited(|_| {}).unwrap().manifest_hash(), VECTOR);
    let game: crate::GameSpec =
        serde_json::from_value(serde_json::to_value(&original.params.values).unwrap()).unwrap();
    assert_eq!(game.time, 30);
    assert_eq!(game.target, 12);
    let remix = edited(|v| v["params"]["values"]["target"] = json!(8)).unwrap();
    assert_ne!(original.manifest_hash(), remix.manifest_hash());
    assert_eq!(original.files[0].sha256, remix.files[0].sha256);
}

#[test]
fn indirect_scene_resource_cannot_point_outside_the_package() {
    let err = edited(|v| {
        let url = json!("https://example.invalid/image.webp");
        v["params"]["schema"]["properties"]["item"]["enum"][0] = url.clone();
        v["params"]["values"]["item"] = url;
    })
    .unwrap_err();
    assert_eq!(err.code, "EXTERNAL_URL");
}

#[test]
fn constraints_point_to_the_parameter_and_do_not_round_toward_zero() {
    let e = edited(|v| v["params"]["values"]["time"] = json!(10)).unwrap_err();
    assert_eq!(e, Error::at("CONSTRAINT_FAILED", "target"));
    for (time, target, valid) in [
        (10, 9, true),
        (10, 10, false),
        (30, 35, true),
        (30, 36, false),
    ] {
        let m = edited(|v| {
            v["params"]["values"]["time"] = json!(time);
            v["params"]["values"]["target"] = json!(target);
        });
        assert_eq!(m.is_ok(), valid);
    }
    edited(|v| v["params"]["constraints"] = json!([["le", ["divFloor", -1, 2], -1]])).unwrap();
}

#[test]
fn expressions_and_event_table_are_closed() {
    for (expr, code) in [
        (json!(["le", "@hp", 0]), "UNKNOWN_VARIABLE"),
        (json!(["ge", "$missing", 1]), "UNKNOWN_VARIABLE"),
        (json!(["le", "$theme", 1]), "EXPR_TYPE"),
        (json!(["lt", 1, 2]), "UNKNOWN_OPERATOR"),
        (json!(["le", 1]), "EXPR_ARITY"),
        (
            json!(["le", ["mul", 4_000_000_000i64, 4_000_000_000i64], 1]),
            "EXPR_OVERFLOW",
        ),
        (json!(["le", ["sub", i64::MIN, 1], 0]), "EXPR_OVERFLOW"),
        (json!(["ge", ["divFloor", 7, 0], 1]), "INVALID_DIVISOR"),
        (json!(["ge", ["divFloor", 7, -1], 1]), "INVALID_DIVISOR"),
        (json!(["mul", 1, 1]), "EXPR_TYPE"),
    ] {
        invalid("/params/constraints/0", expr, code);
    }
    invalid("/logic/rules/0/on", json!("repeat"), "UNKNOWN_EVENT");
    invalid(
        "/logic/rules/0/do/0",
        json!(["call", "afterHit"]),
        "INVALID_ACTION",
    );
    invalid(
        "/logic/rules/0/do/0",
        json!(["add", "new", 1]),
        "UNKNOWN_VARIABLE",
    );
    invalid(
        "/logic/rules/0/do/0",
        json!(["cue", "not-approved"]),
        "UNKNOWN_CUE",
    );
    invalid("/logic/initial/score", json!(false), "EXPR_TYPE");
    let mut deep = json!(1);
    let mut wide = json!(1);
    for _ in 0..7 {
        deep = json!(["mul", deep, 1]);
    }
    for _ in 0..5 {
        wide = json!(["mul", wide, wide]);
    }
    invalid(
        "/params/constraints/0",
        json!(["le", deep, 2]),
        "EXPR_LIMIT",
    );
    invalid(
        "/params/constraints/0",
        json!(["le", wide, 2]),
        "EXPR_LIMIT",
    );
}
