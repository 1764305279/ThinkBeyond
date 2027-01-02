use serde_json::json;
use weft_engine::{Game, Outcome};
use weft_spec::{GameSpec, Mode};

use weft_engine::Point;
use weft_spec::effects::{Effects, MAX_PARTICLES};

const STILL: Point = Point { x: 0., y: 0. };

fn sprite() -> serde_json::Value {
    json!({"id":"cue","version":1,"preset":"sprite","delayMs":50,
        "params":{"asset":"act-walk","frames":4,"durationMs":200,"radiusPx":80}})
}

#[test]
fn sprites_use_the_same_clock_in_preview_and_game_without_affecting_play() {
    let fx = configured(json!([sprite()]), json!([]));
    let mut game = Game::with_effects(tap_spec(), 7, fx.clone(), false).unwrap();
    let mut plain = Game::new(tap_spec(), 7);
    let mut preview =
        weft_engine::Preview::new(fx.clone(), weft_spec::effects::Event::Pickup, false).unwrap();
    game.tap(290., 280.);
    plain.tap(290., 280.);
    assert_eq!(json!(game.feedback())["layers"][0]["alpha"], 0.);
    for index in 0..4 {
        game.step(0.05, 0, 0, None);
        plain.step(0.05, 0, 0, None);
        assert_eq!(game.snapshot(), plain.snapshot());
        let layer = &json!(game.feedback())["layers"][0];
        assert_eq!(layer["kind"], "sprite");
        assert_eq!(layer["asset"], "act-walk");
        assert_eq!(layer["center"], json!({"x":290.0,"y":280.0}));
        assert_eq!(layer["frame"], index);
        assert_eq!(
            layer["frame"],
            json!(preview.advance(0.05))["layers"][0]["frame"]
        );
        assert!(layer["alpha"].as_f64().unwrap() > 0.);
    }
    game.step(0.05, 0, 0, None);
    assert!(!game.feedback().active());
    let mut still = Game::with_effects(tap_spec(), 7, fx, true).unwrap();
    still.tap(290., 280.);
    still.step(0.06, 0, 0, None);
    assert_eq!(still.feedback().bursts[0].particles.len(), 1);
    assert_eq!(still.feedback().offset, STILL);
}

#[test]
fn sprite_rejects_paths_urls_extra_payload_and_out_of_bounds_values() {
    for (key, value) in [
        ("asset", json!("")),
        ("asset", json!("../walk")),
        ("asset", json!("https://example.org")),
        ("asset", json!("a".repeat(65))),
        ("frames", json!(0)),
        ("frames", json!(257)),
        ("radiusPx", json!(0)),
        ("radiusPx", json!(481)),
        ("src", json!("data:image/webp")),
    ] {
        let mut layer = sprite();
        layer["params"][key] = value;
        let parsed = serde_json::from_value::<Effects>(json!({"schemaVersion":1,"pickup":[layer]}));
        assert!(
            parsed.is_err() || parsed.unwrap().validate().is_err(),
            "{key}"
        );
    }
}

fn motif() -> serde_json::Value {
    json!({"id":"blade","version":1,"preset":"motif","delayMs":50,
        "params":{"style":"slash","color":"#ff6611","accent":"#ffcc99",
            "durationMs":400,"radiusPx":120}})
}

#[test]
fn motif_is_a_validated_decoration_and_replays_at_the_hit_point() {
    let fx = configured(json!([motif()]), json!([]));
    let mut game = Game::with_effects(tap_spec(), 7, fx.clone(), false).unwrap();
    let mut plain = Game::new(tap_spec(), 7);
    let mut preview =
        weft_engine::Preview::new(fx.clone(), weft_spec::effects::Event::Pickup, false).unwrap();
    game.tap(290., 280.);
    plain.tap(290., 280.);
    assert_eq!(json!(game.feedback())["layers"][0]["marks"], json!([]));
    for i in 1..=9 {
        game.step(0.05, 0, 0, None);
        plain.step(0.05, 0, 0, None);
        assert_eq!(game.snapshot(), plain.snapshot());
        let frame = json!(game.feedback());
        let sample = json!(preview.advance(0.05));
        assert_eq!(frame["layers"][0]["marks"], sample["layers"][0]["marks"]);
        if i == 4 {
            let layer = &frame["layers"][0];
            assert_eq!(layer["kind"], "motif");
            assert_eq!(layer["center"], json!({"x":290.0,"y":280.0}));
            assert!(layer["marks"].as_array().unwrap().len() > 4);
        }
    }
    assert!(!game.feedback().active());
    let mut still = Game::with_effects(tap_spec(), 7, fx, true).unwrap();
    still.tap(290., 280.);
    still.step(0.06, 0, 0, None);
    assert_eq!(still.feedback().bursts[0].particles.len(), 1);
    assert_eq!(still.feedback().offset, STILL);
}

#[test]
fn motif_rejects_unrecognized_shapes_and_invalid_dimensions_or_paint() {
    for (key, value) in [
        ("style", json!("unknown")),
        ("color", json!("blue")),
        ("accent", json!("#fff")),
        ("radiusPx", json!(0)),
        ("radiusPx", json!(481)),
        ("durationMs", json!(2951)),
        ("extra", json!("bad")),
    ] {
        let mut layer = motif();
        layer["params"][key] = value;
        let parsed = serde_json::from_value::<Effects>(json!({"schemaVersion":1,"pickup":[layer]}));
        assert!(
            parsed.is_err() || parsed.unwrap().validate().is_err(),
            "{key}"
        );
    }
}

fn custom(count: usize) -> serde_json::Value {
    json!({"preset":"burst", "id":"sparks", "version":1, "delayMs":80,
        "params":{"color":"#3366FF", "count":count, "durationMs":500}})
}

fn configured(pickup: serde_json::Value, damage: serde_json::Value) -> Effects {
    serde_json::from_value(json!({"schemaVersion":1,"pickup":pickup,"damage":damage})).unwrap()
}

#[test]
fn effective_hits_only_and_separate_clock_for_final_hit() {
    let mut game = Game::new(
        GameSpec {
            target: 2,
            ..tap_spec()
        },
        7,
    );
    game.tap(0., 0.);
    assert!(!game.feedback().active());
    game.tap(456., 368.);
    assert_eq!(game.feedback().bursts[0].color, "#ff4061");
    assert_ne!(game.feedback().offset, STILL);
    for _ in 0..4 {
        game.step(0.05, 0, 0, None);
    }
    assert_eq!(game.feedback().offset, STILL);
    assert_eq!(game.feedback().bursts[0].particles.len(), 12);
    for _ in 0..6 {
        game.step(0.05, 0, 0, None);
    }
    assert!(!game.feedback().active());
    game.tap(290., 280.);
    assert_eq!(game.feedback().bursts[0].color, "#fff6a6");
    let before = json!(game.feedback());
    game.settle(0.06);
    game.step(0., 0, 0, None);
    game.tap(290., 280.);
    assert_eq!(json!(game.feedback()), before);
    game.tap(720., 177.);
    assert_eq!(game.feedback().bursts.len(), 2);
    assert_eq!(game.snapshot().outcome, Outcome::Won);
    let terminal = json!(game.snapshot());
    for _ in 0..10 {
        game.settle(0.05);
    }
    assert!(!game.feedback().active());
    assert_eq!(json!(game.snapshot()), terminal);
    assert!(!Game::new(tap_spec(), 7).feedback().active());
}

#[test]
fn repeated_snapshots_do_not_reemit_or_consume_delayed_particles() {
    let effects = configured(json!([custom(8)]), json!([]));
    let mut game = Game::with_effects(tap_spec(), 8, effects, false).unwrap();
    game.tap(456., 368.);
    assert!(!game.feedback().active());
    game.tap(290., 280.);
    let start = json!(game.feedback());
    for _ in 0..10 {
        assert_eq!(game.snapshot().events.len(), 1);
        assert_eq!(json!(game.feedback()), start);
    }
    game.step(0.06, 0, 0, None);
    assert_eq!(game.feedback().bursts[0].alpha, 0.);
    game.step(0.02, 0, 0, None);
    let cloud = &game.feedback().bursts[0];
    assert_eq!(cloud.color, "#3366FF");
    assert_eq!(cloud.particles.len(), 8);
    assert_eq!(cloud.particles[0].x, 290.);
    assert_eq!(cloud.alpha, 1.);
    game.step(0.03, 0, 0, None);
    assert_ne!(game.feedback().bursts[0].particles[0].x, 290.);
    assert_eq!(game.feedback().bursts.len(), 1);
}

#[test]
fn reduced_motion_keeps_only_a_fixed_marker_and_concurrent_bursts_are_bounded() {
    let mut reduced = Game::with_effects(tap_spec(), 3, Effects::default(), true).unwrap();
    reduced.tap(456., 368.);
    reduced.step(0.06, 0, 0, None);
    let frame = reduced.feedback();
    assert_eq!(frame.offset, STILL);
    assert_eq!(frame.bursts[0].particles.len(), 1);
    let p = &frame.bursts[0].particles[0];
    assert_eq!((p.x, p.y), (456., 368.));

    let layers: Vec<_> = (0..4)
        .map(|i| {
            let mut layer = custom(64);
            layer["id"] = json!(i.to_string());
            layer
        })
        .collect();
    let mut game =
        Game::with_effects(tap_spec(), 3, configured(json!(layers), json!(null)), false).unwrap();
    game.tap(290., 280.);
    game.tap(720., 177.);
    game.tap(456., 368.);
    assert_eq!(game.snapshot().count, 2);
    assert_eq!(game.snapshot().hp, 2);
    assert_eq!(
        game.feedback()
            .bursts
            .iter()
            .map(|b| b.particles.len())
            .sum::<usize>(),
        MAX_PARTICLES
    );
    assert_ne!(game.feedback().offset, STILL);
}

#[test]
fn identical_gameplay_with_defaults_overrides_disabled_and_reduced_motion() {
    for mode in [Mode::Tap, Mode::Collect, Mode::Avoid] {
        let spec = GameSpec {
            mode,
            time: 10,
            target: 5,
            ..tap_spec()
        };
        let mut games = [
            Game::new(spec, 42),
            Game::with_effects(
                spec,
                42,
                configured(json!([custom(47)]), json!([custom(19)])),
                false,
            )
            .unwrap(),
            Game::with_effects(spec, 42, configured(json!([]), json!([])), false).unwrap(),
            Game::with_effects(spec, 42, Effects::default(), true).unwrap(),
            Game::new(spec, 42),
        ];
        for i in 0..210 {
            for game in &mut games {
                if mode == Mode::Tap && i % 11 == 0 {
                    if let Some(p) = game.snapshot().objects.first().copied() {
                        game.tap(p.x, p.y);
                    }
                } else {
                    game.step(0.06, 0, 0, Some((200., 250.)));
                }
            }
            for game in &games[1..] {
                assert_eq!(game.snapshot(), games[0].snapshot());
            }
            assert_eq!(games[0].feedback(), games[4].feedback());
            assert!(!games[2].feedback().active());
        }
        assert_ne!(games[0].snapshot().outcome, Outcome::Running);
    }
}

#[test]
fn malformed_or_excessive_layers_never_start_a_game() {
    let shake = json!({"id":"screen","version":1,"preset":"shake","params":{"durationMs":200,"amplitudePx":5}});
    let mut old = custom(8);
    old["version"] = json!(2);
    let mut late = custom(8);
    late["delayMs"] = json!(2501);
    let mut bad_color = custom(8);
    bad_color["params"]["color"] = json!("#ff00zz");
    for layers in [
        json!([custom(0)]),
        json!([custom(65)]),
        json!([shake]),
        json!([old]),
        json!([late]),
        json!([bad_color]),
        json!([custom(1), custom(2)]),
        json!(vec![custom(1); 5]),
    ] {
        assert!(Game::with_effects(tap_spec(), 1, configured(layers, json!(null)), false).is_err());
    }
    assert!(configured(json!(null), json!([shake])).validate().is_ok());
    assert!(
        Effects {
            schema_version: 2,
            ..Effects::default()
        }
        .validate()
        .is_err()
    );
    let mut unknown = custom(1);
    unknown["params"]["target"] = json!(5);
    for item in [unknown, json!({"preset":"other"}), json!({"delayMs":-1})] {
        assert!(
            serde_json::from_value::<Effects>(json!({"schemaVersion":1,"pickup":[item]})).is_err()
        );
    }
}

fn tap_spec() -> GameSpec {
    serde_json::from_value(json!({
        "theme": "wood", "mode": "tap", "time": 30, "target": 12,
        "lives": 3, "speed": 2, "item": "light"
    }))
    .unwrap()
}

#[test]
fn seven_field_works_and_hits_survive_repeated_reads() {
    let spec = tap_spec();
    let mut wire = json!(spec);
    assert_eq!(wire.as_object().unwrap().len(), 7);
    wire["effects"] = json!({});
    assert!(serde_json::from_value::<GameSpec>(wire).is_err());
    let mut game = Game::new(spec, 13);
    game.tap(290., 280.);
    let hit = game.snapshot();
    assert_eq!(hit, game.snapshot());
    assert_eq!(hit.events.len(), 1);
    assert_eq!(hit.count, 1);
    game.tap(290., 280.);
    assert!(game.snapshot().events.is_empty());
    game.tap(720., 177.);
    assert_eq!(game.snapshot().count, 2);
    assert_eq!(game.snapshot().time, 0.);
}

#[test]
fn flight_and_survival_replay_baseline() {
    for mode in [Mode::Collect, Mode::Avoid] {
        let spec = GameSpec {
            mode,
            target: 1,
            lives: 9,
            time: 10,
            ..tap_spec()
        };
        let mut game = Game::new(spec, 1);
        for _ in 0..201 {
            game.step(0.05, 0, 0, Some((200., 250.)));
        }
        assert_eq!(game.snapshot().outcome, Outcome::Won);
        assert_eq!(game.snapshot().count, i32::from(mode == Mode::Collect));
    }
}
