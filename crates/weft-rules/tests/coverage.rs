use weft_rules::decode;
use weft_spec::{GameSpec, Item, Mode, Theme};

fn rejected(prompt: &str, detail: &str) {
    let draft = GameSpec {
        theme: Theme::Sea,
        item: Item::Gem,
        time: 60,
        target: 8,
        lives: 5,
        ..GameSpec::default()
    };
    for forced in [None, Some(Mode::Tap)] {
        let error = decode(prompt, &draft, forced).expect_err(prompt);
        assert!(error.contains(detail), "{prompt} → {error}");
        assert!(error.contains("未应用"), "{prompt} → {error}");
    }
}

#[test]
fn complex_prompts_cannot_be_silently_reduced_to_template_fields() {
    for (q, detail) in [
        ("在森林里加一扇门，找到钥匙才能开门", "钥匙"),
        ("做一个森林寻宝游戏，支持双人合作", "双人"),
        ("让玩家连续收集三颗星星后进入下一关", "下一关"),
        ("限时 30 秒，增加一个会追玩家的怪物", "怪物"),
        ("点击 12 只萤火虫，时间 30 秒，每漏掉一只扣一条命", "扣命"),
        ("森林里点击萤火虫，每点击一次加时 2 秒", "加时"),
        ("收集三把钥匙后开门", "钥匙"),
        ("点亮两座灯塔后出现救援船", "灯塔"),
    ] {
        rejected(q, detail);
    }
}

#[test]
fn unsupported_actions_are_caught_before_replacement_or_numeric_edits() {
    for (q, detail) in [
        ("把追击玩家的敌人换成宝石", "敌人"),
        ("把钥匙换成星星，时间改到３０秒", "钥匙"),
        ("深海躲避，两人一起玩", "双人"),
        ("2 人合作收集 8 颗宝石", "双人"),
        ("支持组队，森林里点击 8 只萤火虫", "双人"),
        ("限时 40 秒，连续点中 5 只萤火虫", "连续"),
        ("古希腊，连续射中 5 个标靶", "连续"),
        ("连续击中 8 个标靶", "连续"),
        ("连续射击 8 个标靶", "连续"),
        ("射击标靶加 5 秒", "加时"),
        ("射击一次标靶就扣 1 条命", "扣命"),
        ("击中标靶加 5 秒", "加时"),
        ("射中苹果，限时 30 秒", "物品"),
        ("点击星星，漏点一次就失去两条命", "扣命"),
        ("碰到尖刺扣 2 条命，改成 60 秒", "扣命"),
        ("点亮萤火虫后增加 10 秒", "加时"),
        ("限时30秒，点亮一只萤火虫加10秒", "加时"),
        ("限时30秒，点亮一只萤火虫减10秒", "减时"),
        ("点中星星，漏掉一颗就扣5秒", "减时"),
        ("每收集一颗宝石，延长十秒", "加时"),
        ("森林里收集10颗星，每5秒获得一条命", "生命"),
        ("森林，给玩家增加一个背包", "物品"),
        ("限时 60 秒，放 3 个慢慢移动的障碍物", "物品"),
        ("改成霓虹场景，收集 8 个苹果", "物品"),
        ("把星星换成苹果，时间改为30秒", "物品"),
        ("森林里收集苹果", "物品"),
        ("森林里点击蝴蝶，限时30秒", "物品"),
        ("森林里点击8蝴蝶，限时30秒", "物品"),
        ("限时30秒，拾取苹果", "物品"),
        ("深海里接住三条鱼，速度快一点", "物品"),
        ("收集星星并收集苹果，限时30秒", "物品"),
        ("森林里加一棵树", "物品"),
        ("把场景改成深海，并加 3 座小岛", "物品"),
        ("控制在30秒，森林里加入天气系统", "附加要求"),
        ("收集8颗宝石，开启排行榜", "附加要求"),
    ] {
        rejected(q, detail);
    }
}

#[test]
fn direct_parameter_edits_and_valid_targets_still_apply() {
    let old = GameSpec::default();
    for (q, expected) in [
        (
            "把星星换成信封，目标改为 8 封信",
            GameSpec {
                item: Item::Mail,
                target: 8,
                ..old
            },
        ),
        (
            "每局 30 秒，收集 8 颗星星就通关",
            GameSpec {
                time: 30,
                target: 8,
                ..old
            },
        ),
        (
            "点击 12 只萤火虫，时间 30 秒，给我 5 条命",
            GameSpec {
                mode: Mode::Tap,
                theme: Theme::Wood,
                item: Item::Light,
                time: 30,
                target: 12,
                lives: 5,
                ..old
            },
        ),
        (
            "扣掉两条命，延长十秒",
            GameSpec {
                lives: 1,
                time: 55,
                ..old
            },
        ),
        (
            "做一个游戏，收集 3 个，速度慢一点",
            GameSpec {
                target: 3,
                speed: 1,
                ..old
            },
        ),
        (
            "把收集目标改为 4 颗宝石",
            GameSpec {
                item: Item::Gem,
                target: 4,
                ..old
            },
        ),
        ("目标改成 8 个就好", GameSpec { target: 8, ..old }),
        ("调整为 8 个目标", GameSpec { target: 8, ..old }),
        ("把星星改成三颗", GameSpec { target: 3, ..old }),
        (
            "收集8个速度慢点",
            GameSpec {
                target: 8,
                speed: 1,
                ..old
            },
        ),
        ("限时加十秒", GameSpec { time: 55, ..old }),
        ("收集30s", GameSpec { time: 30, ..old }),
        (
            "收集8个有5条命",
            GameSpec {
                target: 8,
                lives: 5,
                ..old
            },
        ),
        ("每次游戏限时30秒", GameSpec { time: 30, ..old }),
        ("每位玩家 5 条命", GameSpec { lives: 5, ..old }),
        ("飞行收集类游戏，限时30秒", GameSpec { time: 30, ..old }),
        ("收集并躲避尖刺，限时30秒", GameSpec { time: 30, ..old }),
        (
            "点击星星时间增加10秒",
            GameSpec {
                mode: Mode::Tap,
                time: 55,
                ..old
            },
        ),
        (
            "点选寻宝，点击屏幕，限时30秒",
            GameSpec {
                mode: Mode::Tap,
                time: 30,
                ..old
            },
        ),
        (
            "海底，千万别碰到尖刺，坚持30秒",
            GameSpec {
                theme: Theme::Sea,
                mode: Mode::Avoid,
                time: 30,
                ..old
            },
        ),
    ] {
        assert_eq!(decode(q, &old, None).unwrap(), expected, "{q}");
    }
}

#[test]
fn removing_replacement_subject_cannot_hide_an_unsupported_feature() {
    assert!(decode("把背景音乐改成森林的风声", &GameSpec::default(), None).is_err());
}
