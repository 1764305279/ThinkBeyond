use weft_rules::{decode_badminton, validate_badminton};
use weft_spec::BadmintonSpec;

#[test]
fn create_and_edit_a_local_match() {
    let draft = BadmintonSpec::default();
    for prompt in [
        "帮我加入打羽毛球小游戏",
        "打羽毛球，单人对电脑，抢五",
        "跟电脑打羽毛球",
        "做一个海滨羽毛球小游戏",
        "羽毛球对战电脑，先得 5 分",
    ] {
        assert_eq!(decode_badminton(prompt, &draft).unwrap(), draft, "{prompt}");
    }
    let two = BadmintonSpec {
        players: 2,
        target: 7,
        ..draft
    };
    for prompt in [
        "做一个双人同屏羽毛球小游戏，先得７分获胜",
        "打羽毛球，抢七分，双人",
        "改为双人，目标改为 7 分",
    ] {
        assert_eq!(decode_badminton(prompt, &draft).unwrap(), two, "{prompt}");
    }
    for (prompt, players, target) in [
        ("改为单人对电脑", 1, 7),
        ("人机对战", 1, 7),
        ("把目标分设为二十一", 2, 21),
        ("改成 1 分制", 2, 1),
    ] {
        let expected = BadmintonSpec {
            players,
            target,
            ..draft
        };
        assert_eq!(
            decode_badminton(prompt, &two).unwrap(),
            expected,
            "{prompt}"
        );
    }
}

#[test]
fn reject_ambiguous_or_partial_edits_and_invalid_settings() {
    let draft = BadmintonSpec::default();
    for prompt in [
        "",
        "请帮我",
        "打羽毛球限时一分钟",
        "羽毛球，增加一个怪物",
        "抢3分，联机",
        "双人，单人",
        "抢五分再抢七分",
        "3分，4分",
        "改为0分",
        "抢22分",
        "抢三十分",
        "抢 2.5 分",
        "目标改为 -2 分",
        "双人羽毛球抢7分，改成双打",
        "羽毛球，先得一二分获胜",
        "羽毛球，抢3分钟",
    ] {
        assert!(decode_badminton(prompt, &draft).is_err(), "{prompt}");
    }
    for (players, target) in [(0, 5), (3, 5), (1, 0), (2, 22)] {
        assert!(
            validate_badminton(&BadmintonSpec {
                players,
                target,
                ..draft
            })
            .is_err()
        );
    }
}
