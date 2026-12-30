use weft_rules::validate;
use weft_spec::{GameSpec, Mode};

#[test]
fn field_boundaries() {
    let low = GameSpec {
        time: 10,
        speed: 1,
        target: 1,
        lives: 1,
        ..GameSpec::default()
    };
    let high = GameSpec {
        time: 120,
        speed: 3,
        target: 50,
        lives: 9,
        ..low
    };
    assert!(validate(&low).is_ok());
    assert!(validate(&high).is_ok());
    for (cfg, expected) in [
        (
            GameSpec { time: 9, ..low },
            "游戏时长需要在 10 到 120 秒之间。",
        ),
        (
            GameSpec { time: 121, ..high },
            "游戏时长需要在 10 到 120 秒之间。",
        ),
        (GameSpec { lives: 0, ..low }, "生命数请设为 1 到 9 条。"),
        (GameSpec { lives: 10, ..high }, "生命数请设为 1 到 9 条。"),
        (GameSpec { speed: 0, ..low }, "速度请设为 1 到 3。"),
        (GameSpec { speed: 4, ..high }, "速度请设为 1 到 3。"),
        (GameSpec { target: 0, ..low }, "收集数量请设为 1 到 50。"),
        (GameSpec { target: 51, ..high }, "收集数量请设为 1 到 50。"),
    ] {
        assert_eq!(validate(&cfg).unwrap_err(), expected);
    }
}

#[test]
fn target_capacity_per_mode() {
    for (mode, cap) in [(Mode::Collect, 5), (Mode::Tap, 9)] {
        let cfg = GameSpec {
            mode,
            time: 10,
            target: cap,
            ..GameSpec::default()
        };
        assert!(validate(&cfg).is_ok());
        assert_eq!(
            validate(&GameSpec {
                target: cap + 1,
                ..cfg
            })
            .unwrap_err(),
            format!("时间太短。请增加时长，或将目标降至 {cap} 个以内。")
        );
    }
    let survival = GameSpec {
        mode: Mode::Avoid,
        target: 0,
        time: 10,
        ..GameSpec::default()
    };
    assert!(validate(&survival).is_ok());
    assert!(
        validate(&GameSpec {
            time: 9,
            ..survival
        })
        .is_err()
    );
}
