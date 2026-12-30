use serde_json::{Value, json};
use weft_engine::{Game, Outcome};
use weft_spec::{GameSpec, Mode};

fn game(mode: Mode, target: i32) -> Game {
    Game::new(
        GameSpec {
            mode,
            target,
            time: 60,
            speed: 1,
            lives: 3,
            ..GameSpec::default()
        },
        417,
    )
}

fn board(g: &Game) -> Value {
    json!(g.snapshot().arcade)
}

fn tick(g: &mut Game, frames: usize) {
    for _ in 0..frames {
        g.step(0.05, 0, 0, None);
    }
}

fn tap(g: &mut Game, tile: &Value) {
    g.tap(tile["x"].as_f64().unwrap(), tile["y"].as_f64().unwrap());
}

#[test]
fn snake_grows_wraps_and_resets_on_a_body_collision() {
    let mut g = game(Mode::Snake, 6);
    g.step(0.05, -1, 0, None);
    tick(&mut g, 19);
    assert_eq!(g.snapshot().count, 1);
    assert_eq!(board(&g)["body"].as_array().unwrap().len(), 6);
    for (dx, dy) in [(0, -1), (-1, 0), (0, 1)] {
        g.step(0.05, dx, dy, None);
        tick(&mut g, 4);
    }
    assert_eq!((g.snapshot().hp, g.snapshot().count), (2, 1));
    assert!(g.snapshot().events[0].bad);
    assert_eq!(board(&g)["body"].as_array().unwrap().len(), 5);
    g.tap(326., 10.);
    tick(&mut g, 25);
    assert_eq!(board(&g)["body"][0]["y"], 498.);
    assert_eq!(g.snapshot().hp, 2);
}

#[test]
fn bricks_obey_drag_and_keyboard_rebound_without_tunnelling() {
    for seed in 0..16 {
        let mut g = Game::new(
            GameSpec {
                mode: Mode::Bricks,
                speed: 3,
                target: 10,
                time: 60,
                ..GameSpec::default()
            },
            seed,
        );
        g.step(0.06, -1, 0, None);
        assert!(board(&g)["paddle"].as_f64().unwrap() < 480.);
        g.step(0.06, 0, 0, Some((1200., 0.)));
        assert_eq!(board(&g)["paddle"], 829.);
        for _ in 0..1000 {
            let x = board(&g)["ball"]["x"].as_f64().unwrap();
            g.step(0.06, 0, 0, Some((x, 400.)));
            if g.snapshot().outcome != Outcome::Running {
                break;
            }
        }
        assert_eq!(g.snapshot().outcome, Outcome::Won, "seed {seed}");
        assert_eq!(g.snapshot().hp, 3);
        assert_eq!(board(&g)["wall"].as_array().unwrap().len(), 40);
    }
}

#[test]
fn missing_the_ball_costs_one_life_before_a_fresh_serve() {
    let mut g = game(Mode::Bricks, 10);
    for _ in 0..100 {
        let x = board(&g)["ball"]["x"].as_f64().unwrap();
        g.step(0.05, 0, 0, Some((if x < 480. { 900. } else { 10. }, 480.)));
        if g.snapshot().hp < 3 {
            break;
        }
    }
    assert_eq!(g.snapshot().hp, 2);
    assert!(g.snapshot().events[0].bad);
    assert_eq!(board(&g)["serve"], 1.);
    tick(&mut g, 10);
    assert_eq!(g.snapshot().hp, 2);
}

#[test]
fn mole_changes_holes_and_cannot_be_scored_twice() {
    let mut g = game(Mode::Mole, 2);
    let initial = board(&g);
    let open: Vec<_> = initial["holes"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|h| h["open"] == true)
        .collect();
    assert_eq!(open.len(), 3);
    for bad in [true, false] {
        let h = open.iter().find(|h| h["bad"] == bad).unwrap();
        tap(&mut g, h);
        tap(&mut g, h);
        assert!(g.snapshot().events.is_empty());
    }
    assert_eq!((g.snapshot().hp, g.snapshot().count), (2, 1));
    tick(&mut g, 36);
    for tile in open {
        tap(&mut g, tile);
        assert!(g.snapshot().events.is_empty());
    }
    let next = board(&g);
    tap(
        &mut g,
        next["holes"]
            .as_array()
            .unwrap()
            .iter()
            .find(|h| h["open"] == true && h["bad"] == false)
            .unwrap(),
    );
    assert_eq!(g.snapshot().outcome, Outcome::Won);
}

#[test]
fn memory_hides_answers_locks_during_misses_and_deals_another_board() {
    let mut g = game(Mode::Memory, 7);
    let initial = board(&g);
    let cards = initial["cards"].as_array().unwrap();
    assert_eq!(cards.len(), 12);
    tap(&mut g, &cards[0]);
    tick(&mut g, 70);
    assert!(
        board(&g)["cards"]
            .as_array()
            .unwrap()
            .iter()
            .all(|c| c["face"].is_null())
    );
    assert!(board(&g).get("deck").is_none());
    tap(&mut g, &cards[0]);
    tap(&mut g, &cards[0]);
    assert!(g.snapshot().events.is_empty());
    tap(
        &mut g,
        cards
            .iter()
            .find(|c| c["face"] != cards[0]["face"])
            .unwrap(),
    );
    for card in cards {
        tap(&mut g, card);
    }
    assert_eq!((g.snapshot().hp, g.snapshot().count), (2, 0));
    tick(&mut g, 15);
    for face in 0..6 {
        for card in cards.iter().filter(|c| c["face"] == face) {
            tap(&mut g, card);
        }
        assert_eq!(g.snapshot().count, face + 1);
    }
    tick(&mut g, 10);
    let final_pair = board(&g);
    assert_eq!(final_pair["cards"].as_array().unwrap().len(), 2);
    tick(&mut g, 70);
    tap(&mut g, &final_pair["cards"][0]);
    tap(&mut g, &final_pair["cards"][1]);
    assert_eq!(
        (g.snapshot().outcome, g.snapshot().count),
        (Outcome::Won, 7)
    );
}

#[test]
fn deterministic_replay_timeout_and_terminal_freeze() {
    for mode in [
        Mode::Snake,
        Mode::Bricks,
        Mode::Memory,
        Mode::Mole,
        Mode::Fish,
    ] {
        let cfg = GameSpec {
            mode,
            time: 10,
            lives: 9,
            target: if mode == Mode::Bricks { 7 } else { 5 },
            speed: 1,
            ..GameSpec::default()
        };
        let mut a = Game::new(cfg, 73);
        let mut b = Game::new(cfg, 73);
        let start = json!(a.snapshot());
        a.step(f64::NAN, -1, 1, None);
        a.tap(f64::INFINITY, 45.);
        assert_eq!(json!(a.snapshot()), start);
        for _ in 0..200 {
            // A parked paddle can return a ball on its own. Deliberately miss
            // each return so the run tests the deadline instead of a win.
            let touch = if mode == Mode::Bricks {
                let x = board(&a)["ball"]["x"].as_f64().unwrap();
                Some((if x < 480. { 900. } else { 10. }, 480.))
            } else {
                None
            };
            a.step(0.05, 0, 0, touch);
            b.step(0.05, 0, 0, touch);
            assert_eq!(a.snapshot(), b.snapshot());
        }
        assert_eq!(
            (a.snapshot().outcome, a.snapshot().time),
            (Outcome::Lost, 10.),
            "{mode:?}"
        );
        a.tap(480., 251.);
        a.step(0.05, 1, 1, None);
        assert_eq!(board(&a), board(&b));
        assert!(a.snapshot().events.is_empty());
    }
}

#[test]
fn platform_arcade_and_legacy_sessions_only_expose_their_own_state() {
    for mode in [
        Mode::Collect,
        Mode::Avoid,
        Mode::Tap,
        Mode::Jump,
        Mode::Traps,
        Mode::Duo,
        Mode::Snake,
        Mode::Bricks,
        Mode::Memory,
        Mode::Mole,
    ] {
        let mut g = game(mode, 2);
        g.step(0.05, 0, 0, None);
        let frame = json!(g.snapshot());
        let arcade = matches!(mode, Mode::Snake | Mode::Bricks | Mode::Memory | Mode::Mole);
        assert_eq!(frame.get("arcade").is_some(), arcade, "{mode:?}");
        assert_eq!(frame.get("stage").is_some(), mode.is_platform(), "{mode:?}");
        assert_eq!(
            g.snapshot().objects.is_empty(),
            arcade || mode.is_platform(),
            "{mode:?}"
        );
        assert_eq!(g.snapshot().time, 0.05, "{mode:?}");
    }
}
