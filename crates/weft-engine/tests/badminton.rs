use weft_engine::badminton::{Badminton, Input, Phase, Reason, Snapshot};
use weft_spec::BadmintonSpec;

fn advance(game: &mut Badminton, ticks: usize, inputs: [Input; 2]) -> Snapshot {
    for _ in 0..ticks {
        game.step(inputs);
    }
    game.snapshot()
}

#[test]
fn point_winner_serves_next_and_final_score_freezes() {
    let idle = Input::default();
    let hit = Input { hit: true, ..idle };
    let mut game = Badminton::new(BadmintonSpec {
        players: 2,
        target: 2,
        ..BadmintonSpec::default()
    });
    let start = game.snapshot();
    assert_eq!(start.can_hit, [true, false]);
    assert_eq!(start.landing, None);
    assert_eq!(game.step([idle, hit]), start);
    let serve = game.step([hit, idle]);
    assert_eq!(serve.phase, Phase::Rally);
    let right = serve.landing.unwrap();
    assert!(!right.out);
    assert!(right.x > serve.players[1].x);
    let first = advance(&mut game, 150, [idle, hit]);
    assert_eq!(first.phase, Phase::Point);
    assert_eq!(first.landing, None);
    assert_eq!(first.shuttle.x, 960.0 - right.x);
    assert_eq!(first.shuttle.y, right.y);
    assert_eq!(first.server, 1);
    assert_eq!(first.score, [0, 1]);
    assert_eq!(first.rally, 2);
    assert_eq!(first.reason, Some(Reason::Landed));

    let next = advance(&mut game, 60, [idle; 2]);
    assert_eq!(next.phase, Phase::Serve);
    assert_eq!(next.landing, None);
    assert_eq!(next.rally, 0);
    assert_eq!(next.best, 2);
    assert_eq!(next.reason, None);
    assert_eq!(next.can_hit, [false, true]);
    let left = game.step([idle, hit]).landing.unwrap();
    assert_eq!(left.x, 960.0 - right.x);
    let end = advance(&mut game, 76, [idle; 2]);
    assert_eq!(end.landing, None);
    assert_eq!((end.shuttle.x, end.shuttle.y), (left.x, left.y));
    assert_eq!(end.outcome, "p2");
    assert_eq!(end.score, [0, 2]);
    assert_eq!(end.can_hit, [false; 2]);
    assert_eq!(advance(&mut game, 120, [hit; 2]), end);
}

#[test]
fn late_short_smash_hits_the_tape_and_late_clear_goes_long() {
    let idle = Input::default();
    let hit = Input { hit: true, ..idle };
    let short_smash = Input {
        smash: true,
        dx: 1,
        ..idle
    };
    let clear = Input { dx: -1, ..hit };
    for (shot, reason) in [(short_smash, Reason::Net), (clear, Reason::Out)] {
        let mut game = Badminton::new(BadmintonSpec {
            players: 2,
            target: 1,
            ..BadmintonSpec::default()
        });
        game.step([hit, idle]);
        let low = advance(&mut game, 72, [idle; 2]);
        assert_eq!(low.can_hit, [false, true]);
        let contact = game.step([idle, shot]);
        assert_eq!(contact.players[1].smash, shot.smash);
        if reason == Reason::Net {
            assert_eq!(contact.landing, None);
        } else {
            assert!(contact.landing.unwrap().out);
        }
        let end = advance(&mut game, 76, [idle; 2]);
        assert_eq!(end.landing, None);
        if let Some(landing) = contact.landing {
            assert_eq!((landing.x, landing.y), (end.shuttle.x, end.shuttle.y));
        }
        assert_eq!(end.rally, 2);
        assert_eq!(end.reason, Some(reason));
        assert_eq!(end.outcome, "p1");
    }
}

#[test]
fn a_deep_serve_followed_by_a_drop_can_beat_the_computer() {
    let idle = Input::default();
    let mut game = Badminton::new(BadmintonSpec {
        target: 1,
        ..BadmintonSpec::default()
    });
    game.step([
        Input {
            dx: 1,
            hit: true,
            ..idle
        },
        idle,
    ]);
    let returned = advance(&mut game, 76, [idle; 2]);
    assert_eq!(returned.rally, 2);
    assert!(returned.shuttle.vx < 0.0);

    // Follow the short return, then backpedal while hitting to play a drop.
    advance(&mut game, 20, [Input { dx: 1, ..idle }, idle]);
    for _ in 0..76 {
        if game.snapshot().can_hit[0] {
            break;
        }
        game.step([idle; 2]);
    }
    let drop = game.step([
        Input {
            dx: -1,
            hit: true,
            ..idle
        },
        idle,
    ]);
    assert_eq!(drop.rally, 3);
    let end = advance(&mut game, 76, [idle; 2]);
    assert_eq!(end.reason, Some(Reason::Landed));
    assert_eq!(end.outcome, "p1");
}
