use serde_json::json;
use weft_spec::{
    BehaviorAction, BehaviorCondition, BehaviorEvent, BehaviorSpec, BehaviorTrigger, NamedCounter,
    NamedTimer, NamedVariable, SceneSpec,
};

#[test]
fn behavior_protocol_is_versioned_and_round_trips_named_state() {
    let spec = BehaviorSpec {
        version: 1,
        counters: vec![NamedCounter {
            id: "keys".into(),
            value: 0,
            target: 3,
        }],
        variables: vec![NamedVariable {
            id: "battery".into(),
            value: 0,
        }],
        timers: vec![NamedTimer {
            id: "escape".into(),
            duration: 30,
        }],
        events: vec![BehaviorEvent {
            id: "collect-key".into(),
            trigger: BehaviorTrigger::Interact {
                entity: "key-1".into(),
            },
            conditions: vec![BehaviorCondition::Always],
            actions: vec![BehaviorAction::IncrementCounter {
                counter: "keys".into(),
                amount: 1,
            }],
        }],
    };
    let json = serde_json::to_value(&spec).unwrap();
    assert_eq!(json["version"], 1);
    assert_eq!(
        serde_json::from_value::<BehaviorSpec>(json.clone()).unwrap(),
        spec
    );
    assert_eq!(BehaviorSpec::migrate_json(json).unwrap(), spec);
}

#[test]
fn legacy_scene_v2_round_trips_without_behavior_data() {
    let wire = json!({
        "version": 2,
        "mode": "scene",
        "theme": "wood",
        "time": 30,
        "entities": [
            {"id":"item","kind":"key","x":180,"y":200,"visible":true,"enabled":true},
            {"id":"exit","kind":"door","x":660,"y":270,"visible":false,"enabled":false}
        ],
        "rules": [
            {"event":"tap","source":"item","action":"take"},
            {"event":"count","value":1,"target":"exit","action":"activate"},
            {"event":"tap","source":"exit","action":"win"}
        ]
    });
    let scene = serde_json::from_value::<SceneSpec>(wire.clone()).unwrap();
    assert!(scene.behaviors.is_none());
    assert_eq!(serde_json::to_value(&scene).unwrap(), wire);
    let mut invalid = wire;
    invalid["behaviors"] = json!(null);
    assert!(serde_json::from_value::<SceneSpec>(invalid).is_err());
}

#[test]
fn behavior_migration_adds_the_current_version_only_at_the_boundary() {
    let legacy = json!({
        "counters": [],
        "variables": [],
        "timers": [],
        "events": []
    });
    let migrated = BehaviorSpec::migrate_json(legacy).unwrap();
    assert_eq!(migrated.version, 1);
    assert!(
        BehaviorSpec::migrate_json(json!({
            "version": 7,
            "counters": [],
            "variables": [],
            "timers": [],
            "events": []
        }))
        .is_err()
    );
}

#[test]
fn malformed_blocks_fail_instead_of_becoming_legacy_scenes() {
    for input in [json!(null), json!([]), json!(1), json!("bad")] {
        assert!(BehaviorSpec::migrate_json(input).is_err());
    }
    for island in [true, false] {
        let old = weft_rules::spatial::preset(island);
        let v4 = weft_engine::spatial::upgrade(&old).unwrap();
        for scene in [old, v4] {
            let mut wire = json!(scene);
            assert!(wire.get("behaviors").is_none());
            assert_eq!(
                serde_json::from_value::<weft_spec::Scene3dSpec>(wire.clone()).unwrap(),
                scene
            );
            wire["behaviors"] = json!(null);
            assert!(serde_json::from_value::<weft_spec::Scene3dSpec>(wire).is_err());
        }
    }
    let block = json!({"counters":[],"variables":[],"timers":[],"events":[]});
    assert!(serde_json::from_value::<BehaviorSpec>(block.clone()).is_err());
    let migrated = BehaviorSpec::migrate_json(block).unwrap();
    assert_eq!(
        BehaviorSpec::migrate_json(json!(migrated)).unwrap(),
        migrated
    );
    let mut invalid = json!(migrated);
    invalid["script"] = json!("unknown");
    assert!(BehaviorSpec::migrate_json(invalid).is_err());
}
