use serde_json::{Value, json};
use weft_engine::{Game, Outcome, Preview};
use weft_spec::{
    GameSpec, Mode,
    effects::{Effects, Event, MAX_PARTICLES},
};

fn config() -> Value {
    json!({"schemaVersion":1,
        "pickup":[
            {"id":"circle","version":1,"preset":"ring","params":{"color":"#ffb600","radiusPx":80,"durationMs":320}},
            {"id":"stars","version":1,"preset":"burst","delayMs":80,"params":{"shape":"star","color":"#fff6a6","count":8,"durationMs":500}}],
        "win":[{"id":"papers","version":1,"preset":"confetti","params":{"colors":["#ffeedd","#112233"],"count":64,"durationMs":1500,"speedPxPerSec":320}}],
        "loss":[{"id":"light","version":1,"preset":"glow","params":{"color":"#ffeeaa","radiusPx":120,"intensity":70,"durationMs":700}}]})
}
fn game(reduced: bool) -> Game {
    Game::with_effects(
        GameSpec {
            mode: Mode::Tap,
            lives: 1,
            target: 1,
            time: 10,
            ..GameSpec::default()
        },
        5,
        serde_json::from_value(config()).unwrap(),
        reduced,
    )
    .unwrap()
}

#[test]
fn last_hit_then_win_exactly_once_freezes_simulation() {
    let mut a = game(false);
    let mut b = game(false);
    for g in [&mut a, &mut b] {
        g.tap(290., 280.);
        let frame = json!(g.feedback());
        assert_eq!(frame["layers"][0]["kind"], "ring");
        assert_eq!(frame["layers"][0]["center"], json!({"x":290.,"y":280.}));
        assert_eq!(frame["bursts"][0]["shape"], "star");
        assert_eq!(frame["bursts"][0]["alpha"], 0.);
        assert_eq!(
            frame["bursts"][1]["particles"].as_array().unwrap().len(),
            64
        );
        assert!(g.feedback().bursts[1].confetti);
        g.settle(0.);
        g.settle(f64::NAN);
        g.tap(720., 177.);
        g.step(0.05, 0, 0, None);
        assert_eq!(json!(g.feedback()), frame);
        assert_eq!(g.snapshot().outcome, Outcome::Won);
    }
    for i in 0..30 {
        a.settle(0.05);
        b.settle(0.05);
        assert_eq!(a.feedback(), b.feedback());
        if i == 1 {
            assert!(a.feedback().bursts[0].alpha > 0.);
            assert!(json!(a.feedback())["layers"][0]["radius"].as_f64().unwrap() > 8.);
        }
        if i == 15 {
            assert_eq!(a.feedback().layers.len(), 1);
            assert!(a.feedback().bursts[0].confetti);
        }
        assert_eq!(a.snapshot().time, 0.);
    }
    assert!(!a.feedback().active());
    assert!(!game(false).feedback().active());
}

#[test]
fn both_loss_paths_and_reduced_motion() {
    for damage in [true, false] {
        let mut g = game(false);
        if damage {
            g.tap(456., 368.)
        } else {
            for _ in 0..200 {
                g.step(0.05, 0, 0, None);
            }
        }
        assert_eq!(g.snapshot().outcome, Outcome::Lost);
        let snapshot = json!(g.snapshot());
        g.settle(0.05);
        let f = json!(g.feedback());
        let layers = f["layers"].as_array().unwrap();
        assert_eq!(layers.len(), 1 + usize::from(damage));
        let last = layers.last().unwrap();
        assert_eq!(last["kind"], "glow");
        assert_eq!(last["center"], json!({"x":480.,"y":270.}));
        assert!(last["alpha"].as_f64().unwrap() > 0.);
        for _ in 0..20 {
            g.settle(0.05);
        }
        assert!(!g.feedback().active());
        assert_eq!(json!(g.snapshot()), snapshot);
    }
    let mut r = game(true);
    r.tap(290., 280.);
    for _ in 0..3 {
        r.settle(0.05);
    }
    assert_eq!(r.feedback().bursts.len(), 2);
    for b in &r.feedback().bursts {
        assert_eq!(b.particles.len(), 1);
        assert_eq!((b.particles[0].x, b.particles[0].y), (290., 280.));
        assert!(!b.confetti);
    }
}

#[test]
fn preview_isolated_and_invalid_layers_rejected() {
    let mut p = Preview::new(serde_json::from_value(config()).unwrap(), Event::Win, false).unwrap();
    let g = game(false);
    assert_eq!(p.advance(0.).bursts.len(), 1);
    for _ in 0..30 {
        p.advance(0.06);
    }
    assert!(!p.advance(0.).active());
    assert!(!g.feedback().active());
    for (event, key, value) in [
        ("win", "colors", json!([])),
        ("win", "colors", json!(["bad"])),
        ("win", "count", json!(65)),
        ("pickup", "radiusPx", json!(481)),
        ("pickup", "lineWidthPx", json!(0)),
        ("loss", "intensity", json!(101)),
        ("loss", "radiusPx", json!(0)),
        ("loss", "durationMs", json!(3001)),
    ] {
        let mut c = config();
        c[event][0]["params"][key] = value;
        assert!(
            serde_json::from_value::<Effects>(c)
                .unwrap()
                .validate()
                .is_err()
        );
    }
    let mut bad = config();
    bad["loss"] = bad["win"].clone();
    assert!(
        serde_json::from_value::<Effects>(bad)
            .unwrap()
            .validate()
            .is_err()
    );
}

#[test]
fn combined_particle_budget_and_avoid_time_victory() {
    let mut c = config();
    let mut bursts = vec![];
    for i in 0..4 {
        let mut b = c["pickup"][1].clone();
        b["id"] = json!(i.to_string());
        b["params"]["count"] = json!(64);
        bursts.push(b);
    }
    c["pickup"] = json!(bursts);
    let cfg = GameSpec {
        mode: Mode::Tap,
        target: 1,
        ..GameSpec::default()
    };
    let mut g = Game::with_effects(cfg, 7, serde_json::from_value(c).unwrap(), false).unwrap();
    g.tap(290., 280.);
    assert_eq!(
        g.feedback()
            .bursts
            .iter()
            .map(|b| b.particles.len())
            .sum::<usize>(),
        MAX_PARTICLES
    );
    let cfg = GameSpec {
        mode: Mode::Avoid,
        lives: 9,
        time: 10,
        ..cfg
    };
    let mut g =
        Game::with_effects(cfg, 1, serde_json::from_value(config()).unwrap(), false).unwrap();
    let mut plain = Game::new(cfg, 1);
    for _ in 0..201 {
        for x in [&mut g, &mut plain] {
            x.step(0.05, 0, 0, Some((200., 250.)));
        }
        assert_eq!(g.snapshot(), plain.snapshot());
    }
    assert_eq!(g.snapshot().outcome, Outcome::Won);
    assert_eq!(g.feedback().bursts.iter().filter(|b| b.confetti).count(), 1);
}
