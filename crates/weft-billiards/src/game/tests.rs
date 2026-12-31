use super::*;
use std::f32::consts::FRAC_PI_2;

fn table_with(id: usize) -> Game {
    let mut g = Game::new(false);
    for b in &mut g.balls[1..] {
        b.sunk = true;
    }
    g.balls[0] = Ball::at([-0.18, 0.0]);
    g.balls[id] = Ball::at([0.19, 0.0]);
    if id != 8 {
        g.balls[8] = Ball::at([-0.4, -0.8]);
    }
    g.set_aim(FRAC_PI_2, 0.36, 0.0, 0.0);
    g
}

fn settle(g: &mut Game) {
    for _ in 0..1400 {
        g.step();
        if !g.moving {
            for b in &g.balls {
                if !b.sunk {
                    assert!(b.x.abs() <= X - R + 1e-4 && b.z.abs() <= Z - R + 1e-4);
                    assert_eq!(b.speed(), 0.0);
                }
            }
            return;
        }
    }
    panic!("shot never settled");
}

#[test]
fn break_is_deterministic_and_rejects_a_second_shot_in_motion() {
    let play = || {
        let mut g = Game::new(false);
        assert!(g.ready());
        let p = g.predict();
        assert_eq!(p.target, Some(1));
        assert!((p.end[1] - (-Z / 2.0 + DIAMETER)).abs() < 1e-5);
        assert!(g.shoot());
        assert!(!g.ready());
        assert!(!g.shoot());
        g.set_aim(1.0, 1.0, 0.8, 0.6);
        assert_eq!(g.angle, 0.0);
        settle(&mut g);
        assert_eq!(g.first, Some(true));
        assert!(g.ready());
        assert_eq!(g.shots, 1);
        assert!(g.balls[1..].iter().filter(|b| b.x.abs() > 0.15).count() >= 2);
        g
    };
    let (a, b) = (play(), play());
    assert_eq!(a.balls, b.balls);
    assert_eq!(a.turn, b.turn);
    assert_eq!(a.group, b.group);
}

#[test]
fn pvp_pot_assigns_groups_and_winner_is_locked_after_black() {
    let mut g = table_with(12);
    assert!(!g.legal(8));
    assert!(g.shoot());
    settle(&mut g);
    assert_eq!(g.group, [2, 1]);
    assert_eq!(g.turn, 0);
    assert_eq!(g.score(0), 7);
    assert!(g.legal(8));
    g.balls[8] = Ball::at([0.38, 0.0]);
    g.set_aim(FRAC_PI_2, 0.4, 0.0, 0.0);
    assert!(g.shoot());
    settle(&mut g);
    assert_eq!(g.winner, Some(0));
    assert!(!g.shoot());
}

#[test]
fn miss_wrong_first_ball_and_scratch_switch_turns() {
    let mut g = table_with(1);
    g.set_aim(0.0, 0.05, 0.0, 0.0);
    assert!(g.shoot());
    settle(&mut g);
    assert_eq!(g.turn, 1);
    assert_eq!(g.first, None);

    let mut g = table_with(1);
    g.group = [2, 1];
    assert!(g.shoot());
    settle(&mut g);
    assert_eq!(g.turn, 1);
    assert_eq!(g.first, Some(false));
    assert!(g.balls[1].sunk);

    let mut g = table_with(1);
    g.balls[1] = Ball::at(HEAD);
    assert!(g.shoot());
    settle(&mut g);
    assert_eq!(g.turn, 1);
    assert!(!g.balls[0].sunk);
    assert!(length(sub(g.balls[0].pos(), HEAD)) >= DIAMETER);
    assert!(g.ready());
}

#[test]
fn premature_black_and_black_with_scratch_lose() {
    let mut early = table_with(8);
    early.balls[9] = Ball::at(HEAD);
    early.group = [2, 1];
    assert!(early.shoot());
    settle(&mut early);
    assert_eq!(early.winner, Some(1));

    let mut scratch = table_with(8);
    scratch.set_aim(FRAC_PI_2, 0.85, 0.0, 1.0);
    assert!(scratch.shoot());
    settle(&mut scratch);
    assert!(scratch.balls[0].sunk);
    assert_eq!(scratch.winner, Some(1));
}

#[test]
fn spin_and_power_change_motion_and_prediction() {
    let strike = |y| {
        let mut g = table_with(1);
        g.set_aim(FRAC_PI_2, 0.3, 0.0, y);
        let p = g.predict();
        assert_eq!(p.target, Some(1));
        assert!(p.object[0] > g.balls[1].x);
        assert_eq!((p.cue[0] - p.end[0]).signum(), y);
        assert!(g.shoot());
        for _ in 0..40 {
            g.step();
        }
        g.balls[0].vx
    };
    assert!(strike(1.0) > 0.25);
    assert!(strike(-1.0) < -0.25);

    let bank = |spin, power| {
        let mut g = table_with(1);
        g.balls[0] = Ball::at([0.0, -1.0]);
        g.set_aim(0.0, power, spin, 0.0);
        assert_eq!(g.predict().target, None);
        assert!(g.shoot());
        for _ in 0..40 {
            g.step();
        }
        g.balls[0]
    };
    assert!(bank(1.0, 0.4).vx > 0.2);
    assert!(bank(-1.0, 0.4).vx < -0.2);
    assert!(bank(0.0, 0.2).speed() < bank(0.0, 0.45).speed());
}

#[test]
fn cpu_selects_a_clear_pot_and_blocks_manual_input_while_waiting() {
    let mut g = table_with(4);
    g.cpu = true;
    g.resolve();
    assert_eq!(g.turn, 1);
    assert!(!g.ready());
    assert!(!g.shoot());
    let a = g.angle;
    g.set_aim(0.0, 0.0, 0.0, 0.0);
    assert_eq!(g.angle, a);
    for _ in 0..179 {
        g.step();
        assert_eq!(g.shots, 0);
    }
    g.step();
    assert_eq!(g.shots, 1);
    assert!(g.moving);
    settle(&mut g);
    assert_eq!(g.turn, 1);
    assert!(g.balls[4].sunk);
    assert!(g.cpu_wait > 0);
    assert_eq!(g.predict().target, Some(8));
}

#[test]
fn invalid_input_cannot_poison_simulation() {
    let mut g = Game::new(false);
    g.set_aim(f32::NAN, 0.1, 0.0, 0.3);
    assert_eq!(g.power, 0.85);
    g.set_aim(5.0, 4.0, 1.0, 1.0);
    assert_eq!(g.power, 1.0);
    assert!((length([g.sx, g.sy]) - 1.0).abs() < 0.00001);
    g.set_aim(0.0, -5.0, 0.0, 0.0);
    assert!(!g.shoot());
}

#[test]
fn full_racks_resolve_identically_in_local_and_computer_modes() {
    let play = |cpu, angle, power| {
        let mut g = Game::new(cpu);
        g.set_aim(angle, power, 0.0, 0.0);
        for _ in 0..80 {
            let shots = g.shots;
            if g.ready() {
                // Feed the same choice to a local player as the CPU would make.
                if shots != 0 {
                    g.plan();
                }
                assert!(g.shoot());
            } else {
                assert!(cpu && g.turn == 1);
                assert_eq!(g.cpu_wait, 180);
                while g.cpu_wait > 0 {
                    g.step();
                }
            }
            assert_eq!(g.shots, shots + 1);
            settle(&mut g);
            if let Some(winner) = g.winner {
                assert!(g.balls[8].sunk);
                if winner == g.turn {
                    assert_eq!(g.score(winner), 7);
                }
                assert!(!g.shoot());
                return (winner, g.shots, g.group, g.balls);
            }
            assert!(!g.balls[0].sunk);
        }
        panic!("no winner for break at angle {angle} and power {power}");
    };
    for (angle, power) in [(0.0, 0.85), (-0.05, 1.0), (0.024, 0.67)] {
        assert_eq!(play(true, angle, power), play(false, angle, power));
    }
}

#[test]
fn cut_angle_matches_the_guide_at_multiple_speeds() {
    for power in [0.42, 0.72, 1.0] {
        for spin in [-0.9, 0.0, 0.9] {
            let mut g = table_with(4);
            g.balls[0] = Ball::at([-0.3, 0.4]);
            let ghost = [g.balls[4].x - DIAMETER, 0.0];
            g.set_aim(angle(sub(ghost, g.balls[0].pos())), power, spin, 0.0);
            let p = g.predict();
            assert_eq!(p.target, Some(4));
            let expected = unit(sub(p.object, g.balls[4].pos()));
            assert!(g.shoot());
            for _ in 0..120 {
                g.step();
                if g.first.is_some() {
                    break;
                }
            }
            assert_eq!(g.first, Some(true));
            let actual = unit([g.balls[4].vx, g.balls[4].vz]);
            assert!(length(sub(actual, expected)) < 0.008);
            if spin != 0.0 {
                assert!(actual[1] * spin < -0.015);
            }
        }
    }
}
