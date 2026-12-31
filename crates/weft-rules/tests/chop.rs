use weft_rules::{decode, validate};
use weft_spec::{GameSpec, Mode};

#[test]
fn describing_the_controls_does_not_override_the_game_or_goal() {
    let text = "创作一个剁鱼的游戏，用户屏幕上出现一个砧板，砧板上面有一条鱼，用户点击屏幕视为剁一次刀，砧板上的鱼通过翻滚、翘尾、翘头、蹦跳来躲避用户的刀";
    let cfg = decode(text, &GameSpec::default(), None).unwrap();
    let (_, report) = weft_rules::analyze_intent(text, Some(&GameSpec::default()), None);
    assert!(
        report.ignored.is_empty() && report.unsupported.is_empty(),
        "{report:?}"
    );
    let (_, report) = weft_rules::analyze_intent("剁鱼，翘尾，梦幻氛围", Some(&cfg), None);
    assert_eq!(report.ignored, ["梦幻氛围"]);
    let (_, report) = weft_rules::analyze_intent(
        "剁鱼，鱼会翻滚和翘尾，玩家点击屏幕剁一刀，翘头和天气变化",
        Some(&cfg),
        None,
    );
    assert_eq!(report.ignored, ["翘头和天气变化"]);
    assert_eq!((cfg.mode, cfg.time, cfg.target), (Mode::Chop, 30, 12));
    for q in ["剁鱼，点一下剁一刀", "砧板上的鱼会跳跃躲刀", "切鱼游戏"] {
        assert_eq!(decode(q, &GameSpec::default(), None).unwrap(), cfg);
    }
    let edited = decode("改成二十秒命中八刀，慢一点", &cfg, None).unwrap();
    assert_eq!(
        (edited.mode, edited.time, edited.target, edited.speed),
        (Mode::Chop, 20, 8, 1)
    );
    assert_eq!(decode("命中六次", &cfg, None).unwrap().target, 6);
    assert_eq!(decode("目标改为8", &cfg, None).unwrap().target, 8);
    assert_eq!(
        decode("点击12只萤火虫", &cfg, None).unwrap().mode,
        Mode::Tap
    );
}

#[test]
fn invalid_objectives_are_atomic_and_stage_counts_stay_separate() {
    let first = decode("双人闯关，两关", &GameSpec::default(), None).unwrap();
    let game = decode("剁鱼", &first, None).unwrap();
    assert_eq!(game.target, 12);
    for q in [
        "10秒命中11刀",
        "命中0刀",
        "命中51刀",
        "给我3条命",
        "砧板上有两条鱼",
    ] {
        assert!(decode(q, &game, None).is_err(), "{q}");
    }
    assert!(validate(&game).is_ok());
    assert_eq!(decode("横版跳跃", &game, None).unwrap().target, 3);
    assert_eq!(
        decode("限时十秒", &first, Some(Mode::Chop)).unwrap().target,
        10
    );
}

#[test]
fn fish_edits_cannot_apply_an_unrelated_target_or_life_count() {
    let old = decode("剁鱼，命中八刀", &GameSpec::default(), None).unwrap();
    for edit in [
        "命中5只地鼠",
        "目标6块",
        "命中七个苹果",
        "5命",
        "血量为5",
        "命数设为3",
    ] {
        let prompt = format!("60秒，{edit}");
        assert!(decode(&prompt, &old, None).is_err(), "{prompt}");
    }
    for edit in ["命中五刀", "目标改为5", "命中五次"] {
        assert_eq!(decode(edit, &old, None).unwrap().target, 5, "{edit}");
    }
}
