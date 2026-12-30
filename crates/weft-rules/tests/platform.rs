use weft_rules::{decode, validate};
use weft_spec::{GameSpec, Item, Mode, Theme};

fn parse(q: &str) -> GameSpec {
    decode(q, &GameSpec::default(), None).unwrap_or_else(|err| panic!("{q}: {err}"))
}

#[test]
fn platform_presets_resolve_without_overwriting_unmentioned_fields() {
    let jump = GameSpec {
        mode: Mode::Jump,
        time: 60,
        target: 3,
        lives: 5,
        ..GameSpec::default()
    };
    assert_eq!(
        parse("在云海做横版跳跃，收集星星，60 秒闯 3 关，5 条命。"),
        jump
    );
    assert_eq!(
        parse("在霓虹城市躲机关，避开尖刺和锯轮，60 秒闯 3 关，5 条命。"),
        GameSpec {
            mode: Mode::Traps,
            theme: Theme::Neon,
            ..jump
        }
    );
    assert_eq!(
        parse("森林双人闯关，踩亮开关一起过桥，90 秒闯 3 关，6 条命。"),
        GameSpec {
            mode: Mode::Duo,
            theme: Theme::Wood,
            time: 90,
            lives: 6,
            ..jump
        }
    );
}

#[test]
fn stage_count_and_collectible_count_are_distinct() {
    let old = parse("深海飞行收集 10 颗宝石，5条命，20秒，快速");
    let jump = GameSpec {
        mode: Mode::Jump,
        target: 2,
        ..old
    };
    for q in [
        "横版跳跃",
        "做一个平台跳跃，闯两关",
        "横版跳跃，每关收集三颗宝石",
    ] {
        assert_eq!(decode(q, &old, None).unwrap(), jump, "{q}");
    }
    let one = GameSpec { target: 1, ..jump };
    for q in [
        "改成一关",
        "只玩１关",
        "减一关",
        "把关数从2改为1",
        "关卡数改成一",
    ] {
        assert_eq!(decode(q, &jump, None).unwrap(), one, "{q}");
    }
    assert_eq!(
        decode("收集三封信", &one, None).unwrap(),
        GameSpec {
            item: Item::Mail,
            ..one
        }
    );
    for q in ["只玩两关", "再加一关", "设为２个关卡"] {
        assert_eq!(decode(q, &one, None).unwrap(), jump, "{q}");
    }
    assert_eq!(
        decode("换成双人合作，多给两条命", &one, None).unwrap(),
        GameSpec {
            mode: Mode::Duo,
            lives: 7,
            ..one
        }
    );
    assert_eq!(decode("改成飞行收集 10 颗宝石", &jump, None).unwrap(), old);
}

#[test]
fn selector_and_implicit_lengths_share_validation() {
    for mode in [Mode::Jump, Mode::Traps, Mode::Duo] {
        for (time, target) in [(10, 1), (19, 1), (20, 2), (29, 2), (30, 3), (120, 3)] {
            let q = format!("森林，{time} 秒");
            let spec = decode(&q, &GameSpec::default(), Some(mode)).unwrap();
            assert_eq!((spec.mode, spec.time, spec.target), (mode, time, target));
            assert!(validate(&spec).is_ok());
            for invalid in [0, -1, 4, i32::MAX] {
                let err = validate(&GameSpec {
                    target: invalid,
                    ..spec
                })
                .unwrap_err();
                assert!(err.contains("关"), "{err}");
            }
        }
        let draft = decode("２关，20秒", &GameSpec::default(), Some(mode)).unwrap();
        assert!(decode("减少1秒", &draft, None).unwrap_err().contains("秒"));
        assert!(decode("", &draft, Some(mode)).is_err());
    }
}

#[test]
fn natural_language_can_describe_the_fixed_goals() {
    for q in [
        "同屏双人横版跳跃",
        "双人闯关，两人分别点亮两个同色开关",
        "２位玩家各自点亮同色开关，共享５条命",
        "做一个２D两个人的游戏，合作闯关",
        "做一个两个人的游戏，同屏过桥",
        "本地同屏合作，一起过桥",
    ] {
        assert_eq!(parse(q).mode, Mode::Duo, "{q}");
    }
    assert_eq!(
        parse("横版跳跃，60秒闯两关每关收集三颗星星再进门"),
        GameSpec {
            mode: Mode::Jump,
            time: 60,
            target: 2,
            ..GameSpec::default()
        }
    );
}

#[test]
fn studio_edits_preserve_the_active_platform_draft() {
    let old = parse("森林双人闯关");
    assert_eq!(
        old,
        GameSpec {
            mode: Mode::Duo,
            theme: Theme::Wood,
            target: 3,
            ..GameSpec::default()
        }
    );
    let one = decode("只玩一关", &old, None).unwrap();
    assert_eq!(one, GameSpec { target: 1, ..old });
    for (q, expected) in [
        (
            "改成三关，限时 60 秒",
            GameSpec {
                target: 3,
                time: 60,
                ..one
            },
        ),
        ("只玩两关", GameSpec { target: 2, ..one }),
        ("多给两条命", GameSpec { lives: 5, ..one }),
        (
            "换成霓虹城市",
            GameSpec {
                theme: Theme::Neon,
                ..one
            },
        ),
        ("速度慢一点", GameSpec { speed: 1, ..one }),
        (
            "换成横版跳跃",
            GameSpec {
                mode: Mode::Jump,
                ..one
            },
        ),
    ] {
        assert_eq!(decode(q, &one, None).unwrap(), expected, "{q}");
    }
}

#[test]
fn stages_never_become_collectible_quantities_when_leaving_a_platform_game() {
    let old = parse("双人闯关，只玩一关，60秒");
    for (q, target) in [
        ("改成飞行收集", 10),
        ("换成点选寻宝", 10),
        ("改成极限躲避", 10),
        ("改成飞行收集，10秒", 5),
        ("换成点选寻宝，10秒", 9),
        ("改成飞行收集，收集7颗星星", 7),
    ] {
        let next = decode(q, &old, None).unwrap();
        assert!(!next.mode.is_platform());
        assert_eq!(next.target, target, "{q}");
    }
    assert_eq!(old.target, 1);
}

#[test]
fn per_stage_life_and_timer_aliases_cannot_change_the_whole_game() {
    let old = parse("横版跳跃，60秒闯两关");
    for edit in [
        "30s",
        "３０ S",
        "5次机会",
        "血量为5",
        "限时30",
        "时间改为30",
    ] {
        let prompt = format!("速度快一点，每关{edit}");
        assert!(decode(&prompt, &old, None).is_err(), "{prompt}");
    }
    let game = decode("每关收集三颗星星，整局30s，5次机会", &old, None).unwrap();
    assert_eq!((game.target, game.time, game.lives), (2, 30, 5));
}

#[test]
fn unsupported_requests_leave_the_old_draft_intact() {
    let draft = parse("森林收集 12 只萤火虫，30 秒");
    for q in [
        "双人联网合作",
        "两人联机闯关，限时60秒",
        "双人闯关，每人5条命",
        "双人闯关，各自3条命",
        "双人闯关，撞到机关扣2条命",
        "双人闯关，加上排行榜",
        "双人闯关，设置三个开关",
        "双人跳跃，点击12只萤火虫",
        "双人闯关，收集宝石",
        "躲机关，支持多人联机",
        "横版跳跃，四关",
        "横版跳跃，限时19秒，２关",
        "横版跳跃，闯999999999999999999999关",
        "横版跳跃，改成0关，限时60秒",
        "横版跳跃，改成-1关",
        "横版跳跃，闯1.5关",
        "横版跳跃，收集4颗星星，2关",
        "横版跳跃，收集三颗苹果",
        "横版跳跃，设置三个开关",
        "横版跳跃，踩亮开关",
        "横版跳跃，改成两段跳",
        "横版跳跃，增加三个跳台",
        "横版跳跃，收集三颗星星和宝石",
        "躲机关，收集 3 颗星星",
        "躲机关，每关30秒",
        "横版跳跃，跳到第三关",
        "横版跳跃，增加敌人",
        "横版跳跃，完全照搬原作",
        "双人闯关，增加锯轮",
        "横版跳跃、躲机关、双人闯关",
        "森林寻宝，3关",
    ] {
        assert!(decode(q, &draft, None).is_err(), "{q}");
    }
    assert_eq!(draft, parse("森林收集 12 只萤火虫，30 秒"));
}
