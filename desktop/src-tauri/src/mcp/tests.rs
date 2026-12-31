use super::*;
use crate::project::Project;
use weft_spec::GameSpec;

fn exchange(lines: &[&str]) -> Vec<Value> {
    let mut out = Vec::new();
    serve(lines.join("\r\n").as_bytes(), &mut out).unwrap();
    String::from_utf8(out)
        .unwrap()
        .lines()
        .map(|l| serde_json::from_str(l).unwrap())
        .collect()
}

#[test]
fn bounded_framing_recovers_and_notifications_stay_silent() {
    let results = exchange(&[
        "bad json",
        "[]",
        &"x".repeat(MAX_LINE * 2),
        r#"{"jsonrpc":"2.0","id":false,"method":"tools/list"}"#,
        r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#,
        r#"{"jsonrpc":"2.0","id":"early","method":"tools/list"}"#,
        r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}"#,
        r#"{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"protocolVersion":"future","capabilities":{},"clientInfo":{"name":"demo","version":"1"}}}"#,
        r#"{"jsonrpc":"2.0","id":3,"method":"tools/list"}"#,
        r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#,
        r#"{"jsonrpc":"2.0","method":"notifications/cancelled","params":{"requestId":123}}"#,
        r#"{"jsonrpc":"2.0","method":"tools/call","params":{"name":"thinkbeyond_close","arguments":{"id":1}}}"#,
        r#"{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"unknown"}}"#,
        r#"{"jsonrpc":"2.0","id":5,"method":"unknown"}"#,
        r#"{"jsonrpc":"2.0","id":6,"method":"ping"}"#,
    ]);
    assert_eq!(results.len(), 11);
    for (i, code) in [
        (0, -32700),
        (1, -32600),
        (2, -32600),
        (3, -32600),
        (4, -32002),
        (5, -32602),
        (7, -32002),
        (8, -32602),
        (9, -32601),
    ] {
        assert_eq!(results[i]["error"]["code"], code);
    }
    assert_eq!(results[4]["id"], "early");
    assert_eq!(results[6]["result"]["protocolVersion"], PROTOCOLS[0]);
    assert_eq!(results[10], json!({"jsonrpc":"2.0","id":6,"result":{}}));
}

fn call(engine: &mut runtime::Engine, name: &str, args: Value) -> tools::Reply {
    tools::call(engine, &format!("thinkbeyond_{name}"), &args).unwrap()
}

#[test]
fn desktop_roundtrip_preserves_only_valid_rules() {
    let engine = &mut runtime::Engine::default();
    let cfg = call(
        engine,
        "decode",
        json!({"text":"森林里点击 8 只萤火虫，限时 30 秒"}),
    )
    .unwrap()["cfg"]
        .clone();
    assert_eq!(cfg["mode"], "tap");
    let edit = call(
        engine,
        "decode",
        json!({"text":"改为 6 只萤火虫","old":cfg}),
    )
    .unwrap();
    assert_eq!(edit["cfg"]["target"], 6);
    assert_eq!(cfg["target"], 8);
    let result = call(engine, "project", json!({"title":"测试 / 寻宝","cfg":cfg})).unwrap();
    let bytes = serde_json::to_vec(&result["project"]).unwrap();
    let doc = Project::decode(&bytes).unwrap();
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join(result["fileName"].as_str().unwrap());
    doc.write(&path).unwrap();
    assert_eq!(doc, crate::project::read(&path).unwrap());
    assert_eq!(
        result["project"],
        json!({"format":"ThinkBeyond","version":1,"title":"测试 / 寻宝","versions":[cfg],"line":[]})
    );
    for args in [
        json!({"title":" ","cfg":cfg}),
        json!({"title":"测试","cfg":cfg,"path":"other.thinkbeyond"}),
        json!({"title":"测试","cfg":{"mode":"tap"}}),
    ] {
        assert!(call(engine, "project", args).is_err());
    }
}

#[test]
fn limits_invalid_controls_and_released_ids_cannot_mutate_games() {
    let engine = &mut runtime::Engine::default();
    let cfg = GameSpec::default();
    let start = json!({"cfg":cfg,"seed":42});
    for i in 1..=8 {
        assert_eq!(call(engine, "start", start.clone()).unwrap()["id"], i);
    }
    assert!(call(engine, "start", start.clone()).is_err());
    for args in [
        json!({"id":1,"frames":121}),
        json!({"id":1,"frames":0}),
        json!({"id":1,"dt":0.07}),
        json!({"id":1,"dt":0}),
        json!({"id":1,"input":{"op":"free"}}),
        json!({"id":1,"input":{"id":2}}),
        json!({"id":1,"input":{"dx":-2}}),
        json!({"id":1,"input":{"touch":{"x":1,"y":541}}}),
        json!({"id":1,"input":{"dx":0.5}}),
        json!({"id":1,"input":null}),
    ] {
        assert!(call(engine, "step", args.clone()).is_err(), "{args}");
    }
    let state = call(engine, "snapshot", json!({"id":1})).unwrap();
    assert_eq!(state["snapshot"]["time"], 0.0);
    assert!(call(engine, "tap", json!({"id":1,"x":-1,"y":1})).is_err());
    call(engine, "close", json!({"id":1})).unwrap();
    assert!(call(engine, "snapshot", json!({"id":1})).is_err());
    assert_eq!(call(engine, "start", start).unwrap()["id"], 9);
    let mut other = runtime::Engine::default();
    assert!(call(&mut other, "snapshot", json!({"id":2})).is_err());
    for i in [2, 3] {
        call(engine, "step", json!({"id":i,"input":{"dx":1},"frames":60})).unwrap();
    }
    let a = call(engine, "snapshot", json!({"id":2})).unwrap();
    let b = call(engine, "snapshot", json!({"id":3})).unwrap();
    assert_eq!(a["snapshot"], b["snapshot"]);
    assert_ne!(a["snapshot"], state["snapshot"]);
}

#[test]
fn playable_revisions_use_their_own_controls() {
    let engine = &mut runtime::Engine::default();
    let scene = call(
        engine,
        "decode",
        json!({"template":"scene3d","text":"做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去"}),
    )
    .unwrap();
    let cases = [
        (scene["cfg"].clone(), json!({"dx":1,"interact":true})),
        (
            json!({"mode":"duel","time":60,"hp":100}),
            json!({"inputs":[{"attack":true},{}]}),
        ),
        (
            json!({"mode":"badminton","players":1,"target":5}),
            json!({"inputs":[{"hit":true},{}]}),
        ),
        (
            json!({"mode":"duo","version":3,"theme":"wood","time":90,"level":1,"lives":3}),
            json!({"axes":[1,0]}),
        ),
        (
            json!({"mode":"water","version":1,"theme":"wood","time":60,"level":1,"target":30}),
            json!({}),
        ),
        (
            json!({"mode":"jump","theme":"wood","time":60,"target":1,"item":"star","speed":1,"lives":3}),
            json!({"jump":true}),
        ),
        (
            json!({"mode":"bubble","theme":"wood","time":60,"target":1,"item":"star","speed":1,"lives":3}),
            json!({"first":{"dir":1,"drop":true}}),
        ),
    ];
    for (cfg, input) in cases {
        let start = call(engine, "start", json!({"cfg":cfg})).unwrap();
        let id = &start["id"];
        let result = call(engine, "step", json!({"id":id,"frames":5,"input":input})).unwrap();
        assert_ne!(start["snapshot"], result["snapshot"]);
        if cfg["mode"] == "scene3d" {
            assert_eq!(result["snapshot"]["tick"], 5);
            assert_ne!(start["snapshot"]["player"], result["snapshot"]["player"]);
        }
        if cfg["mode"] == "water" {
            call(
                engine,
                "dig",
                json!({"id":id,"x":345,"y":120,"toX":460,"toY":360}),
            )
            .unwrap();
            call(engine, "next_level", json!({"id":id})).unwrap();
        }
        call(engine, "close", json!({"id":id})).unwrap();
    }
}
