use serde_json::{Value, json};
use weft_engine::{Game, Outcome, Point, rules::RulesGame};
use weft_spec::{GameSpec, Mode, package::Manifest};

const FIXTURE: &[u8] = include_bytes!("../../weft-spec/tests/fixtures/a03/manifest.json");
const GOOD: Point = Point { x: 290., y: 280. };
const OTHER: Point = Point { x: 720., y: 177. };
const BAD: Point = Point { x: 456., y: 368. };

#[test]
fn native_replay_matches_wasm_snapshots() {
    let m = Manifest::parse(FIXTURE).unwrap();
    let mut g = game(&m);
    let mut hashes = String::new();
    for tick in 1..=1800 {
        g.step(if tick == 1 { &[GOOD] } else { &[] }).unwrap();
        if tick % 60 == 0 {
            hashes.push_str(&g.state_hash());
        }
    }
    assert_eq!(
        weft_spec::package::sha256(hashes.as_bytes()),
        "5717791dba20b8de73261abf434a44e0e252e496bd5da0e34aef66e56237f274"
    );
}

fn edit(change: impl FnOnce(&mut Value)) -> Manifest {
    let mut v: Value = serde_json::from_slice(FIXTURE).unwrap();
    change(&mut v);
    Manifest::parse(&serde_json::to_vec(&v).unwrap()).unwrap()
}

fn game(m: &Manifest) -> RulesGame {
    RulesGame::new(m, m.params.values.clone(), 42).unwrap()
}

#[test]
fn synchronous_conditions_see_mutations_and_first_end_wins() {
    let m = edit(|v| {
        v["logic"]["rules"] = json!([
            {"on":"hit.bad", "do":[["add","hp",-1]]},
            {"on":"hit.good", "do":[["add","score",["divFloor",["sub","@hp","$target"],3]],["cue","pickup"]]},
            {"on":"hit.good", "if":["le","@score",-4], "do":[["add","score",["mul","@hp",8]]]},
            {"on":"afterHit", "if":["ge","@score","$target"], "do":[["end","won"],["add","score",200]]},
            {"on":"afterHit", "if":["ge","@score",1], "do":[["end","lost"]]}
        ])
    });
    let mut g = game(&m);
    let step = g.step(&[Point { x: 0., y: 0. }, BAD, GOOD, OTHER]).unwrap();
    assert_eq!(step.hits.len(), 2);
    assert_eq!(step.cues, ["pickup"]);
    assert_eq!(g.state()["hp"], 2);
    assert_eq!(g.state()["score"], 12);
    assert_eq!(g.status(), Outcome::Won);
    assert_eq!(g.step(&[]).unwrap_err().code, "SESSION_ENDED");
}

#[test]
fn runtime_division_and_overflow_retire_only_that_game() {
    // Construct i64::MAX from JCS-safe integer literals.
    let max = json!(["sub", ["mul", 2147483648_i64, 4294967295_i64], -2147483647]);
    for (delta, code) in [
        (json!(["divFloor", 1, "@hp"]), "INVALID_DIVISOR"),
        (json!(["mul", ["sub", "@hp", 2], max]), "EXPR_OVERFLOW"),
        (max, "EXPR_OVERFLOW"),
    ] {
        let m = edit(|v| {
            v["logic"]["rules"] = json!([
                {"on":"hit.good", "do":[["add","hp",-3],["add","score",1],["add","score",delta]]}
            ])
        });
        let mut g = game(&m);
        assert_eq!(g.step(&[GOOD]).unwrap_err().code, code);
        assert_eq!(g.step(&[]).unwrap_err().code, "SESSION_ENDED");
        assert_eq!(game(&m).tick(), 0);
    }
}

#[test]
fn action_limit_includes_after_hit_and_resets_each_tick() {
    for extra in [false, true] {
        let m = edit(|v| {
            let mut actions = vec![json!(["cue", "pickup"]); 2047];
            actions.push(json!(["add", "score", 1]));
            v["logic"]["rules"] = json!([{"on":"hit.good", "do":actions}]);
            if extra {
                v["logic"]["rules"].as_array_mut().unwrap().push(json!(
                    {"on":"afterHit","if":["ge","@score",2],"do":[["cue","pickup"]]}
                ));
            }
        });
        let mut g = game(&m);
        let result = g.step(&[GOOD, OTHER]);
        if extra {
            assert_eq!(result.unwrap_err().code, "ACTION_BUDGET_EXCEEDED");
        } else {
            assert_eq!(result.unwrap().actions, 4096);
        }
        let mut g = game(&m);
        assert_eq!(g.step(&[GOOD]).unwrap().actions, 2048);
        assert_eq!(g.step(&[OTHER]).unwrap().actions, 2048 + usize::from(extra));
    }
}

#[test]
fn initialization_bounds_expansion_of_parameter_references() {
    let m = edit(|v| {
        let s = "x".repeat(2048);
        v["params"]["schema"]["properties"]["mode"]["const"] = json!(s);
        v["params"]["values"]["mode"] = json!(s);
        for i in 0..1024 {
            v["logic"]["initial"][format!("copy{i}")] = json!("$mode");
        }
    });
    assert_eq!(
        RulesGame::new(&m, m.params.values.clone(), 0)
            .err()
            .unwrap()
            .code,
        "INIT_BUDGET_EXCEEDED"
    );
}

#[test]
fn original_tap_matches_every_frame_including_the_final_input() {
    let m = Manifest::parse(FIXTURE).unwrap();
    for seed in [0, 42, u32::MAX] {
        for speed in 1..=3 {
            for scenario in ["collect", "hazards", "timeout", "last"] {
                let target = if scenario == "last" { 1 } else { 9 };
                let spec = GameSpec {
                    mode: Mode::Tap,
                    speed,
                    time: 10,
                    target,
                    ..GameSpec::default()
                };
                let mut legacy = Game::new(spec, seed);
                let mut params = m.params.values.clone();
                params.insert("time".into(), 10.into());
                params.insert("target".into(), target.into());
                params.insert("speed".into(), speed.into());
                let mut current = RulesGame::new(&m, params, seed).unwrap();
                assert_eq!(current.field().targets(), legacy.snapshot().objects);
                for tick in 1..=600 {
                    let down = match scenario {
                        "collect" if tick % 30 == 1 => Some(false),
                        "hazards" if tick % 7 == 1 => Some(true),
                        "last" if tick == 600 => Some(false),
                        _ => None,
                    }
                    .and_then(|bad| legacy.snapshot().objects.iter().find(|o| o.bad == bad))
                    .map(|o| Point { x: o.x, y: o.y });
                    let step = current.step(down.as_slice()).unwrap();
                    if let Some(p) = down {
                        legacy.tap(p.x, p.y);
                        assert_eq!(step.hits, legacy.snapshot().events);
                    } else {
                        assert!(step.hits.is_empty());
                    }
                    legacy.step(1. / 60., 0, 0, None);
                    let old = legacy.snapshot();
                    assert_eq!(current.state()["score"], old.count);
                    assert_eq!(current.state()["hp"], old.hp);
                    assert_eq!(current.status(), old.outcome);
                    assert_eq!(current.field().protection(), old.inv);
                    assert_eq!(current.field().targets(), old.objects);
                    if old.outcome != Outcome::Running {
                        break;
                    }
                }
                assert_eq!(
                    current.status(),
                    match scenario {
                        "last" | "collect" => Outcome::Won,
                        _ => Outcome::Lost,
                    }
                );
                if matches!(scenario, "last" | "timeout") {
                    assert_eq!(current.tick(), 600);
                }
            }
        }
    }
}
