use weft_engine::physics::{Outcome, PhysicsGame};
use weft_rules::analyze_physics;
use weft_spec::PhysicsPresetRef;

fn run(hz: u32, spec: &PhysicsPresetRef, shots: &[[f64; 2]]) -> Vec<serde_json::Value> {
    let mut game = PhysicsGame::new(spec).unwrap();
    let mut frames = Vec::new();
    for frame in 0..=hz * 16 {
        let release = if frame % (hz * 2) == 0 {
            shots.get((frame / (hz * 2)) as usize).copied()
        } else {
            None
        };
        let snapshot = game
            .frame(f64::from(frame) * 1000. / f64::from(hz), release)
            .unwrap();
        if frame % (hz / 10) == 0 {
            frames.push(serde_json::to_value(&snapshot).unwrap());
        }
    }
    frames
}

#[test]
fn one_sentence_to_a_win_at_three_draw_rates() {
    for (request, shots) in [
        ("打篮球", vec![[96., -128.]; 8]),
        (
            "台球，60秒内打进3个球",
            vec![[96., -96.], [50., 121.], [130., 45.]],
        ),
    ] {
        let spec = analyze_physics(request).unwrap();
        let baseline = run(60, &spec, &shots);
        assert_eq!(baseline.last().unwrap()["outcome"], "won", "{request}");
        for hz in [10, 30] {
            let frames = run(hz, &spec, &shots);
            for (i, (left, right)) in frames.iter().zip(&baseline).enumerate() {
                assert_eq!(left, right, "{request}, {hz} Hz, tick {}", i * 6);
            }
        }
    }
}

#[test]
fn a_buzzer_beater_counts_but_a_late_release_is_ignored() {
    let cfg = analyze_physics("篮球，10秒投进1球").unwrap();
    for (time, expected) in [(9999., Outcome::Won), (10000., Outcome::Timeout)] {
        let mut game = PhysicsGame::new(&cfg).unwrap();
        for i in 0..=99 {
            game.frame(f64::from(i * 100), None).unwrap();
        }
        game.frame(time, Some([96., -128.])).unwrap();
        for i in 100..=112 {
            game.frame(f64::from(i * 100), None).unwrap();
        }
        assert_eq!(game.snapshot().outcome, expected);
        let end = serde_json::to_value(game.snapshot()).unwrap();
        let frozen = game.frame(15000., Some([96., -128.])).unwrap();
        assert_eq!(serde_json::to_value(frozen).unwrap(), end);
    }
}

#[test]
fn pool_waits_for_rest_on_last_stroke_and_restarts_cleanly() {
    let cfg = analyze_physics("台球，球数2，进1球，最多1杆").unwrap();
    let mut game = PhysicsGame::new(&cfg).unwrap();
    let initial = serde_json::to_value(game.snapshot()).unwrap();
    assert!(game.aim([96., -96.]).unwrap().is_some());
    assert!(game.frame(0., Some([f64::NAN, 2.])).is_err());
    game.frame(0., Some([1., 1.])).unwrap();
    assert_eq!(serde_json::to_value(game.snapshot()).unwrap(), initial);
    game.frame(0., Some([8., 0.])).unwrap();
    assert_eq!(game.frame(0., Some([96., -96.])).unwrap().shots, 1);
    assert_eq!(game.snapshot().outcome, Outcome::Playing);
    game.pause();
    assert_eq!(game.frame(1e6, None).unwrap().tick, 0);
    game.resume();
    assert_eq!(
        game.frame(500., None).unwrap().outcome,
        Outcome::OutOfStrokes
    );
    let mut again = PhysicsGame::new(&cfg).unwrap();
    assert_eq!(serde_json::to_value(again.snapshot()).unwrap(), initial);
    assert!(again.frame(501., None).unwrap().paused);
    again.resume();
    again.frame(0., Some([96., -96.])).unwrap();
    assert_eq!(again.frame(500., None).unwrap().outcome, Outcome::Won);
}
