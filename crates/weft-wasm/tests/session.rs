use serde_json::{Value, json};
use weft_spec::package::Manifest;
use weft_wasm::bridge::{MAX_REQUEST, MAX_RESPONSE, SessionBridge};

const FIXTURE: &[u8] = include_bytes!("../../weft-spec/tests/fixtures/a03/manifest.json");

fn setup(change: impl FnOnce(&mut Value)) -> (SessionBridge, Value) {
    let mut input: Value = serde_json::from_slice(FIXTURE).unwrap();
    change(&mut input);
    let manifest = Manifest::parse(&serde_json::to_vec(&input).unwrap()).unwrap();
    let init = json!({
        "releaseId":"r_test","manifestHash":manifest.manifest_hash(),
        "values":manifest.params.values,"seed":42,"simulation":"fixed60.v1",
        "assets":[],"grants":["input.pointer.v1","draw2d.v1","audio.cue.v1"],"save":null
    });
    (SessionBridge::new(manifest).unwrap(), init)
}

fn call(b: &mut SessionBridge, n: u64, op: &str, body: Value) -> Value {
    let r = json!({"v":1,"session":"s_test","seq":n,"op":op,"body":body});
    let bytes = b.call(&serde_json::to_vec(&r).unwrap());
    assert!((1..=MAX_RESPONSE).contains(&bytes.len()));
    let response: Value = serde_json::from_slice(&bytes).unwrap();
    for key in ["v", "session", "seq"] {
        assert_eq!(response[key], r[key]);
    }
    assert_eq!(response.as_object().unwrap().len(), 5);
    if response["ok"] == true {
        assert!(response.get("error").is_none());
        response["body"].clone()
    } else {
        assert_eq!(response["ok"], false);
        assert!(response.get("body").is_none());
        assert!(response["error"].get("field").is_some());
        assert_eq!(response["error"]["retryable"], false);
        response["error"]["code"].clone()
    }
}

fn down(x: i32, y: i32, sub: u16, order: u32) -> Value {
    json!({"type":"pointer.down","player":1,"id":7,"x":x,"y":y,"sub":sub,"order":order})
}

fn tick(n: u64, events: Vec<Value>) -> Value {
    json!({"tick":n,"events":events,"replies":[]})
}

#[test]
fn validate_init_pause_snapshot_resume_finish_stop() {
    let (ref mut b, mut init) = setup(|_| {});
    let mut values = init["values"].clone();
    values["time"] = 10.into();
    let result = call(b, 1, "validate", json!({"values":values,"schemaVersion":1}));
    assert_eq!(result["valid"], false);
    assert_eq!(result["issues"][0]["field"], "target");
    assert_eq!(result["issues"][0]["code"], "CONSTRAINT_FAILED");
    init["values"]["target"] = 2.into();
    let good = json!({"values":init["values"],"schemaVersion":1});
    assert_eq!(
        call(b, 2, "validate", good),
        json!({"valid":true,"issues":[]})
    );
    let ready = call(b, 3, "init", init);
    assert_eq!(ready["ready"], true);
    let initial = call(b, 4, "snapshot", json!({}));
    assert_eq!(initial["frame"], ready["frame"]);
    assert_eq!(initial["tick"], 0);
    assert_eq!(call(b, 5, "tick", tick(1, vec![])), "INVALID_STATE");
    assert_eq!(call(b, 6, "start", json!({})), json!({"tick":0}));
    let first = call(b, 7, "tick", tick(1, vec![down(290, 280, 12, 0)]));
    assert_eq!(first["status"], "running");
    assert_eq!(first["effects"], json!([{"op":"audio.cue","id":"pickup"}]));
    assert!(
        first["frame"]
            .as_array()
            .unwrap()
            .contains(&json!(["text", "1 / 2", 24, 32]))
    );
    let reason = json!({"reason":"user"});
    assert_eq!(call(b, 8, "pause", reason.clone()), json!({"tick":1}));
    assert_eq!(call(b, 9, "tick", tick(2, vec![])), "INVALID_STATE");
    let snap = call(b, 10, "snapshot", json!({}));
    assert_eq!(snap, call(b, 11, "snapshot", json!({})));
    assert_eq!(snap["stateHash"].as_str().unwrap().len(), 64);
    assert_ne!(snap["stateHash"], initial["stateHash"]);
    assert_eq!(call(b, 12, "resume", reason.clone()), json!({"tick":1}));
    assert_eq!(call(b, 13, "snapshot", json!({})), snap);
    assert_eq!(
        call(b, 14, "tick", tick(2, vec![down(720, 177, 0, 0)]))["status"],
        "won"
    );
    assert_eq!(call(b, 15, "tick", tick(3, vec![])), "INVALID_STATE");
    assert_eq!(call(b, 16, "snapshot", json!({}))["status"], "won");
    for n in 17..=18 {
        assert_eq!(call(b, n, "stop", reason.clone()), json!({"stopped":true}));
    }
    assert_eq!(call(b, 19, "snapshot", json!({})), "INVALID_STATE");
    assert_eq!(call(b, 20, "start", json!({})), "INVALID_STATE");
}

#[test]
fn rejects_stale_envelopes_unbound_metadata_and_bad_steps() {
    let (ref mut b, init) = setup(|_| {});
    for (data, code) in [
        (vec![255], "INVALID_REQUEST"),
        (br#"[1,"s_test",1,"start",{}]"#.to_vec(), "INVALID_REQUEST"),
        (vec![0; MAX_REQUEST + 1], "REQUEST_SIZE"),
        (
            br#"{"v":2,"session":"s_test","seq":1,"op":"start","body":{}}"#.to_vec(),
            "ABI_UNSUPPORTED",
        ),
    ] {
        assert_eq!(
            serde_json::from_slice::<Value>(&b.call(&data)).unwrap()["error"]["code"],
            code
        );
    }
    assert_eq!(call(b, 2, "init", init.clone()), "INVALID_SEQUENCE");
    let mut wrong = init.clone();
    wrong["manifestHash"] = "test".into();
    assert_eq!(call(b, 1, "init", wrong), "MANIFEST_MISMATCH");
    assert_eq!(call(b, 1, "init", init.clone()), "INVALID_SEQUENCE");
    let stale = br#"{"v":1,"session":"old","seq":2,"op":"stop","body":{"reason":"stale"}}"#;
    assert_eq!(
        serde_json::from_slice::<Value>(&b.call(stale)).unwrap()["error"]["code"],
        "SESSION_MISMATCH"
    );
    assert_eq!(call(b, 2, "unknown", json!({})), "UNKNOWN_OP");
    assert_eq!(call(b, 3, "init", init)["ready"], true);
    assert_eq!(call(b, 4, "start", json!([])), "INVALID_BODY");
    assert_eq!(call(b, 5, "start", json!({}))["tick"], 0);
    assert_eq!(call(b, 6, "tick", tick(2, vec![])), "INVALID_TICK");
    assert_eq!(
        call(b, 7, "tick", tick(1, vec![down(290, 280, 1, 0); 65])),
        "EVENT_LIMIT"
    );
    let contacts = (1..=5)
        .map(|i| {
            let mut p = down(290, 280, 0, i);
            p["id"] = i.into();
            p
        })
        .collect();
    assert_eq!(call(b, 8, "tick", tick(1, contacts)), "TOUCH_LIMIT");
    assert_eq!(
        call(b, 9, "tick", tick(1, vec![down(-1, 280, 0, 0)])),
        "INVALID_INPUT"
    );
    let mut reply = tick(1, vec![]);
    reply["replies"] = json!([{"requestId":1}]);
    assert_eq!(call(b, 10, "tick", reply), "UNEXPECTED_REPLY");
    assert_eq!(call(b, 11, "snapshot", json!({}))["tick"], 0);
}

#[test]
fn timestamp_order_and_muting_do_not_change_outcomes() {
    for (sub, order, expected) in [(1, 1, "won"), (2, 0, "won"), (2, 2, "lost")] {
        let (ref mut b, mut init) = setup(|_| {});
        init["values"]["target"] = 1.into();
        init["values"]["lives"] = 1.into();
        init["grants"] = json!(["draw2d.v1", "input.pointer.v1"]);
        assert_eq!(call(b, 1, "init", init)["ready"], true);
        call(b, 2, "start", json!({}));
        let events = vec![down(456, 368, 2, 1), down(290, 280, sub, order)];
        let result = call(b, 3, "tick", tick(1, events));
        assert_eq!(result["status"], expected);
        assert_eq!(result["effects"], json!([]));
    }
}

#[test]
fn session_retires_on_both_budget_faults() {
    let (ref mut b, init) = setup(|v| {
        let s = "x".repeat(2048);
        v["params"]["schema"]["properties"]["mode"]["const"] = json!(s);
        v["params"]["values"]["mode"] = json!(s);
        for n in 0..1024 {
            v["logic"]["initial"][format!("v{n}")] = json!("$mode");
        }
    });
    assert_eq!(call(b, 1, "init", init), "INIT_BUDGET_EXCEEDED");
    assert_eq!(call(b, 2, "start", json!({})), "INVALID_STATE");
    let (ref mut b, init) = setup(|v| {
        v["logic"]["rules"][0]["do"] = json!(vec![json!(["cue", "pickup"]); 2049]);
    });
    assert_eq!(call(b, 1, "init", init)["ready"], true);
    call(b, 2, "start", json!({}));
    assert_eq!(
        call(
            b,
            3,
            "tick",
            tick(1, vec![down(290, 280, 1, 0), down(720, 177, 2, 0)])
        ),
        "ACTION_BUDGET_EXCEEDED"
    );
    assert_eq!(call(b, 4, "snapshot", json!({})), "INVALID_STATE");
}

#[test]
fn capabilities_schema_and_asset_ownership_are_checked() {
    for (key, value, error) in [
        ("grants", json!(["draw2d.v1"]), "CAP_DENIED"),
        (
            "grants",
            json!(["draw2d.v1", "input.pointer.v1", "net.event.v1"]),
            "CAP_DENIED",
        ),
        (
            "assets",
            json!([{"id":"other","type":"image/webp","width":1,"height":1,"handle":2}]),
            "INVALID_ASSET",
        ),
        ("simulation", json!("other"), "SIMULATION_UNSUPPORTED"),
    ] {
        let (ref mut b, mut init) = setup(|_| {});
        init[key] = value;
        assert_eq!(call(b, 1, "init", init), error);
    }
    let (ref mut b, mut init) = setup(|_| {});
    assert_eq!(
        call(
            b,
            1,
            "validate",
            json!({"values":init["values"],"schemaVersion":2})
        )["issues"][0]["code"],
        "SCHEMA_VERSION"
    );
    init["values"]["time"] = 9.into();
    assert_eq!(call(b, 2, "init", init), "PARAM_OUT_OF_RANGE");
}
