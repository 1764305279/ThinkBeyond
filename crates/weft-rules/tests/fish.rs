use weft_rules::decode;
use weft_spec::{GameSpec, Mode, Theme};

#[test]
fn fish_prompts_distinguish_lives_from_prey_and_keep_edits_local() {
    let base = GameSpec::default();
    let game = decode("做一个大鱼吃小鱼到本项目中2D风格", &base, None).unwrap();
    assert_eq!((game.mode, game.theme), (Mode::Fish, Theme::Sea));
    assert_eq!(game.target, base.target);
    let game = decode("四十秒内吃到十二条小鱼，躲开大鱼，四条命", &game, None).unwrap();
    assert_eq!(
        (game.mode, game.target, game.lives, game.time),
        (Mode::Fish, 12, 4, 40)
    );
    let edited = decode("换成霓虹，目标改为八条，给我两条生命", &game, None).unwrap();
    assert_eq!(
        (edited.theme, edited.target, edited.lives),
        (Theme::Neon, 8, 2)
    );
    let next = decode("珊瑚湾，吃掉６条鱼", &edited, None).unwrap();
    assert_eq!((next.theme, next.target, next.lives), (Theme::Neon, 6, 2));
    assert!(decode("大鱼吃小鱼，10 秒吃 40 条鱼", &game, None).is_err());
    assert!(decode("大鱼吃小鱼，联机", &game, None).is_err());
    for request in [
        "大鱼吃小鱼，40秒抓三条蛇",
        "收集八条鱼，限时20秒",
        "剁鱼，砧板上有一条蛇",
    ] {
        assert!(decode(request, &game, None).is_err(), "{request}");
    }
    assert_eq!(game.target, 12);
    let forced = decode("30 秒吃八条，三条命", &base, Some(Mode::Fish)).unwrap();
    assert_eq!(
        (forced.theme, forced.target, forced.lives),
        (Theme::Sea, 8, 3)
    );
    let old = decode("给我两条命", &base, None).unwrap();
    assert_eq!(
        (old.mode, old.target, old.lives),
        (Mode::Collect, base.target, 2)
    );
}
