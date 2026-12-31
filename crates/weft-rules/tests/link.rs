use weft_rules::{decode, validate};
use weft_spec::{GameSpec, Mode, Theme};

#[test]
fn link_v1_names_pair_and_time_edits_preserve_legacy_units() {
    let garden = decode("花圃连片，6 色，目标 360 分", &GameSpec::default(), None).unwrap();
    for name in ["星图连线", "做一局益智连连看", "连线", "LINK"] {
        let cfg = decode(name, &garden, None).unwrap();
        assert_eq!(
            (cfg.mode, cfg.theme, cfg.target, cfg.lives),
            (Mode::Link, Theme::Neon, 12, 3)
        );
        for edit in [
            "消除八对星标，时限三十秒",
            "对数改为八，限时30",
            "把配对数改为8，时间改成30秒",
        ] {
            let copy = decode(edit, &cfg, None).unwrap();
            assert_eq!((copy.target, copy.time), (8, 30), "{edit}");
        }
        let memory = decode("翻牌配对六对", &cfg, None).unwrap();
        assert_eq!((memory.mode, memory.target), (Mode::Memory, 6));
        assert_eq!(decode("花圃", &cfg, None).unwrap().target, 120);
        assert_eq!(decode("点选寻宝", &cfg, None).unwrap().target, 10);
    }
    let cfg = decode("森林，16 对，2 分钟", &garden, Some(Mode::Link)).unwrap();
    assert_eq!((cfg.theme, cfg.target, cfg.time), (Theme::Wood, 16, 120));
    assert_eq!(decode("1对，10秒", &cfg, None).unwrap().target, 1);
}

#[test]
fn link_v1_rejects_partial_or_out_of_range_edits() {
    let cfg = decode(
        "星图连线，45 秒内连成 12 对星标",
        &GameSpec::default(),
        None,
    )
    .unwrap();
    for edit in [
        "0 对",
        "-1 对",
        "17 对",
        "1.5 对",
        "对数 8，时限 9 秒",
        "时限121秒",
        "对数改为，限时 30 秒",
        "对数八，时限改成",
        "对数 5 秒",
        "时限 5 对",
        "30 秒，目标 8 分",
        "4 个星标，30 秒",
        "3 条命",
        "慢一点，2 对",
        "3次转弯，6对",
    ] {
        assert!(decode(edit, &cfg, None).is_err(), "{edit}");
    }
    assert_eq!((cfg.target, cfg.time), (12, 45));
    assert!(validate(&GameSpec { target: 17, ..cfg }).is_err());
}

#[test]
fn fixed_link_rules_in_the_prompt_are_not_editable_quantities() {
    for description in [
        "星图连线，选两个同图案星标，最多两次转弯，45 秒内连成 8 对",
        "连连看，点击2个相同星标，最多转两次弯，8 对，45 秒",
        "星图连线，最多 2 次转弯，8 对，45 秒",
    ] {
        let cfg = decode(description, &GameSpec::default(), None).unwrap();
        assert_eq!((cfg.mode, cfg.target, cfg.time), (Mode::Link, 8, 45));
    }
    for edit in [
        "连连看，最多转三次弯，8 对",
        "星图连线，选三个相同星标，8 对",
        "星图连线，8 对，4 次机会",
    ] {
        assert!(decode(edit, &GameSpec::default(), None).is_err());
    }
}
