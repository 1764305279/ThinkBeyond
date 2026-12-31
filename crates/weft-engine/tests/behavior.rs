use serde_json::{Value, json};
use weft_engine::{
    Outcome,
    run::{Project, Run},
    scene::SceneGame,
    spatial::SpatialGame,
};
use weft_spec::{
    Scene3dSpec, SceneEntity, SceneMode, SceneSpec,
    input::{Device, Key, Phase, TimedInput},
};

fn rescue() -> Scene3dSpec {
    serde_json::from_str(include_str!("fixtures/rescue.json")).unwrap()
}

fn planar() -> SceneSpec {
    let cfg = rescue();
    SceneSpec {
        version: 2,
        mode: SceneMode::Scene,
        theme: cfg.theme,
        time: cfg.time,
        entities: cfg
            .entities
            .into_iter()
            .enumerate()
            .map(|(i, e)| SceneEntity {
                id: e.id,
                kind: e.kind,
                x: 100 + i as i32 * 100,
                y: 200,
                visible: e.visible,
                enabled: e.enabled,
            })
            .collect(),
        rules: vec![],
        behaviors: cfg.behaviors,
    }
}

fn tap(g: &mut SceneGame, i: i32) {
    g.tap(100. + 100. * f64::from(i), 200.);
}

#[test]
fn door_battery_two_independent_beacons_and_boarding_in_one_scene() {
    let cfg = planar();
    for order in [[5, 6], [6, 5]] {
        let mut g = SceneGame::new(cfg.clone()).unwrap();
        let initial = json!(g.snapshot());
        for i in [3, 4, 5, 6, 7] {
            tap(&mut g, i);
        }
        assert_eq!(initial, json!(g.snapshot()));
        g.tap(144., 200.); // exact edge is outside the hit circle
        assert_eq!(initial, json!(g.snapshot()));
        for i in [2, 0, 2, 3, 4] {
            tap(&mut g, i);
        }
        assert_eq!(json!(g.snapshot())["behaviors"]["counters"]["keys"], 2);
        assert!(!g.snapshot().entities[3].enabled);
        tap(&mut g, 1);
        assert!(g.snapshot().entities[3].enabled);
        assert!(!g.snapshot().entities[4].visible);
        tap(&mut g, 3);
        assert!(g.snapshot().entities[3].active && g.snapshot().entities[4].visible);
        tap(&mut g, 5);
        assert!(!g.snapshot().entities[5].active);
        tap(&mut g, 4);
        assert_eq!(json!(g.snapshot())["behaviors"]["variables"]["power"], 1);
        assert_eq!(json!(g.snapshot())["behaviors"]["timers"]["rescue"], 600);
        for i in [order[0], order[0], 7] {
            tap(&mut g, i);
        }
        assert_eq!(json!(g.snapshot())["behaviors"]["counters"]["beacons"], 1);
        assert!(!g.snapshot().entities[7].visible);
        tap(&mut g, order[1]);
        assert!(g.snapshot().entities[7].enabled && g.snapshot().entities[7].visible);
        assert_eq!(g.snapshot().outcome, Outcome::Running);
        tap(&mut g, 7);
        assert_eq!(g.snapshot().outcome, Outcome::Won);
        let end = json!(g.snapshot());
        assert_eq!(end["behaviors"]["timers"]["rescue"], 0);
        g.step(30.);
        tap(&mut g, 7);
        assert_eq!(json!(g.snapshot()), end);
        assert_eq!(
            json!(SceneGame::new(cfg.clone()).unwrap().snapshot()),
            initial
        );
    }
}

#[test]
fn changing_only_the_data_changes_the_goal() {
    let mut cfg = planar();
    let b = cfg.behaviors.as_mut().unwrap();
    b.counters[0].target = 1;
    b.events
        .iter_mut()
        .find(|e| e.id == "use-door")
        .unwrap()
        .conditions
        .clear();
    let mut g = SceneGame::new(cfg).unwrap();
    for i in [1, 3, 4, 6, 5, 7] {
        tap(&mut g, i);
    }
    assert_eq!(g.snapshot().outcome, Outcome::Won);
    assert_eq!(g.snapshot().count, 1);
}

fn input(g: &mut Run, seq: &mut u32, ms: f64, device: Device) {
    *seq += 1;
    g.input(TimedInput {
        ms,
        seq: *seq,
        player: 1,
        device,
    })
    .unwrap();
}

#[test]
fn movement_and_real_interactions_clear_the_spatial_level_at_multiple_draw_rates() {
    use Key::*;
    let mut baseline = None;
    for stride in [1, 2, 6] {
        let mut g = Run::new(Project::Spatial(rescue()), 42).unwrap();
        let mut seq = 0;
        for tick in 1..=360 {
            let at = f64::from(tick - 1) * 1000. / 60.;
            let mut press = |code, down| input(&mut g, &mut seq, at, Device::Key { code, down });
            match tick {
                1 => press(KeyW, true),
                101 => {
                    press(KeyW, false);
                    press(KeyD, true);
                }
                261 => {
                    press(KeyD, false);
                    press(KeyS, true);
                }
                _ => {}
            }
            if [1, 40, 41, 80, 140, 180, 220, 260, 261, 310, 360].contains(&tick) {
                press(KeyE, true);
                press(KeyE, false);
            }
            if tick % stride == 0 {
                g.frame(f64::from(tick) * 1000. / 60.).unwrap();
            }
        }
        let end = json!(g.world().snapshot());
        let objects: Vec<_> = g
            .replay()
            .unwrap()
            .steps
            .iter()
            .flat_map(|s| &s.objects)
            .map(String::as_str)
            .collect();
        assert_eq!(
            objects,
            [
                "key-1", "key-2", "key-3", "door", "battery", "west", "east", "boat"
            ]
        );
        assert_eq!(end["outcome"], "won");
        assert_eq!(end["behaviors"]["counters"], json!({"keys":3,"beacons":2}));
        assert_eq!(g.verify().unwrap(), None);
        let replay = json!(g.replay().unwrap());
        assert_eq!(&replay, baseline.get_or_insert(replay.clone()));
    }
}

fn with_events(events: Value) -> SceneSpec {
    let mut cfg = planar();
    let mut block = json!(cfg.behaviors);
    block["events"] = events;
    cfg.behaviors = Some(serde_json::from_value(block).unwrap());
    cfg
}

#[test]
fn start_and_timers_follow_fixed_ticks_pause_and_deadline_priority() {
    let mut cfg = with_events(json!([
        {"id":"start","trigger":{"trigger":"start"},"conditions":[],"actions":[{"action":"start_timer","timer":"rescue"}]},
        {"id":"end","trigger":{"trigger":"timer_elapsed","timer":"rescue"},"conditions":[],"actions":[{"action":"lose"}]},
        {"id":"finish","trigger":{"trigger":"interact","entity":"key-1"},"conditions":[{"condition":"timer_running","timer":"rescue"}],"actions":[{"action":"win"}]}
    ]));
    cfg.time = 10;
    for win in [true, false] {
        let mut g = Run::new(Project::Scene(cfg.clone()), 1).unwrap();
        assert_eq!(
            json!(g.world().snapshot())["behaviors"]["timers"]["rescue"],
            600
        );
        g.frame(250.).unwrap();
        g.pause();
        g.frame(1000.).unwrap();
        assert_eq!(
            json!(g.world().snapshot())["behaviors"]["timers"]["rescue"],
            585
        );
        g.resume();
        for n in 1..=19 {
            g.frame(500. * f64::from(n)).unwrap();
        }
        g.frame(9749.).unwrap();
        assert_eq!(
            json!(g.world().snapshot())["behaviors"]["timers"]["rescue"],
            1
        );
        if win {
            input(
                &mut g,
                &mut 0,
                9750.,
                Device::Pointer {
                    x: 100.,
                    y: 200.,
                    phase: Phase::Down,
                },
            );
        }
        let update = g.frame(9750.).unwrap();
        assert_eq!(update.tick, 600);
        assert_eq!(
            json!(update.state)["outcome"],
            if win { "won" } else { "lost" }
        );
        assert_eq!(g.verify().unwrap(), None);
    }
    let mut direct = SceneGame::new(cfg).unwrap();
    direct.step(9.99);
    assert_eq!(direct.snapshot().outcome, Outcome::Running);
    direct.step(0.01);
    assert_eq!(direct.snapshot().outcome, Outcome::Lost);
}

#[test]
fn invalid_behavior_never_falls_back_to_legacy_rules_or_bypasses_scene_checks() {
    let mut cfg = rescue();
    cfg.behaviors.as_mut().unwrap().version = 2;
    assert!(SpatialGame::new(cfg).is_err());
    let mut cfg = rescue();
    cfg.entities[0].x = 500;
    assert!(SpatialGame::new(cfg).is_err());
    let mut cfg = planar();
    cfg.entities[0].id = "unknown".into();
    assert!(
        weft_engine::scene::validate(&cfg)
            .unwrap_err()
            .contains("key-1")
    );
    let mut cfg = planar();
    cfg.rules = weft_rules::spatial::preset(false).rules;
    assert!(SceneGame::new(cfg).is_err());
}

#[test]
fn per_tick_budget_is_shared_by_separate_inputs_and_resets_next_tick() {
    let cfg = with_events(json!([
        {"id":"add","trigger":{"trigger":"interact","entity":"key-1"},"conditions":[],"actions":[{"action":"increment_counter","counter":"keys","amount":1}]},
        {"id":"end","trigger":{"trigger":"interact","entity":"key-2"},"conditions":[],"actions":[{"action":"win"}]}
    ]));
    let mut g = SceneGame::new(cfg).unwrap();
    for _ in 0..64 {
        tap(&mut g, 0);
    }
    assert_eq!(g.snapshot().count, 64);
    g.step(1. / 60.);
    for _ in 0..65 {
        tap(&mut g, 0);
    }
    let end = json!(g.snapshot());
    assert_eq!(end["count"], 128);
    assert_eq!(end["outcome"], "lost");
    assert!(end["behaviors"]["error"].as_str().unwrap().contains("事件"));
}

#[test]
fn counters_cross_once_variables_fire_only_on_change_and_overflow_is_bounded() {
    let cfg = with_events(json!([
        {"id":"add","trigger":{"trigger":"interact","entity":"key-1"},"conditions":[{"condition":"always"},{"condition":"entity_enabled","entity":"key-1"}],
         "actions":[{"action":"increment_counter","counter":"keys","amount":2147483647},{"action":"set_variable","variable":"power","value":-1}]},
        {"id":"cross","trigger":{"trigger":"counter_reached","counter":"keys"},"conditions":[],
         "actions":[{"action":"increment_counter","counter":"beacons","amount":1}]},
        {"id":"changed","trigger":{"trigger":"variable_changed","variable":"power"},"conditions":[],
         "actions":[{"action":"increment_counter","counter":"beacons","amount":1}]},
        {"id":"win","trigger":{"trigger":"interact","entity":"key-2"},"conditions":[],"actions":[{"action":"win"}]}
    ]));
    let mut g = SceneGame::new(cfg).unwrap();
    for _ in 0..3 {
        tap(&mut g, 0);
    }
    let state = g.snapshot().behaviors.unwrap();
    assert_eq!(state.counters["keys"], i32::MAX);
    assert_eq!(state.counters["beacons"], 2);
    assert_eq!(state.variables["power"], -1);
}

#[test]
fn restarting_and_stopping_a_timer_discards_previous_expiry() {
    let cfg = with_events(json!([
        {"id":"start","trigger":{"trigger":"interact","entity":"key-1"},"conditions":[],"actions":[{"action":"start_timer","timer":"rescue"}]},
        {"id":"stop","trigger":{"trigger":"interact","entity":"key-2"},"conditions":[],"actions":[{"action":"stop_timer","timer":"rescue"}]},
        {"id":"end","trigger":{"trigger":"timer_elapsed","timer":"rescue"},"conditions":[],"actions":[{"action":"win"}]}
    ]));
    let mut g = SceneGame::new(cfg).unwrap();
    tap(&mut g, 0);
    g.step(2.);
    tap(&mut g, 0);
    g.step(8.);
    assert_eq!(g.snapshot().behaviors.unwrap().timers["rescue"], 120);
    tap(&mut g, 1);
    g.step(3.);
    assert_eq!(g.snapshot().outcome, Outcome::Running);
    tap(&mut g, 0);
    g.step(f64::MAX);
    assert_eq!(g.snapshot().time, 23.);
    assert_eq!(g.snapshot().outcome, Outcome::Won);
}

#[test]
fn aggregate_action_limit_stops_before_executing_a_partial_event() {
    let actions = vec![json!({"action":"increment_counter","counter":"keys","amount":1}); 17];
    let cfg = with_events(json!([
        {"id":"batch","trigger":{"trigger":"interact","entity":"key-1"},"conditions":[],"actions":actions},
        {"id":"finish","trigger":{"trigger":"interact","entity":"key-2"},"conditions":[],"actions":[{"action":"win"}]}
    ]));
    let mut g = SceneGame::new(cfg).unwrap();
    for _ in 0..16 {
        tap(&mut g, 0);
    }
    let state = g.snapshot();
    assert_eq!(state.count, 255);
    assert_eq!(state.outcome, Outcome::Lost);
    assert!(
        state
            .behaviors
            .unwrap()
            .error
            .as_deref()
            .unwrap()
            .contains("动作")
    );
}

#[test]
fn timer_cascades_start_on_the_next_tick_and_time_out_without_boarding() {
    let mut cfg = with_events(json!([
        {"id":"start","trigger":{"trigger":"start"},"conditions":[],"actions":[{"action":"start_timer","timer":"rescue"}]},
        {"id":"next","trigger":{"trigger":"timer_elapsed","timer":"rescue"},"conditions":[],"actions":[{"action":"start_timer","timer":"last"}]},
        {"id":"end","trigger":{"trigger":"timer_elapsed","timer":"last"},"conditions":[],"actions":[{"action":"win"}]}
    ]));
    cfg.behaviors
        .as_mut()
        .unwrap()
        .timers
        .push(weft_spec::NamedTimer {
            id: "last".into(),
            duration: 1,
        });
    let mut g = SceneGame::new(cfg).unwrap();
    g.step(10.);
    assert_eq!(g.snapshot().behaviors.unwrap().timers["last"], 60);
    g.step(1.);
    assert_eq!(g.snapshot().outcome, Outcome::Won);

    let mut g = SceneGame::new(planar()).unwrap();
    for i in 0..7 {
        tap(&mut g, i);
    }
    g.step(10.);
    tap(&mut g, 7);
    assert_eq!(g.snapshot().outcome, Outcome::Lost);
    assert_eq!(g.snapshot().time, 10.);
}
