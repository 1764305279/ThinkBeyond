use weft_engine::turtle::{Action::*, Kind, Phase, Race};

fn run() -> Race {
    let mut r = Race::new(42);
    r.advance(0., Some(Start));
    r
}

#[test]
fn double_jump_restores_on_landing_and_shell_dives() {
    let mut r = run();
    r.advance(0.05, Some(Jump));
    for _ in 0..5 {
        r.advance(0.05, None);
    }
    r.advance(0.05, Some(Jump));
    assert!(r.y > 130.);
    r.advance(0.05, Some(Jump));
    assert_eq!(r.jumps, 2);
    r.advance(0.05, Some(Dash));
    for _ in 0..4 {
        r.advance(0.05, None);
    }
    assert_eq!((r.jumps, r.y), (0, 0.));
    assert!(r.snapshot().roll);
    let cooldown = r.cooldown;
    r.advance(0., Some(Dash));
    assert_eq!(cooldown, r.cooldown);
    r.advance(0.05, Some(Jump));
    assert_eq!(r.y, 0.);
}

#[test]
fn fixed_steps_do_not_depend_on_render_rate_or_pause() {
    let mut a = run();
    let mut b = run();
    for _ in 0..90 {
        a.advance(1. / 30., None);
        b.advance(1. / 60., None);
        b.advance(1. / 60., None);
    }
    a.advance(0., Some(Pause));
    for _ in 0..60 {
        a.advance(0.05, Some(Jump));
    }
    a.advance(0., Some(Pause));
    assert_eq!(a.hearts, 2);
    assert_eq!(
        serde_json::to_string(&a.snapshot()).unwrap(),
        serde_json::to_string(&b.snapshot()).unwrap()
    );
}

#[test]
fn idle_run_loses_and_restart_clears_everything() {
    let mut r = run();
    for _ in 0..500 {
        r.advance(0.05, None);
    }
    assert_eq!((r.phase, r.hearts), (Phase::Lost, 0));
    let at = r.distance;
    r.advance(0.05, Some(Jump));
    assert_eq!(at, r.distance);
    r.advance(0., Some(Start));
    assert_eq!((r.hearts, r.score, r.stars, r.distance), (3, 0, 0, 0.));
    r.advance(0., Some(Home));
    assert_eq!(r.phase, Phase::Menu);
}

// Play through with public input only. Deliberately fail in the middle sector,
// then verify that a retry restores the bank and cannot farm pickups.
#[test]
fn all_sectors_can_be_finished_from_player_inputs() {
    let mut r = run();
    let mut retried = false;
    let mut bank = None;
    let mut boosted = false;
    for _ in 0..6000 {
        let frame = r.snapshot();
        let near = frame
            .items
            .iter()
            .find(|i| i.kind != Kind::Star && i.x > 0.);
        let mut action = None;
        if r.section == 1 && !retried {
            let (score, stars) = *bank.get_or_insert((r.score, r.stars));
            if r.phase == Phase::Lost {
                r.advance(0., Some(Retry));
                assert_eq!(
                    (r.score, r.stars, r.section, r.hearts),
                    (score, stars, 1, 3)
                );
                retried = true;
            }
        } else if let Some(item) = near
            && item.x < 126.
            && !frame.roll
            && r.jumps == 0
        {
            action = Some(if r.cooldown == 0 { Dash } else { Jump });
        }
        boosted |= r.turbo > 0;
        r.advance(1. / 60., action);
        if r.phase == Phase::Won {
            break;
        }
    }
    assert!(retried && boosted && r.smashed > 0);
    assert_eq!(
        (r.phase, r.section, r.snapshot().meters),
        (Phase::Won, 2, 0)
    );
    let score = r.score;
    r.advance(0.05, Some(Dash));
    assert_eq!(r.score, score);
}
