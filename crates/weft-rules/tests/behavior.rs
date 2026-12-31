use weft_rules::behavior::{MAX_ACTIONS_PER_TICK, MAX_EVENTS_PER_TICK, validate};
use weft_spec::{
    BehaviorAction::*, BehaviorCondition::*, BehaviorEvent, BehaviorSpec, BehaviorTrigger::*,
    NamedCounter, NamedTimer, NamedVariable,
};

fn sample() -> BehaviorSpec {
    BehaviorSpec {
        version: 1,
        counters: vec![NamedCounter {
            id: "keys".into(),
            value: 0,
            target: 1,
        }],
        variables: vec![NamedVariable {
            id: "power".into(),
            value: 0,
        }],
        timers: vec![NamedTimer {
            id: "rescue".into(),
            duration: 10,
        }],
        events: vec![
            BehaviorEvent {
                id: "pickup".into(),
                trigger: Interact {
                    entity: "key".into(),
                },
                conditions: vec![EntityEnabled {
                    entity: "key".into(),
                }],
                actions: vec![IncrementCounter {
                    counter: "keys".into(),
                    amount: 1,
                }],
            },
            BehaviorEvent {
                id: "unlock".into(),
                trigger: CounterReached {
                    counter: "keys".into(),
                },
                conditions: vec![],
                actions: vec![SetVariable {
                    variable: "power".into(),
                    value: 1,
                }],
            },
            BehaviorEvent {
                id: "charge".into(),
                trigger: VariableChanged {
                    variable: "power".into(),
                },
                conditions: vec![CounterAtLeast {
                    counter: "keys".into(),
                    value: 1,
                }],
                actions: vec![StartTimer {
                    timer: "rescue".into(),
                }],
            },
            BehaviorEvent {
                id: "finish".into(),
                trigger: TimerElapsed {
                    timer: "rescue".into(),
                },
                conditions: vec![VariableEquals {
                    variable: "power".into(),
                    value: 1,
                }],
                actions: vec![Win],
            },
        ],
    }
}

fn check(spec: &BehaviorSpec) -> Result<(), String> {
    validate(spec, ["key", "exit"])
}

fn rejects(spec: &BehaviorSpec, expected: &str) {
    let msg = check(spec).unwrap_err();
    assert!(msg.contains(expected), "{msg} should mention {expected}");
}

#[test]
fn checks_every_typed_reference_including_dormant_events() {
    check(&sample()).unwrap();
    let missing = || "ghost".to_string();
    for trigger in [
        Interact { entity: missing() },
        CounterReached { counter: missing() },
        VariableChanged {
            variable: missing(),
        },
        TimerElapsed { timer: missing() },
    ] {
        let mut spec = sample();
        spec.events[0].trigger = trigger;
        rejects(&spec, "ghost");
    }
    for condition in [
        CounterAtLeast {
            counter: missing(),
            value: 1,
        },
        VariableEquals {
            variable: missing(),
            value: 0,
        },
        EntityActive { entity: missing() },
        EntityEnabled { entity: missing() },
        TimerRunning { timer: missing() },
    ] {
        let mut spec = sample();
        spec.events[1].conditions.push(condition);
        rejects(&spec, "ghost");
    }
    for action in [
        SetEntityActive {
            entity: missing(),
            active: true,
        },
        SetEntityVisible {
            entity: missing(),
            visible: false,
        },
        SetEntityEnabled {
            entity: missing(),
            enabled: false,
        },
        IncrementCounter {
            counter: missing(),
            amount: 1,
        },
        SetVariable {
            variable: missing(),
            value: 1,
        },
        StartTimer { timer: missing() },
        StopTimer { timer: missing() },
    ] {
        let mut spec = sample();
        spec.events[2].actions.push(action);
        rejects(&spec, "ghost");
    }
    let mut spec = sample();
    spec.events[0].trigger = Interact {
        entity: "power".into(),
    };
    rejects(&spec, "power");
}

#[test]
fn rejects_invalid_numbers_ids_and_ambiguous_or_missing_rules() {
    let invalid: &[fn(&mut BehaviorSpec)] = &[
        |s| s.version = 2,
        |s| s.counters.push(s.counters[0].clone()),
        |s| s.variables.push(s.variables[0].clone()),
        |s| s.timers.push(s.timers[0].clone()),
        |s| s.events[0].id = "finish".into(),
        |s| s.events[1].id = "bad name".into(),
        |s| s.events[2].id = "x".repeat(33),
        |s| s.events[0].trigger = s.events[1].trigger.clone(),
        |s| s.counters[0].value = -1,
        |s| s.counters[0].target = 0,
        |s| s.timers[0].duration = 0,
        |s| s.timers[0].duration = i32::MAX,
        |s| {
            s.events[0].actions = vec![IncrementCounter {
                counter: "keys".into(),
                amount: 0,
            }]
        },
        |s| s.events[0].actions.clear(),
        |s| {
            s.events[3].actions = vec![StopTimer {
                timer: "rescue".into(),
            }]
        },
        |s| s.events[3].actions.push(Lose),
    ];
    for (i, mutate) in invalid.iter().enumerate() {
        let mut spec = sample();
        mutate(&mut spec);
        assert!(check(&spec).is_err(), "case {i}");
    }
}

#[test]
fn rejects_self_and_indirect_cycles_even_behind_conditions() {
    let mut spec = sample();
    spec.events[2].actions.push(SetVariable {
        variable: "power".into(),
        value: 2,
    });
    rejects(&spec, "循环");
    spec.events[2].actions.pop();
    spec.events[3].actions.insert(
        0,
        IncrementCounter {
            counter: "keys".into(),
            amount: 1,
        },
    );
    rejects(&spec, "循环");
    spec.events[3].actions[0] = StartTimer {
        timer: "rescue".into(),
    };
    rejects(&spec, "循环");
    spec.events[3].actions[0] = StopTimer {
        timer: "rescue".into(),
    };
    check(&spec).unwrap();
}

fn chain(depth: usize, fanout: usize) -> BehaviorSpec {
    let mut spec = sample();
    spec.events.clear();
    for i in 0..depth {
        let id = format!("v{i}");
        spec.variables.push(NamedVariable {
            id: id.clone(),
            value: 0,
        });
        let actions = if i + 1 == depth {
            vec![Win]
        } else {
            (1..=fanout)
                .map(|n| SetVariable {
                    variable: format!("v{}", i + 1),
                    value: n as i32,
                })
                .collect()
        };
        spec.events.push(BehaviorEvent {
            id: format!("event{i}"),
            trigger: VariableChanged { variable: id },
            conditions: vec![],
            actions,
        });
    }
    spec.events[0].trigger = Start;
    spec
}

#[test]
fn limits_include_transitive_fanout_depth_and_action_cost() {
    let mut spec = chain(6, 2);
    assert_eq!(MAX_EVENTS_PER_TICK, 64);
    check(&spec).unwrap(); // 1+2+4+8+16+32
    rejects(&chain(7, 2), "事件");
    rejects(&chain(17, 1), "深度");
    assert_eq!(MAX_ACTIONS_PER_TICK, 256);
    spec.events.last_mut().unwrap().actions.splice(
        0..0,
        vec![
            SetEntityActive {
                entity: "exit".into(),
                active: true
            };
            8
        ],
    );
    rejects(&spec, "动作");
    let mut spec = sample();
    spec.events = vec![spec.events[0].clone(); 65];
    rejects(&spec, "上限");
}
