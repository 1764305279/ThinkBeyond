use weft_engine::duel::{Duel, Input, Outcome, Pose};
use weft_spec::DuelSpec;

fn advance(game: &mut Duel, ticks: usize, inputs: [Input; 2]) {
    for _ in 0..ticks {
        game.step(inputs);
    }
}

fn approach(game: &mut Duel) {
    let idle = Input::default();
    advance(
        game,
        42,
        [Input { dx: 1, ..idle }, Input { dx: -1, ..idle }],
    );
}

#[test]
fn grounded_fighters_collide_but_jumping_switches_sides() {
    let mut game = Duel::new(DuelSpec::default());
    approach(&mut game);
    let idle = Input::default();
    let right = Input { dx: 1, ..idle };
    advance(&mut game, 20, [right, idle]);
    let [a, b] = game.snapshot().fighters;
    assert_eq!(b.x - a.x, 54);
    game.step([
        Input {
            jump: true,
            ..right
        },
        idle,
    ]);
    advance(&mut game, 36, [right, idle]);
    let [a, b] = game.snapshot().fighters;
    assert_eq!(a.y, b.y);
    assert!(a.x > b.x);
    assert_eq!((a.facing, b.facing), (-1, 1));
}

#[test]
fn holding_attack_chains_three_hits_then_knocks_back_or_is_blocked() {
    let idle = Input::default();
    let attack = Input {
        attack: true,
        ..idle
    };
    for guard in [false, true] {
        let mut game = Duel::new(DuelSpec::default());
        approach(&mut game);
        let inputs = [attack, Input { guard, ..idle }];
        let mut hits = Vec::new();
        for _ in 0..54 {
            game.step(inputs);
            let state = game.snapshot();
            if let [hit] = state.events {
                assert_eq!(hit.blocked, guard);
                hits.push((state.fighters[0].combo, state.fighters[1].hp));
            }
        }
        let [a, b] = game.snapshot().fighters;
        if guard {
            assert_eq!(hits, [(1, 100), (2, 100), (3, 100)]);
            assert_eq!(b.pose, Pose::Guard);
        } else {
            assert_eq!(hits, [(1, 92), (2, 83), (3, 69)]);
            assert!(b.x - a.x > 118);
        }
    }
}

#[test]
fn projectiles_can_be_guarded_or_jumped_and_recharge_in_two_seconds() {
    let idle = Input::default();
    let cast = Input {
        skill: true,
        ..idle
    };
    for (guard, jump, hp) in [(false, false, 82), (true, false, 97), (false, true, 100)] {
        let mut game = Duel::new(DuelSpec::default());
        let defend = Input { guard, ..idle };
        advance(&mut game, 30, [cast, defend]);
        assert_eq!(game.snapshot().shots.len(), 1);
        game.step([cast, Input { jump, ..defend }]);
        advance(&mut game, 89, [cast, defend]);
        let state = game.snapshot();
        assert!(state.shots.is_empty());
        assert_eq!(state.fighters[1].hp, hp);
        assert!(state.fighters[0].cooldown > 0.);
        game.step([cast, idle]);
        assert_eq!(game.snapshot().fighters[0].cooldown, 2.);
    }
}

#[test]
fn simultaneous_hits_are_fair_and_can_end_in_a_double_knockout() {
    let mut game = Duel::new(DuelSpec::default());
    approach(&mut game);
    let input = Input {
        attack: true,
        ..Input::default()
    };
    advance(&mut game, 6, [input; 2]);
    let state = game.snapshot();
    assert_eq!(state.events.len(), 2);
    let [a, b] = state.fighters;
    assert_eq!((a.hp, b.hp), (92, 92));
    let cast = Input {
        skill: true,
        ..Input::default()
    };
    advance(&mut game, 900, [cast; 2]);
    let state = game.snapshot();
    assert_eq!(state.outcome, Outcome::Draw);
    assert!(
        state
            .fighters
            .iter()
            .all(|f| f.hp == 0 && f.pose == Pose::Ko)
    );
    assert!(state.time < 60.);
}

#[test]
fn a_hit_on_the_last_tick_breaks_a_tie_and_later_inputs_are_inert() {
    for (start, outcome) in [(594, Outcome::P2), (595, Outcome::Draw)] {
        let mut game = Duel::new(DuelSpec {
            time: 10,
            ..DuelSpec::default()
        });
        approach(&mut game);
        let idle = Input::default();
        advance(&mut game, start - 42, [idle; 2]);
        advance(
            &mut game,
            60,
            [
                idle,
                Input {
                    attack: true,
                    ..idle
                },
            ],
        );
        let state = game.snapshot();
        assert_eq!(state.outcome, outcome);
        assert_eq!(state.time, 10.);
    }
}
