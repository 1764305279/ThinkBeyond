use weft_rules::decode;
use weft_spec::{GameSpec, Item, Mode, Theme};

fn parse(q: &str) -> GameSpec {
    decode(q, &GameSpec::default(), None).unwrap_or_else(|message| panic!("{q}: {message}"))
}

#[test]
fn art_direction_and_tap_targets_use_the_existing_game_spec() {
    let shooting = parse("在古希腊限时打靶，30 秒内点击 12 个标靶");
    assert_eq!(shooting.mode, Mode::Tap);
    assert_eq!(shooting.item, Item::Bullseye);
    assert_eq!((shooting.time, shooting.target), (30, 12));
    assert_eq!(shooting.theme, Theme::Hellas);
    for (name, theme) in [
        ("后现代", Theme::Modern),
        ("古代宫廷", Theme::Palace),
        ("水墨江湖", Theme::Ink),
        ("深空科幻", Theme::Orbit),
        ("古埃及", Theme::Egypt),
        ("极光雪境", Theme::Aurora),
        ("哥特古堡", Theme::Gothic),
        ("赛博朋克", Theme::Neon),
    ] {
        for base in [GameSpec::default(), shooting] {
            let next = decode(&format!("换成{name}风格"), &base, None).unwrap();
            assert_eq!(next, GameSpec { theme, ..base });
        }
    }
    assert_eq!(parse("在云海中点击 8 只萤火虫").theme, Theme::Sky);
    assert!(decode("3D 联机射击，12 个标靶", &shooting, None).is_err());
}

#[test]
fn aiming_verbs_select_tap_and_bind_the_requested_target() {
    for base in [GameSpec::default(), parse("深空科幻，躲避 30 秒，5 条命")] {
        for prompt in [
            "点中 8 个标靶",
            "射中八个标靶",
            "击中 8 个标靶",
            "射中8靶心",
            "射击八个标靶",
            "射击 8 靶心",
            "射击八靶心",
        ] {
            let expected = GameSpec {
                mode: Mode::Tap,
                item: Item::Bullseye,
                target: 8,
                ..base
            };
            assert_eq!(decode(prompt, &base, None).unwrap(), expected, "{prompt}");
        }
    }
}

#[test]
fn shooting_only_accepts_explicit_bullseye_targets() {
    let shooting = parse("60 秒内射击 6 个标靶");
    assert_eq!(shooting.mode, Mode::Tap);
    assert_eq!(shooting.item, Item::Bullseye);
    assert_eq!((shooting.time, shooting.target), (60, 6));
    for prompt in [
        "射击游戏，限时 60 秒",
        "射击星星，限时 60 秒",
        "射击 5 个苹果，再点击 3 个标靶",
        "射击标靶，再射击宝石",
        "3D 联机射击标靶",
    ] {
        assert!(decode(prompt, &shooting, None).is_err(), "{prompt}");
    }
}

#[test]
fn firefly_edits_preserve_the_selected_background() {
    assert_eq!(parse("点亮 8 只萤火虫").theme, Theme::Wood);
    let base = parse("古希腊，40 秒内点亮 6 只萤火虫，速度舒缓");
    assert_eq!(base.theme, Theme::Hellas);
    assert_eq!(
        decode("点亮 8 只萤火虫", &base, None).unwrap(),
        GameSpec { target: 8, ..base }
    );
    let forest = decode("森林里点亮 8 只萤火虫", &base, None).unwrap();
    assert_eq!(forest.theme, Theme::Wood);
}

// These prompts mirror the 9 successful edits, 4 presets and 10 rejections
// exercised in the browser. Check the full snapshot, including implicit fields.
#[test]
fn editor_edits() {
    let d = GameSpec::default();
    for (q, expected) in [
        (
            "做一个云海收集游戏，30 秒内收集 8 颗星星，有 3 条命。",
            GameSpec {
                time: 30,
                target: 8,
                ..d
            },
        ),
        ("把霓虹城市换成云海", d),
        (
            "把森林换成深海",
            GameSpec {
                theme: Theme::Sea,
                ..d
            },
        ),
        ("把信封换成星星", d),
        ("把目标从8个改成12个", GameSpec { target: 12, ..d }),
        (
            "增加两条命，延长十秒",
            GameSpec {
                lives: 5,
                time: 55,
                ..d
            },
        ),
        (
            "做一个森林寻宝游戏，30 秒内点击 12 只萤火虫。",
            GameSpec {
                theme: Theme::Wood,
                item: Item::Light,
                mode: Mode::Tap,
                time: 30,
                target: 12,
                ..d
            },
        ),
        (
            "收集８颗宝石，限时１分钟",
            GameSpec {
                item: Item::Gem,
                target: 8,
                time: 60,
                ..d
            },
        ),
        (
            "改成生存模式，坚持 10 秒，9 条命",
            GameSpec {
                mode: Mode::Avoid,
                time: 10,
                lives: 9,
                ..d
            },
        ),
    ] {
        assert_eq!(parse(q), expected, "{q}");
    }
}

#[test]
fn home_presets() {
    let d = GameSpec::default();
    for (q, expected) in [
        ("在云海中驾驶纸飞机，45 秒内收集 10 颗星星，有 3 条命。", d),
        (
            "把场景换成霓虹城市，做一个躲避游戏，坚持 30 秒。",
            GameSpec {
                theme: Theme::Neon,
                mode: Mode::Avoid,
                time: 30,
                ..d
            },
        ),
        (
            "做一个森林寻宝游戏，30 秒内点击 12 只萤火虫。",
            GameSpec {
                theme: Theme::Wood,
                item: Item::Light,
                mode: Mode::Tap,
                time: 30,
                target: 12,
                ..d
            },
        ),
        (
            "在深海中收集 8 颗宝石，速度慢一点，给我 5 条命。",
            GameSpec {
                theme: Theme::Sea,
                item: Item::Gem,
                target: 8,
                speed: 1,
                lives: 5,
                ..d
            },
        ),
    ] {
        assert_eq!(parse(q), expected, "{q}");
    }
}

#[test]
fn invalid_descriptions() {
    let old = GameSpec::default();
    for q in [
        "联网赛车",
        "10秒收集50颗星",
        "0秒收集1个",
        "2分钟收集 0 颗星",
        "给我10条命",
        "点亮60个萤火虫",
        "时间改为130秒",
        "限时-5秒",
        "上帝视角3D探索",
        "两人联机",
    ] {
        assert!(decode(q, &old, None).is_err(), "{q}");
    }
}

#[test]
fn revision_preserves_unmentioned_fields_and_applies_relative_changes() {
    let old = parse("深海收集8颗宝石，5条命，限时2分钟，困难");
    let result = decode("把宝石换成信封，缩短一分钟，扣掉两条命，减速", &old, None).unwrap();
    assert_eq!(
        result,
        GameSpec {
            item: Item::Mail,
            time: 60,
            speed: 2,
            lives: 3,
            ..old
        }
    );
    assert_eq!(decode("快点", &old, None).unwrap(), old);
    let slow = parse("轻松");
    assert_eq!(decode("慢点", &slow, None).unwrap(), slow);
    assert_eq!(
        decode("点击五个", &old, Some(Mode::Avoid)).unwrap(),
        GameSpec {
            mode: Mode::Avoid,
            target: 5,
            ..old
        }
    );
    assert!(decode("🎬", &old, Some(Mode::Tap)).is_err());
    assert!(decode("延长1秒", &old, None).is_err());
    assert_eq!(old.time, 120);
}

#[test]
fn normalize_chinese_numbers_and_labels() {
    assert_eq!(
        parse("将目标从10个修改为8，时间设为50，生命值调为7"),
        GameSpec {
            target: 8,
            time: 50,
            lives: 7,
            ..GameSpec::default()
        }
    );
    assert_eq!(
        parse("新建🍀森林，点亮二十一只萤火虫，限时五十秒，九次机会"),
        GameSpec {
            mode: Mode::Tap,
            item: Item::Light,
            theme: Theme::Wood,
            time: 50,
            target: 21,
            lives: 9,
            speed: 2
        }
    );
    assert_eq!(
        parse("收集一颗星，时间改为三十秒，改成四十秒，血量为1"),
        GameSpec {
            target: 1,
            time: 40,
            lives: 1,
            ..GameSpec::default()
        }
    );
    assert_eq!(
        parse("ＮＥＯＮ NEON，TAP，４０ S，八封信"),
        GameSpec {
            theme: Theme::Neon,
            mode: Mode::Tap,
            time: 40,
            item: Item::Mail,
            target: 8,
            ..GameSpec::default()
        }
    );
    assert_eq!(
        parse("制作一个游戏，躲避尖刺并收集星星"),
        GameSpec::default()
    );
    assert_eq!(
        parse("点击20秒，改为两只"),
        GameSpec {
            mode: Mode::Tap,
            target: 2,
            time: 20,
            ..GameSpec::default()
        }
    );
    assert_eq!(parse("云海收集30秒").target, 10);
}

#[test]
fn unsupported_edits_have_actionable_messages() {
    let old = GameSpec::default();
    for q in [
        "云海联网对战",
        "保持生命不变，调整为8颗星",
        "点选1.5颗星",
        "森林不要陷阱",
        "海底BOSS",
    ] {
        assert_eq!(
            decode(q, &old, None).unwrap_err(),
            "描述中含有当前演示还不支持的玩法、素材或限制。请使用下方示例或直接调节参数。",
            "{q}"
        );
    }
    assert_eq!(
        decode("  ", &old, None).unwrap_err(),
        "这条描述还无法用本地模板实现。试试“森林里点击 8 只萤火虫”或“改成霓虹城市，躲避 30 秒”。"
    );
}

#[test]
fn huge_numbers_never_wrap_or_panic() {
    for q in [
        "延长2147483647分钟",
        "缩短2147483647秒",
        "增加2147483647条命",
        "限时-2147483648分钟",
        "收集4294967297颗星",
        "收集一百个",
        "九十九条命",
    ] {
        assert!(decode(q, &GameSpec::default(), None).is_err(), "{q}");
    }
    assert!(
        decode(
            &format!("限时{}秒", "9".repeat(4096)),
            &GameSpec::default(),
            None
        )
        .is_err()
    );
}

#[test]
fn repeated_quantities_preserve_template_precedence() {
    assert_eq!(parse("增加十秒，减少五秒").time, 50);
    assert_eq!(parse("减少两条命，1次机会").lives, 2);
    assert_eq!(parse("时间设为30，限时40秒").time, 40);
    assert_eq!(parse("生命设为2，5条命").lives, 5);
}
