use weft_engine::spatial::{self, Intent, SpatialGame};
use weft_rules::spatial::preset;
use weft_spec::{Scene3dSpec, SceneRule};

fn advance(game: &mut SpatialGame, dx: f32, dz: f32, ticks: usize) {
    for _ in 0..ticks {
        game.advance(
            1. / 60.,
            Intent {
                dx,
                dz,
                interact: false,
            },
        )
        .unwrap();
    }
}

fn interact(game: &mut SpatialGame) {
    game.advance(
        1. / 60.,
        Intent {
            interact: true,
            ..Intent::default()
        },
    )
    .unwrap();
}

fn rejected(cfg: Scene3dSpec, id: &str) {
    let error = spatial::validate(&cfg).unwrap_err();
    assert!(error.contains(id), "{error} should identify {id}");
    assert_eq!(SpatialGame::new(cfg).err(), Some(error));
}

#[test]
fn missing_references_identify_the_broken_rule_even_after_deletion() {
    let mut deleted = preset(false);
    deleted.entities.remove(1);
    rejected(deleted, "key-2");

    let mut dangling = preset(true);
    let SceneRule::Count { target, .. } = &mut dangling.rules[2] else {
        unreachable!()
    };
    *target = "missing-boat".into();
    rejected(dangling, "missing-boat");

    let mut duplicate = preset(false);
    duplicate.entities[1].id = "key-1".into();
    rejected(duplicate, "key-1");

    let mut missing = preset(false);
    missing.rules.remove(0);
    rejected(missing, "key-1");
}

#[test]
fn ids_survive_reordering_and_model_changes_without_sharing_pickup_state() {
    let original = preset(false);
    let mut copy = original.clone();
    copy.entities.reverse();
    copy.rules.rotate_left(2);
    copy.entities[3].model = preset(true).entities[0].model.clone();
    let mut game = SpatialGame::new(copy).unwrap();
    let other = SpatialGame::new(original).unwrap();
    advance(&mut game, 0., -1., 90);
    assert_eq!(game.snapshot().nearby, Some("key-1"));
    interact(&mut game);
    interact(&mut game);
    let snapshot = game.snapshot();
    assert_eq!(snapshot.rules.count, 1);
    for entity in snapshot.rules.entities {
        assert_eq!(entity.visible, entity.id != "key-1");
    }
    assert_eq!(other.snapshot().rules.count, 0);
    assert!(other.snapshot().rules.entities[0].enabled);
}

#[test]
fn wall_migration_is_explicit_idempotent_and_preserves_the_v3_wire_format() {
    for island in [false, true] {
        let old = preset(island);
        let json = serde_json::to_value(&old).unwrap();
        assert!(json.get("wall").is_none());
        let next = spatial::upgrade(&old).unwrap();
        assert_eq!(next.version, 4);
        assert_eq!(next.entities, old.entities);
        assert_eq!(next.rules, old.rules);
        assert_eq!(next.stage.id, "floor");
        assert_eq!(next.wall.as_ref().unwrap().model.id, "wall");
        assert_eq!(spatial::upgrade(&next).unwrap(), next);
        assert_eq!(
            serde_json::from_value::<Scene3dSpec>(serde_json::json!(next)).unwrap(),
            next
        );
        assert_eq!(serde_json::from_value::<Scene3dSpec>(json).unwrap(), old);
        let mut null = serde_json::json!(old);
        null["wall"] = serde_json::Value::Null;
        assert!(serde_json::from_value::<Scene3dSpec>(null).is_err());
        let mut invalid = next.clone();
        invalid.version = 3;
        assert!(spatial::validate(&invalid).is_err());
        invalid = next.clone();
        invalid.wall = None;
        assert!(spatial::validate(&invalid).is_err());
        invalid = next;
        invalid.wall.as_mut().unwrap().model = old.actor;
        assert!(spatial::validate(&invalid).is_err());
    }
}

#[test]
fn moving_one_wall_changes_both_motion_and_line_of_sight_without_editing_the_source() {
    let original = preset(false);
    let mut moved = spatial::upgrade(&original).unwrap();
    moved.wall.as_mut().unwrap().x = 21;
    for (cfg, blocked) in [
        (original.clone(), true),
        (spatial::upgrade(&original).unwrap(), true),
        (moved, false),
    ] {
        let mut game = SpatialGame::new(cfg).unwrap();
        advance(&mut game, 1., 0., 80);
        advance(&mut game, 0., -1., 41);
        assert!((game.snapshot().player[1] - 0.45).abs() < 0.001);
        assert_eq!(
            game.snapshot().nearby,
            if blocked { None } else { Some("key-2") }
        );
        interact(&mut game);
        assert_eq!(game.snapshot().rules.count, i32::from(!blocked));
        advance(&mut game, 0., -1., 20);
        assert_eq!(game.snapshot().player[1] > 0.42, blocked);
    }
}

#[test]
fn wall_rejects_invalid_transforms_and_id_collisions() {
    let mut old = preset(false);
    old.entities[0].id = "wall".into();
    let SceneRule::Tap { source, .. } = &mut old.rules[0] else {
        unreachable!()
    };
    *source = "wall".into();
    let cfg = spatial::upgrade(&old).unwrap();
    assert_eq!(cfg.wall.as_ref().unwrap().id, "wall-1");
    let mut duplicate = cfg.clone();
    duplicate.wall.as_mut().unwrap().id = "wall".into();
    rejected(duplicate, "wall");
    for (x, z) in [
        (i32::MAX, 0),
        (0, i32::MIN),
        (-40, 25),
        (-30, 0),
        (0, -8),
        (40, -20),
    ] {
        let mut bad = cfg.clone();
        let wall = bad.wall.as_mut().unwrap();
        wall.x = x;
        wall.z = z;
        assert!(spatial::validate(&bad).is_err());
        assert!(SpatialGame::new(bad).is_err());
    }
}

fn grouped() -> Scene3dSpec {
    let mut cfg = spatial::upgrade(&preset(false)).unwrap();
    cfg.secondary = Some(weft_spec::CountGroup {
        sources: vec!["key-1".into()],
        value: 1,
    });
    let SceneRule::Count { value, .. } = &mut cfg.rules[3] else {
        unreachable!()
    };
    *value = 2;
    cfg
}

#[test]
fn grouped_pickups_are_independent_across_copies_reordering_and_restart() {
    use weft_engine::Outcome;
    let mut cfg = grouped();
    cfg.entities.rotate_left(2);
    cfg.rules.reverse();
    let mut game = SpatialGame::new(cfg.clone()).unwrap();
    let before = serde_json::json!(game.snapshot());
    advance(&mut game, 0., -1., 90);
    interact(&mut game);
    interact(&mut game);
    assert_eq!(game.snapshot().rules.count, 0);
    assert_eq!(game.snapshot().rules.secondary_count, Some(1));
    advance(&mut game, 1., 0., 80);
    advance(&mut game, 0., 1., 23);
    interact(&mut game);
    assert_eq!(game.snapshot().rules.count, 1);
    assert!(
        !game
            .snapshot()
            .rules
            .entities
            .iter()
            .find(|e| e.id == "door")
            .unwrap()
            .enabled
    );
    advance(&mut game, 0., -1., 23);
    advance(&mut game, 1., 0., 52);
    advance(&mut game, 0., 1., 90);
    advance(&mut game, 1., 0., 28);
    interact(&mut game);
    assert_eq!(game.snapshot().rules.count, 2);
    assert_eq!(game.snapshot().rules.secondary_count, Some(1));
    assert_eq!(game.snapshot().rules.outcome, Outcome::Running);
    advance(&mut game, 0., -1., 90);
    interact(&mut game);
    assert_eq!(game.snapshot().rules.outcome, Outcome::Won);
    assert_eq!(
        serde_json::json!(SpatialGame::new(cfg).unwrap().snapshot()),
        before
    );
}

#[test]
fn reject_missing_repeated_cyclic_or_unreachable_count_groups() {
    for (sources, why) in [
        (vec!["missing"], "missing"),
        (vec!["key-1", "key-1"], "key-1"),
        (vec!["door"], "door"),
        (vec![], "第二组"),
        (vec!["key-1", "key-2"], "第一组"),
        (vec!["key-1", "key-2", "key-3"], "第一组"),
    ] {
        let mut cfg = grouped();
        cfg.secondary.as_mut().unwrap().sources = sources.into_iter().map(str::to_owned).collect();
        rejected(cfg, why);
    }
    for value in [i32::MIN, 0, 2, i32::MAX] {
        let mut cfg = grouped();
        cfg.secondary.as_mut().unwrap().value = value;
        rejected(cfg, "第二组");
    }
    let mut old = preset(false);
    old.secondary = grouped().secondary;
    assert!(spatial::validate(&old).is_err());
    let old = preset(false);
    assert!(serde_json::json!(old).get("secondary").is_none());
    assert!(
        serde_json::json!(SpatialGame::new(old).unwrap().snapshot())
            .get("secondaryCount")
            .is_none()
    );
}
