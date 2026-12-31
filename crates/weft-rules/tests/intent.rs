use weft_rules::analyze_intent;
use weft_spec::{GameSpec, Item, Mode};

#[test]
fn arcade_clauses_use_the_requested_game_for_units() {
    let old = GameSpec::default();
    for (prompt, mode, time, target) in [
        ("星图连线，45 秒内连成 12 对星标", Mode::Link, 45, 12),
        (
            "森林花圃连片，4 种颜色，45 秒内达到 120 分",
            Mode::Garden,
            45,
            120,
        ),
        ("做一局云港打捞，45 秒内收够 60 分", Mode::Salvage, 45, 60),
        ("云海打地鼠，25 秒内命中 16 只鼹鼠", Mode::Mole, 25, 16),
        (
            "深海翻牌配对，配成 6 对，6 条命，速度慢一点",
            Mode::Memory,
            45,
            6,
        ),
        (
            "霓虹打砖块，击碎 12 块砖，限时 50 秒，4 条命",
            Mode::Bricks,
            50,
            12,
        ),
    ] {
        let (result, report) = analyze_intent(prompt, Some(&old), None);
        let cfg = result.unwrap().candidate;
        assert_eq!((cfg.mode, cfg.time, cfg.target), (mode, time, target));
        assert!(
            report.ignored.is_empty() && report.unsupported.is_empty(),
            "{prompt}: {report:?}"
        );
    }
}

#[test]
fn link_symbols_are_not_collectibles_and_other_requests_still_get_reported() {
    let old = GameSpec {
        item: Item::Gem,
        ..GameSpec::default()
    };
    let (result, report) = analyze_intent(
        "星图连线，连成１６对星标，延长五秒，梦幻氛围",
        Some(&old),
        None,
    );
    let cfg = result.unwrap().candidate;
    assert_eq!(
        (cfg.mode, cfg.target, cfg.time, cfg.item),
        (Mode::Link, 16, old.time + 5, Item::Gem)
    );
    assert_eq!(report.covered, ["mode", "time", "target"]);
    assert_eq!(report.ignored, ["梦幻氛围"]);
    assert!(report.unsupported.is_empty());

    let (_, report) = analyze_intent("星图连线，星星，限时20秒，限时40秒", Some(&old), None);
    assert_eq!(report.ignored, ["星星", "限时20秒"]);
    let (result, report) = analyze_intent("星图连线，连成8对星标，开启排行榜", Some(&old), None);
    assert!(result.is_err());
    assert_eq!(report.unsupported, ["开启排行榜"]);
    assert!(
        analyze_intent("星图连线，连成17对星标", Some(&old), None)
            .0
            .is_err()
    );
    assert!(
        analyze_intent("星图连线，连成8对星标", None, None)
            .0
            .is_err()
    );
}

#[test]
fn reports_only_explicit_active_fields_even_when_no_value_changes() {
    let old = GameSpec::default();
    let (result, report) = analyze_intent("森林，45 秒，梦幻氛围", Some(&old), None);
    assert_eq!(result.unwrap().candidate.time, old.time);
    assert_eq!(report.covered, ["theme", "time"]);
    assert_eq!(report.ignored, ["梦幻氛围"]);
    assert!(report.unsupported.is_empty());
    let (_, report) = analyze_intent("躲避，目标8个，30秒", Some(&old), None);
    assert_eq!(report.covered, ["mode", "time"]);
    assert_eq!(report.ignored, ["目标8个"]);
    let (_, report) = analyze_intent("限时20秒，限时40秒", Some(&old), None);
    assert_eq!(report.ignored, ["限时20秒"]);
    let (_, report) = analyze_intent("森林", None, Some(Mode::Tap));
    assert_eq!(report.covered, ["theme", "mode"]);
}

#[test]
fn mixed_requests_have_diagnostics_but_never_a_partial_candidate() {
    for old in [None, Some(&GameSpec::default())] {
        let (result, report) = analyze_intent(
            "做一个森林寻宝游戏，梦幻氛围，支持双人合作，开启排行榜",
            old,
            None,
        );
        assert!(result.is_err());
        assert_eq!(report.covered, ["theme", "mode"]);
        assert_eq!(report.ignored, ["梦幻氛围"]);
        assert_eq!(report.unsupported, ["支持双人合作", "开启排行榜"]);
        let (result, report) = analyze_intent("收集8颗宝石，每收集一颗，延长十秒", old, None);
        assert!(result.is_err());
        assert!(!report.covered.contains(&"time"));
        assert_eq!(report.unsupported, ["每收集一颗", "延长十秒"]);
        let (result, report) = analyze_intent("限时30秒，增加一个追击玩家的怪物", old, None);
        assert!(result.is_err());
        assert_eq!(report.covered, ["time"]);
        assert_eq!(report.unsupported, ["增加一个追击玩家的怪物"]);
    }
}

#[test]
fn arcade_clauses_keep_their_game_context() {
    let old = GameSpec::default();
    for prompt in [
        "星图连线，45 秒内连成 12 对星标",
        "森林花圃连片，4 种颜色，45 秒内达到 120 分",
        "云海打地鼠，25 秒内命中 16 只鼹鼠",
        "深海翻牌配对，配成 6 对，6 条命，速度慢一点",
        "霓虹打砖块，击碎 12 块砖，限时 50 秒，4 条命",
    ] {
        let (result, report) = analyze_intent(prompt, Some(&old), None);
        result.expect(prompt);
        assert!(report.ignored.is_empty(), "{prompt}: {:?}", report.ignored);
        assert!(
            report.unsupported.is_empty(),
            "{prompt}: {:?}",
            report.unsupported
        );
    }
    let (_, report) = analyze_intent(
        "星图连线，梦幻氛围，45 秒内连成 12 对星标",
        Some(&old),
        None,
    );
    assert_eq!(report.ignored, ["梦幻氛围"]);
}
