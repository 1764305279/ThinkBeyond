use weft_rules::{decode_duel, validate_duel};
use weft_spec::DuelSpec;

#[test]
fn local_match_presets_and_reference_use_the_same_original_duel() {
    let draft = DuelSpec::default();
    for prompt in [
        "做一个双人对战游戏，限时 60 秒，每人 100 点生命值",
        "帮我加入死神vs火影，双人对战游戏",
        "同屏双人格斗",
        "双人游戏",
        "双人对打",
        "1V1",
        "格斗",
        "对战游戏",
        "霓虹对决",
    ] {
        assert_eq!(decode_duel(prompt, &draft).unwrap(), draft, "{prompt}");
    }
}

#[test]
fn duration_and_health_edits_use_the_current_version() {
    let draft = DuelSpec {
        time: 70,
        hp: 130,
        ..DuelSpec::default()
    };
    for (prompt, time, hp) in [
        ("限时改为 30 秒", 30, 130),
        ("血量改为 150 点", 70, 150),
        ("限时 45 秒，血量 80 点", 45, 80),
        ("每人血量改成一百五十点，时间缩短十秒", 60, 150),
        ("把生命值增加到两百零五，限时两分钟", 120, 205),
        ("生命值减少二十点，延长３０秒", 100, 110),
        ("血量增加20点", 70, 150),
        ("双人对战，限时十秒，每人三百点血", 10, 300),
        ("一百二十秒，每人十点", 120, 10),
    ] {
        assert_eq!(
            decode_duel(prompt, &draft).unwrap(),
            DuelSpec { time, hp, ..draft },
            "{prompt}"
        );
    }
}

#[test]
fn partial_conflicting_and_out_of_range_changes_are_rejected() {
    let draft = DuelSpec::default();
    for prompt in [
        "",
        "双人联机对战，限时40秒",
        "双人对战，加入道具",
        "做一个森林寻宝游戏，支持双人合作",
        "每次攻击加10秒",
        "限时30秒，玩家一血量150",
        "限时60点",
        "血量20秒",
        "血量20.5点",
        "时间30秒，血量60点，时间50秒",
        "血量30点，限时60秒，血量50点",
        "限时9秒",
        "一百二十一秒",
        "血量九点",
        "三百零一点血",
        "减少一百点血",
        "延长2147483647秒",
    ] {
        assert!(decode_duel(prompt, &draft).is_err(), "{prompt}");
    }
    for (time, hp) in [(9, 100), (121, 100), (60, 9), (60, 301)] {
        assert!(validate_duel(&DuelSpec { time, hp, ..draft }).is_err());
    }
}
