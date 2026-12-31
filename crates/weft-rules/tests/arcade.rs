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

#[test]
fn editing_fish_and_bubble_games_respects_explicit_arcade_names_and_caps() {
    let fish = decode("剁鱼，十秒命中八刀", &GameSpec::default(), None).unwrap();
    let duel = decode("双人泡泡对战，每人两条命，十秒", &fish, None).unwrap();
    assert_eq!((duel.mode, duel.lives, duel.time), (Mode::Bubble, 2, 10));
    let solo = decode("单人泡泡对战，30秒", &duel, None).unwrap();
    assert_eq!((solo.mode, solo.time), (Mode::Bubble, 30));
    let duo = decode("双人闯关，十秒一关", &duel, None).unwrap();
    for old in [fish, duel, duo] {
        for (prompt, mode, target) in [
            ("贪吃蛇", Mode::Snake, 5),
            ("翻牌配对", Mode::Memory, 5),
            ("打砖块", Mode::Bricks, 7),
            ("打地鼠", Mode::Mole, 10),
            ("打地鼠，命中九只鼹鼠", Mode::Mole, 9),
        ] {
            let game = decode(prompt, &old, None).unwrap();
            assert_eq!((game.mode, game.target, game.time), (mode, target, 10));
        }
        assert!(decode("翻牌配对，六对", &old, None).is_err());
    }
}

#[test]
fn explicit_mode_replacements_ignore_only_the_previous_game() {
    let names = [
        "飞行收集",
        "极限躲避",
        "点选寻宝",
        "横版跳跃",
        "躲机关",
        "双人闯关",
        "贪吃蛇",
        "打砖块",
        "益智翻牌",
        "打地鼠",
        "剁鱼",
        "泡泡对战",
    ];
    for before in names {
        let old = decode(before, &GameSpec::default(), None).unwrap();
        for after in names {
            let expected = decode(&format!("改成{after}"), &old, None).unwrap();
            let prompt = format!("把{before}改成{after}");
            assert_eq!(decode(&prompt, &old, None), Ok(expected), "{prompt}");
        }
    }
    for prompt in [
        "把联网对战改成剁鱼",
        "把怪物改成双人闯关",
        "把背景音乐改成翻牌",
    ] {
        assert!(
            decode(prompt, &GameSpec::default(), None).is_err(),
            "{prompt}"
        );
    }
}

#[test]
fn different_arcade_modes_cannot_share_a_single_edit() {
    for prompt in [
        "贪吃蛇和打砖块，60秒",
        "潮汐图鉴加云田鼹鼠，60秒",
        "snake 和 memory，60秒",
    ] {
        assert!(
            decode(prompt, &GameSpec::default(), None).is_err(),
            "{prompt}"
        );
    }
    assert_eq!(
        decode("贪吃蛇青芽巡游，60秒", &GameSpec::default(), None)
            .unwrap()
            .mode,
        Mode::Snake
    );
}

#[test]
fn incompatible_games_and_units_are_rejected_together_with_their_time_edits() {
    let original = decode("森林翻牌，限时30秒，配对六对", &GameSpec::default(), None).unwrap();
    for (prompt, forced) in [
        ("60秒，泡泡对战和打砖块", None),
        ("60秒，剁鱼加打地鼠", None),
        ("60秒，贪吃蛇", Some(Mode::Chop)),
        ("60秒，翻牌", Some(Mode::Bubble)),
        ("60秒，剁鱼", Some(Mode::Snake)),
        ("60秒，泡泡对战", Some(Mode::Memory)),
        ("60秒，剁鱼，命中三对", None),
        ("60秒，剁鱼，击碎四块砖", None),
        ("60秒，打地鼠，命中五刀", None),
        ("60秒，打砖块，配对六对", None),
        ("60秒，剁鱼，命中两条鱼", None),
    ] {
        assert!(
            decode(prompt, &original, forced).is_err(),
            "{prompt} {forced:?}"
        );
    }
    assert_eq!(
        (original.mode, original.time, original.target),
        (Mode::Memory, 30, 6)
    );
}
