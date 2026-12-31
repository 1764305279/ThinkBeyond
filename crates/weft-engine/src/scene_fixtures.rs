use weft_spec::{
    CountAction, EntityKind, SceneEntity, SceneMode, SceneRule, SceneSpec, TapAction, Theme,
};

pub(super) fn scene(
    kind: EntityKind,
    action: TapAction,
    count: i32,
    goal: EntityKind,
    visible: bool,
) -> SceneSpec {
    let mut spec = SceneSpec {
        version: 2,
        mode: SceneMode::Scene,
        theme: Theme::Wood,
        time: 10,
        entities: vec![SceneEntity {
            id: "exit".into(),
            kind: goal,
            x: 900,
            y: 470,
            visible,
            enabled: false,
        }],
        behaviors: None,
        rules: vec![
            SceneRule::Count {
                value: count,
                target: "exit".into(),
                action: CountAction::Activate,
            },
            SceneRule::Tap {
                source: "exit".into(),
                action: TapAction::Win,
            },
        ],
    };
    for i in 0..count {
        let id = format!("part_{i}");
        spec.entities.push(SceneEntity {
            id: id.clone(),
            kind,
            x: 60 + 100 * (i % 9),
            y: 100 + 100 * (i / 9),
            visible: true,
            enabled: true,
        });
        spec.rules.push(SceneRule::Tap { source: id, action });
    }
    spec
}

pub(super) fn room() -> SceneSpec {
    scene(EntityKind::Key, TapAction::Take, 3, EntityKind::Door, true)
}

pub(super) fn island() -> SceneSpec {
    SceneSpec {
        theme: Theme::Sea,
        ..scene(
            EntityKind::Beacon,
            TapAction::Light,
            2,
            EntityKind::Boat,
            false,
        )
    }
}
