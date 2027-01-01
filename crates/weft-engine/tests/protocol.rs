use serde_json::{from_value, json, to_value};
use weft_spec::{GameSpec, SceneSpec, WaterSpec};

#[test]
fn water_terrain_is_an_explicit_versioned_opt_in() {
    let mut cfg = to_value(WaterSpec::default()).unwrap();
    cfg["terrainSeed"] = json!(0);
    assert!(
        from_value::<WaterSpec>(cfg.clone())
            .unwrap()
            .validate()
            .is_err()
    );
    cfg["version"] = json!(2);
    let spec = from_value::<WaterSpec>(cfg.clone()).unwrap();
    assert!(spec.validate().is_ok());
    assert_eq!(to_value(spec).unwrap(), cfg);
    for bad in [
        json!(-1),
        json!(4294967296_u64),
        json!(1.5),
        json!("1"),
        json!(null),
    ] {
        cfg["terrainSeed"] = bad;
        assert!(!from_value::<WaterSpec>(cfg.clone()).is_ok_and(|spec| spec.validate().is_ok()));
    }
}

#[test]
fn water_settings_are_distinct_from_old_saves_and_exclude_play_state() {
    let cfg =
        json!({"version":1, "mode":"water", "theme":"wood", "time":60, "target":30, "level":1});
    assert_eq!(to_value(WaterSpec::default()).unwrap(), cfg);
    assert!(from_value::<GameSpec>(cfg.clone()).is_err());
    assert!(from_value::<SceneSpec>(cfg.clone()).is_err());
    let water = from_value::<WaterSpec>(cfg.clone()).unwrap();
    assert!(water.validate().is_ok());
    for (key, value) in [
        ("version", 2),
        ("level", 0),
        ("level", 4),
        ("time", 19),
        ("time", 181),
        ("target", 9),
        ("target", 41),
    ] {
        let mut invalid = cfg.clone();
        invalid[key] = json!(value);
        assert!(
            from_value::<WaterSpec>(invalid)
                .unwrap()
                .validate()
                .is_err()
        );
    }
    let mut live = cfg;
    live["count"] = json!(25);
    assert!(from_value::<WaterSpec>(live).is_err());
}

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
fn link_v1_pairs_fit_the_unchanged_classic_wire_format() {
    for (mode, target) in [
        ("link", 16),
        ("memory", 6),
        ("garden", 120),
        ("collect", 10),
    ] {
        let saved = json!({"theme":"neon","mode":mode,"time":45,"target":target,
            "lives":4,"speed":2,"item":"star"});
        let cfg = from_value::<GameSpec>(saved.clone()).unwrap();
        assert_eq!(to_value(cfg).unwrap(), saved);
    }
}

#[test]
fn garden_v1_and_legacy_lives_round_trip_independently() {
    let saved = json!({"theme":"wood","mode":"garden","time":45,"target":120,
        "lives":4,"speed":2,"item":"star"});
    let cfg = from_value::<GameSpec>(saved.clone()).unwrap();
    assert_eq!(to_value(cfg).unwrap(), saved);
    assert_eq!(weft_engine::Game::new(cfg, 7).snapshot().count, 0);
    let legacy = json!({"theme":"wood","mode":"tap","time":45,"target":10,
        "lives":9,"speed":2,"item":"star"});
    let cfg = from_value::<GameSpec>(legacy.clone()).unwrap();
    assert_eq!(to_value(cfg).unwrap(), legacy);
    assert_eq!(weft_engine::Game::new(cfg, 7).snapshot().hp, 9);
}

#[test]
fn salvage_v1_reopens_with_seven_fields() {
    let saved = json!({"theme":"sky","mode":"salvage","time":45,"target":60,
        "lives":3,"speed":2,"item":"mail"});
    let cfg = from_value::<GameSpec>(saved.clone()).unwrap();
    assert_eq!(to_value(cfg).unwrap(), saved);
    assert_eq!(weft_engine::Game::new(cfg, 123).snapshot().count, 0);
}
