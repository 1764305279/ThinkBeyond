use weft_rules::{FieldSource, analyze_creation, decode};
use weft_spec::{GameSpec, Mode};

#[test]
fn creation_and_edits_bind_adjacent_minutes_and_seconds() {
    let old = GameSpec::default();
    for duration in [
        "1分钟30秒",
        "一分钟三十秒",
        "１ 分钟 ３０ 秒钟",
        "一 分钟 30 秒",
        "1分钟三十秒",
        "1分钟30s",
    ] {
        let prompt = format!("森林点亮12只萤火虫，限时{duration}");
        let created = analyze_creation(&prompt, None).unwrap();
        assert_eq!(created.candidate.time, 90, "{prompt}");
        assert_eq!(created.sources.time, FieldSource::Explicit);
        assert_eq!(created.candidate.mode, Mode::Tap);
        assert_eq!(created.candidate.target, 12);
        assert_eq!(decode(&prompt, &old, None).unwrap(), created.candidate);
        assert_eq!(
            decode(duration, &old, None).unwrap(),
            GameSpec { time: 90, ..old }
        );
    }
}

#[test]
fn relative_edits_apply_the_whole_duration_once_to_the_original() {
    let old = GameSpec {
        time: 20,
        target: 3,
        ..GameSpec::default()
    };
    let longer = decode("延长一分钟三十秒", &old, None).unwrap();
    assert_eq!(longer, GameSpec { time: 110, ..old });
    assert_eq!(decode("缩短1分钟30秒", &longer, None).unwrap(), old);
    assert_eq!(decode("加1分钟10秒", &old, None).unwrap().time, 90);
    assert_eq!(decode("减少一分钟四十秒", &longer, None).unwrap().time, 10);
    assert!(decode("缩短1分钟41秒", &longer, None).is_err());
    assert!(decode("延长1分钟41秒", &old, None).is_err());
}

#[test]
fn validate_the_total_and_preserve_the_draft_on_failure() {
    let old = decode("深海收集3颗宝石，限时40秒", &GameSpec::default(), None).unwrap();
    let saved = old;
    for (duration, time) in [("0分钟10秒", 10), ("1分钟60秒", 120), ("两分钟零秒", 120)]
    {
        assert_eq!(
            decode(duration, &old, None).unwrap(),
            GameSpec { time, ..old }
        );
    }
    let explicit = analyze_creation("零分钟四十五秒", None).unwrap();
    assert_eq!(explicit.candidate.time, 45);
    assert_eq!(explicit.sources.time, FieldSource::Explicit);
    for duration in [
        "0分钟9秒",
        "1分钟61秒",
        "-1分钟90秒",
        "两分钟一秒",
        "2分钟30秒",
        "2147483647分钟30秒",
        "99999999999999999999分钟30秒",
        "1分钟2147483647秒",
        "1分钟99999999999999999999秒",
    ] {
        let prompt = format!("改成森林，限时{duration}");
        for err in [
            analyze_creation(&prompt, None).unwrap_err(),
            decode(&prompt, &old, None).unwrap_err(),
        ] {
            assert!(err.contains("10 到 120 秒"), "{prompt}: {err}");
        }
        assert_eq!(old, saved);
    }
}

#[test]
fn scores_are_not_minutes_and_other_quantities_are_not_seconds() {
    for mode in [Mode::Garden, Mode::Salvage] {
        let old = decode("目标60分，限时45秒", &GameSpec::default(), Some(mode)).unwrap();
        for prompt in ["目标四十分，限时一分钟三十秒", "限时1分钟30秒，目标40分"]
        {
            let cfg = decode(prompt, &old, None).unwrap();
            assert_eq!((cfg.time, cfg.target), (90, 40));
        }
        let score = decode("30分", &old, None).unwrap();
        assert_eq!(score, GameSpec { target: 30, ..old });
        let adjacent = decode("1分钟30分", &old, None).unwrap();
        assert_eq!((adjacent.time, adjacent.target), (60, 30));
        let separate = decode("1分30秒", &old, None).unwrap();
        assert_eq!((separate.time, separate.target), (30, 1));
    }
}

#[test]
fn link_uses_the_same_duration_without_losing_its_pair_count() {
    let old = decode("星图连线，8对，限时1分钟30秒", &GameSpec::default(), None).unwrap();
    assert_eq!((old.mode, old.target, old.time), (Mode::Link, 8, 90));
    assert_eq!(decode("缩短一分钟十秒", &old, None).unwrap().time, 20);
    assert!(decode("对数改成1分钟30秒", &old, None).is_err());
}

#[test]
fn separate_units_and_corrections_keep_the_legacy_precedence() {
    let old = GameSpec::default();
    for (prompt, time) in [
        ("一分钟", 60),
        ("三十秒钟", 30),
        ("45s", 45),
        ("1分钟，30秒", 30),
        ("1分钟30秒，1分钟15秒", 75),
        ("限时一分钟再改为四十秒", 40),
        ("1分钟30秒，改成20秒", 20),
        ("时间设为30，限时1分钟10秒", 70),
        ("增加十秒，减少五秒", 50),
    ] {
        assert_eq!(decode(prompt, &old, None).unwrap().time, time, "{prompt}");
    }
    assert!(decode("30分", &old, None).is_err());
    assert!(decode("每点一次加1分钟30秒", &old, None).is_err());
}
