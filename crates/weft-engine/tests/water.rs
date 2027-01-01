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

fn generated(seed: u32) -> WaterSpec {
    WaterSpec {
        version: 2,
        terrain_seed: Some(seed),
        time: 20,
        target: 40,
        ..WaterSpec::default()
    }
}

// Use only visible pool and bath positions. Dig the lower section first so
// that an open spring can never run ahead of the player's brush.
fn dig_generated(game: &mut WaterGame) {
    let state = game.snapshot();
    let bath = state.bath.x as f64;
    let level = state.level;
    let springs = if level == 3 { 2 } else { 1 };
    let row: Vec<_> = state.drops.iter().filter(|p| p.y == 66.).collect();
    let centers: Vec<_> = row
        .chunks(row.len() / springs)
        .map(|p| (p[0].x + p.last().unwrap().x) / 2.)
        .collect();
    assert_eq!(centers.len(), springs);
    for x in centers {
        if level == 2 {
            channel(game, &[(bath, 420.), (bath, 384.), (x, 240.), (x, 96.)]);
        } else {
            channel(
                game,
                &[(bath, 420.), (x, if level == 1 { 96. } else { 72. })],
            );
        }
        game.step(0.5);
    }
}

#[test]
fn generated_terrain_is_playable_at_maximum_goal_and_survives_retry_and_next_level() {
    for seed in (0..64).chain([u32::MAX, 111111, 0x8000_0000]) {
        let spec = generated(seed);
        let mut game = WaterGame::new(spec).unwrap();
        for level in 1..=3 {
            let mut retry = WaterGame::new(WaterSpec { level, ..spec }).unwrap();
            assert_eq!(game.snapshot(), retry.snapshot());
            let initial = game.snapshot();
            assert_eq!(initial.drops.len(), if level == 3 { 56 } else { 94 });
            assert!(initial.grid.iter().any(|line| line.contains('#')));
            retry.step(1.);
            assert_eq!(retry.snapshot().drops, initial.drops);
            assert_eq!(retry.snapshot().count, 0);
            dig_generated(&mut game);
            game.step(20.);
            let end = game.snapshot();
            assert_eq!(end.count, 40, "seed {seed}, level {level}");
            assert_eq!(
                end.outcome,
                if level == 3 {
                    WaterOutcome::Won
                } else {
                    WaterOutcome::Cleared
                }
            );
            game.next_level();
        }
    }
}

#[test]
fn generated_terrain_changes_with_the_seed_and_replays_the_same_inputs() {
    let mut game = WaterGame::new(generated(42)).unwrap();
    let mut replay = WaterGame::new(generated(42)).unwrap();
    let other = WaterGame::new(generated(43)).unwrap();
    assert_ne!(game.snapshot().grid, other.snapshot().grid);
    dig_generated(&mut game);
    dig_generated(&mut replay);
    for _ in 0..100 {
        game.step(1. / 30.);
        for _ in 0..4 {
            replay.step(1. / 120.);
        }
        replay.step(0.);
        let a = game.snapshot();
        let b = replay.snapshot();
        assert_eq!(a.grid, b.grid);
        assert_eq!(a.drops, b.drops);
        assert_eq!((a.count, a.outcome), (b.count, b.outcome));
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
        let save = json!({
            "version": 1, "mode": "water", "theme": "wood",
            "level": level, "time": 20, "target": 40
        });
        let restored: WaterSpec = serde_json::from_value(save.clone()).unwrap();
        assert_eq!(restored.terrain_seed, None);
        assert_eq!(json!(restored), save);
        let fresh = WaterGame::new(restored).unwrap();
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

#[test]
fn seeded_last_level_replays_both_springs_after_timeout_and_restart() {
    let save = json!({
        "version": 2, "mode": "water", "theme": "wood", "level": 3,
        "time": 20, "target": 40, "terrainSeed": 42
    });
    let spec: WaterSpec = serde_json::from_value(save.clone()).unwrap();
    assert_eq!(json!(spec), save);
    let mut game = WaterGame::new(spec).unwrap();
    let mut reference = WaterGame::new(spec).unwrap();
    game.dig(0., 300., 960., 300.);
    game.step(20.);
    let lost = game.snapshot();
    assert!(lost.dug > 0);
    assert_eq!((lost.outcome, lost.time), (WaterOutcome::Lost, 20.));
    assert!(!lost.drained);

    let mut retry = WaterGame::new(serde_json::from_value(save).unwrap()).unwrap();
    assert_eq!(retry.snapshot(), reference.snapshot());
    // Recorded on the original v2 board. Never derive the replay inputs
    // from the regenerated pools, which could hide a change in placement.
    for (ticks, source) in [(1..=15, 204.), (16..=56, 708.)] {
        reference.dig(420., 420., source, 72.);
        retry.dig(420., 420., source, 72.);
        for tick in ticks {
            reference.step(1. / 30.);
            retry.step(0.);
            retry.step(1. / 30.);
            assert_eq!(retry.snapshot(), reference.snapshot(), "flow tick {tick}");
        }
    }
    let end = retry.snapshot();
    assert_eq!((end.outcome, end.count), (WaterOutcome::Won, 40));
    assert_eq!((end.time, end.dug), (56. / 30., 335));
}
