use weft_engine::{Game, Outcome, fish::Action};
use weft_spec::{GameSpec, Mode};

fn game(target: i32, speed: i32, seed: u32) -> Game {
    Game::new(
        GameSpec {
            mode: Mode::Chop,
            time: 10,
            speed,
            target,
            ..GameSpec::default()
        },
        seed,
    )
}

fn advance(g: &mut Game, seconds: f64) {
    let end = g.snapshot().time + seconds;
    while end - g.snapshot().time > 1e-9 && g.snapshot().outcome == Outcome::Running {
        g.step(end - g.snapshot().time, 0, 0, None);
    }
}

#[test]
fn taps_land_individually_even_in_one_frame_and_never_repeat() {
    let mut g = game(4, 2, 42);
    assert!(g.snapshot().objects.is_empty());
    g.tap(f64::NAN, 200.);
    for x in [480., 470., 14., 350.] {
        g.tap(x, 283.);
    }
    advance(&mut g, 0.154);
    let before = g.snapshot();
    assert_eq!(before.count, 0);
    assert_eq!(before.fish.unwrap().blades.len(), 4);
    g.step(0.0, 1, 0, None);
    g.step(0.04, 0, 0, None);
    let s = g.snapshot();
    assert_eq!(
        s.events.iter().map(|h| h.bad).collect::<Vec<_>>(),
        [false, false, true, false]
    );
    let f = s.fish.unwrap();
    assert_eq!((s.count, f.misses, f.combo, f.best), (3, 1, 1, 2));
    assert!(f.blades.is_empty());
    advance(&mut g, 0.01);
    assert!(g.snapshot().events.is_empty());
    assert_eq!(g.snapshot().count, 3);
}

#[test]
fn actual_shape_moves_and_all_actions_are_visible_at_each_speed() {
    for speed in 1..=3 {
        let mut g = game(5, speed, 123);
        let mut actions = vec![];
        for _ in 0..980 {
            g.step(0.01, 0, 0, None);
            let f = g.snapshot().fish.unwrap();
            if (f.progress - 0.5).abs() > 0.02 || actions.contains(&f.action) {
                continue;
            }
            let r = &f.ribs;
            match f.action {
                Action::Rest => continue,
                Action::Head => assert!(r[0].y + 100. < r[16].y),
                Action::Tail => assert!(r[0].y > r[16].y + 80.),
                Action::Roll => assert!(f.roll.cos() < -0.98),
                // The take-off and landing lanes now vary in depth.
                Action::Jump => assert!(f.lift > 65. && r[9].y < 165.),
            }
            actions.push(f.action);
        }
        assert_eq!(actions.len(), 4);
    }
}

#[test]
fn hitting_the_resting_fish_triggers_a_real_escape_and_keeps_it_in_view() {
    for seed in 0..24 {
        let mut g = game(10, 1 + seed as i32 % 3, seed);
        g.tap(480., 283.);
        advance(&mut g, 0.16);
        assert_ne!(g.snapshot().fish.unwrap().action, Action::Rest);
        for frame in 0..290 {
            let f = g.snapshot().fish.unwrap();
            for r in f.ribs {
                assert!(r.y - r.radius >= 73.99 && r.y + r.radius < 452.);
            }
            assert!(f.tail.iter().all(|v| (73.99..452.).contains(&v.y)));
            if frame % 14 == 0 {
                g.tap(480., 283.);
            }
            g.step(1. / 30., 0, 0, None);
        }
        // A static strike pattern must leave room for a player who tracks the fish.
        assert!(g.snapshot().fish.unwrap().misses >= 4);
    }
}

#[test]
fn idle_fish_reacts_and_a_jump_avoids_a_previously_good_strike() {
    for seed in 0..80 {
        let mut g = game(5, 2, seed);
        advance(&mut g, 0.36);
        let centre = g.snapshot().fish.unwrap().ribs[9];
        g.tap(centre.x, centre.y);
        let action = g.snapshot().fish.unwrap().action;
        assert_ne!(action, Action::Rest);
        if action != Action::Jump {
            continue;
        }
        advance(&mut g, 0.16);
        assert!(g.snapshot().events[0].bad);
        return;
    }
    panic!("expected a jump");
}

#[test]
fn a_landing_at_the_deadline_counts_but_a_late_blade_is_cancelled() {
    for (delay, outcome) in [(0.155, Outcome::Won), (0.154, Outcome::Lost)] {
        let mut g = game(1, 1, 22);
        let mut oracle = game(1, 1, 22);
        advance(&mut g, 10. - delay);
        advance(&mut oracle, 10. - delay);
        oracle.tap(0., 0.);
        advance(&mut oracle, delay);
        let point = oracle.snapshot().fish.unwrap().ribs[7];
        g.tap(point.x, point.y);
        advance(&mut g, delay + 0.01);
        assert_eq!(g.snapshot().outcome, outcome);
        assert_eq!(g.snapshot().time, 10.);
        assert!(g.snapshot().fish.unwrap().blades.is_empty());
        g.tap(480., 280.);
        advance(&mut g, 1.);
        assert_eq!(g.snapshot().outcome, outcome);
        assert!(g.snapshot().events.is_empty());
    }
}

#[test]
fn targeting_the_moving_fish_wins_and_replays_identically() {
    for speed in 1..=3 {
        let (mut a, mut b) = (game(8, speed, 145), game(8, speed, 145));
        for i in 0..600 {
            if i % 20 == 0 {
                let r = a.snapshot().fish.unwrap().ribs[7];
                a.tap(r.x, r.y);
                b.tap(r.x, r.y);
            }
            a.step(1. / 60., 0, 0, None);
            b.step(1. / 60., 0, 0, None);
            assert_eq!(a.snapshot(), b.snapshot());
        }
        assert_eq!(a.snapshot().outcome, Outcome::Won);
        assert_eq!(a.snapshot().count, 8);
    }
}
