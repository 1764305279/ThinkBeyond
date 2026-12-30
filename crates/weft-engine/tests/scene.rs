use serde_json::json;
use weft_engine::{
    Outcome,
    scene::{SceneGame, validate},
};
use weft_spec::{
    CountAction, EntityKind, SceneEntity, SceneMode, SceneRule, SceneSpec, TapAction, Theme,
};

fn scene(
    kind: EntityKind,
    action: TapAction,
    count: i32,
    goal: EntityKind,
    visible: bool,
) -> SceneSpec {
    let mut spec = SceneSpec {
        version: 2,
        mode: SceneMode::Scene,
        theme: Theme::Wood,
        time: 10,
        entities: vec![SceneEntity {
            id: "exit".into(),
            kind: goal,
            x: 900,
            y: 470,
            visible,
            enabled: false,
        }],
        rules: vec![
            SceneRule::Count {
                value: count,
                target: "exit".into(),
                action: CountAction::Activate,
            },
            SceneRule::Tap {
                source: "exit".into(),
                action: TapAction::Win,
            },
        ],
        behaviors: None,
    };
    for i in 0..count {
        let id = format!("part_{i}");
        spec.entities.push(SceneEntity {
            id: id.clone(),
            kind,
            x: 60 + 100 * (i % 9),
            y: 100 + 100 * (i / 9),
            visible: true,
            enabled: true,
        });
        spec.rules.push(SceneRule::Tap { source: id, action });
    }
    spec
}

fn room() -> SceneSpec {
    scene(EntityKind::Key, TapAction::Take, 3, EntityKind::Door, true)
}

fn island() -> SceneSpec {
    SceneSpec {
        theme: Theme::Sea,
        ..scene(
            EntityKind::Beacon,
            TapAction::Light,
            2,
            EntityKind::Boat,
            false,
        )
    }
}

#[test]
fn room_and_island_share_the_same_execution_and_restart_contract() {
    for (spec, lights) in [(room(), false), (island(), true)] {
        let mut game = SceneGame::new(spec.clone()).unwrap();
        let mut entities =
            vec![json!({"id":"exit","visible":!lights,"enabled":false,"active":false})];
        for e in &spec.entities[1..] {
            entities.push(json!({"id":e.id,"visible":true,"enabled":true,"active":false}));
        }
        let initial = json!({"entities":entities,"time":0.0,"count":0,"outcome":"running"});
        let mut expected = initial.clone();
        assert_eq!(json!(game.snapshot()), expected);
        for (i, entity) in spec.entities.iter().skip(1).enumerate() {
            game.tap(900., 470.);
            assert_eq!(json!(game.snapshot()), expected, "early exit");
            game.step(0.5);
            expected["time"] = json!((i + 1) as f64 * 0.5);
            assert_eq!(json!(game.snapshot()), expected, "clock");
            game.tap(entity.x.into(), entity.y.into());
            expected["count"] = json!(i + 1);
            expected["entities"][i + 1] = json!({
                "id":entity.id,"visible":lights,"enabled":false,"active":lights
            });
            if i + 2 == spec.entities.len() {
                expected["entities"][0] =
                    json!({"id":"exit","visible":true,"enabled":true,"active":true});
            }
            assert_eq!(
                json!(game.snapshot()),
                expected,
                "first tap on {}",
                entity.id
            );
            game.tap(entity.x.into(), entity.y.into());
            assert_eq!(
                json!(game.snapshot()),
                expected,
                "repeat tap on {}",
                entity.id
            );
        }
        game.tap(900., 470.);
        expected["outcome"] = json!("won");
        assert_eq!(json!(game.snapshot()), expected);
        game.step(100.);
        game.tap(900., 470.);
        assert_eq!(json!(game.snapshot()), expected);
        assert_eq!(json!(SceneGame::new(spec).unwrap().snapshot()), initial);
    }
}

#[test]
fn rules_resolve_ids_in_any_order_and_ignore_artwork() {
    let mut spec = room();
    spec.rules[0] = SceneRule::Count {
        value: 1,
        target: "exit".into(),
        action: CountAction::Activate,
    };
    spec.rules[2] = SceneRule::Tap {
        source: "part_0".into(),
        action: TapAction::Light,
    };
    spec.entities[0].kind = EntityKind::Star;
    spec.rules.reverse();
    spec.entities.swap(0, 2);
    let mut game = SceneGame::new(spec).unwrap();
    game.tap(60., 100.);
    assert!(game.snapshot().entities[1].active);
    assert!(game.snapshot().entities[2].enabled);
    game.tap(160., 100.);
    assert_eq!(game.snapshot().count, 2);
    game.tap(900., 470.);
    assert_eq!(game.snapshot().outcome, Outcome::Won);
    game.tap(260., 100.);
    assert_eq!(game.snapshot().count, 2);
}

#[test]
fn timeout_freezes_each_scene_even_when_exit_is_active() {
    for spec in [room(), island()] {
        let mut game = SceneGame::new(spec.clone()).unwrap();
        for entity in &spec.entities[1..] {
            game.tap(entity.x.into(), entity.y.into());
        }
        for _ in 0..599 {
            game.step(1. / 60.);
        }
        assert_eq!(game.snapshot().outcome, Outcome::Running);
        game.step(1. / 60.);
        assert_eq!(game.snapshot().time, 10.);
        assert_eq!(game.snapshot().outcome, Outcome::Lost);
        let end = json!(game.snapshot());
        game.tap(900., 470.);
        game.step(1.);
        assert_eq!(json!(game.snapshot()), end);
        let mut restarted = SceneGame::new(spec).unwrap();
        restarted.step(f64::MAX);
        assert_eq!(restarted.snapshot().time, 10.);
        assert_eq!(restarted.snapshot().outcome, Outcome::Lost);
    }
}

#[test]
fn elapsed_time_survives_slow_update_rates() {
    for hz in [5, 10, 15, 30, 60, 120] {
        let mut game = SceneGame::new(room()).unwrap();
        for _ in 0..5 * hz {
            game.step(1. / f64::from(hz));
        }
        assert!((game.snapshot().time - 5.).abs() < 1e-9);
        game.step(5.);
        assert_eq!(game.snapshot().outcome, Outcome::Lost);
        assert_eq!(game.snapshot().time, 10.);
    }
}

#[test]
fn invalid_input_is_inert_and_last_tick_can_still_win() {
    let mut game = SceneGame::new(island()).unwrap();
    let before = json!(game.snapshot());
    for dt in [0., -1., f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
        game.step(dt);
    }
    game.tap(f64::NAN, 100.);
    game.tap(60., f64::INFINITY);
    game.tap(104., 100.);
    game.tap(60., 144.);
    assert_eq!(json!(game.snapshot()), before);
    game.step(9.999);
    game.tap(103.99, 100.);
    game.tap(160., 100.);
    game.tap(900., 470.);
    game.step(0.001);
    assert_eq!(game.snapshot().outcome, Outcome::Won);
    assert_eq!(game.snapshot().time, 9.999);
}

fn rejected(edit: impl FnOnce(&mut SceneSpec)) {
    let mut spec = room();
    edit(&mut spec);
    let err = validate(&spec).unwrap_err();
    assert!(!err.is_empty());
    assert_eq!(SceneGame::new(spec).err(), Some(err));
}

#[test]
fn reject_out_of_range_dimensions_and_ambiguous_objects() {
    rejected(|s| s.version = 1);
    for time in [9, 121] {
        rejected(|s| s.time = time);
    }
    for count in [0, 12] {
        rejected(|s| {
            *s = scene(
                EntityKind::Gem,
                TapAction::Take,
                count,
                EntityKind::Star,
                true,
            )
        });
    }
    for id in ["", "exit", "a/b", "x y", "钥匙", &"k".repeat(33)] {
        rejected(|s| {
            s.entities[1].id = id.into();
            s.rules[2] = SceneRule::Tap {
                source: id.into(),
                action: TapAction::Take,
            };
        });
    }
    for (x, y) in [
        (i32::MIN, 300),
        (901, 300),
        (700, 99),
        (700, i32::MAX),
        (147, 100),
        (124, 150),
    ] {
        rejected(|s| {
            s.entities[2].x = x;
            s.entities[2].y = y;
        });
    }
    let mut max = scene(EntityKind::Gem, TapAction::Take, 11, EntityKind::Star, true);
    max.time = 120;
    max.entities[2].x = 148;
    max.entities[1].id = "azZ_-012".repeat(4);
    max.rules[2] = SceneRule::Tap {
        source: max.entities[1].id.clone(),
        action: TapAction::Take,
    };
    let mut game = SceneGame::new(max).unwrap();
    game.tap(104., 100.);
    assert_eq!(game.snapshot().count, 0);
}

#[test]
fn reject_dangling_duplicate_and_unreachable_rules() {
    rejected(|s| s.rules.clear());
    rejected(|s| s.rules.push(s.rules[0].clone()));
    rejected(|s| s.rules[1] = s.rules[0].clone());
    rejected(|s| s.rules[2] = s.rules[3].clone());
    rejected(|s| {
        s.rules[3] = SceneRule::Tap {
            source: "gone".into(),
            action: TapAction::Take,
        }
    });
    for target in ["part_0", "gone"] {
        rejected(|s| {
            s.rules[0] = SceneRule::Count {
                target: target.into(),
                value: 2,
                action: CountAction::Activate,
            }
        });
    }
    for value in [i32::MIN, 0, 4, i32::MAX] {
        rejected(|s| {
            s.rules[0] = SceneRule::Count {
                target: "exit".into(),
                value,
                action: CountAction::Activate,
            }
        });
    }
    rejected(|s| s.entities[0].enabled = true);
    rejected(|s| s.entities[1].enabled = false);
    rejected(|s| s.entities[1].visible = false);
    rejected(|s| {
        s.rules[1] = SceneRule::Tap {
            source: "exit".into(),
            action: TapAction::Light,
        }
    });
    rejected(|s| {
        s.rules[2] = SceneRule::Tap {
            source: "part_0".into(),
            action: TapAction::Win,
        }
    });
}
