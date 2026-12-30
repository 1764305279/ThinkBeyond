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
