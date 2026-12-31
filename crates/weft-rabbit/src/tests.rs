use super::*;
use game::{Prop, WIDTH};

fn race(level: usize) -> Run {
    Run::new(level, 0, Mode::Running)
}

fn solo(kind: u8) -> Run {
    let mut r = race(0);
    r.props = vec![Prop {
        kind,
        lane: 0,
        at: 4.,
        spent: false,
    }];
    r
}

#[test]
fn one_hit_per_object_and_pause_freezes_everything() {
    let mut r = solo(b'^');
    for _ in 0..61 {
        r.step()
    }
    assert_eq!(r.hearts, 2);
    r.command(2);
    let before = (r.clock, r.distance, r.invul);
    r.command(4);
    for _ in 0..120 {
        r.step()
    }
    assert_eq!(before, (r.clock, r.distance, r.invul));
    assert_eq!(r.lane, 0);
    r.command(3);
    r.step();
    assert_eq!(r.clock, 62);
    r.command(1);
    assert_eq!(r, race(0));
}

#[test]
fn physical_guards_cannot_be_interchanged() {
    for (kind, action, hearts) in [
        (b'^', 6, 3),
        (b'^', 7, 2),
        (b'-', 6, 3),
        (b'v', 7, 3),
        (b'v', 6, 2),
        (b'#', 6, 2),
        (b'#', 4, 3),
        (b'#', 5, 3),
        (b'~', 4, 3),
    ] {
        let mut r = solo(kind);
        r.command(action);
        for _ in 0..32 {
            r.step()
        }
        assert_eq!(r.hearts, hearts, "{kind} / {action}");
    }
}

#[test]
fn charge_and_magnet_expire() {
    let mut r = solo(b'*');
    r.charge = 7;
    r.props.push(Prop {
        lane: 1,
        at: 8.,
        kind: b'*',
        spent: false,
    });
    r.props.push(Prop {
        lane: 0,
        at: 11.,
        kind: b'#',
        spent: false,
    });
    for _ in 0..85 {
        r.step()
    }
    assert_eq!((r.carrots, r.hearts, r.charge), (2, 3, 0));
    assert_ne!(r.flags & game::SMASH, 0);
    for _ in 0..151 {
        r.step()
    }
    assert_eq!(r.turbo, 0);
}

#[test]
fn no_input_loses_each_course_and_finish_is_terminal() {
    for level in 0..3 {
        let mut r = race(level);
        for _ in 0..4000 {
            r.step()
        }
        assert_eq!(r.mode, Mode::Lost);
        let end = r.clock;
        r.command(6);
        r.step();
        assert_eq!(r.clock, end);
        r.command(1);
        assert_eq!(r, race(level));
    }
}

fn drive(g: &Run) -> u32 {
    let x = g.lane as f32 * WIDTH;
    for p in &g.props {
        let ahead = p.at - g.distance;
        if ahead < 0. || p.spent || p.kind == b'+' {
            continue;
        }
        if ahead > g.speed * 0.94 {
            break;
        }
        let close = p.kind == b'-' || (p.x(g.time()) - x).abs() < 1.;
        match p.kind {
            b'*' if !close && ahead > 2.6 => return if p.lane < g.lane { 4 } else { 5 },
            b'~' => {
                let far = if p.x(g.time() + ahead / g.speed) > 0. {
                    -1
                } else {
                    1
                };
                if far != g.lane {
                    return if far < g.lane { 4 } else { 5 };
                }
            }
            b'#' if close && !g.spring => {
                let Some(dest) = (-1..=1).find(|lane| {
                    !g.props
                        .iter()
                        .any(|q| q.at == p.at && q.lane == *lane && q.kind == b'#')
                }) else {
                    continue;
                };
                return if dest < g.lane { 4 } else { 5 };
            }
            b'^' | b'-' if close && ahead < 4.6 && g.y == 0. => return 6,
            b'v' if close && ahead < 4.6 && g.crouch == 0 => return 7,
            b'=' if g.lane == 0
                && g.props
                    .iter()
                    .any(|q| q.at == p.at && q.kind == b'#' && q.lane == 0) =>
            {
                return 4;
            }
            _ => (),
        }
    }
    99
}
#[test]
fn three_playable_courses_with_input_replay() {
    for level in 0..3 {
        let mut r = race(level);
        let mut inputs = vec![];
        let mut launches = 0;
        for i in 0..4000 {
            if r.mode != Mode::Running {
                break;
            }
            let key = if i % 6 == 0 { drive(&r) } else { 99 };
            inputs.push(key);
            let flying = r.spring;
            r.command(key);
            r.step();
            if !flying && r.spring {
                launches += 1;
            }
        }
        assert_eq!(r.mode, Mode::Won, "level {level}, d={}", r.distance);
        assert!(launches > 0);
        assert_eq!(r.stars, 3, "level {level}, last hit {}", r.last_hit as char);
        assert!(r.carrots >= game::GOAL);
        let mut replay = race(level);
        for key in inputs {
            replay.command(key);
            replay.step();
        }
        assert_eq!(replay, r);
        r.command(6);
        r.step();
        assert_eq!(replay, r);
    }
}

#[test]
fn fixed_steps_and_long_frame_pause() {
    for hz in [10, 30, 60] {
        action(1);
        for _ in 0..hz * 5 {
            advance(1000. / f64::from(hz))
        }
        SESSION.with_borrow(|s| assert_eq!(s.run.clock, 300));
        advance(501.);
        SESSION.with_borrow(|s| assert_eq!(s.run.mode, Mode::Paused));
    }
}
