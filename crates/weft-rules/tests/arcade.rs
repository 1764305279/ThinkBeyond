use weft_rules::{decode, validate};
use weft_spec::{GameSpec, Mode};

#[test]
fn mole_hit_count_and_time_are_edited_together() {
    let recipe = decode(
        "云海打地鼠，25 秒内命中 16 只鼹鼠",
        &GameSpec::default(),
        None,
    )
    .unwrap();
    assert_eq!(
        (recipe.mode, recipe.target, recipe.time),
        (Mode::Mole, 16, 25)
    );
    let copy = decode("命中数改为 8，限时 20 秒", &recipe, None).unwrap();
    assert_eq!((copy.mode, copy.target, copy.time), (Mode::Mole, 8, 20));
    assert!(decode("命中数改为 0，限时 20 秒", &recipe, None).is_err());
    assert_eq!((recipe.target, recipe.time), (16, 25));
}

#[test]
fn memory_pairs_and_lives_are_independent() {
    let recipe = decode(
        "深海翻牌配对，配成 6 对，6 条命，速度慢一点",
        &GameSpec::default(),
        None,
    )
    .unwrap();
    assert_eq!(
        (recipe.mode, recipe.target, recipe.lives, recipe.speed),
        (Mode::Memory, 6, 6, 1)
    );
    let copy = decode("配对数改为 4，给我 5 条命", &recipe, None).unwrap();
    assert_eq!((copy.mode, copy.target, copy.lives), (Mode::Memory, 4, 5));
    assert!(decode("对数设为 0，给我 5 条命", &recipe, None).is_err());
    assert!(decode("配对数改为 4", &GameSpec::default(), None).is_err());
}

#[test]
fn snake_food_edits_preserve_the_mode_unless_flight_is_requested() {
    let recipe = decode(
        "森林贪吃蛇，吃 3 颗星星，限时 60 秒",
        &GameSpec::default(),
        None,
    )
    .unwrap();
    let copy = decode("速度慢一点，吃到 2 颗星星", &recipe, None).unwrap();
    assert_eq!((copy.mode, copy.target, copy.speed), (Mode::Snake, 2, 1));
    assert_eq!(
        (recipe.mode, recipe.target, recipe.speed),
        (Mode::Snake, 3, 2)
    );
    assert_eq!(
        decode("收集 4 颗宝石", &copy, None).unwrap().mode,
        Mode::Snake
    );
    assert_eq!(
        decode("改成飞行收集", &copy, None).unwrap().mode,
        Mode::Collect
    );
    assert_eq!(
        decode("收集 4 颗星星", &copy, Some(Mode::Collect))
            .unwrap()
            .mode,
        Mode::Collect
    );
}

#[test]
fn brick_goal_and_lives_can_be_changed_without_units() {
    let recipe = decode(
        "霓虹打砖块，击碎 12 块砖，限时 50 秒，4 条命",
        &GameSpec::default(),
        None,
    )
    .unwrap();
    assert_eq!(
        (recipe.mode, recipe.target, recipe.lives),
        (Mode::Bricks, 12, 4)
    );
    let copy = decode("砖块数改为 8，生命改为 5", &recipe, None).unwrap();
    assert_eq!((copy.mode, copy.target, copy.lives), (Mode::Bricks, 8, 5));
    assert!(decode("砖数改为 51，生命改为 5", &recipe, None).is_err());
    assert_eq!((recipe.target, recipe.lives), (12, 4));
}

#[test]
fn arcade_names_override_generic_verbs_and_accept_specific_units() {
    for (description, mode, target) in [
        ("做一个森林贪吃蛇，收集八颗星星", Mode::Snake, 8),
        ("打砖块，击碎十二块砖", Mode::Bricks, 12),
        ("益智翻牌，点击配对六对", Mode::Memory, 6),
        ("打地鼠，点击十只地鼠", Mode::Mole, 10),
    ] {
        let cfg = decode(description, &GameSpec::default(), None).unwrap();
        assert_eq!((cfg.mode, cfg.target), (mode, target));
        let edited = decode("目标改为 4，限时三十秒", &cfg, None).unwrap();
        assert_eq!((edited.mode, edited.target, edited.time), (mode, 4, 30));
        assert_eq!(cfg.target, target);
        assert!(decode("联网对战", &cfg, None).is_err());
        assert_eq!(
            decode(description, &cfg, Some(Mode::Tap)).is_ok(),
            mode != Mode::Memory
        );
    }
}

#[test]
fn arcade_goals_are_bounded_by_the_clock() {
    for (mode, cap) in [
        (Mode::Snake, 5),
        (Mode::Bricks, 7),
        (Mode::Memory, 5),
        (Mode::Mole, 10),
        (Mode::Fish, 7),
    ] {
        let cfg = GameSpec {
            time: 10,
            mode,
            target: cap,
            ..GameSpec::default()
        };
        assert!(validate(&cfg).is_ok());
        assert!(
            validate(&GameSpec {
                target: cap + 1,
                ..cfg
            })
            .unwrap_err()
            .contains("时间太短")
        );
        assert!(
            validate(&GameSpec {
                target: 50,
                time: 120,
                ..cfg
            })
            .is_ok()
        );
    }
}

#[test]
fn edits_between_platform_and_arcade_keep_distinct_goal_units() {
    let initial = GameSpec::default();
    let jump = decode("横版跳跃，闯两关", &initial, None).unwrap();
    let memory = decode("益智翻牌配对六对", &jump, None).unwrap();
    assert_eq!((memory.mode, memory.target), (Mode::Memory, 6));
    let duo = decode("同屏双人闯关，玩两关", &memory, None).unwrap();
    assert_eq!((duo.mode, duo.target), (Mode::Duo, 2));
    for text in ["横版跳跃加贪吃蛇", "打地鼠和双人闯关", "躲机关加打砖块"] {
        assert!(decode(text, &jump, None).is_err(), "{text}");
    }
    assert!(decode("翻牌", &jump, Some(Mode::Jump)).is_err());
    assert_eq!((jump.mode, jump.target), (Mode::Jump, 2));
}
