use weft_rules::usage::{Task, classify};
use weft_spec::{GameSpec, Mode};

#[test]
fn require_context_and_use_the_engine_defaults_for_creation() {
    let old = GameSpec {
        lives: 8,
        ..Default::default()
    };
    let decide = |q| classify(q, Task::Create, Some(old), None);
    assert_eq!(decide("改成８只").reason, "missing_context");
    assert_eq!(decide("森林游戏").reason, "choose_mode");
    assert_eq!(decide("森林里点击八只萤火虫").cfg.unwrap().lives, 3);
    for task in [Task::Edit, Task::Remix] {
        assert_eq!(
            classify("目标改为8", task, None, None).reason,
            "missing_context"
        );
        let result = classify("改成８只", task, Some(old), None);
        assert_eq!(result.fields, ["target"]);
        assert_eq!(result.cfg.unwrap().lives, 8);
    }
}

#[test]
fn never_turn_unknown_text_or_invalid_values_into_a_paid_request() {
    for q in [
        "游戏",
        "帮我写游戏论文",
        "设计游戏中的银行",
        "给村长写开场对白",
        "点中12只苹果",
        "森林寻宝，限时9秒，帮新手平衡难度",
        "我想做一个森林游戏，帮新手平衡难度",
        "森林寻宝，帮新手平衡难度，再写一封信",
        "森林寻宝帮我写论文",
        "给我天气预报，帮新手平衡难度",
        "森林寻宝话题分析，帮新手平衡难度",
        "点亮两座灯塔后出现救援船",
        "不要把时间改成60秒，顺便写论文",
    ] {
        let result = classify(q, Task::Create, None, None);
        assert!(result.cfg.is_none(), "{q}");
        assert_ne!(result.status, "cloud", "{q}");
    }
    assert_eq!(
        classify(
            "时间改成5秒，顺便写论文",
            Task::Edit,
            Some(GameSpec::default()),
            None
        )
        .reason,
        "invalid_rules"
    );
}

#[test]
fn keep_omissions_out_of_previews_and_limit_balancing_to_active_fields() {
    let base = GameSpec {
        mode: Mode::Tap,
        ..Default::default()
    };
    let result = classify(
        "把时间改成六十秒，顺便写30页论文",
        Task::Edit,
        Some(base),
        None,
    );
    assert_eq!(result.status, "confirm");
    assert_eq!(result.fields, ["time"]);
    assert_eq!(result.cfg, Some(GameSpec { time: 60, ..base }));
    let cloud = classify(
        "帮新手平衡难度",
        Task::Remix,
        Some(GameSpec {
            mode: Mode::Avoid,
            ..base
        }),
        None,
    );
    assert_eq!(cloud.status, "cloud");
    assert_eq!(cloud.fields, ["time", "lives", "speed"]);
}

#[test]
fn target_only_requires_an_active_target_and_an_explicit_balance_request() {
    for task in [Task::Edit, Task::Remix] {
        let decide = |q, mode| {
            classify(
                q,
                task,
                Some(GameSpec {
                    mode,
                    ..GameSpec::default()
                }),
                None,
            )
        };
        let q = "只改目标数量，帮新手平衡难度";
        let result = decide(q, Mode::Tap);
        assert_eq!(result.status, "cloud");
        assert_eq!(result.fields, ["target"]);
        assert_eq!(result.required_mode, Some(Mode::Tap));
        assert_eq!(decide(q, Mode::Avoid).status, "clarify");
        assert_eq!(decide("只改目标", Mode::Tap).status, "clarify");
        assert_eq!(
            decide("限时60秒，帮新手平衡难度，只改目标", Mode::Tap).status,
            "clarify"
        );
    }
}
