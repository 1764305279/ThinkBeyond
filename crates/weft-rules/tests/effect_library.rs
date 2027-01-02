use weft_rules::effect_library::{Operation, Request, catalog, plan};
use weft_spec::effects::{Effects, Event, Layer};
use weft_spec::{GameSpec, Mode, Theme};

fn forest() -> GameSpec {
    GameSpec {
        theme: Theme::Wood,
        mode: Mode::Tap,
        ..GameSpec::default()
    }
}

fn request(operations: Vec<Operation>) -> Request {
    Request {
        schema_version: 1,
        base_revision: 7,
        operations,
    }
}

fn text(value: &str) -> Operation {
    Operation::Describe {
        event: None,
        text: value.into(),
    }
}

#[test]
fn motif_names_and_ids_resolve_to_the_same_layers_on_supported_events() {
    let cfg = forest();
    let entries = catalog(&cfg).unwrap();
    let motifs: Vec<_> = entries.iter().filter(|p| p.id.starts_with("fx-")).collect();
    assert_eq!(motifs.len(), 52);
    for entry in motifs {
        assert!(!entry.recommended);
        let [Layer::Motif { id, .. }] = entry.layers.as_slice() else {
            panic!("{} is not a single graphic", entry.id)
        };
        assert_eq!(entry.id, id);
        let named = plan(
            &cfg,
            &Effects::default(),
            7,
            request(vec![text(&format!("胜利时用{}", entry.name))]),
        )
        .unwrap();
        assert_eq!(named.changed, [Event::Win]);
        assert_eq!(named.effects.win.as_ref().unwrap(), &entry.layers);
        let by_id = Operation::UsePreset {
            id: entry.id.into(),
            version: 1,
            event: Event::Damage,
        };
        let with_damage = plan(&cfg, &named.effects, 7, request(vec![by_id])).unwrap();
        assert_eq!(with_damage.effects.damage.as_ref().unwrap(), &entry.layers);
        assert_eq!(with_damage.effects.win, named.effects.win);
    }
    let avoid = GameSpec {
        mode: Mode::Avoid,
        ..cfg
    };
    for bad in [
        "拾取时用回旋刀阵",
        "胜利时用战吼震荡，把目标改成3",
        "太极化境和双刃交锋",
    ] {
        assert!(plan(&avoid, &Effects::default(), 7, request(vec![text(bad)])).is_err());
    }
    let selected = Operation::Describe {
        event: Some(Event::Loss),
        text: "瞬影移形".into(),
    };
    let result = plan(&avoid, &Effects::default(), 7, request(vec![selected])).unwrap();
    assert_eq!(result.changed, [Event::Loss]);
    assert_eq!(
        result.effects.loss.unwrap(),
        entries
            .iter()
            .find(|p| p.name == "瞬影移形")
            .unwrap()
            .layers
    );
}

#[test]
fn complete_preserves_opt_out_custom_layers_and_the_base_game() {
    let cfg = forest();
    let mut old = Effects {
        damage: Some(vec![]),
        ..Effects::default()
    };
    old.win = Some(Effects::default().resolve().unwrap()[0].clone());
    let first = plan(&cfg, &old, 7, request(vec![Operation::Complete {}])).unwrap();
    assert_eq!(first.changed, [Event::Pickup, Event::Loss]);
    assert_eq!(first.effects.damage, old.damage);
    assert_eq!(first.effects.win, old.win);
    assert!(old.pickup.is_none());
    assert!(
        plan(
            &cfg,
            &first.effects,
            7,
            request(vec![Operation::Complete {}])
        )
        .unwrap()
        .changed
        .is_empty()
    );
}

#[test]
fn catalog_matches_event_reachability_and_all_recipes_can_be_frozen() {
    for mode in [Mode::Tap, Mode::Collect, Mode::Avoid] {
        let cfg = GameSpec { mode, ..forest() };
        let entries = catalog(&cfg).unwrap();
        assert_eq!(
            entries.iter().any(|e| e.event == Event::Pickup),
            mode != Mode::Avoid
        );
        for event in Event::ALL {
            let picks: Vec<_> = entries.iter().filter(|e| e.event == event).collect();
            if event == Event::Pickup && mode == Mode::Avoid {
                continue;
            }
            assert!(picks.len() >= 3);
            assert_eq!(picks.iter().filter(|e| e.recommended).count(), 1);
            for item in picks {
                assert_eq!(entries.iter().filter(|e| e.id == item.id).count(), 1);
                let op = Operation::UsePreset {
                    event,
                    id: item.id.into(),
                    version: item.version,
                };
                let result = plan(&cfg, &Effects::default(), 7, request(vec![op])).unwrap();
                assert_eq!(result.changed, [event]);
                assert_eq!(
                    result.effects.resolve().unwrap()[event as usize],
                    item.layers
                );
            }
        }
    }
    let avoid = GameSpec {
        mode: Mode::Avoid,
        ..forest()
    };
    assert!(
        plan(
            &avoid,
            &Effects::default(),
            7,
            request(vec![text("拾取时用萤火绽放")])
        )
        .is_err()
    );
    assert!(
        catalog(&GameSpec {
            mode: Mode::Jump,
            ..forest()
        })
        .is_err()
    );
}

#[test]
fn two_rounds_edit_only_the_stars_and_reject_partial_or_stale_input() {
    let cfg = forest();
    let old = Effects::default();
    let first = plan(
        &cfg,
        &old,
        7,
        request(vec![text(
            "先扩散一圈金光，过 ８０ 毫秒飘出 8 颗星，半秒消失",
        )]),
    )
    .unwrap();
    let second = plan(
        &cfg,
        &first.effects,
        7,
        request(vec![text("星星减半，光圈保留")]),
    )
    .unwrap();
    let before = first.effects.pickup.as_ref().unwrap();
    let after = second.effects.pickup.as_ref().unwrap();
    assert_eq!(before[0], after[0]);
    assert!(
        matches!(&before[1],Layer::Burst{params,delay_ms:80,..} if params.count==8 && params.duration_ms==500)
    );
    assert!(matches!(&after[1],Layer::Burst{params,..} if params.count==4));
    assert!(plan(&cfg, &old, 8, request(vec![Operation::Complete {}])).is_err());
    for bad in [
        "胜利时用轻微受伤",
        "萤火绽放，把目标改成3只",
        "光圈配六十五颗星",
        "过-10毫秒",
        "星星减半",
        "胜利时放烟花",
    ] {
        assert!(
            plan(&cfg, &old, 7, request(vec![text(bad)])).is_err(),
            "{bad}"
        );
    }
    assert_eq!(old, Effects::default());
}
