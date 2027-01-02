use serde_json::{Value, json};
use weft_wasm::bridge::Bridge;

fn call(bridge: &mut Bridge, request: Value) -> Value {
    serde_json::from_str(&bridge.call(request.to_string().as_bytes())).unwrap()
}

fn decode(bridge: &mut Bridge, text: &str) -> Value {
    let result = call(bridge, json!({"op":"decodePhysics", "text":text}));
    assert_eq!(result["error"], "");
    result["cfg"].clone()
}

fn rejected(reply: Value) {
    assert!(reply["error"].as_str().is_some_and(|s| !s.is_empty()));
    assert!(reply.get("id").is_none());
}

#[test]
fn physics_rejects_ambiguous_edits_and_unknown_versions_before_play() {
    let b = &mut Bridge::default();
    for (text, expected) in [("打台球和篮球", true), ("投篮", true), ("森林寻宝", false)]
    {
        assert_eq!(
            call(b, json!({"op":"mentionsPhysics", "text":text})),
            expected
        );
    }
    let cfg = decode(b, "打篮球");
    let check = |op, cfg: &Value| json!({"op":op, "cfg":cfg});
    assert_eq!(call(b, check("validatePhysics", &cfg))["error"], "");
    rejected(call(
        b,
        json!({"op":"decodePhysics", "old":cfg, "text":"打篮球和台球"}),
    ));
    let mut future = cfg.clone();
    future["version"] = json!(99);
    rejected(call(b, check("validatePhysics", &future)));
    rejected(call(b, check("newPhysics", &future)));
    let id = call(b, check("newPhysics", &cfg))["id"].as_u64().unwrap();
    assert_eq!(call(b, json!({"op":"snapshot", "id":id}))["goal"], 8);
}

#[test]
fn physics_aim_pause_and_release_are_scoped_to_one_court() {
    let b = &mut Bridge::default();
    let mut start = |text| {
        let cfg = decode(b, text);
        call(b, json!({"op":"newPhysics", "cfg":cfg}))["id"]
            .as_u64()
            .unwrap()
    };
    let hoops = start("打篮球");
    let pool = start("台球，60秒内打进3个球");
    assert_ne!(hoops, pool);
    let snapshot = |id| json!({"op":"snapshot", "id":id});
    let aim = json!({"op":"physicsAim", "id":hoops, "delta":[96,-128]});
    let shot = |ms| json!({"op":"physicsFrame", "id":hoops, "ms":ms, "shot":[96,-128]});
    let waiting = call(b, snapshot(pool));
    assert_eq!(waiting["goal"], 3);
    let original = call(b, snapshot(hoops));
    let guide = call(b, aim.clone());
    assert!(!guide["points"].as_array().unwrap().is_empty());
    rejected(call(b, json!({"op":"frame", "id":hoops, "ms":0})));
    assert_eq!(call(b, snapshot(hoops)), original);

    assert!(call(b, json!({"op":"pause", "id":hoops})).is_null());
    let paused = call(b, snapshot(hoops));
    assert_eq!(paused["paused"], true);
    assert!(call(b, aim.clone()).is_null());
    assert_eq!(call(b, shot(9000)), paused);
    assert!(call(b, json!({"op":"resume", "id":hoops})).is_null());
    // Frame times are relative to the most recent resume.
    assert_eq!(call(b, shot(0))["shots"], 1);
    assert_eq!(call(b, shot(20))["shots"], 1);
    assert!(call(b, json!({"op":"free", "id":hoops})).is_null());
    rejected(call(b, aim));
    rejected(call(b, shot(9060)));
    assert_eq!(call(b, snapshot(pool)), waiting);
    let first = call(
        b,
        json!({"op":"physicsFrame", "id":pool, "ms":0, "shot":[96,-96]}),
    );
    assert_eq!(first["shots"], 1);
    assert!(call(b, json!({"op":"free", "id":pool})).is_null());
}
