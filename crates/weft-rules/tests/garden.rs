use weft_rules::{decode, validate};
use weft_spec::{GameSpec, Mode, Theme};

#[test]
fn flower_colors_and_points_are_independent_and_atomic() {
    let old = GameSpec {
        lives: 9,
        ..GameSpec::default()
    };
    let cfg = decode("做一局花圃连片，四种颜色，目标 120 分", &old, None).unwrap();
    assert_eq!(
        (cfg.mode, cfg.theme, cfg.time, cfg.lives, cfg.target),
        (Mode::Garden, Theme::Wood, 45, 4, 120)
    );
    for s in [
        "颜色数改为三，目标改为六十分",
        "3色，目标60分",
        "三种颜色，目标分改为 60",
        "颜色改成3种，60分",
    ] {
        let next = decode(s, &cfg, None).unwrap_or_else(|e| panic!("{s} {e}"));
        assert_eq!((next.lives, next.target), (3, 60));
    }
    for s in [
        "颜色数改为 1",
        "7 色",
        "目标 361 分",
        "0 分",
        "颜色数改为，60 分",
        "颜色数 4，目标分改成",
        "花圃 5 条命",
        "慢一点，目标 60 分",
        "目标 60 分，颜色改成蓝色",
        "限时 30 秒，目标 12 个",
    ] {
        assert!(decode(s, &cfg, None).is_err(), "{s}");
    }
    assert_eq!((cfg.lives, cfg.target), (4, 120));
    for s in ["2色，1分", "6色，360分"] {
        validate(&decode(s, &cfg, None).unwrap()).unwrap();
    }
    let legacy = decode("点选寻宝", &cfg, None).unwrap();
    assert_eq!((legacy.lives, legacy.target), (3, 10));
    assert_eq!(decode("云港打捞", &cfg, None).unwrap().target, 60);
    assert_eq!(decode("森林花圃连片", &old, None).unwrap().lives, 4);
}
