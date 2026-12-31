use serde_json::{Value, json};
use weft_engine::{
    run::{Project, Run},
    spatial::{Intent, SpatialGame, validate},
};
use weft_spec::{
    Scene3dSpec,
    input::{Device, Key, TimedInput},
};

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
        json!({"version":1,"sensor":true}),
        json!({"version":1,"sensor":true,"collider":{"shape":"circle","radius":4,"solid":true}}),
        json!({"version":1,"scale":200,"collider":{"shape":"circle","radius":10,"solid":true}}),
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

fn step(game: &mut SpatialGame, dx: f32, dz: f32, interact: bool) {
    game.advance(1. / 60., Intent { dx, dz, interact }).unwrap();
}

#[test]
fn scaled_circle_and_rotated_box_stop_motion_and_occlude_only_while_closed() {
    for mut component in [
        json!({"version":1,"scale":200,"collider":{"shape":"circle","radius":3,"solid":true}}),
        json!({"version":1,"yaw":90,"collider":{"shape":"box","halfX":6,"halfZ":2,"solid":true}}),
    ] {
        for opaque in [true, false] {
            let mut draft = scene();
            // Shorten the front object's reach to aim at the one behind it.
            component["reach"] = json!(5);
            component["collider"]["opaque"] = json!(opaque);
            draft["entities"][0]["components"] = component.clone();
            draft["entities"][1]["components"] = json!({"version":1,"reach":40});
            let mut game = SpatialGame::new(serde_json::from_value(draft).unwrap()).unwrap();
            for _ in 0..50 {
                step(&mut game, 0., -1., false);
            }
            // z = 0.5 m + 0.6 m obstacle + 0.23 m actor, within one 5 cm step.
            assert!((1.33..=1.38).contains(&game.snapshot().player[1]));
            assert_eq!(game.snapshot().nearby, (!opaque).then_some("key-2"));
            step(&mut game, 0., 0., true);
            assert_eq!(game.snapshot().rules.count, i32::from(!opaque));
        }

        let mut draft = scene();
        component["reach"] = json!(10);
        component["collider"]["opaque"] = json!(true);
        draft["entities"][0]["components"] = component;
        draft["entities"][1]["components"] = json!({"version":1,"reach":40});
        draft["behaviors"]["events"][0]["actions"] = json!([
            {"action":"set_entity_active","entity":"key-1","active":true},
            {"action":"set_entity_enabled","entity":"key-1","enabled":false}
        ]);
        let mut game = SpatialGame::new(serde_json::from_value(draft).unwrap()).unwrap();
        for _ in 0..30 {
            step(&mut game, 0., -1., false);
        }
        assert_eq!(game.snapshot().nearby, Some("key-1"));
        step(&mut game, 0., 0., true);
        assert_eq!(game.snapshot().nearby, Some("key-2"));
        for _ in 0..20 {
            step(&mut game, 0., -1., false);
        }
        assert!(game.snapshot().player[1] < 0.5);
    }
}

#[test]
fn revealing_a_solid_around_the_player_allows_escape_but_not_reentry() {
    for shape in [
        json!({"shape":"circle","radius":4,"solid":true}),
        json!({"shape":"box","halfX":5,"halfZ":4,"solid":true}),
    ] {
        let mut draft = scene();
        draft["entities"][0]["components"] = json!({"version":1,"collider":shape});
        draft["entities"][0]["visible"] = json!(false);
        draft["entities"][0]["enabled"] = json!(false);
        draft["entities"][1]["components"] = json!({"version":1,"reach":25});
        draft["behaviors"]["events"][1]["actions"] =
            json!([{"action":"set_entity_visible","entity":"key-1","visible":true}]);
        let mut game = SpatialGame::new(serde_json::from_value(draft).unwrap()).unwrap();
        for _ in 0..36 {
            step(&mut game, 0., -1., false);
        }
        let inside = game.snapshot().player;
        assert_eq!(game.snapshot().nearby, Some("key-2"));
        step(&mut game, 0., 0., true);
        assert!(game.snapshot().rules.entities[0].visible);
        step(&mut game, 0., -1., false);
        assert_eq!(game.snapshot().player, inside);
        for _ in 0..24 {
            step(&mut game, 0., 1., false);
        }
        assert!(game.snapshot().player[1] > 1.8);
        for _ in 0..24 {
            step(&mut game, 0., -1., false);
        }
        assert!((1.13..=1.18).contains(&game.snapshot().player[1]));
    }
}

fn repeatable_region(components: Value) -> Scene3dSpec {
    let mut draft = scene();
    draft["entities"][0]["components"] = components;
    draft["behaviors"]["events"][0]["actions"] =
        json!([{"action":"increment_counter","counter":"keys","amount":1}]);
    serde_json::from_value(draft).unwrap()
}

#[test]
fn entering_and_reentering_a_region_replays_identically_at_three_draw_rates() {
    use Key::{KeyE, KeyS, KeyW};
    let cfg = repeatable_region(json!({"version":1,"sensor":true,
        "collider":{"shape":"box","halfX":6,"halfZ":4}}));
    let mut baseline = None;
    for stride in [1, 2, 6] {
        let mut game = Run::new(Project::Spatial(cfg.clone()), 42).unwrap();
        let mut seq = 0;
        for tick in 1..=84 {
            let mut key = |code, down| {
                seq += 1;
                game.input(TimedInput {
                    ms: f64::from(tick - 1) * 1000. / 60.,
                    seq,
                    player: 1,
                    device: Device::Key { code, down },
                })
                .unwrap();
            };
            match tick {
                1 => key(KeyW, true),
                41 => key(KeyW, false),
                49 => key(KeyS, true),
                67 => {
                    key(KeyS, false);
                    key(KeyW, true);
                }
                _ => {}
            }
            // Pressing interact near or inside a sensor must not activate it.
            if [22, 42, 46].contains(&tick) {
                key(KeyE, true);
                key(KeyE, false);
            }
            if tick % stride == 0 {
                game.frame(f64::from(tick) * 1000. / 60.).unwrap();
            }
        }
        let replay = game.replay().unwrap();
        let hits: Vec<_> = replay
            .steps
            .iter()
            .enumerate()
            .flat_map(|(i, s)| s.objects.iter().map(move |id| (i + 1, id.as_str())))
            .collect();
        assert!(
            matches!(hits.as_slice(), [(32..=33, "key-1"), (76..=77, "key-1")]),
            "{hits:?}"
        );
        assert_eq!(json!(game.world().snapshot())["count"], 2);
        assert_eq!(game.verify().unwrap(), None);
        let trace = json!(replay);
        assert_eq!(&trace, baseline.get_or_insert(trace.clone()));
    }
}

#[test]
fn a_glancing_pass_through_a_small_sensor_counts_even_between_ticks() {
    let cfg = repeatable_region(json!({"version":1,"sensor":true,"scale":25,
        "collider":{"shape":"circle","radius":1}}));
    let mut game = SpatialGame::new(cfg).unwrap();
    // Offset the path by 2 cm. A 5 cm step crosses a 3 cm chord without
    // either endpoint being inside the 2.5 cm radius.
    step(&mut game, 0.4, -0.5, false);
    for _ in 0..39 {
        step(&mut game, 0., -1., false);
    }
    assert_eq!(game.snapshot().rules.count, 0);
    step(&mut game, 0., -1., false);
    assert_eq!(game.snapshot().rules.count, 1);
    step(&mut game, 0., 1., false);
    assert_eq!(game.snapshot().rules.count, 2);
}
