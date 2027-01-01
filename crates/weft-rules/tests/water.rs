use weft_rules::{decode_water, decode_water_with_seed};
use weft_spec::{Theme, WaterSpec};

#[test]
fn terrain_changes_are_explicit_and_survive_unrelated_edits() {
    let random = decode_water_with_seed("挖土引水，随机地形", None, false, Some(42))
        .unwrap()
        .unwrap();
    assert_eq!(random.terrain_seed, Some(42));
    assert_eq!(random.version, 2);
    assert_eq!(
        decode_water("挖土引水，地形种子４２", None, false),
        Ok(Some(random))
    );
    let edit = |text| decode_water(text, Some(&random), false);
    assert_eq!(
        edit("每关 30 秒"),
        Ok(Some(WaterSpec { time: 30, ..random }))
    );
    assert_eq!(edit("恢复固定地形"), Ok(Some(WaterSpec::default())));
    assert_eq!(
        edit("随机地形，种子 0").unwrap().unwrap().terrain_seed,
        Some(0)
    );
    assert_eq!(
        edit("种子4294967295").unwrap().unwrap().terrain_seed,
        Some(u32::MAX)
    );
    for invalid in [
        "种子",
        "种子-1",
        "种子4294967296",
        "种子1.5",
        "种子1，种子2",
        "固定地形，种子1",
        "随机地形，加入怪物",
    ] {
        assert!(edit(invalid).is_err(), "{invalid}");
    }
    assert_eq!(decode_water("随机地形", None, false), Ok(None));
}

#[test]
fn selects_water_only_for_its_own_prompts() {
    for prompt in [
        "挖土引水，帮小水獭泡温泉，每关 60 秒，接满 30 滴水。",
        "小水獭泡温泉",
        "帮我加入小鳄鱼爱洗澡游戏",
    ] {
        assert_eq!(
            decode_water(prompt, None, false),
            Ok(Some(WaterSpec::default()))
        );
    }
    for prompt in [
        "做一个森林寻宝游戏",
        "云海里收集十颗星星",
        "限时 60 秒",
        "钥匙密室",
    ] {
        assert_eq!(decode_water(prompt, None, false), Ok(None));
    }
    assert!(decode_water("", None, true).is_err());
    assert!(decode_water("加入怪物", None, true).is_err());
}

#[test]
fn edits_only_the_requested_water_parameters() {
    let base = WaterSpec {
        theme: Theme::Neon,
        level: 2,
        time: 120,
        target: 40,
        ..WaterSpec::default()
    };
    assert_eq!(
        decode_water(
            "霓虹城市，从第２关开始，每关一百二十秒，接满四十滴",
            None,
            true
        ),
        Ok(Some(base))
    );
    for (prompt, expected) in [
        ("从第 3 关开始", WaterSpec { level: 3, ..base }),
        (
            "森林",
            WaterSpec {
                theme: Theme::Wood,
                ..base
            },
        ),
        (
            "目标改为 20 滴，限时 45 秒",
            WaterSpec {
                target: 20,
                time: 45,
                ..base
            },
        ),
        ("每关 90 秒", WaterSpec { time: 90, ..base }),
        (
            "从第一关开始，限时三分钟",
            WaterSpec {
                level: 1,
                time: 180,
                ..base
            },
        ),
    ] {
        assert_eq!(
            decode_water(prompt, Some(&base), false),
            Ok(Some(expected)),
            "{prompt}"
        );
    }
}

#[test]
fn invalid_or_partial_water_edits_never_fall_back_to_a_different_game() {
    for prompt in [
        "从第 0 关开始",
        "第 4 关",
        "19 秒",
        "181 秒",
        "目标改为 9 滴",
        "接满 41 滴水",
        "限时 20.5 秒",
        "限时 -20 秒",
        "限时 9999999999999999 分钟",
        "每关 20 秒，限时 30 秒",
        "每关 60 秒，添加双人模式",
        "调成森林，目标五颗星",
        "加快水流",
        "第2关和第3关",
    ] {
        assert!(
            decode_water(prompt, Some(&WaterSpec::default()), false).is_err(),
            "{prompt}"
        );
    }
    assert!(decode_water("挖土引水，加入怪物", None, false).is_err());
}
