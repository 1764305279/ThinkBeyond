use weft_rules::{decode, validate};
use weft_spec::{GameSpec, Mode};

#[test]
fn arcade_names_override_generic_verbs_and_accept_specific_units() {
    for (description, mode, target) in [
        ("做一个森林贪吃蛇，收集八颗星星", Mode::Snake, 8),
        ("打砖块，击碎十二块砖", Mode::Bricks, 12),
        ("益智翻牌，点击配对六对", Mode::Memory, 6),
        ("打地鼠，点击十只地鼠", Mode::Mole, 10),
    ] {
        let cfg = decode(description, &GameSpec::default(), None).unwrap();
        assert_eq!((cfg.mode, cfg.target), (mode, target));
        let edited = decode("目标改为 4，限时三十秒", &cfg, None).unwrap();
        assert_eq!((edited.mode, edited.target, edited.time), (mode, 4, 30));
        assert_eq!(cfg.target, target);
        assert!(decode("联网对战", &cfg, None).is_err());
        assert_eq!(
            decode(description, &cfg, Some(Mode::Tap)).is_ok(),
            mode != Mode::Memory
        );
    }
}

#[test]
fn arcade_goals_are_bounded_by_the_clock() {
    for (mode, cap) in [
        (Mode::Snake, 5),
        (Mode::Bricks, 7),
        (Mode::Memory, 5),
        (Mode::Mole, 10),
        (Mode::Fish, 7),
    ] {
        let cfg = GameSpec {
            time: 10,
            mode,
            target: cap,
            ..GameSpec::default()
        };
        assert!(validate(&cfg).is_ok());
        assert!(
            validate(&GameSpec {
                target: cap + 1,
                ..cfg
            })
            .unwrap_err()
            .contains("时间太短")
        );
        assert!(
            validate(&GameSpec {
                target: 50,
                time: 120,
                ..cfg
            })
            .is_ok()
        );
    }
}
