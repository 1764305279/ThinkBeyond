use weft_rules::{decode, validate};
use weft_spec::{GameSpec, Mode, Theme};

#[test]
fn bubble_uses_individual_lives_and_supports_old_edits() {
    let base = GameSpec::default();
    let c = decode("做一个Q版泡泡对战", &base, None).unwrap();
    assert_eq!(
        c,
        GameSpec {
            mode: Mode::Bubble,
            time: 90,
            ..base
        }
    );
    let one = decode("做一个泡泡对战，限时45秒，每人一条命", &base, None).unwrap();
    assert_eq!((one.time, one.lives), (45, 1));
    assert!(decode("泡泡对战，每次命中奖励一条命", &base, None).is_err());
    let edit = decode("森林双人泡泡大战，六十秒，各两条命，速度快一点", &c, None).unwrap();
    assert_eq!(
        edit,
        GameSpec {
            time: 60,
            lives: 2,
            speed: 3,
            theme: Theme::Wood,
            ..c
        }
    );
    assert_eq!(decode("改成45秒", &edit, None).unwrap().time, 45);
    assert_eq!(decode("双人闯关", &edit, None).unwrap().mode, Mode::Duo);
    assert_eq!(
        decode("森林里点击8只萤火虫", &edit, None).unwrap().target,
        8
    );
    assert!(validate(&GameSpec { lives: 0, ..c }).is_err());
    for q in [
        "泡泡对战，4人",
        "联机泡泡",
        "双人泡泡闯关",
        "泡泡对战，收集星星",
        "泡泡消除",
        "泡泡对战，目标为5",
        "泡泡对战，121秒",
        "泡泡对战，0条命",
        "泡泡攻击",
    ] {
        assert!(decode(q, &base, None).is_err(), "{q}");
    }
}
