use serde_json::{Value, json};
use weft_engine::spatial::{SpatialGame, validate};
use weft_spec::Scene3dSpec;

fn scene() -> Value {
    serde_json::from_str(include_str!("fixtures/rescue.json")).unwrap()
}
fn check(value: Value) -> Result<(), String> {
    let spec: Scene3dSpec = serde_json::from_value(value).map_err(|e| e.to_string())?;
    validate(&spec)
}

#[test]
fn children_follow_their_parent_without_rewriting_the_source() {
    let mut draft = scene();
    draft["entities"][1]["components"] = json!({"version":1,"parent":"key-1","reach":18});
    draft["entities"][1]["x"] = json!(0);
    draft["entities"][1]["z"] = json!(-20);
    check(draft.clone()).unwrap();
    draft["entities"][0]["x"] = json!(-50);
    check(draft.clone()).unwrap();
    draft["entities"][0]["components"] = json!({"version":1,"parent":"key-2"});
    assert!(check(draft.clone()).unwrap_err().contains("循环"));
    draft["entities"][0]["components"]["parent"] = json!("lost");
    assert!(check(draft).unwrap_err().contains("lost"));
}
#[test]
fn components_are_optional_bounded_and_versioned() {
    let original = scene();
    let spec: Scene3dSpec = serde_json::from_value(original.clone()).unwrap();
    assert_eq!(serde_json::to_value(&spec).unwrap(), original);
    assert!(SpatialGame::new(spec).is_ok());
    for invalid in [
        json!({"version":2}),
        json!({"version":1,"reach":0}),
        json!({"version":1,"collider":{"shape":"circle","radius":0}}),
        json!({"version":1,"collider":{"shape":"box","halfX":10,"halfZ":25}}),
        json!({"version":1,"parent":"key-1"}),
        json!({"version":1,"unknown":true}),
        Value::Null,
    ] {
        let mut draft = scene();
        draft["entities"][0]["components"] = invalid;
        assert!(check(draft).is_err());
    }
    let mut draft = scene();
    draft["entities"][0]["components"] =
        json!({"version":1,"collider":{"shape":"circle","radius":4,"solid":true,"opaque":true}});
    check(draft).unwrap();
}
