use serde_json::json;
use weft_engine::run::{Project, Replay, Run};
use weft_rules::spatial::preset;
use weft_spec::{
    GameSpec, Mode,
    input::{Device, Key, TimedInput},
};

fn key(ms: f64, seq: u32, code: Key, down: bool) -> TimedInput {
    TimedInput {
        ms,
        seq,
        player: 1,
        device: Device::Key { code, down },
    }
}

fn play(project: Project, hz: u32, events: &[TimedInput], seconds: u32) -> Run {
    let mut g = Run::new(project, 42).unwrap();
    let mut remaining = events.iter().peekable();
    let mut ms = 0.;
    let mut i = 0;
    while ms < (seconds * 1000) as f64 {
        i += 1;
        ms = if hz == 0 {
            (ms + [9., 43., 211., 14., 101., 3.][i % 6]).min((seconds * 1000) as f64)
        } else {
            (i * 1000) as f64 / f64::from(hz)
        };
        while remaining.peek().is_some_and(|event| event.ms <= ms) {
            g.input(*remaining.next().unwrap()).unwrap();
        }
        assert!(!g.frame(ms).unwrap().paused);
    }
    assert!(remaining.next().is_none());
    assert_eq!(g.verify().unwrap(), None);
    g
}

#[test]
fn six_rates_and_jitter_match_every_tick_until_the_deadline() {
    let cfg = GameSpec {
        mode: Mode::Avoid,
        lives: 9,
        time: 10,
        ..GameSpec::default()
    };
    let events = [
        key(301., 1, Key::KeyD, true),
        key(687., 2, Key::KeyD, false),
    ];
    let baseline = play(Project::Classic(cfg), 60, &events, 10);
    assert_eq!(json!(baseline.world().snapshot())["outcome"], "won");
    for hz in [0, 10, 15, 30, 60, 120, 144] {
        let g = play(Project::Classic(cfg), hz, &events, 10);
        assert_eq!(g.replay().unwrap().steps.len(), 600);
        for (a, b) in g
            .replay()
            .unwrap()
            .steps
            .iter()
            .zip(&baseline.replay().unwrap().steps)
        {
            assert_eq!(a, b, "rate {hz}");
        }
        assert_eq!(
            json!(g.world().snapshot()),
            json!(baseline.world().snapshot())
        );
    }
}

#[test]
fn timed_spatial_hits_are_replayable_and_divergence_identifies_step_and_object() {
    let cfg = preset(false);
    let project = Project::Spatial(cfg.clone());
    let events = [
        key(0., 1, Key::KeyW, true),
        key(1095., 2, Key::KeyE, true),
        key(1095., 3, Key::KeyE, true),
        key(1096., 4, Key::KeyE, false),
        key(1096., 5, Key::KeyE, true),
        key(1500., 6, Key::KeyW, false),
    ];
    let baseline = play(project.clone(), 60, &events, 5);
    let replay = baseline.replay().unwrap();
    assert_eq!(replay.steps[65].objects, [cfg.entities[0].id.clone()]);
    assert_eq!(replay.steps[65].actions.len(), 4);
    assert_eq!(replay.header.resources.len(), 5);
    assert_eq!(replay.steps.len(), 300);
    for hz in [0, 10, 15, 30, 120, 144] {
        let g = play(project.clone(), hz, &events, 5);
        assert!(g.replay().unwrap() == replay);
        assert_eq!(
            json!(g.world().snapshot()),
            json!(baseline.world().snapshot())
        );
    }
    let mut changed: Replay = serde_json::from_value(json!(replay)).unwrap();
    changed.steps[65].actions.clear();
    let mismatch = changed.verify(&project).unwrap().unwrap();
    assert_eq!(mismatch.tick, 66);
    assert_eq!(mismatch.object.as_ref(), Some(&cfg.entities[0].id));
    changed.header.resources[0].version += 1;
    assert_eq!(changed.verify(&project).unwrap().unwrap().tick, 0);
}

#[test]
fn paused_events_and_stalls_never_leak_and_fractional_time_survives() {
    let project = Project::Spatial(preset(false));
    let mut g = Run::new(project.clone(), 0).unwrap();
    g.input(key(0., 1, Key::KeyW, true)).unwrap();
    for ms in [500., 1000., 1208.] {
        g.frame(ms).unwrap();
    }
    g.input(key(1209., 2, Key::KeyE, true)).unwrap();
    g.pause();
    let old = json!(g.world().snapshot());
    assert!(g.frame(6000.).unwrap().paused);
    g.resume();
    assert_eq!(g.frame(9.).unwrap().tick, 73);
    let now = json!(g.world().snapshot());
    assert_eq!(now["player"], old["player"]);
    assert_eq!(now["count"], 0);
    g.input(key(40., 3, Key::KeyE, true)).unwrap();
    assert!(g.frame(510.).unwrap().paused);
    assert_eq!(json!(g.world().snapshot()), now);
    g.resume();
    g.frame(20.).unwrap();
    assert_eq!(json!(g.world().snapshot())["count"], 0);
    assert_eq!(g.verify().unwrap(), None);
    let mut new = Run::new(project, 0).unwrap();
    assert_eq!(new.frame(0.).unwrap().tick, 0);
    assert_ne!(json!(new.world().snapshot())["player"], old["player"]);
}

#[test]
fn timed_duo_preserves_two_controllers_short_jump_and_validation() {
    let cfg = GameSpec {
        mode: Mode::Duo,
        target: 1,
        ..GameSpec::default()
    };
    let second = |event| TimedInput { player: 2, ..event };
    let events = [
        key(0., 1, Key::KeyD, true),
        second(key(0., 2, Key::ArrowUp, true)),
        second(key(1., 3, Key::ArrowUp, false)),
        key(100., 4, Key::KeyD, false),
    ];
    let mut g = Run::new(Project::Classic(cfg), 77).unwrap();
    let initial = json!(g.world().snapshot());
    for event in events {
        g.input(event).unwrap();
    }
    assert!(g.input(events[3]).is_err());
    assert!(g.input(key(99., 5, Key::KeyD, false)).is_err());
    assert!(
        g.input(TimedInput {
            player: 3,
            ..key(101., 5, Key::KeyD, false)
        })
        .is_err()
    );
    assert!(g.frame(f64::NAN).is_err());
    assert!(g.frame(99.).is_err());
    let now = json!(g.frame(100.).unwrap().state);
    let actors = &now["stage"]["actors"];
    let start = &initial["stage"]["actors"];
    assert_ne!(actors[0]["x"], start[0]["x"]);
    assert_eq!(actors[1]["x"], start[1]["x"]);
    assert_ne!(actors[1]["y"], start[1]["y"]);
    assert_eq!(g.verify().unwrap(), None);
    assert!(g.legacy().is_err());
    let mut solo = Run::new(Project::Classic(GameSpec::default()), 1).unwrap();
    assert!(solo.input(events[1]).is_err());
}

#[test]
fn spatial_exit_on_the_last_tick_beats_timeout_but_cannot_be_backfilled() {
    let mut cfg = preset(false);
    cfg.time = 10;
    let mut events = Vec::new();
    let mut elapsed = 0;
    for (code, steps) in [
        (Key::KeyW, 90),
        (Key::KeyE, 1),
        (Key::KeyD, 80),
        (Key::KeyS, 23),
        (Key::KeyE, 1),
        (Key::KeyW, 23),
        (Key::KeyD, 52),
        (Key::KeyS, 90),
        (Key::KeyD, 28),
        (Key::KeyE, 1),
        (Key::KeyW, 90),
    ] {
        events.push(key(
            f64::from(elapsed) * 1000. / 60.,
            events.len() as u32 + 1,
            code,
            true,
        ));
        elapsed += steps;
        events.push(key(
            f64::from(elapsed) * 1000. / 60.,
            events.len() as u32 + 1,
            code,
            false,
        ));
    }
    for (ms, expected) in [
        (9995., "won"),
        (10000., "won"),
        (10000.01, "lost"),
        (10025., "lost"),
    ] {
        let mut timed = events.clone();
        timed.push(key(ms, timed.len() as u32 + 1, Key::KeyE, true));
        for hz in [10, 60, 0] {
            let run = play(Project::Spatial(cfg.clone()), hz, &timed, 11);
            let state = json!(run.world().snapshot());
            assert_eq!(state["outcome"], expected, "{ms} at {hz}");
            assert_eq!(state["count"], 3);
            assert_eq!(state["tick"], 600);
            assert_eq!(state["time"], 10.);
        }
    }
}
