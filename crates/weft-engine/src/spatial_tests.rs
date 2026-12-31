use super::*;
use weft_spec::Pack;

fn game(pack: Pack) -> World {
    World::new(Scene3dSpec::preset(pack)).unwrap()
}
fn interact(g: &mut World) {
    g.advance(
        STEP,
        Controls {
            use_item: true,
            ..Default::default()
        },
    )
    .unwrap();
}
#[test]
fn invalid_revision_cannot_spawn() {
    for i in 0..8 {
        let mut cfg = Scene3dSpec::preset(Pack::Ruins1);
        match i {
            0 => cfg.objects[0].id = cfg.objects[1].id.clone(),
            1 => cfg.objects[0].at = cfg.spawn,
            2 => cfg.objects[0].at = cfg.walls[0],
            3 => cfg.objects[0].at.x = f32::NAN,
            4 => cfg.target = 4,
            5 => cfg.objects[3].action = TapAction::Take,
            6 => cfg.objects[0].visible = false,
            _ => cfg.walls[0].x = 4.,
        }
        assert!(World::new(cfg).is_err());
    }
}
#[test]
fn line_of_sight_distance_facing_and_camera() {
    let mut g = game(Pack::Ruins1);
    interact(&mut g);
    g.position = P::new(0., 0.7);
    interact(&mut g);
    assert_eq!(g.snapshot().rules.count, 0);
    g.position = P::new(0., -0.75);
    assert!(g.snapshot().eye[2] < -0.4);
    interact(&mut g);
    assert_eq!(g.snapshot().rules.count, 1);
    g.position = P::new(-4., 1.5);
    interact(&mut g);
    assert_eq!(g.snapshot().rules.count, 1);
    g.facing = 0.;
    interact(&mut g);
    assert_eq!(g.snapshot().rules.count, 2);
    assert!(!g.snapshot().rules.entities[0].visible);
    g.position = P::new(0., -4.9);
    for _ in 0..30 {
        g.step(Controls {
            forward: 1.,
            use_item: true,
            ..Default::default()
        })
    }
    assert!(g.position.z > -5.3);
    assert_eq!(g.snapshot().rules.outcome, Outcome::Running)
}
#[test]
fn replay_at_three_rates_and_checkpoint() {
    for hz in [10, 30, 60] {
        let mut g = game(Pack::Ruins1);
        for _ in 0..2 * hz {
            g.advance(
                1. / hz as f64,
                Controls {
                    forward: 1.,
                    ..Default::default()
                },
            )
            .unwrap()
        }
        assert!(g.checkpoint && (0.64..0.72).contains(&g.position.z));
        let paused = serde_json::to_value(g.snapshot()).unwrap();
        g.advance(
            0.,
            Controls {
                jump: true,
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(paused, serde_json::to_value(g.snapshot()).unwrap());
        for _ in 0..3 * hz {
            g.advance(
                1. / hz as f64,
                Controls {
                    right: 1.,
                    ..Default::default()
                },
            )
            .unwrap()
        }
        assert_eq!(g.tick, 300);
        assert_eq!(g.resets, 1);
        assert_eq!(g.position.z, 2.);
        assert!((g.snapshot().rules.time - 5.).abs() < 0.0001);
    }
}

#[test]
fn final_tick_and_resets() {
    for pack in [Pack::Ruins1, Pack::Coast1] {
        for late in [false, true] {
            let mut g = game(pack);
            for i in 0..g.spec.objects.len() - 1 {
                g.position = g.spec.objects[i].at;
                interact(&mut g);
                interact(&mut g);
                let snap = g.snapshot();
                assert_eq!(snap.rules.count, i as i32 + 1);
                assert_eq!(snap.rules.entities[i].active, pack == Pack::Coast1);
            }
            assert!(g.snapshot().rules.entities[g.exit].active);
            g.position = P::new(8., 8.);
            for _ in 0..45 {
                g.step(Controls::default())
            }
            assert_eq!(g.resets, 1);
            assert_eq!(g.snapshot().rules.count, g.spec.target);
            g.position = g.spec.objects[g.exit].at;
            while g.tick < if late { 3600 } else { 3599 } {
                g.step(Controls::default())
            }
            interact(&mut g);
            assert_eq!(
                g.snapshot().rules.outcome,
                if late { Outcome::Lost } else { Outcome::Won }
            );
            assert_eq!(game(pack).snapshot().rules.count, 0)
        }
    }
}
#[test]
fn sub_tick_jump_and_invalid_input() {
    let mut g = game(Pack::Ruins1);
    g.advance(
        STEP / 2.,
        Controls {
            jump: true,
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(g.tick, 0);
    g.advance(STEP / 2., Controls::default()).unwrap();
    assert!(g.height > 0.);
    assert!(g.advance(1., Controls::default()).is_err());
    assert!(
        g.advance(
            STEP,
            Controls {
                turn: f32::NAN,
                ..Default::default()
            }
        )
        .is_err()
    );
}
