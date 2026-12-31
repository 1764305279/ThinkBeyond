use serde_json::json;
use weft_engine::{Game, Outcome, PadInput, Point};
use weft_spec::{GameSpec, Mode};

fn spec(mode: Mode) -> GameSpec {
    GameSpec {
        mode,
        time: 10,
        target: 1,
        ..GameSpec::default()
    }
}

fn tick(game: &mut Game, n: usize) {
    for _ in 0..n {
        game.step(1. / 60., 0, 0, None);
    }
}

#[test]
fn initial_snapshot_matches_browser_contract() {
    let game = Game::new(spec(Mode::Collect), 0);
    let state = game.snapshot();
    let objects = [(485., 250., false), (780., 145., false), (930., 370., true)]
        .iter()
        .enumerate()
        .map(|(i, &(x, y, bad))| json!({"x":x,"y":y,"bad":bad,"seed":state.objects[i].seed}))
        .collect::<Vec<_>>();
    assert_eq!(
        json!(state),
        json!({
            "player":{"x":200.,"y":267.},
            "objects":objects,
            "time":0.,"count":0,"hp":3,"inv":0.,
            "events":[],"outcome":"running"
        })
    );
}

#[test]
fn flight_collects_and_terminal_state_freezes() {
    let mut game = Game::new(spec(Mode::Collect), 0);
    game.tap(485., 250.);
    assert_eq!(game.snapshot().count, 0);
    for _ in 0..100 {
        game.step(1. / 60., 0, 0, None);
        if game.snapshot().outcome != Outcome::Running {
            break;
        }
    }
    let state = game.snapshot();
    assert_eq!(state.outcome, Outcome::Won);
    assert_eq!((state.count, state.hp), (1, 3));
    assert_eq!(state.events.len(), 1);
    assert!(!state.events[0].bad);
    assert!(state.time > 1. && state.time < 1.5);

    let finish = state.time;
    game.step(0.06, 1, -1, Some((10., 10.)));
    let state = game.snapshot();
    assert_eq!(state.time, finish);
    assert_eq!(state.player, Point { x: 200., y: 267. });
    assert!(state.events.is_empty());
    assert_eq!(state.outcome, Outcome::Won);
}

#[test]
fn tap_hit_radius_is_strict_and_each_object_scores_once() {
    let mut game = Game::new(
        GameSpec {
            target: 2,
            ..spec(Mode::Tap)
        },
        1,
    );
    game.tap(335., 280.);
    assert_eq!(game.snapshot().count, 0);
    game.tap(334.99, 280.);
    let state = game.snapshot();
    assert_eq!(state.count, 1);
    assert_eq!(state.objects.len(), 2);
    assert_eq!(
        json!(state.events),
        json!([{"x":290.,"y":280.,"bad":false}])
    );
    game.tap(290., 280.);
    assert_eq!(game.snapshot().count, 1);
    assert!(game.snapshot().events.is_empty());
    game.tap(720., 177.);
    assert_eq!(json!(game.snapshot().outcome), "won");
    game.tap(456., 368.);
    assert_eq!(game.snapshot().hp, 3);
}

#[test]
fn trap_hit_grants_temporary_immunity() {
    let mut game = Game::new(spec(Mode::Tap), 9);
    tick(&mut game, 78);
    let traps: Vec<_> = game
        .snapshot()
        .objects
        .iter()
        .filter(|obj| obj.bad)
        .copied()
        .collect();
    assert_eq!(traps.len(), 2);
    game.tap(traps[0].x, traps[0].y);
    assert_eq!(game.snapshot().hp, 2);
    assert_eq!(game.snapshot().inv, 1.1);
    assert!(game.snapshot().events[0].bad);
    game.tap(traps[1].x, traps[1].y);
    assert!(game.snapshot().events.is_empty());
    assert_eq!(game.snapshot().hp, 2);
    tick(&mut game, 66);
    assert_eq!(game.snapshot().inv, 0.);
    let trap = *game.snapshot().objects.iter().find(|obj| obj.bad).unwrap();
    game.tap(trap.x, trap.y);
    assert_eq!(game.snapshot().hp, 1);
}

#[test]
fn losing_last_life_ends_run_immediately() {
    let mut game = Game::new(
        GameSpec {
            lives: 1,
            ..spec(Mode::Tap)
        },
        42,
    );
    game.tap(456., 368.);
    assert_eq!(game.snapshot().hp, 0);
    assert_eq!(json!(game.snapshot().outcome), "lost");
    tick(&mut game, 600);
    assert_eq!(game.snapshot().time, 0.);
}

#[test]
fn avoid_spawns_only_hazards_and_wins_at_deadline() {
    let mut game = Game::new(
        GameSpec {
            lives: 9,
            ..spec(Mode::Avoid)
        },
        4,
    );
    for _ in 0..599 {
        game.step(1. / 60., 0, -1, None);
        let state = game.snapshot();
        assert_eq!(state.outcome, Outcome::Running);
        assert!(state.objects.iter().all(|obj| obj.bad));
        assert_eq!(state.count, 0);
    }
    tick(&mut game, 1);
    assert_eq!(game.snapshot().outcome, Outcome::Won);
    assert_eq!(game.snapshot().time, 10.);
    assert_eq!(game.snapshot().hp, 9);
}

#[test]
fn tap_targets_expire_and_timeout_loses() {
    let mut game = Game::new(spec(Mode::Tap), 55);
    let original_phases = game
        .snapshot()
        .objects
        .iter()
        .map(|obj| obj.seed)
        .collect::<Vec<_>>();
    tick(&mut game, 222);
    assert!(
        game.snapshot()
            .objects
            .iter()
            .all(|obj| !original_phases.contains(&obj.seed))
    );
    assert!(!game.snapshot().objects.is_empty());
    tick(&mut game, 377);
    assert_eq!(game.snapshot().outcome, Outcome::Running);
    game.step(0.06, 1, 1, Some((10., 50.)));
    assert_eq!(game.snapshot().player, Point { x: 200., y: 267. });
    assert_eq!(game.snapshot().time, 10.);
    assert_eq!(game.snapshot().outcome, Outcome::Lost);
}

#[test]
fn motion_respects_drag_keyboard_bounds_and_speed() {
    for (speed, vx) in [(1, 150.), (2, 205.), (3, 270.)] {
        let mut game = Game::new(
            GameSpec {
                speed,
                ..spec(Mode::Collect)
            },
            1,
        );
        game.step(0.05, 1, -1, None);
        let state = game.snapshot();
        assert_eq!(state.player, Point { x: 222., y: 245. });
        assert_eq!(state.objects[0].x, 485. - 0.05 * vx);
        game.step(0.06, 0, 0, Some((600., 320.)));
        let p = game.snapshot().player;
        assert!(p.x > 222. && p.x < 600. && p.y > 245. && p.y < 320.);
        game.step(0.06, 0, 0, Some((-2000., -2000.)));
        assert_eq!(game.snapshot().player, Point { x: 45., y: 57. });
        game.step(0.06, 0, 0, Some((2000., 2000.)));
        assert_eq!(game.snapshot().player, Point { x: 915., y: 505. });
    }
}

#[test]
fn non_finite_and_extreme_inputs_do_not_poison_simulation() {
    let mut game = Game::new(
        GameSpec {
            time: i32::MIN,
            target: i32::MIN,
            speed: i32::MAX,
            lives: i32::MAX,
            ..spec(Mode::Avoid)
        },
        u32::MAX,
    );
    for dt in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY, -3., 0.] {
        game.step(dt, 1, 1, None);
    }
    assert_eq!(game.snapshot().time, 0.);
    game.step(
        f64::MAX,
        i32::MIN,
        i32::MAX,
        Some((f64::NAN, f64::INFINITY)),
    );
    let state = game.snapshot();
    assert_eq!(state.time, 0.06);
    assert_eq!(state.hp, 9);
    assert_eq!(state.player, Point { x: 173.6, y: 293.4 });

    let mut tap = Game::new(spec(Mode::Tap), u32::MAX);
    tap.tap(f64::INFINITY, 280.);
    tap.tap(290., f64::NAN);
    assert_eq!(tap.snapshot().count, 0);
    assert_eq!(tap.snapshot().objects.len(), 3);
}

#[test]
fn same_seed_and_inputs_replay_exactly_for_all_modes() {
    for mode in [Mode::Tap, Mode::Avoid, Mode::Collect] {
        let config = GameSpec {
            mode,
            ..GameSpec::default()
        };
        let mut a = Game::new(config, 0);
        let mut b = Game::new(config, 0);
        assert_ne!(
            a.snapshot().objects,
            Game::new(config, 1).snapshot().objects
        );
        for i in 0..900 {
            for game in [&mut a, &mut b] {
                game.step(1. / 30., i % 3 - 1, (i / 90) % 3 - 1, None);
                if i % 90 == 0 {
                    game.tap(290., 280.);
                }
            }
            assert_eq!(a.snapshot(), b.snapshot());
        }
    }
}

#[test]
fn long_runs_stay_bounded_across_seeds() {
    for mode in [Mode::Tap, Mode::Avoid, Mode::Collect] {
        for seed in [0, 1, 42, u32::MAX] {
            let mut game = Game::new(
                GameSpec {
                    mode,
                    time: 120,
                    target: 50,
                    lives: 9,
                    speed: 3,
                    ..GameSpec::default()
                },
                seed,
            );
            for _ in 0..2000 {
                game.step(0.06, 0, -1, None);
                let state = game.snapshot();
                assert!(state.objects.len() < 32);
                for obj in state.objects {
                    assert!((-40.0..=990.).contains(&obj.x));
                    assert!((81.0..=489.0).contains(&obj.y));
                    assert!((0.0..6.).contains(&obj.seed));
                }
            }
            assert_eq!(game.snapshot().time, 120.);
            assert_eq!(
                game.snapshot().outcome,
                if mode == Mode::Avoid {
                    Outcome::Won
                } else {
                    Outcome::Lost
                }
            );
        }
    }
}

#[test]
fn pad_changes_only_player_steering_and_respects_bounds() {
    let mut fast = Game::new(spec(Mode::Avoid), 9);
    let mut regular = Game::new(spec(Mode::Avoid), 9);
    let pad = PadInput {
        left: true,
        up: true,
        boost: true,
        ..PadInput::default()
    };
    for _ in 0..10 {
        fast.step_with_pad(0.06, i32::MIN, 0, None, pad);
        regular.step(0.06, 0, 0, None);
    }
    assert_eq!(fast.snapshot().player, Point { x: 45., y: 57. });
    assert_eq!(fast.snapshot().time, regular.snapshot().time);
    assert_eq!(fast.snapshot().objects, regular.snapshot().objects);
    let mut taps = Game::new(spec(Mode::Tap), 9);
    let start = taps.snapshot().player;
    taps.step_with_pad(0.06, 0, 0, None, pad);
    assert_eq!(taps.snapshot().player, start);
}
