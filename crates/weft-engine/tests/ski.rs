use weft_engine::{
    Outcome,
    ski::{Kind, Ski, SkiInput},
};

fn advance(s: &mut Ski, frames: usize, input: SkiInput) {
    for _ in 0..frames {
        s.step(1. / 60., input);
    }
}

#[test]
fn press_edges_survive_short_frames_and_held_jump_does_not_repeat() {
    let mut s = Ski::new(1).unwrap();
    let input = SkiInput {
        jump: true,
        turn: 9.,
        ..Default::default()
    };
    s.step(0., input);
    s.step(f64::NAN, input);
    assert_eq!(s.ticks, 0);
    s.step(0.001, input);
    s.step(0.008, Default::default());
    assert!(s.height > 0.);
    advance(&mut s, 120, input);
    assert_eq!(s.height, 0.);
    assert_eq!(s.x, 8.8);
    s.step(20., input);
    assert_eq!(s.ticks, 248);
}

#[test]
fn replay_is_independent_of_frame_rate_and_terminal_state_is_frozen() {
    for level in 1..=3 {
        let mut a = Ski::new(level).unwrap();
        let mut b = Ski::new(level).unwrap();
        let input = SkiInput {
            brake: true,
            ..Default::default()
        };
        for _ in 0..900 {
            a.step(1. / 30., input);
            advance(&mut b, 2, input);
        }
        assert_eq!(a.outcome, Outcome::Lost);
        assert_eq!((a.ticks, a.lead, a.distance), (b.ticks, b.lead, b.distance));
        a.step(
            0.05,
            SkiInput {
                jump: true,
                ..input
            },
        );
        assert_eq!(a.ticks, b.ticks);
    }
}

#[test]
fn landing_in_a_rift_hits_once_and_an_early_bridge_reaches_the_sky_ring() {
    let mut s = Ski::new(1).unwrap();
    s.distance = 210.;
    s.passed = 4;
    s.speed = 19.;
    s.x = -3.;
    advance(
        &mut s,
        105,
        SkiInput {
            jump: true,
            ..Default::default()
        },
    );
    assert!(s.last_hit == Some(Kind::Rift));
    assert_eq!(s.hits, 1);
    let mut s = Ski::new(1).unwrap();
    s.distance = 210.;
    s.speed = 19.;
    s.x = -3.;
    s.energy = 100;
    s.passed = 4;
    advance(
        &mut s,
        100,
        SkiInput {
            weave: true,
            ..Default::default()
        },
    );
    assert_eq!((s.sky, s.hits, s.energy), (1, 0, 40));
    assert!(s.bridge > 0.);
    advance(&mut s, 200, Default::default());
    assert_eq!(s.height, 0.);
}

fn run(level: u8, weave: bool) -> Ski {
    use Kind::*;
    let mut s = Ski::new(level).unwrap();
    for _ in 0..6000 {
        if s.outcome != Outcome::Running {
            break;
        }
        let mut aim = 0.;
        let mut jump = false;
        let mut build = false;
        // Use only visible features and the same turn/jump buttons as a player.
        for f in &s.course.features {
            let d = f.at - s.distance;
            if d < -f.length || d > 80. {
                continue;
            }
            match f.kind {
                Ring => {
                    aim = f.x;
                    break;
                }
                Pine if d < 30. => {
                    aim = if f.x.abs() < 1.5 { 3. } else { 0. };
                    break;
                }
                Rift => {
                    build = weave && d < 22. && s.energy == 100;
                    aim = if weave && (s.energy == 100 || s.bridge > 0.) {
                        f.x
                    } else {
                        -f.x.signum() * 5.
                    };
                    break;
                }
                Log | Rock if (10.0..=12.0).contains(&d) => jump = true,
                _ => {}
            }
        }
        let error = aim - s.x - 0.08 * s.vx;
        s.step(
            1. / 60.,
            SkiInput {
                turn: if error.abs() < 0.2 {
                    0.
                } else {
                    error.signum()
                },
                weave: build,
                jump,
                ..Default::default()
            },
        );
    }
    s
}

#[test]
fn all_courses_support_clean_ground_and_sky_routes() {
    for level in 1..=3 {
        for weave in [false, true] {
            let mut s = run(level, weave);
            assert_eq!(s.outcome, Outcome::Won, "level {level}, weave {weave}");
            assert_eq!(
                s.hits, 0,
                "level {level}, weave {weave}, at {} m",
                s.distance
            );
            assert!(s.rings >= s.course.goal);
            if weave {
                assert_eq!(
                    s.sky as usize,
                    s.course
                        .features
                        .iter()
                        .filter(|f| f.kind == Kind::Sky)
                        .count()
                );
            } else {
                assert_eq!(s.sky, 0);
            }
            let score = s.score;
            advance(&mut s, 60, Default::default());
            assert_eq!(score, s.score);
        }
    }
}
