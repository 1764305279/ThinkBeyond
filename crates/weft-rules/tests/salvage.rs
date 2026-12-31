use weft_rules::{decode, validate};
use weft_spec::{GameSpec, Mode};

#[test]
fn salvage_v1_points_are_independent_of_legacy_counts() {
    let cfg = decode(
        "做一局云港打捞，45 秒内收够 60 分",
        &GameSpec::default(),
        None,
    )
    .unwrap();
    assert_eq!((cfg.mode, cfg.time, cfg.target), (Mode::Salvage, 45, 60));
    for name in ["打捞", "黄金矿工", "Salvage"] {
        assert_eq!(decode(name, &GameSpec::default(), None).unwrap().target, 60);
    }
    let copy = decode("目标分改为四十分，限时一分钟", &cfg, None).unwrap();
    assert_eq!((copy.time, copy.target), (60, 40));
    assert_eq!(decode("目标设为90分", &cfg, None).unwrap().target, 90);
    for invalid in [
        "91分",
        "0分",
        "时间改为9秒",
        "云港打捞，45秒内收够",
        "云港打捞，目标分改为，50秒",
        "限时秒，60分",
        "打捞60个",
        "打捞45秒，收够分",
        "打捞60",
    ] {
        assert!(decode(invalid, &cfg, None).is_err(), "{invalid}");
    }
    assert_eq!(cfg.target, 60);
    assert!(
        validate(&GameSpec {
            mode: Mode::Tap,
            time: 120,
            ..cfg
        })
        .is_err()
    );
    assert_eq!(decode("点选寻宝", &cfg, None).unwrap().target, 10);
}
