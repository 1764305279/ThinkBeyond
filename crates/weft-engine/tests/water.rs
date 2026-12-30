use serde_json::json;
use weft_engine::water::{WaterGame, WaterOutcome};
use weft_spec::WaterSpec;

fn channel(game: &mut WaterGame, points: &[(f64, f64)]) {
    for pair in points.windows(2) {
        let (x, y) = pair[0];
        let (u, v) = pair[1];
        game.dig(x, y, u, v);
    }
}

#[test]
fn all_levels_work_at_the_largest_goal_and_shortest_deadline() {
    let spec = WaterSpec {
        time: 20,
        target: 40,
        ..WaterSpec::default()
    };
    let mut game = WaterGame::new(spec).unwrap();
    for level in 1..=3 {
        let fresh = WaterGame::new(WaterSpec { level, ..spec }).unwrap();
        assert_eq!(game.snapshot(), fresh.snapshot());
        match level {
            1 => channel(&mut game, &[(264., 100.), (660., 420.)]),
            2 => channel(
                &mut game,
                &[(720., 108.), (642., 296.), (276., 360.), (276., 420.)],
            ),
            _ => {
                channel(
                    &mut game,
                    &[(192., 84.), (192., 308.), (480., 360.), (480., 426.)],
                );
                game.step(3.);
                assert_eq!(game.snapshot().outcome, WaterOutcome::Running);
                channel(
                    &mut game,
                    &[(768., 84.), (768., 308.), (480., 360.), (480., 426.)],
                );
            }
        }
        game.step(20.);
        let end = game.snapshot();
        assert_eq!(end.count, spec.target, "level {level}");
        assert_eq!(
            end.count as usize + end.drops.len(),
            fresh.snapshot().drops.len()
        );
        assert_eq!(
            end.outcome,
            if level == 3 {
                WaterOutcome::Won
            } else {
                WaterOutcome::Cleared
            }
        );
        let frozen = json!(end);
        game.dig(0., 0., 960., 540.);
        game.step(10.);
        assert_eq!(json!(game.snapshot()), frozen);
        game.next_level();
    }
    assert_eq!(game.snapshot().outcome, WaterOutcome::Won);
}

#[test]
fn digging_only_removes_soil_and_repeated_strokes_are_inert() {
    let mut game = WaterGame::new(WaterSpec::default()).unwrap();
    let original = game.snapshot().grid.to_vec();
    game.dig(0., 293., 960., 293.);
    let dug = game.snapshot();
    let mut removed = 0;
    for (before, after) in original.iter().zip(dug.grid) {
        for (from, to) in before.bytes().zip(after.bytes()) {
            if from != to {
                assert_eq!((from, to), (b's', b'.'));
                removed += 1;
            }
        }
    }
    assert!(removed > 0);
    assert_eq!(dug.dug, removed);
    let paused = json!(dug);
    game.dig(960., 293., 0., 293.);
    game.dig(f64::NAN, 80., 300., 500.);
    game.dig(120., 100., f64::INFINITY, 500.);
    game.next_level();
    for dt in [0., -1., f64::NAN, f64::INFINITY] {
        game.step(dt);
    }
    assert_eq!(json!(game.snapshot()), paused);
}

#[test]
fn flow_replays_across_frame_rates_and_pauses() {
    let spec = WaterSpec::default();
    let mut reference = WaterGame::new(spec).unwrap();
    reference.dig(264., 100., 660., 420.);
    reference.step(10.);
    assert_eq!(reference.snapshot().outcome, WaterOutcome::Cleared);
    for hz in [5, 30, 60, 120] {
        let mut game = WaterGame::new(spec).unwrap();
        channel(&mut game, &[(264., 100.), (462., 260.), (660., 420.)]);
        for _ in 0..10 * hz {
            game.step(1. / f64::from(hz));
            game.step(0.);
        }
        assert_eq!(game.snapshot(), reference.snapshot());
    }
}

#[test]
fn leaking_too_much_water_ends_the_attempt_and_retry_restores_it() {
    let spec = WaterSpec::default();
    let mut game = WaterGame::new(spec).unwrap();
    let initial = json!(game.snapshot());
    game.dig(264., 100., 264., 540.);
    game.step(10.);
    let end = game.snapshot();
    assert_eq!(end.outcome, WaterOutcome::Lost);
    assert!(end.drained);
    assert!(end.time < 10.);
    assert_eq!(end.count, 0);
    assert_eq!(end.drops.len(), spec.target as usize - 1);
    let frozen = json!(end);
    game.next_level();
    game.step(10.);
    game.dig(264., 100., 660., 420.);
    assert_eq!(json!(game.snapshot()), frozen);
    assert_eq!(json!(WaterGame::new(spec).unwrap().snapshot()), initial);
}

#[test]
fn timeout_on_later_level_preserves_the_level_for_retry() {
    let spec = WaterSpec {
        level: 2,
        time: 20,
        ..WaterSpec::default()
    };
    let mut game = WaterGame::new(spec).unwrap();
    let initial = json!(game.snapshot());
    game.step(19.99);
    assert_eq!(game.snapshot().outcome, WaterOutcome::Running);
    game.step(f64::MAX);
    game.next_level();
    let end = game.snapshot();
    assert_eq!(end.outcome, WaterOutcome::Lost);
    assert!(!end.drained);
    assert_eq!(end.time, 20.);
    let retry = WaterGame::new(WaterSpec {
        level: end.level,
        ..spec
    })
    .unwrap();
    assert_eq!(json!(retry.snapshot()), initial);
}
