use serde_json::{from_value, json, to_value};
use weft_spec::{GameSpec, SceneSpec};

#[test]
fn legacy_and_scene_documents_are_distinct_and_round_trip() {
    let old = json!({"theme":"sky","mode":"collect","time":45,"target":10,
        "lives":3,"speed":2,"item":"star"});
    let scene = json!({"version":2,"mode":"scene","theme":"wood","time":30,
    "entities":[
        {"id":"a","kind":"key","x":180,"y":200,"visible":true,"enabled":true},
        {"id":"b","kind":"door","x":660,"y":270,"visible":true,"enabled":false}
    ],"rules":[
        {"event":"tap","source":"a","action":"take"},
        {"event":"count","value":1,"target":"b","action":"activate"},
        {"event":"tap","source":"b","action":"win"}
    ]});
    assert_eq!(to_value(GameSpec::default()).unwrap(), old);
    let loaded = from_value::<SceneSpec>(scene.clone()).unwrap();
    assert_eq!(to_value(loaded).unwrap(), scene);
    assert!(from_value::<GameSpec>(scene.clone()).is_err());
    assert!(from_value::<SceneSpec>(old).is_err());
    let mut invalid = scene;
    invalid["rules"][0]["script"] = json!("unsupported");
    assert!(from_value::<SceneSpec>(invalid).is_err());
}

#[test]
fn salvage_v1_reopens_with_seven_fields() {
    let saved = json!({"theme":"sky","mode":"salvage","time":45,"target":60,
        "lives":3,"speed":2,"item":"mail"});
    let cfg = from_value::<GameSpec>(saved.clone()).unwrap();
    assert_eq!(to_value(cfg).unwrap(), saved);
    assert_eq!(weft_engine::Game::new(cfg, 123).snapshot().count, 0);
}
