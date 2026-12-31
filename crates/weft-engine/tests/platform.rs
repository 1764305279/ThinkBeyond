use weft_engine::{Game, Outcome};
use weft_spec::{GameSpec, Mode};

fn game(mode: Mode, speed: i32, target: i32) -> Game {
    Game::new(
        GameSpec {
            mode,
            target,
            time: 30,
            speed,
            ..GameSpec::default()
        },
        83,
    )
}

// Issue only public player inputs, using the snapshots as a player would.
// Each instruction releases the direction before reaching the destination
// to leave room for braking. Nothing is teleported or put into a won state.
fn move_to(game: &mut Game, player: usize, destination: i32, jump: bool) {
    let start = game.snapshot().stage.unwrap().number;
    for frame in 0..200 {
        let state = game.snapshot();
        let stage = state.stage.unwrap();
        let actor = &stage.actors[player];
        let distance = f64::from(destination) - actor.x;
        if stage.number != start
            || state.outcome == Outcome::Won
            || (frame > 0 && actor.grounded && distance.abs() < 15. && actor.vx == 0.)
        {
            return;
        }
        let dx = if distance.abs() < 9. {
            0
        } else {
            distance.signum() as i32
        };
        let jump = jump && frame == 0;
        let dt = 1. / 60.;
        let pos = (actor.x, actor.y);
        if player == 0 {
            game.step_platform(dt, dx, jump, 0, false);
        } else {
            game.step_platform(dt, 0, false, dx, jump);
        }
        assert_eq!(
            game.snapshot().hp,
            3,
            "hurt at {pos:?} heading to {destination} in stage {start}"
        );
    }
    panic!("failed to reach {destination}: {:?}", game.snapshot());
}

fn solo(game: &mut Game, route: &[(i32, bool)]) {
    for &(x, jump) in route {
        move_to(game, 0, x, jump);
    }
}

const ARCH: &[(i32, bool)] = &[
    (138, false),
    (314, true),
    (501, true),
    (685, true),
    (906, true),
];

#[test]
fn first_maps_support_continuous_movement_and_simultaneous_controls() {
    // Holding a direction and tapping jump at the marked times should work
    // even without the precise braking of the navigation helper above.
    for fps in [30, 60, 120] {
        for (mode, moments) in [
            (Mode::Jump, &[0.22, 0.92][..]),
            (Mode::Traps, &[0.28, 1.19, 2.06][..]),
            (Mode::Duo, &[0., 0.88][..]),
        ] {
            let mut g = game(mode, 2, 1);
            let dt = 1. / f64::from(fps);
            for frame in 0..(fps * 4) {
                let t = f64::from(frame) * dt;
                let jump = moments.iter().any(|&at| t >= at && t < at + 0.10);
                g.step_platform(dt, 1, jump, -1, jump);
            }
            assert_eq!(g.snapshot().hp, 3, "{mode:?} at {fps} FPS");
            assert_eq!(g.snapshot().outcome, Outcome::Won, "{mode:?} at {fps} FPS");
        }
    }
}

#[test]
fn cloud_steps_keep_pickups_on_fall_and_require_all_three_before_each_exit() {
    for speed in 1..=3 {
        let mut g = game(Mode::Jump, speed, 2);
        solo(&mut g, &ARCH[..2]);
        let first = g.snapshot().stage.unwrap();
        assert!(first.tokens[0].taken);
        assert!(!first.exit.open);
        // Walk off the first ledge without jumping to the higher one.
        for _ in 0..120 {
            g.step_platform(1. / 60., 1, false, 0, false);
            if g.snapshot().hp < 3 {
                break;
            }
        }
        let state = g.snapshot();
        assert_eq!(state.hp, 2);
        let stage = state.stage.unwrap();
        assert_eq!(stage.actors[0].x, 72.);
        assert!(stage.tokens[0].taken);
        assert!(!stage.exit.open);

        let mut run = game(Mode::Jump, speed, 2);
        solo(&mut run, &ARCH[..3]);
        let stage = run.snapshot().stage.unwrap();
        assert_eq!(stage.tokens.iter().filter(|t| t.taken).count(), 2);
        assert!(!stage.exit.open);
        solo(&mut run, &ARCH[3..4]);
        assert!(run.snapshot().stage.unwrap().exit.open);
        solo(&mut run, &ARCH[4..]);
        let next = run.snapshot().stage.unwrap();
        assert_eq!(next.number, 2);
        assert!(!next.exit.open);
        assert_eq!(next.tokens.len(), 3);
        assert!(next.tokens.iter().all(|t| !t.taken));
    }
}

#[test]
fn collect_on_all_nine_ledges_and_reach_each_gate() {
    for speed in 1..=3 {
        let mut g = game(Mode::Jump, speed, 3);
        solo(&mut g, ARCH);
        assert_eq!(g.snapshot().count, 1);
        solo(
            &mut g,
            &[
                (824, false),
                (666, true),
                (472, true),
                (310, true),
                (124, true),
                (62, false),
            ],
        );
        assert_eq!(g.snapshot().count, 2);
        solo(
            &mut g,
            &[
                (152, false),
                (340, true),
                (540, true),
                (750, true),
                (876, true),
                (686, true),
                (498, true),
                (288, true),
                (70, true),
            ],
        );
        assert_eq!(g.snapshot().outcome, Outcome::Won);
        assert_eq!(g.snapshot().count, 3);
    }
}

#[test]
fn clear_spikes_and_saws_without_losing_a_life() {
    for speed in 1..=3 {
        let mut g = game(Mode::Traps, speed, 3);
        solo(
            &mut g,
            &[
                (140, false),
                (372, true),
                (382, false),
                (630, true),
                (906, true),
            ],
        );
        assert_eq!(g.snapshot().count, 1);
        solo(
            &mut g,
            &[
                (266, true),
                (390, true),
                (564, true),
                (668, false),
                (906, true),
            ],
        );
        assert_eq!(g.snapshot().count, 2);
        solo(
            &mut g,
            &[
                (708, true),
                (600, true),
                (450, true),
                (322, true),
                (192, true),
                (54, true),
            ],
        );
        assert_eq!(g.snapshot().outcome, Outcome::Won);
        assert_eq!(g.snapshot().count, 3);
    }
}

fn meet(game: &mut Game, x: i32) {
    let count = game.snapshot().count;
    for player in 0..2 {
        assert_eq!(game.snapshot().count, count);
        move_to(game, player, x, false);
        move_to(game, player, x, true);
    }
}

#[test]
fn twin_lights_wait_for_both_players_in_either_order() {
    for first in 0..2 {
        let mut g = game(Mode::Duo, 2, 1);
        let pads = [232, 728];
        let second = 1 - first;
        move_to(&mut g, first, pads[first], true);
        let stage = g.snapshot().stage.unwrap();
        assert!(stage.pads[first].active);
        assert!(!stage.pads[second].active);
        assert!(!stage.exit.open);
        assert!(!stage.platforms.iter().find(|p| p.bridge).unwrap().active);
        move_to(&mut g, second, pads[second], true);
        assert!(g.snapshot().stage.unwrap().exit.open);
        move_to(&mut g, first, 480, false);
        move_to(&mut g, first, 480, true);
        for _ in 0..60 {
            g.step_platform(1. / 60., 0, false, 0, false);
        }
        assert_eq!(g.snapshot().count, 0);
        move_to(&mut g, second, 480, false);
        move_to(&mut g, second, 480, true);
        assert_eq!(g.snapshot().outcome, Outcome::Won);
    }
}

#[test]
fn both_players_must_light_their_own_pads_and_meet() {
    for speed in 1..=3 {
        let mut g = game(Mode::Duo, speed, 3);
        move_to(&mut g, 0, 232, true);
        let stage = g.snapshot().stage.unwrap();
        assert!(stage.pads[0].active);
        assert!(!stage.exit.open);
        assert!(!stage.platforms.iter().find(|p| p.bridge).unwrap().active);
        move_to(&mut g, 1, 728, true);
        let stage = g.snapshot().stage.unwrap();
        assert!(stage.exit.open);
        assert!(stage.platforms.iter().all(|p| p.active));
        meet(&mut g, 480);
        assert_eq!(g.snapshot().count, 1);
        solo(&mut g, &[(252, true), (106, true), (252, true)]);
        move_to(&mut g, 1, 690, true);
        meet(&mut g, 516);
        assert_eq!(g.snapshot().count, 2);
        solo(&mut g, &[(260, true), (100, true), (260, true)]);
        move_to(&mut g, 1, 700, true);
        move_to(&mut g, 1, 856, true);
        move_to(&mut g, 1, 700, true);
        meet(&mut g, 480);
        assert_eq!(g.snapshot().outcome, Outcome::Won);
        assert_eq!(g.snapshot().count, 3);
    }
}

#[test]
fn finishing_the_last_required_map_at_the_deadline_wins() {
    let mut trial = game(Mode::Jump, 2, 1);
    solo(&mut trial, ARCH);
    let frames = (trial.snapshot().time * 60.).round() as i32;
    for (target, outcome) in [(1, Outcome::Won), (2, Outcome::Lost)] {
        let mut g = game(Mode::Jump, 2, target);
        for _ in 0..(30 * 60 - frames) {
            g.step(1. / 60., 0, 0, None);
        }
        solo(&mut g, ARCH);
        assert_eq!(g.snapshot().time, 30.);
        assert_eq!(g.snapshot().count, 1);
        assert_eq!(g.snapshot().outcome, outcome);
        assert_eq!(g.snapshot().stage.unwrap().number, 1);
    }
}

#[test]
fn per_player_inputs_match_the_legacy_first_controller_and_replay_deterministically() {
    for mode in [Mode::Jump, Mode::Traps, Mode::Duo] {
        let mut a = game(mode, 2, 2);
        let mut b = game(mode, 2, 2);
        for dt in [f64::NAN, f64::INFINITY, -0.3, 0.] {
            a.step_platform(dt, 1, true, -1, true);
        }
        a.tap(314., 352.);
        assert_eq!(a.snapshot(), b.snapshot());
        for frame in 0..300 {
            let dx = frame / 25 % 3 - 1;
            let jump = frame % 58 < 3;
            a.step(1. / 60., dx, if jump { -1 } else { 0 }, Some((0., 0.)));
            b.step_platform(1. / 60., dx, jump, 0, false);
            assert_eq!(a.snapshot(), b.snapshot());
        }
    }
}

#[test]
fn neon_tracks_respawn_once_and_keep_the_original_deadline_across_stages() {
    let mut g = game(Mode::Traps, 2, 2);
    for _ in 0..100 {
        g.step_platform(1. / 60., 1, false, 0, false);
        if g.snapshot().hp < 3 {
            break;
        }
    }
    let hit = g.snapshot();
    assert_eq!(hit.hp, 2);
    assert_eq!(hit.player.x, 72.);
    assert!(hit.inv > 0.);
    for _ in 0..12 {
        g.step_platform(1. / 60., 1, false, 0, false);
        assert_eq!(g.snapshot().hp, 2);
        assert!(g.snapshot().events.is_empty());
    }

    let mut run = game(Mode::Traps, 2, 2);
    for frame in 0..240 {
        let before = run.snapshot().time;
        run.step_platform(1. / 60., 1, matches!(frame, 17 | 72 | 124), 0, false);
        if run.snapshot().count == 1 {
            assert!(run.snapshot().time > before);
            break;
        }
    }
    assert_eq!(run.snapshot().stage.unwrap().number, 2);
    assert_eq!(run.snapshot().hp, 3);
    for _ in 0..600 {
        run.step_platform(0.06, 0, false, 0, false);
    }
    let end = run.snapshot();
    assert_eq!((end.count, end.time, end.outcome), (1, 30., Outcome::Lost));
}

#[test]
fn spikes_cost_one_heart_then_respawn_and_final_loss_freezes_the_stage() {
    let mut g = game(Mode::Traps, 2, 1);
    let mut hits = 0;
    for _ in 0..100 {
        g.step_platform(f64::MAX, i32::MAX, false, 0, false);
        let state = g.snapshot();
        if !state.events.is_empty() {
            hits += 1;
            assert_eq!(state.hp, 3 - hits);
            assert!(state.inv > 0.);
            assert_eq!(state.player.x, 72.);
            assert_eq!(state.events.len(), 1);
            assert!(state.events[0].bad);
        }
    }
    let end = g.snapshot();
    assert_eq!(hits, 3);
    assert_eq!(end.outcome, Outcome::Lost);
    assert!(end.time < 6.);
    let frozen = serde_json::to_value(end).unwrap();
    g.step_platform(0.06, -1, true, 0, false);
    assert_eq!(serde_json::to_value(g.snapshot()).unwrap(), frozen);
}

#[test]
fn falling_together_on_an_inactive_bridge_costs_one_shared_heart() {
    let mut g = game(Mode::Duo, 2, 1);
    for _ in 0..60 {
        g.step_platform(1. / 60., 1, false, -1, false);
        if g.snapshot().hp < 3 {
            break;
        }
    }
    let state = g.snapshot();
    assert_eq!(state.hp, 2);
    assert_eq!(state.events.len(), 2);
    let stage = state.stage.unwrap();
    assert!(stage.actors.iter().all(|a| a.inv > 0. && a.grounded));
    assert!(stage.pads.iter().all(|p| !p.active));
    assert!(!stage.exit.open);
}

#[test]
fn held_jump_and_midair_presses_do_not_repeat() {
    let mut g = game(Mode::Jump, 2, 1);
    for i in 0..100 {
        g.step_platform(1. / 60., 0, i != 16, 0, false);
        assert!(g.snapshot().player.y >= 335.);
    }
    assert_eq!(g.snapshot().player.y, 460.);
    g.step_platform(1. / 60., 0, false, 0, false);
    g.step_platform(1. / 60., 0, true, 0, false);
    assert!(g.snapshot().player.y < 460.);
}

#[test]
fn jump_assist_accepts_a_brief_late_press_and_an_early_landing_press() {
    let mut g = game(Mode::Jump, 2, 1);
    for _ in 0..60 {
        g.step_platform(1. / 60., 1, false, 0, false);
        if !g.snapshot().stage.unwrap().actors[0].grounded {
            break;
        }
    }
    g.step_platform(0.04, 1, false, 0, false);
    assert!(g.snapshot().player.y > 460.);
    g.step_platform(0.02, 1, true, 0, false);
    assert!(g.snapshot().stage.unwrap().actors[0].vy < 0.);
    let mut g = game(Mode::Jump, 2, 1);
    for i in 0..50 {
        g.step_platform(1. / 60., 0, i == 0 || i == 43, 0, false);
    }
    assert!(g.snapshot().stage.unwrap().actors[0].vy < 0.);
}
